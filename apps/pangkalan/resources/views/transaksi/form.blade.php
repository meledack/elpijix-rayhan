@extends('layouts.app')

@section('title', '- Tambah Transaksi')

@section('content')
<div class="max-w-lg mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">{{ $transaksi->exists ? 'Ubah' : 'Tambah' }} Transaksi</h2>
            <p class="text-sm text-gray-500">Catat pemasukan atau pengeluaran keuangan</p>
        </div>
        <a href="{{ route('transaksi.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
    </div>

    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <form method="POST" action="{{ $transaksi->exists ? route('transaksi.update', $transaksi) : route('transaksi.store') }}" class="space-y-4">
            @csrf
            @if ($transaksi->exists) @method('PUT') @endif

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Nomor Transaksi</label>
                <input name="nomor_transaksi" value="{{ old('nomor_transaksi', $transaksi->nomor_transaksi) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
                <input name="tanggal" type="date" value="{{ old('tanggal', $tanggal ?? $transaksi->tanggal?->toDateString()) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Jenis</label>
                <select name="jenis" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="pemasukan" {{ (old('jenis', $transaksi->jenis)) === 'pemasukan' ? 'selected' : '' }}>Pemasukan (Masuk)</option>
                    <option value="pengeluaran" {{ (old('jenis', $transaksi->jenis)) === 'pengeluaran' ? 'selected' : '' }}>Pengeluaran (Keluar)</option>
                </select>
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                <input name="kategori" value="{{ old('kategori', $transaksi->kategori) }}" placeholder="Contoh: Penjualan Gas, Operasional, Pengajuan Stok" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
                <input name="nominal" type="number" min="0" value="{{ old('nominal', $transaksi->nominal) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Pesanan Terkait (opsional)</label>
                <select name="pesanan_id" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">-- Tidak ada --</option>
                    @foreach ($pesanans as $ps)
                        <option value="{{ $ps->id }}" {{ old('pesanan_id', $transaksi->pesanan_id) === $ps->id ? 'selected' : '' }}>{{ $ps->nomor_pesanan }} - {{ $ps->pelanggan->nama }}</option>
                    @endforeach
                </select>
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Keterangan</label>
                <textarea name="keterangan" rows="3" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">{{ old('keterangan', $transaksi->keterangan) }}</textarea>
            </div>

            <div class="flex justify-end gap-3 pt-4">
                <a href="{{ route('transaksi.index') }}" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm">Batal</a>
                <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg font-medium text-sm transition shadow-sm">{{ $transaksi->exists ? 'Perbarui' : 'Simpan' }}</button>
            </div>
        </form>
    </div>
</div>
@endsection
