<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DetailPengajuanStokResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'produk_id' => $this->produk_id,
            'produk' => $this->whenLoaded('produk', fn () => $this->produk ? new ProdukResource($this->produk) : null),
            'jumlah' => (int) $this->jumlah,
            'harga_beli_satuan' => (int) $this->harga_beli_satuan,
            'subtotal' => (int) $this->subtotal,
        ];
    }
}
