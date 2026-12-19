<?php

namespace App\Http\Controllers;

use App\Models\Transaksi;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Modul terpadu "Keuangan & Laporan" — menyatukan menu Pembukuan dan Laporan:
 * kartu ringkasan, filter mutasi, input manual, dan cetak laporan.
 */
class KeuanganController extends Controller
{
    public function index(Request $request): View
    {
        $dari = $request->string('dari')->toString() ?: now()->startOfMonth()->toDateString();
        $sampai = $request->string('sampai')->toString() ?: now()->toDateString();
        $jenis = $request->string('jenis')->toString();
        $q = $request->string('q')->toString();

        if (strtotime($dari) > strtotime($sampai)) {
            [$dari, $sampai] = [$sampai, $dari];
        }

        $dasar = Transaksi::query()
            ->when($dari !== '' && $sampai !== '', fn ($x) => $x->whereBetween('tanggal', [$dari, $sampai]))
            ->when($jenis !== '', fn ($x) => $x->where('jenis', $jenis))
            ->when($q !== '', fn ($x) => $x->where(function ($y) use ($q) {
                $y->where('nomor_transaksi', 'like', "%{$q}%")
                    ->orWhere('kategori', 'like', "%{$q}%")
                    ->orWhere('keterangan', 'like', "%{$q}%");
            }));

        // 3 kartu ringkasan dihitung dari data tersaring (bukan hanya halaman aktif)
        $ringkasan = [
            'pemasukan' => (int) (clone $dasar)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran' => (int) (clone $dasar)->where('jenis', 'pengeluaran')->sum('nominal'),
        ];
        $ringkasan['saldo'] = $ringkasan['pemasukan'] - $ringkasan['pengeluaran'];

        $transaksis = (clone $dasar)
            ->with('kasir')
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        return view('keuangan.index', compact('transaksis', 'ringkasan', 'dari', 'sampai', 'jenis', 'q'));
    }

    /** Input manual: uang bensin kurir, beli plastik/segel, operasional lain. */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'tanggal' => ['required', 'date'],
            'jenis' => ['required', 'in:pemasukan,pengeluaran'],
            'kategori' => ['required', 'string', 'max:60'],
            'nominal' => ['required', 'integer', 'min:1', 'max:999999999'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ], [
            'nominal.required' => 'Nominal wajib diisi.',
            'nominal.min' => 'Nominal harus lebih dari 0.',
        ]);

        Transaksi::create($data + [
            'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
            'user_id' => $request->user()->id,
        ]);

        return redirect()
            ->route('keuangan.index', $request->only(['dari', 'sampai', 'jenis', 'q']))
            ->with('sukses', 'Transaksi '.($data['jenis'] === 'pemasukan' ? 'pemasukan' : 'pengeluaran').' "'.($data['keterangan'] ?: $data['kategori']).'" berhasil dicatat.');
    }

    public function destroy(Transaksi $transaksi): RedirectResponse
    {
        if ($transaksi->isOtomatis()) {
            return back()->with('gagal', 'Transaksi otomatis dari pesanan/stok tidak dapat dihapus di sini. Batalkan pesanan atau koreksi data sumbernya agar laporan tetap sinkron.');
        }

        $transaksi->delete();

        return back()->with('sukses', 'Transaksi manual berhasil dihapus.');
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
