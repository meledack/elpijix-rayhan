<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DetailPesananResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'produk_id' => $this->produk_id,
            'produk' => $this->whenLoaded('produk', fn () => $this->produk ? new ProdukResource($this->produk) : null),
            'jumlah' => (int) $this->jumlah,
            'harga_satuan' => (int) $this->harga_satuan,
            'subtotal' => (int) $this->subtotal,
        ];
    }
}
