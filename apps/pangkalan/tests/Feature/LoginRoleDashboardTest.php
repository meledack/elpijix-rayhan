<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\V12Bridge;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Login tunggal: satu halaman /login (email + password) untuk semua peran.
 * Setelah masuk, semua peran diarahkan ke Dasbor V12 terpadu (/dasbor/auth?peran=...)
 * dan dasbor peran lama tetap menolak akses lintas peran dengan 403.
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
            'petugas' => ['haijamet@gmail.com', 'dasbor', ['any' => 'auth', 'peran' => 'petugas']],
            'warga' => ['warga@gmail.com', 'dasbor', ['any' => 'auth', 'peran' => 'warga']],
        ];
    }

    private function pengguna(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    private function tujuanDasbor(string $peran): string
    {
        return route('dasbor', ['any' => 'auth', 'peran' => $peran]);
    }

    private function metaContent(TestResponse $response, string $name): string
    {
        $html = (string) $response->getContent();
        if (! preg_match('/<meta name="'.preg_quote($name, '/').'" content="([^"]*)">/', $html, $match)) {
            return '';
        }

        return html_entity_decode($match[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');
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

    public function test_bridge_dasbor_membawa_meta_sso_dan_token_bertanda_tangan(): void
    {
        $bridge = app(V12Bridge::class);

        foreach ($this->akunSeeder() as $peran => [$email, $rute, $parameter]) {
            $user = $this->pengguna($email);
            $response = $this->actingAs($user)->get(route($rute, $parameter));

            $response->assertOk()
                ->assertSee('<meta name="csrf-token"', false)
                ->assertSee('<meta name="elpijix-bridge-logout" content="'.e(route('logout')).'">', false)
                ->assertSee('<meta name="elpijix-bridge-email" content="'.e(strtolower($email)).'">', false)
                ->assertSee('<meta name="elpijix-bridge-role" content="'.$peran.'">', false)
                ->assertSee('<meta name="elpijix-bridge-exp"', false);

            $token = $this->metaContent($response, 'elpijix-bridge-token');
            $this->assertNotSame('', $token);
            $claims = $bridge->verifyToken($token);
            $this->assertNotNull($claims);
            $this->assertSame(strtolower($email), $claims['sub']);
            $this->assertSame($peran, $claims['role']);
            $this->assertSame($user->name, $claims['name']);
        }

        $petugas = $this->pengguna('haijamet@gmail.com');
        $this->actingAs($petugas)
            ->get(route('dasbor', ['any' => 'auth', 'peran' => 'admin']))
            ->assertRedirect($this->tujuanDasbor('petugas'));
    }

    public function test_token_bridge_kedaluwarsa_atau_berubah_ditolak(): void
    {
        $bridge = app(V12Bridge::class);
        $admin = $this->pengguna('gugugaga@gmail.com');
        $expired = $bridge->issueToken($admin, -3600);

        $this->assertNull($bridge->verifyToken($expired));
        $this->assertNull($bridge->verifyToken($bridge->issueToken($admin).'x'));
        $this->assertNull($bridge->verifyToken('bukan-token'));
    }

    public function test_tamu_diarahkan_ke_login_dan_tidak_bisa_membuka_dasbor(): void
    {
        $this->get('/')->assertRedirect(route('login'));

        $this->get('/dasbor/auth')->assertRedirect(route('login'));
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
        $this->actingAs($warga)->get('/backup-database')->assertRedirect($this->tujuanDasbor('warga'));
        $this->actingAs($warga)->getJson('/backup-database')->assertForbidden();

        $petugas = $this->pengguna('haijamet@gmail.com');
        $this->actingAs($petugas)->get('/backup-database')->assertRedirect($this->tujuanDasbor('petugas'));
        $this->actingAs($petugas)->getJson('/backup-database')->assertForbidden();
    }
}
