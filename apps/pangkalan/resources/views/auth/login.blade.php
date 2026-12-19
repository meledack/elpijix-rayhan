@extends('layouts.app')

@section('title', '- Masuk')

@section('content')
@php
    $wa = 'https://wa.me/'.$lokasi['whatsapp_link'].'?text='.rawurlencode('Halo admin E-LPG Rayhan, saya lupa password akun saya.');
@endphp

<div class="max-w-6xl mx-auto">
    <div class="grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/10">
        {{-- Panel brand --}}
        <div class="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-9 text-white">
            <div class="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-white/10 blur-2xl"></div>
            <div class="absolute -left-16 bottom-10 w-56 h-56 rounded-full border border-white/15"></div>

            <div class="relative">
                <div class="flex items-center gap-3">
                    <span class="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" />
                        </svg>
                    </span>
                    <div>
                        <p class="font-extrabold text-lg tracking-tight">E-LPG <span class="text-emerald-200">Rayhan</span></p>
                        <p class="text-[10px] font-semibold uppercase tracking-[.18em] text-emerald-200/80">Pangkalan Gas 3 kg</p>
                    </div>
                </div>

                <h2 class="text-3xl font-extrabold tracking-tight leading-tight mt-10">Pesan gas,<br>pembukuan beres.</h2>
                <p class="text-sm text-emerald-50/85 mt-3 leading-relaxed max-w-sm">Satu aplikasi untuk pelanggan dan petugas pangkalan — dari pesanan COD, stok tabung, sampai laporan keuangan harian.</p>

                <div class="mt-7 rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm">
                    <div class="flex items-center gap-3">
                        <img src="{{ asset('images/gas-3kg.jpg') }}" alt="Tabung Gas Elpiji 3 kg" width="64" height="64"
                             class="w-16 h-16 rounded-xl object-cover shadow-lg shrink-0">
                        <div>
                            <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Harga aktif</p>
                            <p class="text-2xl font-extrabold">Rp {{ number_format($hargaGas, 0, ',', '.') }}</p>
                            <p class="text-[11px] text-emerald-100/80">Tabung Gas Elpiji 3 kg · COD</p>
                        </div>
                    </div>
                </div>
            </div>

            <div class="relative mt-10 space-y-3">
                <div class="flex items-center gap-2.5 text-xs text-emerald-50/90">
                    <span class="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center"><x-icon name="map-pin" class="w-3.5 h-3.5" /></span>
                    <span class="truncate">{{ $lokasi['alamat'] }}</span>
                </div>
                <div class="flex items-center gap-2.5 text-xs text-emerald-50/90">
                    <span class="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center"><x-icon name="clock" class="w-3.5 h-3.5" /></span>
                    <span>{{ $lokasi['jam'] }}</span>
                </div>
                <a href="{{ route('lokasi.index') }}" class="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200 hover:text-white mt-1">
                    Lihat peta lokasi <x-icon name="arrow-right" class="w-3.5 h-3.5" />
                </a>
            </div>
        </div>

        {{-- Form login --}}
        <div class="p-6 sm:p-9 lg:p-10">
            <div class="max-w-sm mx-auto">
                <div class="lg:hidden flex items-center gap-2.5 mb-7">
                    <span class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center">
                        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" /></svg>
                    </span>
                    <div>
                        <p class="font-extrabold text-base tracking-tight">E-LPG <span class="text-emerald-600">Rayhan</span></p>
                        <p class="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Pangkalan Gas 3 kg</p>
                    </div>
                </div>

                <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Selamat datang</p>
                <h1 class="text-2xl font-extrabold text-slate-900 tracking-tight">Masuk ke akun Anda</h1>
                <p class="text-sm text-slate-500 mt-1.5">Gunakan email dan password yang sudah terdaftar.</p>

                @if (session('sukses'))
                    <div class="alert-success p-3 rounded-xl text-sm mt-5">{{ session('sukses') }}</div>
                @endif
                @if ($errors->any())
                    <div class="alert-error p-3 rounded-xl text-sm mt-5">
                        <ul class="list-disc list-inside space-y-1">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
                    </div>
                @endif

                <form method="POST" action="{{ route('login.attempt') }}" class="space-y-4 mt-6">
                    @csrf

                    <div>
                        <label for="email" class="form-label">Email</label>
                        <div class="relative">
                            <span class="absolute inset-y-0 left-3 flex items-center text-slate-400"><x-icon name="mail" class="w-4 h-4" /></span>
                            <input id="email" name="email" type="email" value="{{ old('email') }}" required autofocus autocomplete="username"
                                   class="form-input pl-9" placeholder="nama@email.com">
                        </div>
                    </div>

                    <div>
                        <div class="flex items-center justify-between mb-1.5">
                            <label for="password" class="form-label mb-0">Password</label>
                            <a href="{{ $wa }}" target="_blank" rel="noopener" class="text-[11px] font-bold text-emerald-600 hover:text-emerald-800">Lupa password?</a>
                        </div>
                        <div class="relative">
                            <span class="absolute inset-y-0 left-3 flex items-center text-slate-400"><x-icon name="lock" class="w-4 h-4" /></span>
                            <input id="password" name="password" type="password" required autocomplete="current-password"
                                   class="form-input pl-9 pr-10" placeholder="Password Anda">
                            <button type="button" data-toggle-password="password" aria-label="Tampilkan password"
                                    class="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-600">
                                <x-icon name="eye" class="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    <label class="flex items-center gap-2 text-xs text-slate-600">
                        <input type="checkbox" name="remember" value="1" {{ old('remember') ? 'checked' : '' }}
                               class="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500">
                        Ingat saya di perangkat ini
                    </label>

                    <button type="submit" class="btn-primary w-full py-3">
                        Masuk
                        <x-icon name="arrow-right" class="w-4 h-4" />
                    </button>
                </form>

                <p class="text-center text-sm text-slate-500 mt-5">
                    Belum punya akun?
                    <a href="{{ route('register') }}" class="font-bold text-emerald-600 hover:text-emerald-800">Daftar sebagai pelanggan</a>
                </p>

                <div class="mt-6 pt-5 border-t border-slate-100">
                    <div class="flex gap-2.5 rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <span class="w-8 h-8 rounded-lg bg-white text-emerald-600 border border-slate-100 flex items-center justify-center shrink-0"><x-icon name="whatsapp" class="w-4 h-4" /></span>
                        <div>
                            <p class="text-[11px] font-bold text-slate-700">Lupa password atau akun petugas?</p>
                            <p class="text-[11px] text-slate-500 leading-relaxed">Hubungi admin pangkalan melalui WhatsApp <a href="{{ $wa }}" target="_blank" rel="noopener" class="font-bold text-emerald-600">{{ $lokasi['whatsapp'] }}</a>.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <p class="text-center text-[11px] text-slate-400 mt-5">
        Dengan masuk, Anda menyetujui penggunaan data untuk operasional pangkalan gas.
    </p>
</div>
@endsection

@push('scripts')
<script>
    document.querySelectorAll('[data-toggle-password]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var input = document.getElementById(btn.dataset.togglePassword);
            if (!input) return;
            var lihat = input.type === 'password';
            input.type = lihat ? 'text' : 'password';
            btn.setAttribute('aria-label', lihat ? 'Sembunyikan password' : 'Tampilkan password');
        });
    });
</script>
@endpush
