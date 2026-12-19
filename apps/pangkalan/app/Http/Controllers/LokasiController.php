<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\View\View;

class LokasiController extends Controller
{
    /** Halaman publik: peta, alamat, jam buka, dan kontak pangkalan. */
    public function index(): View
    {
        return view('lokasi.index', [
            'lokasi' => Setting::lokasi(),
            'hargaGas' => Setting::hargaGas3kg(),
        ]);
    }
}
