@extends('layouts.app')

@section('title', '- Daftar')

@section('content')
@php
    $wa = 'https://wa.me/'.$lokasi['whatsapp_link'].'?text='.rawurlencode('Halo admin E-LPG Rayhan, saya ingin dibuatkan akun petugas.');
@endphp

<div class="max-w-6xl mx-auto">
    <div class="grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/10">
        <div class="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-teal-800 via-emerald-700 to-emerald-600 p-9 text-white">
            <div class="absolute -right-24 -bottom-24 w-72 h-72 rounded-full bg-white/10 blur-2xl"></div>
            <div class="absolute -left-16 top-14 w-56 h-56 rounded-full border border-white/15"></div>

            <div class="relative">
                <div class="flex items-center gap-3">
                    <span class="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" /></svg>
                    </span>
                    <div>
                        <p class="font-extrabold text-lg tracking-tight">E-LPG <span class="text-emerald-200">Rayhan</span></p>
                        <p class="text-[10px] font-semibold uppercase tracking-[.18em] text-emerald-200/80">Pangkalan Gas 3 kg</p>
                    </div>
                </div>

                <h2 class="text-3xl font-extrabold tracking-tight leading-tight mt-10">Daftar sekali,<br>pesan gas lebih mudah.</h2>
                <p class="text-sm text-emerald-50/85 mt-3 leading-relaxed max-w-sm">Simpan alamat pengiriman, pantau status pesanan, dan lihat riwayat pembelian gas 3 kg langsung dari ponsel.</p>

                <div class="mt-7 space-y-3">
                    <div class="flex items-start gap-2.5">
                        <span class="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5"><x-icon name="check" class="w-3.5 h-3.5" /></span>
                        <p class="text-xs text-emerald-50/90 leading-relaxed">Pesan antar ke rumah atau ambil di pangkalan.</p>
                    </div>
                    <div class="flex items-start gap-2.5">
                        <span class="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5"><x-icon name="check" class="w-3.5 h-3.5" /></span>
                        <p class="text-xs text-emerald-50/90 leading-relaxed">Pembayaran tunai (COD) saat pesanan diterima.</p>
                    </div>
                    <div class="flex items-start gap-2.5">
                        <span class="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5"><x-icon name="check" class="w-3.5 h-3.5" /></span>
                        <p class="text-xs text-emerald-50/90 leading-relaxed">Struk digital dan riwayat pesanan tersimpan.</p>
                    </div>
                </div>
            </div>

            <div class="relative mt-10 rounded-2xl bg-white/10 border border-white/15 p-4">
                <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Harga saat ini</p>
                <p class="text-2xl font-extrabold mt-0.5">Rp {{ number_format($hargaGas, 0, ',', '.') }} <span class="text-xs font-medium text-emerald-100/80">/ tabung 3 kg</span></p>
                <p class="text-[11px] text-emerald-50/80 mt-1">{{ $lokasi['jam'] }}</p>
            </div>
        </div>

        <div class="p-6 sm:p-9 lg:p-10">
            <div class="max-w-md mx-auto">
                <div class="lg:hidden flex items-center gap-2.5 mb-7">
                    <span class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center">
                        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" /></svg>
                    </span>
                    <div>
                        <p class="font-extrabold text-base tracking-tight">E-LPG <span class="text-emerald-600">Rayhan</span></p>
                        <p class="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Pangkalan Gas 3 kg</p>
                    </div>
                </div>

                <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Akun Pelanggan</p>
                <h1 class="text-2xl font-extrabold text-slate-900 tracking-tight">Buat akun baru</h1>
                <p class="text-sm text-slate-500 mt-1.5">Isi data diri dan alamat pengiriman utama Anda.</p>

                @if ($errors->any())
                    <div class="alert-error p-3 rounded-xl text-sm mt-5">
                        <ul class="list-disc list-inside space-y-1">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
                    </div>
                @endif

                <form method="POST" action="{{ route('register.store') }}" class="space-y-4 mt-6">
                    @csrf

                    <div>
                        <label for="name" class="form-label">Nama Lengkap</label>
                        <input id="name" name="name" type="text" value="{{ old('name') }}" required autofocus autocomplete="name"
                               class="form-input" placeholder="Nama sesuai KTP">
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label for="email" class="form-label">Email</label>
                            <input id="email" name="email" type="email" value="{{ old('email') }}" required autocomplete="email"
                                   class="form-input" placeholder="nama@email.com">
                        </div>
                        <div>
                            <label for="telepon" class="form-label">No. Telepon</label>
                            <input id="telepon" name="telepon" type="text" value="{{ old('telepon') }}" required autocomplete="tel"
                                   class="form-input" placeholder="08xxxxxxxxxx">
                        </div>
                    </div>

                    <div>
                        <label for="alamat" class="form-label">Alamat Pengiriman Utama</label>
                        <textarea id="alamat" name="alamat" rows="2" required class="form-textarea"
                                  placeholder="Nama jalan, nomor rumah, RT/RW, kelurahan">{{ old('alamat') }}</textarea>
                        <p class="form-hint">Alamat ini otomatis dipakai saat memilih antar ke rumah.</p>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label for="password" class="form-label">Password</label>
                            <div class="relative">
                                <input id="password" name="password" type="password" required minlength="8" autocomplete="new-password"
                                       class="form-input pr-9" placeholder="Minimal 8 karakter">
                                <button type="button" data-toggle-password="password" aria-label="Tampilkan password"
                                        class="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-600">
                                    <x-icon name="eye" class="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                        <div>
                            <label for="password_confirmation" class="form-label">Ulangi Password</label>
                            <input id="password_confirmation" name="password_confirmation" type="password" required minlength="8" autocomplete="new-password"
                                   class="form-input" placeholder="Ulangi password">
                        </div>
                    </div>

                    <button type="submit" class="btn-primary w-full py-3">
                        Daftar Sekarang
                        <x-icon name="arrow-right" class="w-4 h-4" />
                    </button>
                </form>

                <p class="text-center text-sm text-slate-500 mt-5">
                    Sudah punya akun?
                    <a href="{{ route('login') }}" class="font-bold text-emerald-600 hover:text-emerald-800">Masuk di sini</a>
                </p>

                <div class="mt-6 pt-5 border-t border-slate-100">
                    <div class="flex gap-2.5 rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <span class="w-8 h-8 rounded-lg bg-white text-emerald-600 border border-slate-100 flex items-center justify-center shrink-0"><x-icon name="shield" class="w-4 h-4" /></span>
                        <div>
                            <p class="text-[11px] font-bold text-slate-700">Akun petugas atau admin?</p>
                            <p class="text-[11px] text-slate-500 leading-relaxed">Akun staf hanya dibuat oleh administrator. Hubungi <a href="{{ $wa }}" target="_blank" rel="noopener" class="font-bold text-emerald-600">{{ $lokasi['whatsapp'] }}</a> untuk permintaan akun.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <p class="text-center text-[11px] text-slate-400 mt-5">
        Data Anda hanya digunakan untuk keperluan pesanan dan pengiriman gas.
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
