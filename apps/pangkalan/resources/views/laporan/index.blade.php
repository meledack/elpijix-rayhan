@extends('layouts.app')

@section('title', '- Laporan Keuangan')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Laporan Keuangan</h2>
            <p class="text-sm text-gray-500">Laporan pemasukan dan pengeluaran per rentang tanggal</p>
        </div>
        <a href="{{ route('laporan.index') }}" class="hidden"></a>
    </div>

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <form method="GET" class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <input name="dari" type="date" value="{{ $dari }}" class="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                <input name="sampai" type="date" value="{{ $sampai }}" class="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium">Tampilkan</button>
            </form>
        </div>

        <div class="p-4 bg-gray-50 border-b grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="p-3 rounded-lg bg-white border">
                <p class="text-xs text-green-600 font-semibold uppercase mb-1">Total Pemasukan</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['pemasukan'], 0, ',', '.') }}</p>
            </div>
            <div class="p-3 rounded-lg bg-white border">
                <p class="text-xs text-red-600 font-semibold uppercase mb-1">Total Pengeluaran</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['pengeluaran'], 0, ',', '.') }}</p>
            </div>
            <div class="p-3 rounded-lg bg-white border {{ $ringkasan['saldo'] >= 0 ? 'border-emerald-100' : 'border-red-100' }}">
                <p class="text-xs {{ $ringkasan['saldo'] >= 0 ? 'text-emerald-600' : 'text-red-600' }} font-semibold uppercase mb-1">Saldo Bersih</p>
                <p class="text-lg font-bold text-gray-900">Rp {{ number_format($ringkasan['saldo'], 0, ',', '.') }}</p>
            </div>
        </div>

        <div class="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-900 text-white border-b">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <div class="flex items-center gap-2 mb-1">
                        <span class="text-[10px] font-bold uppercase tracking-wider bg-white/10 px-2 py-0.5 rounded-full">AI Financial Insight</span>
                        <span class="text-[10px] text-emerald-200">Gemini · key khusus laporan</span>
                    </div>
                    <h3 class="text-lg font-bold">Analisis Laporan dengan AI</h3>
                    <p class="text-sm text-slate-200 mt-1">Dapatkan ringkasan arus kas, kategori terbesar, dan saran untuk periode {{ \Carbon\Carbon::parse($dari)->format('d M Y') }} – {{ \Carbon\Carbon::parse($sampai)->format('d M Y') }}.</p>
                </div>
                <button type="button" id="btn-analisis-laporan" data-dari="{{ $dari }}" data-sampai="{{ $sampai }}"
                    class="shrink-0 bg-emerald-500 hover:bg-emerald-400 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition shadow-sm">
                    ✨ Analisis Laporan
                </button>
            </div>
            <div id="hasil-analisis-laporan" class="hidden mt-4 rounded-xl bg-white/10 border border-white/15 p-4 text-sm leading-relaxed whitespace-pre-wrap"></div>
        </div>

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
                        </tr>
                    @empty
                        <tr><td colspan="7" class="px-4 py-6 text-center text-gray-500">Tidak ada transaksi dalam rentang tanggal ini.</td></tr>
                    @endforelse
                </tbody>
                <tfoot>
                    <tr class="bg-gray-50 font-bold">
                        <td colspan="4" class="px-4 py-3 text-right text-gray-800">Total Keseluruhan</td>
                        <td class="px-4 py-3 text-right font-mono text-gray-900">
                            Rp {{ number_format($ringkasan['pemasukan'] - $ringkasan['pengeluaran'], 0, ',', '.') }}
                        </td>
                        <td colspan="2"></td>
                    </tr>
                </tfoot>
            </table>
        </div>
        {{ $transaksis->links() }}
    </div>
</div>
@endsection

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
</script>
@endpush
