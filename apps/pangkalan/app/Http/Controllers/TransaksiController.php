<?php

namespace App\Http\Controllers;

use App\Models\Pesanan;
use App\Models\Transaksi;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class TransaksiController extends Controller
{
    /** Daftar semua transaksi pembukuan (pemasukan & pengeluaran). */
    public function index(Request $request): View
    {
        $q = $request->string('q')->toString();
        $jenis = $request->string('jenis')->toString();
        $dari = $request->string('dari')->toString() ?: now()->startOfMonth()->toDateString();
        $sampai = $request->string('sampai')->toString() ?: now()->toDateString();

        $transaksis = Transaksi::with('kasir', 'pesanan.pelanggan')
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('nomor_transaksi', 'like', "%{$q}%")
                    ->orWhere('kategori', 'like', "%{$q}%")
                    ->orWhere('keterangan', 'like', "%{$q}%");
            }))
            ->when($jenis !== '', fn ($query) => $query->where('jenis', $jenis))
            ->when($dari !== '' && $sampai !== '', fn ($query) => $query->whereBetween('tanggal', [$dari, $sampai]))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        $ringkasan = [
            'pemasukan' => (int) (clone $transaksis)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran' => (int) (clone $transaksis)->where('jenis', 'pengeluaran')->sum('nominal'),
        ];
        $ringkasan['saldo'] = $ringkasan['pemasukan'] - $ringkasan['pengeluaran'];

        return view('transaksi.index', compact('transaksis', 'ringkasan', 'q', 'jenis', 'dari', 'sampai'));
    }

    public function create(): View
    {
        $pesanans = Pesanan::whereDoesntHave('transaksi')
            ->where('status', 'selesai')
            ->orderByDesc('tanggal')
            ->limit(20)
            ->get();

        return view('transaksi.form', [
            'transaksi' => new Transaksi,
            'pesanans' => $pesanans,
            'tanggal' => now()->toDateString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'nomor_transaksi' => ['required', 'string', 'max:30', 'unique:transaksi,nomor_transaksi'],
            'tanggal' => ['required', 'date'],
            'jenis' => ['required', 'in:pemasukan,pengeluaran'],
            'kategori' => ['required', 'string', 'max:60'],
            'nominal' => ['required', 'integer', 'min:0'],
            'pesanan_id' => ['nullable', 'integer', 'exists:pesanan,id'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ]);

        Transaksi::create($data + ['user_id' => $request->user()->id]);

        return redirect()->route('transaksi.index')->with('sukses', 'Transaksi berhasil dicatat.');
    }

    public function edit(Transaksi $transaksi): View|RedirectResponse
    {
        if ($transaksi->isOtomatis()) {
            return redirect()->route('keuangan.index')->with('gagal', 'Transaksi otomatis tidak dapat diubah manual. Sumbernya adalah pesanan atau stok masuk.');
        }

        $pesanans = Pesanan::orderByDesc('tanggal')->limit(50)->get();

        return view('transaksi.form', [
            'transaksi' => $transaksi,
            'pesanans' => $pesanans,
            'tanggal' => $transaksi->tanggal?->toDateString() ?? now()->toDateString(),
        ]);
    }

    public function update(Request $request, Transaksi $transaksi): RedirectResponse
    {
        if ($transaksi->isOtomatis()) {
            return redirect()->route('keuangan.index')->with('gagal', 'Transaksi otomatis tidak dapat diubah manual. Sumbernya adalah pesanan atau stok masuk.');
        }

        $data = $request->validate([
            'nomor_transaksi' => ['required', 'string', 'max:30', 'unique:transaksi,nomor_transaksi,'.$transaksi->id],
            'tanggal' => ['required', 'date'],
            'jenis' => ['required', 'in:pemasukan,pengeluaran'],
            'kategori' => ['required', 'string', 'max:60'],
            'nominal' => ['required', 'integer', 'min:0'],
            'pesanan_id' => ['nullable', 'integer', 'exists:pesanan,id'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ]);

        $transaksi->update($data);

        return redirect()->route('transaksi.index')->with('sukses', 'Transaksi diperbarui.');
    }

    public function destroy(Transaksi $transaksi): RedirectResponse
    {
        if ($transaksi->isOtomatis()) {
            return back()->with('gagal', 'Transaksi otomatis tidak dapat dihapus manual.');
        }

        $transaksi->delete();

        return back()->with('sukses', 'Transaksi berhasil dihapus.');
    }

    /** Ringkasan keuangan untuk halaman pembukuan. */
    public function ringkasan(Request $request): View
    {
        $dari = $request->string('dari')->toString() ?: now()->startOfMonth()->toDateString();
        $sampai = $request->string('sampai')->toString() ?: now()->toDateString();

        $dasar = Transaksi::whereBetween('tanggal', [$dari, $sampai]);

        $pemasukan = (int) $dasar->where('jenis', 'pemasukan')->sum('nominal');
        $pengeluaran = (int) $dasar->where('jenis', 'pengeluaran')->sum('nominal');

        $perKategori = Transaksi::select('kategori', 'jenis', DB::raw('SUM(nominal) as total'))
            ->whereBetween('tanggal', [$dari, $sampai])
            ->groupBy('kategori', 'jenis')
            ->orderBy('jenis')
            ->orderBy('kategori')
            ->get();

        return view('transaksi.ringkasan', compact('pemasukan', 'pengeluaran', 'perKategori', 'dari', 'sampai'));
    }
}
