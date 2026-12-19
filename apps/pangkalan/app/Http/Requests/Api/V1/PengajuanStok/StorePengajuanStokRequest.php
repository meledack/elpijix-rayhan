<?php

namespace App\Http\Requests\Api\V1\PengajuanStok;

use Illuminate\Foundation\Http\FormRequest;

class StorePengajuanStokRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'tanggal' => ['required', 'date'],
            'catatan' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.produk_id' => ['required', 'integer', 'exists:produk,id'],
            'items.*.jumlah' => ['required', 'integer', 'min:1'],
            'items.*.harga_beli_satuan' => ['required', 'integer', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'items.required' => 'Minimal satu item pengajuan wajib diisi.',
            'items.*.jumlah.min' => 'Jumlah pengajuan minimal 1.',
        ];
    }
}
