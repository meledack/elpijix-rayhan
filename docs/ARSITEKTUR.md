# Arsitektur Integrasi

Dokumen ini menjelaskan bagaimana **E-LPG Rayhan** menjadi aplikasi utama, dengan **Dasbor Pintar** modern (React) dan mesin AI/ML yang diadopsi dari ELPIJI-X.

## 1. Prinsip Integrasi

1. **Satu repository, satu produk utama: E-LPG Rayhan.** ELPIJI-X dipertahankan sebagai nama internal mesin visual/AI; merek yang tampil di UI adalah E-LPG Rayhan.
2. **Database terpisah.** E-LPG Rayhan memakai MySQL `gas_rayhan`; mesin dasbor memakai SQLite untuk data pilot. Tidak ada foreign key lintas database.
3. **Kontrak integrasi berupa REST API.** Data pangkalan dapat diakses aplikasi lain lewat `/api/v1` dengan token Sanctum.
4. **Satu portal & satu dokumentasi.** Pengguna melihat satu pintu masuk E-LPG Rayhan.
5. **Launcher terpadu.** Laravel, mesin dasbor, portal, dan layanan AI/ML dapat dijalankan sendiri atau bersama-sama.

## 2. Pembagian Domain

| Domain | Pemilik Data | Keterangan |
| --- | --- | --- |
| Pelanggan pangkalan, pesanan COD, pembukuan | E-LPG Rayhan | MySQL `gas_rayhan` |
| Stok masuk, pengajuan stok ke distributor | E-LPG Rayhan | Alur kasir → admin |
| Laporan keuangan pangkalan | E-LPG Rayhan | Pemasukan/pengeluaran |
| Chatbot & AI pendukung pangkalan | E-LPG Rayhan | `ai-platform` |
| Prediksi permintaan & risiko stok pangkalan | E-LPG Rayhan | `ml-service` |
| Dasbor Pintar (React) | E-LPG Rayhan | Disajikan Laravel di `/dasbor` |
| Warga, kuota subsidi, transaksi rumah tangga | Mesin dasbor | Data pilot |
| Stok tabung multi-varian & multi-pangkalan | Mesin dasbor | Data pilot |
| LISA AI & ML prediksi | Mesin dasbor | FastAPI + scikit-learn |

## 3. Lapisan Aplikasi

### Mesin Dasbor Pintar (`apps/elpijix`)

```text
Laravel /dasbor (:8080) ──► storage/app/dasbor (build React)
   │  atau Vite dev :5180
   ▼
React + Three.js
   │  axios / fetch + Bearer JWT
   ▼
FastAPI (:8000)
   ├── routers/auth.py
   ├── routers/transactions.py
   ├── routers/stocks.py
   ├── routers/orders.py
   ├── routers/planning.py
   ├── routers/dashboard.py
   ├── routers/ml.py
   ├── routers/chat.py        # LISA + SSE
   └── routers/audit.py
   ▼
SQLite (backend/data)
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

## 5. Otorisasi

| Peran | Akses |
| --- | --- |
| `admin` | Semua endpoint, termasuk persetujuan stok, pengguna, laporan |
| `kasir` / `petugas` | Operasional: produk, pelanggan, pesanan, transaksi, stok masuk, pengajuan |
| `pelanggan` | Profil, katalog produk aktif, pesanan sendiri, pembatalan pesanan yang masih menunggu |

Middleware:

- `auth:sanctum` — validasi token.
- `role:admin,kasir,petugas` — validasi peran.
- Form Request — validasi input dan otorisasi per aksi.

## 6. Mengapa Tidak Satu Database?

- Skema ELPIJI-X dan E-LPG Rayhan berbeda (multi-varian vs. satuvarian 3 kg; SQLite vs. MySQL).
- Menyatukan database berisiko merusak data demo dan alur yang sudah teruji.
- REST API memberi kontrak yang jelas tanpa mengikat kedua aplikasi ke satu skema.
- Ke depan, sinkronisasi dapat dilakukan lewat job/queue atau endpoint khusus tanpa migrasi besar.

## 7. Deployment

- ELPIJI-X: build Vite (`dist`) + FastAPI (uvicorn/gunicorn) di belakang reverse proxy.
- E-LPG Rayhan: Laravel + MySQL; `public/` sebagai document root.
- REST API: path `/api/v1` pada host Laravel yang sama.
- Portal: static `portal/index.html` (bisa disajikan Nginx/Apache atau `python -m http.server`).
- AI Platform & ML Service: service terpisah; aktifkan hanya jika diperlukan.
