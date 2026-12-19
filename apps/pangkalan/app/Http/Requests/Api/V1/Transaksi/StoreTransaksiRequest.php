<?php

namespace App\Http\Requests\Api\V1\Transaksi;

use Illuminate\Foundation\Http\FormRequest;

class StoreTransaksiRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'nomor_transaksi' => ['nullable', 'string', 'max:30', 'unique:transaksi,nomor_transaksi'],
            'tanggal' => ['required', 'date'],
            'jenis' => ['required', 'in:pemasukan,pengeluaran'],
            'kategori' => ['required', 'string', 'max:60'],
            'nominal' => ['required', 'integer', 'min:0'],
            'pesanan_id' => ['nullable', 'integer', 'exists:pesanan,id'],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ];
    }
}
