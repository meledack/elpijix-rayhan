<div id="gasai-toast" class="fixed bottom-28 right-5 z-[10000] hidden max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg"></div>

<script>
window.GasAI = (() => {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

    async function request(method, url, payload = null) {
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': token,
                'X-Requested-With': 'XMLHttpRequest',
            },
        };

        if (payload !== null) {
            options.body = JSON.stringify(payload);
        }

        const response = await fetch(url, options);

        let data = null;

        try {
            data = await response.json();
        } catch (error) {
            data = null;
        }

        if (!response.ok || !data || data.ok === false) {
            let message = data?.message || `Permintaan gagal (HTTP ${response.status}).`;

            if (response.status === 419) {
                message = 'Sesi kamu sudah habis. Muat ulang halaman lalu coba lagi.';
            }

            if (response.status === 422 && data?.errors) {
                message = Object.values(data.errors).flat()[0] || message;
            }

            throw new Error(message);
        }

        return data;
    }

    function post(url, payload = {}) {
        return request('POST', url, payload);
    }

    function get(url) {
        return request('GET', url);
    }

    function setBusy(button, busy, label = 'Memproses...') {
        if (!button) {
            return;
        }

        if (busy) {
            button.dataset.originalLabel = button.innerHTML;
            button.disabled = true;
            button.classList.add('opacity-60', 'cursor-wait');
            button.innerHTML = '<span class="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent align-[-2px]"></span> ' + label;
        } else {
            button.disabled = false;
            button.classList.remove('opacity-60', 'cursor-wait');

            if (button.dataset.originalLabel) {
                button.innerHTML = button.dataset.originalLabel;
            }
        }
    }

    function format(raw) {
        // Escape HTML lebih dulu, lalu terapkan markdown sederhana yang aman.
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

    async function copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            toast('Teks berhasil disalin.');
        } catch (error) {
            const area = document.createElement('textarea');
            area.value = text;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();

            try {
                document.execCommand('copy');
                toast('Teks berhasil disalin.');
            } catch (fallbackError) {
                toast('Gagal menyalin. Blok teks lalu salin manual.', 'error');
            }

            area.remove();
        }
    }

    let toastTimer = null;

    function toast(message, type = 'success') {
        const box = document.getElementById('gasai-toast');

        if (!box) {
            return;
        }

        box.textContent = message;
        box.className = 'fixed bottom-28 right-5 z-[10000] max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg '
            + (type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white');
        box.classList.remove('hidden');

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => box.classList.add('hidden'), 4000);
    }

    return { request, post, get, setBusy, copy, toast, format };
})();
</script>
