<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProdukResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $stok = (int) $this->stok;
        $minimal = (int) $this->stok_minimal;

        return [
            'id' => $this->id,
            'kode_produk' => $this->kode_produk,
            'nama_produk' => $this->nama_produk,
            'satuan' => $this->satuan,
            'harga_beli' => (int) $this->harga_beli,
            'harga_jual' => (int) $this->harga_jual,
            'stok' => $stok,
            'stok_minimal' => $minimal,
            'is_aktif' => (bool) $this->is_aktif,
            'is_dijual' => $this->isDijual(),
            'status_stok' => $stok <= $minimal ? 'menipis' : ($stok <= $minimal * 2 ? 'waspada' : 'aman'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
