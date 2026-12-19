<?php

namespace Tests\Feature\Api;

use App\Models\Produk;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ProdukApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_staf_bisa_crud_produk(): void
    {
        $admin = $this->admin();
        $headers = $this->auth($admin);

        $create = $this->withHeaders($headers)->postJson('/api/v1/produk', [
            'kode_produk' => 'API-PROD-01',
            'nama_produk' => 'Tabung Gas 3 kg API',
            'satuan' => 'tabung',
            'harga_beli' => 18000,
            'harga_jual' => 22000,
            'stok' => 12,
            'stok_minimal' => 3,
            'is_aktif' => true,
        ]);

        $create->assertCreated()->assertJsonPath('data.kode_produk', 'API-PROD-01');
        $produkId = $create->json('data.id');

        $this->withHeaders($headers)
            ->getJson('/api/v1/produk/'.$produkId)
            ->assertOk()
            ->assertJsonPath('data.status_stok', 'aman');

        $this->withHeaders($headers)->putJson('/api/v1/produk/'.$produkId, [
            'kode_produk' => 'API-PROD-01',
            'nama_produk' => 'Tabung Gas 3 kg API Revisi',
            'satuan' => 'tabung',
            'harga_beli' => 18500,
            'harga_jual' => 23000,
            'stok' => 20,
            'stok_minimal' => 3,
            'is_aktif' => true,
        ])->assertOk()->assertJsonPath('data.harga_jual', 23000);

        $this->withHeaders($headers)
            ->deleteJson('/api/v1/produk/'.$produkId)
            ->assertOk();

        $this->assertDatabaseMissing('produk', ['id' => $produkId]);
    }

    public function test_pelanggan_hanya_melihat_produk_aktif(): void
    {
        $this->produk(['nama_produk' => 'Tabung Gas 3 kg Aktif', 'is_aktif' => true]);
        $this->produk(['nama_produk' => 'Tabung Gas 3 kg Nonaktif', 'is_aktif' => false]);

        $pelanggan = $this->pelangganUser();

        $response = $this->withHeaders($this->auth($pelanggan))
            ->getJson('/api/v1/produk')
            ->assertOk();

        $nama = collect($response->json('data.items'))->pluck('nama_produk');

        $this->assertTrue($nama->contains('Tabung Gas 3 kg Aktif'));
        $this->assertFalse($nama->contains('Tabung Gas 3 kg Nonaktif'));
    }

    public function test_produk_tidak_ditemukan_mengembalikan_amplop_404(): void
    {
        $this->withHeaders($this->auth($this->admin()))
            ->getJson('/api/v1/produk/99999999')
            ->assertStatus(404)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Data atau endpoint tidak ditemukan.');
    }

    public function test_validasi_kode_produk_harus_unik(): void
    {        Produk::create([
            'kode_produk' => 'UNIK-01',
            'nama_produk' => 'Produk Unik',
            'satuan' => 'tabung',
            'harga_beli' => 1,
            'harga_jual' => 2,
            'stok' => 1,
            'stok_minimal' => 1,
            'is_aktif' => true,
        ]);

        $this->withHeaders($this->auth($this->admin()))->postJson('/api/v1/produk', [
            'kode_produk' => 'UNIK-01',
            'nama_produk' => 'Produk Duplikat',
            'satuan' => 'tabung',
            'harga_beli' => 1,
            'harga_jual' => 2,
            'stok' => 1,
            'stok_minimal' => 1,
            'is_aktif' => true,
        ])->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonValidationErrors('kode_produk');
    }
}
