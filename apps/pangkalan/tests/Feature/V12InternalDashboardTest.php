<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\V12Bridge;
use App\Services\V12Snapshot;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * Endpoint internal snapshot MySQL untuk Dasbor V12.
 * Dilindungi HMAC (X-Elpijix-*) dengan toleransi waktu ±120 detik.
 */
class V12InternalDashboardTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * @return array<string, string>
     */
    private function headers(User $user, ?int $timestamp = null, ?string $secret = null): array
    {
        $timestamp ??= time();
        $bridge = app(V12Bridge::class);
        $signature = $secret !== null
            ? hash_hmac('sha256', $timestamp.'.'.strtolower($user->email).'.'.$user->role, $secret)
            : $bridge->signInternal($user->email, $user->role, $timestamp);

        return [
            'X-Elpijix-Email' => strtolower($user->email),
            'X-Elpijix-Role' => $user->role,
            'X-Elpijix-Timestamp' => (string) $timestamp,
            'X-Elpijix-Signature' => $signature,
            'Accept' => 'application/json',
        ];
    }

    private function akun(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    public function test_permintaan_tanpa_tanda_tangan_ditolak_401(): void
    {
        $this->getJson('/api/internal/v12/dashboard')->assertUnauthorized();

        $admin = $this->akun('gugugaga@gmail.com');
        $headers = $this->headers($admin);
        unset($headers['X-Elpijix-Signature']);
        $this->getJson('/api/internal/v12/dashboard', $headers)->assertUnauthorized();

        unset($headers['X-Elpijix-Timestamp']);
        $this->getJson('/api/internal/v12/dashboard', $headers)->assertUnauthorized();
    }

    public function test_tanda_tangan_salah_atau_waktu_kedaluwarsa_ditolak_401(): void
    {
        $admin = $this->akun('gugugaga@gmail.com');

        $this->getJson(
            '/api/internal/v12/dashboard',
            $this->headers($admin, time(), 'secret-lain-yang-panjang-0123456789'),
        )->assertUnauthorized();

        $this->getJson('/api/internal/v12/dashboard', $this->headers($admin, time() - 600))
            ->assertUnauthorized();
        $this->getJson('/api/internal/v12/dashboard', $this->headers($admin, time() + 600))
            ->assertUnauthorized();
    }

    public function test_peran_tidak_sinkron_ditolak_403_dan_akun_asing_404(): void
    {
        $admin = $this->akun('gugugaga@gmail.com');
        $timestamp = time();
        $bridge = app(V12Bridge::class);

        $this->getJson('/api/internal/v12/dashboard', [
            'X-Elpijix-Email' => strtolower($admin->email),
            'X-Elpijix-Role' => 'petugas',
            'X-Elpijix-Timestamp' => (string) $timestamp,
            'X-Elpijix-Signature' => $bridge->signInternal($admin->email, 'petugas', $timestamp),
        ])->assertForbidden();

        $this->getJson('/api/internal/v12/dashboard', [
            'X-Elpijix-Email' => 'tidak-ada@example.com',
            'X-Elpijix-Role' => 'warga',
            'X-Elpijix-Timestamp' => (string) $timestamp,
            'X-Elpijix-Signature' => $bridge->signInternal('tidak-ada@example.com', 'warga', $timestamp),
        ])->assertNotFound();

        $this->getJson('/api/internal/v12/dashboard', [
            'X-Elpijix-Email' => strtolower($admin->email),
            'X-Elpijix-Role' => 'tamu',
            'X-Elpijix-Timestamp' => (string) $timestamp,
            'X-Elpijix-Signature' => $bridge->signInternal($admin->email, 'tamu', $timestamp),
        ])->assertStatus(422);
    }

    public function test_snapshot_admin_memuat_data_mysql_live(): void
    {
        $admin = $this->akun('gugugaga@gmail.com');
        $response = $this->getJson('/api/internal/v12/dashboard', $this->headers($admin));

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.source', 'mysql')
            ->assertJsonStructure([
                'success',
                'data' => [
                    'source', 'generated_at', 'hero', 'kpis', 'weekly', 'cashflow', 'mix',
                    'vitals', 'recent_transactions', 'recent_orders', 'alerts', 'stock_summary', 'period',
                ],
            ]);

        $expected = app(V12Snapshot::class)->build($admin);
        $this->assertEquals($expected['hero']['cash_balance'], $response->json('data.hero.cash_balance'));
        $this->assertEquals($expected['hero']['value'], $response->json('data.hero.value'));
        $this->assertEquals($expected['kpis'], $response->json('data.kpis'));
        $this->assertCount(7, $response->json('data.weekly'));
        $this->assertCount(7, $response->json('data.cashflow'));
        $this->assertCount(3, $response->json('data.stock_summary'));

        $totalStock = (int) $response->json('data.kpis.2.value');
        $this->assertSame(
            (int) array_sum(array_column($response->json('data.stock_summary'), 'full_cylinders')),
            $totalStock,
        );
    }

    public function test_snapshot_petugas_dan_warga_sesuai_peran(): void
    {
        $petugas = $this->akun('haijamet@gmail.com');
        $responsePetugas = $this->getJson('/api/internal/v12/dashboard', $this->headers($petugas));
        $responsePetugas->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.hero.label', 'Saldo Kas Agen / Pangkalan');
        $expectedPetugas = app(V12Snapshot::class)->build($petugas);
        $this->assertEquals($expectedPetugas['hero']['cash_balance'], $responsePetugas->json('data.hero.cash_balance'));

        $warga = $this->akun('warga@gmail.com');
        $responseWarga = $this->getJson('/api/internal/v12/dashboard', $this->headers($warga));
        $responseWarga->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.hero.label', 'Total Belanja & Kuota Gas');
        $expectedWarga = app(V12Snapshot::class)->build($warga);
        $this->assertEquals($expectedWarga['hero']['cash_balance'], $responseWarga->json('data.hero.cash_balance'));
        $this->assertEquals($expectedWarga['hero']['value'], $responseWarga->json('data.hero.value'));

        $kpiKeys = array_column($responseWarga->json('data.kpis'), 'key');
        $this->assertContains('spending', $kpiKeys);
        $this->assertNotContains('income', $kpiKeys);
    }
}
