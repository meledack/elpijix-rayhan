@extends('layouts.app')

@section('title', '- Stok Masuk')

@section('content')
<div class="max-w-6xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Stok Masuk</h2>
            <p class="text-sm text-gray-500">Input barang datang (mis. Senin gas masuk 100 tabung) — stok langsung terisi otomatis</p>
        </div>
        <a href="{{ route('produk.index') }}" class="text-sm text-accent hover:underline font-medium">← Kembali ke Produk & Stok</a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-6">{{ session('gagal') }}</div>
    @endif
    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <!-- Form input stok masuk -->
    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6">
        <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4">Input Barang Masuk</h3>
        <form method="POST" action="{{ route('stok_masuk.store') }}" class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            @csrf
            <div class="md:col-span-2">
                <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
                <input type="date" name="tanggal" value="{{ old('tanggal', $tanggal) }}" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent outline-none bg-white">
            </div>
            <div class="md:col-span-4">
                <label class="block text-sm font-medium text-gray-700 mb-1">Produk</label>
                <select name="produk_id" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent outline-none bg-white">
                    <option value="">-- Pilih Produk --</option>
                    @foreach ($produks as $prd)
                        <option value="{{ $prd->id }}" {{ old('produk_id') == $prd->id ? 'selected' : '' }}>
                            {{ $prd->nama_produk }} (stok {{ $prd->stok }})
                        </option>
                    @endforeach
                </select>
            </div>
            <div class="md:col-span-2">
                <label class="block text-sm font-medium text-gray-700 mb-1">Jumlah Masuk</label>
                <input type="number" name="jumlah" value="{{ old('jumlah', 100) }}" min="1" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent outline-none bg-white">
            </div>
            <div class="md:col-span-3">
                <label class="block text-sm font-medium text-gray-700 mb-1">Keterangan</label>
                <input type="text" name="keterangan" value="{{ old('keterangan') }}" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent outline-none bg-white" placeholder="mis. Senin gas masuk dari distributor">
            </div>
            <div class="md:col-span-1">
                <button type="submit" class="w-full bg-accent hover:opacity-90 text-white px-4 py-2 rounded-lg font-semibold text-sm transition shadow-sm">
                    Simpan
                </button>
            </div>
        </form>
    </div>

    <!-- Riwayat -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider">Riwayat Stok Masuk</h3>
        </div>
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Tanggal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Produk</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Jumlah Masuk</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Stok Sekarang</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Keterangan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Diinput Oleh</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($stokMasuks as $sm)
                        <tr>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $sm->tanggal->format('d M Y') }}</td>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $sm->produk->nama_produk }}</td>
                            <td class="px-4 py-3 text-sm text-center">
                                <span class="font-mono font-bold text-emerald-600">+{{ number_format($sm->jumlah, 0, ',', '.') }}</span>
                            </td>
                            <td class="px-4 py-3 text-sm text-center font-mono text-gray-700">{{ $sm->produk->stok }}</td>
                            <td class="px-4 py-3 text-sm text-gray-600">{{ $sm->keterangan ?: '—' }}</td>
                            <td class="px-4 py-3 text-sm text-gray-600">{{ optional($sm->petugas)->name }}</td>
                        </tr>
                    @empty
                        <tr>
                            <td colspan="6" class="px-4 py-8 text-center text-sm text-gray-500">Belum ada stok masuk. Input barang datang pada form di atas.</td>
                        </tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        <div class="p-4">{{ $stokMasuks->links() }}</div>
    </div>
</div>
@endsection
