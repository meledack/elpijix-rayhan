<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\PengajuanStok\StorePengajuanStokRequest;
use App\Http\Resources\PengajuanStokResource;
use App\Models\DetailPengajuanStok;
use App\Models\PengajuanStok;
use App\Models\Produk;
use App\Models\Transaksi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PengajuanStokController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $pengajuan = PengajuanStok::with(['kasir', 'disetujuiOleh', 'detail.produk'])
            ->when($request->string('q')->toString() !== '', function ($builder) use ($request) {
                $q = $request->string('q')->toString();
                $builder->where('nomor_pengajuan', 'like', "%{$q}%");
            })
            ->when($request->string('status')->toString() !== '', fn ($builder) => $builder->where('status', $request->string('status')->toString()))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($pengajuan, PengajuanStokResource::class, 'Daftar pengajuan stok.');
    }

    public function show(PengajuanStok $pengajuan): JsonResponse
    {
        $pengajuan->load(['kasir', 'disetujuiOleh', 'detail.produk']);

        return $this->ok(new PengajuanStokResource($pengajuan), 'Detail pengajuan stok.');
    }

    public function store(StorePengajuanStokRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        $pengajuan = DB::transaction(function () use ($data, $user) {
            $total = 0;
            $baris = [];

            foreach ($data['items'] as $item) {
                $produk = Produk::find($item['produk_id']);

                if (! $produk) {
                    throw ValidationException::withMessages(['items' => 'Produk tidak ditemukan.']);
                }

                $jumlah = (int) $item['jumlah'];
                $harga = (int) $item['harga_beli_satuan'];
                $subtotal = $jumlah * $harga;
                $total += $subtotal;

                $baris[] = [
                    'produk' => $produk,
                    'jumlah' => $jumlah,
                    'harga' => $harga,
                    'subtotal' => $subtotal,
                ];
            }

            if ($baris === []) {
                throw ValidationException::withMessages(['items' => 'Pilih minimal satu produk.']);
            }

            $pengajuan = PengajuanStok::create([
                'nomor_pengajuan' => $this->nomorOtomatis(),
                'user_id' => $user->id,
                'tanggal' => $data['tanggal'],
                'status' => 'menunggu',
                'total' => $total,
                'catatan' => $data['catatan'] ?? null,
            ]);

            foreach ($baris as $barisItem) {
                DetailPengajuanStok::create([
                    'pengajuan_stok_id' => $pengajuan->id,
                    'produk_id' => $barisItem['produk']->id,
                    'jumlah' => $barisItem['jumlah'],
                    'harga_beli_satuan' => $barisItem['harga'],
                    'subtotal' => $barisItem['subtotal'],
                ]);
            }

            return $pengajuan;
        });

        $pengajuan->load(['kasir', 'detail.produk']);

        return $this->created(new PengajuanStokResource($pengajuan), 'Pengajuan stok berhasil dikirim.');
    }

    public function setujui(Request $request, PengajuanStok $pengajuan): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return $this->error('Hanya administrator yang dapat menyetujui pengajuan stok.', 403);
        }

        if ($pengajuan->status !== 'menunggu') {
            return $this->error('Pengajuan sudah diproses sebelumnya.', 409);
        }

        DB::transaction(function () use ($pengajuan, $request) {
            foreach ($pengajuan->detail as $detail) {
                $detail->produk->increment('stok', $detail->jumlah);
            }

            $pengajuan->update([
                'status' => 'disetujui',
                'disetujui_pada' => now(),
                'disetujui_oleh' => $request->user()->id,
            ]);

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => now()->toDateString(),
                'jenis' => 'pengeluaran',
                'kategori' => 'Pengajuan Stok',
                'nominal' => (int) $pengajuan->total,
                'referensi_id' => 'pengajuan_stok:'.$pengajuan->id,
                'keterangan' => 'Pembelian stok gas ke distributor - '.$pengajuan->nomor_pengajuan,
                'user_id' => $request->user()->id,
            ]);
        });

        $pengajuan->load(['kasir', 'disetujuiOleh', 'detail.produk']);

        return $this->ok(new PengajuanStokResource($pengajuan), 'Pengajuan disetujui dan stok telah ditambahkan.');
    }

    public function tolak(Request $request, PengajuanStok $pengajuan): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return $this->error('Hanya administrator yang dapat menolak pengajuan stok.', 403);
        }

        if ($pengajuan->status !== 'menunggu') {
            return $this->error('Pengajuan sudah diproses sebelumnya.', 409);
        }

        $pengajuan->update(['status' => 'ditolak']);

        return $this->ok(new PengajuanStokResource($pengajuan->fresh()->load(['kasir', 'disetujuiOleh', 'detail.produk'])), 'Pengajuan stok ditolak.');
    }

    public function destroy(PengajuanStok $pengajuan): JsonResponse
    {
        if ($pengajuan->status !== 'menunggu') {
            return $this->error('Hanya pengajuan dengan status menunggu yang dapat dihapus.', 409);
        }

        $pengajuan->delete();

        return $this->ok(null, 'Pengajuan stok berhasil dihapus.');
    }

    protected function nomorOtomatis(): string
    {
        $prefix = 'STK-'.now()->format('Ymd').'-';
        $terakhir = PengajuanStok::where('nomor_pengajuan', 'like', $prefix.'%')
            ->orderByDesc('nomor_pengajuan')
            ->value('nomor_pengajuan');
        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }

    protected function nomorTransaksiOtomatis(): string
    {
        $prefix = 'TRX-'.now()->format('Ymd').'-';
        $terakhir = Transaksi::where('nomor_transaksi', 'like', $prefix.'%')
            ->orderByDesc('nomor_transaksi')
            ->value('nomor_transaksi');
        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }
}
