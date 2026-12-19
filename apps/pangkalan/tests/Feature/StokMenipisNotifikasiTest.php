<?php

namespace Tests\Feature;

use App\Models\Notifikasi;
use App\Models\Produk;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Pengujian notifikasi otomatis saat stok menyentuh batas minimal.
 *
 * Seluruh data uji dibungkus transaksi database dan di-rollback otomatis
 * sehingga tidak pernah menyisakan baris di database aplikasi.
 */
class StokMenipisNotifikasiTest extends TestCase
{
    private const KODE_UJI = 'TSK-MENIPIS';

    private const NAMA_UJI = 'Tabung Uji Menipis';

    protected function setUp(): void
    {
        parent::setUp();

        DB::beginTransaction();
    }

    protected function tearDown(): void
    {
        DB::rollBack();

        parent::tearDown();
    }

    public function test_stok_di_bawah_minimal_memicu_notifikasi_ke_seluruh_staf(): void
    {
        $produk = $this->buatProdukUji(stok: 2, stokMinimal: 5);

        $judul = 'Stok menipis: '.self::NAMA_UJI;
        $jumlahStaf = User::whereIn('role', ['admin', 'kasir', 'petugas'])->count();

        // Seluruh staf menerima peringatan…
        $this->assertSame($jumlahStaf, Notifikasi::where('judul', $judul)->count());

        // …sedangkan pelanggan tidak menerima notifikasi operasional.
        $idPelanggan = User::where('role', 'pelanggan')->pluck('id');
        $this->assertSame(0, Notifikasi::where('judul', $judul)->whereIn('user_id', $idPelanggan)->count());

        // Deduplikasi: penurunan stok beruntun pada hari yang sama
        // tidak menggandakan notifikasi di lonceng.
        $produk->decrement('stok', 1);
        $this->assertSame($jumlahStaf, Notifikasi::where('judul', $judul)->count());

        // Notifikasi memakai jenis "stok" dan menautkan ke menu Produk & Stok.
        $notifikasi = Notifikasi::where('judul', $judul)->firstOrFail();
        $this->assertSame('stok', $notifikasi->jenis);
        $this->assertNotEmpty($notifikasi->tindakan_url);
        $this->assertFalse($notifikasi->dibaca);
    }

    public function test_stok_aman_tidak_memicu_notifikasi(): void
    {
        $this->buatProdukUji(stok: 100, stokMinimal: 5);

        $this->assertSame(
            0,
            Notifikasi::where('judul', 'Stok menipis: '.self::NAMA_UJI)->count()
        );
    }

    public function test_edit_manual_stok_juga_memicu_peringatan(): void
    {
        $produk = $this->buatProdukUji(stok: 50, stokMinimal: 5);

        // Staf mengubah stok lewat form Produk (edit manual) → stok jatuh di bawah minimal.
        $produk->update(['stok' => 3]);

        $this->assertSame(
            User::whereIn('role', ['admin', 'kasir', 'petugas'])->count(),
            Notifikasi::where('judul', 'Stok menipis: '.self::NAMA_UJI)->count()
        );
    }

    private function buatProdukUji(int $stok, int $stokMinimal): Produk
    {
        return Produk::create([
            'kode_produk' => self::KODE_UJI,
            'nama_produk' => self::NAMA_UJI,
            'satuan' => 'tabung',
            'harga_beli' => 18000,
            'harga_jual' => 22000,
            'stok' => $stok,
            'stok_minimal' => $stokMinimal,
            'is_aktif' => true,
        ]);
    }
}
