<?php

namespace Tests\Feature\Api;

use App\Models\Pelanggan;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_login_mengembalikan_token_dan_profil(): void
    {
        $user = User::factory()->create([
            'email' => 'api-login@example.test',
            'password' => 'password123',
            'role' => 'admin',
        ]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password123',
            'device_name' => 'phpunit',
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', $user->email)
            ->assertJsonPath('data.token_type', 'Bearer');

        $this->assertNotEmpty($response->json('data.token'));
        $this->assertDatabaseHas('personal_access_tokens', ['name' => 'phpunit']);
    }

    public function test_login_menolak_kredensial_salah(): void
    {
        User::factory()->create(['email' => 'api-salah@example.test', 'password' => 'password123']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'api-salah@example.test',
            'password' => 'salah',
        ])->assertStatus(401)->assertJsonPath('success', false);
    }

    public function test_endpoint_terlindungi_memerlukan_token(): void
    {
        $this->getJson('/api/v1/produk')
            ->assertStatus(401)
            ->assertJsonPath('success', false);

        $this->getJson('/api/v1/dashboard')
            ->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_pelanggan_tidak_bisa_mengakses_endpoint_staf(): void
    {
        $pelanggan = $this->pelangganUser();

        $this->withHeaders($this->auth($pelanggan))
            ->getJson('/api/v1/pelanggan')
            ->assertStatus(403)
            ->assertJsonPath('success', false);

        $this->withHeaders($this->auth($pelanggan))
            ->postJson('/api/v1/produk', [
                'kode_produk' => 'HACK-01',
                'nama_produk' => 'Produk Tidak Sah',
                'satuan' => 'tabung',
                'harga_beli' => 1,
                'harga_jual' => 1,
                'stok' => 1,
                'stok_minimal' => 1,
            ])
            ->assertStatus(403);
    }

    public function test_register_membuat_akun_pelanggan_dan_token(): void
    {
        $email = 'api-register-'.uniqid().'@example.test';

        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Warga Baru',
            'email' => $email,
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'telepon' => '081200001111',
            'alamat' => 'Jl. Baru No. 2',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.role', 'pelanggan')
            ->assertJsonPath('data.user.email', $email);

        $this->assertNotEmpty($response->json('data.token'));
        $this->assertDatabaseHas('users', ['email' => $email, 'role' => 'pelanggan']);
        $this->assertDatabaseHas('pelanggan', ['nama' => 'Warga Baru']);
    }

    public function test_logout_mencabut_token_yang_dipakai(): void
    {
        $user = $this->admin();
        $token = $this->token($user);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }
}
