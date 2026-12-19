<?php

namespace App\Http\Controllers;

use App\Models\Pelanggan;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PelangganController extends Controller
{
    public function index(Request $request): View
    {
        $q = $request->string('q')->toString();
        $status = $request->string('status')->toString();

        $pelanggans = Pelanggan::withCount('pesanan')
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('nama', 'like', "%{$q}%")
                    ->orWhere('kode_pelanggan', 'like', "%{$q}%")
                    ->orWhere('telepon', 'like', "%{$q}%");
            }))
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->orderBy('nama')
            ->paginate(10)
            ->withQueryString();

        return view('pelanggan.index', compact('pelanggans', 'q', 'status'));
    }

    public function create(): View
    {
        return view('pelanggan.form', ['pelanggan' => new Pelanggan()]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'kode_pelanggan' => ['required', 'string', 'max:20', 'unique:pelanggan,kode_pelanggan'],
            'nama' => ['required', 'string', 'max:120'],
            'telepon' => ['required', 'string', 'max:20'],
            'alamat' => ['required', 'string', 'max:500'],
            'saldo' => ['nullable', 'integer', 'min:0'],
            'status' => ['required', 'in:aktif,nonaktif'],
        ]);

        $data['saldo'] = (int) ($data['saldo'] ?? 0);

        Pelanggan::create($data);

        return redirect()->route('pelanggan.index')->with('sukses', 'Pelanggan "'.$data['nama'].'" berhasil ditambahkan.');
    }

    public function edit(Pelanggan $pelanggan): View
    {
        return view('pelanggan.form', compact('pelanggan'));
    }

    public function update(Request $request, Pelanggan $pelanggan): RedirectResponse
    {
        $data = $request->validate([
            'kode_pelanggan' => ['required', 'string', 'max:20', 'unique:pelanggan,kode_pelanggan,'.$pelanggan->id],
            'nama' => ['required', 'string', 'max:120'],
            'telepon' => ['required', 'string', 'max:20'],
            'alamat' => ['required', 'string', 'max:500'],
            'saldo' => ['nullable', 'integer', 'min:0'],
            'status' => ['required', 'in:aktif,nonaktif'],
        ]);

        $data['saldo'] = (int) ($data['saldo'] ?? 0);

        $pelanggan->update($data);

        // Sinkronkan nomor ke akun login pelanggan (users.telepon),
        // supaya tombol "Kirim & Buka WhatsApp" selalu memakai nomor terbaru.
        if ($pelanggan->user_id) {
            $pelanggan->user()->update(['telepon' => $data['telepon']]);
        }

        return redirect()->route('pelanggan.index')->with('sukses', 'Data pelanggan berhasil diperbarui.');
    }

    public function destroy(Pelanggan $pelanggan): RedirectResponse
    {
        if ($pelanggan->pesanan()->exists()) {
            return back()->with('gagal', 'Pelanggan memiliki riwayat pesanan sehingga tidak dapat dihapus.');
        }

        $pelanggan->delete();

        return redirect()->route('pelanggan.index')->with('sukses', 'Pelanggan berhasil dihapus.');
    }
}
