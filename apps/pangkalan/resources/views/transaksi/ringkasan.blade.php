@extends('layouts.app')

@section('title', '- Ringkasan Keuangan')

@section('content')
<div class="max-w-2xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Ringkasan Keuangan</h2>
            <p class="text-sm text-gray-500">Rentang tanggal: {{ \Carbon\Carbon::parse($dari)->format('d M Y') }} s.d. {{ \Carbon\Carbon::parse($sampai)->format('d M Y') }}</p>
        </div>
        <a href="{{ route('transaksi.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div class="bg-white p-6 rounded-xl shadow-sm border border-green-100">
            <p class="text-xs text-green-600 font-semibold uppercase tracking-wider mb-2">Total Pemasukan</p>
            <p class="text-3xl font-bold text-gray-900">Rp {{ number_format($pemasukan, 0, ',', '.') }}</p>
        </div>
        <div class="bg-white p-6 rounded-xl shadow-sm border border-red-100">
            <p class="text-xs text-red-600 font-semibold uppercase tracking-wider mb-2">Total Pengeluaran</p>
            <p class="text-3xl font-bold text-gray-900">Rp {{ number_format($pengeluaran, 0, ',', '.') }}</p>
        </div>
        <div class="bg-white p-6 rounded-xl shadow-sm border {{ ($pemasukan - $pengeluaran) >= 0 ? 'border-emerald-100' : 'border-red-100' }}">
            <p class="text-xs {{ ($pemasukan - $pengeluaran) >= 0 ? 'text-emerald-600' : 'text-red-600' }} font-semibold uppercase tracking-wider mb-2">Saldo Bersih</p>
            <p class="text-3xl font-bold text-gray-900">Rp {{ number_format($pemasukan - $pengeluaran, 0, ',', '.') }}</p>
        </div>
    </div>

    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h3 class="text-lg font-bold text-gray-800 mb-4">Rincian per Kategori</h3>
        <div class="overflow-x-auto">
            <table class="w-full text-left divide-y">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Kategori</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Jenis</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Total (Rp)</th>
                    </tr>
                </thead>
                <tbody>
                    @forelse ($perKategori as $r)
                        <tr>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $r->kategori }}</td>
                            <td class="px-4 py-3 text-sm text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $r->jenis === 'pemasukan' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700' }}">
                                    {{ $r->jenis === 'pemasukan' ? 'Masuk' : 'Keluar' }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700">Rp {{ number_format($r->total, 0, ',', '.') }}</td>
                        </tr>
                    @empty
                        <tr><td colspan="3" class="px-4 py-6 text-center text-gray-500">Tidak ada data.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
    </div>
</div>
@endsection
