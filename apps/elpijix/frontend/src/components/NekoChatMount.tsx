import { useEffect } from "react";

const DEFAULT_NEKO_URL = "http://localhost:3000";

declare global {
  interface Window {
    NekoChatbotConfig?: Record<string, unknown>;
    __nekoEmbedLoaded?: boolean;
    nekoChat?: { open?: () => void; close?: () => void };
  }
}

/**
 * Memasang widget Neko Assistant (apps/neko-assistant) di seluruh halaman Dasbor Pintar.
 * Widget diambil dari server Neko; alamat server dapat diatur lewat VITE_NEKO_CHAT_URL.
 */
export function NekoChatMount() {
  useEffect(() => {
    const configured = (import.meta.env.VITE_NEKO_CHAT_URL as string | undefined) ?? DEFAULT_NEKO_URL;
    const base = String(configured || DEFAULT_NEKO_URL).trim().replace(/\/+$/, "");
    if (!base) return;

    window.NekoChatbotConfig = {
      ...(window.NekoChatbotConfig || {}),
      apiUrl: `${base}/api/chat`,
      actionUrl: `${base}/api/admin/action`,
      brandTitle: "Neko • E-LPG Rayhan",
      brandSubtitle: "Asisten Gas 3 kg • Online",
      greeting:
        "Halo! Aku Neko, asisten virtual E-LPG Rayhan. Mau tanya harga gas 3 kg, stok, cara pesan, atau lokasi? 😺",
      quickReplies: [
        { label: "💰 Harga Gas 3 kg", text: "Berapa harga gas 3 kg sekarang?" },
        { label: "🛒 Cara Pesan", text: "Bagaimana cara memesan gas 3 kg?" },
        { label: "📦 Cek Stok", text: "Apakah stok gas 3 kg masih tersedia?" },
        { label: "🕒 Jam Buka", text: "Jam berapa pangkalan E-LPG Rayhan buka?" },
        { label: "📍 Lokasi", text: "Di mana lokasi pangkalan E-LPG Rayhan?" },
        { label: "💳 Pembayaran", text: "Bagaimana cara pembayaran pesanan gas?" },
      ],
    };

    if (window.__nekoEmbedLoaded || document.querySelector('script[data-neko-embed-loader="1"]')) return;

    const script = document.createElement("script");
    script.src = `${base}/js/neko-embed.js`;
    script.async = true;
    script.dataset.nekoEmbedLoader = "1";
    script.addEventListener("error", () => {
      console.warn("[Neko] Widget gagal dimuat dari", base);
    });
    document.body.appendChild(script);
  }, []);

  return null;
}
