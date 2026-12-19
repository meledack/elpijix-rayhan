@extends('layouts.app')

@section('title', '- Data Pelanggan')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Data Pelanggan</h2>
            <p class="text-sm text-gray-500">Kelola data pelanggan pangkalan gas</p>
        </div>
        <a href="{{ route('pelanggan.create') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
            + Tambah Pelanggan
        </a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-4">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-4">{{ session('gagal') }}</div>
    @endif

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <form method="GET" class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="relative">
                    <input name="q" value="{{ $q }}" placeholder="Cari nama, kode, atau telepon..." class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                    <div class="absolute left-3 top-2.5 text-gray-400">🔍</div>
                </div>
                <select name="status" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">Semua Status</option>
                    <option value="aktif" {{ $status === 'aktif' ? 'selected' : '' }}>Aktif</option>
                    <option value="nonaktif" {{ $status === 'nonaktif' ? 'selected' : '' }}>Nonaktif</option>
                </select>
                <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium">
                    Filter
                </button>
            </form>
        </div>
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap">Kode</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap">Nama</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap">Telepon</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap">Alamat</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap text-right">Saldo</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap">Status</th>
                        <th class="px-3 py-3 border-b text-sm font-semibold text-gray-600 whitespace-nowrap text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($pelanggans as $p)
                        <tr>
                            <td class="px-3 py-3 text-sm text-gray-700 whitespace-nowrap">{{ $p->kode_pelanggan }}</td>
                            <td class="px-3 py-3 text-sm font-medium text-gray-800">{{ $p->nama }}</td>
                            <td class="px-3 py-3 text-sm text-gray-700 whitespace-nowrap">{{ $p->telepon }}</td>
                            <td class="px-3 py-3 text-sm text-gray-600 max-w-[200px] truncate">{{ $p->alamat }}</td>
                            <td class="px-3 py-3 text-sm font-medium text-gray-800 text-right tabular-nums whitespace-nowrap">Rp {{ number_format($p->saldo, 0, ',', '.') }}</td>
                            <td class="px-3 py-3">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $p->status === 'aktif' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700' }}">
                                    {{ ucfirst($p->status) }}
                                </span>
                            </td>
                            <td class="px-3 py-3 text-center">
                                <a href="{{ route('pelanggan.edit', $p) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Ubah</a>
                                <form action="{{ route('pelanggan.destroy', $p) }}" method="POST" class="inline">
                                    @csrf @method('DELETE')
                                    <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Yakin ingin menghapus pelanggan ini?')">Hapus</button>
                                </form>
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="7" class="px-4 py-6 text-center text-gray-500">Data pelanggan tidak ditemukan.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        {{ $pelanggans->links() }}
    </div>
</div>
@endsection
