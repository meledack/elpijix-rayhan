<?php

namespace App\Http\Controllers;

use App\Models\Produk;
use App\Models\StokMasuk;
use App\Models\Transaksi;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class StokMasukController extends Controller
{
    /**
     * Halaman Stok Masuk: input barang masuk (mis. Senin gas masuk 100 tabung)
     * → stok produk langsung bertambah, lengkap dengan riwayat perubahan.
     */
    public function index(Request $request): View
    {
        $stokMasuks = StokMasuk::with(['produk', 'petugas'])
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(10)
            ->withQueryString();

        return view('stok_masuk.index', [
            'stokMasuks' => $stokMasuks,
            'produks' => Produk::where('is_aktif', true)->orderBy('nama_produk')->get(),
            'tanggal' => now()->toDateString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validator = Validator::make($request->all(), [
            'tanggal' => ['required', 'date'],
            'produk_id' => ['required', 'integer', 'exists:produk,id'],
            'jumlah' => ['required', 'integer', 'min:1', 'max:100000'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ]);

        if ($validator->fails()) {
            throw ValidationException::withMessages($validator->errors()->toArray());
        }

        $data = $validator->validated();

        DB::transaction(function () use ($data, $request) {
            $produk = Produk::lockForUpdate()->findOrFail($data['produk_id']);

            // Stok langsung terisi bertambah.
            $produk->increment('stok', (int) $data['jumlah']);

            $stokMasuk = StokMasuk::create([
                'produk_id' => $produk->id,
                'user_id' => $request->user()->id,
                'tanggal' => $data['tanggal'],
                'jumlah' => (int) $data['jumlah'],
                'keterangan' => $data['keterangan'] ?? null,
            ]);

            // --- Pencatatan pengeluaran otomatis (Kulakan Stok) ---
            // Nominal = jumlah × harga beli produk; referensi_id mencegah
            // pencatatan ganda bila form dikirim dua kali.
            $totalBiaya = (int) $produk->harga_beli * (int) $data['jumlah'];
            $keteranganTambahan = $data['keterangan'] ?? '';

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => $data['tanggal'],
                'jenis' => 'pengeluaran',
                'kategori' => 'Kulakan Stok',
                'nominal' => $totalBiaya,
                'referensi_id' => 'stok_masuk:'.$stokMasuk->id,
                'keterangan' => 'Kulakan '.$produk->nama_produk.' × '.number_format((int) $data['jumlah'], 0, ',', '.')
                    .' @ Rp '.number_format((int) $produk->harga_beli, 0, ',', '.')
                    .($keteranganTambahan !== '' ? ' — '.$keteranganTambahan : ''),
                'user_id' => $request->user()->id,
            ]);
        });

        $produk = Produk::find($data['produk_id']);

        return redirect()->route('stok_masuk.index')
            ->with('sukses', 'Stok masuk '.number_format((int) $data['jumlah'], 0, ',', '.').' unit tercatat — pengeluaran Kulakan Stok otomatis masuk pembukuan. Stok '.$produk->nama_produk.' sekarang '.$produk->stok.'.');
    }

    /** Nomor transaksi otomatis TRX-YYYYMMDD-XXXX (unik). */
    private function nomorTransaksiOtomatis(): string
    {
        $prefix = 'TRX-'.now()->format('Ymd').'-';

        $terakhir = Transaksi::where('nomor_transaksi', 'like', $prefix.'%')
            ->orderByDesc('nomor_transaksi')
            ->value('nomor_transaksi');

        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }
}
