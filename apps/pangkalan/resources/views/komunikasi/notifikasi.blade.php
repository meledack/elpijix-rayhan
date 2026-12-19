@extends('layouts.app')

@push('styles')
<style>
    .notif-unread { border-left: 4px solid #10b981; background: #f0fdf4; }
</style>
@endpush

@section('title', '- Notifikasi')

@section('content')
<div class="max-w-7xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-6">
        <div>
            <h2 class="text-xl font-bold text-gray-800">Notifikasi</h2>
            <p class="text-sm text-gray-500">Pesan sistem, update pesanan, dan info dari petugas E-LPG Rayhan.</p>
        </div>
        <form method="POST" action="{{ route('notifikasi.readAll') }}" class="hidden" id="form-baca-semua">@csrf</form>
        <a href="{{ $isStaf ? route('dashboard') : route('pesanan.saya.index') }}"
            class="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 hover:text-emerald-700">
            ← Kembali
        </a>
    </div>

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="p-4 border-b border-gray-100 flex items-center justify-between">
            <span class="text-sm font-bold text-gray-800 uppercase tracking-wider">Semua Notifikasi</span>
            <div class="flex items-center gap-2">
                <button type="button" onclick="bacaSemua()"
                    class="text-xs font-semibold text-emerald-600 hover:text-emerald-700">Tandai semua dibaca</button>
            </div>
        </div>

        <div class="divide-y divide-gray-50">
            @forelse ($notifikasi as $n)
                <a href="{{ $n->tindakan_url ?? route('komunikasi.index') }}"
                   class="block p-4 hover:bg-gray-50 transition {{ $n->dibaca ? '' : 'notif-unread border-l-4 border-l-emerald-500' }} group">
                    <div class="flex justify-between items-start gap-3">
                        <div class="flex-1">
                            <div class="flex items-center gap-2 mb-1">
                                <span class="text-[10px] font-bold uppercase tracking-wide
                                    {{ $n->jenis === 'pesanan' ? 'text-blue-600 bg-blue-50' : ($n->jenis === 'whatsapp' ? 'text-emerald-600 bg-emerald-50' : ($n->jenis === 'stok' ? 'text-amber-600 bg-amber-50' : 'text-gray-500 bg-gray-50')) }} px-2 py-0.5 rounded">
                                    {{ $n->jenis }}
                                </span>
                                @if (! $n->dibaca)
                                    <span class="text-[10px] font-bold text-emerald-500">baru</span>
                                @endif
                            </div>
                            <h3 class="text-sm font-semibold text-gray-800">{{ $n->judul }}</h3>
                            <p class="text-sm text-gray-600 mt-0.5 line-clamp-2">{{ $n->isi }}</p>
                            <div class="text-[10px] text-gray-400 mt-2 flex items-center gap-2">
                                <span class="text-gray-400">{{ \Illuminate\Support\Carbon::parse($n->created_at)->diffForHumans() }}</span>
                                @if ($n->dibaca)
                                    <span class="text-[9px] text-gray-400">· dibaca</span>
                                @endif
                            </div>
                        </div>
                        <div class="shrink-0">
                            @if (! $n->dibaca)
                                <button type="button" onclick="tandaiBaca({{ $n->id }}, event)"
                                    class="w-6 h-6 rounded-full text-emerald-500 hover:text-emerald-600 flex items-center justify-center text-xs">✓</button>
                            @else
                                <span class="w-6 h-6 rounded-full text-[9px] text-green-400 flex items-center justify-center border border-green-200">✓</span>
                            @endif
                        </div>
                    </div>
                </a>
            @empty
                <div class="p-8 text-center">
                    <p class="text-gray-500">Tidak ada notifikasi.</p>
                </div>
            @endforelse
        </div>
    </div>
</div>
@endsection

@push('scripts')
<script>
async function tandaiBaca(id, ev) {
    ev.stopPropagation();
    try {
        await fetch('{{ route('notifikasi.read', 0) }}'.replace('/0', '/' + id), {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': '{{ csrf_token() }}' },
        });
        const el = ev.currentTarget.closest('a');
        if (!el) return;
        el.classList.remove('border-l-emerald-500', 'notif-unread', 'bg-green-50');
        const label = el.querySelector('[class*="text-emerald-500"], [class*="text-green-400"]');
        if (label) label.classList.replace('text-emerald-500', 'text-green-400');
        const lastSpan = el.querySelector('span:last-child');
        if (lastSpan) lastSpan.textContent = 'dibaca';
        const badge = el.querySelector('.text-emerald-500');
        if (badge) badge.remove();
    } catch (e) { /* diam */ }
}

async function bacaSemua() {
    try {
        await fetch('{{ route('notifikasi.readAll') }}', {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': '{{ csrf_token() }}' },
        });
        location.reload();
    } catch (e) { /* diam */ }
}
</script>
@endpush
