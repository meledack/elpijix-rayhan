<!DOCTYPE html>
<html lang="id" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="theme-color" content="#059669">
    <meta name="description" content="E-LPG Rayhan — aplikasi pemesanan dan pembukuan Tabung Gas Elpiji 3 kg: pesan gas COD, pantau stok, lokasi pangkalan, dan laporan keuangan.">
    <title>{{ config('app.name') }} @yield('title')</title>

    <link rel="icon" href="{{ asset('favicon.svg') }}" type="image/svg+xml">

    {{-- Tailwind dimuat lokal agar tampilan tetap rapi saat presentasi tanpa internet. --}}
    <script src="{{ asset('vendor/tailwindcss.js') }}"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
                    },
                    boxShadow: {
                        soft: '0 12px 35px -18px rgba(15, 23, 42, .25)',
                    },
                },
            },
        };
    </script>

    <style>
        :root {
            --accent: #059669;
            --accent-dark: #047857;
            --accent-soft: #ecfdf5;
            --ink: #0f172a;
            --muted: #64748b;
        }

        * { -webkit-tap-highlight-color: transparent; }

        html {
            background: #f4f7f5;
            scrollbar-width: thin;
            scrollbar-color: #cbd5e1 transparent;
        }

        *::-webkit-scrollbar { width: 10px; height: 10px; }
        *::-webkit-scrollbar-track { background: transparent; }
        *::-webkit-scrollbar-thumb {
            background: #cbd5e1;
            border: 3px solid transparent;
            background-clip: content-box;
            border-radius: 999px;
        }
        *::-webkit-scrollbar-thumb:hover {
            background: #94a3b8;
            background-clip: content-box;
        }

        ::selection { background: rgba(16, 185, 129, .2); color: #064e3b; }

        body {
            font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
            color: var(--ink);
            background-color: #f4f7f5;
            background-image:
                radial-gradient(at 0% 0%, rgba(16, 185, 129, .085) 0px, transparent 45%),
                radial-gradient(at 100% 0%, rgba(20, 184, 166, .06) 0px, transparent 42%);
            background-attachment: fixed;
            min-height: 100vh;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
        }

        /* ---------- Kerangka aplikasi ---------- */
        .app-sidebar {
            position: fixed;
            inset: 0 auto 0 0;
            z-index: 50;
            width: 17rem;
            display: flex;
            flex-direction: column;
            background: rgba(255, 255, 255, .94);
            border-right: 1px solid rgba(226, 232, 240, .9);
            backdrop-filter: blur(18px);
            transform: translateX(-100%);
            transition: transform .24s ease;
        }
        .app-sidebar.open { transform: translateX(0); }

        .sidebar-scroll {
            flex: 1;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: .85rem .85rem 1rem;
        }
        .sidebar-scroll::-webkit-scrollbar { width: 6px; }
        .sidebar-scroll::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 99px; }

        .sidebar-label {
            padding: .9rem .75rem .4rem;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: .11em;
            text-transform: uppercase;
            color: #94a3b8;
        }
        .sidebar-link {
            display: flex;
            align-items: center;
            gap: .7rem;
            padding: .62rem .7rem;
            margin-bottom: 2px;
            border-radius: .8rem;
            color: #334155;
            font-size: .86rem;
            font-weight: 550;
            line-height: 1.25;
            transition: background-color .16s ease, color .16s ease, box-shadow .16s ease;
        }
        .sidebar-link:hover { background: #f0fdf4; color: #047857; }
        .sidebar-link-icon {
            width: 32px;
            height: 32px;
            flex: 0 0 32px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: .65rem;
            background: #f1f5f9;
            color: #64748b;
            transition: background-color .16s ease, color .16s ease, box-shadow .16s ease;
        }
        .sidebar-link.active {
            background: linear-gradient(90deg, #ecfdf5, #f0fdfa);
            color: #047857;
            box-shadow: inset 0 0 0 1px #d1fae5;
        }
        .sidebar-link.active .sidebar-link-icon {
            background: #059669;
            color: #fff;
            box-shadow: 0 6px 14px -6px rgba(5, 150, 105, .55);
        }
        .sidebar-badge {
            min-width: 20px;
            height: 20px;
            padding: 0 6px;
            border-radius: 99px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: #fee2e2;
            color: #b91c1c;
            font-size: 10px;
            font-weight: 800;
            line-height: 1;
        }
        .sidebar-user {
            display: flex;
            align-items: center;
            gap: .7rem;
            padding: .8rem;
            border-radius: 1rem;
            background: #f8fafc;
            border: 1px solid #eef2f7;
            transition: background-color .16s ease;
        }
        .sidebar-user:hover { background: #f0fdf4; }

        .app-content { padding-left: 0; min-height: 100vh; display: flex; flex-direction: column; }
        .app-main { flex: 1; width: 100%; padding: 1.1rem 1rem 5.5rem; }
        .topbar {
            position: sticky;
            top: 0;
            z-index: 30;
            background: rgba(255, 255, 255, .82);
            border-bottom: 1px solid rgba(226, 232, 240, .85);
            backdrop-filter: blur(16px);
        }

        .dropdown-panel {
            position: absolute;
            right: 0;
            top: calc(100% + .55rem);
            z-index: 60;
            background: #fff;
            border: 1px solid #e2e8f0;
            border-radius: 1rem;
            box-shadow: 0 24px 60px -28px rgba(15, 23, 42, .4);
            overflow: hidden;
            animation: dropdownIn .16s ease;
        }
        @keyframes dropdownIn {
            from { opacity: 0; transform: translateY(-5px) scale(.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .dropdown-item {
            display: flex;
            align-items: flex-start;
            gap: .7rem;
            padding: .7rem .9rem;
            transition: background-color .15s ease;
        }
        .dropdown-item:hover { background: #f8fafc; }

        .avatar {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 999px;
            background: linear-gradient(135deg, #059669, #0f766e);
            color: #fff;
            font-weight: 800;
            letter-spacing: .02em;
            box-shadow: 0 8px 18px -10px rgba(5, 150, 105, .65);
        }

        .btn-primary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: .5rem;
            padding: .68rem 1.05rem;
            border-radius: .75rem;
            background: #059669;
            color: #fff;
            font-size: .875rem;
            font-weight: 700;
            box-shadow: 0 12px 24px -16px rgba(5, 150, 105, .8);
            transition: background-color .18s ease, box-shadow .18s ease, transform .18s ease;
        }
        .btn-primary:hover {
            background: #047857;
            transform: translateY(-1px);
            box-shadow: 0 16px 28px -16px rgba(5, 150, 105, .95);
        }
        .btn-primary:active { transform: translateY(0) scale(.99); }
        .btn-secondary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: .5rem;
            padding: .68rem 1.05rem;
            border-radius: .75rem;
            background: #fff;
            border: 1px solid #dbe3e9;
            color: #334155;
            font-size: .875rem;
            font-weight: 650;
            transition: background-color .18s ease, border-color .18s ease, box-shadow .18s ease, transform .18s ease;
        }
        .btn-secondary:hover {
            background: #f8fafc;
            border-color: #cbd5e1;
            box-shadow: 0 8px 18px -16px rgba(15, 23, 42, .4);
        }
        .btn-secondary:active { transform: scale(.99); }

        .form-label {
            display: block;
            font-size: .78rem;
            font-weight: 700;
            color: #475569;
            margin-bottom: .35rem;
        }
        .form-input, .form-select, .form-textarea {
            width: 100%;
            border: 1px solid #dbe3e9;
            border-radius: .7rem;
            background: #fff;
            padding: .62rem .8rem;
            font-size: .875rem;
            color: #0f172a;
            outline: none;
            transition: border-color .16s ease, box-shadow .16s ease;
        }
        .form-input:focus, .form-select:focus, .form-textarea:focus {
            border-color: #10b981;
            box-shadow: 0 0 0 4px rgba(16, 185, 129, .12);
        }
        .form-textarea { min-height: 92px; resize: vertical; }
        .form-hint { margin-top: .35rem; font-size: .72rem; color: #94a3b8; }
        .form-error { margin-top: .35rem; font-size: .75rem; color: #dc2626; font-weight: 600; }

        .card-soft {
            background: #fff;
            border: 1px solid #e7edf2;
            border-radius: 1rem;
            box-shadow: 0 18px 40px -34px rgba(15, 23, 42, .32);
        }

        .alert-success, .alert-error, .alert-info {
            border-radius: .75rem;
            animation: alertIn .22s ease;
        }
        .alert-success {
            background: #ecfdf5;
            border: 1px solid #a7f3d0;
            color: #047857;
            font-weight: 600;
        }
        .alert-error {
            background: #fef2f2;
            border: 1px solid #fecaca;
            color: #b91c1c;
            font-weight: 600;
        }
        .alert-info {
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            color: #1d4ed8;
            font-weight: 600;
        }
        @keyframes alertIn {
            from { opacity: 0; transform: translateY(-4px); }
            to { opacity: 1; transform: translateY(0); }
        }

        /* ---------- Mobile ---------- */
        #sidebar-backdrop {
            position: fixed;
            inset: 0;
            z-index: 45;
            background: rgba(15, 23, 42, .45);
            opacity: 0;
            pointer-events: none;
            transition: opacity .2s ease;
        }
        #sidebar-backdrop.show { opacity: 1; pointer-events: auto; }

        .bottom-nav {
            position: fixed;
            left: 0;
            right: 0;
            bottom: 0;
            z-index: 40;
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 2px;
            padding: .42rem .5rem calc(.42rem + env(safe-area-inset-bottom));
            background: rgba(255, 255, 255, .96);
            border-top: 1px solid #e2e8f0;
            backdrop-filter: blur(14px);
        }
        .bottom-nav a {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;
            padding: .3rem .2rem;
            border-radius: .65rem;
            font-size: 10px;
            font-weight: 650;
            color: #64748b;
        }
        .bottom-nav a.active { color: #047857; background: #ecfdf5; }

        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        .break-cell { word-break: break-word; overflow-wrap: anywhere; max-width: 14rem; }

        .skip-link {
            position: fixed;
            left: 1rem;
            top: -80px;
            z-index: 999;
            padding: .6rem 1rem;
            border-radius: .6rem;
            background: #047857;
            color: #fff;
            font-size: .8rem;
            font-weight: 700;
            transition: top .2s ease;
        }
        .skip-link:focus { top: 1rem; }

        :focus-visible { outline: 2px solid #10b981; outline-offset: 2px; }

        /* Kontras teks kecil dinaikkan agar tetap terbaca (WCAG AA). */
        main .text-slate-400,
        .app-sidebar .text-slate-400,
        .topbar .text-slate-400 { color: #64748b !important; }

        main .text-emerald-600 { color: #047857 !important; }
        main a.text-emerald-600:hover { color: #065f46 !important; }

        @media (min-width: 768px) {
            .app-sidebar { transform: translateX(0); }
            body.app-auth .app-content { padding-left: 17rem; }
            .app-main { padding: 1.7rem 1.8rem 2.5rem; }
            #sidebar-backdrop { display: none; }
            .bottom-nav { display: none; }
        }

        @media (max-width: 767px) {
            body.role-pelanggan #gasai-fab-wrap { bottom: 5.6rem !important; right: 1rem !important; }
            main a.btn, main button { min-height: 40px; }
            .sidebar-link { padding-top: .7rem; padding-bottom: .7rem; }
        }

        @media print {
            .app-sidebar, .topbar, .bottom-nav, #sidebar-backdrop, #gasai-fab-wrap,
            .no-print, .skip-link { display: none !important; }
            .app-content { padding-left: 0 !important; }
            .app-main { padding: 0 !important; }
            body { background: #fff !important; }
        }

        @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
        }
    </style>

    @stack('styles')

    <script>
        // Aktifkan animasi hanya bila pengguna tidak meminta gerak minimal.
        // Kelas ini juga menjadi pengaman: konten kembali terlihat jika
        // pustaka animasi gagal dimuat.
        (function () {
            try {
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            } catch (error) {
                return;
            }

            document.documentElement.classList.add('ui-anim');

            var release = function () {
                if (!window.__uiMotionReady) {
                    document.documentElement.classList.remove('ui-anim');
                }
            };

            window.addEventListener('load', function () {
                window.setTimeout(release, 1200);
            });
            window.setTimeout(release, 4000);
        })();
    </script>
</head>

<body class="antialiased {{ auth()->check() ? 'app-auth '.(auth()->user()->isPelanggan() ? 'role-pelanggan' : 'role-petugas') : '' }}">

<a href="#konten" class="skip-link">Lewati ke konten</a>

@auth
    @php
        $penggunaAktif = auth()->user();
        $notifUnread = (int) \App\Models\Notifikasi::hitungBelumDibaca($penggunaAktif->id)
            + (int) \App\Models\Message::where('receiver_id', $penggunaAktif->id)->where('dibaca', false)->count();
        $notifTerbaru = \App\Models\Notifikasi::where('user_id', $penggunaAktif->id)->latest()->limit(5)->get();
        $badgePesanan = $penggunaAktif->isPelanggan()
            ? 0
            : \App\Models\Pesanan::whereIn('status', ['menunggu_konfirmasi', 'diproses'])->count();
        $badgePengajuan = $penggunaAktif->isAdmin()
            ? \App\Models\PengajuanStok::where('status', 'menunggu')->count()
            : 0;
        $peranDasbor = $penggunaAktif->isAdmin()
            ? 'admin'
            : ($penggunaAktif->isPelanggan() ? 'warga' : 'petugas');

        $hariIndo = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        $bulanIndo = [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        $tanggalIndo = $hariIndo[now()->dayOfWeek].', '.now()->day.' '.$bulanIndo[(int) now()->month].' '.now()->year;
    @endphp

    <div id="sidebar-backdrop" onclick="toggleSidebar(false)"></div>

    <aside id="sidebar-mobile" class="app-sidebar" aria-label="Menu utama">
        <div class="px-5 pt-5 pb-3">
            <a href="{{ $penggunaAktif->halamanAwal() }}" class="flex items-center gap-3">
                <span class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
                    <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" />
                    </svg>
                </span>
                <span class="min-w-0">
                    <span class="block font-extrabold text-[1.05rem] leading-tight tracking-tight text-slate-800">E-LPG <span class="text-emerald-600">Rayhan</span></span>
                    <span class="block text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">Gas 3 kg · Pangkalan</span>
                </span>
            </a>
        </div>

        <div class="sidebar-scroll">
            @if ($penggunaAktif->isPelanggan())
                <p class="sidebar-label">Menu Warga</p>
                <x-sidebar-link :href="route('pesan.index')" :active="request()->routeIs('pesan.*')" icon="cart">Pesan Gas</x-sidebar-link>
                <x-sidebar-link :href="route('pesanan.saya.index')" :active="request()->routeIs('pesanan.saya.*')" icon="history">Pesanan Saya</x-sidebar-link>
                <x-sidebar-link :href="route('komunikasi.index')" :active="request()->routeIs('komunikasi.*') || request()->routeIs('notifikasi.*')" icon="chat" :badge="$notifUnread">Pesan &amp; Notifikasi</x-sidebar-link>
                <x-sidebar-link :href="route('lokasi.index')" :active="request()->routeIs('lokasi.*')" icon="map-pin">Lokasi Pangkalan</x-sidebar-link>

                <p class="sidebar-label">Bantuan</p>
                <x-sidebar-link :href="route('chat.index')" :active="request()->routeIs('chat.*')" icon="sparkles">Tanya E-LPG AI</x-sidebar-link>
                <x-sidebar-link :href="route('tentang')" :active="request()->routeIs('tentang')" icon="info">Tentang Aplikasi</x-sidebar-link>
            @else
                <p class="sidebar-label">Utama</p>
                <x-sidebar-link :href="route('dasbor', ['any' => 'auth', 'peran' => $peranDasbor])" :active="request()->routeIs('dasbor*')" icon="sparkles">Dasbor Pintar</x-sidebar-link>
                <x-sidebar-link :href="auth()->user()->halamanAwal()" :active="request()->routeIs('dashboard') || request()->routeIs('dashboard.*')" icon="home">Dasbor Operasional</x-sidebar-link>

                <p class="sidebar-label">Operasional</p>
                <x-sidebar-link :href="route('pelanggan.index')" :active="request()->routeIs('pelanggan.*')" icon="users">Pelanggan</x-sidebar-link>
                <x-sidebar-link :href="route('produk.index')" :active="request()->routeIs('produk.*')" icon="package">Produk &amp; Stok</x-sidebar-link>
                <x-sidebar-link :href="route('stok_masuk.index')" :active="request()->routeIs('stok_masuk.*')" icon="truck">Stok Masuk</x-sidebar-link>
                <x-sidebar-link :href="route('pesanan.index')" :active="request()->routeIs('pesanan.*') && ! request()->routeIs('pesanan.saya.*')" icon="receipt" :badge="$badgePesanan">Pesanan (COD)</x-sidebar-link>

                <p class="sidebar-label">Keuangan</p>
                <x-sidebar-link :href="route('keuangan.index')" :active="request()->routeIs('keuangan.*') || request()->routeIs('transaksi.*') || request()->routeIs('laporan.*')" icon="wallet">Keuangan &amp; Laporan</x-sidebar-link>
                <x-sidebar-link :href="route('pengajuan_stok.index')" :active="request()->routeIs('pengajuan_stok.*')" icon="inbox" :badge="$badgePengajuan">Pengajuan Stok</x-sidebar-link>

                <p class="sidebar-label">Komunikasi</p>
                <x-sidebar-link :href="route('komunikasi.index')" :active="request()->routeIs('komunikasi.*') || request()->routeIs('notifikasi.*')" icon="chat" :badge="$notifUnread">Komunikasi &amp; Notifikasi</x-sidebar-link>
                <x-sidebar-link :href="route('chat.index')" :active="request()->routeIs('chat.*')" icon="sparkles">Tanya E-LPG AI</x-sidebar-link>

                @if ($penggunaAktif->isAdmin())
                    <p class="sidebar-label">Administrator</p>
                    <x-sidebar-link :href="route('pengaturan.harga.index')" :active="request()->routeIs('pengaturan.harga.*')" icon="settings">Pengaturan Harga</x-sidebar-link>
                    <x-sidebar-link :href="route('pengaturan.lokasi.index')" :active="request()->routeIs('pengaturan.lokasi.*')" icon="map-pin">Lokasi &amp; Kontak</x-sidebar-link>
                    <x-sidebar-link :href="route('pengguna.index')" :active="request()->routeIs('pengguna.*')" icon="shield">Kelola Pengguna</x-sidebar-link>
                    <x-sidebar-link :href="route('ml.index')" :active="request()->routeIs('ml.*')" icon="brain">Machine Learning</x-sidebar-link>
                    <x-sidebar-link :href="route('backup.database')" icon="database">Backup Database</x-sidebar-link>
                @endif

                <p class="sidebar-label">Akun</p>
                <x-sidebar-link :href="route('profile.edit')" :active="request()->routeIs('profile.*')" icon="user">Profil Saya</x-sidebar-link>
                <x-sidebar-link :href="route('lokasi.index')" :active="request()->routeIs('lokasi.*')" icon="navigation">Lokasi Pangkalan</x-sidebar-link>
                <x-sidebar-link :href="route('tentang')" :active="request()->routeIs('tentang')" icon="info">Tentang Aplikasi</x-sidebar-link>
            @endif
        </div>

        <div class="p-3 border-t border-slate-100">
            <div class="sidebar-user">
                <span class="avatar w-10 h-10 text-xs shrink-0">{{ $penggunaAktif->inisial() }}</span>
                <a href="{{ route('profile.edit') }}" class="min-w-0 flex-1">
                    <span class="block text-sm font-bold text-slate-800 truncate">{{ $penggunaAktif->name }}</span>
                    <span class="block text-[11px] font-medium text-slate-400 truncate">{{ $penggunaAktif->labelRole() }}</span>
                </a>
                <form action="{{ route('logout') }}" method="POST">
                    @csrf
                    <button type="submit" title="Keluar" aria-label="Keluar"
                            class="w-9 h-9 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition">
                        <x-icon name="logout" class="w-4 h-4" />
                    </button>
                </form>
            </div>
        </div>
    </aside>
@endauth

<div class="app-content">
    <header class="topbar">
        <div class="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 min-w-0">
                @auth
                    <button type="button" id="btn-sidebar" aria-label="Buka menu" aria-controls="sidebar-mobile"
                            class="md:hidden shrink-0 w-10 h-10 -ml-1 flex items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-50 transition">
                        <x-icon name="menu" class="w-6 h-6" />
                    </button>
                @endauth

                <a href="{{ auth()->check() ? auth()->user()->halamanAwal() : route('login') }}" class="flex {{ auth()->check() ? 'md:hidden' : '' }} items-center gap-2 min-w-0">
                    <span class="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center">
                        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18" />
                        </svg>
                    </span>
                    <span class="font-extrabold text-sm tracking-tight truncate">E-LPG <span class="text-emerald-600">Rayhan</span></span>
                </a>

                @auth
                <div class="hidden md:block min-w-0">
                    <p class="text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">
                        {{ $penggunaAktif->isPelanggan() ? 'Area Warga' : 'Ruang Kerja Petugas' }}
                    </p>
                    <h1 class="text-lg font-extrabold text-slate-800 tracking-tight truncate">
                        @php
                            $judulHalaman = html_entity_decode(trim(preg_replace('/\s*-\s*/', ' ', $__env->yieldContent('title'))), ENT_QUOTES, 'UTF-8');
                            if ($judulHalaman === '') {
                                $judulHalaman = $penggunaAktif->isPelanggan() ? 'Pesan Gas' : 'Dashboard';
                            }
                        @endphp
                        {{ $judulHalaman }}
                    </h1>
                </div>
                @endauth
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                <span class="hidden lg:flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-100/80 rounded-full px-3 py-1.5">
                    <x-icon name="clock" class="w-3.5 h-3.5" />
                    {{ $tanggalIndo ?? now()->format('d/m/Y') }}
                </span>

                <a href="{{ route('lokasi.index') }}"
                   class="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg px-2.5 py-2 transition"
                   title="Peta lokasi pangkalan">
                    <x-icon name="map-pin" class="w-4 h-4" />
                    <span class="hidden xl:inline">Lokasi</span>
                </a>

                @auth
                    <div class="relative" data-menu>
                        <button type="button" data-menu-toggle="menuNotif" aria-label="Notifikasi"
                                class="relative w-10 h-10 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 flex items-center justify-center transition">
                            <x-icon name="bell" class="w-5 h-5" />
                            @if ($notifUnread > 0)
                                <span class="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                                    {{ $notifUnread > 99 ? '99+' : $notifUnread }}
                                </span>
                            @endif
                        </button>

                        <div id="menuNotif" class="dropdown-panel hidden w-[21rem] max-w-[calc(100vw-2rem)]">
                            <div class="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                                <div>
                                    <p class="text-sm font-bold text-slate-800">Notifikasi</p>
                                    <p class="text-[11px] text-slate-400">{{ $notifUnread }} belum dibaca</p>
                                </div>
                                @if ($notifUnread > 0)
                                    <form method="POST" action="{{ route('notifikasi.readAll') }}">
                                        @csrf
                                        <button type="submit" class="text-[11px] font-bold text-emerald-600 hover:text-emerald-800">Tandai semua</button>
                                    </form>
                                @endif
                            </div>
                            <div class="max-h-80 overflow-y-auto">
                                @forelse ($notifTerbaru as $n)
                                    <a href="{{ $n->tindakan_url ?: route('notifikasi.index') }}" class="dropdown-item">
                                        <span class="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center {{ $n->dibaca ? 'bg-slate-100 text-slate-400' : 'bg-emerald-50 text-emerald-600' }}">
                                            <x-icon name="bell" class="w-4 h-4" />
                                        </span>
                                        <span class="min-w-0">
                                            <span class="block text-xs font-bold text-slate-700 truncate">{{ $n->judul }}</span>
                                            <span class="block text-[11px] text-slate-500 line-clamp-2">{{ \Illuminate\Support\Str::limit($n->isi, 80) }}</span>
                                            <span class="block text-[10px] text-slate-400 mt-0.5">{{ $n->created_at?->diffForHumans() }}</span>
                                        </span>
                                    </a>
                                @empty
                                    <div class="px-4 py-8 text-center">
                                        <span class="inline-flex w-10 h-10 rounded-full bg-slate-100 text-slate-400 items-center justify-center mb-2"><x-icon name="bell" class="w-5 h-5" /></span>
                                        <p class="text-xs text-slate-400">Belum ada notifikasi.</p>
                                    </div>
                                @endforelse
                            </div>
                            <a href="{{ route('notifikasi.index') }}" class="block px-4 py-2.5 text-center text-[11px] font-bold text-emerald-700 bg-emerald-50/60 hover:bg-emerald-50 border-t border-emerald-100">
                                Lihat semua notifikasi
                            </a>
                        </div>
                    </div>

                    <div class="relative" data-menu>
                        <button type="button" data-menu-toggle="menuUser"
                                class="flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-xl hover:bg-slate-100 transition">
                            <span class="avatar w-8 h-8 text-[11px]">{{ $penggunaAktif->inisial() }}</span>
                            <span class="hidden sm:block text-left leading-tight max-w-[9rem]">
                                <span class="block text-xs font-bold text-slate-700 truncate">{{ $penggunaAktif->name }}</span>
                                <span class="block text-[10px] text-slate-400 truncate">{{ $penggunaAktif->labelRole() }}</span>
                            </span>
                            <x-icon name="chevron-down" class="hidden sm:block w-3.5 h-3.5 text-slate-400" />
                        </button>

                        <div id="menuUser" class="dropdown-panel hidden w-64">
                            <div class="px-4 py-3 border-b border-slate-100">
                                <p class="text-sm font-bold text-slate-800 truncate">{{ $penggunaAktif->name }}</p>
                                <p class="text-[11px] text-slate-400 truncate">{{ $penggunaAktif->email }}</p>
                                <span class="inline-flex mt-1.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">{{ $penggunaAktif->labelRole() }}</span>
                            </div>
                            <div class="p-1.5">
                                <a href="{{ route('profile.edit') }}" class="dropdown-item rounded-lg">
                                    <x-icon name="user" class="w-4 h-4 text-slate-400 mt-0.5" />
                                    <span class="text-xs font-semibold text-slate-700">Profil Saya</span>
                                </a>
                                <a href="{{ route('lokasi.index') }}" class="dropdown-item rounded-lg">
                                    <x-icon name="map-pin" class="w-4 h-4 text-slate-400 mt-0.5" />
                                    <span class="text-xs font-semibold text-slate-700">Lokasi Pangkalan</span>
                                </a>
                                @if ($penggunaAktif->isAdmin())
                                    <a href="{{ route('pengguna.index') }}" class="dropdown-item rounded-lg">
                                        <x-icon name="shield" class="w-4 h-4 text-slate-400 mt-0.5" />
                                        <span class="text-xs font-semibold text-slate-700">Kelola Pengguna</span>
                                    </a>
                                @endif
                            </div>
                            <form action="{{ route('logout') }}" method="POST" class="border-t border-slate-100">
                                @csrf
                                <button type="submit" class="w-full dropdown-item rounded-none text-left">
                                    <x-icon name="logout" class="w-4 h-4 text-red-500 mt-0.5" />
                                    <span class="text-xs font-bold text-red-600">Keluar</span>
                                </button>
                            </form>
                        </div>
                    </div>
                @else
                    <a href="{{ route('login') }}" class="text-sm font-semibold text-slate-600 hover:text-emerald-700 px-3 py-2">Masuk</a>
                    <a href="{{ route('register') }}" class="btn-primary text-xs sm:text-sm">Daftar</a>
                @endauth
            </div>
        </div>
    </header>

    <main id="konten" class="app-main">
        @yield('content')
    </main>

    <footer class="px-4 sm:px-6 lg:px-8 py-5 text-center text-[11px] text-slate-400 border-t border-slate-200/60 bg-white/40">
        <span class="font-semibold text-slate-500">E-LPG Rayhan</span> · Sistem Pemesanan &amp; Pembukuan Gas 3 kg
        <span class="mx-1.5 text-slate-300">•</span> © {{ now()->year }}
    </footer>
</div>

@auth
    @if ($penggunaAktif->isPelanggan())
        <nav class="bottom-nav" aria-label="Navigasi cepat pelanggan">
            <a href="{{ route('pesan.index') }}" class="{{ request()->routeIs('pesan.*') ? 'active' : '' }}">
                <x-icon name="cart" class="w-5 h-5" />
                <span>Pesan</span>
            </a>
            <a href="{{ route('pesanan.saya.index') }}" class="{{ request()->routeIs('pesanan.saya.*') ? 'active' : '' }}">
                <x-icon name="history" class="w-5 h-5" />
                <span>Pesanan</span>
            </a>
            <a href="{{ route('komunikasi.index') }}" class="{{ request()->routeIs('komunikasi.*') || request()->routeIs('notifikasi.*') ? 'active' : '' }}">
                <x-icon name="chat" class="w-5 h-5" />
                <span>Pesan</span>
            </a>
            <a href="{{ route('lokasi.index') }}" class="{{ request()->routeIs('lokasi.*') ? 'active' : '' }}">
                <x-icon name="map-pin" class="w-5 h-5" />
                <span>Lokasi</span>
            </a>
        </nav>
    @endif
@endauth

@auth
<script>
    (function () {
        var sb = document.getElementById('sidebar-mobile');
        var bd = document.getElementById('sidebar-backdrop');
        var btn = document.getElementById('btn-sidebar');

        window.toggleSidebar = function (open) {
            if (!sb) return;
            var aktif = open === undefined ? !sb.classList.contains('open') : open;
            sb.classList.toggle('open', aktif);
            if (bd) bd.classList.toggle('show', aktif);
            document.body.style.overflow = aktif ? 'hidden' : '';
            if (window.__lenis) {
                aktif ? window.__lenis.stop() : window.__lenis.start();
            }
        };

        if (btn) btn.addEventListener('click', function () { window.toggleSidebar(); });
        if (sb) {
            sb.querySelectorAll('a').forEach(function (a) {
                a.addEventListener('click', function () {
                    if (window.innerWidth < 768) window.toggleSidebar(false);
                });
            });
        }
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') window.toggleSidebar(false);
        });
    })();
</script>
@endauth

<script>
    (function () {
        // Dropdown notifikasi / akun
        var tombolMenu = document.querySelectorAll('[data-menu-toggle]');
        var panelMenu = document.querySelectorAll('.dropdown-panel');

        function tutupSemua() {
            panelMenu.forEach(function (p) { p.classList.add('hidden'); });
        }

        tombolMenu.forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var panel = document.getElementById(btn.dataset.menuToggle);
                if (!panel) return;
                var sedangTerbuka = !panel.classList.contains('hidden');
                tutupSemua();
                if (!sedangTerbuka) panel.classList.remove('hidden');
            });
        });

        document.addEventListener('click', function (e) {
            if (!e.target.closest('[data-menu]')) tutupSemua();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') tutupSemua();
        });

        // Notifikasi sukses hilang otomatis agar tidak menutupi konten.
        document.querySelectorAll('.alert-success').forEach(function (el) {
            window.setTimeout(function () {
                el.style.transition = 'opacity .35s ease, transform .35s ease';
                el.style.opacity = '0';
                el.style.transform = 'translateY(-4px)';
                window.setTimeout(function () { el.remove(); }, 380);
            }, 7000);
        });

        // Bungkus tabel agar bisa digeser horizontal di layar sempit.
        document.querySelectorAll('main table').forEach(function (t) {
            var parent = t.parentElement;

            // Jangan bungkus dua kali bila halaman sudah menyediakan
            // kontainer gulir horizontal sendiri.
            if (parent && parent.matches('.table-scroll, .table-wrap, .overflow-x-auto, .overflow-auto')) return;

            var w = document.createElement('div');
            w.className = 'table-scroll';
            t.parentNode.insertBefore(w, t);
            w.appendChild(t);
        });
    })();
</script>

@include('partials.ai-client')
{{-- Tombol mengambang E-LPG AI (partials.chat-float) digantikan Neko Assistant agar tidak tumpang tindih.
     Halaman chat penuh E-LPG AI tetap tersedia di /chat melalui tautan sidebar "Tanya E-LPG AI". --}}
@unless (request()->routeIs('chat.*'))
    @include('partials.neko-chat')
@endunless
@include('partials.ui-motion')

@stack('scripts')
</body>
</html>
