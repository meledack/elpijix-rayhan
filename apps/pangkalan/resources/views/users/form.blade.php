@extends('layouts.app')

@section('title', $mode === 'create' ? '- Tambah Pengguna' : '- Edit Pengguna')

@section('content')
@php
    $sunting = $mode === 'edit' && $user->exists;
    $diriSendiri = $sunting && $user->id === auth()->id();
@endphp

<div class="max-w-3xl mx-auto">
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
            <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Administrator</p>
            <h2 class="text-2xl font-extrabold text-slate-900 tracking-tight">{{ $sunting ? 'Edit Akun Staf' : 'Tambah Akun Staf' }}</h2>
            <p class="text-sm text-slate-500 mt-1">{{ $sunting ? 'Perbarui data akun dan reset password bila diperlukan.' : 'Buat akun untuk admin, kasir, atau petugas pangkalan.' }}</p>
        </div>
        <a href="{{ route('pengguna.index') }}" class="btn-secondary">Kembali</a>
    </div>

    @if ($errors->any())
        <div class="alert-error p-3.5 rounded-xl text-sm mb-5">
            <ul class="list-disc list-inside space-y-1">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <form method="POST" action="{{ $sunting ? route('pengguna.update', $user) : route('pengguna.store') }}" class="space-y-5">
        @csrf
        @if ($sunting)
            @method('PUT')
        @endif

        <div class="card-soft p-5 sm:p-6">
            <div class="flex items-center gap-3 mb-5">
                <span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><x-icon name="user" class="w-5 h-5" /></span>
                <div>
                    <h3 class="text-sm font-bold text-slate-800">Data Akun</h3>
                    <p class="text-[11px] text-slate-400">Email harus unik dan dipakai untuk login.</p>
                </div>
            </div>

            <div class="space-y-4">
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

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label for="role" class="form-label">Peran</label>
                        @if ($diriSendiri)
                            <input type="hidden" name="role" value="{{ $user->role }}">
                            <select id="role" class="form-select bg-slate-50" disabled>
                                <option>{{ $user->labelRole() }}</option>
                            </select>
                            <p class="form-hint">Peran akun sendiri tidak dapat diturunkan saat sedang dipakai.</p>
                        @else
                            <select id="role" name="role" required class="form-select">
                                @foreach (['admin' => 'Administrator — akses penuh', 'kasir' => 'Kasir — operasional & keuangan', 'petugas' => 'Petugas — operasional harian'] as $nilai => $label)
                                    <option value="{{ $nilai }}" {{ old('role', $user->role) === $nilai ? 'selected' : '' }}>{{ $label }}</option>
                                @endforeach
                            </select>
                        @endif
                        @error('role') <p class="form-error">{{ $message }}</p> @enderror
                    </div>
                    <div>
                        <label for="telepon" class="form-label">No. Telepon</label>
                        <input id="telepon" name="telepon" type="text" value="{{ old('telepon', $user->telepon) }}" class="form-input" placeholder="08xxxxxxxxxx">
                        @error('telepon') <p class="form-error">{{ $message }}</p> @enderror
                    </div>
                </div>

                <div>
                    <label for="alamat" class="form-label">Alamat <span class="font-normal text-slate-400">(opsional)</span></label>
                    <textarea id="alamat" name="alamat" rows="2" class="form-textarea">{{ old('alamat', $user->alamat) }}</textarea>
                    @error('alamat') <p class="form-error">{{ $message }}</p> @enderror
                </div>
            </div>
        </div>

        <div class="card-soft p-5 sm:p-6">
            <div class="flex items-center gap-3 mb-5">
                <span class="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><x-icon name="lock" class="w-5 h-5" /></span>
                <div>
                    <h3 class="text-sm font-bold text-slate-800">{{ $sunting ? 'Reset Password' : 'Password Awal' }}</h3>
                    <p class="text-[11px] text-slate-400">{{ $sunting ? 'Biarkan kosong jika password tidak diubah.' : 'Minimal 8 karakter. Bagikan ke staf setelah akun dibuat.' }}</p>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label for="password" class="form-label">{{ $sunting ? 'Password Baru' : 'Password' }}</label>
                    <input id="password" name="password" type="password" minlength="8" {{ $sunting ? '' : 'required' }} class="form-input" autocomplete="new-password">
                    @error('password') <p class="form-error">{{ $message }}</p> @enderror
                </div>
                <div>
                    <label for="password_confirmation" class="form-label">Ulangi Password</label>
                    <input id="password_confirmation" name="password_confirmation" type="password" minlength="8" {{ $sunting ? '' : 'required' }} class="form-input" autocomplete="new-password">
                </div>
            </div>
        </div>

        <div class="card-soft p-4 bg-slate-50/70">
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Ringkasan Hak Akses</p>
            <ul class="text-xs text-slate-600 space-y-1.5">
                <li><strong>Administrator</strong> — semua menu, pengaturan harga/lokasi, kelola pengguna, backup database.</li>
                <li><strong>Kasir</strong> — pesanan, pelanggan, produk/stok, keuangan, pengajuan stok, komunikasi.</li>
                <li><strong>Petugas</strong> — operasional harian (pesanan, stok, pelanggan) dan komunikasi.</li>
            </ul>
        </div>

        <div class="flex flex-col sm:flex-row sm:justify-end gap-2">
            <a href="{{ route('pengguna.index') }}" class="btn-secondary">Batal</a>
            <button type="submit" class="btn-primary">
                <x-icon name="check" class="w-4 h-4" />
                {{ $sunting ? 'Simpan Perubahan' : 'Buat Akun' }}
            </button>
        </div>
    </form>
</div>
@endsection
