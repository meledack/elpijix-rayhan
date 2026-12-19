<?php

namespace Tests\Feature\Api;

use App\Models\Transaksi;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransaksiApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_staf_mencatat_dan_menghapus_transaksi_manual(): void
    {
        $admin = $this->admin();

        $create = $this->withHeaders($this->auth($admin))->postJson('/api/v1/transaksi', [
            'tanggal' => now()->toDateString(),
            'jenis' => 'pengeluaran',
            'kategori' => 'Operasional',
            'nominal' => 25000,
            'keterangan' => 'Bensin kendaraan antar',
        ]);

        $create->assertCreated()
            ->assertJsonPath('data.jenis', 'pengeluaran')
            ->assertJsonPath('data.nominal', 25000)
            ->assertJsonPath('data.otomatis', false);

        $transaksiId = $create->json('data.id');

        $this->assertDatabaseHas('transaksi', [
            'id' => $transaksiId,
            'user_id' => $admin->id,
            'kategori' => 'Operasional',
        ]);

        $this->withHeaders($this->auth($admin))
            ->deleteJson('/api/v1/transaksi/'.$transaksiId)
            ->assertOk();

        $this->assertDatabaseMissing('transaksi', ['id' => $transaksiId]);
    }

    public function test_transaksi_otomatis_tidak_bisa_dihapus_manual(): void
    {
        $admin = $this->admin();

        $transaksi = Transaksi::create([
            'nomor_transaksi' => 'TRX-AUTO-'.Str::upper(Str::random(6)),
            'tanggal' => now()->toDateString(),
            'jenis' => 'pemasukan',
            'kategori' => 'Penjualan Gas',
            'nominal' => 44000,
            'referensi_id' => 'pesanan:uji-'.Str::random(6),
            'user_id' => $admin->id,
        ]);

        $this->withHeaders($this->auth($admin))
            ->deleteJson('/api/v1/transaksi/'.$transaksi->id)
            ->assertStatus(409)
            ->assertJsonPath('success', false);

        $this->assertDatabaseHas('transaksi', ['id' => $transaksi->id]);
    }

    public function test_laporan_ringkasan_menghitung_pemasukan_pengeluaran_dan_laba(): void
    {
        $admin = $this->admin();

        Transaksi::create([
            'nomor_transaksi' => 'TRX-UJI-IN-'.Str::upper(Str::random(6)),
            'tanggal' => '2099-01-05',
            'jenis' => 'pemasukan',
            'kategori' => 'Penjualan Gas',
            'nominal' => 100000,
            'user_id' => $admin->id,
        ]);

        Transaksi::create([
            'nomor_transaksi' => 'TRX-UJI-OUT-'.Str::upper(Str::random(6)),
            'tanggal' => '2099-01-06',
            'jenis' => 'pengeluaran',
            'kategori' => 'Operasional',
            'nominal' => 40000,
            'user_id' => $admin->id,
        ]);

        $this->withHeaders($this->auth($admin))
            ->getJson('/api/v1/laporan/ringkasan?dari=2099-01-01&sampai=2099-01-31')
            ->assertOk()
            ->assertJsonPath('data.pemasukan', 100000)
            ->assertJsonPath('data.pengeluaran', 40000)
            ->assertJsonPath('data.laba', 60000)
            ->assertJsonPath('data.jumlah_transaksi', 2);
    }

    public function test_daftar_transaksi_memuat_ringkasan_dan_filter_jenis(): void
    {
        $admin = $this->admin();

        Transaksi::create([
            'nomor_transaksi' => 'TRX-UJI-LIST-'.Str::upper(Str::random(6)),
            'tanggal' => '2099-02-03',
            'jenis' => 'pemasukan',
            'kategori' => 'Penjualan Gas',
            'nominal' => 66000,
            'user_id' => $admin->id,
        ]);

        $response = $this->withHeaders($this->auth($admin))
            ->getJson('/api/v1/transaksi?dari=2099-02-01&sampai=2099-02-28&jenis=pemasukan')
            ->assertOk()
            ->assertJsonPath('data.ringkasan.pemasukan', 66000)
            ->assertJsonPath('data.ringkasan.pengeluaran', 0)
            ->assertJsonPath('data.ringkasan.saldo', 66000);

        $this->assertNotEmpty($response->json('data.items'));
    }
}
