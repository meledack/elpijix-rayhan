<?php

namespace App\Http\Controllers;

use App\Models\Produk;
use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class ProdukController extends Controller
{
    public function index(Request $request): View
    {
        $q = $request->string('q')->toString();

        $produks = Produk::when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
            $x->where('nama_produk', 'like', "%{$q}%")
                ->orWhere('kode_produk', 'like', "%{$q}%");
        }))
            ->orderBy('nama_produk')
            ->paginate(10)
            ->withQueryString();

        return view('produk.index', compact('produks', 'q'));
    }

    public function create(): View
    {
        return view('produk.form', ['produk' => new Produk()]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'kode_produk' => ['required', 'string', 'max:20', 'unique:produk,kode_produk'],
            'nama_produk' => ['required', 'string', 'max:100'],
            'satuan' => ['required', 'string', 'max:20'],
            'harga_beli' => ['required', 'integer', 'min:0'],
            'harga_jual' => ['required', 'integer', 'min:0'],
            'stok' => ['required', 'integer', 'min:0'],
            'stok_minimal' => ['required', 'integer', 'min:0'],
            'is_aktif' => ['nullable', 'boolean'],
        ]);

        $data['is_aktif'] = $request->boolean('is_aktif');

        $produk = Produk::create($data);

        // Produk gas 3 kg: harga jual di form ini sekaligus menjadi harga aktif
        // yang dipakai halaman pelanggan (settings.harga_gas_3kg).
        if ($produk->isDijual()) {
            Setting::simpanHargaGas3kg((int) $data['harga_jual']);
        }

        return redirect()->route('produk.index')->with('sukses', 'Produk "'.$data['nama_produk'].'" berhasil ditambahkan.');
    }

    public function edit(Produk $produk): View
    {
        return view('produk.form', compact('produk'));
    }

    public function update(Request $request, Produk $produk): RedirectResponse
    {
        $data = $request->validate([
            'kode_produk' => ['required', 'string', 'max:20', 'unique:produk,kode_produk,'.$produk->id],
            'nama_produk' => ['required', 'string', 'max:100'],
            'satuan' => ['required', 'string', 'max:20'],
            'harga_beli' => ['required', 'integer', 'min:0'],
            'harga_jual' => ['required', 'integer', 'min:0'],
            'stok' => ['required', 'integer', 'min:0'],
            'stok_minimal' => ['required', 'integer', 'min:0'],
            'is_aktif' => ['nullable', 'boolean'],
        ]);

        $data['is_aktif'] = $request->boolean('is_aktif');

        $produk->update($data);

        // Produk gas 3 kg: samakan harga aktif pelanggan dengan harga jual
        // yang baru disimpan agar tidak ada selisih 22.000 vs 23.000.
        if ($produk->isDijual()) {
            Setting::simpanHargaGas3kg((int) $data['harga_jual']);
        }

        return redirect()->route('produk.index')->with('sukses', 'Produk berhasil diperbarui.');
    }

    public function destroy(Produk $produk): RedirectResponse
    {
        if ($produk->detailPesanan()->exists() || $produk->detailPengajuanStok()->exists()) {
            return back()->with('gagal', 'Produk memiliki transaksi sehingga tidak dapat dihapus.');
        }

        $produk->delete();

        return redirect()->route('produk.index')->with('sukses', 'Produk berhasil dihapus.');
    }
}
