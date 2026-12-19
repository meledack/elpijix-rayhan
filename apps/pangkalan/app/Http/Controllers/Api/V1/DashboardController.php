<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Resources\PelangganResource;
use App\Http\Resources\PesananResource;
use App\Http\Resources\ProdukResource;
use App\Models\Pelanggan;
use App\Models\PengajuanStok;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends ApiController
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->isPelanggan()) {
            return $this->dashboardPelanggan($user->id);
        }

        $hariIni = now()->toDateString();

        $statistik = [
            'pelanggan' => Pelanggan::count(),
            'pelanggan_aktif' => Pelanggan::where('status', 'aktif')->count(),
            'produk' => Produk::count(),
            'produk_stok_rendah' => Produk::whereColumn('stok', '<=', 'stok_minimal')->where('is_aktif', true)->count(),
            'pesanan_hari_ini' => Pesanan::whereDate('tanggal', $hariIni)->count(),
            'pemasukan_hari_ini' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran_hari_ini' => (int) Transaksi::whereDate('tanggal', $hariIni)->where('jenis', 'pengeluaran')->sum('nominal'),
            'total_pemasukan' => (int) Transaksi::where('jenis', 'pemasukan')->sum('nominal'),
            'total_pengeluaran' => (int) Transaksi::where('jenis', 'pengeluaran')->sum('nominal'),
            'pengajuan_menunggu' => PengajuanStok::where('status', 'menunggu')->count(),
            'pesanan_perlu_diproses' => Pesanan::whereIn('status', ['menunggu', 'menunggu_konfirmasi', 'diproses'])->count(),
        ];
        $statistik['saldo'] = $statistik['total_pemasukan'] - $statistik['total_pengeluaran'];

        $pesananTerbaru = Pesanan::with(['pelanggan', 'detail.produk'])
            ->orderByDesc('id')
            ->limit(6)
            ->get();

        $produkStokRendah = Produk::whereColumn('stok', '<=', 'stok_minimal')
            ->where('is_aktif', true)
            ->orderBy('stok')
            ->limit(6)
            ->get();

        $stokGas3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->sum('stok');

        return $this->ok([
            'role' => $user->role,
            'statistik' => $statistik,
            'stok_gas_3kg' => $stokGas3kg,
            'pesanan_terbaru' => PesananResource::collection($pesananTerbaru),
            'produk_stok_rendah' => ProdukResource::collection($produkStokRendah),
            'lokasi' => Setting::lokasi(),
        ], 'Dashboard pangkalan.');
    }

    protected function dashboardPelanggan(int $userId): JsonResponse
    {
        $pelanggan = Pelanggan::where('user_id', $userId)->first();

        if (! $pelanggan) {
            return $this->ok([
                'role' => 'pelanggan',
                'pelanggan' => null,
                'statistik' => [
                    'total_pesanan' => 0,
                    'pesanan_aktif' => 0,
                    'total_belanja' => 0,
                    'saldo' => 0,
                ],
                'pesanan_terbaru' => [],
            ], 'Akun ini belum terhubung ke data pelanggan.');
        }

        $pesanan = Pesanan::with(['pelanggan', 'detail.produk'])
            ->where('pelanggan_id', $pelanggan->id)
            ->orderByDesc('id')
            ->limit(6)
            ->get();

        $statistik = [
            'total_pesanan' => Pesanan::where('pelanggan_id', $pelanggan->id)->count(),
            'pesanan_aktif' => Pesanan::where('pelanggan_id', $pelanggan->id)
                ->whereIn('status', ['menunggu', 'menunggu_konfirmasi', 'diproses', 'dalam_perjalanan'])
                ->count(),
            'total_belanja' => (int) Pesanan::where('pelanggan_id', $pelanggan->id)
                ->where('status', '!=', 'dibatalkan')
                ->sum('total'),
            'saldo' => (int) $pelanggan->saldo,
        ];

        return $this->ok([
            'role' => 'pelanggan',
            'pelanggan' => new PelangganResource($pelanggan),
            'statistik' => $statistik,
            'pesanan_terbaru' => PesananResource::collection($pesanan),
        ], 'Dashboard pelanggan.');
    }
}
