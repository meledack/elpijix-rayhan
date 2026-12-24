# Arsitektur Integrasi

Dokumen ini menjelaskan bagaimana **E-LPG Rayhan** menjadi aplikasi utama, dengan **Dasbor Pintar** modern (React) dan mesin AI/ML yang diadopsi dari ELPIJI-X.

## 1. Prinsip Integrasi

1. **Satu repository, satu produk utama: E-LPG Rayhan.** ELPIJI-X dipertahankan sebagai nama internal mesin visual/AI; merek yang tampil di UI adalah E-LPG Rayhan.
2. **Database terpisah dengan jembatan terverifikasi.** E-LPG Rayhan memakai MySQL `gas_rayhan`; mesin dasbor memakai SQLite untuk data pilot/operasional ringan. Tidak ada foreign key lintas database: ringkasan V12 membaca snapshot MySQL lewat endpoint internal Laravel bertanda tangan HMAC, dan sesi Laravel diteruskan ke FastAPI lewat token SSO HMAC short-lived.
3. **Kontrak integrasi berupa REST API.** Data pangkalan dapat diakses aplikasi lain lewat `/api/v1` dengan token Sanctum.
4. **Satu portal & satu dokumentasi.** Pengguna melihat satu pintu masuk E-LPG Rayhan.
5. **Launcher terpadu.** Laravel, mesin dasbor, portal, dan layanan AI/ML dapat dijalankan sendiri atau bersama-sama.

## 2. Pembagian Domain

| Domain | Pemilik Data | Keterangan |
| --- | --- | --- |
| Pelanggan pangkalan, pesanan COD, pembukuan | E-LPG Rayhan | MySQL `gas_rayhan` |
| Stok masuk, pengajuan stok ke distributor | E-LPG Rayhan | Alur petugas → admin |
| Laporan keuangan pangkalan | E-LPG Rayhan | Pemasukan/pengeluaran |
| Chatbot & AI pendukung pangkalan | E-LPG Rayhan | `ai-platform` |
| Prediksi permintaan & risiko stok pangkalan | E-LPG Rayhan | `ml-service` |
| Dasbor Pintar V12 (React) | E-LPG Rayhan + Mesin dasbor | Satu shell di `/dasbor`; ringkasan membaca snapshot MySQL, data kuota/goal/budget/LISA/ML tetap SQLite |
| Warga, kuota subsidi, target & budget | Mesin dasbor | SQLite (kuota, goal, budget); akun disinkronkan lewat SSO HMAC |
| Stok tabung multi-varian & multi-pangkalan | E-LPG Rayhan + Mesin dasbor | Ringkasan V12 dari snapshot MySQL; stok operasional legacy tetap SQLite |
| LISA AI & ML prediksi | Mesin dasbor | FastAPI + scikit-learn |

## 3. Lapisan Aplikasi

### Mesin Dasbor Pintar (`apps/elpijix`)

```text
Laravel /login (:8080) ──► sesi Laravel + CSRF
   │ redirect /dasbor/{any?} + meta token SSO HMAC
   ▼
React SPA V12 (/dasbor/app)  ← satu shell untuk 4 halaman inti + Ruang Kerja
   │ POST /api/auth/bridge (token HMAC) ──► FastAPI tukar dengan JWT
   │ GET  /api/dashboard (Bearer JWT)
   ▼
FastAPI (:8000)
   ├── routers/auth.py          # /api/auth/bridge, login manual, register
   ├── services/v12_bridge.py   # verifikasi token SSO + tanda tangan internal
   ├── services/dashboard.py    # build_dashboard + merge_dashboard_snapshot
   ├── routers/transactions.py  # halaman legacy (transaksi, stok, pesanan, dll.)
   ├── routers/stocks.py
   ├── routers/orders.py
   ├── routers/planning.py
   ├── routers/dashboard.py
   ├── routers/ml.py
   ├── routers/chat.py          # LISA + SSE
   └── routers/audit.py
   ▼
SQLite (backend/data)  +  snapshot MySQL via GET /api/internal/v12/dashboard
```

### E-LPG Rayhan (`apps/pangkalan`)

```text
Blade UI (:8080) ──────────────┐
Dasbor Pintar (/dasbor) ───────┤
                               ▼
REST API (/api/v1) ──────► Laravel 13 ──────► MySQL gas_rayhan
   ▲                           │
   │ Sanctum token             ├── Services/Ai (Gemini/Groq)
   │                           ├── Services/MachineLearning
   │                           │        │
   │                           │        ▼
   │                           │   ML Service (:8100)
   │                           │
   │                           └── ai-platform (:8020) ──► SQLite/WAL
   │
Mobile / aplikasi lain
```

## 4. Alur Integrasi Utama

### 4.1 Login API

1. Client mengirim `POST /api/v1/auth/login` dengan email & password.
2. Laravel memverifikasi kredensial dan membuat token Sanctum.
3. Client menyimpan token dan mengirim `Authorization: Bearer <token>` pada request berikutnya.
4. `POST /api/v1/auth/logout` menghapus token yang sedang dipakai.

### 4.2 Pesanan & Stok

1. `POST /api/v1/pesanan` menerima `pelanggan_id`, item produk, jumlah, dan pembayaran.
2. Dalam satu transaksi database:
   - stok produk dikunci (`lockForUpdate`) dan divalidasi;
   - total dihitung dari harga aktif;
   - pesanan + detail dibuat;
   - stok dikurangi;
   - transaksi pemasukan dicatat otomatis.
3. `PATCH /api/v1/pesanan/{id}/status` mengubah status. Saat `selesai`, pelunasan dicatat; saat `dibatalkan`, stok dikembalikan dan pemasukan dihapus.
4. `POST /api/v1/stok-masuk` menambah stok dan mencatat riwayat.
5. `POST /api/v1/pengajuan-stok/{id}/setujui` (admin) menambah stok dan mencatat pengeluaran.

### 4.3 Dashboard & Laporan

- `GET /api/v1/dashboard` mengembalikan ringkasan sesuai peran.
- `GET /api/v1/laporan/ringkasan?dari=...&sampai=...` mengembalikan agregat pemasukan, pengeluaran, laba, dan jumlah transaksi.

### 4.4 SSO Bridge & Snapshot MySQL V12

1. Pengguna membuka `/login` Laravel. Semua peran (`admin`, `petugas`, `warga`) diarahkan ke `/dasbor/auth?peran=<peran>`; query peran yang tidak cocok dengan sesi di-redirect ke peran sesi sebenarnya.
2. Route `/dasbor/{any?}` (auth) menyuntikkan meta `csrf-token`, `elpijix-bridge-logout`, `elpijix-bridge-email`, `elpijix-bridge-name`, `elpijix-bridge-role`, `elpijix-bridge-token`, dan `elpijix-bridge-exp` ke `index.html`. Token berupa `base64url(payloadJSON).base64url(HMAC-SHA256)` dengan klaim `sub`, `name`, `role`, `iat`, `exp` (default TTL 300 detik) memakai `ELPIJI_BRIDGE_SECRET`.
3. `AuthPage` membaca meta lalu memanggil `POST /api/auth/bridge` di FastAPI. FastAPI memverifikasi HMAC dan masa berlaku (leeway 15 detik), membuat/menyinkronkan user SQLite (email, nama, peran; password acak untuk akun baru), mencatat audit `auth.bridge`, lalu mengembalikan JWT aplikasi.
4. Saat `GET /api/dashboard`, FastAPI menyusun data SQLite lalu memanggil `GET /api/internal/v12/dashboard` di Laravel dengan header `X-Elpijix-Email`, `X-Elpijix-Role`, `X-Elpijix-Timestamp`, dan `X-Elpijix-Signature` (`hex(HMAC-SHA256(secret, "ts.email.role"))`, toleransi ±120 detik). Laravel memverifikasi peran akun dan mengembalikan snapshot dari `V12Snapshot` (MySQL).
5. Snapshot menimpa bagian operasional (`hero`, `kpis`, `weekly`, `cashflow`, `mix`, `vitals`, `recent_transactions`, `recent_orders`, `alerts`, `stock_summary`, `period`); `goals`, `budgets`, KPI `quota`, dan `hero.remaining_quota` tetap dari SQLite. Hasil gabungan divalidasi dengan `DashboardOverview`; bila Laravel gagal atau snapshot tidak valid, FastAPI memakai data SQLite.
6. Logout dari V12 mengirim form POST ke `/logout` Laravel dengan `_token`; Laravel menghapus sesi dan mengarahkan ke `/login`. Token SPA di localStorage juga dibersihkan.

`ELPIJI_BRIDGE_SECRET` di `apps/pangkalan/.env` dan `apps/elpijix/backend/.env` harus sama persis (minimal 32 karakter acak, disarankan 64 hex). `ELPIJI_LARAVEL_URL` di backend FastAPI menunjuk ke Laravel (default lokal `http://127.0.0.1:8080`). Kedua file `.env` tidak pernah di-commit.

## 5. Otorisasi

| Peran | Akses |
| --- | --- |
| `admin` | Semua endpoint, termasuk persetujuan stok, pengguna, laporan |
| `petugas` | Operasional: produk, pelanggan, pesanan, transaksi, stok masuk, pengajuan |
| `warga` | Profil, katalog produk aktif, pesanan sendiri, pembatalan pesanan yang masih menunggu |

Middleware:

- `auth:sanctum` - validasi token.
- `role:admin,petugas` - validasi peran.
- Form Request — validasi input dan otorisasi per aksi.

## 6. Mengapa Tidak Satu Database?

- Skema ELPIJI-X dan E-LPG Rayhan berbeda (multi-varian vs. satuvarian 3 kg; SQLite vs. MySQL).
- Menyatukan database berisiko merusak data demo dan alur yang sudah teruji.
- REST API memberi kontrak yang jelas tanpa mengikat kedua aplikasi ke satu skema.
- Snapshot internal HMAC memberi ringkasan MySQL terbaru untuk V12 tanpa memindahkan atau menduplikasi seluruh tabel ke SQLite; job/queue atau endpoint sinkronisasi bisa ditambahkan kemudian bila diperlukan.

## 7. Deployment

- ELPIJI-X: build Vite (`dist`) + FastAPI (uvicorn/gunicorn) di belakang reverse proxy.
- E-LPG Rayhan: Laravel + MySQL; `public/` sebagai document root.
- REST API: path `/api/v1` pada host Laravel yang sama.
- Portal: static `portal/index.html` (bisa disajikan Nginx/Apache atau `python -m http.server`).
- AI Platform & ML Service: service terpisah; aktifkan hanya jika diperlukan.
