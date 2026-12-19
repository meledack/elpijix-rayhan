<?php

namespace App\Http\Controllers;

use App\Models\DetailPesanan;
use App\Models\Pelanggan;
use App\Models\PengajuanStok;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use App\Services\MachineLearning\MachineLearningClient;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __invoke(MachineLearningClient $ml): View
    {
        $hariIni = now()->toDateString();

        $statistik = [
            'pelanggan' => Pelanggan::count(),
            'pelangganAktif' => Pelanggan::where('status', 'aktif')->count(),
            'produk' => Produk::count(),
            'produkStokRendah' => Produk::whereColumn('stok', '<=', 'stok_minimal')->where('is_aktif', true)->count(),
            'pesananHariIni' => Pesanan::whereDate('tanggal', $hariIni)->count(),
            'pemasukanHariIni' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaranHariIni' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pengeluaran')->sum('nominal'),
            'totalPemasukan' => (int) Transaksi::where('jenis', 'pemasukan')->sum('nominal'),
            'totalPengeluaran' => (int) Transaksi::where('jenis', 'pengeluaran')->sum('nominal'),
            'saldo' => (int) Transaksi::where('jenis', 'pemasukan')->sum('nominal') - (int) Transaksi::where('jenis', 'pengeluaran')->sum('nominal'),
        ];

        $pesananTerbaru = Pesanan::with('pelanggan')
            ->orderByDesc('id')
            ->limit(6)
            ->get();

        $produkStokRendah = Produk::whereColumn('stok', '<=', 'stok_minimal')
            ->where('is_aktif', true)
            ->orderBy('stok')
            ->limit(6)
            ->get();

        $pengajuanMenunggu = PengajuanStok::where('status', 'menunggu')->count();

        // Titik & kontak pangkalan untuk kartu peta di dashboard.
        $lokasi = Setting::lokasi();

        // Sisa stok Gas 3 kg (satu-satunya produk yang dijual) + status aman/menipis
        $stokGas3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->sum('stok');
        $stokMinimal3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->min('stok_minimal');

        // Pesanan aktif yang perlu ditindaklanjuti petugas
        $pesananPerluDiproses = Pesanan::whereIn('status', ['menunggu', 'menunggu_konfirmasi', 'diproses'])->count();

        // Sapaan tanggal dalam Bahasa Indonesia (tanpa dependensi intl)
        $hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        $bulan = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        $hariIndo = $hari[now()->dayOfWeek].', '.now()->day.' '.$bulan[(int) now()->month].' '.now()->year;

        $bulanLabel = [];
        $pemasukan = [];
        $pengeluaran = [];
        for ($i = 5; $i >= 0; $i--) {
            $key = now()->subMonths($i)->format('Y-m');
            $bulanLabel[] = now()->subMonths($i)->format('M y');
            $pemasukan[] = (int) Transaksi::where('jenis', 'pemasukan')
                ->whereBetween('tanggal', [now()->subMonths($i)->startOfMonth()->toDateString(), now()->subMonths($i)->endOfMonth()->toDateString()])->sum('nominal');
            $pengeluaran[] = (int) Transaksi::where('jenis', 'pengeluaran')
                ->whereBetween('tanggal', [now()->subMonths($i)->startOfMonth()->toDateString(), now()->subMonths($i)->endOfMonth()->toDateString()])->sum('nominal');
        }

        // Grafik penjualan 14 hari terakhir: jumlah tabung terjual per hari
        // (pesanan yang dibatalkan tidak dihitung sebagai penjualan).
        // Jendela 14 hari dipilih agar rentang demo (pesanan 15 & 19 Nov) ikut tampil.
        $penjualanLabel = [];
        $penjualanHari = [];
        $penjualanTotal14Hari = 0;
        for ($i = 13; $i >= 0; $i--) {
            $tanggal = now()->subDays($i);
            $jumlahTerjual = (int) DetailPesanan::whereHas('pesanan', function ($query) use ($tanggal) {
                $query->whereDate('tanggal', $tanggal->toDateString())
                    ->where('status', '!=', 'dibatalkan');
            })->sum('jumlah');

            // Label ringkas: angka tanggal (tampil bulan hanya saat tanggal 1).
            $penjualanLabel[] = $tanggal->day === 1 ? $tanggal->format('d/m') : $tanggal->format('d');
            $penjualanHari[] = $jumlahTerjual;
            $penjualanTotal14Hari += $jumlahTerjual;
        }
        $rentangPenjualan = now()->subDays(13)->format('d/m').' – '.now()->format('d/m/Y');

        // Level stok semua produk aktif: pembanding stok vs batas minimal
        // (referensi batang = 3 × stok minimal supaya marker "minimal" di 1/3).
        $levelStok = Produk::where('is_aktif', true)
            ->orderBy('nama_produk')
            ->get()
            ->map(function (Produk $produk) {
                $stok = (int) $produk->stok;
                $minimal = (int) $produk->stok_minimal;
                $referensi = max($minimal * 3, 1);

                return [
                    'nama' => $produk->nama_produk,
                    'stok' => $stok,
                    'minimal' => $minimal,
                    'persentase' => (int) min(100, max(2, round($stok / $referensi * 100))),
                    'status' => $stok <= $minimal ? 'menipis' : ($stok <= $minimal * 2 ? 'waspada' : 'aman'),
                ];
            })
            ->values();

        // Ringkasan ML dari cache lokal (diisi saat halaman Machine Learning dibuka).
        // Dashboard tidak memanggil service secara langsung agar tetap cepat dan
        // tidak ikut gagal ketika service Python sedang mati.
        $mlInsights = $ml->cachedInsights();
        $mlSummary = null;
        if ($mlInsights) {
            $series = $mlInsights['forecast']['series'] ?? [];
            $forecast7 = array_sum(array_map(
                fn ($point) => (float) ($point['value'] ?? 0),
                array_slice(is_array($series) ? $series : [], 0, 7)
            ));

            $mlSummary = [
                'mode' => $mlInsights['data_mode'] ?? 'real',
                'forecast7' => $forecast7,
                'stock_high' => (int) (($mlInsights['stock']['summary']['critical'] ?? 0) + ($mlInsights['stock']['summary']['high'] ?? 0)),
                'churn_high' => (int) ($mlInsights['churn']['distribution']['tinggi'] ?? 0),
                'anomalies' => (int) ($mlInsights['anomalies']['count'] ?? 0),
                'generated_at' => $mlInsights['generated_at'] ?? null,
            ];
        }

        return view('dashboard', compact(
            'statistik', 'pesananTerbaru', 'produkStokRendah', 'pengajuanMenunggu',
            'bulanLabel', 'pemasukan', 'pengeluaran',
            'stokGas3kg', 'stokMinimal3kg', 'pesananPerluDiproses', 'hariIndo',
            'penjualanLabel', 'penjualanHari', 'penjualanTotal14Hari', 'rentangPenjualan', 'levelStok',
            'lokasi', 'mlSummary'
        ));
    }
}
