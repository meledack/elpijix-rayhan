@extends('layouts.app')

@section('title', '- Pesanan Pelanggan')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pesanan Pelanggan</h2>
            <p class="text-sm text-gray-500">Pemesanan gas COD (antar rumah / ambil di tempat)</p>
        </div>
        <a href="{{ route('pesanan.create') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
            + Pesanan Baru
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
            <form method="GET" class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <input name="q" value="{{ $q }}" placeholder="Cari nomor atau nama pelanggan..." class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                <select name="status" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">Semua Status</option>
                    @foreach (\App\Models\Pesanan::LABEL_STATUS as $val => $label)
                        <option value="{{ $val }}" {{ $status === $val ? 'selected' : '' }}>{{ $label }}</option>
                    @endforeach
                </select>
                <select name="jenis" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">Semua Jenis</option>
                    <option value="antar" {{ $jenis === 'antar' ? 'selected' : '' }}>Antar (COD)</option>
                    <option value="ambil" {{ $jenis === 'ambil' ? 'selected' : '' }}>Ambil di Tempat</option>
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
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">No. Pesanan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Pelanggan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Tanggal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Jenis</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Total</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Status</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($pesanans as $p)
                        <tr>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $p->nomor_pesanan }}</td>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $p->pelanggan->nama }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ \Carbon\Carbon::parse($p->tanggal)->format('d M Y') }}</td>
                            <td class="px-4 py-3 text-sm text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $p->jenis_pesanan === 'antar' ? 'bg-blue-100 text-blue-700' : 'bg-indigo-100 text-indigo-700' }}">
                                    {{ $p->jenis_pesanan === 'antar' ? 'Antar (COD)' : 'Ambil di Tempat' }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700">Rp {{ number_format($p->total, 0, ',', '.') }}</td>
                            <td class="px-4 py-3 text-center">
                                <form action="{{ route('pesanan.status', $p) }}" method="POST" class="inline-flex items-center gap-2">
                                    @csrf @method('PUT')
                                    <select name="status" onchange="this.form.submit()" class="text-xs border border-gray-300 rounded px-1.5 py-0.5 bg-white focus:ring-emerald-500 outline-none">
                                        @foreach (\App\Models\Pesanan::LABEL_STATUS as $val => $label)
                                            <option value="{{ $val }}" {{ $p->status === $val ? 'selected' : '' }}>{{ $label }}</option>
                                        @endforeach
                                    </select>
                                </form>
                            </td>
                            <td class="px-4 py-3 text-center">
                                <a href="{{ route('pesanan.show', $p) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Detail</a>
                                @if ($p->status !== 'selesai')
                                    <form action="{{ route('pesanan.destroy', $p) }}" method="POST" class="inline">
                                        @csrf @method('DELETE')
                                        <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Batalkan pesanan ini?')">Batalkan</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="7" class="px-4 py-6 text-center text-gray-500">Tidak ada pesanan.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        {{ $pesanans->links() }}
    </div>
</div>
@endsection
