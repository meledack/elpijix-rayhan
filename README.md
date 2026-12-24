# E-LPG Rayhan — Pangkalan Gas Pintar

**Satu codebase terintegrasi untuk pangkalan gas E-LPG Rayhan.**

E-LPG Rayhan adalah produk utama: aplikasi pangkalan (Laravel + MySQL + Blade) dengan **Dasbor Pintar** modern yang disajikan langsung di `/dasbor`, didukung mesin AI/ML untuk LISA, prediksi permintaan, simulasi, dan audit anomali.

| Bagian | Folder | Peran | Stack |
| --- | --- | --- | --- |
| **Aplikasi pangkalan E-LPG Rayhan** | `apps/pangkalan` | Pembukuan, pesanan COD, pelanggan, stok, laporan, pengguna, REST API v1 | Laravel 13 + MySQL + Blade + Tailwind |
| **Dasbor Pintar E-LPG Rayhan** | `apps/elpijix/frontend` | Dasbor modern: hero 3D tabung, stok, transaksi, pesanan, LISA, prediksi, audit anomali, perencanaan | React + TypeScript + Vite + Three.js + Framer Motion |
| **Mesin AI & ML** | `apps/elpijix/backend` | LISA dua arah, prakiraan, what-if, klaster, deteksi anomali | FastAPI + SQLAlchemy + scikit-learn |
| **REST API Pangkalan** | `apps/pangkalan` | API v1 untuk produk, pelanggan, pesanan, transaksi, stok, dashboard | Laravel Sanctum (Bearer token) |
| **AI Platform** | `apps/pangkalan/ai-platform` | Lapisan AI keuangan pangkalan (opsional) | FastAPI + React |
| **ML Service** | `apps/pangkalan/ml-service` | Prediksi permintaan, risiko stok, anomali | FastAPI + NumPy |
| **Neko Assistant** | `apps/neko-assistant` | Chatbot E-LPG Rayhan: maskot kucing beranimasi, streaming Gemini, knowledge base E-LPG + harga/stok live dari API Laravel | Express + Gemini + JS vanilla |

Nama **ELPIJI-X** dipertahankan sebagai nama internal mesin visual dan AI di folder `apps/elpijix`; merek yang tampil di antarmuka adalah **E-LPG Rayhan**. Integrasi dilakukan lewat satu struktur folder, dokumentasi bersama, launcher terpadu, portal, REST API Pangkalan, dan dasbor modern yang disajikan Laravel.

---

## Fitur Utama: CRUD, Machine Learning, SWOT

- **CRUD** - Data operasional dapat dibuat, dibaca, diubah, dan dihapus dari dasbor maupun API: transaksi & stok (`/api/transactions`, `/api/stocks`), pesanan & pelacakan (`/api/orders`), target dana (`/api/goals`), anggaran kategori (`/api/budgets`), jadwal rutin (`/api/recurring`), serta resource pangkalan Laravel (`pelanggan`, `produk`, `pesanan`, `transaksi`, `pengajuan_stok`, `pengguna`). Tersedia di menu Ruang Kerja: **Transaksi & Stok** (`/app/transactions`) dan **Target & Budget** (`/app/planning`).
- **Machine Learning** - Mesin ML empat pilar (`scikit-learn` dengan fallback NumPy) menyediakan prakiraan arus kas, deteksi anomali, klaster pola, simulasi what-if, prediksi kategori, dan prediksi profit lewat endpoint `/api/ml/*` (`insights`, `preview`, `forecast`, `retrain`, `anomalies`, `simulate`, `predict-category`, `profit-prediction`). Tampil di halaman **Prediksi ML** (`/app/ml`).
- **SWOT** - Halaman **Analisis SWOT** (`/app/swot`, menu Ruang Kerja untuk admin & petugas) memanggil `GET /api/swot` yang menghitung otomatis Strengths, Weaknesses, Opportunities, Threats beserta skor 0-100, matriks strategi SO/WO/ST/WT, dan dasar data live (stok, transaksi, target dana, anggaran, jadwal rutin, status model ML).

---

## Struktur Repository

```text
elpijix-rayhan/
├── apps/
│   ├── elpijix/                 # ELPIJI-X
│   │   ├── backend/             # FastAPI (port 8000)
│   │   ├── frontend/            # React/Vite (port 5180)
│   │   ├── android/             # Capacitor Android project
│   │   └── scripts/
│   └── pangkalan/               # E-LPG Rayhan (Laravel 13)
│       ├── app/
│       │   ├── Http/Controllers/Api/V1/   # REST API
│       │   ├── Http/Requests/Api/V1/      # Form Request
│       │   └── Http/Resources/            # API Resource
│       ├── routes/
│       │   ├── web.php          # UI Blade
│       │   └── api.php          # REST API v1
│       ├── ai-platform/         # AI platform opsional
│       └── ml-service/          # ML service opsional
│   └── neko-assistant/           # Chatbot mengambang (port 3000)
│       ├── public/              # Widget: js/, css/, assets/character/
│       ├── server/              # Express: /api/chat, /api/admin/action
│       └── scripts/             # Split layer maskot (Python)
├── docs/
│   ├── ARSITEKTUR.md
│   ├── INTEGRASI.md
│   └── REST-API.md
├── portal/                      # Halaman portal integrasi
├── scripts/                     # Launcher PowerShell
├── start-all.ps1
└── README.md
```

---

## Arsitektur Singkat

```text
                    ┌──────────────────────────────────────────┐
                    │        E-LPG Rayhan · :8080              │
                    │  Laravel · Blade · MySQL `gas_rayhan`    │
                    │  REST API v1 · Sanctum                   │
                    │  /dasbor → React SPA (storage/app)       │
                    └───────────────────┬──────────────────────┘
                                        │
                    ┌───────────────────▼──────────────────────┐
                    │     Mesin AI & ML · FastAPI :8000        │
                    │  LISA · prakiraan · what-if · anomali    │
                    │  SQLite (data pilot dasbor)              │
                    └──────────────────────────────────────────┘

        Opsional: AI Platform :8020 / :5174 · ML Service :8100
```

- **E-LPG Rayhan** adalah aplikasi utama dan pintu masuk resmi pangkalan.
- **Dasbor Pintar V12 Unified Command Center** disajikan Laravel di `http://localhost:8080/dasbor` dan hanya bisa dibuka dari sesi pangkalan. **Login tunggal** ada di `http://localhost:8080/login` (email + password + Ingat saya); semua peran diarahkan ke `/dasbor/auth?peran=admin|petugas|warga`, lalu React bertukar token HMAC short-lived dengan FastAPI (`POST /api/auth/bridge`) untuk membuka `/dasbor/app` tanpa mengetik ulang password. Satu shell V12 memuat halaman inti (Ringkasan, Analitik, Dompet & Kartu, Pantauan Live) dan halaman operasional di panel **Ruang Kerja** (Transaksi & Stok, Lacak Pengantaran, LISA AI, Prediksi & Simulasi, Analisis SWOT, Target & Budget, Audit & Pengawasan). Untuk pengembangan cepat, versi Vite tersedia di `http://localhost:5180`.
- **Ringkasan V12 membaca MySQL nyata** lewat snapshot bertanda tangan HMAC dari endpoint internal Laravel `GET /api/internal/v12/dashboard` (saldo, KPI, arus kas, stok, transaksi/pesanan terbaru). Data SQLite FastAPI tetap menjadi sumber untuk kuota, target, budget, LISA AI, ML, dan halaman operasional; bila Laravel tidak dapat dihubungi, dasbor kembali memakai data SQLite.
- **REST API Pangkalan** adalah jalur integrasi resmi: aplikasi lain (mobile, dashboard, atau layanan AI) dapat memakai token Sanctum untuk membaca/menulis data pangkalan.
- **AI Platform** dan **ML Service** adalah layanan pendukung milik E-LPG Rayhan; keduanya opsional.
- **Neko Assistant** (`apps/neko-assistant`, port 3000) adalah chatbot mengambang dengan maskot kucing beranimasi. Widget-nya di-embed otomatis di seluruh halaman Laravel E-LPG Rayhan (kecuali `/chat`) dan di Dasbor Pintar React, memanggil API streaming `/api/chat` serta aksi administrasi `/api/admin/action`.

Detail lengkap ada di [`docs/ARSITEKTUR.md`](docs/ARSITEKTUR.md) dan [`docs/INTEGRASI.md`](docs/INTEGRASI.md).

---

## Port & URL

| Layanan | URL | Keterangan |
| --- | --- | --- |
| **E-LPG Rayhan** | http://localhost:8080 | Aplikasi pangkalan (Laravel + Blade) |
| **Dasbor Pintar (V12)** | http://localhost:8080/dasbor | Dasbor V12 Unified Command Center, disajikan Laravel di balik sesi `/login`; setelah masuk otomatis ke `/dasbor/app` |
| Dasbor Pintar (dev) | http://localhost:5180 | Vite dev server untuk pengembangan cepat |
| Mesin AI & ML | http://localhost:8000/docs | Swagger FastAPI (LISA, prediksi, audit) |
| REST API Pangkalan | http://localhost:8080/api/v1 | API JSON + Sanctum |
| REST API Health | http://localhost:8080/api/v1/health | Cek status API publik |
| Portal integrasi | http://localhost:5500 | Halaman penghubung ekosistem |
| **Neko Assistant** | http://localhost:3000 | Server widget + API chatbot mengambang |
| Neko Assistant — Health | http://localhost:3000/api/health | Status server & kesiapan Gemini |
| AI Platform | http://localhost:8020/docs | Opsional |
| ML Service | http://localhost:8100/docs | Opsional |

---

## Quick Start

### 1. Mesin Dasbor (ELPIJI-X)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-elpijix.ps1
```

Atau manual:

```powershell
cd apps\elpijix\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000

cd ..\frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5180
```

#### Pelacakan Pengantaran Live

Dasbor Pintar (E-LPG Rayhan) menyediakan halaman `/app/tracking` untuk semua peran
dengan peta OpenFreeMap (MapLibre GL JS):

- **Warga** melihat daftar pesanan sendiri, memantau posisi kurir, jejak GPS, jarak,
  dan estimasi tiba, serta dapat menetapkan/memindahkan titik tujuan lewat GPS
  perangkat atau ketuk peta (GPS opsional, tanpa data palsu).
- **Petugas/Admin** memproses pesanan (`Menunggu` → `Diproses` → `Diantar` →
  `Selesai`), membatalkan pesanan aktif, dan mengirim posisi kurir nyata dari GPS
  perangkat (siaran langsung tiap ±4 detik) atau ketuk peta saat status `Diantar`.
- Estimasi jarak/ETA memakai garis lurus (haversine, asumsi 18 km/jam): sumber
  `courier` bila GPS kurir tersedia, `pangkalan` bila belum, dan `null` setelah
  pesanan selesai/dibatalkan. Estimasi ini bukan rute jalan.
- Tanpa pesanan, halaman menampilkan zero-state tanpa seed atau posisi palsu.

Endpoint backend (JWT):

| Metode | Endpoint | Akses |
| --- | --- | --- |
| `GET` | `/api/orders/{id}/tracking` | pemilik pesanan, admin, petugas |
| `POST` | `/api/orders/{id}/location` | admin/petugas; hanya saat status `Diantar` (selain itu `409`) |
| `POST` | `/api/orders/{id}/destination` | pemilik pesanan atau admin/petugas; pesanan final `409` |
| `PATCH` | `/api/orders/{id}/status` | admin/petugas (alur status pesanan) |
| `POST` | `/api/orders` | warga; menerima `destination_lat`/`destination_lon` berpasangan (opsional) |

Koordinat pangkalan (`CylinderStock.latitude/longitude`) diisi dari `PANGKALAN_GEO`
dan migrasi SQLite aditif (`_migrate_sqlite_additive`) menambahkan kolom/tabel
tracking pada database lama tanpa menghapus data. Setiap titik GPS kurir dicatat di
`order_tracking_points`; mulai berbagi lokasi pertama dan perubahan tujuan tercatat
di audit (`order.tracking_start`, `order.destination`). `/api/meta` menyertakan
`nav_tabs` keenam (`/app/tracking`) dan ringkasan `delivery_tracking`.

### 2. E-LPG Rayhan

Prasyarat: PHP 8.4.1+, Composer, MySQL/MariaDB (XAMPP), database `gas_rayhan`.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-pangkalan.ps1
```

Atau manual:

```powershell
cd apps\pangkalan
composer install
copy .env.example .env   # jika .env belum ada
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=0.0.0.0 --port=8080
```

### 3. Dasbor Pintar (disajikan Laravel)

```powershell
powershell -ExecutionPolicy Bypass -File .\build-dasbor.ps1
```

Atau manual:

```powershell
cd apps\elpijix\frontend
npm install
npm run build:laravel
```

Perintah ini membangun React dengan base `/dasbor/` lalu menyalin hasilnya ke
`apps\pangkalan\storage\app\dasbor`. Buka `http://localhost:8080/login`, masuk dengan
akun pangkalan, lalu browser diarahkan ke `/dasbor/auth?peran=...` dan otomatis masuk ke
shell V12 `/dasbor/app`. Untuk pengembangan cepat dengan hot reload, jalankan
`npm run dev -- --port 5180`.

Konfigurasi jembatan SSO (wajib agar login Laravel langsung membuka V12):

- `apps\pangkalan\.env`: isi `ELPIJI_BRIDGE_SECRET` dengan string acak minimal 32 karakter
  (disarankan 64 hex) dan opsional `ELPIJI_BRIDGE_TOKEN_TTL=300`.
- `apps\elpijix\backend\.env`: isi `ELPIJI_BRIDGE_SECRET` dengan **nilai yang sama persis**,
  lalu set `ELPIJI_LARAVEL_URL=http://127.0.0.1:8080` dan `ELPIJI_BRIDGE_TIMEOUT=2.5`.
- Jangan pernah commit `.env`. Tanpa secret yang sama, auto-login SSO tidak aktif dan
  halaman `/auth` menampilkan form login manual FastAPI untuk pengembangan.

### 4. Portal + semua aplikasi

```powershell
powershell -ExecutionPolicy Bypass -File .\start-all.ps1
```

### 5. AI Platform & ML Service (opsional)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-ai.ps1
```

Panduan dependensi ada di `apps/pangkalan/ai-platform/README.md` dan `apps/pangkalan/ml-service/README.md`.

### 6. Neko Assistant (chatbot mengambang)

```powershell
powershell -ExecutionPolicy Bypass -File .\start-neko.ps1
```

Atau manual:

```powershell
cd apps\neko-assistant\server
npm install
copy .env.example .env   # jika .env belum ada
# isi GEMINI_API_KEY di .env (placeholder: your_api_key_here)
npm start                # http://localhost:3000
```

- Widget tampil otomatis di halaman Laravel E-LPG Rayhan (`NEKO_CHAT_URL` di `apps/pangkalan/.env`, default `http://localhost:3000`) dan di Dasbor Pintar (`VITE_NEKO_CHAT_URL` di `apps/elpijix/frontend/.env`, default `http://localhost:3000`).
- Persona, sapaan, quick chips, dan knowledge base sudah disesuaikan untuk **E-LPG Rayhan** (gas 3 kg, harga, stok, cara pesan, COD, lokasi, jam buka). Harga & stok terbaru diambil dari API Laravel `GET /api/v1/meta` (atur lewat `ELPG_META_URL` di `apps/neko-assistant/server/.env`).
- Di Laravel, widget tidak dimuat di halaman `/chat` (chat penuh E-LPG AI tetap tersedia lewat tautan sidebar **Tanya E-LPG AI**). Tombol mengambang lama GasAI digantikan Neko Assistant agar tidak tumpang tindih.
- Tanpa `GEMINI_API_KEY`, balasan AI generatif nonaktif. Mesin administrasi gaya LISA (NekoWeb) dimatikan di deployment ini lewat `NEKO_ADMIN_ENGINE=off`; endpoint `/api/admin/action` tidak aktif.
- Detail fitur, kalibrasi maskot, endpoint, dan pengujian ada di [`apps/neko-assistant/README.md`](apps/neko-assistant/README.md).

---

## Akun Demo

### E-LPG Rayhan (aplikasi pangkalan)

| Peran | Email | Password |
| --- | --- | --- |
| Admin | `gugugaga@gmail.com` | `password` |
| Admin (demo lama) | `admin@gasrayhan.test` | `password` |
| Petugas | `haijamet@gmail.com` | `password` |
| Petugas (demo lama) | `kasir@gasrayhan.test` | `password` |
| Warga | `warga@gmail.com` | `password` |

Semua peran masuk lewat **satu halaman login** `/login` (email + password + Ingat saya),
lalu diarahkan otomatis ke `/dasbor/auth?peran=admin|petugas|warga` dan masuk ke shell V12
`/dasbor/app` melalui SSO HMAC. Role resmi di database adalah `admin`, `petugas`, `warga`;
data lama `kasir` dipetakan ke `petugas` dan `pelanggan` ke `warga` lewat migrasi. Tautan
`/` dan `/dashboard` lama juga mengarah ke halaman awal V12 sesuai peran; membuka
`/dashboard/<peran lain>` tetap menghasilkan `403`.

### Dasbor Pintar V12 (SSO Laravel ke FastAPI)

Tidak ada tabel akun terpisah di frontend. Semua akun staf/warga masuk lewat `/login`
Laravel; FastAPI membuat atau menyinkronkan akun SQLite (nama, email, peran) dari token
HMAC Laravel saat pertama kali membuka `/dasbor/auth`. Login manual FastAPI `/auth` tetap
tersedia untuk pengembangan backend, dan pendaftaran publik di sana selalu membuat akun
`warga`.

- **Shell V12:** rail kiri (desktop) / dock (mobile) untuk halaman inti sesuai peran
  ditambah tombol **Ruang Kerja**. Admin melihat 4 halaman inti (Ringkasan, Analitik,
  Dompet & Kartu, Pantauan Live); petugas dan warga hanya melihat 3 halaman tanpa
  Analitik, sehingga menu, tombol, pintasan keyboard, dan tur demo fitur admin tidak
  pernah tampil untuk mereka. Panel Ruang Kerja juga bisa dibuka dari ikon di header dan
  memuat halaman operasional sesuai peran: Transaksi & Stok, Lacak Pengantaran, LISA AI,
  Prediksi & Simulasi, Analisis SWOT, Target & Budget, dan Audit & Pengawasan.
- **Akses halaman & fitur admin:** `Analitik` dan `Audit & Pengawasan` hanya admin,
  `Analisis SWOT` hanya admin/petugas; peran lain melihat panel `403 - Akses ditolak` di
  dalam shell V12 saat membuka URL langsung. API khusus admin juga menolak petugas/warga
  dengan `403`: `GET /api/analytics/overview`, `GET /api/audit`,
  `GET /api/audit/audit-trail`, serta unduhan Excel `/api/bookkeeping/export.xlsx`
  (beserta aliasnya). Tombol **Unduh Excel** hanya dirender untuk admin.
- **Data:** ringkasan V12 menggabungkan snapshot MySQL Laravel (hero, KPI, arus kas, stok,
  transaksi/pesanan terbaru) dengan data SQLite FastAPI (kuota, target, budget, goals).
- **URL:** `/dasbor/app/<halaman>` menjadi sumber kebenaran halaman aktif; query seperti
  `/dasbor/app/transactions?tab=stok` dipertahankan untuk halaman legacy.
- **Logout:** tombol keluar mengirim form POST ke `/logout` Laravel dengan CSRF sehingga
  sesi Laravel dan token SPA berakhir bersama.

### REST API (contoh)

```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@gasrayhan.test","password":"password"}'
```

Gunakan `token` dari respons sebagai `Authorization: Bearer <token>`.

---

## REST API Pangkalan

Fitur utama:

- Autentikasi token **Laravel Sanctum**: register, login, logout, profil.
- CRUD **produk**, **pelanggan**, **pesanan**, **transaksi**, **stok masuk**, **pengajuan stok**.
- **Dashboard** ringkasan dan **laporan** agregat.
- Otorisasi berbasis peran: `admin`, `petugas`, `warga` (nilai lama `kasir`/`pelanggan` dimigrasikan otomatis).
- Validasi lewat **Form Request**, respons lewat **API Resource**, status HTTP standar.
- Dokumentasi lengkap: [`docs/REST-API.md`](docs/REST-API.md).

Contoh endpoint:

```text
GET    /api/v1/health
POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me
POST   /api/v1/auth/logout

GET    /api/v1/produk
POST   /api/v1/produk
GET    /api/v1/produk/{id}
PUT    /api/v1/produk/{id}
DELETE /api/v1/produk/{id}

GET    /api/v1/pelanggan
POST   /api/v1/pelanggan
GET    /api/v1/pesanan
POST   /api/v1/pesanan
PATCH  /api/v1/pesanan/{id}/status
GET    /api/v1/transaksi
POST   /api/v1/transaksi
GET    /api/v1/dashboard
GET    /api/v1/laporan/ringkasan
```

---

## Verifikasi

| Pemeriksaan | Status |
| --- | --- |
| Dasbor Pintar `npm run typecheck` | lolos |
| Dasbor Pintar `npm run build` | lolos |
| Dasbor Pintar `npm run build:laravel` | lolos, tersalin ke `storage/app/dasbor` |
| Mesin AI & ML `pytest tests -q` | 42/42 lolos (termasuk SSO `/api/auth/bridge`, merge snapshot MySQL, fallback SQLite, serta penolakan token salah/kedaluwarsa) |
| Mesin AI & ML `verify_e2e.py --skip-build` | 56/56 lolos (riwayat sebelum V12 Unified; skrip lama belum disesuaikan dengan SSO bridge) |
| E-LPG Rayhan REST API tests | 30/30 lolos (`tests/Feature/Api`, 152 assertion) |
| E-LPG Rayhan `php artisan test` (MySQL `gas_rayhan`, `DatabaseTransactions`) | 67/67 lolos, 519 assertion (termasuk `LoginRoleDashboardTest`, `V12InternalDashboardTest`, `RegresiAuditTest`) |
| Dasbor Pintar V12 di `/dasbor` | lolos; sesi Laravel membuka `/dasbor/auth?peran=...` dengan meta SSO + CSRF, React menukar token HMAC ke FastAPI lalu masuk `/dasbor/app`; `/dasbor` tanpa sesi diarahkan ke `/login`; FastAPI CORS mengizinkan origin `http://localhost:8080` & `http://127.0.0.1:8080`; tanpa exception JS |
| Karakter LISA di Dasbor Pintar | potret transparan 768px + crop wajah 320px tampil di nav dock, chat, landing, dan login; rig prosedural (kedip otonom, rig telinga kucing WebGL mesh-warp dengan kedutan mandiri + swivel pointer, parallax pointer, idle per ekspresi, efek suasana) tanpa error konsol |
| Ekspresi otomatis LISA | lolos; tanpa pemilih manual — `thinking` saat memproses lalu otomatis berganti ke Ceria/Tenang/Tersipu sesuai emosi SSE; kedip otomatis (layer `*-blink.webp`), transisi lintas ekspresi, dan sinkronisasi dari riwayat terakhir |
| Login tunggal & sesi Laravel | lolos; satu halaman `/login` (email + password + Ingat saya) untuk semua akun; `gugugaga@gmail.com` → `/dasbor/auth?peran=admin`, `haijamet@gmail.com` → `/dasbor/auth?peran=petugas`, `warga@gmail.com` → `/dasbor/auth?peran=warga`; `/` dan `/dashboard` lama redirect ke halaman awal peran; `/dashboard/<peran lain>` ditolak `403` (web & JSON); logout → `/login` |
| Login tunggal Dasbor Pintar (`/auth` manual) | lolos; form email+password + tab Daftar Akun Baru tanpa pemilih portal; akun pilot tetap bisa masuk manual untuk pengembangan FastAPI; halaman role lain menampilkan panel V12 `403 · Akses ditolak` |
| QA live Chrome headless V12 Unified (FastAPI `:8000` + Laravel `:8080`) | lolos; login Laravel 3 peran → auto SSO HMAC → `/dasbor/app`; ringkasan admin menampilkan saldo MySQL `-Rp10.704.000` dan stok `350`; 4 halaman inti + Ruang Kerja + halaman legacy (Transaksi & Stok, Analisis SWOT, Audit) berpindah tanpa error; logout form POST ke `/logout` Kembali ke `/login`; warga membuka `/dasbor/app/swot` dan `/dasbor/app/audit` melihat panel `403` V12; tanpa exception JS |
| Neko Assistant `npm test` (server) | lihat `apps/neko-assistant/README.md`; `test-admin-engine.js` 32/32 lolos, `test-api.js` 19/19 lolos (tes internal mengaktifkan `NEKO_ADMIN_ENGINE=on`) |
| Neko Assistant `GET /api/health` | `ok:true`, `aiConfigured:true` (dengan kunci di environment), `adminEngine:false`, `liveMetaConfigured:true`; chat nyata menjawab harga Rp 22.000 & stok 350 dari API Laravel |
| Embed Neko di Laravel & Dasbor Pintar | loader `neko-embed.js` + `NekoChatbotConfig` E-LPG ada di halaman `/login`, `/dashboard`, `/dasbor`; `/chat` tanpa widget Neko; build `build:laravel` lolos |
| Chatbot E-LPG | Pertanyaan harga/stok/cara pesan dijawab sesuai data E-LPG Rayhan (bukan NekoWeb); permintaan di luar topik ditolak dengan sopan |

---

## Catatan

- File `.env` disalin untuk kemudahan menjalankan proyek di mesin ini dan **tidak boleh** di-commit. Gunakan `.env.example` sebagai template.
- Android debug APK belum dapat dibangun di mesin ini karena Android SDK/Gradle tidak tersedia; `npx cap sync android` sudah berhasil, termasuk potret dan crop wajah LISA.
- Git CLI tersedia di lingkungan ini; perubahan di-commit dan di-push dari root repo.
- Merek utama yang tampil di UI adalah **E-LPG Rayhan** (Pangkalan Gas Pintar). **ELPIJI-X** dipertahankan sebagai nama internal mesin visual/AI di `apps/elpijix`; tidak ada branding lama seperti coffee/merchant yang dipertahankan.
- Dasbor Pintar V12 memakai snapshot MySQL Laravel (bertanda tangan HMAC) untuk ringkasan operasional (saldo, KPI, arus kas, stok, transaksi/pesanan terbaru) yang digabung dengan data SQLite FastAPI untuk kuota, target, budget, LISA AI, ML, dan halaman legacy. Bila Laravel tidak tersedia, ringkasan kembali ke SQLite.
- Karakter LISA memakai lima potret transparan WebP di `apps/elpijix/frontend/src/assets/lisa` (Normal, Ceria, Sedih, Kesal, Tersipu) dari karakter anime rambut pink berkacamata, ditambah layer mata tertutup `*-blink.webp` (512×512) untuk animasi kedip. Latar transparan; potret penuh dipakai di panel chat, landing, dan login, sedangkan crop wajah dipakai di nav dock dan avatar pesan. Ekspresi dipilih otomatis dari emosi SSE/riwayat (tanpa tombol pilih manual); rig prosedural menjalankan kedip acak, **rig telinga kucing WebGL mesh-warp** (peta bobot `assets/lisa/warp/*-warp.png`; tiap telinga menekuk dan berkedut otonom sesuai ekspresi serta menyimpang mengikuti pointer tanpa celah potongan), parallax pointer, gerak idle per ekspresi, dan efek suasana, dengan amplitudo diperkecil saat `prefers-reduced-motion` aktif. Karena seni sumber berupa lima potret datar, rig telinga ini bersifat deformasi gambar prosedural (bukan rig anatomi/Live2D berlayer penuh).
- Jika Windows **Smart App Control** memblokir DLL scikit-learn, mesin AI/ML otomatis beralih ke fallback NumPy dengan skema respons yang sama. `GET /api/health` menampilkan `engine` aktif (`scikit-learn` atau `numpy-fallback`).
- **Neko Assistant** disalin sebagai sub-aplikasi mandiri di `apps/neko-assistant` (tidak bergantung pada folder asal `yang harus di kerjakan`). Kunci API asli tidak pernah disimpan di `.env` repo; `apps/neko-assistant/server/.env` hanya berisi placeholder `your_api_key_here` dan diabaikan `.gitignore`. Data runtime aksi administrasi (`server/data/`) juga diabaikan dan tidak dibuat saat server sekadar berjalan.
- **Integrasi data E-LPG:** `apps/neko-assistant/server/knowledge-base.md` dan system instruction Gemini sudah diganti ke E-LPG Rayhan (gas 3 kg, COD, lokasi Palembang). `GET /api/v1/meta` di Laravel kini menyertakan `pangkalan` dan `gas_3kg` (harga dari `Setting::hargaGas3kg()`, stok total 3 kg), lalu backend Neko menyuntikkannya ke konteks AI dengan cache 60 detik.
- Di halaman `/chat`, widget Neko disembunyikan agar tidak menutupi antarmuka chat penuh; halaman cetak (`@media print`) juga menyembunyikannya. Di layar pelanggan ≤767px, posisi widget dinaikkan agar tidak tertutup bottom-nav.
