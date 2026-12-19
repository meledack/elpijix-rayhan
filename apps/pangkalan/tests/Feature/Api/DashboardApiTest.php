<?php

namespace Tests\Feature\Api;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class DashboardApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_dashboard_staf_mengembalikan_statistik(): void
    {
        $this->produk(['stok' => 10]);
        $this->pelanggan();

        $this->withHeaders($this->auth($this->admin()))
            ->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('data.role', 'admin')
            ->assertJsonStructure([
                'data' => [
                    'statistik' => [
                        'pelanggan',
                        'produk',
                        'pesanan_hari_ini',
                        'total_pemasukan',
                        'total_pengeluaran',
                        'saldo',
                    ],
                    'pesanan_terbaru',
                    'produk_stok_rendah',
                ],
            ]);
    }

    public function test_dashboard_pelanggan_terbatas_pada_data_sendiri(): void
    {
        $user = $this->pelangganUser();

        $this->withHeaders($this->auth($user))
            ->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('data.role', 'pelanggan')
            ->assertJsonStructure([
                'data' => [
                    'pelanggan',
                    'statistik' => ['total_pesanan', 'pesanan_aktif', 'total_belanja', 'saldo'],
                ],
            ]);
    }

    public function test_meta_dan_health_bisa_diakses_tanpa_token(): void
    {
        $this->getJson('/api/v1/meta')
            ->assertOk()
            ->assertJsonPath('data.app', 'E-LPG Rayhan API');

        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('data.status', 'ok')
            ->assertJsonPath('data.sanctum', true);
    }
}
