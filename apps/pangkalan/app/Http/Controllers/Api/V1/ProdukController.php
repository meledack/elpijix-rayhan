<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\Produk\StoreProdukRequest;
use App\Http\Requests\Api\V1\Produk\UpdateProdukRequest;
use App\Http\Resources\ProdukResource;
use App\Models\Produk;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProdukController extends ApiController
{
    /** Daftar produk. Pelanggan hanya melihat produk aktif. */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $q = $request->string('q')->toString();
        $status = $request->string('status')->toString();

        $query = Produk::query()
            ->when($user?->isPelanggan(), fn ($builder) => $builder->where('is_aktif', true))
            ->when($q !== '', fn ($builder) => $builder->where(function ($sub) use ($q) {
                $sub->where('nama_produk', 'like', "%{$q}%")
                    ->orWhere('kode_produk', 'like', "%{$q}%");
            }))
            ->when($request->boolean('dijual'), fn ($builder) => $builder->dijual())
            ->when($status === 'menipis', fn ($builder) => $builder->whereColumn('stok', '<=', 'stok_minimal'))
            ->when($status === 'habis', fn ($builder) => $builder->where('stok', 0))
            ->orderBy('nama_produk');

        $produk = $query->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($produk, ProdukResource::class, 'Daftar produk.');
    }

    public function show(Request $request, Produk $produk): JsonResponse
    {
        if ($request->user()?->isPelanggan() && ! $produk->is_aktif) {
            return $this->error('Produk tidak tersedia.', 404);
        }

        return $this->ok(new ProdukResource($produk), 'Detail produk.');
    }

    public function store(StoreProdukRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['is_aktif'] = $request->boolean('is_aktif', true);

        $produk = Produk::create($data);

        if ($produk->isDijual()) {
            Setting::simpanHargaGas3kg((int) $data['harga_jual']);
        }

        return $this->created(new ProdukResource($produk), 'Produk berhasil dibuat.');
    }

    public function update(UpdateProdukRequest $request, Produk $produk): JsonResponse
    {
        $data = $request->validated();
        $data['is_aktif'] = $request->boolean('is_aktif', $produk->is_aktif);

        $produk->update($data);

        if ($produk->isDijual()) {
            Setting::simpanHargaGas3kg((int) $data['harga_jual']);
        }

        return $this->ok(new ProdukResource($produk->fresh()), 'Produk berhasil diperbarui.');
    }

    public function destroy(Produk $produk): JsonResponse
    {
        if ($produk->detailPesanan()->exists() || $produk->detailPengajuanStok()->exists()) {
            return $this->error('Produk memiliki riwayat transaksi sehingga tidak dapat dihapus.', 409);
        }

        $produk->delete();

        return $this->ok(null, 'Produk berhasil dihapus.');
    }
}
