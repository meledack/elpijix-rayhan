<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class AiManager
{
    public function __construct(private readonly AiSecurity $security)
    {
    }

    /**
     * Kirim percakapan ke provider AI sesuai role.
     *
     * Urutan percobaan: provider utama (dengan model cadangan bila ada),
     * lalu tiap key pada provider tersebut, terakhir provider fallback yang
     * dikonfigurasi di role (mis. Groq -> Gemini). Key yang gagal diberi
     * cooldown sehingga percobaan berikutnya langsung ke key/provider lain.
     * Nilai key tidak pernah dikembalikan ke pemanggil.
     */
    public function chat(string $role, array $messages, array $options = []): array
    {
        $roleConfig = config("ai.roles.{$role}");

        if (! is_array($roleConfig)) {
            throw new AiException('Fitur AI belum dikonfigurasi.');
        }

        // Pagar keamanan berlaku untuk SEMUA role/key: instruksi fitur
        // digabung dengan kebijakan global, lalu konteks pengguna dibatasi.
        $messages = $this->security->sanitizeMessages($messages);

        if ($messages === []) {
            throw new AiException('Pesan tidak boleh kosong.');
        }

        $roleConfig['system'] = $this->security->protectedSystem(
            $roleConfig['system'] ?? null,
            isset($options['context']) ? (string) $options['context'] : null
        );

        $groups = $this->attemptGroups($roleConfig);

        if ($groups === []) {
            throw new AiException('Belum ada API key yang dikonfigurasi untuk fitur ini.');
        }

        $lastError = null;
        $adaKandidat = false;

        foreach ($groups as $group) {
            $candidates = $this->candidateKeys($role, $group['keys']);

            if ($candidates === []) {
                continue;
            }

            $adaKandidat = true;

            foreach ($candidates as $keyId) {
                // Reset batas waktu eksekusi PHP sebelum tiap panggilan agar selalu
                // melebihi HTTP timeout. Tanpa ini, bila provider lambat, PHP membunuh
                // proses di detik ke-30 sebelum Guzzle sempat melempar timeout
                // (FatalError "Maximum execution time of 30 seconds exceeded").
                set_time_limit((int) config('ai.timeout', 25) + 15);

                $keyConfig = config("ai.keys.{$keyId}");

                if (! is_array($keyConfig) || blank($keyConfig['key'] ?? null)) {
                    continue;
                }

                foreach ($group['models'] as $mi => $model) {
                    $modelLabel = $model ?: ($group['model'] ?? '-');
                    $adaModelCadangan = $mi < count($group['models']) - 1;

                    try {
                        $text = $group['provider'] === 'gemini'
                            ? $this->callGemini($roleConfig, $keyConfig, $messages, $options, $model)
                            : $this->callGroq($roleConfig, $keyConfig, $messages, $options, $model);

                        // Sensor rahasia proyek dan tolak output yang memuat
                        // artefak kode/konfigurasi sebelum sampai ke pengguna.
                        $text = $this->security->safeOutput(trim($text));

                        if ($text === '') {
                            throw new AiException('AI tidak mengembalikan jawaban. Coba lagi.', true, 120);
                        }

                        Cache::forever("ai.active.{$role}", $keyId);

                        return [
                            'text' => $text,
                            'key' => $keyConfig['label'] ?? $keyId,
                            'key_id' => $keyId,
                            'provider' => $group['provider'],
                            'model' => $modelLabel,
                        ];
                    } catch (AiException $e) {
                        $lastError = $e;

                        if (! $e->rotatable) {
                            throw $e;
                        }

                        // Model utama gagal: coba model cadangan dengan key yang sama
                        // dulu sebelum menganggap key ini rusak/didcooldown.
                        if ($adaModelCadangan) {
                            Log::warning('Model AI utama gagal, mencoba model cadangan.', [
                                'role' => $role,
                                'key_id' => $keyId,
                                'provider' => $group['provider'],
                                'model' => $modelLabel,
                                'status' => $e->providerStatus,
                                'detail' => $this->security->redact($e->detail),
                            ]);

                            continue;
                        }

                        $this->coolDown($role, $keyId, $e->cooldownSeconds ?: 300);

                        Log::warning('AI request gagal, mencoba key berikutnya.', [
                            'role' => $role,
                            'key_id' => $keyId,
                            'provider' => $group['provider'],
                            'model' => $modelLabel,
                            'status' => $e->providerStatus,
                            'detail' => $this->security->redact($e->detail),
                        ]);

                        break;
                    } catch (ConnectionException $e) {
                        $lastError = new AiException('Koneksi ke layanan AI terputus. Coba lagi.', true, 120);

                        if ($adaModelCadangan) {
                            continue;
                        }

                        $this->coolDown($role, $keyId, 120);

                        Log::warning('AI connection error.', [
                            'role' => $role,
                            'key_id' => $keyId,
                            'provider' => $group['provider'],
                            'model' => $modelLabel,
                            'error' => $e->getMessage(),
                        ]);

                        break;
                    } catch (Throwable $e) {
                        $lastError = new AiException('Layanan AI sedang bermasalah. Coba lagi.', true, 120);

                        if ($adaModelCadangan) {
                            continue;
                        }

                        $this->coolDown($role, $keyId, 120);

                        Log::warning('AI error.', [
                            'role' => $role,
                            'key_id' => $keyId,
                            'provider' => $group['provider'],
                            'model' => $modelLabel,
                            'error' => $e->getMessage(),
                        ]);

                        break;
                    }
                }
            }
        }

        if (! $adaKandidat) {
            throw new AiException($this->coolingMessage($role, $groups[0]['keys']));
        }

        // Semua provider/model/key pada role ini sudah dicoba dan gagal.
        if ($lastError?->rotatable) {
            throw new AiException('Layanan AI sedang tidak tersedia atau kuota key habis. Coba lagi beberapa menit lagi.');
        }

        throw $lastError ?? new AiException('Layanan AI sedang tidak tersedia. Coba lagi.');
    }

    /**
     * Susun urutan grup percobaan: provider utama (model utama + cadangan)
     * lebih dulu, lalu tiap grup fallback yang dikonfigurasi di role.
     */
    private function attemptGroups(array $roleConfig): array
    {
        $groups = [];

        $primaryKeys = array_values(array_filter(
            (array) ($roleConfig['keys'] ?? []),
            fn (string $id) => filled(config("ai.keys.{$id}.key"))
        ));

        if ($primaryKeys !== []) {
            $models = array_values(array_unique(array_filter(array_merge(
                [(string) ($roleConfig['model'] ?? '')],
                array_map('strval', (array) ($roleConfig['fallback_models'] ?? [])),
            ))));

            $groups[] = [
                'provider' => (string) ($roleConfig['provider'] ?? 'gemini'),
                'model' => $roleConfig['model'] ?? null,
                'models' => $models !== [] ? $models : [null],
                'keys' => $primaryKeys,
            ];
        }

        foreach ((array) ($roleConfig['fallbacks'] ?? []) as $fallback) {
            $keys = array_values(array_filter(
                (array) ($fallback['keys'] ?? []),
                fn (string $id) => filled(config("ai.keys.{$id}.key"))
            ));

            if ($keys === []) {
                continue;
            }

            $groups[] = [
                'provider' => (string) ($fallback['provider'] ?? $roleConfig['provider'] ?? 'gemini'),
                'model' => $fallback['model'] ?? null,
                'models' => [$fallback['model'] ?? null],
                'keys' => $keys,
            ];
        }

        return $groups;
    }

    /**
     * Status ringkas key untuk ditampilkan di UI (tanpa membocorkan nilai key).
     */
    public function status(string $role): array
    {
        $roleConfig = config("ai.roles.{$role}", []);
        $active = Cache::get("ai.active.{$role}");

        $keys = collect($roleConfig['keys'] ?? [])->map(function (string $id) use ($role, $active) {
            $keyConfig = config("ai.keys.{$id}", []);
            $until = Cache::get("ai.cooldown.{$role}.{$id}");

            return [
                'label' => $keyConfig['label'] ?? $id,
                'active' => $active === $id,
                'cooling' => (bool) $until,
                'cooldown_minutes' => $until ? max(1, (int) ceil(($until - now()->timestamp) / 60)) : 0,
            ];
        })->values()->all();

        return [
            'label' => $roleConfig['label'] ?? $role,
            'provider' => $roleConfig['provider'] ?? '-',
            'model' => $roleConfig['model'] ?? '-',
            'keys' => $keys,
        ];
    }

    private function candidateKeys(string $role, array $keyIds): array
    {
        $active = Cache::get("ai.active.{$role}");

        if ($active && in_array($active, $keyIds, true)) {
            $keyIds = array_values(array_unique(array_merge([$active], $keyIds)));
        }

        return array_values(array_filter(
            $keyIds,
            fn (string $id) => ! Cache::has("ai.cooldown.{$role}.{$id}")
        ));
    }

    private function coolingMessage(string $role, array $keyIds): string
    {
        $until = collect($keyIds)
            ->map(fn (string $id) => Cache::get("ai.cooldown.{$role}.{$id}"))
            ->filter()
            ->min();

        if ($until) {
            $minutes = max(1, (int) ceil(($until - now()->timestamp) / 60));

            return "Semua API key untuk fitur ini sedang mencapai batas. Coba lagi sekitar {$minutes} menit lagi.";
        }

        return 'Semua API key untuk fitur ini sedang tidak tersedia. Coba lagi nanti.';
    }

    private function coolDown(string $role, string $keyId, int $seconds): void
    {
        $seconds = max(30, $seconds);

        Cache::put(
            "ai.cooldown.{$role}.{$keyId}",
            now()->addSeconds($seconds)->timestamp,
            $seconds
        );
    }

    private function callGemini(array $roleConfig, array $keyConfig, array $messages, array $options, ?string $model = null): string
    {
        $url = sprintf(
            config('ai.providers.gemini.endpoint'),
            $model ?: $roleConfig['model']
        );

        $payload = [
            'contents' => $this->geminiContents($messages),
            'generationConfig' => [
                'temperature' => (float) ($options['temperature'] ?? $roleConfig['temperature'] ?? 0.7),
                'maxOutputTokens' => (int) ($options['max_tokens'] ?? $roleConfig['max_tokens'] ?? 1024),
            ],
        ];

        if (! empty($roleConfig['system'])) {
            $payload['systemInstruction'] = [
                'parts' => [['text' => $roleConfig['system']]],
            ];
        }

        $response = Http::timeout((int) config('ai.timeout', 45))
            ->connectTimeout(10)
            ->withHeaders([
                'x-goog-api-key' => $keyConfig['key'],
                'Accept' => 'application/json',
            ])
            ->post($url, $payload);

        if ($response->failed()) {
            throw $this->httpException('Gemini', $response);
        }

        $parts = $response->json('candidates.0.content.parts', []);
        $text = collect($parts)
            ->reject(fn ($part) => ! empty($part['thought']))
            ->pluck('text')
            ->filter()
            ->implode('');

        if (trim($text) === '') {
            $blocked = $response->json('promptFeedback.blockReason');

            if ($blocked) {
                throw new AiException('AI tidak dapat menjawab permintaan tersebut. Coba ubah pertanyaannya.');
            }

            throw new AiException('AI tidak mengembalikan jawaban. Coba lagi.', true, 120);
        }

        return $text;
    }

    private function callGroq(array $roleConfig, array $keyConfig, array $messages, array $options, ?string $model = null): string
    {
        $payload = [
            'model' => $model ?: $roleConfig['model'],
            'messages' => $this->groqMessages($messages, $roleConfig['system'] ?? null),
            'temperature' => (float) ($options['temperature'] ?? $roleConfig['temperature'] ?? 0.5),
            'max_tokens' => (int) ($options['max_tokens'] ?? $roleConfig['max_tokens'] ?? 1024),
        ];

        $response = Http::timeout((int) config('ai.timeout', 45))
            ->connectTimeout(10)
            ->withToken($keyConfig['key'])
            ->acceptJson()
            ->post(config('ai.providers.groq.endpoint'), $payload);

        if ($response->failed()) {
            throw $this->httpException('Groq', $response);
        }

        $text = (string) $response->json('choices.0.message.content', '');

        if (trim($text) === '') {
            throw new AiException('AI tidak mengembalikan jawaban. Coba lagi.', true, 120);
        }

        return $text;
    }

    private function geminiContents(array $messages): array
    {
        $contents = [];

        foreach ($messages as $message) {
            $text = trim((string) ($message['content'] ?? ''));

            if ($text === '') {
                continue;
            }

            $role = ($message['role'] ?? 'user') === 'assistant' ? 'model' : 'user';

            // Gemini tidak masalah dengan peran berurutan, tetapi menggabungkan
            // pesan berurutan membuat payload lebih bersih.
            if ($contents !== [] && end($contents)['role'] === $role) {
                $contents[count($contents) - 1]['parts'][] = ['text' => $text];
            } else {
                $contents[] = [
                    'role' => $role,
                    'parts' => [['text' => $text]],
                ];
            }
        }

        return $contents;
    }

    private function groqMessages(array $messages, ?string $system): array
    {
        $result = [];

        if (filled($system)) {
            $result[] = ['role' => 'system', 'content' => $system];
        }

        foreach ($messages as $message) {
            $text = trim((string) ($message['content'] ?? ''));

            if ($text === '') {
                continue;
            }

            $role = ($message['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user';
            $result[] = ['role' => $role, 'content' => $text];
        }

        return $result;
    }

    private function httpException(string $provider, Response $response): AiException
    {
        $status = $response->status();
        $detail = (string) ($response->json('error.message') ?? $response->body());
        $lower = strtolower($detail);

        $quota = str_contains($lower, 'quota')
            || str_contains($lower, 'resource_exhausted')
            || str_contains($lower, 'rate limit')
            || str_contains($lower, 'too many requests');

        $keyProblem = str_contains($lower, 'api key')
            && (str_contains($lower, 'not valid')
                || str_contains($lower, 'invalid')
                || str_contains($lower, 'expired')
                || str_contains($lower, 'disabled'));

        $rotatable = in_array($status, [401, 403, 429, 500, 502, 503, 504], true)
            || $quota
            || $keyProblem;

        $retryAfter = (int) $response->header('Retry-After');
        $cooldown = match (true) {
            $status === 429 || $quota => max(300, $retryAfter),
            $status === 401 || $status === 403 || $keyProblem => 86400,
            $status >= 500 => max(120, $retryAfter),
            default => 300,
        };

        $message = match (true) {
            $quota => 'Kuota API key AI sedang habis. Sistem mencoba key lain.',
            $keyProblem => 'API key AI tidak valid. Sistem mencoba key lain.',
            in_array($status, [500, 502, 503, 504], true) => 'Layanan AI sedang sibuk. Sistem mencoba key lain.',
            $status === 401 || $status === 403 => 'API key AI ditolak. Sistem mencoba key lain.',
            default => "Permintaan ke layanan AI gagal (HTTP {$status}).",
        };

        return new AiException($message, $rotatable, $cooldown, $status, mb_substr($detail, 0, 500));
    }
}
