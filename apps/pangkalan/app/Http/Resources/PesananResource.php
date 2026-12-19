<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PesananResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nomor_pesanan' => $this->nomor_pesanan,
            'pelanggan_id' => $this->pelanggan_id,
            'pelanggan' => $this->whenLoaded('pelanggan', fn () => $this->pelanggan ? new PelangganResource($this->pelanggan) : null),
            'user_id' => $this->user_id,
            'kasir' => $this->whenLoaded('kasir', fn () => $this->kasir ? new UserResource($this->kasir) : null),
            'tanggal' => $this->tanggal?->toDateString(),
            'jenis_pesanan' => $this->jenis_pesanan,
            'alamat_pengiriman' => $this->alamat_pengiriman,
            'status' => $this->status,
            'label_status' => \App\Models\Pesanan::LABEL_STATUS[$this->status] ?? $this->status,
            'catatan' => $this->catatan,
            'catatan_admin' => $this->catatan_admin,
            'total' => (int) $this->total,
            'dibayar' => (int) $this->dibayar,
            'kembalian' => (int) $this->kembalian,
            'sisa_tagihan' => $this->sisaTagihan(),
            'is_lunas' => $this->isLunas(),
            'detail' => DetailPesananResource::collection($this->whenLoaded('detail')),
            'transaksi' => $this->whenLoaded('transaksi', fn () => $this->transaksi ? new TransaksiResource($this->transaksi) : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
