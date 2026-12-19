<?php

namespace App\Http\Requests\Api\V1\Pelanggan;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePelangganRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        $pelanggan = $this->route('pelanggan');

        return [
            'kode_pelanggan' => ['required', 'string', 'max:20', Rule::unique('pelanggan', 'kode_pelanggan')->ignore($pelanggan?->id)],
            'nama' => ['required', 'string', 'max:120'],
            'telepon' => ['required', 'string', 'max:20'],
            'no_hp' => ['nullable', 'string', 'max:20'],
            'alamat' => ['required', 'string', 'max:500'],
            'saldo' => ['nullable', 'integer', 'min:0'],
            'status' => ['required', 'in:aktif,nonaktif'],
        ];
    }
}
