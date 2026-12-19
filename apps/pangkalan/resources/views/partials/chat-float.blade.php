@auth
<div id="gasai-fab-wrap" class="fixed bottom-6 right-6 z-[95] flex flex-col items-end gap-3">

    {{-- Panel chat --}}
    <div id="gasai-panel" class="hidden w-[22rem] max-w-[calc(100vw-3rem)] h-[32rem] max-h-[calc(100vh-11.5rem)] bg-white rounded-2xl border border-gray-100 shadow-2xl overflow-hidden flex flex-col origin-bottom-right">
        <div class="bg-gradient-to-r from-emerald-700 to-teal-600 text-white px-4 py-3 flex items-center gap-3">
            <div class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-lg">🤖</div>
            <div class="flex-1 min-w-0">
                <p class="font-semibold text-sm leading-tight">E-LPG Rayhan AI</p>
                <p class="text-[11px] text-emerald-100 flex items-center gap-1.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-green-300"></span> Online · siap membantu
                </p>
            </div>
            <a href="{{ route('chat.index') }}" title="Buka halaman chat penuh"
                class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-sm transition">↗</a>
            <button type="button" id="gasai-close" aria-label="Tutup chat"
                class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-sm transition">✕</button>
        </div>

        <div id="gasai-messages" class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50"></div>

        <form id="gasai-form" class="border-t border-gray-100 p-3 bg-white">
            <div id="gasai-error" class="hidden mb-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-[11px] text-red-700"></div>
            <div class="flex items-center gap-2">
                <input id="gasai-input" type="text" maxlength="4000" autocomplete="off"
                    placeholder="Tanya apa saja…"
                    class="flex-1 px-4 py-2.5 border border-gray-300 rounded-full text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-gray-50 focus:bg-white transition">
                <button type="submit" id="gasai-send"
                    class="w-10 h-10 shrink-0 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition disabled:opacity-60 disabled:cursor-wait">
                    ➤
                </button>
            </div>
            <p class="text-[10px] text-gray-400 text-center mt-1.5">Enter untuk kirim · AI bisa keliru, cek data penting</p>
        </form>
    </div>

    {{-- Tombol mengambang (tetap di bawah, menjadi tombol tutup saat panel terbuka) --}}
    <button type="button" id="gasai-fab" aria-label="Buka chatbot E-LPG Rayhan AI"
        class="relative w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center text-2xl transition transform hover:scale-105 active:scale-95">
        <span id="gasai-fab-icon">🤖</span>
        <span id="gasai-fab-dot" class="absolute top-0 right-0 w-3.5 h-3.5 bg-amber-400 border-2 border-white rounded-full animate-ping"></span>
    </button>
</div>

<script>
(() => {
    const fab = document.getElementById('gasai-fab');
    const panel = document.getElementById('gasai-panel');
    const closeBtn = document.getElementById('gasai-close');
    const messages = document.getElementById('gasai-messages');
    const form = document.getElementById('gasai-form');
    const input = document.getElementById('gasai-input');
    const sendBtn = document.getElementById('gasai-send');
    const errorBox = document.getElementById('gasai-error');
    const fabIcon = document.getElementById('gasai-fab-icon');
    const fabDot = document.getElementById('gasai-fab-dot');

    // Di halaman chat penuh tidak perlu tampil tombol mengambang.
    if (location.pathname.startsWith('/chat')) {
        document.getElementById('gasai-fab-wrap').style.display = 'none';
        return;
    }

    let busy = false;
    let loaded = false;

    const firstName = @json(explode(' ', auth()->user()->name)[0]);

    const GREETING = 'Halo ' + firstName + '! 👋 Saya E-LPG Rayhan AI, asisten pangkalan gas E-LPG Rayhan.\n\nSaya bisa bantu soal harga, cara pesan, pembayaran COD, status pesanan, sampai promo terbaru.\n\nMau tanya apa?';

    const suggestions = [
        'Berapa harga tabung gas 3 kg sekarang?',
        'Gimana cara pesan tabung gas?',
        'Pesanan saya kapan sampai?',
    ];

    function scrollDown() {
        messages.scrollTop = messages.scrollHeight;
    }

    function showError(text) {
        errorBox.textContent = text;
        errorBox.classList.remove('hidden');
    }

    function hideError() {
        errorBox.classList.add('hidden');
        errorBox.textContent = '';
    }

    function addBubble(role, content, meta = null) {
        const row = document.createElement('div');
        row.className = role === 'user' ? 'flex justify-end' : 'flex justify-start';

        const bubble = document.createElement('div');
        bubble.className = role === 'user'
            ? 'max-w-[85%] rounded-2xl rounded-br-md bg-emerald-600 text-white px-3.5 py-2.5 text-sm leading-relaxed shadow-sm'
            : 'max-w-[85%] rounded-2xl rounded-bl-md bg-white border border-gray-100 text-gray-800 px-3.5 py-2.5 text-sm leading-relaxed shadow-sm';

        const text = document.createElement('div');
        text.className = 'whitespace-pre-wrap break-words';

        if (role === 'assistant') {
            text.innerHTML = GasAI.format(content);

            const label = document.createElement('div');
            label.className = 'flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700';
            label.textContent = 'E-LPG Rayhan AI' + (meta?.key ? ' · ' + meta.key : '');
            bubble.appendChild(label);
        } else {
            text.textContent = content;
        }

        bubble.appendChild(text);
        row.appendChild(bubble);
        messages.appendChild(row);
    }

    function addSuggestions() {
        const wrap = document.createElement('div');
        wrap.className = 'gasai-chips flex flex-wrap gap-1.5 pt-1';

        suggestions.forEach((s) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'text-[11px] text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 rounded-full px-3 py-1.5 transition';
            chip.textContent = s;
            chip.addEventListener('click', () => send(s));
            wrap.appendChild(chip);
        });

        messages.appendChild(wrap);
    }

    function addTyping() {
        removeTyping();
        const row = document.createElement('div');
        row.id = 'gasai-typing';
        row.className = 'flex justify-start';
        row.innerHTML = '<div class="rounded-2xl rounded-bl-md bg-white border border-gray-100 px-3.5 py-3 shadow-sm flex items-center gap-1.5">'
            + '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce"></span>'
            + '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" style="animation-delay:120ms"></span>'
            + '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" style="animation-delay:240ms"></span></div>';
        messages.appendChild(row);
        scrollDown();
    }

    function removeTyping() {
        document.getElementById('gasai-typing')?.remove();
    }

    async function send(raw) {
        const message = String(raw ?? '').trim();

        if (!message || busy) return;

        busy = true;
        hideError();
        input.value = '';
        document.querySelector('.gasai-chips')?.remove();
        addBubble('user', message);
        addTyping();
        sendBtn.disabled = true;

        try {
            const data = await GasAI.post('{{ route('chat.send') }}', { message });
            removeTyping();
            addBubble('assistant', data.reply, data.meta);
        } catch (error) {
            removeTyping();
            showError(error.message || 'Chatbot sedang tidak bisa menjawab. Coba lagi.');
        } finally {
            busy = false;
            sendBtn.disabled = false;
            scrollDown();
            input.focus();
        }
    }

    async function openPanel() {
        panel.classList.remove('hidden');
        fabIcon.textContent = '✕';
        fabDot.classList.add('hidden');

        if (!loaded) {
            loaded = true;
            addBubble('assistant', GREETING);
            addSuggestions();
            scrollDown();

            try {
                const res = await fetch('{{ route('chat.history') }}', {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });
                const data = await res.json();
                const history = Array.isArray(data.history) ? data.history : [];

                if (history.length > 0) {
                    messages.innerHTML = '';
                    history.slice(-10).forEach((m) => {
                        addBubble(m.role === 'assistant' ? 'assistant' : 'user', String(m.content ?? ''));
                    });
                    scrollDown();
                }
            } catch (error) {
                // Riwayat gagal dimuat tidak menghalangi chat tetap dipakai.
            }
        }

        input.focus();
    }

    function closePanel() {
        panel.classList.add('hidden');
        fabIcon.textContent = '🤖';
    }

    fab.addEventListener('click', () => {
        if (panel.classList.contains('hidden')) {
            openPanel();
        } else {
            closePanel();
        }
    });

    closeBtn.addEventListener('click', closePanel);

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        send(input.value);
    });
})();
</script>
@endauth
