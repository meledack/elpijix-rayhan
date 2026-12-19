@extends('layouts.app')

@section('title', '- Pembukuan')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pembukuan Keuangan</h2>
            <p class="text-sm text-gray-500">Catatan pemasukan dan pengeluaran pangkalan gas</p>
        </div>
        <a href="{{ route('transaksi.create') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
            + Tambah Transaksi
        </a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-4">{{ session('sukses') }}</div>
    @endif

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <form method="GET" class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <input name="q" value="{{ $q }}" placeholder="Cari nomor, kategori, keterangan..." class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                <select name="jenis" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">Semua Jenis</option>
                    <option value="pemasukan" {{ $jenis === 'pemasukan' ? 'selected' : '' }}>Pemasukan</option>
                    <option value="pengeluaran" {{ $jenis === 'pengeluaran' ? 'selected' : '' }}>Pengeluaran</option>
                </select>
                <input name="dari" type="date" value="{{ $dari }}" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                <input name="sampai" type="date" value="{{ $sampai }}" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium">Filter</button>
            </form>
        </div>

        <!-- Ringkasan -->
        <div class="p-4 bg-gray-50 border-b grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="p-3 rounded-lg bg-white border">
                <p class="text-xs text-green-600 font-semibold uppercase mb-1">Total Pemasukan</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['pemasukan'], 0, ',', '.') }}</p>
            </div>
            <div class="p-3 rounded-lg bg-white border">
                <p class="text-xs text-red-600 font-semibold uppercase mb-1">Total Pengeluaran</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['pengeluaran'], 0, ',', '.') }}</p>
            </div>
            <div class="p-3 rounded-lg bg-white border {{ $ringkasan['saldo'] >= 0 ? 'border-green-200' : 'border-red-200' }}">
                <p class="text-xs {{ $ringkasan['saldo'] >= 0 ? 'text-green-600' : 'text-red-600' }} font-semibold uppercase mb-1">Saldo</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['saldo'], 0, ',', '.') }}</p>
            </div>
        </div>

        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">No. Transaksi</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Tanggal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Jenis</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Kategori</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Nominal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Keterangan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Dicatat Oleh</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($transaksis as $t)
                        <tr>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $t->nomor_transaksi }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ \Carbon\Carbon::parse($t->tanggal)->format('d M Y') }}</td>
                            <td class="px-4 py-3 text-sm text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $t->jenis === 'pemasukan' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700' }}">
                                    {{ $t->jenis === 'pemasukan' ? 'Masuk' : 'Keluar' }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $t->kategori }}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700 {{ $t->jenis === 'pemasukan' ? 'text-green-600' : 'text-red-600' }}">
                                {{ $t->jenis === 'pemasukan' ? '+' : '-' }} Rp {{ number_format($t->nominal, 0, ',', '.') }}
                            </td>
                            <td class="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">{{ $t->keterangan }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ optional($t->kasir)->name }}</td>
                            <td class="px-4 py-3 text-center">
                                <a href="{{ route('transaksi.edit', $t) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Ubah</a>
                                <form action="{{ route('transaksi.destroy', $t) }}" method="POST" class="inline">
                                    @csrf @method('DELETE')
                                    <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Yakin ingin menghapus transaksi ini?')">Hapus</button>
                                </form>
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="8" class="px-4 py-6 text-center text-gray-500">Tidak ada transaksi.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        {{ $transaksis->links() }}
    </div>
</div>
@endsection
