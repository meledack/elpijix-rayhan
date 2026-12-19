<?php

namespace App\Http\Controllers;

use App\Models\DetailPesanan;
use App\Models\Pelanggan;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class PesananController extends Controller
{
    public function index(Request $request): View
    {
        $q = $request->string('q')->toString();
        $status = $request->string('status')->toString();
        $jenis = $request->string('jenis')->toString();

        $pesanans = Pesanan::with(['pelanggan', 'detail.produk'])
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('nomor_pesanan', 'like', "%{$q}%")
                    ->orWhereHas('pelanggan', fn ($a) => $a->where('nama', 'like', "%{$q}%"));
            }))
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->when($jenis !== '', fn ($query) => $query->where('jenis_pesanan', $jenis))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(10)
            ->withQueryString();

        return view('pesanan.index', compact('pesanans', 'q', 'status', 'jenis'));
    }

    public function create(): View
    {
        return view('pesanan.form', [
            'pesanan' => new Pesanan,
            'pelanggans' => Pelanggan::where('status', 'aktif')->orderBy('nama')->get(),
            // Yang dijual hanya Tabung Gas Elpiji 3 kg.
            'produks' => Produk::where('is_aktif', true)->dijual()->orderBy('nama_produk')->get(),
            'tanggal' => now()->toDateString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validator = Validator::make($request->all(), [
            'pelanggan_id' => ['required', 'integer', 'exists:pelanggan,id'],
            'tanggal' => ['required', 'date'],
            'jenis_pesanan' => ['required', 'in:antar,ambil'],
            'alamat_pengiriman' => ['required_if:jenis_pesanan,antar', 'nullable', 'string', 'max:500'],
            'id_produk' => ['required', 'array', 'min:1'],
            'id_produk.*' => ['integer', 'exists:produk,id'],
            'jumlah.*' => ['required', 'integer', 'min:0'],
            'dibayar' => ['required', 'integer', 'min:0'],
            'catatan' => ['nullable', 'string', 'max:500'],
        ]);

        if ($validator->fails()) {
            throw ValidationException::withMessages($validator->errors()->toArray());
        }

        $data = $validator->validated();

        DB::beginTransaction();

        try {
            $total = 0;
            $baris = [];

            foreach ($data['id_produk'] as $indeks => $idProduk) {
                $produk = Produk::lockForUpdate()->find($idProduk);
                $jumlah = (int) ($data['jumlah'][$indeks] ?? 1);

                if ($jumlah < 1) {
                    continue; // baris kosong diabaikan
                }

                if (! $produk->isDijual()) {
                    throw ValidationException::withMessages([
                        'id_produk' => 'Hanya Tabung Gas Elpiji 3 kg yang dijual — "'.$produk->nama_produk.'" tidak dapat dipesan.',
                    ]);
                }

                if ($produk->stok < $jumlah) {
                    throw ValidationException::withMessages([
                        'jumlah.*' => 'Stok "'.$produk->nama_produk.'" tidak mencukupi (tersisa '.$produk->stok.').',
                    ]);
                }

                // Harga jual mengikuti pengaturan harga aktif (tabel settings).
                $harga = Setting::hargaUntuk($produk);
                $subtotal = $harga * $jumlah;
                $total += $subtotal;

                $baris[] = [
                    'produk' => $produk,
                    'jumlah' => $jumlah,
                    'subtotal' => $subtotal,
                    'harga' => $harga,
                ];
            }

            if (count($baris) === 0) {
                throw ValidationException::withMessages([
                    'id_produk' => 'Pilih minimal satu produk dengan jumlah lebih dari 0.',
                ]);
            }

            $dibayar = (int) $data['dibayar'];
            $kembalian = max(0, $dibayar - $total);

            $pesanan = Pesanan::create([
                'nomor_pesanan' => $this->nomorOtomatis(),
                'pelanggan_id' => $data['pelanggan_id'],
                'user_id' => $request->user()->id,
                'tanggal' => $data['tanggal'],
                'jenis_pesanan' => $data['jenis_pesanan'],
                'alamat_pengiriman' => $data['alamat_pengiriman'] ?? null,
                'status' => 'diproses',
                'total' => $total,
                'dibayar' => $dibayar,
                'kembalian' => $kembalian,
                'catatan' => $data['catatan'] ?? null,
            ]);

            foreach ($baris as $b) {
                $b['produk']->decrement('stok', $b['jumlah']);

                DetailPesanan::create([
                    'pesanan_id' => $pesanan->id,
                    'produk_id' => $b['produk']->id,
                    'jumlah' => $b['jumlah'],
                    'harga_satuan' => $b['harga'],
                    'subtotal' => $b['subtotal'],
                ]);
            }

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => $data['tanggal'],
                'jenis' => 'pemasukan',
                'kategori' => 'Penjualan Gas',
                'nominal' => $total,
                'pesanan_id' => $pesanan->id,
                'referensi_id' => 'pesanan:'.$pesanan->id,
                'keterangan' => 'Pesanan '.$pesanan->nomor_pesanan.' ('.$pesanan->jenis_pesanan.')',
                'user_id' => $request->user()->id,
            ]);

            DB::commit();

            return redirect()->route('pesanan.show', $pesanan)
                ->with('sukses', 'Pesanan '.$pesanan->nomor_pesanan.' berhasil dibuat. Total Rp '.number_format($total, 0, ',', '.'));
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }
    }

    public function show(Pesanan $pesanan): View
    {
        $pesanan->load(['pelanggan', 'detail.produk', 'transaksi', 'kasir']);

        return view('pesanan.show', compact('pesanan'));
    }

    /** Struk pembayaran siap cetak (lebar 80 mm, gaya struk toko). */
    public function struk(Pesanan $pesanan): View
    {
        $pesanan->load(['pelanggan', 'detail.produk', 'transaksi', 'kasir']);

        return view('pesanan.struk', [
            'pesanan' => $pesanan,
            'kembaliUrl' => route('pesanan.show', $pesanan),
        ]);
    }

    public function updateStatus(Request $request, Pesanan $pesanan): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:menunggu_konfirmasi,diproses,dalam_perjalanan,selesai,dibatalkan'],
            'catatan_admin' => ['nullable', 'string', 'max:500'],
        ]);

        $baru = $data['status'];
        $lama = $pesanan->status;
        $labelBaru = Pesanan::LABEL_STATUS[$baru] ?? $baru;

        if ($baru === $lama && empty($data['catatan_admin'])) {
            return back()->with('sukses', 'Status pesanan tetap '.$labelBaru.'.');
        }

        if (! empty($data['catatan_admin'])) {
            $pesanan->update(['catatan_admin' => $data['catatan_admin']]);
        }

        // Pesanan selesai: pelunasan COD dicatat sebagai pemasukan (pesanan mandiri
        // pelanggan dibuat dengan dibayar 0 / tanpa transaksi). referensi_id
        // memastikan pencatatan tidak ganda bila tombol ditekan dua kali.
        if ($baru === 'selesai' && ! $pesanan->transaksi) {
            $pesanan->update(['dibayar' => (int) $pesanan->total, 'kembalian' => 0]);

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => now()->toDateString(),
                'jenis' => 'pemasukan',
                'kategori' => 'Penjualan Gas',
                'nominal' => (int) $pesanan->total,
                'pesanan_id' => $pesanan->id,
                'referensi_id' => 'pesanan:'.$pesanan->id,
                'keterangan' => 'Pesanan '.$pesanan->nomor_pesanan.' ('.$pesanan->jenis_pesanan.')',
                'user_id' => $request->user()->id,
            ]);
        }

        // Dibatalkan: kembalikan stok dan hapus pemasukan yang sudah tercatat.
        if ($baru === 'dibatalkan' && $lama !== 'dibatalkan') {
            foreach ($pesanan->detail as $d) {
                $d->produk->increment('stok', $d->jumlah);
            }
            $pesanan->transaksi?->delete();
        }

        // Dibatalkan -> aktif kembali: stok dikeluarkan lagi (bila masih mencukupi).
        if ($lama === 'dibatalkan' && $baru !== 'dibatalkan') {
            foreach ($pesanan->detail as $d) {
                if ($d->produk->stok < $d->jumlah) {
                    return back()->with('gagal', 'Stok "'.$d->produk->nama_produk.'" tidak mencukupi untuk mengaktifkan kembali pesanan.');
                }
            }
            foreach ($pesanan->detail as $d) {
                $d->produk->decrement('stok', $d->jumlah);
            }
        }

        $pesanan->update(['status' => $baru]);

        return back()->with('sukses', 'Status pesanan diperbarui menjadi '.$labelBaru.'.');
    }

    public function destroy(Pesanan $pesanan): RedirectResponse
    {
        if ($pesanan->status === 'selesai') {
            return back()->with('gagal', 'Pesanan selesai tidak dapat dihapus.');
        }

        // Kembalikan stok (pesanan yang sudah dibatalkan sudah dikembalikan sebelumnya).
        if ($pesanan->status !== 'dibatalkan') {
            foreach ($pesanan->detail as $d) {
                $d->produk->increment('stok', $d->jumlah);
            }
        }

        $pesanan->transaksi?->delete();
        $pesanan->delete();

        return redirect()->route('pesanan.index')->with('sukses', 'Pesanan berhasil dihapus.');
    }

    private function nomorOtomatis(): string
    {
        $prefix = 'ORD-'.now()->format('Ymd').'-';

        $terakhir = Pesanan::where('nomor_pesanan', 'like', $prefix.'%')
            ->orderByDesc('nomor_pesanan')
            ->value('nomor_pesanan');

        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }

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
