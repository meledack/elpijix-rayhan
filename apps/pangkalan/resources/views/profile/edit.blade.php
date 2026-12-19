@extends('layouts.app')

@section('title', '- Profil Saya')

@section('content')
<div class="max-w-5xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
            <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Akun</p>
            <h2 class="text-2xl font-extrabold text-slate-900 tracking-tight">Profil Saya</h2>
            <p class="text-sm text-slate-500 mt-1">Perbarui data kontak dan keamanan akun Anda.</p>
        </div>
        <a href="{{ $user->halamanAwal() }}" class="btn-secondary">Kembali ke Beranda</a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3.5 rounded-xl text-sm mb-5">{{ session('sukses') }}</div>
    @endif
    @if ($errors->any())
        <div class="alert-error p-3.5 rounded-xl text-sm mb-5">
            <ul class="list-disc list-inside space-y-1">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-1">
            <div class="card-soft p-6 text-center">
                <span class="avatar w-20 h-20 text-2xl mx-auto">{{ $user->inisial() }}</span>
                <h3 class="text-lg font-extrabold text-slate-900 mt-4">{{ $user->name }}</h3>
                <p class="text-xs text-slate-500">{{ $user->email }}</p>
                <span class="inline-flex mt-3 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">{{ $user->labelRole() }}</span>

                <div class="mt-5 pt-5 border-t border-slate-100 text-left space-y-3">
                    <div class="flex items-center gap-2.5 text-xs text-slate-500">
                        <x-icon name="phone" class="w-4 h-4 text-slate-400" />
                        <span>{{ $user->telepon ?: 'Nomor belum diisi' }}</span>
                    </div>
                    <div class="flex items-center gap-2.5 text-xs text-slate-500">
                        <x-icon name="map-pin" class="w-4 h-4 text-slate-400" />
                        <span class="leading-relaxed">{{ $user->alamat ?: 'Alamat belum diisi' }}</span>
                    </div>
                    <div class="flex items-center gap-2.5 text-xs text-slate-500">
                        <x-icon name="clock" class="w-4 h-4 text-slate-400" />
                        <span>Bergabung {{ $user->created_at?->format('d/m/Y') }}</span>
                    </div>
                </div>
            </div>

            @if ($user->isPelanggan())
                <div class="card-soft p-4 mt-4 bg-emerald-50/60 border-emerald-100">
                    <div class="flex gap-2.5">
                        <span class="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"><x-icon name="info" class="w-4 h-4" /></span>
                        <p class="text-[11px] text-emerald-900 leading-relaxed">Nama, telepon, dan alamat di sini dipakai otomatis sebagai data pengiriman default saat Anda memesan gas.</p>
                    </div>
                </div>
            @endif
        </div>

        <div class="lg:col-span-2 space-y-6">
            <div class="card-soft p-5 sm:p-6">
                <div class="flex items-center gap-3 mb-5">
                    <span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><x-icon name="user" class="w-5 h-5" /></span>
                    <div>
                        <h3 class="text-sm font-bold text-slate-800">Data Profil</h3>
                        <p class="text-[11px] text-slate-400">Email dipakai untuk masuk ke aplikasi.</p>
                    </div>
                </div>

                <form method="POST" action="{{ route('profile.update') }}" class="space-y-4">
                    @csrf
                    @method('PUT')

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label for="name" class="form-label">Nama Lengkap</label>
                            <input id="name" name="name" type="text" value="{{ old('name', $user->name) }}" required class="form-input">
                            @error('name') <p class="form-error">{{ $message }}</p> @enderror
                        </div>
                        <div>
                            <label for="email" class="form-label">Email</label>
                            <input id="email" name="email" type="email" value="{{ old('email', $user->email) }}" required class="form-input">
                            @error('email') <p class="form-error">{{ $message }}</p> @enderror
                        </div>
                    </div>

                    <div>
                        <label for="telepon" class="form-label">No. Telepon / WhatsApp</label>
                        <input id="telepon" name="telepon" type="text" value="{{ old('telepon', $user->telepon) }}" class="form-input" placeholder="08xxxxxxxxxx">
                        @error('telepon') <p class="form-error">{{ $message }}</p> @enderror
                    </div>

                    <div>
                        <label for="alamat" class="form-label">Alamat</label>
                        <textarea id="alamat" name="alamat" rows="3" class="form-textarea" placeholder="Alamat lengkap untuk pengiriman">{{ old('alamat', $user->alamat) }}</textarea>
                        @error('alamat') <p class="form-error">{{ $message }}</p> @enderror
                    </div>

                    <div class="flex justify-end">
                        <button type="submit" class="btn-primary">
                            <x-icon name="check" class="w-4 h-4" />
                            Simpan Profil
                        </button>
                    </div>
                </form>
            </div>

            <div class="card-soft p-5 sm:p-6">
                <div class="flex items-center gap-3 mb-5">
                    <span class="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><x-icon name="lock" class="w-5 h-5" /></span>
                    <div>
                        <h3 class="text-sm font-bold text-slate-800">Ganti Password</h3>
                        <p class="text-[11px] text-slate-400">Minimal 8 karakter. Gunakan kombinasi huruf dan angka.</p>
                    </div>
                </div>

                <form method="POST" action="{{ route('profile.password') }}" class="space-y-4">
                    @csrf
                    @method('PUT')

                    <div>
                        <label for="password_lama" class="form-label">Password Lama</label>
                        <input id="password_lama" name="password_lama" type="password" required class="form-input" autocomplete="current-password">
                        @error('password_lama') <p class="form-error">{{ $message }}</p> @enderror
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label for="password" class="form-label">Password Baru</label>
                            <input id="password" name="password" type="password" required minlength="8" class="form-input" autocomplete="new-password">
                            @error('password') <p class="form-error">{{ $message }}</p> @enderror
                        </div>
                        <div>
                            <label for="password_confirmation" class="form-label">Ulangi Password Baru</label>
                            <input id="password_confirmation" name="password_confirmation" type="password" required minlength="8" class="form-input" autocomplete="new-password">
                        </div>
                    </div>

                    <div class="flex justify-end">
                        <button type="submit" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm transition">
                            <x-icon name="lock" class="w-4 h-4" />
                            Ganti Password
                        </button>
                    </div>
                </form>
            </div>
        </div>
    </div>
</div>
@endsection
