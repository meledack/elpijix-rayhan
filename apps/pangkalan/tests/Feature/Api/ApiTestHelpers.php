<?php

namespace Tests\Feature\Api;

use App\Models\Pelanggan;
use App\Models\Produk;
use App\Models\User;
use Illuminate\Support\Str;

trait ApiTestHelpers
{
    protected function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    protected function kasir(): User
    {
        // Staf non-admin: peran resmi `petugas` (dulu `kasir`).
        return User::factory()->create(['role' => 'petugas']);
    }

    protected function pelangganUser(): User
    {
        $user = User::factory()->create(['role' => 'warga']);
        $this->pelanggan(['user_id' => $user->id, 'nama' => $user->name]);

        return $user;
    }

    protected function token(User $user): string
    {
        return $user->createToken('phpunit')->plainTextToken;
    }

    protected function auth(User $user): array
    {
        return ['Authorization' => 'Bearer '.$this->token($user)];
    }

    protected function produk(array $overrides = []): Produk
    {
        return Produk::create(array_merge([
            'kode_produk' => 'TEST-'.Str::upper(Str::random(8)),
            'nama_produk' => 'Tabung Gas 3 kg Uji',
            'satuan' => 'tabung',
            'harga_beli' => 18000,
            'harga_jual' => 22000,
            'stok' => 10,
            'stok_minimal' => 2,
            'is_aktif' => true,
        ], $overrides));
    }

    protected function pelanggan(array $overrides = []): Pelanggan
    {
        return Pelanggan::create(array_merge([
            'kode_pelanggan' => 'PLG-'.Str::upper(Str::random(8)),
            'nama' => 'Pelanggan Uji',
            'telepon' => '081234567890',
            'alamat' => 'Jl. Uji No. 1',
            'saldo' => 0,
            'status' => 'aktif',
        ], $overrides));
    }
}
