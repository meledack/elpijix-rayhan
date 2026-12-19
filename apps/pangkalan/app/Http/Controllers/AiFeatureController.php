<?php

namespace App\Http\Controllers;

use App\Models\DetailPesanan;
use App\Models\DetailPengajuanStok;
use App\Models\PengajuanStok;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Transaksi;
use App\Services\Ai\AiException;
use App\Services\Ai\AiManager;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AiFeatureController extends Controller
{
    /** Deskripsi promosi produk (key Groq khusus produk). */
    public function deskripsiProduk(Request $request, AiManager $ai): JsonResponse
    {
        $data = $request->validate([
            'nama_produk' => ['required', 'string', 'max:120'],
            'satuan' => ['nullable', 'string', 'max:30'],
            'harga_jual' => ['nullable', 'integer', 'min:0'],
        ]);

        $prompt = "Buat deskripsi promosi untuk produk pangkalan gas berikut.\n"
            ."Nama produk: {$data['nama_produk']}\n"
            .'Satuan: '.($data['satuan'] ?? 'tabung')."\n"
            .'Harga jual: '.(isset($data['harga_jual']) && $data['harga_jual'] !== null
                ? 'Rp '.$this->rupiah((int) $data['harga_jual'])
                : 'tidak dicantumkan')."\n\n"
            .'Tulis 2-3 kalimat dalam Bahasa Indonesia yang menarik dan jujur. '
            .'Jangan mengarang spesifikasi, bonus, atau harga lain. Akhiri dengan ajakan singkat untuk memesan.';

        return $this->ask($ai, 'produk_deskripsi', $prompt);
    }

    /** Pesan WhatsApp konfirmasi pesanan (key Groq khusus pesanan). */
    public function pesanPesanan(Pesanan $pesanan, AiManager $ai): JsonResponse
    {
        $pesanan->loadMissing(['pelanggan', 'detail.produk']);

        $items = $pesanan->detail->map(function ($detail) {
            return '- '.$detail->produk->nama_produk.' x '.$detail->jumlah
                .' = Rp '.$this->rupiah((int) $detail->subtotal);
        })->implode("\n");

        $alamat = $pesanan->jenis_pesanan === 'antar'
            ? 'Antar ke: '.($pesanan->alamat_pengiriman ?: $pesanan->pelanggan->alamat)
            : 'Ambil di tempat';

        $prompt = "Buat pesan konfirmasi pesanan via WhatsApp untuk pelanggan pangkalan gas.\n"
            ."Nomor pesanan: {$pesanan->nomor_pesanan}\n"
            ."Nama pelanggan: {$pesanan->pelanggan->nama}\n"
            .'Tanggal: '.Carbon::parse($pesanan->tanggal)->format('d M Y')."\n"
            ."Jenis: {$alamat}\n"
            ."Status: {$pesanan->status}\n"
            ."Daftar pesanan:\n{$items}\n"
            .'Total: Rp '.$this->rupiah((int) $pesanan->total)."\n"
            .'Dibayar: Rp '.$this->rupiah((int) $pesanan->dibayar)."\n"
            .'Sisa tagihan: Rp '.$this->rupiah($pesanan->sisaTagihan())."\n"
            .'Catatan: '.($pesanan->catatan ?: '-')."\n\n"
            .'Tulis pesan 4-8 baris, ramah, ringkas, dan siap dikirim. '
            .'Gunakan data di atas saja. Akhiri dengan "E-LPG Rayhan".';

        return $this->ask($ai, 'pesan_pesanan', $prompt);
    }

    /** Ringkasan kondisi operasional hari ini (key Groq khusus dashboard). */
    public function ringkasanDashboard(AiManager $ai): JsonResponse
    {
        $hariIni = now()->toDateString();
        $tujuhHari = now()->subDays(6)->toDateString();

        $statistik = [
            'pesanan_hari_ini' => Pesanan::whereDate('tanggal', $hariIni)->count(),
            'pemasukan_hari_ini' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran_hari_ini' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pengeluaran')->sum('nominal'),
            'pemasukan_7_hari' => (int) Transaksi::whereBetween('tanggal', [$tujuhHari, $hariIni])->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran_7_hari' => (int) Transaksi::whereBetween('tanggal', [$tujuhHari, $hariIni])->where('jenis', 'pengeluaran')->sum('nominal'),
            'saldo' => (int) Transaksi::where('jenis', 'pemasukan')->sum('nominal') - (int) Transaksi::where('jenis', 'pengeluaran')->sum('nominal'),
            'pengajuan_menunggu' => PengajuanStok::where('status', 'menunggu')->count(),
        ];

        $stokRendah = Produk::whereColumn('stok', '<=', 'stok_minimal')
            ->where('is_aktif', true)
            ->orderBy('stok')
            ->limit(10)
            ->get()
            ->map(fn (Produk $produk) => "{$produk->nama_produk}: stok {$produk->stok} {$produk->satuan} (minimal {$produk->stok_minimal})")
            ->implode("\n");

        $terlaris = DetailPesanan::query()
            ->join('pesanan', 'pesanan.id', '=', 'detail_pesanan.pesanan_id')
            ->join('produk', 'produk.id', '=', 'detail_pesanan.produk_id')
            ->where('pesanan.status', '!=', 'dibatalkan')
            ->whereDate('pesanan.tanggal', '>=', now()->subDays(29)->toDateString())
            ->selectRaw('produk.nama_produk, SUM(detail_pesanan.jumlah) as qty')
            ->groupBy('produk.nama_produk')
            ->orderByDesc('qty')
            ->limit(5)
            ->get()
            ->map(fn ($row) => "{$row->nama_produk}: {$row->qty} unit")
            ->implode("\n");

        $prompt = "Buat ringkasan operasional harian E-LPG Rayhan per ".now()->format('d M Y').".\n\n"
            ."Data hari ini:\n"
            ."- Pesanan: {$statistik['pesanan_hari_ini']}\n"
            .'- Pemasukan: Rp '.$this->rupiah($statistik['pemasukan_hari_ini'])."\n"
            .'- Pengeluaran: Rp '.$this->rupiah($statistik['pengeluaran_hari_ini'])."\n\n"
            ."Data 7 hari terakhir:\n"
            .'- Pemasukan: Rp '.$this->rupiah($statistik['pemasukan_7_hari'])."\n"
            .'- Pengeluaran: Rp '.$this->rupiah($statistik['pengeluaran_7_hari'])."\n"
            .'- Saldo keseluruhan: Rp '.$this->rupiah($statistik['saldo'])."\n"
            ."- Pengajuan stok menunggu: {$statistik['pengajuan_menunggu']}\n\n"
            ."Produk stok rendah:\n".($stokRendah ?: '- Tidak ada')."\n\n"
            ."Produk terlaris 30 hari:\n".($terlaris ?: '- Belum ada penjualan')."\n\n"
            .'Tulis 3-5 poin ringkas: kondisi penjualan, arus kas, stok, dan 1-2 rekomendasi aksi. '
            .'Gunakan angka dari data di atas dan jangan mengarang.';

        return $this->ask($ai, 'dashboard_ringkasan', $prompt);
    }

    /** Analisis laporan keuangan sesuai filter tanggal (key Gemini khusus laporan). */
    public function analisisLaporan(Request $request, AiManager $ai): JsonResponse
    {
        $data = $request->validate([
            'dari' => ['nullable', 'date'],
            'sampai' => ['nullable', 'date'],
        ]);

        $dari = $data['dari'] ?? now()->startOfMonth()->toDateString();
        $sampai = $data['sampai'] ?? now()->toDateString();

        if (strtotime($dari) > strtotime($sampai)) {
            [$dari, $sampai] = [$sampai, $dari];
        }

        $base = Transaksi::whereBetween('tanggal', [$dari, $sampai]);
        $pemasukan = (int) (clone $base)->where('jenis', 'pemasukan')->sum('nominal');
        $pengeluaran = (int) (clone $base)->where('jenis', 'pengeluaran')->sum('nominal');
        $jumlahTransaksi = (clone $base)->count();

        $kategori = (clone $base)
            ->select('jenis', 'kategori', DB::raw('SUM(nominal) as total'))
            ->groupBy('jenis', 'kategori')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row) => "- {$row->jenis}: {$row->kategori} = Rp ".$this->rupiah((int) $row->total))
            ->implode("\n");

        $jumlahHari = max(1, (int) Carbon::parse($dari)->diffInDays(Carbon::parse($sampai)) + 1);
        $saldo = $pemasukan - $pengeluaran;

        $prompt = "Analisis laporan keuangan E-LPG Rayhan.\n"
            ."Periode: {$dari} sampai {$sampai} ({$jumlahHari} hari)\n"
            ."- Total pemasukan: Rp ".$this->rupiah($pemasukan)."\n"
            .'- Total pengeluaran: Rp '.$this->rupiah($pengeluaran)."\n"
            .'- Saldo bersih: Rp '.$this->rupiah($saldo)."\n"
            ."- Jumlah transaksi: {$jumlahTransaksi}\n"
            .'- Rata-rata pemasukan per hari: Rp '.$this->rupiah((int) round($pemasukan / $jumlahHari))."\n\n"
            ."Rincian per kategori:\n".($kategori ?: '- Tidak ada transaksi')."\n\n"
            .'Tulis analisis 4-5 poin: kesehatan arus kas, kategori terbesar, hal yang perlu diwaspadai, '
            .'dan saran praktis. Sebutkan angka dari data dan jangan mengarang.';

        return $this->ask($ai, 'laporan_analisis', $prompt);
    }

    /** Prioritas pengajuan stok (key Gemini khusus stok). */
    public function rekomendasiStok(AiManager $ai): JsonResponse
    {
        $produks = Produk::where('is_aktif', true)->orderBy('nama_produk')->get();

        $terjual = DetailPesanan::query()
            ->join('pesanan', 'pesanan.id', '=', 'detail_pesanan.pesanan_id')
            ->where('pesanan.status', '!=', 'dibatalkan')
            ->whereDate('pesanan.tanggal', '>=', now()->subDays(29)->toDateString())
            ->selectRaw('detail_pesanan.produk_id, SUM(detail_pesanan.jumlah) as qty')
            ->groupBy('detail_pesanan.produk_id')
            ->pluck('qty', 'produk_id');

        $menunggu = DetailPengajuanStok::query()
            ->join('pengajuan_stok', 'pengajuan_stok.id', '=', 'detail_pengajuan_stok.pengajuan_stok_id')
            ->where('pengajuan_stok.status', 'menunggu')
            ->selectRaw('detail_pengajuan_stok.produk_id, SUM(detail_pengajuan_stok.jumlah) as qty')
            ->groupBy('detail_pengajuan_stok.produk_id')
            ->pluck('qty', 'produk_id');

        $baris = $produks->map(function (Produk $produk) use ($terjual, $menunggu) {
            $terjual30 = (int) ($terjual[$produk->id] ?? 0);
            $pending = (int) ($menunggu[$produk->id] ?? 0);
            $perHari = $terjual30 / 30;
            $estimasiHari = $perHari > 0 ? round($produk->stok / $perHari, 1) : null;

            return "- {$produk->nama_produk}: stok {$produk->stok} {$produk->satuan}, "
                ."stok minimal {$produk->stok_minimal}, terjual 30 hari {$terjual30}, "
                .'pengajuan menunggu '.$pending.', '
                .'estimasi habis '.($estimasiHari === null ? 'belum ada penjualan' : "{$estimasiHari} hari");
        })->implode("\n");

        $prompt = "Buat prioritas pengajuan stok untuk E-LPG Rayhan.\n"
            ."Tanggal: ".now()->format('d M Y')."\n\n"
            ."Data produk aktif:\n".($baris ?: '- Tidak ada produk aktif')."\n\n"
            .'Tulis 4-6 poin berurutan dari yang paling mendesak. Untuk tiap produk sebutkan alasan singkat '
            .'dan saran jumlah restock yang wajar berdasarkan stok, stok minimal, dan penjualan 30 hari. '
            .'Jangan mengarang produk atau angka yang tidak ada di data.';

        return $this->ask($ai, 'stok_rekomendasi', $prompt);
    }

    private function ask(AiManager $ai, string $role, string $prompt, array $options = []): JsonResponse
    {
        try {
            $result = $ai->chat($role, [
                ['role' => 'user', 'content' => $prompt],
            ], $options);

            return response()->json([
                'ok' => true,
                'text' => trim($result['text']),
                'meta' => [
                    'key' => $result['key'],
                    'model' => $result['model'],
                ],
            ]);
        } catch (AiException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
            ], 503);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'message' => 'Fitur AI sedang bermasalah. Coba lagi sebentar lagi.',
            ], 500);
        }
    }

    private function rupiah(int $nominal): string
    {
        return number_format($nominal, 0, ',', '.');
    }
}
