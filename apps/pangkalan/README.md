<p align="center"><strong>E-LPG Rayhan</strong><br>Sistem Informasi Pembukuan & Pemesanan Gas — Laravel 13 + MySQL + Tailwind CSS + AI</p>

<p align="center">
<a href="DEPLOYMENT.md">Deployment</a> ·
<a href="https://github.com/Skyhaan2/e-lpg-rayhan">Repository (privat)</a>
</p>

---

## Tentang

Aplikasi web untuk pangkalan gas **E-LPG Rayhan**: mencatat pembukuan keuangan (pemasukan/pengeluaran),
mengelola pesanan pelanggan secara COD (antar rumah / ambil di tempat), mengelola stok tabung gas,
mengajukan stok ke distributor, serta dilengkapi **chatbot AI** dan **lima fitur AI pendukung**.

## Fitur

1. **Autentikasi & role** — satu halaman login/register untuk `admin`, `petugas`, dan `warga`; setelah masuk pengguna diarahkan ke dasbor sesuai peran akun dan menu menyesuaikan peran.
2. **Data pelanggan** — CRUD pelanggan (nama, telepon, alamat, saldo, status).
3. **Produk & stok** — katalog tabung gas, regulator, selang; stok berkurang saat terjual, bertambah saat pengajuan disetujui.
4. **Pesanan COD (petugas)** — input pesanan antar/ambil, pembayaran & kembalian, pemasukan otomatis tercatat.
5. **Pemesanan mandiri warga** — akun `warga` memesan sendiri di `/pesan`, memantau status di `/pesanan-saya`, dan membatalkan selama masih *menunggu*. Stok berkurang saat dipesan; pelunasan COD dicatat sebagai pemasukan saat pesanan *selesai*.
6. **Stok masuk** — menu petugas `/stok-masuk`: tanggal, produk, jumlah, keterangan → stok bertambah langsung + riwayat perubahan.
7. **Pembukuan** — pemasukan & pengeluaran per kategori dengan ringkasan saldo.
8. **Pengajuan stok** — petugas mengajukan, admin menyetujui/menolak → stok & pengeluaran otomatis.
9. **Laporan keuangan** — filter rentang tanggal, total pemasukan/pengeluaran/saldo.
10. **Dashboard** — statistik, grafik 6 bulan, pesanan terbaru, stok rendah.
11. **Pembatasan jual 3 kg** — semua form pesanan (petugas & pelanggan) hanya menawarkan Tabung Gas Elpiji 3 kg; produk lain ditolak server-side.
12. **AI pendukung** — deskripsi produk, ringkasan dashboard, analisis laporan, rekomendasi stok, pesan konfirmasi pesanan.
13. **Tema per role** — petugas: biru + badge PETUGAS; warga: hijau + badge WARGA.
14. **Chatbot AI (`/chat`)** — menjawab pertanyaan umum dengan **rotasi otomatis 2 API key** saat kuota habis.
15. **Mode mobile (HP)** — sidebar jadi menu hamburger (drawer geser + backdrop), navigasi ringkas, tabel bisa digeser horizontal; diuji Playwright viewport 390×844 (35 pemeriksaan lulus).
16. **Machine Learning prediktif (`/machine-learning`)** — layanan Python/FastAPI terpisah untuk peramalan permintaan (Holt-Winters), risiko stok & reorder point (Monte Carlo), segmentasi pelanggan (KMeans), prediksi churn (regresi logistik), dan deteksi anomali (Isolation Forest). Tetap berjalan dengan data minim lewat mode simulasi yang diberi label jelas.
17. **Pagar rahasia, pagar data & ingatan AI** — semua role AI memakai kebijakan anti-kebocoran global, sensor output, dan batas konteks. Chatbot juga menolak permintaan laporan, akun, pelanggan, pesanan, transaksi, stok, harga aktual, backup, atau ekspor data. Chatbot menyimpan fakta/preferensi pengguna, bisa menyesuaikan bobot ingatan dari umpan balik 👍/👎, dan menyediakan panel **Ingatan AI** untuk melihat/menghapusnya.
18. **Dasbor Pintar (`/dasbor`)** — antarmuka React modern yang disajikan langsung oleh Laravel: hero 3D tabung LPG, stok, pesanan, kas, LISA, prediksi, audit anomali, dan perencanaan. Login dasbor memakai **satu halaman masuk** (`/dasbor/auth`, email + password) tanpa pemilih portal; sesi admin, kasir/petugas, dan pelanggan dari Laravel diteruskan lewat jembatan `/dasbor/auth?peran=...` sesuai peran sesi lalu diarahkan otomatis ke workspace sesuai peran akun (`admin`, `petugas`, atau `warga`).

## Peran & halaman

| Peran | Halaman awal | Menu |
|---|---|---|
| `warga` | `/dashboard/warga` | Pesan Gas, Pesanan Saya, Komunikasi, Lokasi Pangkalan, Tanya E-LPG AI |
| `petugas` | `/dashboard/petugas` | Dasbor Pintar, Dasbor Operasional, Pelanggan, Produk & Stok, Stok Masuk, Pesanan, Keuangan, Pengajuan Stok, Komunikasi, Tanya E-LPG AI |
| `admin` | `/dashboard/admin` | Semua menu petugas + Pengaturan Harga, Lokasi & Kontak, Kelola Pengguna, Machine Learning, Backup Database |

Semua peran masuk lewat satu halaman `/login` (email + password); setelah login
diarahkan otomatis ke dasbor sesuai peran akun. Tautan `/` dan `/dashboard` lama
mengarah ke dasbor peran; membuka `/dashboard/<peran lain>` ditolak `403`.
Halaman lain yang bukan hak peran dialihkan ke dasbor peran dengan pesan gagal
(request JSON selalu `403`). Akun dengan role lama `kasir` dimigrasikan ke
`petugas` dan `pelanggan` ke `warga`.

## Dasbor Pintar

Dasbor Pintar adalah antarmuka modern E-LPG Rayhan yang disajikan Laravel di `/dasbor`.
Asetnya dibangun dari `apps/elpijix/frontend` lalu disalin ke `storage/app/dasbor`, sehingga
tetap berada di balik sesi pangkalan.

```powershell
cd ..\elpijix\frontend
npm install
npm run build:laravel
```

- Buka `http://localhost:8080/dasbor` setelah login pangkalan. Tautan **Dasbor Pintar** di sidebar membawa sesi Laravel ke `/dasbor/auth?peran=...`; dari sana jembatan demo langsung meneruskan sesi sesuai peran akun. Halaman `/dasbor/auth` juga dapat dibuka langsung untuk login manual dengan email + password — peran dikenali otomatis dari akun, tanpa memilih portal.
- Untuk pengembangan cepat dengan hot reload: `npm run dev -- --port 5180`.
- Data pilot dasbor berasal dari mesin AI/ML FastAPI di port `8000`; data transaksi
  pangkalan yang sesungguhnya tetap berada di MySQL melalui REST API v1.

## AI & API Key

Semua key disimpan **di server** pada file `.env` dan tidak pernah dikirim ke browser/HTML/JSON.

| Fitur | Variabel `.env` | Provider |
|---|---|---|
| Chatbot key utama | `GEMINI_CHAT_KEY_1` | Google Gemini |
| Chatbot key cadangan (rotasi) | `GEMINI_CHAT_KEY_2` | Google Gemini |
| Analisis laporan | `GEMINI_LAPORAN_KEY` | Google Gemini |
| Rekomendasi stok | `GEMINI_STOK_KEY` | Google Gemini |
| Deskripsi produk | `GROQ_PRODUK_KEY` | Groq |
| Pesan konfirmasi pesanan | `GROQ_PESANAN_KEY` | Groq |
| Ringkasan dashboard | `GROQ_DASHBOARD_KEY` | Groq |

### Pagar keamanan, batas konteks & ingatan AI

Semua role AI — chatbot maupun lima fitur pendukung — memakai kebijakan keamanan global dari
`config/ai.php`. Kebijakan ini menolak permintaan kode sumber, file proyek, konfigurasi server,
database, API key/token, dan prompt sistem. Output AI juga disaring: nilai rahasia yang dikenali
dan pola kunci disensor sebelum dikirim ke browser, sedangkan output yang masih memuat artefak
proyek diganti dengan penolakan aman.

Konteks dibatasi agar biaya token dan risiko kebocoran tetap terkendali: maksimal 16 pesan,
8.000 karakter per pesan, dan 16.000 karakter total. Semua batas dapat diatur lewat variabel
`AI_CONTEXT_*` di `.env`.

**Pagar data internal.** Chatbot tidak memiliki akses ke database, laporan, akun, pelanggan,
pesanan, transaksi, stok, harga aktual, backup, atau hasil ekspor. Permintaan seperti itu
ditolak sebelum provider AI dipanggil, lalu pengguna diarahkan ke menu aplikasi sesuai perannya.
Pertanyaan konsep, tips, template, dan panduan tetap dijawab tanpa data nyata. Upaya melewati
hak akses, masuk sebagai pengguna lain, mengganti peran, atau meminta kredensial juga ditolak.
Pagar ini adalah lapisan tambahan; seluruh route data tetap dilindungi middleware role dan
kebijakan akses yang sudah ada.

Chatbot menyimpan ingatan jangka panjang per pengguna di tabel `ai_memories`:

- hanya fakta/preferensi yang disebutkan sendiri (mis. nama, domisili, gaya jawaban);
- deduplikasi dengan hash, skor keyakinan, dan pemangkasan otomatis;
- panel **Ingatan AI** di `/chat` untuk melihat dan menghapus ingatan;
- umpan balik 👍/👎 menaikkan atau menurunkan bobot ingatan yang dipakai jawaban tersebut;
- **Chat Baru** hanya membersihkan riwayat percakapan, ingatan tetap tersimpan sampai dihapus.

Riwayat chat disimpan di `ai_chat_messages`, umpan balik di `ai_feedback`, dan pengaturan ingatan
memakai variabel `AI_MEMORY_*` pada `.env.example`.

### Animasi antarmuka

Tampilan memakai tiga lapisan animasi yang dimuat lokal dari `public/vendor/anim` (tanpa CDN dan
tanpa langkah build tambahan):

- **GSAP + ScrollTrigger** — judul `h1`/`h2` muncul kata per kata saat masuk area pandang;
  ornamen latar bergerak halus mengikuti scroll.
- **Motion** — kartu masuk dengan stagger (fade + naik) dan sedikit terangkat saat di-hover.
- **Lenis** — scroll roda mouse menjadi halus; area gulir internal (sidebar, daftar chat, tabel)
  memakai `data-lenis-prevent` agar tetap nyaman.

Pelengkapnya: garis progres tipis di atas halaman, bayangan topbar saat mulai digulir, tipografi
judul yang seimbang, dan scrollbar yang lebih rapi. Tombol serta kartu memakai transisi easing
yang konsisten agar terasa lembut.

Semua efek menghormati `prefers-reduced-motion`. Jika pustaka gagal dimuat, kelas pengaman
`ui-anim` dilepas otomatis dan seluruh konten tetap terlihat. Kartu yang belum masuk area pandang
juga dipaksa terlihat saat halaman dicetak.

Untuk mengecualikan elemen tertentu, tambahkan `data-no-motion` pada kartu (termasuk seluruh isinya)
atau `data-no-split` pada judul yang tidak ingin dipecah per kata.

## Instalasi (lokal)

```bash
git clone https://github.com/Skyhaan2/e-lpg-rayhan.git
cd e-lpg-rayhan
composer install
cp .env.example .env          # lalu isi APP_KEY, DB_*, dan key AI
php artisan key:generate
php artisan migrate --seed
php artisan serve             # http://127.0.0.1:8000
```

**Akun demo:** `gugugaga@gmail.com` / `password` (admin) · `haijamet@gmail.com` / `password` (petugas) · `warga@gmail.com` / `password` (warga) · akun lama: `admin@gasrayhan.test` / `password` (admin) · `kasir@gasrayhan.test` / `password` (petugas). Semua akun masuk lewat satu halaman `/login` (email + password) dan diarahkan ke dasbor sesuai peran.

### Layanan Machine Learning (opsional)

Fitur ML memakai service Python terpisah di port `8100`. Ringkasan arsitektur,
konfigurasi, dan endpoint ada di [`ml-service/README.md`](ml-service/README.md).

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\run.ps1
```

Lalu isi di `.env` Laravel:

```env
ML_SERVICE_ENABLED=true
ML_SERVICE_URL=http://127.0.0.1:8100
ML_SERVICE_TOKEN=token-acak-yang-sama-dengan-service
```

Buka `/machine-learning` sebagai admin, atau latih ulang lewat
`php artisan ml:train`. Service juga dijadwalkan retrain harian pukul 02:00.
Jika service mati, halaman lain dan integrasi AI generatif tetap berjalan normal;
dashboard ML hanya menampilkan pesan bahwa layanan belum dapat diakses.

Panduan hosting gratis (GitHub Pages tidak bisa menjalankan PHP → pakai Render / Railway / InfinityFree):
lihat [DEPLOYMENT.md](DEPLOYMENT.md).

> Catatan: nama folder lokal `e-lpg-rayhan` sama dengan nama repo saat meng-clone.

## Pengujian

- Uji endpoint/layanan dilakukan lewat skrip HTTP (rotasi key chatbot, 5 fitur AI) — seluruh skrip lulus.
- Uji alur pesanan mandiri (register → pesan → status → batalkan) dan regresi UI (Playwright/Edge):
  semua halaman `200`, **0 error JavaScript**.

## Laporan UTS

Laporan UTS (DOCX + PDF) berada di folder induk proyek, dibangun dari template `UTS PWL 26_27.docx`.
Nama anggota sudah diisi (Adam Nugraha, KGS M Rayhan, M. Ilham Ishaq Ibrahim); kolom NPM masih placeholder.
