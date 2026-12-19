<?php

namespace Tests\Feature\Api;

use App\Models\DetailPesanan;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class PesananApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();

        Setting::simpanHargaGas3kg(22000);
    }

    public function test_staf_membuat_pesanan_mengurangi_stok_dan_mencatat_pemasukan(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 10]);
        $pelanggan = $this->pelanggan();

        $response = $this->withHeaders($this->auth($admin))->postJson('/api/v1/pesanan', [
            'pelanggan_id' => $pelanggan->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'items' => [
                ['produk_id' => $produk->id, 'jumlah' => 2],
            ],
            'dibayar' => 50000,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.total', 44000)
            ->assertJsonPath('data.dibayar', 50000)
            ->assertJsonPath('data.kembalian', 6000)
            ->assertJsonPath('data.status', 'diproses');

        $pesananId = $response->json('data.id');

        $this->assertSame(8, $produk->fresh()->stok);
        $this->assertDatabaseHas('transaksi', [
            'referensi_id' => 'pesanan:'.$pesananId,
            'jenis' => 'pemasukan',
            'nominal' => 44000,
        ]);
    }

    public function test_status_selesai_mencatat_pelunasan_dan_tidak_bisa_dihapus(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 10]);
        $pelanggan = $this->pelanggan();

        $create = $this->withHeaders($this->auth($admin))->postJson('/api/v1/pesanan', [
            'pelanggan_id' => $pelanggan->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'items' => [['produk_id' => $produk->id, 'jumlah' => 1]],
            'dibayar' => 0,
        ])->assertCreated();

        $pesananId = $create->json('data.id');

        $this->withHeaders($this->auth($admin))
            ->patchJson('/api/v1/pesanan/'.$pesananId.'/status', ['status' => 'selesai'])
            ->assertOk()
            ->assertJsonPath('data.status', 'selesai')
            ->assertJsonPath('data.dibayar', 22000)
            ->assertJsonPath('data.kembalian', 0);

        $this->assertDatabaseHas('transaksi', [
            'referensi_id' => 'pesanan:'.$pesananId,
            'nominal' => 22000,
        ]);

        $this->withHeaders($this->auth($admin))
            ->deleteJson('/api/v1/pesanan/'.$pesananId)
            ->assertStatus(409);
    }

    public function test_pembatalan_mengembalikan_stok_dan_menghapus_pemasukan(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 10]);
        $pelanggan = $this->pelanggan();

        $create = $this->withHeaders($this->auth($admin))->postJson('/api/v1/pesanan', [
            'pelanggan_id' => $pelanggan->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'items' => [['produk_id' => $produk->id, 'jumlah' => 2]],
            'dibayar' => 0,
        ])->assertCreated();

        $pesananId = $create->json('data.id');
        $this->assertSame(8, $produk->fresh()->stok);

        $this->withHeaders($this->auth($admin))
            ->patchJson('/api/v1/pesanan/'.$pesananId.'/status', ['status' => 'dibatalkan'])
            ->assertOk()
            ->assertJsonPath('data.status', 'dibatalkan');

        $this->assertSame(10, $produk->fresh()->stok);
        $this->assertDatabaseMissing('transaksi', ['referensi_id' => 'pesanan:'.$pesananId]);
    }

    public function test_hapus_pesanan_mengembalikan_stok(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 10]);
        $pelanggan = $this->pelanggan();

        $create = $this->withHeaders($this->auth($admin))->postJson('/api/v1/pesanan', [
            'pelanggan_id' => $pelanggan->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'items' => [['produk_id' => $produk->id, 'jumlah' => 3]],
            'dibayar' => 0,
        ])->assertCreated();

        $pesananId = $create->json('data.id');
        $this->assertSame(7, $produk->fresh()->stok);

        $this->withHeaders($this->auth($admin))
            ->deleteJson('/api/v1/pesanan/'.$pesananId)
            ->assertOk();

        $this->assertSame(10, $produk->fresh()->stok);
        $this->assertDatabaseMissing('transaksi', ['referensi_id' => 'pesanan:'.$pesananId]);
    }

    public function test_pelanggan_bisa_membatalkan_pesanan_sendiri_yang_menunggu(): void
    {
        $user = $this->pelangganUser();
        $pelanggan = $user->pelanggan()->firstOrFail();
        $produk = $this->produk(['stok' => 8]);

        $pesanan = Pesanan::create([
            'nomor_pesanan' => 'ORD-TEST-'.uniqid(),
            'pelanggan_id' => $pelanggan->id,
            'user_id' => $user->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'status' => 'menunggu_konfirmasi',
            'total' => 44000,
            'dibayar' => 0,
            'kembalian' => 0,
        ]);

        DetailPesanan::create([
            'pesanan_id' => $pesanan->id,
            'produk_id' => $produk->id,
            'jumlah' => 2,
            'harga_satuan' => 22000,
            'subtotal' => 44000,
        ]);

        $this->withHeaders($this->auth($user))
            ->postJson('/api/v1/pesanan-saya/'.$pesanan->id.'/batalkan')
            ->assertOk()
            ->assertJsonPath('data.status', 'dibatalkan');

        $this->assertSame(10, $produk->fresh()->stok);
    }

    public function test_pelanggan_tidak_bisa_membatalkan_pesanan_orang_lain(): void
    {
        $pemilik = $this->pelangganUser();
        $lain = $this->pelangganUser();
        $pelanggan = $pemilik->pelanggan()->firstOrFail();
        $produk = $this->produk(['stok' => 8]);

        $pesanan = Pesanan::create([
            'nomor_pesanan' => 'ORD-TEST-'.uniqid(),
            'pelanggan_id' => $pelanggan->id,
            'user_id' => $pemilik->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'status' => 'menunggu_konfirmasi',
            'total' => 22000,
            'dibayar' => 0,
            'kembalian' => 0,
        ]);

        DetailPesanan::create([
            'pesanan_id' => $pesanan->id,
            'produk_id' => $produk->id,
            'jumlah' => 1,
            'harga_satuan' => 22000,
            'subtotal' => 22000,
        ]);

        $this->withHeaders($this->auth($lain))
            ->postJson('/api/v1/pesanan-saya/'.$pesanan->id.'/batalkan')
            ->assertStatus(404);
    }
}
