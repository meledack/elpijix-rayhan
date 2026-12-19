# 🚀 Panduan Deploy & Akses dari Laptop Lain

Panduan ini menjelaskan cara menjalankan aplikasi **E-LPG Rayhan** di
laptop lain, atau meng-hosting-nya secara **gratis** agar bisa dibuka dari mana saja.

> ⚠️ **Penting:** file `.env` (berisi API key AI dan password database) **tidak ikut
> di-push ke GitHub**. Setiap laptop/hosting wajib membuat `.env` sendiri.

---

## A. Menjalankan di Laptop Lain (via GitHub)

### Prasyarat
| Tool | Cek versi | Unduh |
|---|---|---|
| PHP 8.3+ | `php -v` | https://php.new/install/windows/8.5 |
| Composer | `composer -V` | https://getcomposer.org/download/ |
| MySQL/MariaDB | XAMPP → jalankan MySQL | https://www.apachefriends.org/ |
| Git | `git --version` | https://git-scm.com/ |

### Langkah

```powershell
# 1. Clone repository (ganti dengan URL repo kamu)
git clone https://github.com/<username>/e-lpg-rayhan.git
cd e-lpg-rayhan

# 2. Install dependensi PHP
composer install

# 3. Buat file .env lalu isi
copy .env.example .env
php artisan key:generate

# 4. Sesuaikan .env dengan MySQL kamu (buka dengan VS Code)
#    DB_DATABASE=gas_rayhan
#    DB_USERNAME=root
#    DB_PASSWORD=
#    + isi variabel AI (lihat tabel di bawah)

# 5. Buat database lewat phpMyAdmin, beri nama gas_rayhan

# 6. Migrasi + data demo
php artisan migrate --seed

# 7. Jalankan
php artisan serve
```

Buka `http://127.0.0.1:8000`

**Login:**
- Admin: `admin@gasrayhan.test` / `password`
- Kasir: `kasir@gasrayhan.test` / `password`

---

## B. Hosting Gratis (bisa dibuka dari laptop mana pun)

> ✅ **Paket siap upload tersedia** di folder `deploy-paket/` (di sebelah folder project):
> `01-app.zip`, `02-vendor.zip`, `03-public-root.zip`, `gas_rayhan.sql`,
> `ENV-PRODUCTION.env`, dan `PANDUAN-DEPLOY.md` (langkah demi langkah, tanpa composer/artisan).
>
> Hosting yang direkomendasikan (gratis, PHP 8.3 + MySQL, tanpa kartu, 2026):
> **InfinityFree** (https://www.infinityfree.net) atau **ByetHost** (https://byet.host).
> Ikuti `deploy-paket/PANDUAN-DEPLOY.md` — selesai ± 20 menit.
>
> 📱 **Mode mobile**: aplikasi sudah responsif — di HP muncul tombol ☰ untuk membuka menu,
> tabel bisa digeser, halaman tidak meluber (diuji Playwright viewport 390×844).

### Pilihan hosting PHP + MySQL gratis
1. **InfinityFree** — `https://infinityfree.net` (PHP 8.x + MySQL, file manager/FTP)
2. **FreeHostia** — `https://www.freehostia.com` (cPanel, 250 MB)
3. **AwardSpace** — `https://www.awardspace.com` (PHP + MySQL gratis)

> Alternatif modern (butuh Docker): **Render.com** / **Koyeb** — cocok kalau sudah
> terbiasa Docker, tetapi database MySQL-nya tetap perlu layanan terpisah.

### Langkah umum (panel File Manager / cPanel)

1. **Buat database MySQL** di panel hosting → catat `nama DB`, `username`, `password`, `host`.
2. **Upload isi folder project**, kecuali `vendor/` dan `node_modules/`
   (bisa ikut di-upload, tapi lebih cepat dijalankan `composer install` lewat terminal hosting).
3. **Arahkan document root ke folder `public/`**
   - Di cPanel → *Domains* → *Document Root* → `.../public`
   - Atau pindahkan isi project ke `laravel/` lalu buat `public_html` sebagai **symlink/redirect**
     ke `laravel/public`
4. **Buat `.env`** di root project lalu isi:

```env
APP_NAME="E-LPG Rayhan"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://domain-kamu.com

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=nama_db_anda
DB_USERNAME=username_db_anda
DB_PASSWORD=password_db_anda

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database

# --- AI (isi dengan API key milikmu) ---
GEMINI_CHAT_KEY_1=
GEMINI_CHAT_KEY_2=
GEMINI_LAPORAN_KEY=
GEMINI_STOK_KEY=
GROQ_PRODUK_KEY=
GROQ_PESANAN_KEY=
GROQ_DASHBOARD_KEY=
```

5. **Jalankan migrasi** (via terminal hosting `php artisan ...`, atau impor file SQL
   hasil `php artisan migrate --seed` di lokal lewat phpMyAdmin).
6. **Set permission** folder `storage/` dan `bootstrap/cache/` → `755` (atau `775`).
7. Buka domain kamu → login → selesai.

### Checklist setelah deploy
- [ ] Halaman login terbuka (HTTPS)
- [ ] Login admin & kasir berhasil
- [ ] Chatbot AI menjawab (API key terisi)
- [ ] Data muncul (sudah migrate + seed)

---

## C. Variabel AI yang Perlu Diisi

Semua key disimpan **hanya di server** (`.env`), tidak pernah masuk ke GitHub.

| Fitur | Variabel `.env` |
|---|---|
| Chatbot (key utama) | `GEMINI_CHAT_KEY_1` |
| Chatbot (cadangan, rotasi) | `GEMINI_CHAT_KEY_2` |
| Analisis Laporan | `GEMINI_LAPORAN_KEY` |
| Rekomendasi Stok | `GEMINI_STOK_KEY` |
| Deskripsi Produk | `GROQ_PRODUK_KEY` |
| Pesan Konfirmasi Pesanan | `GROQ_PESANAN_KEY` |
| Ringkasan Dashboard | `GROQ_DASHBOARD_KEY` |

Model default: `gemini-3.5-flash-lite` (chat), `gemini-3.1-flash-lite` (analisis),
`qwen/qwen3.8-27b` (Groq).

---

## D. Troubleshooting

| Masalah | Solusi |
|---|---|
| `500 Internal Server Error` | Set `APP_DEBUG=true` sementara, cek log di `storage/logs/laravel.log` |
| Halaman kosong / error `is_writable` | Permission `storage/` & `bootstrap/cache/` → `755` |
| `Session store not set` | Pastikan `SESSION_DRIVER=database` dan tabel sessions sudah ada |
| Chatbot: "Belum ada API key" | Isi variabel AI di `.env`, lalu `php artisan config:clear` |
| Database tidak konek | Cocokkan `DB_*` di `.env` dengan kredensial dari panel hosting |
| `APP_URL` salah (asset 404) | Set `APP_URL=https://domain-kamu.com` lalu `php artisan config:clear && php artisan view:clear` |
