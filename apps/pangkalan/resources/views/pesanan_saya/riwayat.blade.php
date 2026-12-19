@extends('layouts.app')

@section('title', '- Pesanan Saya')

@section('content')
<div class="max-w-5xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pesanan Saya</h2>
            <p class="text-sm text-gray-500">Pantau status pesanan gas Anda</p>
        </div>
        <div class="flex flex-wrap gap-2">
            <a href="{{ route('pesan.index') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                + Pesan Lagi
            </a>
            <a href="https://wa.me/{{ config('app.wa_pemesanan.nomor') }}?text={{ rawurlencode('Halo E-LPG Rayhan, saya ingin bertanya tentang pesanan saya.') }}"
               target="_blank" rel="noopener"
               class="inline-flex items-center gap-1.5 bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50 px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                WhatsApp {{ config('app.wa_pemesanan.tampil') }}
            </a>
        </div>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-6">{{ session('gagal') }}</div>
    @endif

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6 p-4">
        <form method="GET" class="flex gap-3">
            <input name="q" value="{{ $q }}" placeholder="Cari nomor pesanan..." class="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
            <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm">Cari</button>
        </form>
    </div>

    <div class="space-y-4">
        @forelse ($pesanans as $p)
            <a href="{{ route('pesanan.saya.show', $p) }}" class="block bg-white p-5 rounded-xl shadow-sm border border-gray-100 hover:border-emerald-300 transition">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-semibold text-gray-900">{{ $p->nomor_pesanan }}</span>
                            <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                @switch($p->status)
                                    @case('menunggu_konfirmasi') bg-yellow-100 text-yellow-700 @break
                                    @case('diproses') bg-blue-100 text-blue-700 @break
                                    @case('dalam_perjalanan') bg-indigo-100 text-indigo-700 @break
                                    @case('selesai') bg-green-100 text-green-700 @break
                                    @case('dibatalkan') bg-red-100 text-red-700 @break
                                    @default bg-gray-100 text-gray-600 @endswitch
                                ">{{ \App\Models\Pesanan::LABEL_STATUS[$p->status] ?? ucfirst($p->status) }}</span>
                            <span class="inline-flex px-2 py-0.5 rounded text-xs font-semibold {{ $p->jenis_pesanan === 'antar' ? 'bg-blue-50 text-blue-600' : 'bg-gray-50 text-gray-600' }}">
                                {{ $p->jenis_pesanan === 'antar' ? 'Antar' : 'Ambil di Tempat' }}
                            </span>
                        </div>
                        <p class="text-sm text-gray-500 mt-1">
                            {{ \Carbon\Carbon::parse($p->tanggal)->format('d M Y') }} ·
                            {{ $p->detail->sum('jumlah') }} item
                        </p>
                    </div>
                    <div class="text-right">
                        <p class="font-bold text-emerald-600 font-mono">Rp {{ number_format($p->total, 0, ',', '.') }}</p>
                        <p class="text-xs text-gray-400">Bayar saat selesai</p>
                    </div>
                </div>
            </a>
        @empty
            <div class="bg-white p-10 rounded-xl shadow-sm border border-gray-100 text-center">
                <p class="text-4xl mb-3">🛒</p>
                <p class="text-gray-600 font-medium">Belum ada pesanan.</p>
                <a href="{{ route('pesan.index') }}" class="inline-block mt-3 text-emerald-600 hover:text-emerald-700 font-medium text-sm">Pesan gas sekarang →</a>
            </div>
        @endforelse
    </div>

    <div class="mt-6">{{ $pesanans->links() }}</div>
</div>
@endsection
