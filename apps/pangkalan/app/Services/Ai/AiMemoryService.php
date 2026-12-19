<?php

namespace App\Services\Ai;

use App\Models\AiChatMessage;
use App\Models\AiFeedback;
use App\Models\AiMemory;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Ingatan jangka panjang dan pembelajaran ringan untuk chatbot.
 *
 * Service ini menyimpan fakta/preferensi yang disebutkan pengguna, menyusun
 * konteks yang dibatasi ukurannya, serta menyesuaikan kepercayaan ingatan
 * berdasarkan umpan balik (suka/tidak suka) dari pengguna.
 */
class AiMemoryService
{
    public function __construct(private readonly AiSecurity $security)
    {
    }

    /**
     * Susun konteks personalisasi untuk dikirim ke provider.
     *
     * @return array{text: string, ids: array<int, int>}
     */
    public function context(User $user): array
    {
        $limit = max(1, (int) config('ai.memory.limit', 30));
        $maxChars = max(200, (int) config('ai.memory.max_chars', 1800));

        $memories = AiMemory::query()
            ->where('user_id', $user->id)
            ->where('confidence', '>=', 20)
            ->orderByDesc('confidence')
            ->orderByDesc('updated_at')
            ->limit($limit)
            ->get();

        $lines = [
            'Nama akun: '.$this->oneLine($user->name, 80),
            'Peran: '.($user->role === 'pelanggan' ? 'pelanggan' : 'staf pangkalan'),
        ];

        $total = mb_strlen(implode("\n", $lines));
        $usedIds = [];

        foreach ($memories as $memory) {
            $line = '- ['.$memory->labelKategori().'] '.$memory->content;

            if ($total + mb_strlen($line) + 1 > $maxChars) {
                break;
            }

            $lines[] = $line;
            $total += mb_strlen($line) + 1;
            $usedIds[] = $memory->id;
        }

        if ($usedIds !== []) {
            AiMemory::query()
                ->whereIn('id', $usedIds)
                ->update([
                    'last_used_at' => now(),
                    'hits' => DB::raw('hits + 1'),
                ]);
        }

        return [
            'text' => implode("\n", $lines),
            'ids' => $usedIds,
        ];
    }

    /**
     * Pelajari fakta/preferensi baru dari satu pesan pengguna.
     *
     * @return array<int, AiMemory>
     */
    public function learn(User $user, string $message): array
    {
        $learned = [];
        $maxContent = max(80, (int) config('ai.memory.max_content_chars', 300));

        foreach ($this->extractCandidates($message) as $candidate) {
            $content = $this->oneLine($candidate['content'], $maxContent);

            if ($content === '' || $this->security->isSensitiveText($content)) {
                continue;
            }

            $hash = hash('sha256', mb_strtolower(preg_replace('/\s+/u', ' ', $content) ?? $content));

            $memory = AiMemory::firstOrNew([
                'user_id' => $user->id,
                'hash' => $hash,
            ]);

            if ($memory->exists) {
                $memory->confidence = min(95, (int) $memory->confidence + 5);
                $memory->content = $content;
                $memory->category = $candidate['category'];
                $memory->last_used_at = now();
            } else {
                $memory->fill([
                    'category' => $candidate['category'],
                    'content' => $content,
                    'confidence' => 60,
                    'source' => 'chat',
                ]);
            }

            $memory->save();
            $learned[] = $memory;
        }

        $this->prune($user);

        return $learned;
    }

    /**
     * Simpan umpan balik dan sesuaikan bobot ingatan yang dipakai jawaban itu.
     */
    public function recordFeedback(User $user, AiChatMessage $message, int $rating, ?string $note = null): AiFeedback
    {
        $normalized = $rating > 0 ? 1 : -1;

        $existing = AiFeedback::query()
            ->where('user_id', $user->id)
            ->where('ai_chat_message_id', $message->id)
            ->first();

        $feedback = AiFeedback::updateOrCreate(
            [
                'user_id' => $user->id,
                'ai_chat_message_id' => $message->id,
            ],
            [
                'rating' => $normalized,
                'note' => $note !== null ? $this->security->cleanText($note, 300) : null,
            ]
        );

        $memoryIds = array_values(array_filter(
            array_map('intval', (array) data_get($message->meta, 'memory_ids', []))
        ));

        if ($memoryIds === []) {
            return $feedback;
        }

        $previous = $existing?->rating;

        // Klik berulang dengan nilai sama tidak boleh menaikkan bobot terus-menerus.
        $delta = match (true) {
            $previous === $normalized => 0,
            $previous === null => $normalized > 0 ? 8 : -14,
            $previous > 0 && $normalized < 0 => -22,
            $previous < 0 && $normalized > 0 => 22,
            default => 0,
        };

        if ($delta === 0) {
            return $feedback;
        }

        foreach (AiMemory::query()->where('user_id', $user->id)->whereIn('id', $memoryIds)->get() as $memory) {
            $memory->confidence = max(0, min(95, (int) $memory->confidence + $delta));

            if ($memory->confidence <= 10) {
                $memory->delete();

                continue;
            }

            $memory->save();
        }

        return $feedback;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listFor(User $user): array
    {
        return AiMemory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('confidence')
            ->orderByDesc('updated_at')
            ->limit(max(1, (int) config('ai.memory.limit', 30)))
            ->get()
            ->map(fn (AiMemory $memory) => [
                'id' => $memory->id,
                'category' => $memory->category,
                'category_label' => $memory->labelKategori(),
                'content' => $memory->content,
                'confidence' => (int) $memory->confidence,
                'hits' => (int) $memory->hits,
                'updated_at' => $memory->updated_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    public function forget(User $user, AiMemory $memory): bool
    {
        if ((int) $memory->user_id !== (int) $user->id) {
            return false;
        }

        return (bool) $memory->delete();
    }

    public function clear(User $user): int
    {
        return AiMemory::query()->where('user_id', $user->id)->delete();
    }

    /**
     * @return array<int, array{category: string, content: string}>
     */
    private function extractCandidates(string $message): array
    {
        $text = $this->security->cleanText($message, 1200);

        if ($text === '' || $this->security->isExtractionAttempt($text)) {
            return [];
        }

        $patterns = [
            [
                'category' => 'fakta',
                'pattern' => '/\b(?:nama(?:\s+lengkap)?|panggil(?:an)?)\s+(?:saya|aku)\s+(?:adalah\s+)?(.{1,80})/iu',
                'format' => 'Nama: %s',
                'short' => true,
            ],
            [
                'category' => 'fakta',
                'pattern' => '/\b(?:saya|aku)\s+(?:tinggal|berdomisili|domisili)\s+(?:di|dalam)\s+(.{1,80})/iu',
                'format' => 'Tinggal di %s',
            ],
            [
                'category' => 'fakta',
                'pattern' => '/\b(?:saya|aku)\s+(?:bekerja|kerja)\s+(?:sebagai|di)\s+(.{1,80})/iu',
                'format' => 'Bekerja sebagai/di %s',
            ],
            [
                'category' => 'fakta',
                'pattern' => '/\b(?:usaha|pangkalan|toko)\s+(?:saya|kami)\s+(?:adalah|bernama|di)\s+(.{1,80})/iu',
                'format' => 'Usaha: %s',
            ],
            [
                'category' => 'preferensi',
                'pattern' => '/\b(?:saya|aku)\s+(?:sangat\s+)?(?:suka|menyukai|gemar)\s+(.{1,100})/iu',
                'format' => 'Menyukai %s',
            ],
            [
                'category' => 'preferensi',
                'pattern' => '/\b(?:saya|aku)\s+(?:tidak|kurang)\s+(?:suka|menyukai)\s+(.{1,100})/iu',
                'format' => 'Tidak menyukai %s',
            ],
            [
                'category' => 'preferensi',
                'pattern' => '/\b(?:jawab|balas)\s+(?:dalam|pakai|menggunakan)\s+bahasa\s+([A-Za-zÀ-ÿ ]{3,40})/iu',
                'format' => 'Lebih suka jawaban dalam Bahasa %s',
            ],
            [
                'category' => 'instruksi',
                'pattern' => '/\b(?:tolong|mohon)\s+(?:selalu|biasakan)\s+(.{1,120})/iu',
                'format' => 'Selalu %s',
            ],
        ];

        $candidates = [];

        foreach ($patterns as $item) {
            if (preg_match($item['pattern'], $text, $matches) !== 1) {
                continue;
            }

            $value = $this->firstClause($matches[1] ?? '');

            if ($value === '') {
                continue;
            }

            if (! empty($item['short'])) {
                $value = implode(' ', array_slice(preg_split('/\s+/u', $value) ?: [], 0, 4));
            }

            $content = trim(sprintf($item['format'], $value));

            if (mb_strlen($content) < 4) {
                continue;
            }

            $candidates[] = [
                'category' => $item['category'],
                'content' => $content,
            ];
        }

        return $candidates;
    }

    /**
     * Ambil bagian awal kalimat agar "Nama saya Budi dan saya suka gas"
     * tidak tersimpan sebagai satu fakta yang panjang.
     */
    private function firstClause(string $value): string
    {
        $value = preg_replace('/[.!?;].*$/u', '', $value) ?? $value;
        $value = preg_split('/\b(?:dan|yang|karena|tetapi|tapi|serta)\b/iu', $value)[0] ?? $value;
        $value = trim(preg_replace('/\s+/u', ' ', $value) ?? $value, " \t\n\r\0\x0B,.-");

        return $this->oneLine($value, 120);
    }

    /**
     * Pastikan konteks tetap satu baris agar tidak bisa memalsukan bagian
     * instruksi atau menyisipkan aturan baru.
     */
    private function oneLine(string $value, int $limit): string
    {
        $value = preg_replace('/\s+/u', ' ', $this->security->cleanText($value, $limit)) ?? '';

        return trim($value);
    }

    private function prune(User $user): void
    {
        $maxItems = max(20, (int) config('ai.memory.max_items', 120));
        $total = AiMemory::query()->where('user_id', $user->id)->count();

        if ($total <= $maxItems) {
            return;
        }

        $excess = $total - $maxItems;

        $ids = AiMemory::query()
            ->where('user_id', $user->id)
            ->orderBy('confidence')
            ->orderBy('updated_at')
            ->limit($excess)
            ->pluck('id');

        AiMemory::query()->whereIn('id', $ids)->delete();
    }
}
