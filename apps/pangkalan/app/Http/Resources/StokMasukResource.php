<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StokMasukResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'produk_id' => $this->produk_id,
            'produk' => $this->whenLoaded('produk', fn () => $this->produk ? new ProdukResource($this->produk) : null),
            'user_id' => $this->user_id,
            'petugas' => $this->whenLoaded('petugas', fn () => $this->petugas ? new UserResource($this->petugas) : null),
            'tanggal' => $this->tanggal?->toDateString(),
            'jumlah' => (int) $this->jumlah,
            'keterangan' => $this->keterangan,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
