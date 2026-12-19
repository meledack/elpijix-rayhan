<?php

namespace App\Http\Requests\Api\V1\Pesanan;

use Illuminate\Foundation\Http\FormRequest;

class StorePesananRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'pelanggan_id' => ['required', 'integer', 'exists:pelanggan,id'],
            'tanggal' => ['required', 'date'],
            'jenis_pesanan' => ['required', 'in:antar,ambil'],
            'alamat_pengiriman' => ['required_if:jenis_pesanan,antar', 'nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.produk_id' => ['required', 'integer', 'exists:produk,id'],
            'items.*.jumlah' => ['required', 'integer', 'min:1'],
            'dibayar' => ['nullable', 'integer', 'min:0'],
            'catatan' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'pelanggan_id.required' => 'Pelanggan wajib dipilih.',
            'items.required' => 'Minimal satu item pesanan wajib diisi.',
            'items.*.jumlah.min' => 'Jumlah item minimal 1.',
            'alamat_pengiriman.required_if' => 'Alamat pengiriman wajib diisi untuk pesanan antar.',
        ];
    }
}
