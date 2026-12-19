@extends('layouts.app')

@section('title', '- Pesanan Baru')

@section('content')
<div class="max-w-4xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pesanan Baru</h2>
            <p class="text-sm text-gray-500">Input pesanan gas pelanggan (COD antar rumah / ambil di tempat)</p>
        </div>
        <a href="{{ route('pesanan.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
    </div>

    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <form method="POST" action="{{ route('pesanan.store') }}" class="space-y-6" id="formPesanan">
            @csrf

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Pelanggan</label>
                    <select name="pelanggan_id" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                        <option value="">-- Pilih Pelanggan --</option>
                        @foreach ($pelanggans as $plg)
                            <option value="{{ $plg->id }}" {{ old('pelanggan_id') == $plg->id ? 'selected' : '' }}>{{ $plg->kode_pelanggan }} - {{ $plg->nama }} ({{ $plg->telepon }})</option>
                        @endforeach
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Pesanan</label>
                    <input name="tanggal" type="date" value="{{ old('tanggal', $tanggal) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                </div>
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Jenis Pesanan</label>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label class="flex items-center gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition">
                        <input name="jenis_pesanan" type="radio" value="antar" {{ old('jenis_pesanan', 'antar') === 'antar' ? 'checked' : '' }} class="w-5 h-5 text-emerald-600">
                        <span>Antar ke Rumah (COD)</span>
                    </label>
                    <label class="flex items-center gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition">
                        <input name="jenis_pesanan" type="radio" value="ambil" {{ old('jenis_pesanan') === 'ambil' ? 'checked' : '' }} class="w-5 h-5 text-emerald-600">
                        <span>Ambil di Tempat</span>
                    </label>
                </div>
            </div>

            <div id="alamatPengiriman" class="{{ old('jenis_pesanan') === 'ambil' ? 'hidden' : '' }}">
                <label class="block text-sm font-medium text-gray-700 mb-1">Alamat Pengiriman</label>
                <input name="alamat_pengiriman" type="text" value="{{ old('alamat_pengiriman') }}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white" placeholder="Contoh: Jl. Melati No. 10, Rayhan">
            </div>

            <div class="border-t pt-6">
                <div class="flex justify-between items-center mb-4">
                    <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider">Barang yang Dipesan</h3>
                    <button type="button" id="tambahBaris" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-semibold transition">+ Tambah Baris</button>
                </div>

                <div id="tabelBarang" class="space-y-3"></div>
                <p class="text-xs text-gray-500 mt-2">Isi jumlah 0 pada baris yang tidak dipesan.</p>

                <div class="mt-4 pt-4 border-t">
                    <div class="flex justify-between items-center text-lg font-bold">
                        <span class="text-gray-700">Total Keseluruhan</span>
                        <span id="totalDisplay" class="text-emerald-600 font-mono">Rp 0</span>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Jumlah Dibayar (Rp)</label>
                    <input name="dibayar" type="number" min="0" value="{{ old('dibayar', 0) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Kembalian (Rp)</label>
                    <input id="kembalian" type="text" readonly value="Rp 0" class="w-full px-4 py-2 border border-gray-300 rounded bg-gray-100 text-sm font-mono font-bold text-gray-900">
                </div>
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Catatan</label>
                <textarea name="catatan" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white" placeholder="Catatan tambahan (opsional)">{{ old('catatan') }}</textarea>
            </div>

            <div class="flex justify-end gap-3 pt-6">
                <a href="{{ route('pesanan.index') }}" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm">Batal</a>
                <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg font-medium text-sm transition shadow-sm">Simpan Pesanan</button>
            </div>
        </form>
    </div>
</div>

<template id="barisTemplate">
    <div class="baris-barang border border-gray-200 rounded-lg p-3 bg-gray-50">
        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div class="md:col-span-5">
                <label class="text-xs font-medium text-gray-500 block mb-1">Produk</label>
                <select name="id_produk[]" class="w-full px-3 py-1.5 border border-gray-300 rounded focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-white select-produk">
                    @foreach ($produks as $prd)
                        <option value="{{ $prd->id }}" data-harga="{{ $prd->harga_jual }}" data-stok="{{ $prd->stok }}">{{ $prd->kode_produk }} - {{ $prd->nama_produk }} (Rp {{ number_format($prd->harga_jual, 0, ',', '.') }})</option>
                    @endforeach
                </select>
                <p class="text-[10px] text-gray-400 mt-1 stok-info"></p>
            </div>
            <div class="md:col-span-2">
                <label class="text-xs font-medium text-gray-500 block mb-1">Jumlah</label>
                <input name="jumlah[]" type="number" min="0" value="1" class="w-full px-3 py-1.5 border border-gray-300 rounded focus:ring-2 focus:ring-emerald-500 outline-none text-sm jumlah-input">
            </div>
            <div class="md:col-span-2">
                <label class="text-xs font-medium text-gray-500 block mb-1">Harga Satuan</label>
                <input readonly class="w-full px-3 py-1.5 border border-gray-300 rounded bg-gray-100 text-sm font-mono text-gray-700 harga-display">
            </div>
            <div class="md:col-span-2">
                <label class="text-xs font-medium text-gray-500 block mb-1">Subtotal</label>
                <input readonly class="w-full px-3 py-1.5 border border-gray-300 rounded bg-gray-100 text-sm font-mono font-bold text-gray-900 subtotal-display">
            </div>
            <div class="md:col-span-1 flex items-end">
                <button type="button" class="hapus-barang bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded text-xs font-semibold transition">×</button>
            </div>
        </div>
    </div>
</template>

<script>
const tabel = document.getElementById('tabelBarang');
const template = document.getElementById('barisTemplate');

function rupiah(n) { return 'Rp ' + Number(n || 0).toLocaleString('id-ID'); }
function angka(s) { return parseInt(String(s).replace(/[^0-9]/g, '')) || 0; }

function hitungBaris(row) {
    const sel = row.querySelector('.select-produk');
    const harga = parseInt(sel.selectedOptions[0]?.dataset?.harga || 0);
    const stok = sel.selectedOptions[0]?.dataset?.stok || 0;
    const qty = parseInt(row.querySelector('.jumlah-input').value) || 0;
    row.querySelector('.harga-display').value = rupiah(harga);
    row.querySelector('.subtotal-display').value = rupiah(harga * qty);
    row.querySelector('.stok-info').textContent = 'Stok tersedia: ' + stok;
    hitungTotal();
}

function hitungTotal() {
    let total = 0;
    document.querySelectorAll('.subtotal-display').forEach(el => total += angka(el.value));
    document.getElementById('totalDisplay').textContent = rupiah(total);
    hitungKembalian();
}

function hitungKembalian() {
    let total = 0;
    document.querySelectorAll('.subtotal-display').forEach(el => total += angka(el.value));
    const bayar = angka(document.querySelector('input[name="dibayar"]').value);
    document.getElementById('kembalian').value = rupiah(Math.max(0, bayar - total));
}

function pasangEvent(row) {
    row.querySelector('.select-produk').addEventListener('change', () => hitungBaris(row));
    row.querySelector('.jumlah-input').addEventListener('input', () => hitungBaris(row));
    row.querySelector('.hapus-barang').addEventListener('click', () => {
        if (tabel.children.length > 1) { row.remove(); hitungTotal(); }
    });
    hitungBaris(row);
}

function tambahBaris() {
    const row = template.content.firstElementChild.cloneNode(true);
    tabel.appendChild(row);
    pasangEvent(row);
}

document.getElementById('tambahBaris').addEventListener('click', tambahBaris);
document.querySelector('input[name="dibayar"]').addEventListener('input', hitungKembalian);

document.querySelectorAll('input[name="jenis_pesanan"]').forEach(r => r.addEventListener('change', () => {
    document.getElementById('alamatPengiriman').classList.toggle('hidden', r.value !== 'antar' || !r.checked);
}));

tambahBaris();
</script>
@endsection
