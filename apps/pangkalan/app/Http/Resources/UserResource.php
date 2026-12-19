<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            'label_role' => $this->labelRole(),
            'telepon' => $this->telepon,
            'alamat' => $this->alamat,
            'alamat_utama' => $this->alamat_utama,
            'nomor_hp' => $this->nomor_hp,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
