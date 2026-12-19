<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PelangganResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'kode_pelanggan' => $this->kode_pelanggan,
            'nama' => $this->nama,
            'telepon' => $this->telepon,
            'no_hp' => $this->no_hp,
            'alamat' => $this->alamat,
            'tanggal_daftar' => $this->tanggal_daftar?->toDateString(),
            'saldo' => (int) $this->saldo,
            'status' => $this->status,
            'jumlah_pesanan' => $this->whenCounted('pesanan'),
            'user' => $this->whenLoaded('user', fn () => $this->user ? new UserResource($this->user) : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
