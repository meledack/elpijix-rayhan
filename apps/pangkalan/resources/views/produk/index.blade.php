@extends('layouts.app')

@section('title', '- Data Produk')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Produk & Stok Gas</h2>
            <p class="text-sm text-gray-500">Katalog produk dan manajemen stok pangkalan</p>
        </div>
        <a href="{{ route('produk.create') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
            + Tambah Produk
        </a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-4">{{ session('sukses') }}</div>
    @endif

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <form method="GET" class="flex flex-col md:flex-row gap-3">
                <input name="q" value="{{ $q }}" placeholder="Cari nama atau kode produk..." class="w-full md:w-80 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium">Cari</button>
            </form>
        </div>
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Kode</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Nama Produk</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Satuan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Harga Beli</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Harga Jual</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Stok</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Minimal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Aktif</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($produks as $p)
                        <tr>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $p->kode_produk }}</td>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $p->nama_produk }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ $p->satuan }}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700">Rp {{ number_format($p->harga_beli, 0, ',', '.') }}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700">Rp {{ number_format($p->harga_jual, 0, ',', '.') }}</td>
                            <td class="px-4 py-3 text-sm text-center font-medium
                                {{ $p->stokKurangDariMinimal() ? 'text-red-600' : 'text-emerald-600' }}">
                                {{ $p->stok }}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ $p->stok_minimal }}</td>
                            <td class="px-4 py-3 text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $p->is_aktif ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700' }}">
                                    {{ $p->is_aktif ? 'Ya' : 'Tidak' }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-center">
                                <a href="{{ route('produk.edit', $p) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Ubah</a>
                                <form action="{{ route('produk.destroy', $p) }}" method="POST" class="inline">
                                    @csrf @method('DELETE')
                                    <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Yakin ingin menghapus produk ini?')">Hapus</button>
                                </form>
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="9" class="px-4 py-6 text-center text-gray-500">Data produk tidak ditemukan.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        {{ $produks->links() }}
    </div>
</div>
@endsection
