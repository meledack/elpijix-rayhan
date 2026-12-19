@extends('layouts.app')

@section('title', '- Tanya AI')

@section('content')
<div class="max-w-5xl mx-auto">
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-5">
        <div>
            <div class="flex items-center gap-2">
                <h2 class="text-2xl font-bold text-gray-800">Tanya E-LPG Rayhan AI</h2>
                <span class="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">AI</span>
            </div>
            <p class="text-sm text-gray-500">Tanya seputar LPG, tips usaha, atau cara pakai menu. Data resmi tetap di menu aplikasi.</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
            <button type="button" id="btn-memory" aria-expanded="false" aria-controls="memory-panel"
                class="inline-flex items-center gap-2 min-h-[42px] text-sm font-medium text-gray-600 hover:text-emerald-700 border border-gray-200 hover:border-emerald-200 bg-white px-3 py-2 rounded-lg transition whitespace-nowrap">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M9.5 4a3 3 0 0 0-5.6 1.5A3 3 0 0 0 2 8.5a3 3 0 0 0 1.5 2.6A3 3 0 0 0 6 16h1a3 3 0 0 0 6 0V4.5A3 3 0 0 0 9.5 4z"></path>
                    <path d="M14.5 4a3 3 0 0 1 5.6 1.5A3 3 0 0 1 22 8.5a3 3 0 0 1-1.5 2.6A3 3 0 0 1 18 16h-1a3 3 0 0 1-3-3"></path>
                    <path d="M12 8v8M8 10h.01M16 10h.01"></path>
                </svg>
                Ingatan AI
                <span id="memory-count" class="text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-700 px-1.5 py-0.5">0</span>
            </button>
            <button type="button" id="btn-reset" class="inline-flex items-center justify-center min-h-[42px] text-sm font-medium text-gray-600 hover:text-red-600 border border-gray-200 hover:border-red-200 bg-white px-3 py-2 rounded-lg transition whitespace-nowrap">
                + Chat Baru
            </button>
        </div>
    </div>

    <div id="memory-panel" class="hidden mb-4 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
                <h3 class="text-sm font-bold text-gray-800">Ingatan jangka panjang</h3>
                <p class="text-xs text-gray-500 mt-1 max-w-2xl">
                    AI hanya mengingat hal yang kamu sebutkan sendiri, seperti nama, preferensi, atau gaya jawaban.
                    Ingatan bisa dihapus kapan saja dan tidak pernah berisi API key, kode, atau konfigurasi server.
                </p>
            </div>
            <button type="button" id="btn-memory-clear"
                class="shrink-0 text-xs font-semibold text-red-700 hover:text-red-800 border border-red-200 hover:border-red-300 bg-red-50 px-3 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed">
                Hapus semua
            </button>
        </div>
        <div id="memory-list" class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1"></div>
        <p id="memory-empty" class="mt-4 text-sm text-gray-500 text-center py-4">
            Belum ada ingatan. Sebutkan nama atau preferensimu saat mengobrol, AI akan mengingatnya.
        </p>
    </div>

    <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col" style="height: calc(100vh - 12.5rem); min-height: 540px;">
        <div class="px-4 py-3 border-b bg-gray-50 flex flex-wrap items-center gap-2 text-[11px]">
            <span class="font-semibold uppercase tracking-wide text-gray-500">Status API key</span>
            @foreach ($status['keys'] as $key)
                <span class="inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold
                    {{ $key['active'] ? 'bg-emerald-100 text-emerald-700' : ($key['cooling'] ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600') }}">
                    <span class="w-1.5 h-1.5 rounded-full {{ $key['active'] ? 'bg-emerald-500' : ($key['cooling'] ? 'bg-amber-500' : 'bg-gray-400') }}"></span>
                    {{ $key['label'] }}
                    <span class="font-normal">{{ $key['active'] ? '· aktif' : ($key['cooling'] ? '· cooldown '.$key['cooldown_minutes'].' mnt' : '· standby') }}</span>
                </span>
            @endforeach
            <span class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600" title="AI menolak permintaan kode, server, database, kunci rahasia, laporan, akun, dan data internal.">
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                </svg>
                Pagar rahasia &amp; data aktif
            </span>
            <span class="ml-auto text-gray-500">{{ $status['model'] }}</span>
        </div>

        <div id="chat-messages" class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50"></div>

        <div class="border-t border-gray-100 p-3 sm:p-4 bg-white">
            <div id="chat-error" class="hidden mb-3 rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-700"></div>

            <form id="chat-form" class="flex items-end gap-2">
                <textarea id="chat-input" rows="1" maxlength="4000" placeholder="{{ auth()->user()->isPelanggan() ? 'Tanya apa saja… contoh: berapa harga tabung gas 3 kg?' : 'Tanya apa saja… contoh: buat caption promosi gas LPG 3 kg' }}"
                    class="flex-1 resize-none max-h-40 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-sm bg-gray-50 focus:bg-white transition"></textarea>
                <button type="submit" id="chat-send"
                    class="h-11 px-5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-semibold text-sm transition shadow-sm disabled:opacity-60 disabled:cursor-wait">
                    Kirim
                </button>
            </form>
            <p class="text-[11px] text-gray-500 mt-2">Enter untuk kirim · Shift+Enter untuk baris baru · AI tidak punya akses ke laporan, akun, atau data internal.</p>
        </div>
    </div>
</div>

@php
    // Saran disesuaikan peran: pelanggan diajak tanya harga/pemesanan/status,
    // petugas/admin tetap dapat saran operasional pangkalan gas.
    $saranPelanggan = [
        'Gimana cara pesan tabung gas?',
        'Bagaimana cara memantau pesanan?',
        'Bisa bayar setelah barang sampai (COD)?',
        'Apakah bisa pesan antar ke rumah?',
    ];
    $saranStaf = [
        'Buat caption promosi gas LPG 3 kg yang menarik.',
        'Bagaimana cara mencatat pemasukan dan pengeluaran pangkalan gas?',
        'Berikan ide usaha tambahan untuk pangkalan gas.',
        'Jelaskan tips menjaga stok gas agar tidak kosong saat ramai.',
    ];
    $saran = auth()->user()->isPelanggan() ? $saranPelanggan : $saranStaf;
    $emptyDesc = auth()->user()->isPelanggan()
        ? 'Tanya cara pesan, pembayaran COD, atau cara memantau pesanan. Data resmi ada di menu aplikasi.'
        : 'Tanya tips usaha, pelayanan pelanggan, atau ide promosi. Data operasional resmi ada di menu aplikasi.';
@endphp

<script>
(() => {
    const initialHistory = @json($history);
    const initialMemories = @json($memories);
    const messagesEl = document.getElementById('chat-messages');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send');
    const resetBtn = document.getElementById('btn-reset');
    const errorEl = document.getElementById('chat-error');
    const memoryBtn = document.getElementById('btn-memory');
    const memoryPanel = document.getElementById('memory-panel');
    const memoryList = document.getElementById('memory-list');
    const memoryEmpty = document.getElementById('memory-empty');
    const memoryCount = document.getElementById('memory-count');
    const memoryClearBtn = document.getElementById('btn-memory-clear');
    const forgetUrlTemplate = @json(route('chat.memories.forget', ['memory' => '__ID__']));

    let history = Array.isArray(initialHistory) ? initialHistory : [];
    let memories = Array.isArray(initialMemories) ? initialMemories : [];
    let busy = false;

    const suggestions = @json($saran);

    const emptyDesc = @json($emptyDesc);

    function showError(message) {
        errorEl.textContent = message;
        errorEl.classList.remove('hidden');
    }

    function hideError() {
        errorEl.classList.add('hidden');
        errorEl.textContent = '';
    }

    function scrollToBottom() {
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function setFeedbackState(group, rating) {
        group.querySelectorAll('button[data-rating]').forEach((button) => {
            const isActive = Number(button.dataset.rating) === Number(rating);
            const activeClass = Number(rating) > 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-red-200 bg-red-50 text-red-600';
            const idleClass = 'border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700';

            button.className = 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition '
                + (isActive ? activeClass : idleClass);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    }

    async function sendFeedback(messageId, rating, group) {
        if (!messageId || group.dataset.busy === '1') {
            return;
        }

        group.dataset.busy = '1';

        try {
            const data = await GasAI.post('{{ route('chat.feedback') }}', {
                message_id: messageId,
                rating,
            });

            setFeedbackState(group, rating);
            GasAI.toast(data.message || 'Terima kasih atas penilaiannya.');
        } catch (error) {
            showError(error.message);
        } finally {
            delete group.dataset.busy;
        }
    }

    function addFeedbackActions(container, messageId, currentRating = null) {
        const group = document.createElement('div');
        group.className = 'mt-2 flex flex-wrap items-center gap-2';

        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'text-[11px] font-semibold text-gray-500 hover:text-emerald-700 transition';
        copy.textContent = 'Salin jawaban';
        copy.addEventListener('click', () => GasAI.copy(container.dataset.rawText || ''));
        group.appendChild(copy);

        if (messageId) {
            const separator = document.createElement('span');
            separator.className = 'text-gray-300';
            separator.textContent = '·';
            group.appendChild(separator);

            const feedbackGroup = document.createElement('div');
            feedbackGroup.className = 'flex items-center gap-1.5';

            [
                { rating: 1, label: '👍 Membantu' },
                { rating: -1, label: '👎 Kurang' },
            ].forEach((option) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.rating = String(option.rating);
                button.setAttribute('aria-pressed', 'false');
                button.setAttribute('aria-label', option.rating > 0 ? 'Tandai jawaban membantu' : 'Tandai jawaban kurang membantu');
                button.textContent = option.label;
                button.className = 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700';
                button.addEventListener('click', () => sendFeedback(messageId, option.rating, feedbackGroup));
                feedbackGroup.appendChild(button);
            });

            group.appendChild(feedbackGroup);
            setFeedbackState(feedbackGroup, currentRating);
        }

        container.appendChild(group);
    }

    function formatMessage(raw) {
        // Escape dulu, baru terapkan markdown sederhana yang aman.
        const escaped = String(raw)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');

        return escaped
            .replace(/^\s*(\*\*\*|---|___)\s*$/gm, '<hr class="border-gray-200 my-3">')
            .replace(/^###\s+(.+)$/gm, '<strong class="block text-base mt-2 mb-1">$1</strong>')
            .replace(/^##\s+(.+)$/gm, '<strong class="block text-base mt-2 mb-1">$1</strong>')
            .replace(/^#\s+(.+)$/gm, '<strong class="block text-base mt-2 mb-1">$1</strong>')
            .replace(/^[\*\-]\s+(.+)$/gm, '<span class="block pl-4 -indent-4">• $1</span>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/__([^_]+)__/g, '<strong>$1</strong>')
            .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
            .replace(/`([^`]+)`/g, '<code class="bg-gray-100 text-emerald-700 px-1 py-0.5 rounded text-[13px]">$1</code>');
    }

    function addMessage(role, content, meta = null, messageId = null, feedback = null) {
        const row = document.createElement('div');
        row.className = role === 'user' ? 'flex justify-end' : 'flex justify-start';

        const bubble = document.createElement('div');
        bubble.className = role === 'user'
            ? 'max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-md bg-emerald-700 text-white px-4 py-3 text-sm leading-relaxed shadow-sm'
            : 'max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-bl-md bg-white border border-gray-100 text-gray-800 px-4 py-3 text-sm leading-relaxed shadow-sm';

        if (role === 'assistant') {
            const label = document.createElement('div');
            label.className = 'flex items-center gap-2 mb-1.5';
            label.innerHTML = '<span class="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center">G</span>'
                + '<span class="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">E-LPG Rayhan AI</span>';

            if (meta?.key) {
                const badge = document.createElement('span');
                badge.className = 'text-[10px] text-gray-500';
                badge.textContent = meta.key;
                label.appendChild(badge);
            }

            bubble.appendChild(label);
        }

        const text = document.createElement('div');
        text.className = 'whitespace-pre-wrap break-words';

        if (role === 'assistant') {
            text.innerHTML = formatMessage(content);
        } else {
            text.textContent = content;
        }

        bubble.appendChild(text);

        if (role === 'assistant') {
            bubble.dataset.rawText = content;
            addFeedbackActions(bubble, messageId, feedback);
        }

        row.appendChild(bubble);
        messagesEl.appendChild(row);
    }

    function renderEmptyState() {
        const wrapper = document.createElement('div');
        wrapper.className = 'h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4';
        wrapper.innerHTML = `
            <div class="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-3xl mb-4">🤖</div>
            <h3 class="text-lg font-bold text-gray-800">Ada yang bisa dibantu?</h3>
            <p class="text-sm text-gray-500 mt-1 mb-5 max-w-md"></p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-2xl" id="chat-suggestions"></div>
        `;

        wrapper.querySelector('p').textContent = emptyDesc;
        messagesEl.appendChild(wrapper);

        const grid = wrapper.querySelector('#chat-suggestions');

        suggestions.forEach((suggestion) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'text-left text-xs sm:text-sm text-gray-600 bg-white hover:bg-emerald-50 hover:text-emerald-800 border border-gray-200 hover:border-emerald-200 rounded-xl px-3 py-2.5 transition';
            button.textContent = suggestion;
            button.addEventListener('click', () => sendMessage(suggestion));
            grid.appendChild(button);
        });
    }

    function renderHistory() {
        messagesEl.innerHTML = '';

        if (history.length === 0) {
            renderEmptyState();
            return;
        }

        history.forEach((message) => {
            addMessage(
                message.role === 'assistant' ? 'assistant' : 'user',
                String(message.content ?? ''),
                message.meta || null,
                message.message_id || null,
                message.feedback || null
            );
        });

        scrollToBottom();
    }

    function renderMemories() {
        memoryList.innerHTML = '';
        memoryCount.textContent = String(memories.length);
        memoryEmpty.classList.toggle('hidden', memories.length > 0);
        memoryClearBtn.disabled = memories.length === 0;

        memories.forEach((memory) => {
            const card = document.createElement('div');
            card.className = 'rounded-xl border border-gray-100 bg-gray-50 p-3 flex flex-col gap-2';

            const top = document.createElement('div');
            top.className = 'flex items-center justify-between gap-2';

            const badge = document.createElement('span');
            badge.className = 'text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-100 rounded-full px-2 py-0.5';
            badge.textContent = memory.category_label || 'Fakta';

            const confidence = document.createElement('span');
            confidence.className = 'text-[10px] text-gray-500';
            confidence.textContent = 'Keyakinan ' + Number(memory.confidence || 0) + '%';

            top.appendChild(badge);
            top.appendChild(confidence);

            const content = document.createElement('p');
            content.className = 'text-xs text-gray-700 leading-relaxed break-words';
            content.textContent = memory.content;

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'self-start text-[11px] font-semibold text-red-700 hover:text-red-800 transition';
            remove.textContent = 'Hapus ingatan';
            remove.setAttribute('aria-label', 'Hapus ingatan: ' + memory.content);
            remove.addEventListener('click', () => removeMemory(memory));

            card.appendChild(top);
            card.appendChild(content);
            card.appendChild(remove);
            memoryList.appendChild(card);
        });
    }

    async function refreshMemories() {
        try {
            const data = await GasAI.get('{{ route('chat.memories.index') }}');
            memories = Array.isArray(data.memories) ? data.memories : [];
            renderMemories();
        } catch (error) {
            showError(error.message);
        }
    }

    async function removeMemory(memory) {
        if (!window.confirm('Hapus ingatan ini? AI tidak akan memakainya lagi.')) {
            return;
        }

        try {
            await GasAI.post(forgetUrlTemplate.replace('__ID__', memory.id));
            memories = memories.filter((item) => item.id !== memory.id);
            renderMemories();
            GasAI.toast('Ingatan dihapus.');
        } catch (error) {
            showError(error.message);
        }
    }

    function addTyping() {
        const row = document.createElement('div');
        row.id = 'chat-typing';
        row.className = 'flex justify-start';

        const bubble = document.createElement('div');
        bubble.className = 'rounded-2xl rounded-bl-md bg-white border border-gray-100 px-4 py-3 shadow-sm flex items-center gap-1.5';
        bubble.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-bounce"></span>'
            + '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-bounce" style="animation-delay: 120ms"></span>'
            + '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-bounce" style="animation-delay: 240ms"></span>';

        row.appendChild(bubble);
        messagesEl.appendChild(row);
        scrollToBottom();
    }

    function removeTyping() {
        document.getElementById('chat-typing')?.remove();
    }

    function resizeInput() {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 160) + 'px';
    }

    async function sendMessage(rawMessage) {
        const message = String(rawMessage ?? '').trim();

        if (message === '' || busy) {
            return;
        }

        busy = true;
        hideError();

        if (history.length === 0) {
            messagesEl.innerHTML = '';
        }

        addMessage('user', message);
        history.push({ role: 'user', content: message });
        input.value = '';
        resizeInput();
        addTyping();

        GasAI.setBusy(sendBtn, true, 'Menjawab…');

        try {
            const data = await GasAI.post('{{ route('chat.send') }}', { message });
            removeTyping();

            const meta = data.meta || {};
            addMessage('assistant', data.reply, meta, meta.message_id || null);
            history.push({ role: 'assistant', content: data.reply, meta, message_id: meta.message_id || null });
            scrollToBottom();

            if (Number(meta.learned || 0) > 0) {
                await refreshMemories();
                GasAI.toast('AI mengingat ' + meta.learned + ' hal baru dari percakapanmu.');
            }
        } catch (error) {
            removeTyping();
            showError(error.message || 'Chatbot sedang tidak bisa menjawab. Coba lagi.');
        } finally {
            busy = false;
            GasAI.setBusy(sendBtn, false);
            input.focus();
        }
    }

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        sendMessage(input.value);
    });

    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    input.addEventListener('input', resizeInput);

    memoryBtn.addEventListener('click', () => {
        const isHidden = memoryPanel.classList.toggle('hidden');
        memoryBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
    });

    memoryClearBtn.addEventListener('click', async () => {
        if (memories.length === 0) {
            return;
        }

        if (!window.confirm('Hapus semua ingatan AI? Riwayat chat tetap ada, tetapi AI tidak lagi mengingat preferensimu.')) {
            return;
        }

        memoryClearBtn.disabled = true;

        try {
            await GasAI.post('{{ route('chat.memories.clear') }}');
            memories = [];
            renderMemories();
            GasAI.toast('Semua ingatan AI dihapus.');
        } catch (error) {
            memoryClearBtn.disabled = false;
            showError(error.message);
        }
    });

    resetBtn.addEventListener('click', async () => {
        if (busy) {
            return;
        }

        try {
            await GasAI.post('{{ route('chat.reset') }}');
            history = [];
            hideError();
            renderHistory();
            GasAI.toast('Chat baru siap. Ingatan jangka panjang tetap disimpan.');
        } catch (error) {
            showError(error.message);
        }
    });

    renderHistory();
    renderMemories();
    resizeInput();
    input.focus();
})();
</script>
@endsection
