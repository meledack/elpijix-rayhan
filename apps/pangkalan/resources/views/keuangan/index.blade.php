@extends('layouts.app')

@section('title', '- Keuangan & Laporan')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 no-print">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Keuangan &amp; Laporan</h2>
            <p class="text-sm text-gray-500">Pembukuan dan laporan dalam satu modul — pemasukan/pengeluaran tercatat otomatis dari pesanan, stok masuk, dan pengajuan stok.</p>
        </div>
        <div class="flex flex-wrap gap-2">
            <button type="button" onclick="document.getElementById('modalTransaksi').classList.remove('hidden')"
                    class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                + Catat Transaksi
            </button>
            <a href="{{ route('keuangan.export', ['dari' => $dari, 'sampai' => $sampai, 'q' => $q, 'jenis' => $jenis]) }}"
               class="inline-flex items-center gap-1.5 bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-700 px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                <x-icon name="download" class="w-4 h-4" />
                Unduh CSV
            </a>
            <button type="button" onclick="window.print()"
                    class="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                🖨️ Cetak / Export PDF
            </button>
        </div>
    </div>

    {{-- Kop cetak (hanya tampil saat print) --}}
    <div class="hidden print:block mb-4">
        <h1 class="text-xl font-bold">{{ config('app.name') }} — Laporan Keuangan</h1>
        <p class="text-sm text-gray-600">Periode {{ \Carbon\Carbon::parse($dari)->format('d M Y') }} s/d {{ \Carbon\Carbon::parse($sampai)->format('d M Y') }}
            · Dicetak {{ now()->format('d M Y H:i') }} oleh {{ auth()->user()->name }}</p>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6 no-print">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-6 no-print">{{ session('gagal') }}</div>
    @endif

    {{-- Filter --}}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6 p-4 no-print">
        <form method="GET" action="{{ route('keuangan.index') }}" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div class="lg:col-span-1">
                <label class="block text-xs font-semibold text-gray-500 uppercase mb-1">Cari</label>
                <input name="q" value="{{ $q }}" placeholder="Nomor, kategori, keterangan..."
                       class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm">
            </div>
            <div>
                <label class="block text-xs font-semibold text-gray-500 uppercase mb-1">Jenis</label>
                <select name="jenis" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white text-sm">
                    <option value="">Semua Jenis</option>
                    <option value="pemasukan" {{ $jenis === 'pemasukan' ? 'selected' : '' }}>Pemasukan</option>
                    <option value="pengeluaran" {{ $jenis === 'pengeluaran' ? 'selected' : '' }}>Pengeluaran</option>
                </select>
            </div>
            <div>
                <label class="block text-xs font-semibold text-gray-500 uppercase mb-1">Dari Tanggal</label>
                <input name="dari" type="date" value="{{ $dari }}"
                       class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white text-sm">
            </div>
            <div>
                <label class="block text-xs font-semibold text-gray-500 uppercase mb-1">Sampai Tanggal</label>
                <input name="sampai" type="date" value="{{ $sampai }}"
                       class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white text-sm">
            </div>
            <div class="flex gap-2">
                <button class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition">Filter</button>
                <a href="{{ route('keuangan.index') }}" class="px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50">Reset</a>
            </div>
        </form>
    </div>

    {{-- 3 kartu ringkasan --}}
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-l-emerald-500">
            <div class="flex items-center justify-between">
                <p class="text-xs font-bold uppercase tracking-wide text-emerald-600">Total Pemasukan</p>
                <span class="text-xl">📈</span>
            </div>
            <p class="text-xl font-bold text-gray-900 font-mono mt-1 whitespace-nowrap">Rp {{ number_format($ringkasan['pemasukan'], 0, ',', '.') }}</p>
            <p class="text-xs text-gray-400 mt-1">Periode {{ \Carbon\Carbon::parse($dari)->format('d M Y') }} – {{ \Carbon\Carbon::parse($sampai)->format('d M Y') }}</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-l-red-500">
            <div class="flex items-center justify-between">
                <p class="text-xs font-bold uppercase tracking-wide text-red-600">Total Pengeluaran</p>
                <span class="text-xl">📉</span>
            </div>
            <p class="text-xl font-bold text-gray-900 font-mono mt-1 whitespace-nowrap">Rp {{ number_format($ringkasan['pengeluaran'], 0, ',', '.') }}</p>
            <p class="text-xs text-gray-400 mt-1">Kulakan, operasional &amp; pengajuan stok</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 {{ $ringkasan['saldo'] >= 0 ? 'border-l-emerald-600' : 'border-l-red-600' }}">
            <div class="flex items-center justify-between">
                <p class="text-xs font-bold uppercase tracking-wide {{ $ringkasan['saldo'] >= 0 ? 'text-emerald-700' : 'text-red-600' }}">Saldo Bersih</p>
                <span class="text-xl">💰</span>
            </div>
            <p class="text-xl font-bold {{ $ringkasan['saldo'] >= 0 ? 'text-emerald-700' : 'text-red-600' }} font-mono mt-1 whitespace-nowrap">Rp {{ number_format($ringkasan['saldo'], 0, ',', '.') }}</p>
            <p class="text-xs text-gray-400 mt-1">Pemasukan − Pengeluaran</p>
        </div>
    </div>

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {{-- AI Financial Insight --}}
        <div class="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-900 text-white border-b no-print">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <div class="flex items-center gap-2 mb-1">
                        <span class="text-[10px] font-bold uppercase tracking-wider bg-white/10 px-2 py-0.5 rounded-full">AI Financial Insight</span>
                        <span class="text-[10px] text-emerald-200">Gemini · key khusus laporan</span>
                    </div>
                    <h3 class="text-lg font-bold">Analisis Laporan dengan AI</h3>
                    <p class="text-sm text-slate-200 mt-1">Ringkasan arus kas, kategori terbesar, dan saran untuk periode {{ \Carbon\Carbon::parse($dari)->format('d M Y') }} – {{ \Carbon\Carbon::parse($sampai)->format('d M Y') }}.</p>
                </div>
                <button type="button" id="btn-analisis-laporan" data-dari="{{ $dari }}" data-sampai="{{ $sampai }}"
                    class="shrink-0 bg-emerald-500 hover:bg-emerald-400 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition shadow-sm">
                    ✨ Analisis Laporan
                </button>
            </div>
            <div id="hasil-analisis-laporan" class="hidden mt-4 rounded-xl bg-white/10 border border-white/15 p-4 text-sm leading-relaxed whitespace-pre-wrap"></div>
        </div>

        {{-- Tabel mutasi --}}
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">No. Transaksi</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Tanggal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Jenis</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Kategori</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Nominal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Keterangan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Dicatat Oleh</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center no-print">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($transaksis as $t)
                        <tr>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $t->nomor_transaksi }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ \Carbon\Carbon::parse($t->tanggal)->format('d M Y') }}</td>
                            <td class="px-4 py-3 text-sm text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $t->jenis === 'pemasukan' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700' }}">
                                    {{ $t->jenis === 'pemasukan' ? 'Masuk' : 'Keluar' }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ $t->kategori }}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700 {{ $t->jenis === 'pemasukan' ? 'text-green-600' : 'text-red-600' }}">
                                {{ $t->jenis === 'pemasukan' ? '+' : '-' }} Rp {{ number_format($t->nominal, 0, ',', '.') }}
                            </td>
                            <td class="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">{{ $t->keterangan }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ optional($t->kasir)->name }}</td>
                            <td class="px-4 py-3 text-center no-print">
                                @if ($t->isOtomatis())
                                    <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 bg-slate-100 px-2 py-1 rounded"
                                          title="Transaksi ini dibuat otomatis dari pesanan atau stok masuk sehingga tidak bisa diubah/dihapus manual.">
                                        <x-icon name="lock" class="w-3 h-3" /> Otomatis
                                    </span>
                                @else
                                    <a href="{{ route('transaksi.edit', $t) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Ubah</a>
                                    <form action="{{ route('keuangan.destroy', $t) }}" method="POST" class="inline">
                                        @csrf @method('DELETE')
                                        <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Yakin ingin menghapus transaksi ini?')">Hapus</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="8" class="px-4 py-6 text-center text-gray-500">Tidak ada transaksi pada periode ini.</td></tr>
                    @endforelse
                </tbody>
                @if ($transaksis->total() > 0)
                <tfoot>
                    <tr class="bg-gray-50 font-bold">
                        <td colspan="4" class="px-4 py-3 text-right text-gray-800">Saldo Bersih Periode Ini</td>
                        <td class="px-4 py-3 text-right font-mono text-gray-900">Rp {{ number_format($ringkasan['saldo'], 0, ',', '.') }}</td>
                        <td colspan="3"></td>
                    </tr>
                </tfoot>
                @endif
            </table>
        </div>
        <div class="no-print">{{ $transaksis->links() }}</div>
    </div>
</div>

{{-- Modal input transaksi manual --}}
<div id="modalTransaksi" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
    <div class="fixed inset-0 bg-black/40" onclick="document.getElementById('modalTransaksi').classList.add('hidden')"></div>
    <div class="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 z-10">
        <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-bold text-gray-800">Catat Transaksi Manual</h3>
            <button type="button" onclick="document.getElementById('modalTransaksi').classList.add('hidden')" class="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        <p class="text-xs text-gray-500 mb-4">Contoh: uang bensin kurir, beli plastik/segel, operasional lain.</p>

        <form method="POST" action="{{ route('keuangan.store') }}" class="space-y-4">
            @csrf
            <input type="hidden" name="dari" value="{{ $dari }}">
            <input type="hidden" name="sampai" value="{{ $sampai }}">
            <input type="hidden" name="jenis_filter" value="{{ $jenis }}">

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
                <input type="date" name="tanggal" value="{{ old('tanggal', now()->toDateString()) }}" required
                       class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Jenis</label>
                    <select name="jenis" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                        <option value="pengeluaran" {{ old('jenis') === 'pengeluaran' ? 'selected' : '' }}>Pengeluaran</option>
                        <option value="pemasukan" {{ old('jenis') === 'pemasukan' ? 'selected' : '' }}>Pemasukan</option>
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                    <select name="kategori" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                        @foreach (['Operasional', 'Kulakan Stok', 'Penjualan Gas', 'Lainnya'] as $kat)
                            <option value="{{ $kat }}" {{ old('kategori', 'Operasional') === $kat ? 'selected' : '' }}>{{ $kat }}</option>
                        @endforeach
                    </select>
                </div>
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
                <input type="number" name="nominal" value="{{ old('nominal') }}" min="1" required placeholder="50000"
                       class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-mono">
            </div>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Keterangan</label>
                <textarea name="keterangan" rows="2" placeholder="mis. Bensin kurir antar 5 tabung"
                          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">{{ old('keterangan') }}</textarea>
            </div>

            @if ($errors->any())
                <div class="alert-error p-2 rounded text-sm">
                    <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
                </div>
            @endif

            <div class="flex justify-end gap-2 pt-2">
                <button type="button" onclick="document.getElementById('modalTransaksi').classList.add('hidden')"
                        class="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Batal</button>
                <button type="submit" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold shadow-sm">Simpan</button>
            </div>
        </form>
    </div>
</div>
@endsection

@push('styles')
<style>
    /* Tampilan cetak / export PDF (Ctrl+P → Save as PDF) */
    @media print {
        nav, aside, #sidebar-backdrop, .no-print, form button, a.btn { display: none !important; }
        main { margin: 0 !important; padding: 0 !important; }
        body { background: #fff !important; }
        .print\:block { display: block !important; }
        table { font-size: 11px; }
        th, td { padding: 6px 8px !important; }
        a[href]:after { content: none !important; }
    }
</style>
@endpush

@push('scripts')
<script>
document.getElementById('btn-analisis-laporan')?.addEventListener('click', async function () {
    const button = this;
    const box = document.getElementById('hasil-analisis-laporan');

    GasAI.setBusy(button, true, 'Menganalisis…');
    box.classList.add('hidden');

    try {
        const data = await GasAI.post('{{ route('ai.analisis-laporan') }}', {
            dari: button.dataset.dari,
            sampai: button.dataset.sampai,
        });

        box.innerHTML = GasAI.format(data.text);
        box.classList.remove('hidden');
        GasAI.toast('Analisis laporan siap.');
    } catch (error) {
        GasAI.toast(error.message, 'error');
    } finally {
        GasAI.setBusy(button, false);
    }
});

// Modal input manual: bila ada error validasi, buka otomatis
@if ($errors->any())
    document.getElementById('modalTransaksi').classList.remove('hidden');
@endif
</script>
@endpush
