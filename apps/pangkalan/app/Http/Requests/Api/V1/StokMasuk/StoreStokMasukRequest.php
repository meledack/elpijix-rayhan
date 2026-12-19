<?php

namespace App\Http\Requests\Api\V1\StokMasuk;

use Illuminate\Foundation\Http\FormRequest;

class StoreStokMasukRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'tanggal' => ['required', 'date'],
            'produk_id' => ['required', 'integer', 'exists:produk,id'],
            'jumlah' => ['required', 'integer', 'min:1', 'max:100000'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ];
    }
}
