<?php

namespace App\Http\Controllers;

use App\Models\DetailPengajuanStok;
use App\Models\PengajuanStok;
use App\Models\Produk;
use App\Models\Transaksi;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class PengajuanStokController extends Controller
{
    /** Daftar pengajuan stok ke distributor (hanya kasir buat, admin setuju). */
    public function index(Request $request): View
    {
        $q = $request->string('q')->toString();
        $status = $request->string('status')->toString();

        $pengajuans = PengajuanStok::with(['kasir', 'disetujuiOleh', 'detail.produk'])
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('nomor_pengajuan', 'like', "%{$q}%");
            }))
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(10)
            ->withQueryString();

        return view('pengajuan_stok.index', compact('pengajuans', 'q', 'status'));
    }

    public function create(): View
    {
        return view('pengajuan_stok.form', [
            'pengajuan' => new PengajuanStok,
            'produks' => Produk::where('is_aktif', true)->orderBy('nama_produk')->get(),
            'tanggal' => now()->toDateString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validator = Validator::make($request->all(), [
            'tanggal' => ['required', 'date'],
            'catatan' => ['nullable', 'string', 'max:500'],
            'id_produk' => ['required', 'array', 'min:1'],
            'id_produk.*' => ['integer', 'exists:produk,id'],
            'jumlah.*' => ['required', 'integer', 'min:0'],
            'harga_beli_satuan.*' => ['required', 'integer', 'min:0'],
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
                $produk = Produk::find($idProduk);
                $jumlah = (int) ($data['jumlah'][$indeks] ?? 1);

                if ($jumlah < 1) {
                    continue; // baris kosong diabaikan
                }

                $harga = (int) ($data['harga_beli_satuan'][$indeks] ?? 0);
                $subtotal = $jumlah * $harga;
                $total += $subtotal;

                $baris[] = [
                    'produk' => $produk,
                    'jumlah' => $jumlah,
                    'harga' => $harga,
                    'subtotal' => $subtotal,
                ];
            }

            if (count($baris) === 0) {
                throw ValidationException::withMessages([
                    'id_produk' => 'Pilih minimal satu produk dengan jumlah lebih dari 0.',
                ]);
            }

            $pengajuan = PengajuanStok::create([
                'nomor_pengajuan' => $this->nomorOtomatis(),
                'user_id' => $request->user()->id,
                'tanggal' => $data['tanggal'],
                'status' => 'menunggu',
                'total' => $total,
                'catatan' => $data['catatan'] ?? null,
            ]);

            foreach ($baris as $b) {
                DetailPengajuanStok::create([
                    'pengajuan_stok_id' => $pengajuan->id,
                    'produk_id' => $b['produk']->id,
                    'jumlah' => $b['jumlah'],
                    'harga_beli_satuan' => $b['harga'],
                    'subtotal' => $b['subtotal'],
                ]);
            }

            DB::commit();

            return redirect()->route('pengajuan_stok.index')->with('sukses', 'Pengajuan stok '.$pengajuan->nomor_pengajuan.' berhasil dikirim.');
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }
    }

    public function show(PengajuanStok $pengajuan): View
    {
        $pengajuan->load(['kasir', 'disetujuiOleh', 'detail.produk']);

        return view('pengajuan_stok.show', compact('pengajuan'));
    }

    /** Disetujui oleh admin: stok bertambah dan buat transaksi pengeluaran. */
    public function setujui(Request $request, PengajuanStok $pengajuan): RedirectResponse
    {
        if (! $request->user()->isAdmin()) {
            return back()->with('gagal', 'Hanya administrator yang dapat menyetujui pengajuan stok.');
        }

        if ($pengajuan->status !== 'menunggu') {
            return back()->with('gagal', 'Pengajuan sudah diproses sebelumnya.');
        }

        DB::transaction(function () use ($pengajuan) {
            foreach ($pengajuan->detail as $d) {
                $d->produk->increment('stok', $d->jumlah);
            }

            $pengajuan->update([
                'status' => 'disetujui',
                'disetujui_pada' => now(),
                'disetujui_oleh' => auth()->id(),
            ]);

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => now()->toDateString(),
                'jenis' => 'pengeluaran',
                'kategori' => 'Pengajuan Stok',
                'nominal' => $pengajuan->total,
                'referensi_id' => 'pengajuan_stok:'.$pengajuan->id,
                'keterangan' => 'Pembelian stok gas ke distributor - '.$pengajuan->nomor_pengajuan,
                'user_id' => auth()->id(),
            ]);
        });

        return redirect()->route('pengajuan_stok.show', $pengajuan)
            ->with('sukses', 'Pengajuan disetujui. Stok produk telah ditambahkan.');
    }

    public function tolak(Request $request, PengajuanStok $pengajuan): RedirectResponse
    {
        if (! $request->user()->isAdmin()) {
            return back()->with('gagal', 'Hanya administrator yang dapat menolak pengajuan stok.');
        }

        if ($pengajuan->status !== 'menunggu') {
            return back()->with('gagal', 'Pengajuan sudah diproses sebelumnya.');
        }

        $pengajuan->update(['status' => 'ditolak']);

        return back()->with('sukses', 'Pengajuan stok ditolak.');
    }

    public function destroy(PengajuanStok $pengajuan): RedirectResponse
    {
        if ($pengajuan->status !== 'menunggu') {
            return back()->with('gagal', 'Hanya pengajuan menunggu yang dapat dihapus.');
        }

        $pengajuan->delete();

        return redirect()->route('pengajuan_stok.index')->with('sukses', 'Pengajuan stok berhasil dihapus.');
    }

    private function nomorOtomatis(): string
    {
        $prefix = 'STK-'.now()->format('Ymd').'-';

        $terakhir = PengajuanStok::where('nomor_pengajuan', 'like', $prefix.'%')
            ->orderByDesc('nomor_pengajuan')
            ->value('nomor_pengajuan');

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
