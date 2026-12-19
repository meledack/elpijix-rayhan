<?php

namespace Tests\Feature\Api;

use App\Models\Pelanggan;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class PelangganApiTest extends TestCase
{
    use ApiTestHelpers;
    use DatabaseTransactions;

    public function test_staf_bisa_crud_pelanggan(): void
    {
        $admin = $this->admin();
        $headers = $this->auth($admin);

        $create = $this->withHeaders($headers)->postJson('/api/v1/pelanggan', [
            'kode_pelanggan' => 'PLG-API-01',
            'nama' => 'Ibu Siti',
            'telepon' => '081234567890',
            'no_hp' => '081234567890',
            'alamat' => 'Jl. Kenanga No. 8',
            'saldo' => 0,
            'status' => 'aktif',
        ]);

        $create->assertCreated()
            ->assertJsonPath('data.kode_pelanggan', 'PLG-API-01')
            ->assertJsonPath('data.nama', 'Ibu Siti');

        $pelangganId = $create->json('data.id');

        $this->withHeaders($headers)
            ->getJson('/api/v1/pelanggan/'.$pelangganId)
            ->assertOk()
            ->assertJsonPath('data.nama', 'Ibu Siti');

        $this->withHeaders($headers)->putJson('/api/v1/pelanggan/'.$pelangganId, [
            'kode_pelanggan' => 'PLG-API-01',
            'nama' => 'Ibu Siti Revisi',
            'telepon' => '089999999999',
            'no_hp' => '089999999999',
            'alamat' => 'Jl. Kenanga No. 9',
            'saldo' => 5000,
            'status' => 'aktif',
        ])->assertOk()
            ->assertJsonPath('data.nama', 'Ibu Siti Revisi')
            ->assertJsonPath('data.saldo', 5000);

        $this->withHeaders($headers)
            ->deleteJson('/api/v1/pelanggan/'.$pelangganId)
            ->assertOk();

        $this->assertDatabaseMissing('pelanggan', ['id' => $pelangganId]);
    }

    public function test_kode_pelanggan_harus_unik(): void
    {
        $this->pelanggan(['kode_pelanggan' => 'PLG-DUP-01']);

        $this->withHeaders($this->auth($this->admin()))->postJson('/api/v1/pelanggan', [
            'kode_pelanggan' => 'PLG-DUP-01',
            'nama' => 'Pelanggan Duplikat',
            'telepon' => '081200000000',
            'alamat' => 'Jl. Duplikat No. 1',
            'saldo' => 0,
            'status' => 'aktif',
        ])->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonValidationErrors('kode_pelanggan');
    }

    public function test_pelanggan_dengan_riwayat_pesanan_tidak_bisa_dihapus(): void
    {
        $pelanggan = $this->pelanggan();
        $this->pesananUntuk($pelanggan);

        $this->withHeaders($this->auth($this->admin()))
            ->deleteJson('/api/v1/pelanggan/'.$pelanggan->id)
            ->assertStatus(409)
            ->assertJsonPath('success', false);

        $this->assertDatabaseHas('pelanggan', ['id' => $pelanggan->id]);
    }

    protected function pesananUntuk(Pelanggan $pelanggan): void
    {
        $produk = $this->produk();
        $user = $this->admin();

        \App\Models\Pesanan::create([
            'nomor_pesanan' => 'ORD-UJI-'.uniqid(),
            'pelanggan_id' => $pelanggan->id,
            'user_id' => $user->id,
            'tanggal' => now()->toDateString(),
            'jenis_pesanan' => 'ambil',
            'status' => 'diproses',
            'total' => 22000,
            'dibayar' => 0,
            'kembalian' => 0,
        ]);
    }
}
