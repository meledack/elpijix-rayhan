<?php

namespace App\Services\MachineLearning;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class MachineLearningClient
{
    public function enabled(): bool
    {
        return (bool) config('ml.enabled', true);
    }

    public function health(): array
    {
        return $this->request('get', '/health');
    }

    /**
     * Ambil payload lengkap untuk dashboard ML.
     *
     * @throws MachineLearningException
     */
    public function insights(bool $refresh = false): array
    {
        if (! $this->enabled()) {
            throw new MachineLearningException('Layanan Machine Learning dinonaktifkan.');
        }

        if ($refresh) {
            $payload = $this->request('get', '/insights', ['refresh' => 'true']);
            Cache::put($this->cacheKey(), $payload, now()->addSeconds((int) config('ml.cache_ttl', 300)));

            return $payload;
        }

        try {
            return Cache::remember(
                $this->cacheKey(),
                now()->addSeconds((int) config('ml.cache_ttl', 300)),
                fn () => $this->request('get', '/insights')
            );
        } catch (MachineLearningException $e) {
            throw $e;
        } catch (Throwable $e) {
            Log::error('Gagal mengambil insight ML.', ['error' => $e->getMessage()]);

            throw new MachineLearningException('Dashboard ML sedang tidak dapat dimuat. Coba lagi.', $e->getMessage());
        }
    }

    /**
     * Ambil payload insight dari cache Laravel tanpa memanggil service ML.
     * Dipakai dashboard agar tetap ringan dan tidak ikut gagal saat service mati.
     */
    public function cachedInsights(): ?array
    {
        $payload = Cache::get($this->cacheKey());

        return is_array($payload) ? $payload : null;
    }

    /**
     * Latih ulang seluruh model lalu kosongkan cache.
     *
     * @throws MachineLearningException
     */
    public function train(): array
    {
        $result = $this->request('post', '/train');
        Cache::forget($this->cacheKey());

        return $result;
    }

    /**
     * @throws MachineLearningException
     */
    private function request(string $method, string $path, array $query = []): array
    {
        if (! $this->enabled()) {
            throw new MachineLearningException('Layanan Machine Learning dinonaktifkan.');
        }

        $url = rtrim((string) config('ml.base_url'), '/').'/'.ltrim($path, '/');

        try {
            $pending = Http::baseUrl(rtrim((string) config('ml.base_url'), '/'))
                ->acceptJson()
                ->withHeaders([
                    'X-ML-Token' => (string) config('ml.token', ''),
                ])
                ->connectTimeout((int) config('ml.connect_timeout', 5))
                ->timeout((int) config('ml.timeout', 90));

            $response = strtolower($method) === 'get'
                ? $pending->get(ltrim($path, '/'), $query)
                : $pending->post(ltrim($path, '/'));
        } catch (ConnectionException $e) {
            Log::warning('Layanan ML tidak dapat dihubungi.', ['url' => $url, 'error' => $e->getMessage()]);

            throw new MachineLearningException(
                'Layanan ML belum aktif. Jalankan service Python di port 8100 lalu muat ulang halaman.',
                $e->getMessage()
            );
        } catch (Throwable $e) {
            Log::error('Permintaan ke layanan ML gagal.', ['url' => $url, 'error' => $e->getMessage()]);

            throw new MachineLearningException('Permintaan ke layanan ML gagal.', $e->getMessage());
        }

        return $this->parse($response, $url);
    }

    /**
     * @throws MachineLearningException
     */
    private function parse(Response $response, string $url): array
    {
        if ($response->successful()) {
            $json = $response->json();

            if (! is_array($json)) {
                throw new MachineLearningException('Respons layanan ML tidak valid.');
            }

            return $json;
        }

        $detail = $response->json('detail')
            ?? $response->json('message')
            ?? $response->body();

        Log::warning('Layanan ML mengembalikan respons gagal.', [
            'url' => $url,
            'status' => $response->status(),
            'detail' => is_string($detail) ? $detail : null,
        ]);

        if ($response->status() === 401) {
            throw new MachineLearningException('Token layanan ML tidak cocok. Periksa ML_SERVICE_TOKEN.', is_string($detail) ? $detail : null);
        }

        throw new MachineLearningException(
            'Layanan ML mengembalikan error (HTTP '.$response->status().').',
            is_string($detail) ? $detail : null
        );
    }

    private function cacheKey(): string
    {
        return 'ml.insights.'.sha1((string) config('ml.base_url'));
    }
}
