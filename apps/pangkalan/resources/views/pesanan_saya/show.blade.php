@extends('layouts.app')

@push('styles')
<style type="text/tailwindcss">
    .page-header {
        @apply mb-8;
    }
    .page-title {
        @apply text-2xl font-semibold text-slate-900 tracking-tight;
    }
    .page-subtitle {
        @apply text-sm text-slate-500 mt-1;
    }

    /* Section cards */
    .section-card {
        @apply bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm;
    }
    .section-header {
        @apply px-6 py-4 border-b border-slate-50 flex items-center justify-between;
    }
    .section-title {
        @apply text-lg font-semibold text-slate-900 tracking-tight;
    }
    .section-subtitle {
        @apply text-xs text-slate-400 font-medium;
    }

    /* Status stepper */
    .stepper-line {
        @apply absolute inset-y-0 left-[14px] w-0.5 h-full;
    }
    .stepper-dot {
        @apply w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm;
    }
    .stepper-label {
        @apply text-[10px] mt-1.5 text-center w-16 leading-tight font-medium;
    }
    .stepper-connector {
        @apply absolute right-[-22px] top-1/2 -translate-y-1/2 w-0.5 h-full;
    }

    /* Info grid */
    .info-card {
        @apply bg-white border border-slate-200 rounded-xl p-6 shadow-sm;
    }
    .info-label {
        @apply text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5;
    }
    .info-value {
        @apply text-sm font-semibold text-slate-900;
    }

    /* Status badge */
    .status-badge {
        @apply inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border;
    }

    /* Table */
    .table-wrap {
        @apply overflow-x-auto;
    }
    table {
        @apply w-full text-left border-collapse;
    }
    th {
        @apply px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-50 border-b border-slate-200;
    }
    td {
        @apply px-6 py-4 border-b border-slate-50 text-sm text-slate-700;
    }
    tr:last-child td {
        @apply border-b-0;
    }

    /* Info boxes */
    .info-box {
        @apply p-4 rounded-xl border;
    }
    .info-box.green { @apply bg-emerald-50 border-emerald-100; }
    .info-box.green .title { @apply text-emerald-800 font-medium; }
    .info-box.green .text { @apply text-emerald-700; }
    .info-box.blue { @apply bg-blue-50 border-blue-100; }
    .info-box.blue .title { @apply text-blue-800 font-medium; }
    .info-box.blue .text { @apply text-blue-700; }
    .info-box.gray { @apply bg-gray-50 border-gray-100; }
    .info-box.gray .title { @apply text-gray-800 font-medium; }
    .info-box.gray .text { @apply text-gray-700; }

    /* Buttons */
    .btn-cancel {
        @apply inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 hover:border-red-300 transition-colors duration-150;
    }
    .btn-order {
        @apply inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-emerald-600 bg-white border border-emerald-200 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-colors duration-150;
    }
</style>
@endpush

@section('title', '- Detail Pesanan Saya')

@section('content')
    <!-- Page Header -->
    <div class="page-header flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
            <h1 class="page-title">Detail Pesanan</h1>
            <p class="page-subtitle">{{ $pesanan->nomor_pesanan }}</p>
        </div>
        <a href="{{ route('pesanan.saya.struk', $pesanan) }}" target="_blank" rel="noopener"
           class="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors">
            🖨️ Cetak Struk
        </a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6 bg-emerald-50 border border-emerald-100">
            {{ session('sukses') }}
        </div>
    @endif

    <!-- Status Stepper -->
    <div class="section-card mb-8">
        <div class="section-header">
            <div>
                <h2 class="section-title">Status Pesanan</h2>
            </div>
            <span class="status-badge
                {{ $pesanan->status === 'selesai' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : ($pesanan->status === 'diproses' ? 'border-blue-100 bg-blue-50 text-blue-700' : ($pesanan->status === 'dibatalkan' ? 'border-red-100 bg-red-50 text-red-700' : ($pesanan->status === 'dalam_perjalanan' ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-amber-100 bg-amber-50 text-amber-700'))) }}">
                {{ \App\Models\Pesanan::LABEL_STATUS[$pesanan->status] ?? ucfirst($pesanan->status) }}
            </span>
        </div>

        <div class="p-6">
            @php
                $tahapan = [
                    'menunggu_konfirmasi' => 'Menunggu Konfirmasi',
                    'diproses' => 'Diproses',
                    'dalam_perjalanan' => 'Dalam Perjalanan',
                    'selesai' => 'Selesai',
                ];
                $urutan = array_keys($tahapan);
                $posisi = array_search($pesanan->status, $urutan) ?? 0;
                $selesai = $pesanan->status === 'selesai';
                $batal = $pesanan->status === 'dibatalkan';
            @endphp

            <div class="relative flex items-center gap-4">
                {{-- Garis progres --}}
                @if ($posisi > 0)
                    <div class="stepper-line bg-gray-200 {{ $selesai ? 'bg-emerald-300' : '' }}"></div>
                @endif

                @foreach ($tahapan as $kode => $label)
                    @php $aktif = $kode === $pesanan->status; $lewat = array_search($kode, $urutan) < $posisi; @endphp
                    <div class="relative z-10 flex flex-col items-center">
                        <div class="stepper-dot
                            @if ($aktif) ring-2 ring-emerald-500 bg-emerald-600 text-white
                            @elseif ($lewat || $selesai) bg-emerald-100 text-emerald-700
                            @else bg-gray-100 text-gray-400 @endif">
                            <span class="text-xs font-bold">
                                @if ($aktif) {{ $posisi + 1 }} @elseif ($lewat || $selesai) ✓ @else {{ $posisi + 1 }} @endif
                            </span>
                        </div>
                        <p class="stepper-label
                            {{ $aktif ? 'text-emerald-700' : 'text-gray-500' }}">{{ $label }}</p>
                        @if ($kode !== 'selesai')
                            <div class="stepper-connector bg-gray-200 {{ $lewat || $selesai ? 'bg-emerald-300' : '' }}"></div>
                        @endif
                    </div>
                @endforeach
            </div>

            <p class="mt-4 text-sm {{ $batal ? 'text-red-600' : 'text-gray-600' }}">
                @if ($batal) Pesanan dibatalkan.
                @elseif ($pesanan->status === 'menunggu_konfirmasi') Menunggu konfirmasi dari petugas.
                @elseif ($pesanan->status === 'diproses') Pesanan sedang disiapkan oleh petugas.
                @elseif ($pesanan->status === 'dalam_perjalanan') Pesanan sedang diantar ke alamat Anda.
                @elseif ($selesai) Pesanan selesai. Terima kasih telah berbelanja di E-LPG Rayhan!
                @endif
            </p>

            @if ($pesanan->catatan_admin)
                <div class="mt-3 info-box green">
                    <p class="title mb-1">📝 Catatan Admin</p>
                    <p class="text">{{ $pesanan->catatan_admin }}</p>
                </div>
            @endif

            @if (! $batal && ! $selesai)
                <form action="{{ route('pesanan.saya.batalkan', $pesanan) }}" method="POST"
                      onsubmit="return confirm('Batalkan pesanan {{ $pesanan->nomor_pesanan }}?');" class="mt-6">
                    @csrf @method('DELETE')
                    <button type="submit" class="btn-cancel">
                        Batalkan Pesanan
                    </button>
                </form>
            @endif
        </div>
    </div>

    <!-- Info Grid -->
    <div class="grid grid-cols-1 sm:grid-cols-4 gap-5 mb-8">
        <div class="info-card">
            <p class="info-label">Tanggal</p>
            <p class="info-value">{{ \Carbon\Carbon::parse($pesanan->tanggal)->format('d M Y') }}</p>
        </div>
        <div class="info-card">
            <p class="info-label">Jenis</p>
            <p class="info-value">{{ $pesanan->jenis_pesanan === 'antar' ? 'Antar (COD)' : 'Ambil di Tempat' }}</p>
        </div>
        <div class="info-card">
            <p class="info-label">Total</p>
            <p class="info-value font-bold text-emerald-600 tabular-nums">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</p>
        </div>
        <div class="info-card">
            <p class="info-label">Pembayaran</p>
            <p class="info-value text-slate-700">{{ $pesanan->status === 'selesai' ? 'Lunas (COD)' : 'Bayar saat selesai' }}</p>
        </div>
    </div>

    @if ($pesanan->jenis_pesanan === 'antar' && $pesanan->alamat_pengiriman)
        <div class="info-box blue mb-8">
            <p class="title mb-1">📍 Alamat Pengiriman</p>
            <p class="text">{{ $pesanan->alamat_pengiriman }}</p>
        </div>
    @endif

    @if ($pesanan->catatan)
        <div class="info-box gray mb-8">
            <p class="title mb-1">📝 Catatan</p>
            <p class="text">{{ $pesanan->catatan }}</p>
        </div>
    @endif

    <!-- Item Table -->
    <div class="table-card mb-8">
        <div class="section-header">
            <div>
                <h2 class="section-title">Barang yang Dipesan</h2>
            </div>
        </div>
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th class="w-1/2">Produk</th>
                        <th class="w-1/6 text-center">Jumlah</th>
                        <th class="w-1/6 text-right">Harga Satuan</th>
                        <th class="w-1/6 text-right">Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($pesanan->detail as $d)
                        <tr>
                            <td class="text-slate-700">{{ $d->produk->nama_produk }}</td>
                            <td class="text-center font-mono text-gray-800">{{ $d->jumlah }}</td>
                            <td class="text-right font-mono text-gray-700">Rp {{ number_format($d->harga_satuan, 0, ',', '.') }}</td>
                            <td class="text-right font-bold text-gray-900 tabular-nums">Rp {{ number_format($d->subtotal, 0, ',', '.') }}</td>
                        </tr>
                    @endforeach
                    <tfoot>
                        <tr class="bg-slate-50">
                            <td colspan="3" class="px-6 py-4 text-right font-bold text-gray-900">Total</td>
                            <td class="px-6 py-4 text-right font-bold text-emerald-600 tabular-nums text-lg">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</td>
                        </tr>
                    </tfoot>
                </tbody>
            </table>
        </div>
    </div>

    <div class="mt-8 flex flex-col sm:flex-row justify-center gap-3">
        <a href="{{ route('pesan.index') }}" class="btn-order">
            + Pesan produk lain
        </a>
        <a href="https://wa.me/{{ config('app.wa_pemesanan.nomor') }}?text={{ rawurlencode('Halo E-LPG Rayhan, saya ingin bertanya tentang pesanan '.$pesanan->nomor_pesanan.'.') }}"
           target="_blank" rel="noopener"
           class="inline-flex items-center justify-center gap-2 bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors">
            Butuh bantuan? WhatsApp {{ config('app.wa_pemesanan.tampil') }}
        </a>
    </div>
@endsection