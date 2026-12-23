<?php

namespace Tests\Feature;

use App\Models\DetailPesanan;
use App\Models\Pesanan;
use App\Models\Transaksi;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Feature\Api\ApiTestHelpers;
use Tests\TestCase;

class RegresiAuditTest extends TestCase
{
    use ApiTestHelpers, DatabaseTransactions;

    public function test_baris_produk_ganda_dari_warga_tidak_membuat_stok_minus(): void
    {
        $gas = $this->produk(['stok' => 10]);

        $this->actingAs($this->pelangganUser())->post('/pesan', [
            'jenis_pesanan' => 'ambil', 'id_produk' => [$gas->id, $gas->id], 'jumlah' => [10, 10],
        ]);

        $this->assertSame(10, (int) $gas->fresh()->stok);
    }

    public function test_baris_produk_ganda_dari_petugas_tidak_membuat_stok_minus(): void
    {
        $gas = $this->produk(['stok' => 10]);

        $this->actingAs($this->kasir())->post('/pesanan', [
            'pelanggan_id' => $this->pelanggan()->id, 'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil', 'id_produk' => [$gas->id, $gas->id], 'jumlah' => [10, 10], 'dibayar' => 0,
        ]);

        $this->assertSame(10, (int) $gas->fresh()->stok);
    }

    public function test_baris_produk_ganda_lewat_api_ditolak(): void
    {
        $gas = $this->produk(['stok' => 10]);

        $this->postJson('/api/v1/pesanan', [
            'pelanggan_id' => $this->pelanggan()->id, 'tanggal' => now()->toDateString(), 'jenis_pesanan' => 'ambil',
            'items' => [['produk_id' => $gas->id, 'jumlah' => 10], ['produk_id' => $gas->id, 'jumlah' => 10]],
        ], $this->auth($this->kasir()))->assertStatus(422);

        $this->assertSame(10, (int) $gas->fresh()->stok);
    }

    public function test_pesanan_batal_tanpa_stok_tidak_mencatat_pemasukan(): void
    {
        $admin = $this->admin();
        $gas = $this->produk(['stok' => 1]);
        $pesanan = Pesanan::create([
            'nomor_pesanan' => 'UJI-BATAL-1', 'pelanggan_id' => $this->pelanggan()->id, 'user_id' => $admin->id,
            'tanggal' => now()->toDateString(), 'jenis_pesanan' => 'ambil', 'status' => 'dibatalkan',
            'total' => 100000, 'dibayar' => 0, 'kembalian' => 0,
        ]);
        DetailPesanan::create([
            'pesanan_id' => $pesanan->id, 'produk_id' => $gas->id, 'jumlah' => 5,
            'harga_satuan' => 20000, 'subtotal' => 100000,
        ]);

        $this->actingAs($admin)->put("/pesanan/{$pesanan->id}/status", ['status' => 'selesai']);

        $this->assertSame('dibatalkan', $pesanan->fresh()->status);
        $this->assertSame(0, Transaksi::where('pesanan_id', $pesanan->id)->count());
    }

    public function test_tautan_whatsapp_memakai_kode_negara_dan_baris_baru(): void
    {
        $warga = $this->pelangganUser();
        $warga->update(['nomor_hp' => '0812-3456-7890']);

        $url = $this->actingAs($this->admin())->postJson('/komunikasi/info', [
            'user_id' => $warga->id, 'judul' => 'Info', 'isi' => 'Halo', 'via_whatsapp' => true,
        ])->json('whatsapp_url');

        $this->assertStringStartsWith('https://wa.me/6281234567890?text=', (string) $url);
        $this->assertStringContainsString('%0AHalo', (string) $url);
    }
}
