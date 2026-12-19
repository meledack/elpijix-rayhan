<?php

namespace App\Http\Requests\Api\V1\Produk;

use Illuminate\Foundation\Http\FormRequest;

class StoreProdukRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'kode_produk' => ['required', 'string', 'max:20', 'unique:produk,kode_produk'],
            'nama_produk' => ['required', 'string', 'max:100'],
            'satuan' => ['required', 'string', 'max:20'],
            'harga_beli' => ['required', 'integer', 'min:0'],
            'harga_jual' => ['required', 'integer', 'min:0'],
            'stok' => ['required', 'integer', 'min:0'],
            'stok_minimal' => ['required', 'integer', 'min:0'],
            'is_aktif' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'kode_produk.unique' => 'Kode produk sudah dipakai.',
            'harga_beli.integer' => 'Harga beli harus berupa angka.',
            'harga_jual.integer' => 'Harga jual harus berupa angka.',
        ];
    }
}
