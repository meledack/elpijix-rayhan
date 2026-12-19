<?php

namespace App\Http\Requests\Api\V1\Pesanan;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePesananStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isPetugas();
    }

    public function rules(): array
    {
        return [
            'status' => ['required', 'in:menunggu_konfirmasi,diproses,dalam_perjalanan,selesai,dibatalkan'],
            'catatan_admin' => ['nullable', 'string', 'max:500'],
        ];
    }
}
