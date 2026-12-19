<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Pengujian halaman Machine Learning: rendering payload dan degradasi
 * yang ramah saat service Python tidak tersedia.
 */
class MachineLearningTest extends TestCase
{
    private function cacheKey(): string
    {
        return 'ml.insights.'.sha1((string) config('ml.base_url'));
    }

    protected function tearDown(): void
    {
        Cache::forget($this->cacheKey());

        parent::tearDown();
    }

    private function payload(): array
    {
        return [
            'generated_at' => now()->toIso8601String(),
            'data_mode' => 'demo',
            'data_quality' => [
                'reason' => 'Data simulasi dipakai untuk pengujian.',
                'real_orders' => 3,
                'real_customers' => 2,
                'real_days' => 2,
                'min_orders' => 120,
                'min_customers' => 30,
                'min_days' => 60,
            ],
            'dataset' => ['orders' => 766, 'days' => 177, 'customers' => 64, 'revenue' => 39226000],
            'forecast' => [
                'method' => 'holt_winters',
                'note' => 'Peramalan uji.',
                'horizon' => 14,
                'total' => 169.92,
                'daily_avg' => 12.14,
                'metrics' => ['mae' => 6.02, 'rmse' => 7.48, 'mape' => 102.9, 'r2' => 0.011],
                'history' => [['date' => now()->subDay()->toDateString(), 'value' => 11]],
                'series' => [['date' => now()->toDateString(), 'value' => 12, 'lower' => 8, 'upper' => 18]],
            ],
            'stock' => [
                'note' => 'Simulasi uji.',
                'summary' => ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 1, 'total_recommended' => 0],
                'products' => [[
                    'nama' => 'Tabung Gas Elpiji 3 kg',
                    'satuan' => 'tabung',
                    'stok' => 350,
                    'stok_minimal' => 25,
                    'permintaan_harian' => 12.14,
                    'hari_habis' => 28.8,
                    'probabilitas_habis' => 0.0,
                    'reorder_point' => 54,
                    'rekomendasi_restock' => 0,
                    'risiko' => 'rendah',
                ]],
            ],
            'segments' => [
                'method' => 'kmeans',
                'k' => 1,
                'silhouette' => 0.5,
                'note' => 'Segmentasi uji.',
                'summary' => [['label' => 'Juara', 'count' => 10, 'avg_monetary' => 100000, 'color' => '#059669']],
                'customers' => [['nama' => 'Demo', 'segmen' => 'Juara', 'x' => 0.1, 'y' => 0.2, 'frequency' => 5, 'monetary' => 100000]],
                'chart' => ['x_label' => 'X', 'y_label' => 'Y'],
            ],
            'churn' => [
                'method' => 'logistic_regression',
                'note' => 'Churn uji.',
                'metrics' => ['roc_auc' => 0.775, 'recall' => 0.5, 'f1' => 0.25],
                'distribution' => ['tinggi' => 12, 'sedang' => 15, 'rendah' => 37],
                'at_risk' => [],
            ],
            'anomalies' => ['method' => 'isolation_forest', 'count' => 0, 'note' => 'Anomali uji.', 'items' => []],
            'models' => [
                'models' => [
                    'forecast' => ['label' => 'Demand Forecast', 'method' => 'holt_winters', 'metrics' => ['mae' => 6.02]],
                ],
            ],
        ];
    }

    public function test_halaman_ml_menampilkan_error_ramah_saat_service_gagal(): void
    {
        Cache::forget($this->cacheKey());
        Http::fake(['*' => Http::response(['detail' => 'service down'], 500)]);

        $admin = User::where('role', 'admin')->firstOrFail();

        $response = $this->actingAs($admin)->get('/machine-learning');

        $response->assertOk();
        $response->assertSee('Engine Offline');
        $response->assertSee('Layanan ML belum dapat diakses');
        $response->assertSee('Layanan ML mengembalikan error (HTTP 500).');
    }

    public function test_halaman_ml_merender_hasil_prediksi_dan_label_simulasi(): void
    {
        Cache::forget($this->cacheKey());
        Http::fake(['*' => Http::response($this->payload(), 200)]);

        $admin = User::where('role', 'admin')->firstOrFail();

        $response = $this->actingAs($admin)->get('/machine-learning');

        $response->assertOk();
        $response->assertSee('Engine Online');
        $response->assertSee('Mode Simulasi Aktif');
        $response->assertSee('Peramalan Permintaan');
        $response->assertSee('Segmentasi Pelanggan');
        $response->assertSee('Prediksi Churn');
        $response->assertSee('Deteksi Anomali');
        $response->assertSee('Registry Model');
        $response->assertSee('Tabung Gas Elpiji 3 kg');
    }
}
