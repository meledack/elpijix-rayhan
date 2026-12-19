@extends('layouts.app')

@section('title', '- Pengajuan Stok')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pengajuan Stok Gas</h2>
            <p class="text-sm text-gray-500">Ajukan pengisian ulang stok ke distributor</p>
        </div>
        <a href="{{ route('pengajuan_stok.create') }}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
            + Ajukan Stok Baru
        </a>
    </div>

    <div class="bg-gradient-to-r from-sky-900 via-cyan-900 to-emerald-800 rounded-xl shadow-sm p-5 mb-6 text-white">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
                <div class="flex items-center gap-2 mb-1">
                    <span class="text-[10px] font-bold uppercase tracking-wider bg-white/10 px-2 py-0.5 rounded-full">AI Stock Planner</span>
                    <span class="text-[10px] text-cyan-200">Gemini · key khusus stok</span>
                </div>
                <h3 class="text-lg font-bold">Rekomendasi Pengajuan Stok</h3>
                <p class="text-sm text-cyan-50 mt-1">AI menghitung prioritas restock dari stok, penjualan 30 hari, dan pengajuan yang masih menunggu.</p>
            </div>
            <button type="button" id="btn-rekomendasi-stok"
                class="shrink-0 bg-white text-cyan-900 hover:bg-cyan-50 px-5 py-2.5 rounded-lg font-semibold text-sm transition shadow-sm">
                ✨ Buat Rekomendasi
            </button>
        </div>
        <div id="hasil-rekomendasi-stok" class="hidden mt-4 rounded-xl bg-white/10 border border-white/15 p-4 text-sm leading-relaxed whitespace-pre-wrap"></div>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-4">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-4">{{ session('gagal') }}</div>
    @endif

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b">
            <form method="GET" class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <input name="q" value="{{ $q }}" placeholder="Cari nomor pengajuan..." class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                <select name="status" class="pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    <option value="">Semua Status</option>
                    <option value="menunggu" {{ $status === 'menunggu' ? 'selected' : '' }}>Menunggu</option>
                    <option value="disetujui" {{ $status === 'disetujui' ? 'selected' : '' }}>Disetujui</option>
                    <option value="ditolak" {{ $status === 'ditolak' ? 'selected' : '' }}>Ditolak</option>
                </select>
                <button class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium">Filter</button>
            </form>
        </div>
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">No. Pengajuan</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Tanggal</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600">Diajukan Oleh</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-right">Total</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Status</th>
                        <th class="px-4 py-3 border-b text-sm font-semibold text-gray-600 text-center">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    @forelse ($pengajuans as $p)
                        <tr>
                            <td class="px-4 py-3 text-sm font-medium text-gray-800">{{ $p->nomor_pengajuan }}</td>
                            <td class="px-4 py-3 text-sm text-center text-gray-700">{{ \Carbon\Carbon::parse($p->tanggal)->format('d M Y') }}</td>
                            <td class="px-4 py-3 text-sm text-gray-700">{{ optional($p->kasir)->name }}</td>
                            <td class="px-4 py-3 text-sm text-right font-mono text-gray-700">Rp {{ number_format($p->total, 0, ',', '.') }}</td>
                            <td class="px-4 py-3 text-center">
                                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                                    {{ $p->status === 'disetujui' ? 'bg-green-100 text-green-700' : ($p->status === 'ditolak' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700') }}">
                                    {{ ucfirst($p->status) }}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-center">
                                <a href="{{ route('pengajuan_stok.show', $p) }}" class="text-emerald-600 hover:text-emerald-800 text-sm">Detail</a>
                                @if ($p->status === 'menunggu')
                                    <form action="{{ route('pengajuan_stok.destroy', $p) }}" method="POST" class="inline">
                                        @csrf @method('DELETE')
                                        <button type="submit" class="text-red-600 hover:text-red-800 text-sm ml-2" onclick="return confirm('Hapus pengajuan ini?')">Hapus</button>
                                    </form>
                                @endif
                            </td>
                        </tr>
                    @empty
                        <tr><td colspan="6" class="px-4 py-6 text-center text-gray-500">Tidak ada pengajuan stok.</td></tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        {{ $pengajuans->links() }}
    </div>
</div>
@endsection

@push('scripts')
<script>
document.getElementById('btn-rekomendasi-stok')?.addEventListener('click', async function () {
    const button = this;
    const box = document.getElementById('hasil-rekomendasi-stok');

    GasAI.setBusy(button, true, 'Menghitung stok…');
    box.classList.add('hidden');

    try {
        const data = await GasAI.post('{{ route('ai.rekomendasi-stok') }}');
        box.innerHTML = GasAI.format(data.text);
        box.classList.remove('hidden');
        GasAI.toast('Rekomendasi stok siap.');
    } catch (error) {
        GasAI.toast(error.message, 'error');
    } finally {
        GasAI.setBusy(button, false);
    }
});
</script>
@endpush
