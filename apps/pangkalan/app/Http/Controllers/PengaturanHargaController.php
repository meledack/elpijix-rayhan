<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PengaturanHargaController extends Controller
{
    /** Halaman pengaturan harga (khusus admin). */
    public function index(): View
    {
        return view('pengaturan.harga', [
            'hargaGas3kg' => Setting::hargaGas3kg(),
        ]);
    }

    /** Simpan perubahan harga — langsung berlaku untuk pesanan pelanggan. */
    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'harga_gas_3kg' => ['required', 'integer', 'min:0', 'max:999999999'],
        ], [
            'harga_gas_3kg.required' => 'Harga gas 3 kg wajib diisi.',
            'harga_gas_3kg.integer' => 'Harga harus berupa angka (tanpa titik/koma).',
            'harga_gas_3kg.min' => 'Harga tidak boleh negatif.',
        ]);

        Setting::simpanHargaGas3kg((int) $data['harga_gas_3kg']);

        return redirect()
            ->route('pengaturan.harga.index')
            ->with('sukses', 'Harga Tabung Gas 3 kg diperbarui menjadi Rp '.number_format((int) $data['harga_gas_3kg'], 0, ',', '.').' — langsung berlaku untuk pesanan pelanggan.');
    }
}
