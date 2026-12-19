@extends('layouts.app')

@section('title', '- Detail Pengajuan Stok')

@section('content')
<div class="max-w-4xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Detail Pengajuan Stok</h2>
            <p class="text-sm text-gray-500">{{ $pengajuan->nomor_pengajuan }}</p>
        </div>
        <a href="{{ route('pengajuan_stok.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
    </div>

    @if (session('sukses'))
        <div class="bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-sm mb-6">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-6">{{ session('gagal') }}</div>
    @endif

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">No. Pengajuan</p>
            <p class="text-lg font-bold text-gray-900">{{ $pengajuan->nomor_pengajuan }}</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">Tanggal</p>
            <p class="text-lg font-bold text-gray-900">{{ \Carbon\Carbon::parse($pengajuan->tanggal)->format('d M Y') }}</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">Total Biaya</p>
            <p class="text-lg font-bold text-gray-900">Rp {{ number_format($pengajuan->total, 0, ',', '.') }}</p>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-bold text-gray-800">Diajukan Oleh</h3>
                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                    {{ $pengajuan->status === 'menunggu' ? 'bg-yellow-100 text-yellow-700' : ($pengajuan->status === 'disetujui' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700') }}">
                    {{ ucfirst($pengajuan->status) }}
                </span>
            </div>
            <table class="w-full text-sm">
                <tr><td class="w-1/3 py-2 text-gray-600">Kasir</td><td class="py-2 font-medium text-gray-800">{{ optional($pengajuan->kasir)->name }}</td></tr>
                @if ($pengajuan->disetujuiOleh)
                    <tr><td class="w-1/3 py-2 text-gray-600">Disetujui Oleh</td><td class="py-2 font-medium text-gray-800">{{ $pengajuan->disetujuiOleh->name }}</td></tr>
                    <tr><td class="w-1/3 py-2 text-gray-600">Disetujui Pada</td><td class="py-2 font-medium text-gray-800">{{ optional($pengajuan->disetujui_pada)->format('d M Y H:i') }}</td></tr>
                @endif
            </table>
            @if ($pengajuan->catatan)
                <div class="mt-4 p-3 bg-gray-50 rounded border border-gray-100">
                    <p class="text-sm text-gray-600 font-medium mb-1">Catatan</p>
                    <p class="text-sm text-gray-700">{{ $pengajuan->catatan }}</p>
                </div>
            @endif
        </div>

        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-bold text-gray-800">{{ auth()->user()->isAdmin() ? 'Aksi Admin' : 'Status Pengajuan' }}</h3>
            </div>
            @if ($pengajuan->status === 'menunggu' && auth()->user()->isAdmin())
                <form action="{{ route('pengajuan_stok.setujui', $pengajuan) }}" method="POST" class="w-full mb-3">
                    @csrf
                    <button type="submit" class="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-lg font-medium transition shadow-sm flex justify-center gap-2">
                        ✔ Setujui Pengajuan
                    </button>
                </form>
                <form action="{{ route('pengajuan_stok.tolak', $pengajuan) }}" method="POST" class="w-full">
                    @csrf
                    <button type="submit" class="w-full bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-lg font-medium transition shadow-sm flex justify-center gap-2">
                        ✖ Tolak Pengajuan
                    </button>
                </form>
            @elseif ($pengajuan->status === 'menunggu')
                <div class="w-full bg-yellow-50 p-3 rounded-lg text-yellow-800 text-sm leading-relaxed">
                    ⏳ Pengajuan menunggu persetujuan <strong>administrator</strong>. Petugas tidak dapat menyetujui atau menolak pengajuan.
                </div>
            @elseif ($pengajuan->status === 'disetujui')
                <div class="w-full bg-green-100 p-3 rounded-lg text-green-800 text-sm flex items-center gap-2">
                    ✔ Stok telah ditambahkan dan dicatat sebagai pengeluaran pembelian.
                </div>
            @else
                <div class="w-full bg-red-100 p-3 rounded-lg text-red-800 text-sm flex items-center gap-2">
                    ✖ Pengajuan ditolak.
                </div>
            @endif
        </div>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 mt-6">
        <h3 class="text-lg font-bold text-gray-800 mb-4">Barang dalam Pengajuan</h3>
        <table class="w-full text-left text-sm divide-y">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600">Produk</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-center">Jumlah</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-right">Harga Beli Satuan</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-right">Subtotal</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($pengajuan->detail as $d)
                    <tr>
                        <td class="px-4 py-3 text-gray-700">{{ $d->produk->nama_produk }}</td>
                        <td class="px-4 py-3 text-center font-mono text-gray-800">{{ $d->jumlah }}</td>
                        <td class="px-4 py-3 text-right font-mono text-gray-700">Rp {{ number_format($d->harga_beli_satuan, 0, ',', '.') }}</td>
                        <td class="px-4 py-3 text-right font-mono font-bold text-gray-900">Rp {{ number_format($d->subtotal, 0, ',', '.') }}</td>
                    </tr>
                @endforeach
            </tbody>
            <tfoot>
                <tr>
                    <td colspan="3" class="px-4 py-3 text-right font-bold text-gray-800">Total</td>
                    <td class="px-4 py-3 text-right font-bold text-emerald-600 text-lg">Rp {{ number_format($pengajuan->total, 0, ',', '.') }}</td>
                </tr>
            </tfoot>
        </table>
    </div>
</div>
@endsection
