<?php

namespace App\Http\Requests\Api\V1\Produk;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProdukRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        $produk = $this->route('produk');

        return [
            'kode_produk' => ['required', 'string', 'max:20', Rule::unique('produk', 'kode_produk')->ignore($produk?->id)],
            'nama_produk' => ['required', 'string', 'max:100'],
            'satuan' => ['required', 'string', 'max:20'],
            'harga_beli' => ['required', 'integer', 'min:0'],
            'harga_jual' => ['required', 'integer', 'min:0'],
            'stok' => ['required', 'integer', 'min:0'],
            'stok_minimal' => ['required', 'integer', 'min:0'],
            'is_aktif' => ['nullable', 'boolean'],
        ];
    }
}
