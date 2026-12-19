<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\Pelanggan\StorePelangganRequest;
use App\Http\Requests\Api\V1\Pelanggan\UpdatePelangganRequest;
use App\Http\Resources\PelangganResource;
use App\Models\Pelanggan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PelangganController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $q = $request->string('q')->toString();
        $status = $request->string('status')->toString();

        $pelanggan = Pelanggan::withCount('pesanan')
            ->when($q !== '', fn ($builder) => $builder->where(function ($sub) use ($q) {
                $sub->where('nama', 'like', "%{$q}%")
                    ->orWhere('kode_pelanggan', 'like', "%{$q}%")
                    ->orWhere('telepon', 'like', "%{$q}%");
            }))
            ->when($status !== '', fn ($builder) => $builder->where('status', $status))
            ->orderBy('nama')
            ->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($pelanggan, PelangganResource::class, 'Daftar pelanggan.');
    }

    public function show(Pelanggan $pelanggan): JsonResponse
    {
        $pelanggan->load('user')->loadCount('pesanan');

        return $this->ok(new PelangganResource($pelanggan), 'Detail pelanggan.');
    }

    public function store(StorePelangganRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['saldo'] = (int) ($data['saldo'] ?? 0);

        $pelanggan = Pelanggan::create($data);

        return $this->created(new PelangganResource($pelanggan), 'Pelanggan berhasil dibuat.');
    }

    public function update(UpdatePelangganRequest $request, Pelanggan $pelanggan): JsonResponse
    {
        $data = $request->validated();
        $data['saldo'] = (int) ($data['saldo'] ?? 0);

        $pelanggan->update($data);

        if ($pelanggan->user_id) {
            $pelanggan->user()->update(['telepon' => $data['telepon']]);
        }

        return $this->ok(new PelangganResource($pelanggan->fresh()), 'Pelanggan berhasil diperbarui.');
    }

    public function destroy(Pelanggan $pelanggan): JsonResponse
    {
        if ($pelanggan->pesanan()->exists()) {
            return $this->error('Pelanggan memiliki riwayat pesanan sehingga tidak dapat dihapus.', 409);
        }

        $pelanggan->delete();

        return $this->ok(null, 'Pelanggan berhasil dihapus.');
    }
}
