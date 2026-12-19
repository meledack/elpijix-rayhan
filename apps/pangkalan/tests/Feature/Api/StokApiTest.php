<?php

namespace Tests\Feature\Api;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class StokApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_stok_masuk_menambah_stok_dan_mencatat_pengeluaran(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 5, 'harga_beli' => 18000]);

        $response = $this->withHeaders($this->auth($admin))->postJson('/api/v1/stok-masuk', [
            'tanggal' => now()->toDateString(),
            'produk_id' => $produk->id,
            'jumlah' => 10,
            'keterangan' => 'Kiriman distributor',
        ]);

        $response->assertCreated()->assertJsonPath('data.jumlah', 10);
        $stokMasukId = $response->json('data.id');

        $this->assertSame(15, $produk->fresh()->stok);
        $this->assertDatabaseHas('transaksi', [
            'referensi_id' => 'stok_masuk:'.$stokMasukId,
            'jenis' => 'pengeluaran',
            'kategori' => 'Kulakan Stok',
            'nominal' => 180000,
        ]);
    }

    public function test_validasi_jumlah_stok_masuk_minimal_satu(): void
    {
        $admin = $this->admin();
        $produk = $this->produk();

        $this->withHeaders($this->auth($admin))->postJson('/api/v1/stok-masuk', [
            'tanggal' => now()->toDateString(),
            'produk_id' => $produk->id,
            'jumlah' => 0,
        ])->assertStatus(422)->assertJsonValidationErrors('jumlah');
    }

    public function test_admin_menyetujui_pengajuan_stok(): void
    {
        $kasir = $this->kasir();
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 5]);

        $create = $this->withHeaders($this->auth($kasir))->postJson('/api/v1/pengajuan-stok', [
            'tanggal' => now()->toDateString(),
            'catatan' => 'Restock mingguan',
            'items' => [
                ['produk_id' => $produk->id, 'jumlah' => 10, 'harga_beli_satuan' => 18000],
            ],
        ])->assertCreated()->assertJsonPath('data.total', 180000);

        $pengajuanId = $create->json('data.id');

        $this->withHeaders($this->auth($kasir))
            ->postJson('/api/v1/pengajuan-stok/'.$pengajuanId.'/setujui')
            ->assertStatus(403);

        $this->app['auth']->forgetGuards();

        $this->withHeaders($this->auth($admin))
            ->postJson('/api/v1/pengajuan-stok/'.$pengajuanId.'/setujui')
            ->assertOk()
            ->assertJsonPath('data.status', 'disetujui');

        $this->assertSame(15, $produk->fresh()->stok);
        $this->assertDatabaseHas('transaksi', [
            'referensi_id' => 'pengajuan_stok:'.$pengajuanId,
            'jenis' => 'pengeluaran',
            'kategori' => 'Pengajuan Stok',
            'nominal' => 180000,
        ]);
    }

    public function test_admin_menolak_pengajuan_stok_tanpa_mengubah_stok(): void
    {
        $admin = $this->admin();
        $produk = $this->produk(['stok' => 5]);

        $create = $this->withHeaders($this->auth($admin))->postJson('/api/v1/pengajuan-stok', [
            'tanggal' => now()->toDateString(),
            'items' => [
                ['produk_id' => $produk->id, 'jumlah' => 10, 'harga_beli_satuan' => 18000],
            ],
        ])->assertCreated();

        $pengajuanId = $create->json('data.id');

        $this->withHeaders($this->auth($admin))
            ->postJson('/api/v1/pengajuan-stok/'.$pengajuanId.'/tolak')
            ->assertOk()
            ->assertJsonPath('data.status', 'ditolak');

        $this->assertSame(5, $produk->fresh()->stok);
        $this->assertDatabaseMissing('transaksi', ['referensi_id' => 'pengajuan_stok:'.$pengajuanId]);
    }
}
