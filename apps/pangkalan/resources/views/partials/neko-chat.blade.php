{{--
    Neko Assistant — chatbot E-LPG Rayhan (maskot kucing beranimasi + streaming AI).
    Modul lengkap ada di apps/neko-assistant. Widget diambil dari server Neko (default http://localhost:3000)
    dan memanggil API /api/chat di server yang sama. Pengetahuan, harga, dan stok mengikuti E-LPG Rayhan.
    Atur alamat server lewat NEKO_CHAT_URL di apps/pangkalan/.env.
--}}
@php
    $nekoBase = rtrim((string) config('services.neko.api_url', 'http://localhost:3000'), '/');
@endphp
<style>
    /* Di layar kecil, bottom-nav pelanggan menempati bagian bawah: naikkan widget agar tidak tertutup. */
    @media (max-width: 767px) {
        body.role-pelanggan .neko-widget {
            bottom: 5.6rem;
        }
        body.role-pelanggan .neko-widget .neko-window {
            height: min(620px, calc(100dvh - 112px));
            max-height: calc(100dvh - 112px);
        }
    }
    @media print {
        body .neko-widget {
            display: none !important;
        }
    }
</style>
<script>
    window.NekoChatbotConfig = Object.assign({}, window.NekoChatbotConfig || {}, {
        apiUrl: @json($nekoBase . '/api/chat'),
        actionUrl: @json($nekoBase . '/api/admin/action'),
        brandTitle: 'Neko • E-LPG Rayhan',
        brandSubtitle: 'Asisten Gas 3 kg • Online',
        greeting: 'Halo! Aku Neko, asisten virtual E-LPG Rayhan. Mau tanya harga gas 3 kg, stok, cara pesan, atau lokasi? 😺',
        quickReplies: [
            { label: '💰 Harga Gas 3 kg', text: 'Berapa harga gas 3 kg sekarang?' },
            { label: '🛒 Cara Pesan', text: 'Bagaimana cara memesan gas 3 kg?' },
            { label: '📦 Cek Stok', text: 'Apakah stok gas 3 kg masih tersedia?' },
            { label: '🕒 Jam Buka', text: 'Jam berapa pangkalan E-LPG Rayhan buka?' },
            { label: '📍 Lokasi', text: 'Di mana lokasi pangkalan E-LPG Rayhan?' },
            { label: '💳 Pembayaran', text: 'Bagaimana cara pembayaran pesanan gas?' }
        ]
    });
</script>
<script src="{{ $nekoBase }}/js/neko-embed.js" defer></script>
