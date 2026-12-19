<?php

namespace App\Services;

use App\Models\Notifikasi;
use App\Models\Produk;
use App\Models\User;

/**
 * Peringatan otomatis ketika stok produk menyentuh batas minimal
 * (stok <= stok_minimal) — mencegah pangkalan kehabisan gas di saat ramai.
 */
class StokNotifikasi
{
    /**
     * Kirim notifikasi "stok menipis" ke seluruh staf (admin, kasir, petugas)
     * bila stok produk berada di bawah batas minimal.
     *
     * Deduplikasi: maksimal satu notifikasi per produk per staf per hari,
     * agar penurunan stok beruntun tidak membanjiri lonceng notifikasi.
     */
    public static function peringatkanStokMenipis(Produk $produk): void
    {
        if (! $produk->is_aktif || ! $produk->stokKurangDariMinimal()) {
            return;
        }

        $judul = 'Stok menipis: '.$produk->nama_produk;
        $isi = 'Sisa stok tinggal '.number_format((int) $produk->stok, 0, ',', '.').' '.$produk->satuan
            .' (batas minimal '.number_format((int) $produk->stok_minimal, 0, ',', '.').').'
            .' Segera catat stok masuk atau ajukan pengajuan stok agar tidak kehabisan di saat ramai.';

        User::whereIn('role', ['admin', 'kasir', 'petugas'])
            ->pluck('id')
            ->each(function ($userId) use ($judul, $isi): void {
                $sudahHariIni = Notifikasi::where('user_id', $userId)
                    ->where('judul', $judul)
                    ->whereDate('created_at', today())
                    ->exists();

                if ($sudahHariIni) {
                    return;
                }

                Notifikasi::buat([
                    'user_id' => $userId,
                    'judul' => $judul,
                    'isi' => $isi,
                    'jenis' => 'stok',
                    'tindakan_url' => route('produk.index'),
                ]);
            });
    }
}
