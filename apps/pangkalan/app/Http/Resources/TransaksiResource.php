<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransaksiResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nomor_transaksi' => $this->nomor_transaksi,
            'tanggal' => $this->tanggal?->toDateString(),
            'jenis' => $this->jenis,
            'kategori' => $this->kategori,
            'nominal' => (int) $this->nominal,
            'pesanan_id' => $this->pesanan_id,
            'pesanan' => $this->whenLoaded('pesanan', fn () => $this->pesanan ? new PesananResource($this->pesanan) : null),
            'referensi_id' => $this->referensi_id,
            'keterangan' => $this->keterangan,
            'user_id' => $this->user_id,
            'kasir' => $this->whenLoaded('kasir', fn () => $this->kasir ? new UserResource($this->kasir) : null),
            'otomatis' => $this->isOtomatis(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
