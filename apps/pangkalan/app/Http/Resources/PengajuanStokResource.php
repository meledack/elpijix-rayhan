<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PengajuanStokResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nomor_pengajuan' => $this->nomor_pengajuan,
            'user_id' => $this->user_id,
            'kasir' => $this->whenLoaded('kasir', fn () => $this->kasir ? new UserResource($this->kasir) : null),
            'tanggal' => $this->tanggal?->toDateString(),
            'status' => $this->status,
            'total' => (int) $this->total,
            'catatan' => $this->catatan,
            'disetujui_pada' => $this->disetujui_pada?->toIso8601String(),
            'disetujui_oleh' => $this->disetujui_oleh,
            'penyetuju' => $this->whenLoaded('disetujuiOleh', fn () => $this->disetujuiOleh ? new UserResource($this->disetujuiOleh) : null),
            'detail' => DetailPengajuanStokResource::collection($this->whenLoaded('detail')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
