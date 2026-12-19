@extends('layouts.app')

@section('title', '- Tentang Aplikasi')

@section('content')
@php
    $rute = 'https://www.google.com/maps/dir/?api=1&destination='.$lokasi['latitude'].','.$lokasi['longitude'];
    $wa = 'https://wa.me/'.$lokasi['whatsapp_link'].'?text='.rawurlencode('Halo E-LPG Rayhan, saya ingin memesan Tabung Gas Elpiji 3 kg.');
    $fitur = [
        ['icon' => 'cart', 'judul' => 'Pesan Gas 3 kg', 'isi' => 'Pelanggan memesan tabung 3 kg, memilih antar ke rumah atau ambil di tempat, lalu bayar tunai (COD).'],
        ['icon' => 'history', 'judul' => 'Pesanan Saya', 'isi' => 'Pantau status pesanan dan unduh struk pembayaran 80 mm kapan saja.'],
        ['icon' => 'package', 'judul' => 'Produk & Stok', 'isi' => 'Stok berkurang otomatis saat pesanan dibuat dan bertambah saat stok masuk disetujui.'],
        ['icon' => 'wallet', 'judul' => 'Keuangan & Laporan', 'isi' => 'Pemasukan dan pengeluaran tercatat otomatis, lengkap dengan filter tanggal dan ekspor CSV.'],
        ['icon' => 'inbox', 'judul' => 'Pengajuan Stok', 'isi' => 'Ajukan kulakan ke distributor; stok dan pembukuan diperbarui setelah admin menyetujui.'],
        ['icon' => 'chat', 'judul' => 'Chat & Notifikasi', 'isi' => 'Komunikasi pelanggan–petugas, notifikasi dalam aplikasi, dan pengingat stok menipis.'],
        ['icon' => 'map-pin', 'judul' => 'Peta Lokasi', 'isi' => 'Titik pangkalan tampil di peta OpenStreetMap dengan tombol rute ke Google Maps.'],
        ['icon' => 'sparkles', 'judul' => 'Asisten AI', 'isi' => 'Chatbot dan ringkasan operasional dibantu AI dengan kunci API yang disimpan di server.'],
    ];
@endphp

<div class="max-w-5xl mx-auto">
    <div class="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-900 text-white p-6 sm:p-9 mb-6">
        <div class="absolute -right-20 -top-24 w-72 h-72 rounded-full bg-emerald-400/10 blur-2xl"></div>
        <div class="relative max-w-2xl">
            <span class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200 bg-white/10 border border-white/10 rounded-full px-3 py-1.5 mb-4">
                <x-icon name="info" class="w-3.5 h-3.5" />
                Tentang Aplikasi
            </span>
            <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">Sistem Pemesanan &amp; Pembukuan Gas 3 kg</h1>
            <p class="text-sm text-slate-200/90 mt-3 leading-relaxed">
                Aplikasi web untuk pangkalan gas <strong class="text-white">E-LPG Rayhan</strong> yang menjual Tabung Gas Elpiji 3 kg.
                Pelanggan memesan lewat aplikasi, petugas mengelola stok dan pembukuan, dan admin memantau seluruh operasional dari satu dashboard.
            </p>
            <div class="flex flex-wrap gap-2.5 mt-6">
                <a href="{{ route('lokasi.index') }}" class="inline-flex items-center gap-2 bg-white text-emerald-800 hover:bg-emerald-50 px-4 py-2.5 rounded-xl text-sm font-bold transition">
                    <x-icon name="map-pin" class="w-4 h-4" /> Lihat Lokasi
                </a>
                <a href="{{ $wa }}" target="_blank" rel="noopener" class="inline-flex items-center gap-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-white/15 text-white px-4 py-2.5 rounded-xl text-sm font-bold transition">
                    <x-icon name="whatsapp" class="w-4 h-4" /> WhatsApp Pangkalan
                </a>
            </div>
        </div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div class="card-soft p-4">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Produk</p>
            <p class="text-lg font-extrabold text-slate-900 mt-1">Gas 3 kg</p>
            <p class="text-[11px] text-slate-500">Elpiji bersubsidi</p>
        </div>
        <div class="card-soft p-4">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Harga Aktif</p>
            <p class="text-lg font-extrabold text-emerald-600 mt-1">Rp {{ number_format($hargaGas, 0, ',', '.') }}</p>
            <p class="text-[11px] text-slate-500">Per tabung</p>
        </div>
        <div class="card-soft p-4">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pembayaran</p>
            <p class="text-lg font-extrabold text-slate-900 mt-1">COD</p>
            <p class="text-[11px] text-slate-500">Tunai saat terima</p>
        </div>
        <div class="card-soft p-4">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jam Buka</p>
            <p class="text-xs font-bold text-slate-800 mt-1.5 leading-relaxed">{{ $lokasi['jam'] }}</p>
        </div>
    </div>

    <div class="mb-6">
        <div class="flex items-end justify-between gap-3 mb-3">
            <div>
                <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Fitur Utama</p>
                <h2 class="text-xl font-extrabold text-slate-900 tracking-tight">Yang bisa dilakukan di aplikasi</h2>
            </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            @foreach ($fitur as $f)
                <div class="card-soft p-4 flex gap-3">
                    <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <x-icon :name="$f['icon']" class="w-4 h-4" />
                    </span>
                    <div>
                        <h3 class="text-sm font-bold text-slate-800">{{ $f['judul'] }}</h3>
                        <p class="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{{ $f['isi'] }}</p>
                    </div>
                </div>
            @endforeach
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <div class="lg:col-span-2 card-soft overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                    <h2 class="text-sm font-bold text-slate-800">Lokasi Pangkalan</h2>
                    <p class="text-[11px] text-slate-400">{{ $lokasi['alamat'] }}</p>
                </div>
                <a href="{{ $rute }}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 hover:text-emerald-800">
                    Rute <x-icon name="external" class="w-3.5 h-3.5" />
                </a>
            </div>
            <div class="p-3">
                <x-peta
                    :lat="$lokasi['latitude']"
                    :lng="$lokasi['longitude']"
                    :nama="$lokasi['nama']"
                    :alamat="$lokasi['alamat']"
                    height="300px" />
            </div>
        </div>

        <div class="card-soft p-5">
            <h2 class="text-sm font-bold text-slate-800 mb-3">Kontak &amp; Alamat</h2>
            <div class="space-y-3">
                <div class="flex gap-2.5">
                    <span class="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><x-icon name="map-pin" class="w-4 h-4" /></span>
                    <p class="text-xs text-slate-600 leading-relaxed">{{ $lokasi['alamat'] }}</p>
                </div>
                <div class="flex gap-2.5">
                    <span class="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0"><x-icon name="clock" class="w-4 h-4" /></span>
                    <p class="text-xs text-slate-600 leading-relaxed">{{ $lokasi['jam'] }}</p>
                </div>
                <div class="flex gap-2.5">
                    <span class="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><x-icon name="phone" class="w-4 h-4" /></span>
                    <div>
                        <p class="text-xs font-bold text-slate-700">{{ $lokasi['whatsapp'] }}</p>
                        <a href="{{ $wa }}" target="_blank" rel="noopener" class="text-[11px] font-bold text-emerald-600 hover:text-emerald-800">Chat WhatsApp →</a>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div class="card-soft p-5">
            <div class="flex items-center gap-2 mb-2">
                <span class="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center"><x-icon name="shield" class="w-4 h-4" /></span>
                <h2 class="text-sm font-bold text-slate-800">Keamanan &amp; Peran</h2>
            </div>
            <p class="text-xs text-slate-500 leading-relaxed">Registrasi publik hanya untuk pelanggan. Akun admin, kasir, dan petugas dibuat oleh administrator. Setiap peran hanya bisa membuka menu sesuai haknya.</p>
        </div>
        <div class="card-soft p-5">
            <div class="flex items-center gap-2 mb-2">
                <span class="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><x-icon name="sparkles" class="w-4 h-4" /></span>
                <h2 class="text-sm font-bold text-slate-800">Integrasi AI</h2>
            </div>
            <p class="text-xs text-slate-500 leading-relaxed">Chatbot dan fitur ringkasan memakai API key yang disimpan aman di server (file <code class="bg-slate-100 px-1 rounded">.env</code>) dan tidak pernah dikirim ke browser.</p>
        </div>
    </div>

    <p class="text-center text-[11px] text-slate-400 mt-7">
        E-LPG Rayhan · Aplikasi Pemrograman Web · {{ now()->year }}
    </p>
</div>
@endsection
