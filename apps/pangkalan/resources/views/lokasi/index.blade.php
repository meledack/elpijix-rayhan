@extends('layouts.app')

@section('title', '- Lokasi Pangkalan')

@section('content')
@php
    $rute = 'https://www.google.com/maps/dir/?api=1&destination='.$lokasi['latitude'].','.$lokasi['longitude'];
    $wa = 'https://wa.me/'.$lokasi['whatsapp_link'].'?text='.rawurlencode('Halo '.$lokasi['nama'].', saya ingin bertanya tentang Tabung Gas Elpiji 3 kg.');
@endphp

<div class="max-w-6xl mx-auto">
    <div class="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 text-white p-6 sm:p-9 shadow-xl shadow-emerald-900/15 mb-6">
        <div class="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-white/10 blur-2xl"></div>
        <div class="absolute -right-6 top-16 w-40 h-40 rounded-full border border-white/20"></div>

        <div class="relative max-w-2xl">
            <span class="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-100 bg-white/10 border border-white/15 rounded-full px-3 py-1.5 mb-4">
                <x-icon name="map-pin" class="w-3.5 h-3.5" />
                Peta &amp; Kontak Pangkalan
            </span>
            <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">{{ $lokasi['nama'] }}</h1>
            <p class="text-sm sm:text-base text-emerald-50/90 mt-2 leading-relaxed">{{ $lokasi['alamat'] }}</p>

            <div class="flex flex-wrap gap-2 mt-5">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 border border-white/15 rounded-lg px-3 py-1.5">
                    <x-icon name="clock" class="w-4 h-4" />
                    {{ $lokasi['jam'] }}
                </span>
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 border border-white/15 rounded-lg px-3 py-1.5">
                    <x-icon name="package" class="w-4 h-4" />
                    Gas Elpiji 3 kg · Rp {{ number_format($hargaGas, 0, ',', '.') }}
                </span>
            </div>

            <div class="flex flex-wrap gap-2.5 mt-6">
                <a href="{{ $rute }}" target="_blank" rel="noopener"
                   class="inline-flex items-center gap-2 bg-white text-emerald-800 hover:bg-emerald-50 px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm transition">
                    <x-icon name="navigation" class="w-4 h-4" />
                    Buka Rute
                </a>
                <a href="{{ $wa }}" target="_blank" rel="noopener"
                   class="inline-flex items-center gap-2 bg-emerald-900/30 hover:bg-emerald-900/45 border border-white/20 text-white px-4 py-2.5 rounded-xl text-sm font-bold transition">
                    <x-icon name="whatsapp" class="w-4 h-4" />
                    Chat WhatsApp
                </a>
                @auth
                    @if (auth()->user()->isPelanggan())
                        <a href="{{ route('pesan.index') }}"
                           class="inline-flex items-center gap-2 bg-amber-300 hover:bg-amber-200 text-emerald-950 px-4 py-2.5 rounded-xl text-sm font-bold transition">
                            <x-icon name="cart" class="w-4 h-4" />
                            Pesan Gas
                        </a>
                    @endif
                @else
                    <a href="{{ route('register') }}"
                       class="inline-flex items-center gap-2 bg-amber-300 hover:bg-amber-200 text-emerald-950 px-4 py-2.5 rounded-xl text-sm font-bold transition">
                        <x-icon name="user" class="w-4 h-4" />
                        Daftar Akun
                    </a>
                @endauth
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div class="lg:col-span-2 card-soft overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                    <h2 class="text-sm font-bold text-slate-800">Titik Lokasi Pangkalan</h2>
                    <p class="text-[11px] text-slate-400">Klik peta untuk memperbesar · gunakan tombol rute untuk navigasi</p>
                </div>
                <span class="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-full px-2.5 py-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    OpenStreetMap
                </span>
            </div>
            <div class="p-3 sm:p-4">
                <x-peta
                    :lat="$lokasi['latitude']"
                    :lng="$lokasi['longitude']"
                    :nama="$lokasi['nama']"
                    :alamat="$lokasi['alamat']"
                    height="440px"
                    :zoom="16" />
            </div>
        </div>

        <div class="space-y-4">
            <div class="card-soft p-5">
                <div class="flex items-start gap-3">
                    <span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <x-icon name="clock" class="w-5 h-5" />
                    </span>
                    <div>
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jam Operasional</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ $lokasi['jam'] }}</p>
                        <p class="text-xs text-slate-500 mt-1">Pesanan COD diproses pada jam operasional.</p>
                    </div>
                </div>
            </div>

            <div class="card-soft p-5">
                <div class="flex items-start gap-3">
                    <span class="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                        <x-icon name="phone" class="w-5 h-5" />
                    </span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Kontak / WhatsApp</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ $lokasi['whatsapp'] }}</p>
                        <a href="{{ $wa }}" target="_blank" rel="noopener" class="text-xs font-bold text-emerald-600 hover:text-emerald-800">Chat sekarang →</a>
                    </div>
                </div>
            </div>

            <div class="card-soft p-5">
                <div class="flex items-start gap-3">
                    <span class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <x-icon name="package" class="w-5 h-5" />
                    </span>
                    <div>
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Harga Gas 3 kg</p>
                        <p class="text-xl font-extrabold text-slate-900 mt-0.5">Rp {{ number_format($hargaGas, 0, ',', '.') }}</p>
                        <p class="text-xs text-slate-500 mt-1">Harga aktif · pembayaran tunai (COD).</p>
                    </div>
                </div>
            </div>
        </div>
    </div>

    @if ($lokasi['catatan'])
        <div class="card-soft p-5 mb-6 border-l-4 border-l-emerald-500">
            <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-600 mb-1">Patokan Lokasi</p>
            <p class="text-sm text-slate-600 leading-relaxed">{{ $lokasi['catatan'] }}</p>
        </div>
    @endif

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="card-soft p-5">
            <span class="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3"><x-icon name="cart" class="w-4 h-4" /></span>
            <h3 class="text-sm font-bold text-slate-800">1. Pesan lewat aplikasi</h3>
            <p class="text-xs text-slate-500 mt-1 leading-relaxed">Pilih tabung 3 kg, tentukan antar ke rumah atau ambil di tempat.</p>
        </div>
        <div class="card-soft p-5">
            <span class="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center mb-3"><x-icon name="truck" class="w-4 h-4" /></span>
            <h3 class="text-sm font-bold text-slate-800">2. Petugas memproses</h3>
            <p class="text-xs text-slate-500 mt-1 leading-relaxed">Pesanan dikonfirmasi, lalu diantar atau disiapkan untuk diambil.</p>
        </div>
        <div class="card-soft p-5">
            <span class="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-3"><x-icon name="wallet" class="w-4 h-4" /></span>
            <h3 class="text-sm font-bold text-slate-800">3. Bayar tunai</h3>
            <p class="text-xs text-slate-500 mt-1 leading-relaxed">Pembayaran COD saat tabung diterima. Struk bisa dicetak dari aplikasi.</p>
        </div>
    </div>

    <p class="text-center text-[11px] text-slate-400 mt-6">
        Titik peta dapat diubah oleh administrator melalui menu <span class="font-semibold text-slate-500">Pengaturan → Lokasi &amp; Kontak</span>.
    </p>
</div>
@endsection
