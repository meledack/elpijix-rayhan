# Neko Assistant — Asisten Virtual E-LPG Rayhan 🐾

Widget chatbot mengambang untuk aplikasi **Pangkalan Gas E-LPG Rayhan** dengan maskot kucing chibi beranimasi dan jawaban AI streaming (Gemini). Neko menjawab seputar Tabung Gas Elpiji 3 kg: harga, stok, cara pesan, pembayaran COD, lokasi, jam operasional, dan kontak pangkalan.

Widget dibangun murni dengan JavaScript (tanpa framework) dan bisa dipasang di halaman lain hanya dengan **satu baris `<script>`**.

> **Integrasi E-LPG Rayhan:** modul ini terpasang sebagai sub-aplikasi mandiri di `apps/neko-assistant`. Widget tampil otomatis di seluruh halaman Laravel E-LPG Rayhan (`resources/views/layouts/app.blade.php` → `partials/neko-chat.blade.php`, kecuali halaman `/chat`) dan di Dasbor Pintar React (`src/components/NekoChatMount.tsx`). Alamat backend diatur lewat `NEKO_CHAT_URL` (Laravel) dan `VITE_NEKO_CHAT_URL` (Dasbor), default `http://localhost:3000`. Jalankan dari root repo dengan `.\start-neko.ps1` atau `.\start-all.ps1`. Isi `GEMINI_API_KEY` di `server/.env` (default placeholder `your_api_key_here`) agar balasan AI aktif. Persona, knowledge base, dan sapaan widget sudah disesuaikan untuk E-LPG Rayhan; harga & stok terbaru diambil dari API Laravel `GET /api/v1/meta` (atur lewat `ELPG_META_URL`). Mesin administrasi gaya LISA (NekoWeb) dimatikan secara default lewat `NEKO_ADMIN_ENGINE=off`.

---

## ✨ Fitur Utama

| Bagian | Ringkasan |
| --- | --- |
| **1 — Layer Maskot** | Gambar karakter dipecah menjadi 6 layer PNG transparan 2048×2048 dengan kanvas & koordinat identik (`base_body`, `ear_left`, `ear_right`, `eyeballs`, `eyelids_closed`, `glasses_and_lashes`). |
| **2 — Animator** | Animator API `setState('idle' \| 'listening' \| 'thinking' \| 'speaking')`: kedip acak, telinga bergerak, kursor mengikuti pandangan, getaran saat berpikir, dan animasi bicara. |
| **3 — Widget UI** | Launcher 64×64 + jendela chat responsif, maskot tersinkron dengan state, markdown, emoji picker, quick chips E-LPG (harga, cara pesan, stok, jam buka, lokasi, pembayaran), sessionStorage. |
| **4 — Backend & Stream** | Express + `@google/genai` (Gemini), SSE streaming, knowledge base E-LPG, harga/stok live dari API Laravel, rate limit, CORS, fallback model otomatis. |
| **Mode LISA (opsional)** | Nonaktif default (`NEKO_ADMIN_ENGINE=off`) agar chatbot fokus pada E-LPG Rayhan. Jika diaktifkan: estimasi biaya/waktu, buat pesanan, cek status, batalkan pesanan, jadwal konsultasi, ringkasan admin. |
| **Embed 1 Baris** | Cukup tempel `<script src="http://localhost:3000/js/neko-embed.js" defer></script>` di website mana pun. |

---

## 🧰 Teknologi

- **Frontend:** HTML, CSS, JavaScript vanilla (ES5-friendly di dalam IIFE), tanpa build step.
- **Backend:** Node.js ≥ 18, Express 4, `@google/genai`, `cors`, `dotenv`, `express-rate-limit`.
- **Layer splitter:** Python 3 + `opencv-python`, `Pillow`, `numpy`, `rembg` (lihat `scripts/requirements.txt`).
- **Penyimpanan aksi:** file JSON lokal `server/data/store.json` (atomic write), bukan database eksternal.

---

## 📁 Struktur Proyek

```text
.
├── assets/
│   └── raw/character.png          # gambar sumber karakter
├── public/
│   ├── index.html                 # halaman demo/landing E-LPG Rayhan + widget + FAQ + embed
│   ├── preview-layers.html        # demo kualitas pemisahan layer (Bagian 1)
│   ├── test-animation.html        # demo animator & state (Bagian 2)
│   ├── assets/character/          # 6 layer PNG 2048×2048 hasil split
│   ├── css/
│   │   ├── character-animation.css
│   │   └── chatbot-widget.css
│   └── js/
│       ├── character-animator.js
│       ├── chatbot-ui.js
│       └── neko-embed.js
├── scripts/
│   ├── split_layers.py            # Bagian 1 — ekstraksi & pemisahan layer
│   └── requirements.txt
├── server/
│   ├── index.js                   # Express: static + /api/chat + /api/admin/action
│   ├── admin-engine.js            # mesin aksi administrasi & prediksi estimasi (gaya LISA)
│   ├── knowledge-base.md          # sumber pengetahuan chatbot
│   ├── test-admin-engine.js       # uji unit mesin administrasi (32 tes)
│   ├── test-api.js                # uji integrasi API (19 tes)
│   ├── .env.example               # contoh konfigurasi (placeholder)
│   └── package.json
├── .gitignore
└── README.md
```

---

## 🚀 Cara Menjalankan

### 1. Backend

```bash
cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Buka `server/.env` lalu isi `GEMINI_API_KEY` dengan API key asli dari <https://aistudio.google.com/app/apikey>. **Jangan pernah membagikan atau meng-commit file `.env`.**

```bash
npm start                 # http://localhost:3000
```

Halaman yang tersedia:

- `http://localhost:3000/` — landing page + widget Neko Assistant
- `http://localhost:3000/test-animation.html` — demo animator & 4 state
- `http://localhost:3000/preview-layers.html` — review layer maskot
- `http://localhost:3000/api/health` — status server (tanpa membocorkan key)

### 2. Ulangi pemrosesan layer (opsional)

Hanya diperlukan jika gambar sumber di `assets/raw/character.png` berubah.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/split_layers.py
```

Skrip menghasilkan 6 PNG transparan 2048×2048 di `public/assets/character/`:

- `base_body.png` — badan, rambut, kaus kaki, sepatu, dan pita; area telinga & mata dilubangi lunak (soft hole) agar layer di atasnya menyatu mulus.
- `ear_left.png`, `ear_right.png` — telinga dengan margin area asli yang diperluas agar bisa diputar tanpa celah.
- `eyeballs.png`, `eyelids_closed.png`, `glasses_and_lashes.png` — bola mata, kelopak tertutup (untuk kedip), kacamata + bulu mata.

Rata-rata selisih komposit ulang terhadap gambar sumber sangat kecil (±0,00082), sehingga hasil tumpukan layer identik dengan karakter aslinya.

### 3. Uji otomatis

```bash
cd server
npm test                  # menjalankan 32 uji mesin + 19 uji integrasi API (tanpa memanggil Gemini)
npm run test:engine
npm run test:api
```

Uji integrasi API menjalankan server sementara di port acak dengan `NEKO_STORE_PATH` sementara, sehingga **tidak menyentuh data produksi**. Uji mesin administrasi memakai waktu tetap (Jumat, 18 Desember 2026 10.00 WIB) agar hasil tanggal deterministik.

---

## ⚙️ Konfigurasi Environment (`server/.env`)

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `PORT` | tidak | `3000` | Port server Express. |
| `GEMINI_API_KEY` | ya | — | API key Gemini. Hanya dibaca di sisi server. Placeholder (`your_api_key_here`, kosong) dianggap belum dikonfigurasi. |
| `GEMINI_MODEL` | tidak | `gemini-2.5-flash` | Model utama sesuai spesifikasi. |
| `GEMINI_FALLBACK_MODELS` | tidak | `gemini-3.5-flash-lite,gemini-flash-lite-latest` | Model cadangan bila model utama tidak tersedia untuk API key tersebut; model yang berhasil diingat selama server hidup. |
| `ALLOWED_ORIGINS` | tidak | `*` | `*` atau daftar origin dipisahkan koma, mis. `https://nekoweb.id,http://localhost:3000`. |
| `NEKO_STORE_PATH` | tidak | `server/data/store.json` | Lokasi penyimpanan pesanan & jadwal konsultasi. |
| `NEKO_HOLIDAYS` | tidak | kosong | Daftar hari libur nasional/cuti bersama `YYYY-MM-DD` dipisahkan koma, mis. `2026-12-25,2027-01-01`. Bila kosong, estimasi tidak mengurangi hari libur dan **mencantumkan catatan tersebut di balasan**. |

---

## 🧩 Bagian 1 — Ekstraksi & Pemisahan Layer

- Sumber: `assets/raw/character.png` → hasil: 6 layer di `public/assets/character/`.
- Semua layer berukuran kanvas **2048×2048** dengan koordinat identik sehingga cukup ditumpuk dengan `position: absolute`.
- Pemisahan memakai segmentasi warna/bentuk (rambut pink, telinga, kacamata bulat, pita, kaus kaki) + pembersihan alpha (`rembg` untuk latar putih).
- Verifikasi visual tersedia di `preview-layers.html`: toggle tiap layer, latar terang/gelap, penggeser opacity, dan mode komposit.

## 🎭 Bagian 2 — Animator Karakter

`window.NekoCharacterAnimator` (dipakai di `test-animation.html` dan oleh widget):

```js
const animator = new NekoCharacterAnimator(container, { basePath: '/assets/character' });
animator.setState('idle');       // 'idle' | 'listening' | 'thinking' | 'speaking'
```

- **idle** — kedip acak, telinga berkedut halus, kepala mengangguk pelan.
- **listening** — telinga terangkat, mata membesar mengikuti kursor.
- **thinking** — kelopak menyipit, telinga bergetar, indikator berpikir.
- **speaking** — mulut/rahang & telinga berirama mengikuti output.
- Menghormati `prefers-reduced-motion`, tidak error bila pointer keluar dari child element, dan hanya memakai `transform`/`opacity` untuk performa.

### 🎯 Kalibrasi Titik Telinga, Mata & Koordinat Layer

- **Pangkal telinga (interaktif):** buka `http://localhost:3000/test-animation.html`, geser slider **Ear Left Origin X/Y** dan **Ear Right Origin X/Y** sampai telinga berputar tepat di pangkalnya, lalu salin nilainya ke variabel CSS di `public/css/character-animation.css`:
  ```css
  --ear-left-origin: 26.8% 22.1%;   /* default terkalibrasi untuk gambar ini */
  --ear-right-origin: 83.0% 25.9%;
  ```
  Nilai default di atas dihitung dari posisi pangkal telinga sebenarnya pada kanvas 2048×2048 (bukan angka generik), dan tetap bisa diubah lewat variabel CSS tersebut.
- **Batas gerak bola mata:** `maxOffset` default `4` px pada panggung acuan 220 px (rentang disarankan 3,5–4,5 px), diatur lewat slider **maxOffset (px)** di halaman uji atau `new NekoCharacterAnimator(el, { maxOffset: 4 })` / `animator.setMaxOffset(4)`. Offset efektif diskalakan otomatis: `maxOffset × (lebar panggung / 220)`.
- **Koordinat layer:** bila mengganti gambar sumber, sesuaikan poligon di bagian atas `scripts/split_layers.py` (`EAR_LEFT_POLY`, `EAR_RIGHT_POLY`, `SOCKET_LEFT`, `SOCKET_RIGHT`, `BOW_POLY`, area kelopak) lalu jalankan ulang dengan `--debug-dir tmp/debug` untuk memeriksa masker. Semua layer tetap 2048×2048 dengan koordinat identik sehingga tidak bergeser.

## 💬 Bagian 3 — Widget UI

- **Launcher** 64×64 dengan maskot mini, titik online hijau, dan badge belum dibaca.
- **Jendela chat** 380×600 (responsif hingga layar 360×600), animasi scale + fade, tombol reset (↺) dan perkecil (—).
- **Pesan** mendukung markdown dasar: **bold**, *italic*, `inline code`, blok kode, heading, list, blockquote, tautan, dan garis pemisah.
- **Streaming SSE** dari `/api/chat` dengan indikator mengetik dan transisi state maskot: `listening → thinking → speaking → idle`.
- **Emoji picker**, **Shift+Enter** untuk baris baru, **Enter** untuk kirim, riwayat di `sessionStorage` (maks. 12 pesan terakhir dikirim ke server).
- **Quick chips**: `⏱ Estimasi`, `📦 Pesan Jasa`, `📅 Jadwal Konsultasi`, `🔎 Cek Status` membuka **panel aksi** di dalam jendela widget; `❓ FAQ` mengirim pertanyaan cepat. Saran cepat bisa disembunyikan/dimunculkan lewat tombol **⚡ Saran**.
- **Panel aksi** memiliki 4 tab formulir dengan validasi di sisi klien dan pesan error yang ramah; tombol `Esc` atau klik latar menutup panel.
- **API publik**:

```js
window.nekoChat.open();
window.nekoChat.close();
window.nekoChat.reset();
window.nekoChat.sendMessage('Halo Neko!');
```

## 🔌 Bagian 4 — Backend & Streaming

### `GET /api/health`

Mengembalikan status server, model terkonfigurasi/aktif, ketersediaan knowledge base, daftar aksi administrasi, dan `etaEngine` — tanpa membocorkan API key.

### `POST /api/chat` — SSE streaming

Request:

```json
{ "messages": [ { "role": "user", "content": "Apa itu chatbot AI?" } ] }
```

- Maks. **1000 karakter** per pesan pengguna, maks. **40 pesan** per body, hanya role `user`/`assistant`, hanya **12 pesan terakhir** yang dikirim ke Gemini.
- Rate limit: **20 permintaan/menit/IP**.
- Balasan sukses berupa `text/event-stream`:

```text
data: {"chunk":"Halo! 🐾"}

data: {"chunk":" ..."}

data: [DONE]

```

- **Perintah administrasi dikenali lebih dulu** oleh `admin-engine.js` dan dialirkan sebagai SSE deterministik (event pertama berisi metadata `{"action":{"type":"...","ok":true}}`), **tanpa memanggil Gemini** dan tetap berfungsi meski API key belum diisi.
- Kesalahan validasi/konfigurasi sebelum stream dimulai dikembalikan sebagai JSON biasa (`400`/`429`/`503`/`502`/`504`) dengan pesan ramah.

### `POST /api/admin/action` — REST aksi administrasi

Rate limit terpisah: **30 permintaan/menit/IP**.

```json
{
  "action": "buat_pesanan",
  "payload": {
    "name": "Budi Santoso",
    "contact": "081234567890",
    "package": "bisnis",
    "pages": 8,
    "complexity": "standar",
    "addons": ["chatbot"],
    "notes": "dominan pink"
  }
}
```

Respons selalu JSON:

```json
{
  "ok": true,
  "action": "buat_pesanan",
  "reply": "✅ Pesanan berhasil dibuat ...",
  "data": { "order": { "code": "NW-20261218-001", "...": "..." } }
}
```

Aksi valid: `estimasi`, `buat_pesanan`, `status_pesanan`, `batal_pesanan`, `jadwal_konsultasi`, `ringkasan_admin`. Aksi/payload tidak valid → `400` JSON. Kegagalan logika (mis. data kurang, kontak salah) tetap `200` dengan `ok: false` dan `reply` berisi panduan.

---

## 🤖 Mode Administrasi & Prediksi Estimasi Waktu (gaya LISA)

Neko Assistant tidak hanya menjawab pertanyaan — ia bertindak sebagai asisten administrasi: **mengenali niat → mengeksekusi aksi → meringkas hasil**. Semua angka, kode, dan tanggal berasal dari mesin server (`server/admin-engine.js`), bukan karangan AI.

### Daftar aksi

| Aksi | Contoh perintah chat | Panel widget |
| --- | --- | --- |
| `estimasi` | `Hitung estimasi paket Bisnis 8 halaman + chatbot` | ⏱ Estimasi |
| `buat_pesanan` | `Buat pesanan paket Bisnis a.n. Budi Santoso, WA 081234567890, 8 halaman + chatbot, catatan: dominan pink` | 📦 Pesan Jasa |
| `jadwal_konsultasi` | `Jadwalkan konsultasi a.n. Sari, WA 081234567890, Senin jam 14.30, topik: toko online` | 📅 Jadwal Konsultasi |
| `status_pesanan` | `Cek status NW-20261218-001` atau `Cek status konsultasi KS-20261218-001` | 🔎 Cek Status |
| `batal_pesanan` | `Batalkan pesanan NW-20261218-001, WA 081234567890` | via chat |
| `ringkasan_admin` | `Ringkasan admin` | via chat |

### Model harga & durasi

| Paket | Harga | Durasi dasar | Halaman termasuk | Revisi |
| --- | --- | --- | --- | --- |
| **Starter** | Rp 1.500.000 | 5 hari kerja | 1 | 1× |
| **Bisnis** | Rp 3.500.000 | 10 hari kerja | 6 | 3× |
| **Premium** | Rp 7.000.000 | 18 hari kerja | 12 | 5× |

- **Halaman tambahan:** Rp 150.000/halaman (+0,5 hari kerja/halaman), maks. 200 halaman. Jika jumlah halaman di bawah jatah paket, dipakai jatah paket (tanpa pengurangan harga).
- **Add-on:**

| Key | Label | Harga | Tambahan hari |
| --- | --- | --- | --- |
| `chatbot` | Chatbot AI lanjutan | Rp 750.000 | 2 |
| `whatsapp` | Integrasi WhatsApp | Rp 500.000 | 1 |
| `toko_online` | Toko online | Rp 1.500.000 | 4 |
| `booking` | Sistem booking/reservasi | Rp 1.000.000 | 3 |
| `pembayaran` | Integrasi pembayaran | Rp 1.000.000 | 3 |
| `seo` | Optimasi SEO | Rp 500.000 | 1 |
| `prioritas` | Dukungan prioritas 30 hari | Rp 500.000 | 0 |

- **Kompleksitas:**

| Key | Label | Pengali biaya | Pengali durasi | Catatan |
| --- | --- | --- | --- | --- |
| `standar` | Standar | ×1 | ×1 | Alur normal |
| `tinggi` | Tinggi | ×1,15 (+15%) | ×1,25 | Banyak fitur kustom |
| `mendesak` | Mendesak/Express | ×1,35 (+35%) | ×0,75 | Prioritas pengerjaan |

**Rumus:**

```text
subtotal       = harga_paket + (halaman_tambahan × 150.000) + Σ harga_addon
total_biaya    = bulatkan_ke_ribuan(subtotal × pengali_biaya_kompleksitas)   // belum termasuk PPN

durasi_proyek  = ceil((hari_dasar_paket + halaman_tambahan × 0,5 + Σ hari_addon) × pengali_durasi)
antrean_hari   = min(10, ceil(Σ sisa_hari_pesanan_aktif / 5))
total_hari     = durasi_proyek + antrean_hari
```

- **Hari kerja:** Senin–Jumat, jam operasional 09.00–17.00 WIB. Permintaan setelah pukul 17.00 WIB atau di akhir pekan mulai dihitung pada hari kerja berikutnya.
- **Pesanan aktif** (menambah antrean): status `menunggu_konfirmasi`, `antre`, `dikerjakan`, `revisi`; sisa hari diambil dari `remainingDays` pesanan.
- **Tanggal selesai** = hari kerja ke-`(antrean + durasi proyek)` dihitung dari hari mulai efektif.
- **Rentang wajar:** optimis = `durasi × 0,9` hari kerja; pesimis = `durasi + ceil(durasi × 0,15)` hari kerja (keduanya tetap ditambah antrean).
- **Hari libur nasional** hanya dilewati jika `NEKO_HOLIDAYS` diisi; jika tidak, balasan selalu menyebut bahwa hari libur nasional belum diperhitungkan.
- Estimasi bukan penawaran resmi.

**Contoh:** paket Bisnis, 8 halaman, add-on Chatbot AI lanjutan, kompleksitas Standar, antrean kosong, diminta Jumat 18 Desember 2026 pukul 10.00 WIB:

- Biaya: Rp 3.500.000 + (2 × Rp 150.000) + Rp 750.000 = **Rp 4.550.000**.
- Durasi: 10 + 1 + 2 = **13 hari kerja** → perkiraan selesai **Selasa, 5 Januari 2027**.

### Kode & status

- Kode pesanan: `NW-YYYYMMDD-NNN` (urut per hari, mis. `NW-20261218-001`).
- Kode jadwal konsultasi: `KS-YYYYMMDD-NNN`.
- Status pesanan: `menunggu_konfirmasi` (5%), `antre` (15%, status awal), `dikerjakan` (55%), `revisi` (80%), `selesai` (100%), `dibatalkan` (0%).
- Pembatalan membutuhkan **kode + kontak yang sama**; pesanan berstatus `selesai`/`dibatalkan` tidak dapat dibatalkan lagi (pembatalan berulang bersifat idempoten).
- Status dapat dicari dengan kode, atau dengan kontak terdaftar (hanya mengembalikan data milik kontak tersebut).

### Jadwal konsultasi

- Gratis, durasi **30 menit**, Senin–Jumat.
- Slot: `09:00–11:30` dan `13:00–16:30` WIB, setiap 30 menit (14 slot per hari).
- Slot yang sudah lewat, akhir pekan, atau jam di luar slot ditolak dengan saran slot terdekat (pencarian hingga 14 hari ke depan).
- Satu slot hanya untuk satu pendaftar; pendaftaran ulang oleh kontak yang sama pada slot yang sama bersifat idempoten (mengembalikan kode yang sama).
- Jika kontak berupa nomor telepon, kanal default `WhatsApp`; jika email, default `Google Meet`. Kanal dapat diisi `WhatsApp`, `Google Meet`, atau `Telepon`.

### Privasi & penyimpanan

- Kontak **selalu dimasking** saat ditampilkan: nomor `081234567890` → `+62 812-****-7890`, email `sari@example.com` → `s***@example.com`.
- Cek status dengan kontak orang lain atau pembatalan dengan kontak salah tidak membocorkan nama/status pesanan.
- `ringkasan_admin` hanya menampilkan angka agregat (jumlah pesanan per status, antrean aktif, konsultasi mendatang, paket terlaris) tanpa nama/kontak.
- Pesanan & jadwal disimpan di server pada `server/data/store.json` (atau `NEKO_STORE_PATH`) dengan penulisan atomik (file sementara lalu rename). Folder `server/data/` sudah masuk `.gitignore`.
- Riwayat obrolan biasa tetap hanya di `sessionStorage` browser dan tidak disimpan server.

### Parsing bahasa alami

`tryHandleText` di `admin-engine.js` mengenali pola perintah Indonesia untuk aksi di atas (paket, halaman, add-on, kompleksitas, nama via `a.n.`/`nama:`, kontak WA/email, tanggal relatif seperti `besok`/`Senin`/`25 Desember`, jam `14.30`/`14:30`, kode `NW-`/`KS-`). Kalimat yang tidak dikenali sebagai aksi diteruskan ke Gemini. Pertanyaan umum seperti "Apa itu chatbot AI?" atau "Bagaimana cara embed widget?" tidak salah ditangkap sebagai aksi.

---

## 🔗 Embed di Website Lain (1 Baris)

```html
<script src="http://localhost:3000/js/neko-embed.js" defer></script>
```

Loader otomatis:

1. Menyisipkan `<div id="neko-widget-root">` di `document.body`.
2. Memuat CSS animator + CSS widget dan skrip `character-animator.js` lalu `chatbot-ui.js` dari root yang sama dengan `neko-embed.js`.
3. Mengatur `window.NekoChatbotConfig.apiUrl` ke `<root>/api/chat`; URL aksi administrasi diturunkan otomatis menjadi `<root>/api/admin/action`.
4. Membuat instance `window.nekoChat`.

Konfigurasi opsional sebelum script embed dimuat:

```html
<script>
  window.NekoChatbotConfig = {
    greeting: 'Halo! Aku Neko, asisten virtual E-LPG Rayhan. Ada yang bisa dibantu? 😺',
    brandTitle: 'Neko • E-LPG Rayhan',
    brandSubtitle: 'Asisten Gas 3 kg • Online',
    quickReplies: [
      { label: '💰 Harga Gas 3 kg', text: 'Berapa harga gas 3 kg sekarang?' },
      { label: '🛒 Cara Pesan', text: 'Bagaimana cara memesan gas 3 kg?' }
    ],
    badge: true,
    storageKey: 'neko-assistant-history-v1'
  };
</script>
<script src="http://localhost:3000/js/neko-embed.js" defer></script>
```

Untuk produksi, ganti `http://localhost:3000` dengan domain server Anda dan atur `ALLOWED_ORIGINS` di `server/.env` bila ingin membatasi origin. CORS sudah mengizinkan `GET`, `POST`, `OPTIONS` dengan header `Content-Type` dan `Accept`.

---

## 🔐 Keamanan & Batasan

- `GEMINI_API_KEY` hanya ada di `server/.env` dan tidak pernah dikirim ke browser; `/api/health` tidak mengembalikan key.
- `.env` tidak di-commit; hanya `.env.example` berisi placeholder yang disertakan.
- Rate limit: `/api/chat` 20/menit/IP, `/api/admin/action` 30/menit/IP; body JSON dibatasi 128 KB.
- System instruction membatasi Neko hanya menjawab topik E-LPG Rayhan (bukan NekoWeb), melarang mengarang harga/stok/kode, dan melarang mengaku sudah membuat/membatalkan pesanan dari chat.
- **Deployment E-LPG:** `NEKO_ADMIN_ENGINE=off` menonaktifkan mesin administrasi LISA dan endpoint `/api/admin/action` (404). Harga & stok diambil dari `ELPG_META_URL` (default `http://localhost:8080/api/v1/meta`) setiap permintaan dengan cache 60 detik; bila API Laravel mati, Neko memakai knowledge base.
- **Batasan yang disengaja:** penyimpanan berupa file JSON lokal (cocok untuk demo/skala kecil, bukan multi-instance/cluster); belum ada autentikasi admin untuk `ringkasan_admin` maupun pembatalan (verifikasi hanya kode + kontak); hari libur nasional tidak otomatis diperbarui kecuali melalui `NEKO_HOLIDAYS`; estimasi bersifat indikatif, bukan penawaran resmi.

---

## 🧪 Pengujian & Verifikasi

### Otomatis

- `node test-admin-engine.js` — **32 tes**: aritmetika hari kerja/libur/antrean, estimasi biaya & durasi untuk semua paket/kompleksitas, batas validasi, pembuatan pesanan + kode urut, masking kontak, cek status (kode/kontak/salah kontak), pembatalan (validasi + idempoten + sudah selesai), konsultasi (valid, idempoten, slot terisi + saran, akhir pekan/jam lewat, kanal email), ringkasan admin tanpa PII, parser bahasa alami, aksi tak dikenal.
- `node test-api.js` — **19 tes**: health tanpa bocor key, seluruh aksi REST `/api/admin/action` (sukses/gagal/400), SSE `/api/chat` untuk aksi & validasi, pesan biasa tanpa key → 503 JSON, preflight CORS, 404 API, rate limit 429, pembersihan store sementara. Tes ini menyalakan `NEKO_ADMIN_ENGINE=on` khusus di proses uji.

### Manual (browser)

- E-LPG Rayhan: widget tampil di `/login`, `/dashboard`, `/dasbor` (satu instance, header "Neko • E-LPG Rayhan", chip Harga/Cara Pesan/Stok/Jam Buka/Lokasi/Pembayaran); klik chip Harga menjawab Rp 22.000 + stok live dari `/api/v1/meta`; pertanyaan di luar topik (mis. pembuatan website) ditolak; `/chat` tidak memuat widget.
- Opsional LISA (`NEKO_ADMIN_ENGINE=on`): panel aksi 4 tab, validasi form, estimasi/pesanan/konsultasi/status, perintah chat aksi streaming deterministik.
- Mobile via iframe 390×844 dan 360×600: jendela tetap di dalam viewport (kiri 12 px, lebar mengikuti viewport tanpa tertutup scrollbar), tidak ada overflow horizontal dari widget.

---

## 🛠️ Kustomisasi Knowledge Base

Ubah isi `server/knowledge-base.md`. Setiap permintaan `/api/chat` non-aksi menyisipkan file tersebut ke system instruction Gemini (dibaca ulang tiap permintaan), jadi perubahan langsung terasa tanpa restart. Jangan menaruh data sensitif (API key, data pelanggan) di knowledge base.

---

## ❗ Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| `/api/health` → `aiConfigured: false`, chat membalas 503 | `GEMINI_API_KEY` belum diisi atau masih placeholder di `server/.env`. Isi key asli lalu restart server. |
| Log server menyebut model default tidak tersedia lalu memakai `gemini-3.5-flash-lite` | API key belum memiliki akses ke `gemini-2.5-flash`; server otomatis memakai fallback dan mengingatnya. Atur `GEMINI_MODEL`/`GEMINI_FALLBACK_MODELS` bila perlu. |
| Pesan error koneksi AI sesekali muncul | Gangguan jaringan sementara ke Google; coba kirim ulang. UI menampilkan pesan ramah, bukan stack trace. |
| `EADDRINUSE` saat `npm start` | Port 3000 sudah dipakai proses lain; hentikan proses tersebut atau ubah `PORT` di `.env`. |
| Widget tidak muncul setelah embed | Pastikan URL `neko-embed.js` bisa diakses, tidak diblokir CSP halaman, dan server mengizinkan origin tersebut di `ALLOWED_ORIGINS`. |
| Data pesanan ingin direset | Hentikan server lalu hapus `server/data/store.json` (atau path `NEKO_STORE_PATH`). |

---

## 📌 Catatan Versi

### Deployment E-LPG Rayhan
- `etaEngine: disabled` (mesin LISA mati karena `NEKO_ADMIN_ENGINE=off`)
- `GET /api/health` → `adminEngine:false`, `actions:[]`, `liveMetaConfigured:true`
- Chat AI memakai knowledge base E-LPG Rayhan + `DATA LANGSUNG DARI APLIKASI E-LPG RAYHAN` (harga & stok dari `/api/v1/meta`)
- Aksi LISA (`estimasi`, `buat_pesanan`, `status_pesanan`, `batal_pesanan`, `jadwal_konsultasi`, `ringkasan_admin`) tetap tersedia bila `NEKO_ADMIN_ENGINE=on`
