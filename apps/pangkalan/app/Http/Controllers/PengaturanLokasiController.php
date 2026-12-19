<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PengaturanLokasiController extends Controller
{
    /** Form pengaturan lokasi & kontak pangkalan (khusus admin). */
    public function index(): View
    {
        return view('pengaturan.lokasi', [
            'lokasi' => Setting::lokasi(),
        ]);
    }

    /** Simpan titik peta dan informasi kontak pangkalan. */
    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'nama' => ['required', 'string', 'max:120'],
            'alamat' => ['required', 'string', 'max:500'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'jam' => ['required', 'string', 'max:120'],
            'whatsapp' => ['required', 'string', 'max:30'],
            'catatan' => ['nullable', 'string', 'max:500'],
        ], [
            'latitude.between' => 'Latitude harus berada di antara -90 dan 90.',
            'longitude.between' => 'Longitude harus berada di antara -180 dan 180.',
            'latitude.required' => 'Tentukan titik lokasi dengan mengklik peta.',
            'longitude.required' => 'Tentukan titik lokasi dengan mengklik peta.',
        ]);

        Setting::simpanNilai(Setting::KEY_LOKASI_NAMA, $data['nama']);
        Setting::simpanNilai(Setting::KEY_LOKASI_ALAMAT, $data['alamat']);
        Setting::simpanNilai(Setting::KEY_LOKASI_LATITUDE, (string) $data['latitude']);
        Setting::simpanNilai(Setting::KEY_LOKASI_LONGITUDE, (string) $data['longitude']);
        Setting::simpanNilai(Setting::KEY_LOKASI_JAM, $data['jam']);
        Setting::simpanNilai(Setting::KEY_LOKASI_WHATSAPP, $data['whatsapp']);
        Setting::simpanNilai(Setting::KEY_LOKASI_CATATAN, $data['catatan'] ?? null);

        return redirect()
            ->route('pengaturan.lokasi.index')
            ->with('sukses', 'Lokasi dan kontak pangkalan berhasil diperbarui. Titik baru langsung tampil di peta pelanggan.');
    }
}
