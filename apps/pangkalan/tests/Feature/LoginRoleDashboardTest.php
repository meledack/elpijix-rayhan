<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * Login tunggal: satu halaman /login (email + password) untuk semua peran.
 * Setelah masuk, pengguna diarahkan ke dasbor sesuai peran akun, dan akses ke
 * dasbor peran lain ditolak tegas 403.
 */
class LoginRoleDashboardTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * Akun seeder resmi => tujuan dasbor peran.
     *
     * @return array<string, array{0: string, 1: string, 2: array<string, string>}>
     */
    private function akunSeeder(): array
    {
        return [
            'admin' => ['gugugaga@gmail.com', 'dasbor', ['any' => 'auth', 'peran' => 'admin']],
            'petugas' => ['haijamet@gmail.com', 'dashboard.petugas', []],
            'warga' => ['warga@gmail.com', 'dashboard.warga', []],
        ];
    }

    private function pengguna(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    public function test_login_akun_seeder_diarahkan_ke_dasbor_sesuai_peran(): void
    {
        foreach ($this->akunSeeder() as $peran => [$email, $rute, $parameter]) {
            $this->assertSame($peran, $this->pengguna($email)->role);

            $this->post('/login', [
                'email' => $email,
                'password' => 'password',
            ])->assertRedirect(route($rute, $parameter));

            $this->assertAuthenticated();
            $this->post('/logout')->assertRedirect(route('login'));
            $this->assertGuest();
        }
    }

    public function test_halaman_awal_dan_dasbor_diarahkan_sesuai_peran(): void
    {
        foreach ($this->akunSeeder() as [$email, $rute, $parameter]) {
            $user = $this->pengguna($email);
            $tujuan = route($rute, $parameter);

            $this->actingAs($user)->get('/')->assertRedirect($tujuan);
            $this->actingAs($user)->get('/dashboard')->assertRedirect($tujuan);
            $this->actingAs($user)->get($tujuan)->assertOk();
        }
    }

    public function test_dasbor_peran_lain_ditolak_403(): void
    {
        $akun = $this->akunSeeder();

        foreach ($akun as $peran => [$email]) {
            $user = $this->pengguna($email);

            foreach (array_keys($akun) as $lain) {
                if ($lain === $peran) {
                    continue;
                }

                $this->actingAs($user)->get('/dashboard/'.$lain)->assertForbidden();
                $this->actingAs($user)->getJson('/dashboard/'.$lain)->assertForbidden();
            }
        }
    }

    public function test_bridge_dasbor_membawa_email_pengguna_laravel(): void
    {
        $admin = $this->pengguna('gugugaga@gmail.com');
        $this->actingAs($admin)
            ->get(route('dasbor', ['any' => 'auth', 'peran' => 'admin']))
            ->assertOk()
            ->assertSee('<meta name="elpijix-bridge-email" content="gugugaga@gmail.com">', false);

        $petugas = $this->pengguna('haijamet@gmail.com');
        $this->actingAs($petugas)
            ->get(route('dasbor', ['any' => 'auth', 'peran' => 'admin']))
            ->assertRedirect(route('dasbor', ['any' => 'auth', 'peran' => 'petugas']));
    }

    public function test_tamu_diarahkan_ke_login_dan_tidak_bisa_membuka_dasbor(): void
    {
        $this->get('/')->assertRedirect(route('login'));

        foreach (['admin', 'petugas', 'warga'] as $peran) {
            $this->get('/dashboard/'.$peran)->assertRedirect(route('login'));
        }

        $this->get('/login')
            ->assertOk()
            ->assertSee('name="email"', false)
            ->assertSee('name="password"', false)
            ->assertSee('name="remember"', false)
            ->assertSee('Ingat saya');
    }

    public function test_halaman_lain_tetap_dialihkan_ke_dasbor_sesuai_peran(): void
    {
        $warga = $this->pengguna('warga@gmail.com');
        $this->actingAs($warga)->get('/backup-database')->assertRedirect(route('dashboard.warga'));
        $this->actingAs($warga)->getJson('/backup-database')->assertForbidden();

        $petugas = $this->pengguna('haijamet@gmail.com');
        $this->actingAs($petugas)->get('/backup-database')->assertRedirect(route('dashboard.petugas'));
        $this->actingAs($petugas)->getJson('/backup-database')->assertForbidden();
    }
}
