<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Models\Transaksi;
use Illuminate\Http\Request;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LaporanController extends Controller
{
    /** Laporan keuangan (pemasukan/pengeluaran) dengan filter tanggal. */
    public function index(Request $request): View
    {
        $dari = $request->string('dari')->toString() ?: now()->startOfMonth()->toDateString();
        $sampai = $request->string('sampai')->toString() ?: now()->toDateString();

        if (strtotime($dari) > strtotime($sampai)) {
            [$dari, $sampai] = [$sampai, $dari];
        }

        $transaksis = Transaksi::with('kasir')
            ->whereBetween('tanggal', [$dari, $sampai])
            ->orderBy('tanggal')
            ->orderBy('id')
            ->paginate(20)
            ->withQueryString();

        $ringkasan = [
            'pemasukan' => (int) (clone $transaksis)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran' => (int) (clone $transaksis)->where('jenis', 'pengeluaran')->sum('nominal'),
        ];
        $ringkasan['saldo'] = $ringkasan['pemasukan'] - $ringkasan['pengeluaran'];

        return view('laporan.index', compact('transaksis', 'ringkasan', 'dari', 'sampai'));
    }

    /**
     * Ekspor mutasi keuangan periode terpilih ke CSV (bisa dibuka di Excel).
     */
    public function export(Request $request): StreamedResponse
    {
        $dari = $request->string('dari')->toString() ?: now()->startOfMonth()->toDateString();
        $sampai = $request->string('sampai')->toString() ?: now()->toDateString();
        $q = trim($request->string('q')->toString());
        $jenis = $request->string('jenis')->toString();

        if (strtotime($dari) > strtotime($sampai)) {
            [$dari, $sampai] = [$sampai, $dari];
        }

        $transaksis = Transaksi::with('kasir')
            ->whereBetween('tanggal', [$dari, $sampai])
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('nomor_transaksi', 'like', "%{$q}%")
                    ->orWhere('kategori', 'like', "%{$q}%")
                    ->orWhere('keterangan', 'like', "%{$q}%");
            }))
            ->when(in_array($jenis, ['pemasukan', 'pengeluaran'], true), fn ($query) => $query->where('jenis', $jenis))
            ->orderBy('tanggal')
            ->orderBy('id')
            ->get();

        $pemasukan = (int) $transaksis->where('jenis', 'pemasukan')->sum('nominal');
        $pengeluaran = (int) $transaksis->where('jenis', 'pengeluaran')->sum('nominal');
        $saldo = $pemasukan - $pengeluaran;
        $namaBerkas = 'laporan-keuangan-'.$dari.'-sd-'.$sampai.'.csv';

        return response()->streamDownload(function () use ($transaksis, $dari, $sampai, $pemasukan, $pengeluaran, $saldo) {
            $keluaran = fopen('php://output', 'w');

            // BOM agar huruf beraksen dan Rp terbaca benar di Excel.
            fwrite($keluaran, "\xEF\xBB\xBF");

            fputcsv($keluaran, ['LAPORAN KEUANGAN '.strtoupper(config('app.name'))]);
            fputcsv($keluaran, ['Periode', \Carbon\Carbon::parse($dari)->format('d/m/Y').' s/d '.\Carbon\Carbon::parse($sampai)->format('d/m/Y')]);
            fputcsv($keluaran, ['Dicetak', now()->format('d/m/Y H:i').' WIB']);
            fputcsv($keluaran, []);

            fputcsv($keluaran, ['No', 'Tanggal', 'Nomor Transaksi', 'Jenis', 'Kategori', 'Keterangan', 'Nominal (Rp)', 'Dicatat Oleh']);

            foreach ($transaksis as $i => $t) {
                fputcsv($keluaran, [
                    $i + 1,
                    $t->tanggal?->format('d/m/Y'),
                    $this->amanCsv($t->nomor_transaksi),
                    $t->jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
                    $this->amanCsv($t->kategori),
                    $this->amanCsv($t->keterangan),
                    (int) $t->nominal,
                    $this->amanCsv(optional($t->kasir)->name),
                ]);
            }

            fputcsv($keluaran, []);
            fputcsv($keluaran, ['', '', '', '', '', 'Total Pemasukan', $pemasukan]);
            fputcsv($keluaran, ['', '', '', '', '', 'Total Pengeluaran', $pengeluaran]);
            fputcsv($keluaran, ['', '', '', '', '', 'Saldo Bersih', $saldo]);

            fclose($keluaran);
        }, $namaBerkas, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /** Halaman dokumentasi / tentang aplikasi. */
    public function tentang(): View
    {
        return view('tentang', [
            'lokasi' => Setting::lokasi(),
            'hargaGas' => Setting::hargaGas3kg(),
        ]);
    }

    /** Cegah teks user dibaca sebagai formula oleh Excel (CSV injection). */
    private function amanCsv(?string $nilai): string
    {
        $teks = (string) $nilai;

        return preg_match('/^[=+\-@]/', $teks) === 1 ? "'".$teks : $teks;
    }
}
