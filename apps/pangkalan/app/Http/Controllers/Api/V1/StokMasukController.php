<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\StokMasuk\StoreStokMasukRequest;
use App\Http\Resources\StokMasukResource;
use App\Models\Produk;
use App\Models\StokMasuk;
use App\Models\Transaksi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StokMasukController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $stokMasuk = StokMasuk::with(['produk', 'petugas'])
            ->when($request->filled('produk_id'), fn ($builder) => $builder->where('produk_id', $request->integer('produk_id')))
            ->when($request->filled('dari'), fn ($builder) => $builder->whereDate('tanggal', '>=', $request->date('dari')))
            ->when($request->filled('sampai'), fn ($builder) => $builder->whereDate('tanggal', '<=', $request->date('sampai')))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($stokMasuk, StokMasukResource::class, 'Riwayat stok masuk.');
    }

    public function show(StokMasuk $stokMasuk): JsonResponse
    {
        $stokMasuk->load(['produk', 'petugas']);

        return $this->ok(new StokMasukResource($stokMasuk), 'Detail stok masuk.');
    }

    public function store(StoreStokMasukRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        $stokMasuk = DB::transaction(function () use ($data, $user) {
            $produk = Produk::lockForUpdate()->findOrFail($data['produk_id']);
            $produk->increment('stok', (int) $data['jumlah']);

            $stokMasuk = StokMasuk::create([
                'produk_id' => $produk->id,
                'user_id' => $user->id,
                'tanggal' => $data['tanggal'],
                'jumlah' => (int) $data['jumlah'],
                'keterangan' => $data['keterangan'] ?? null,
            ]);

            $totalBiaya = (int) $produk->harga_beli * (int) $data['jumlah'];

            Transaksi::catatOtomatis([
                'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
                'tanggal' => $data['tanggal'],
                'jenis' => 'pengeluaran',
                'kategori' => 'Kulakan Stok',
                'nominal' => $totalBiaya,
                'referensi_id' => 'stok_masuk:'.$stokMasuk->id,
                'keterangan' => 'Kulakan '.$produk->nama_produk.' × '.number_format((int) $data['jumlah'], 0, ',', '.')
                    .' @ Rp '.number_format((int) $produk->harga_beli, 0, ',', '.'),
                'user_id' => $user->id,
            ]);

            return $stokMasuk;
        });

        $stokMasuk->load(['produk', 'petugas']);

        return $this->created(new StokMasukResource($stokMasuk), 'Stok masuk berhasil dicatat dan pengeluaran kulakan otomatis dibuat.');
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
