# Catatan Integrasi

Dokumen ini mencatat apa yang digabungkan, apa yang sengaja dipertahankan terpisah, dan cara memverifikasi hasilnya.

## 1. Yang Digabungkan

- **Satu folder root** `elpijix-rayhan` berisi kedua codebase.
- **Satu produk utama E-LPG Rayhan** dengan **Dasbor Pintar V12 Unified Command Center** React di `/dasbor`, disajikan Laravel dari `storage/app/dasbor` dan hanya terbuka dari sesi `/login` (SSO token HMAC ke FastAPI).
- **Satu README** dengan arsitektur, port, akun demo, dan quick start.
- **Satu set launcher** PowerShell untuk menjalankan mesin dasbor, E-LPG Rayhan, portal, dan layanan AI/ML.
- **Satu portal** statis sebagai pintu masuk E-LPG Rayhan.
- **Neko Assistant** (`apps/neko-assistant`) sebagai chatbot E-LPG Rayhan mengambang dengan maskot kucing beranimasi, streaming Gemini, knowledge base E-LPG, dan harga/stok live dari API Laravel; di-embed di Laravel (kecuali `/chat`) dan Dasbor Pintar React.
- **Dokumentasi arsitektur & integrasi** di `docs/`.
- **REST API Pangkalan** di `apps/pangkalan/routes/api.php` sebagai jalur integrasi resmi, ditambah endpoint internal `GET /api/internal/v12/dashboard` (HMAC) untuk snapshot MySQL ke FastAPI.
- **Build khusus Laravel** lewat `npm run build:laravel` / `.\build-dasbor.ps1`.

## 2. Yang Tidak Diubah

- UI, routing, state management, 3D viewer, dan animasi dasbor (kini bermerek E-LPG Rayhan); shell V12 menyatukan 4 halaman inti dan halaman legacy lewat panel Ruang Kerja.
- Backend FastAPI dan skema SQLite `elpijix_schema_v5` (ditambah sinkronisasi user dari SSO bridge dan penggabungan snapshot MySQL pada ringkasan V12).
- Seluruh halaman Blade, controller web, dan alur bisnis E-LPG Rayhan; halaman legacy dipertahankan dan kini dirender di dalam shell V12.
- Skema MySQL `gas_rayhan` yang sudah ada (kecuali tabel token Sanctum).
- Konfigurasi AI/ML yang sudah berjalan.

## 3. Pemetaan Folder

| Asal | Tujuan |
| --- | --- |
| `C:\pro\elpiji-x` | `apps/elpijix` |
| `C:\pro\e-lpg-rayhan` | `apps/pangkalan` |
| `e-lpg-rayhan\ai-platform` | `apps/pangkalan/ai-platform` |
| `e-lpg-rayhan\ml-service` | `apps/pangkalan/ml-service` |
| `yang harus di kerjakan` | `apps/neko-assistant` |

Dependency berat yang tidak portabel tidak disalin:

- `.venv` milik `ai-platform` dan `ml-service` (dibuat ulang dengan `python -m venv`).
- `node_modules` milik `ai-platform/frontend` (jalankan `npm install`).
- `.git` kedua proyek asli (riwayat tetap ada di folder asal).

Dependency yang disalin agar langsung dapat dijalankan:

- `apps/elpijix/frontend/node_modules`
- `apps/pangkalan/vendor`
- `.env` lokal kedua aplikasi (jangan di-commit)

## 4. Perubahan Konfigurasi

- E-LPG Rayhan dijalankan di **port 8080** (sebelumnya 8000) agar tidak bentrok dengan FastAPI mesin dasbor.
- **Dasbor Pintar V12** (satu shell untuk 4 halaman inti + Ruang Kerja) disajikan di `http://localhost:8080/dasbor`; asetnya dibangun dengan base `/dasbor/`. Halaman `/login` Laravel menjadi satu pintu masuk semua peran, lalu mengarah ke `/dasbor/auth?peran=...` dan otomatis membuka `/dasbor/app`.
- Jembatan SSO memakai `ELPIJI_BRIDGE_SECRET` yang **sama persis** di `apps/pangkalan/.env` dan `apps/elpijix/backend/.env` (minimal 32 karakter acak); `ELPIJI_LARAVEL_URL=http://127.0.0.1:8080` di backend FastAPI untuk mengambil snapshot MySQL. Tanpa secret yang sama, bridge gagal dan halaman login menampilkan tombol muat ulang portal.
- Vite dev server untuk pengembangan dasbor dijalankan di **port 5180**; preview build Laravel di **port 4173** (`npm run preview -- --host 127.0.0.1 --port 4173`).
- Portal di **port 5500**.
- AI Platform di **port 8020** (backend) dan **5174** (frontend).
- ML Service tetap di **port 8100**.
- Neko Assistant berjalan di **port 3000** (`.\start-neko.ps1`, juga dijalankan `.\start-all.ps1`).
- Laravel memuat widget Neko lewat `partials/neko-chat.blade.php` di `layouts/app.blade.php` (kecuali halaman `/chat`); alamat backend diatur `NEKO_CHAT_URL` di `apps/pangkalan/.env` (default `http://localhost:3000`).
- Dasbor Pintar memuat widget lewat komponen `NekoChatMount.tsx`; alamat backend diatur `VITE_NEKO_CHAT_URL` di `apps/elpijix/frontend/.env` (default `http://localhost:3000`). Setelah perubahan frontend, jalankan ulang `npm run build:laravel`.
- Tombol mengambang lama GasAI (`partials/chat-float.blade.php`) tidak lagi di-include di layout; halaman chat penuh `/chat` tetap tersedia lewat sidebar **Tanya E-LPG AI**.
- **Persona & data E-LPG:** `server/knowledge-base.md` + system instruction di `server/index.js` sudah diganti ke Neko E-LPG Rayhan. Harga & stok live diambil dari `GET /api/v1/meta` Laravel (`pangkalan`, `gas_3kg`), di-cache 60 detik; atur lewat `ELPG_META_URL`. Widget mengirim `greeting`, `brandTitle`, `brandSubtitle`, dan `quickReplies` E-LPG dari partial Blade dan `NekoChatMount.tsx`. Mesin administrasi LISA dimatikan dengan `NEKO_ADMIN_ENGINE=off`.

Nilai port dapat diubah lewat script launcher atau environment variable.

## 5. Keamanan

- Token Sanctum disimpan di tabel `personal_access_tokens` dan hanya ditampilkan sekali saat dibuat.
- Password di-hash dengan bcrypt.
- Endpoint tulis dibatasi middleware peran.
- FastAPI hanya menerima origin yang terdaftar di `ELPIJI_CORS_ORIGINS`; default dan `.env.example` mencakup Dasbor Pintar di `/dasbor` (`http://localhost:8080`, `http://127.0.0.1:8080`), Vite dev/preview (`5173`, `5180`, `4173`), serta aplikasi native.
- Aset dan halaman `/dasbor` hanya dilayani untuk sesi Laravel yang sudah login; tamu diarahkan ke `/login`.
- Jembatan SSO Laravel → FastAPI memakai token `base64url(payload).base64url(HMAC-SHA256)` berumur pendek (default 300 detik, klaim `sub`, `name`, `role`, `iat`, `exp`) yang ditandatangani `ELPIJI_BRIDGE_SECRET`; FastAPI menolak tanda tangan salah, token kedaluwarsa, atau klaim peran tidak valid. Query `?peran=` tidak bisa menaikkan hak akses: bila tidak cocok dengan peran sesi Laravel, Laravel me-redirect ke `/dasbor/auth?peran=<peran sesi>`.
- Endpoint internal `GET /api/internal/v12/dashboard` dilindungi signature HMAC (`X-Elpijix-Email`, `X-Elpijix-Role`, `X-Elpijix-Timestamp`, `X-Elpijix-Signature`) dengan toleransi ±120 detik dan validasi peran/akun; rate-limit 120/menit.
- Halaman dan fitur khusus admin tidak ditampilkan untuk petugas/warga: `Analitik` dan `Audit & Pengawasan` hanya admin, `Analisis SWOT` hanya admin/petugas. Menu, tombol, pintasan keyboard, dan tur demo admin tidak dirender untuk peran lain; akses URL langsung melihat panel `403 - Akses ditolak`. API khusus admin (`GET /api/analytics/overview`, `GET /api/audit`, `GET /api/audit/audit-trail`, serta `/api/bookkeeping/export.xlsx` dan aliasnya) membalas `403` untuk petugas/warga.
- Frontend tidak menyimpan password atau email demo hardcoded; logout mengirim form POST `/logout` Laravel dengan CSRF lalu membersihkan token lokal.
- File `.env` berisi kredensial lokal; sudah masuk `.gitignore`.
- Kunci Gemini Neko Assistant asli tidak disimpan di repo: `apps/neko-assistant/server/.env` hanya placeholder `your_api_key_here` dan diabaikan `.gitignore`. Kunci asli diberikan lewat environment saat menjalankan server (tidak pernah dicetak/di-commit).
- Data runtime aksi administrasi Neko (`apps/neko-assistant/server/data/`) diabaikan `.gitignore` dan tidak dibuat saat server hanya berjalan.
- Jangan gunakan kredensial demo di lingkungan produksi.

## 6. Verifikasi Cepat

```powershell
# Dasbor Pintar
cd apps\elpijix\frontend
npm run typecheck
npm run build:laravel

cd ..\backend
.\.venv\Scripts\python.exe -m pytest tests -q

# E-LPG Rayhan
cd ..\..\pangkalan
php artisan test
php artisan route:list --path=api
php artisan route:list --path=dasbor

# Neko Assistant
cd ..\..\neko-assistant\server
npm test
# lalu cek http://localhost:3000/api/health saat server berjalan
```

Cek embed: login di `http://localhost:8080/login` hingga masuk ke `/dasbor/app`; loader `http://localhost:3000/js/neko-embed.js` harus termuat dan launcher maskot tampil di kanan bawah. Di halaman `/chat`, widget disembunyikan. Saat mencetak halaman, widget juga disembunyikan.

Cek SSO & snapshot: setelah login sebagai `gugugaga@gmail.com`, `haijamet@gmail.com`, atau `warga@gmail.com`, halaman `/dasbor/auth?peran=...` memuat meta `elpijix-bridge-token`/`elpijix-bridge-role`/`elpijix-bridge-logout`; SPA memanggil `POST /api/auth/bridge` dan membuka `/dasbor/app` tanpa mengetik password ulang. Ringkasan admin/petugas harus menampilkan saldo MySQL `-Rp10.704.000` dan stok `350`. Tombol keluar mengirim form POST `/logout` dan kembali ke `/login`. Membuka `/dasbor/app/analytics` atau `/dasbor/app/audit` sebagai petugas/warga, atau `/dasbor/app/swot` sebagai warga, menampilkan panel `403` V12; menu Analitik/Audit dan tombol Unduh Excel tidak tampil untuk petugas/warga.

Cek integrasi E-LPG: buka widget lalu tanyakan "Berapa harga gas 3 kg sekarang?" — jawaban harus menyebut harga dari Pengaturan Harga (mis. Rp 22.000) dan stok dari `/api/v1/meta`, bukan layanan NekoWeb. `GET http://localhost:3000/api/health` harus menunjukkan `adminEngine:false` dan `liveMetaConfigured:true`.

## 7. Roadmap Integrasi Lanjutan

1. **Data operasional lain** — perluas snapshot MySQL ke halaman legacy yang masih memakai SQLite (transaksi, stok, pesanan) tanpa migrasi besar; REST API `/api/v1` tetap tersedia sebagai kontrak resmi.
2. **Webhook & antrean** — notifikasi perubahan pesanan/stok antara Laravel dan mesin dasbor.
3. **API versi 2** — penambahan endpoint khusus sinkronisasi.
4. **Android** — arahkan `VITE_API_URL` ke API pangkalan atau mesin dasbor sesuai modul.
