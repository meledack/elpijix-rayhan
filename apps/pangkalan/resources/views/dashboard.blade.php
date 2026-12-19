@extends('layouts.app')

@push('styles')
<style type="text/tailwindcss">
    /* Pengaman: ikon SVG tidak boleh melebar memenuhi layar */
    svg {
        max-width: 24px;
        max-height: 24px;
        display: inline-block;
    }

    /* Page header */
    .page-header {
        @apply mb-8;
    }
    .page-title {
        @apply text-2xl font-semibold text-slate-900 tracking-tight;
    }
    .page-subtitle {
        @apply text-sm text-slate-500 mt-1;
    }

    /* KPI Cards - 6 kartu grid */
    .stat-card {
        @apply bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow duration-200;
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 142px;
    }
    .stat-card::before {
        content: '';
        position: absolute;
        top: 0; left: 0; right: 0; height: 3px;
        background: linear-gradient(90deg, var(--card-accent, #10b981), transparent);
    }
    .stat-card.pemasukan::before { --card-accent: #10b981; }
    .stat-card.pengeluaran::before { --card-accent: #ef4444; }
    .stat-card.saldo::before { --card-accent: #059669; }
    .stat-card.stok::before { --card-accent: #f59e0b; }
    .stat-card.pesanan::before { --card-accent: #3b82f6; }
    .stat-card.pelanggan::before { --card-accent: #10b981; }

    .stat-head {
        @apply flex items-start justify-between mb-2;
    }
    .stat-label {
        @apply text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1;
    }
    .stat-value {
        @apply text-xl 2xl:text-2xl font-bold text-slate-900 tabular-nums leading-tight;
        white-space: nowrap;
    }
    .stat-value.text-rose-600 { color: #e11d48; }
    .stat-sub {
        @apply text-xs text-slate-500 mt-1;
    }
    .stat-icon {
        @apply w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm;
    }

    /* Banner Hijau Ringkasan Harian */
    .ai-banner {
        @apply bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-2xl p-6 shadow-lg shadow-emerald-950/15 mb-6;
        position: relative;
        overflow: hidden;
    }
    .ai-banner::after {
        content: '';
        position: absolute;
        right: -80px;
        top: -120px;
        width: 300px;
        height: 300px;
        border-radius: 999px;
        background: radial-gradient(circle, rgba(255, 255, 255, .18), rgba(255, 255, 255, 0) 68%);
        pointer-events: none;
    }
    .ai-banner > * { position: relative; z-index: 1; }
    .ai-label {
        @apply inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-100 bg-emerald-500/20 px-2.5 py-1 rounded-full mb-2;
    }

    /* Quick Action Bar - horizontal */
    .quick-action-bar {
        @apply flex flex-wrap gap-3 mb-6;
    }
    .quick-action {
        @apply flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-slate-800 bg-white border border-slate-200 shadow-sm hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition-all duration-200 whitespace-nowrap;
    }
    .quick-action svg {
        @apply w-4 h-4 shrink-0;
    }

    /* Section cards */
    .section-card {
        @apply bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm;
    }
    .section-header {
        @apply px-6 py-4 border-b border-slate-100/80 flex items-center justify-between;
    }
    .section-title {
        @apply text-lg font-semibold text-slate-900 tracking-tight;
    }
    .section-subtitle {
        @apply text-xs text-slate-500 font-medium;
    }

    /* Chart bars */
    .chart-bar {
        @apply w-full rounded-t-sm transition-all duration-300;
    }

    /* Proper HTML table for recent orders */
    .table-card {
        @apply bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm;
    }
    .table-wrap {
        @apply overflow-x-auto;
    }
    table {
        @apply w-full text-left border-collapse;
    }
    th {
        @apply px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-50/80 border-b border-slate-200;
    }
    td {
        @apply px-4 py-3 border-b border-slate-50 text-sm text-slate-700;
    }
    tr:hover {
        @apply bg-slate-50/50;
    }
    tr:last-child td {
        @apply border-b-0;
    }

    .status-badge {
        @apply inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border;
    }

    .empty-state {
        @apply text-center py-12;
    }
</style>
@endpush

@section('title', '- Dashboard')

@section('content')
    <!-- Page Header -->
    <div class="page-header flex flex-wrap items-start justify-between gap-4">
        <div>
            <h1 class="page-title">Selamat datang kembali, {{ explode(' ', auth()->user()->name)[0] }} 👋</h1>
            <p class="page-subtitle">
                Ringkasan operasional pangkalan hari ini ·
                <span class="font-medium text-slate-700">{{ $hariIndo }}</span>
            </p>
        </div>
        <a href="{{ route('dasbor', ['any' => 'auth', 'peran' => auth()->user()->isAdmin() ? 'admin' : (auth()->user()->isPelanggan() ? 'warga' : 'petugas')]) }}"
           class="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800">
            <x-icon name="sparkles" class="w-4 h-4" />
            Buka Dasbor Pintar
            <span aria-hidden="true">→</span>
        </a>
    </div>

    @if (session('sukses'))
        <div class="bg-emerald-50 border border-emerald-200 text-emerald-700 p-3 rounded-lg text-sm mb-5">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-5">{{ session('gagal') }}</div>
    @endif

    <!-- 6 Kartu KPI Atas (3 col x 2 baris di desktop) -->
    <div class="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5 mb-6">
        <!-- Total Pemasukan -->
        <div class="stat-card pemasukan">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Total Pemasukan</p>
                    <p class="stat-value">Rp {{ number_format($statistik['totalPemasukan'], 0, ',', '.') }}</p>
                    <p class="stat-sub text-emerald-600 font-semibold">Hari ini Rp {{ number_format($statistik['pemasukanHariIni'], 0, ',', '.') }}</p>
                </div>
                <div class="stat-icon bg-emerald-50 text-emerald-600">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                </div>
            </div>
        </div>

        <!-- Total Pengeluaran -->
        <div class="stat-card pengeluaran">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Total Pengeluaran</p>
                    <p class="stat-value">Rp {{ number_format($statistik['totalPengeluaran'], 0, ',', '.') }}</p>
                    <p class="stat-sub text-rose-600 font-semibold">Hari ini Rp {{ number_format($statistik['pengeluaranHariIni'], 0, ',', '.') }}</p>
                </div>
                <div class="stat-icon bg-rose-50 text-rose-600">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"></path></svg>
                </div>
            </div>
        </div>

        <!-- Saldo Saat Ini -->
        <div class="stat-card saldo">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Saldo Saat Ini</p>
                    <p class="stat-value {{ $statistik['saldo'] >= 0 ? 'text-emerald-600' : 'text-rose-600' }}">Rp {{ number_format($statistik['saldo'], 0, ',', '.') }}</p>
                    <p class="stat-sub text-slate-500">Pemasukan − Pengeluaran</p>
                </div>
                <div class="stat-icon bg-slate-100 text-slate-600">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 2c-5.523 0-10.84 4.276-11 9.827v1h10V10.287c0-3.962 3.14-7.2 7-7.272z"></path></svg>
                </div>
            </div>
        </div>

        <!-- Sisa Stok Gas 3 kg -->
        <div class="stat-card stok">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Stok Tabung Gas 3 kg</p>
                    <p class="stat-value text-slate-900">{{ number_format($stokGas3kg, 0, ',', '.') }} <span class="text-sm font-medium text-slate-400">tabung</span></p>
                    <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border
                        {{ $stokGas3kg > $stokMinimal3kg ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-amber-100 bg-amber-50 text-amber-700' }}">
                        {{ $stokGas3kg > $stokMinimal3kg ? '● Aman' : '● Menipis' }}
                    </span>
                </div>
                <img src="{{ asset('images/gas-3kg.jpg') }}" alt="Tabung Gas Elpiji 3 kg"
                     class="w-14 h-14 object-cover rounded-xl shadow-sm shrink-0" width="56" height="56">
            </div>
        </div>

        <!-- Pesanan Perlu Diproses -->
        <div class="stat-card pesanan">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Pesanan Perlu Diproses</p>
                    <p class="stat-value text-blue-600 font-bold">{{ $pesananPerluDiproses }}</p>
                    <p class="stat-sub text-slate-500">Menunggu konfirmasi / diproses</p>
                </div>
                <div class="stat-icon bg-blue-50 text-blue-600">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                </div>
            </div>
            <a href="{{ route('pesanan.index') }}" class="block w-full text-center text-xs font-semibold text-emerald-600 hover:text-emerald-700 mt-3">Lihat Pesanan →</a>
        </div>

        <!-- Pelanggan Aktif -->
        <div class="stat-card pelanggan">
            <div class="stat-head">
                <div>
                    <p class="stat-label">Pelanggan Aktif</p>
                    <p class="stat-value text-slate-900 font-bold">{{ number_format($statistik['pelangganAktif'], 0, ',', '.') }}</p>
                    <p class="stat-sub text-slate-500">Dari {{ number_format($statistik['pelanggan'], 0, ',', '.') }} total pelanggan</p>
                </div>
                <div class="stat-icon bg-emerald-50 text-emerald-600">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                </div>
            </div>
            <a href="{{ route('pelanggan.index') }}" class="block w-full text-center text-xs font-semibold text-emerald-600 hover:text-emerald-700 mt-3">Kelola Pelanggan →</a>
        </div>
    </div>

    <!-- Banner Hijau Ringkasan Harian -->
    <div class="ai-banner">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
                <div class="ai-label">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                    AI BUSINESS BRIEFING
                </div>
                <h2 class="text-lg font-bold text-white mb-1">Ringkasan Harian</h2>
                <p class="text-sm text-emerald-100/90">Minta AI merangkum penjualan, arus kas, stok, dan langkah prioritas hari ini.</p>
            </div>
            <button type="button" id="btn-ringkasan"
                class="inline-flex items-center justify-center gap-2 bg-white text-emerald-900 hover:bg-emerald-50 px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-colors shrink-0">
                <svg class="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                Buat Ringkasan
            </button>
        </div>
        <div id="hasil-ringkasan" class="hidden mt-4 rounded-lg border border-emerald-700/60 bg-emerald-950/60 p-4 text-sm text-emerald-50 leading-relaxed whitespace-pre-wrap"></div>
    </div>

    <!-- Quick Action Bar - 3 tombol kartu sejajar -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <a href="{{ route('stok_masuk.index') }}" class="flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-xl text-sm font-medium text-slate-800 bg-white border border-slate-200 shadow-sm hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition-all duration-200 text-center">
            <svg class="w-5 h-5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
            + Catat Stok Masuk
        </a>
        <a href="{{ route('keuangan.index') }}" class="flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-xl text-sm font-medium text-slate-800 bg-white border border-slate-200 shadow-sm hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 transition-all duration-200 text-center">
            <svg class="w-5 h-5 text-rose-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"></path></svg>
            + Catat Pengeluaran Manual
        </a>
        <a href="{{ route('pesanan.index') }}" class="flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-xl text-sm font-medium text-slate-800 bg-white border border-slate-200 shadow-sm hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 transition-all duration-200 text-center">
            <svg class="w-5 h-5 text-blue-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
            Kelola Pesanan (COD)
        </a>
    </div>

    @if (auth()->user()->isAdmin())
        <!-- Ringkasan Machine Learning -->
        <div class="section-card mb-8 overflow-hidden">
            <div class="section-header">
                <div class="flex items-center gap-3">
                    <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <x-icon name="brain" class="w-4 h-4" />
                    </span>
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="section-title">Machine Learning</h2>
                            @if ($mlSummary)
                                <span class="text-[9px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full {{ $mlSummary['mode'] === 'demo' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700' }}">
                                    {{ $mlSummary['mode'] === 'demo' ? 'Simulasi' : 'Data asli' }}
                                </span>
                            @endif
                        </div>
                        <p class="section-subtitle">Prediksi permintaan, risiko stok, churn, dan anomali</p>
                    </div>
                </div>
                <a href="{{ route('ml.index') }}" class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 shrink-0">Buka Machine Learning →</a>
            </div>
            @if ($mlSummary)
                <div class="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Prediksi 7 Hari</p>
                        <p class="text-lg font-bold text-slate-800 mt-1">{{ number_format($mlSummary['forecast7'], 0, ',', '.') }} <span class="text-[10px] font-medium text-slate-400">tabung</span></p>
                    </div>
                    <div class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Risiko Stok</p>
                        <p class="text-lg font-bold mt-1 {{ $mlSummary['stock_high'] > 0 ? 'text-amber-700' : 'text-emerald-700' }}">{{ $mlSummary['stock_high'] }} <span class="text-[10px] font-medium text-slate-400">produk</span></p>
                    </div>
                    <div class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Churn Tinggi</p>
                        <p class="text-lg font-bold mt-1 {{ $mlSummary['churn_high'] > 0 ? 'text-rose-700' : 'text-emerald-700' }}">{{ $mlSummary['churn_high'] }} <span class="text-[10px] font-medium text-slate-400">pelanggan</span></p>
                    </div>
                    <div class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">Anomali</p>
                        <p class="text-lg font-bold mt-1 {{ $mlSummary['anomalies'] > 0 ? 'text-violet-700' : 'text-emerald-700' }}">{{ $mlSummary['anomalies'] }} <span class="text-[10px] font-medium text-slate-400">hari</span></p>
                    </div>
                </div>
                <div class="px-5 pb-4 text-[10px] text-slate-400">
                    Diperbarui {{ $mlSummary['generated_at'] ? \Carbon\Carbon::parse($mlSummary['generated_at'])->locale('id')->diffForHumans() : '-' }} · angka prediktif tetap perlu diverifikasi dengan kondisi lapangan.
                </div>
            @else
                <div class="px-5 py-4 text-sm text-slate-500">
                    Insight ML belum dimuat. Buka halaman Machine Learning untuk melatih model dan melihat analisis lengkap.
                </div>
            @endif
        </div>
    @endif

    <!-- Peta & Kontak Pangkalan -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div class="lg:col-span-2 section-card">
            <div class="section-header">
                <div>
                    <h2 class="section-title">Peta Lokasi Pangkalan</h2>
                    <p class="section-subtitle">{{ $lokasi['alamat'] }}</p>
                </div>
                <a href="{{ route('lokasi.index') }}" class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                    Halaman lokasi →
                </a>
            </div>
            <div class="p-3">
                <x-peta
                    :lat="$lokasi['latitude']"
                    :lng="$lokasi['longitude']"
                    :nama="$lokasi['nama']"
                    :alamat="$lokasi['alamat']"
                    height="300px"
                    :zoom="16" />
            </div>
        </div>

        <div class="section-card">
            <div class="section-header">
                <div>
                    <h2 class="section-title">Kontak &amp; Operasional</h2>
                    <p class="section-subtitle">Informasi yang dilihat pelanggan</p>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <div class="flex items-start gap-3">
                    <span class="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <x-icon name="map-pin" class="w-4 h-4" />
                    </span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Alamat</p>
                        <p class="text-xs text-slate-600 leading-relaxed mt-0.5">{{ $lokasi['alamat'] }}</p>
                    </div>
                </div>
                <div class="flex items-start gap-3">
                    <span class="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                        <x-icon name="clock" class="w-4 h-4" />
                    </span>
                    <div>
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jam Buka</p>
                        <p class="text-xs font-semibold text-slate-700 mt-0.5">{{ $lokasi['jam'] }}</p>
                    </div>
                </div>
                <div class="flex items-start gap-3">
                    <span class="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <x-icon name="phone" class="w-4 h-4" />
                    </span>
                    <div>
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">WhatsApp</p>
                        <a href="https://wa.me/{{ $lokasi['whatsapp_link'] }}" target="_blank" rel="noopener"
                           class="text-xs font-semibold text-emerald-700 hover:text-emerald-900 mt-0.5 inline-block">{{ $lokasi['whatsapp'] }}</a>
                    </div>
                </div>

                <div class="pt-2 border-t border-slate-100 flex flex-col gap-2">
                    <a href="https://www.google.com/maps/dir/?api=1&destination={{ $lokasi['latitude'] }},{{ $lokasi['longitude'] }}"
                       target="_blank" rel="noopener" class="btn-secondary w-full !py-2 text-xs">
                        <x-icon name="navigation" class="w-3.5 h-3.5" /> Buka Rute
                    </a>
                    @if (auth()->user()->isAdmin())
                        <a href="{{ route('pengaturan.lokasi.index') }}" class="text-center text-[11px] font-bold text-emerald-600 hover:text-emerald-800">
                            Atur titik &amp; kontak pangkalan
                        </a>
                    @endif
                </div>
            </div>
        </div>
    </div>

    <!-- Grafik Penjualan 7 Hari + Level Stok Produk -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <!-- Penjualan 7 hari terakhir -->
        <div class="section-card">
            <div class="section-header">
                <div>
                    <h2 class="section-title">Penjualan 14 Hari Terakhir</h2>
                    <p class="section-subtitle">Tabung terjual per hari · {{ $rentangPenjualan }}</p>
                </div>
                <span class="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                    {{ number_format($penjualanTotal14Hari, 0, ',', '.') }} tabung
                </span>
            </div>
            <div class="p-5 sm:p-6">
                @php $maksPenjualan = max([...$penjualanHari, 1]); @endphp
                <div class="flex items-end gap-1 sm:gap-2 h-[170px] pb-4 border-b border-slate-100">
                    @for ($i = 0; $i < count($penjualanLabel); $i++)
                        @php $tinggiJual = max(4, (int) round($penjualanHari[$i] / $maksPenjualan * 130)); @endphp
                        <div class="flex-1 flex flex-col items-center justify-end h-full min-w-0">
                            <span class="hidden sm:block text-[10px] font-semibold text-slate-600 mb-1">{{ $penjualanHari[$i] > 0 ? number_format($penjualanHari[$i], 0, ',', '.') : '' }}</span>
                            <div class="chart-bar bg-emerald-500 hover:bg-emerald-600 transition-all duration-300" style="height: {{ $tinggiJual }}px;" title="{{ $penjualanLabel[$i] }}: {{ $penjualanHari[$i] }} tabung terjual"></div>
                            <span class="text-[9px] sm:text-[10px] text-slate-500 mt-2 font-medium whitespace-nowrap">{{ $penjualanLabel[$i] }}</span>
                        </div>
                    @endfor
                </div>
                <p class="text-center text-[11px] text-slate-400 mt-3">
                    @if ($penjualanTotal14Hari > 0)
                        Jumlah tabung dari pesanan aktif &amp; selesai — pesanan dibatalkan tidak dihitung.
                    @else
                        Belum ada tabung terjual pada rentang ini — penjualan baru tampil otomatis di sini.
                    @endif
                </p>
            </div>
        </div>

        <!-- Level stok produk -->
        <div class="section-card">
            <div class="section-header">
                <div>
                    <h2 class="section-title">Level Stok Produk</h2>
                    <p class="section-subtitle">Sisa stok dibanding batas minimal</p>
                </div>
                <a href="{{ route('produk.index') }}" class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                    Kelola →
                </a>
            </div>
            <div class="p-5 sm:p-6 space-y-5">
                @forelse ($levelStok as $l)
                    <div>
                        <div class="flex items-center justify-between gap-2 mb-1.5">
                            <span class="text-sm font-medium text-slate-700 truncate">{{ $l['nama'] }}</span>
                            <span class="text-xs font-semibold tabular-nums shrink-0
                                {{ $l['status'] === 'menipis' ? 'text-rose-600' : ($l['status'] === 'waspada' ? 'text-amber-600' : 'text-emerald-600') }}">
                                {{ number_format($l['stok'], 0, ',', '.') }} / min {{ number_format($l['minimal'], 0, ',', '.') }}
                            </span>
                        </div>
                        <div class="relative h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div class="absolute inset-y-0 left-0 rounded-full transition-all duration-500
                                {{ $l['status'] === 'menipis' ? 'bg-rose-500' : ($l['status'] === 'waspada' ? 'bg-amber-500' : 'bg-emerald-500') }}"
                                style="width: {{ $l['persentase'] }}%;"></div>
                            <span class="absolute inset-y-0 border-l-2 border-dashed border-slate-400" style="left: 33.33%;" title="Batas minimal"></span>
                        </div>
                    </div>
                @empty
                    <p class="text-sm text-slate-400 text-center py-6">Belum ada produk aktif.</p>
                @endforelse
                <p class="text-[11px] text-slate-400">Garis putus-putus = batas minimal (1/3 panjang batang). Batang merah perlu segera dicatat stok masuknya.</p>
            </div>
        </div>
    </div>

    <!-- Area Bawah: 2 kolom sejajar -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <!-- Kolom Kiri: Pemasukan vs Pengeluaran + Ringkasan Transaksi -->
        <div class="space-y-6">
            <!-- Card Pemasukan vs Pengeluaran -->
            <div class="section-card">
                <div class="section-header">
                    <div>
                        <h2 class="section-title">Pemasukan vs Pengeluaran</h2>
                        <p class="section-subtitle">6 Bulan terakhir · Rp / bulan</p>
                    </div>
                    <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">6 Bulan</span>
                </div>
                <div class="p-5 sm:p-6">
                    <div class="flex items-end gap-3 h-[180px] pb-4 border-b border-slate-100">
                        @php
                            $max = max(array_merge($pemasukan, $pengeluaran, [1]));
                            $tinggi = 180;
                        @endphp
                        @for ($i = 0; $i < count($bulanLabel); $i++)
                            @php
                                $p = max(4, (int) round($pemasukan[$i] / $max * $tinggi));
                                $k = max(4, (int) round($pengeluaran[$i] / $max * $tinggi));
                            @endphp
                            <div class="flex-1 flex flex-col items-center justify-end h-full">
                                <div class="chart-bar bg-emerald-500 hover:bg-emerald-600 transition-all duration-300" style="height: {{ $p }}px;" title="Pemasukan {{ $bulanLabel[$i] }}: Rp {{ number_format($pemasukan[$i],0,',','.') }}"></div>
                                <div class="chart-bar bg-rose-500 hover:bg-rose-600 ml-1 transition-all duration-300" style="height: {{ $k }}px;" title="Pengeluaran {{ $bulanLabel[$i] }}: Rp {{ number_format($pengeluaran[$i],0,',','.') }}"></div>
                                <span class="text-[11px] text-slate-500 mt-2 font-medium">{{ $bulanLabel[$i] }}</span>
                            </div>
                        @endfor
                    </div>
                    <div class="flex justify-center gap-6 mt-3 text-[11px] text-slate-600 font-medium">
                        <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> Pemasukan</span>
                        <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-rose-500"></span> Pengeluaran</span>
                    </div>
                </div>
            </div>

            <!-- Tabel Ringkasan Transaksi -->
            <div class="section-card">
                <div class="section-header">
                    <div>
                        <h2 class="section-title">Ringkasan Transaksi</h2>
                        <p class="section-subtitle">Pemasukan dan pengeluaran hari ini</p>
                    </div>
                </div>
                <div class="table-wrap p-0">
                    <table>
                        <thead>
                            <tr>
                                <th class="w-1/2">Jenis Transaksi</th>
                                <th class="w-1/2 text-right">Nominal</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td class="text-slate-700">Pemasukan Hari Ini</td>
                                <td class="text-right font-semibold text-slate-800 tabular-nums text-emerald-600">Rp {{ number_format($statistik['pemasukanHariIni'], 0, ',', '.') }}</td>
                            </tr>
                            <tr>
                                <td class="text-slate-700">Pengeluaran Hari Ini</td>
                                <td class="text-right font-semibold text-slate-800 tabular-nums text-rose-700">Rp {{ number_format($statistik['pengeluaranHariIni'], 0, ',', '.') }}</td>
                            </tr>
                            <tr class="bg-slate-50">
                                <td class="font-bold text-slate-900">Saldo Saat Ini</td>
                                <td class="text-right font-bold text-slate-800 tabular-nums {{ $statistik['saldo'] >= 0 ? 'text-emerald-700' : 'text-rose-700' }}">Rp {{ number_format($statistik['saldo'], 0, ',', '.') }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <!-- Kolom Kanan: Pesanan Terbaru -->
        <div class="table-card">
            <div class="section-header">
                <div>
                    <h2 class="section-title">Pesanan Terbaru</h2>
                    <p class="section-subtitle">Orderan terbaru pelanggan</p>
                </div>
                <a href="{{ route('pesanan.index') }}"
                    class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                    Kelola Semua →
                </a>
            </div>
            <div class="table-wrap p-4 overflow-x-auto">
                <table class="min-w-full">
                    <thead>
                        <tr>
                            <th class="w-1/3">Nomor Pesanan</th>
                            <th class="w-1/3">Pelanggan</th>
                            <th class="w-1/6 text-right">Total</th>
                            <th class="w-1/6">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($pesananTerbaru as $p)
                            <tr>
                                <td class="font-semibold text-slate-800">{{ $p->nomor_pesanan }}</td>
                                <td class="text-slate-700">{{ $p->pelanggan->name ?? $p->pelanggan->nama }} <span class="text-xs text-slate-400 block">{{ $p->jenis_pesanan }}</span></td>
                                <td class="text-right font-semibold text-slate-800 tabular-nums">Rp {{ number_format($p->total, 0, ',', '.') }}</td>
                                <td>
                                    <span class="status-badge
                                        {{ $p->status === 'selesai' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : ($p->status === 'diproses' ? 'border-blue-100 bg-blue-50 text-blue-700' : ($p->status === 'dibatalkan' ? 'border-red-100 bg-red-50 text-red-700' : ($p->status === 'dalam_perjalanan' ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-amber-100 bg-amber-50 text-amber-700'))) }}">
                                        {{ \App\Models\Pesanan::LABEL_STATUS[$p->status] ?? ucfirst($p->status) }}
                                    </span>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="4" class="text-center py-8 text-slate-400 text-sm">Belum ada pesanan terbaru.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <div id="ai-output" class="hidden mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"></div>
@endsection

@push('scripts')
<script>
document.getElementById('btn-ringkasan')?.addEventListener('click', async function () {
    const button = this;
    const box = document.getElementById('hasil-ringkasan');

    const original = button.innerHTML;
    button.innerHTML = '<svg class="w-4 h-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Memuat…';
    button.disabled = true;
    box.classList.add('hidden');

    try {
        const data = await fetch('{{ route('ai.ringkasan-dashboard') }}', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': '{{ csrf_token() }}',
                'X-Requested-With': 'XMLHttpRequest'
            }
        });
        const json = await data.json();
        if (!data.ok) throw new Error(json.message || 'Gagal memuat ringkasan');

        box.innerHTML = json.text || json.reply || '';
        box.classList.remove('hidden');
    } catch (error) {
        box.innerHTML = '<p class="text-red-600 text-sm">Gagal memuat ringkasan. Coba lagi nanti.</p>';
        box.classList.remove('hidden');
    } finally {
        button.innerHTML = original;
        button.disabled = false;
    }
});
</script>
@endpush
