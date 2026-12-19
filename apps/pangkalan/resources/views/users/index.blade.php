@extends('layouts.app')

@section('title', '- Kelola Pengguna')

@section('content')
<div class="max-w-6xl mx-auto">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
            <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Administrator</p>
            <h2 class="text-2xl font-extrabold text-slate-900 tracking-tight">Kelola Pengguna</h2>
            <p class="text-sm text-slate-500 mt-1">Buat dan atur akun staf. Akun pelanggan dibuat melalui registrasi mandiri.</p>
        </div>
        <a href="{{ route('pengguna.create') }}" class="btn-primary">
            <x-icon name="plus" class="w-4 h-4" />
            Tambah Akun Staf
        </a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3.5 rounded-xl text-sm mb-5">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3.5 rounded-xl text-sm mb-5">{{ session('gagal') }}</div>
    @endif

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div class="card-soft p-4 flex items-center gap-3">
            <span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><x-icon name="shield" class="w-5 h-5" /></span>
            <div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Staf</p><p class="text-xl font-extrabold text-slate-900">{{ $totalStaff }}</p></div>
        </div>
        <div class="card-soft p-4 flex items-center gap-3">
            <span class="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center"><x-icon name="users" class="w-5 h-5" /></span>
            <div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pelanggan</p><p class="text-xl font-extrabold text-slate-900">{{ $totalPelanggan }}</p></div>
        </div>
        <div class="card-soft p-4 flex items-center gap-3">
            <span class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><x-icon name="info" class="w-5 h-5" /></span>
            <div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Keamanan</p><p class="text-xs font-semibold text-slate-600 mt-0.5">Registrasi publik hanya untuk pelanggan</p></div>
        </div>
    </div>

    <div class="card-soft overflow-hidden">
        <div class="p-4 border-b border-slate-100">
            <form method="GET" action="{{ route('pengguna.index') }}" class="flex flex-col sm:flex-row gap-2.5">
                <div class="relative flex-1">
                    <span class="absolute inset-y-0 left-3 flex items-center text-slate-400"><x-icon name="search" class="w-4 h-4" /></span>
                    <input name="q" value="{{ $q }}" placeholder="Cari nama, email, atau telepon…"
                           class="form-input pl-9">
                </div>
                <select name="role" class="form-select sm:w-44">
                    <option value="">Semua Peran</option>
                    @foreach (['admin', 'kasir', 'petugas'] as $r)
                        <option value="{{ $r }}" {{ $role === $r ? 'selected' : '' }}>{{ \App\Models\User::LABEL_ROLE[$r] }}</option>
                    @endforeach
                </select>
                <button class="btn-primary">Filter</button>
                @if ($q !== '' || $role !== '')
                    <a href="{{ route('pengguna.index') }}" class="btn-secondary">Reset</a>
                @endif
            </form>
        </div>

        <div class="table-scroll">
            <table class="w-full text-left">
                <thead class="bg-slate-50/80">
                    <tr>
                        <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Nama / Email</th>
                        <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Peran</th>
                        <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Kontak</th>
                        <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Terdaftar</th>
                        <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    @forelse ($users as $u)
                        @php
                            $warna = match ($u->role) {
                                'admin' => 'bg-emerald-50 text-emerald-700 border-emerald-100',
                                'kasir' => 'bg-blue-50 text-blue-700 border-blue-100',
                                default => 'bg-amber-50 text-amber-700 border-amber-100',
                            };
                        @endphp
                        <tr class="hover:bg-slate-50/60 transition">
                            <td class="px-4 py-3">
                                <div class="flex items-center gap-2.5">
                                    <span class="avatar w-9 h-9 text-[10px] shrink-0">{{ $u->inisial() }}</span>
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold text-slate-800 truncate">{{ $u->name }} @if ($u->id === auth()->id())<span class="text-[10px] font-semibold text-emerald-600">(Anda)</span>@endif</p>
                                        <p class="text-[11px] text-slate-400 truncate">{{ $u->email }}</p>
                                    </div>
                                </div>
                            </td>
                            <td class="px-4 py-3">
                                <span class="inline-flex text-[10px] font-bold uppercase tracking-wide border px-2 py-0.5 rounded-full {{ $warna }}">{{ $u->labelRole() }}</span>
                            </td>
                            <td class="px-4 py-3 text-xs text-slate-600">
                                <p>{{ $u->telepon ?: '—' }}</p>
                                <p class="text-[11px] text-slate-400 truncate max-w-[14rem]">{{ $u->alamat ?: '' }}</p>
                            </td>
                            <td class="px-4 py-3 text-xs text-slate-500">{{ $u->created_at?->format('d/m/Y') }}</td>
                            <td class="px-4 py-3 text-right">
                                <a href="{{ route('pengguna.edit', $u) }}" class="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-800">
                                    <x-icon name="settings" class="w-3.5 h-3.5" /> Atur
                                </a>
                                @if ($u->id !== auth()->id())
                                    <form action="{{ route('pengguna.destroy', $u) }}" method="POST" class="inline ml-2"
                                          onsubmit="return confirm('Hapus akun {{ $u->name }}? Tindakan ini tidak dapat dibatalkan.')">
                                        @csrf @method('DELETE')
                                        <button type="submit" class="text-xs font-bold text-rose-500 hover:text-rose-700">Hapus</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="5" class="px-4 py-12 text-center text-sm text-slate-400">Tidak ada akun staf yang cocok dengan filter.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>

        @if ($users->hasPages())
            <div class="p-4 border-t border-slate-100">{{ $users->links() }}</div>
        @endif
    </div>

    <div class="card-soft p-4 mt-5 bg-white/70">
        <div class="flex gap-2.5">
            <span class="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"><x-icon name="info" class="w-4 h-4" /></span>
            <p class="text-[11px] text-slate-500 leading-relaxed">Akun pelanggan tidak ditampilkan di sini karena dibuat otomatis saat registrasi. Untuk mereset password pelanggan, minta pelanggan mengganti sendiri melalui menu <strong>Profil Saya</strong>.</p>
        </div>
    </div>
</div>
@endsection
