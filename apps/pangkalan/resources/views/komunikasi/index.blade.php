@extends('layouts.app')

@push('styles')
<style>
    .bubble-own { background: #10b981; color: #fff; }
    .bubble-other { background: #f1f5f9; color: #0f172a; }
    .scroll-msg { scroll-behavior: smooth; }
    .unread-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
</style>
@endpush

@section('title', '- Pesan & Notifikasi')

@section('content')
<div class="max-w-7xl mx-auto">
    <!-- Header -->
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-6">
        <div>
            <h2 class="text-xl font-bold text-gray-800">Pesan &amp; Notifikasi</h2>
            <p class="text-sm text-gray-500">
                {{ $isStaf ? 'Obrolan dengan pelanggan dan kirim info via WhatsApp.' : 'Obrolan dengan petugas E-LPG Rayhan.' }}
            </p>
        </div>
        <a href="{{ $isStaf ? route('dashboard') : route('pesanan.saya.index') }}"
            class="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 hover:text-emerald-700">
            ← Kembali
        </a>
    </div>

    @if ($isStaf)
        <div class="mb-4">
            <button type="button" onclick="document.getElementById('modalInfo').classList.remove('hidden')"
                class="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-sm transition">
                📲 Kirim Info via WhatsApp
            </button>
        </div>
    @endif

    @if (count($lawanMap) === 0)
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center">
            <p class="text-gray-500">{{ $isStaf ? 'Belum ada percakapan dengan pelanggan.' : 'Belum ada percakapan dengan petugas.' }}</p>
        </div>
    @else
        <div class="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[70vh]">
            <!-- Daftar percakapan -->
            <div class="lg:col-span-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col h-full">
                <div class="p-4 border-b border-gray-100">
                    <h3 class="text-sm font-bold text-gray-800 uppercase tracking-wider">
                        {{ $isStaf ? 'Pesan Pelanggan' : 'Pesan Petugas' }}
                    </h3>
                    <p class="text-xs text-gray-500 mt-1">{{ count($lawanMap) }} percakapan</p>
                </div>
                <div class="overflow-y-auto flex-1 p-2 space-y-2">
                    @foreach ($lawanMap as $idLawan => $data)
                        <button type="button"
                            onclick="pilihPercakapan({{ $idLawan }})"
                            class="w-full flex items-center gap-3 p-3 rounded-xl {{ $pilihan == $idLawan ? 'bg-emerald-50 border border-emerald-200' : 'border border-transparent hover:bg-gray-50' }} transition"
                            id="conv-{{ $idLawan }}">
                            <div class="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-xs flex-shrink-0">
                                {{ strtoupper(substr($data['user']->name ?? 'User', 0, 1)) }}
                            </div>
                            <div class="min-w-0 flex-1">
                                <div class="flex justify-between items-baseline">
                                    <span class="text-sm font-medium text-gray-800 truncate">{{ $data['user']->name }}</span>
                                    @if ($data['unread'] > 0)
                                        <span class="text-[10px] font-bold text-white bg-red-500 px-1.5 py-0.5 rounded-full">{{ $data['unread'] }}</span>
                                    @endif
                                </div>
                                <p class="text-xs text-gray-500 truncate mt-0.5">{{ \Illuminate\Support\Carbon::parse($data['terakhir'])->diffForHumans() }}</p>
                            </div>
                            <div class="unread-dot {{ $data['unread'] > 0 ? 'block' : 'hidden' }}"></div>
                        </button>
                    @endforeach
                </div>
            </div>

            <!-- Room chat -->
            <div class="lg:col-span-3 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col h-full {{ $selectedUser ? '' : 'hidden' }}" id="room-{{ $pilihan ?? 0 }}">
                <div class="p-4 border-b border-gray-100 flex items-center justify-between">
                    <div>
                        <h3 class="text-sm font-bold text-gray-800">{{ $selectedUser->name }}</h3>
                        <p class="text-xs text-gray-500">
                            {{ $selectedUser->isPetugas() ? 'Petugas E-LPG Rayhan' : 'Pelanggan' }}
                            · <span id="status-{{ $pilihan }}">●</span>
                            <span class="text-emerald-500" id="status-text-{{ $pilihan }}">Online</span>
                        </p>
                    </div>
                    <a href="{{ route('pesanan.index') }}" class="text-xs text-emerald-600 hover:underline">Lihat semua pesanan</a>
                </div>

                <div class="flex-1 overflow-y-auto p-4 space-y-3 scroll-msg" id="msg-list">
                    @forelse ($messages as $m)
                        <div class="flex {{ $m->user_id === auth()->id() ? 'justify-end' : 'justify-start' }} mb-1">
                            <div class="max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm
                                {{ $m->user_id === auth()->id() ? 'bubble-own rounded-br-md' : 'bubble-other rounded-bl-md border border-gray-200' }}">
                                <span class="whitespace-pre-wrap">{{ e($m->isi) }}</span>
                                <div class="text-[10px] {{ $m->user_id === auth()->id() ? 'text-green-200' : 'text-gray-400' }} mt-0.5 text-right {{ $m->user_id !== auth()->id() ? 'text-left' : '' }}">
                                    {{ \Illuminate\Support\Carbon::parse($m->created_at)->format('H:i') }}
                                    @if ($m->receiver_id === auth()->id() && $m->dibaca)
                                        <span class="text-[9px] text-green-400 ml-1">✓✓</span>
                                    @elseif ($m->receiver_id === auth()->id())
                                        <span class="text-[9px] text-gray-400 ml-1">✓</span>
                                    @endif
                                </div>
                            </div>
                        </div>
                    @empty
                        <div class="text-center text-gray-400 text-xs mt-10">Belum ada percakapan.</div>
                    @endforelse
                </div>

                <form id="form-chat" class="p-4 border-t border-gray-100">
                    @csrf
                    <input type="hidden" name="receiver_id" value="{{ $pilihan }}">
                    <input type="hidden" name="tipe" value="chat_pelanggan">
                    <div class="flex items-center gap-2">
                        <input type="text" name="isi" id="chat-isi" autocomplete="off"
                            placeholder="Ketik pesan…"
                            class="flex-1 px-4 py-2.5 border border-gray-300 rounded-full focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-gray-50 focus:bg-white">
                        <button type="submit"
                            class="w-10 h-10 shrink-0 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition disabled:opacity-60">➤</button>
                    </div>
                    <p class="text-[10px] text-gray-400 text-center mt-1.5">Balas cepat → pesan dikirim ke petugas/pelanggan</p>
                </form>
            </div>
        </div>
    @endif
</div>

{{-- Modal Kirim Info via WhatsApp (admin) --}}
@if ($isStaf)
<div id="modalInfo" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
    <div class="fixed inset-0 bg-black/40" onclick="document.getElementById('modalInfo').classList.add('hidden')"></div>
    <div class="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 z-10">
        <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-bold text-gray-800">Kirim Info via WhatsApp</h3>
            <button type="button" onclick="document.getElementById('modalInfo').classList.add('hidden')" class="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
        </div>
        <p class="text-xs text-gray-500 mb-4">Pilih pelanggan, tulis info, dan kirim sebagai notifikasi + link WhatsApp.</p>

        <form id="form-info" class="space-y-4">
            @csrf
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Pelanggan</label>
                <select name="user_id" id="info-user" required class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                    @forelse ($pelangganList as $pl)
                        <option value="{{ $pl->id }}">{{ $pl->name }} ({{ $pl->email }})</option>
                    @empty
                        <option value="" disabled selected>Belum ada pelanggan terdaftar</option>
                    @endforelse
                </select>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Judul</label>
                <input type="text" name="judul" required placeholder="Info terbaru pangkalan gas"
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Isi Pesan</label>
                <textarea name="isi" rows="3" required placeholder="Promo tabung gas 3 kg minggu ini…"
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white"></textarea>
            </div>
            <div class="flex items-center gap-2">
                <input type="checkbox" name="via_whatsapp" value="1" id="info-wa" checked class="rounded text-emerald-600 focus:ring-emerald-500">
                <label for="info-wa" class="text-sm text-gray-700">Kirim juga lewat WhatsApp (buka wa.me)</label>
            </div>
            <div id="info-wa-hint" class="text-xs text-emerald-500 mt-1 hidden">Link WhatsApp akan terbuka di tab baru setelah dikirim.</div>

            <div class="flex justify-end gap-2 pt-2">
                <button type="button" onclick="document.getElementById('modalInfo').classList.add('hidden')" class="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Batal</button>
                <button type="submit" id="btn-info-send" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold shadow-sm">Kirim &amp; Buka WhatsApp</button>
            </div>
        </form>
    </div>
</div>
@endif
@endsection

@push('scripts')
<script>
let polling = null;

function pilihPercakapan(userId) {
    const url = new URL(window.location);
    url.searchParams.set('user', userId);
    window.location.href = url.toString();
}

function scrollKeBawah() {
    const box = document.getElementById('msg-list');
    if (box) box.scrollTop = box.scrollHeight;
}

// Saat room dibuka: tandai sudah dibaca + scroll
scrollKeBawah();

// Kirim chat via fetch (tanpa reload halaman)
document.getElementById('form-chat')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type=submit]');
    const input = form.querySelector('input[name=isi]');
    const receiver = form.querySelector('input[name=receiver_id]').value;
    const text = input.value.trim();
    if (!text) return;

    btn.disabled = true;
    try {
        const res = await fetch(form.action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify({ isi: text, receiver_id: receiver, tipe: 'chat_pelanggan', _token: '{{ csrf_token() }}' }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Gagal mengirim');

        input.value = '';
        input.focus();

        // Tambahkan bubble milik sendiri
        const list = document.getElementById('msg-list');
        const row = document.createElement('div');
        row.className = 'flex justify-end mb-1';
        row.innerHTML = '<div class="max-w-[80%] rounded-2xl bubble-own rounded-br-md px-3.5 py-2 text-sm leading-relaxed shadow-sm">' +
            '<span class="whitespace-pre-wrap">' + text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>' +
            '<div class="text-[10px] text-green-200 mt-0.5 text-right">··</div></div>';
        list.appendChild(row);
        scrollKeBawah();
    } catch (err) {
        alert(err.message);
    } finally {
        btn.disabled = false;
    }
});

// Polling ringan: cek pesan baru tiap 5 detik saat room aktif
const activeRoom = document.getElementById('room-{{ $pilihan ?? 0 }}');
if (activeRoom) {
    polling = setInterval(async () => {
        try {
            const res = await fetch('{{ route('komunikasi.room', 0) }}'.replace('/0', '/{{ $pilihan ?? 0 }}'), {
                headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            });
            const data = await res.json();
            if (!Array.isArray(data.messages)) return;
            const list = document.getElementById('msg-list');
            const existing = list.querySelectorAll('.bubble-own, .bubble-other').length;
            // Hanya render pesan baru (bukan yang sudah ada di blade)
            const baru = data.messages.slice(existing);
            let adaBaru = false;
            baru.forEach((m) => {
                const own = m.user_id == {{ auth()->id() }};
                const row = document.createElement('div');
                row.className = 'flex ' + (own ? 'justify-end' : 'justify-start') + ' mb-1';
                row.innerHTML = '<div class="max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm ' +
                    (own ? 'bubble-own rounded-br-md' : 'bubble-other rounded-bl-md border border-gray-200') + '">' +
                    '<span class="whitespace-pre-wrap">' + m.isi.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>' +
                    '<div class="text-[10px] ' + (own ? 'text-green-200' : 'text-gray-400') + ' mt-0.5 text-right ' + (!own ? 'text-left' : '') + '">' +
                    m.created_at.slice(11, 16) + (own ? '' : ' <span class="text-[9px] ' + (m.dibaca ? 'text-green-400' : 'text-gray-400') + ' ml-1">✓</span>') +
                    '</div></div>';
                list.appendChild(row);
                adaBaru = true;
            });
            if (adaBaru) scrollKeBawah();
        } catch (e) {
            // diam: jangan ganggu user saat polling gagal
        }
    }, 5000);
}

// Tombol WhatsApp: buka link di tab baru setelah notifikasi terkirim
document.getElementById('form-info')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-info-send');
    btn.disabled = true;
    btn.textContent = 'Mengirim…';
    try {
        const res = await fetch('{{ route('komunikasi.info') }}', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Gagal mengirim');
        document.getElementById('modalInfo').classList.add('hidden');
        if (data.whatsapp_url) {
            window.open(data.whatsapp_url, '_blank');
        }
        // Refresh daftar percakapan
        setTimeout(() => window.location.reload(), 800);
    } catch (err) {
        alert(err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Kirim &amp; Buka WhatsApp';
    }
});

// Tutup polling saat pindah halaman
window.addEventListener('beforeunload', () => { if (polling) clearInterval(polling); });
</script>
@endpush
