# REST API v1 — E-LPG Rayhan

API ini adalah kontrak integrasi resmi aplikasi E-LPG Rayhan (Laravel + MySQL)
dengan Dasbor Pintar (React) dan layanan lain. Autentikasi memakai **Laravel
Sanctum Bearer token**, bukan cookie SPA.

| Item | Nilai |
| --- | --- |
| Base URL lokal | `http://localhost:8080/api/v1` |
| Format | JSON (`Accept: application/json`) |
| Auth | `Authorization: Bearer <token>` |
| Versi | `v1` |
| Database | MySQL `gas_rayhan` |

## Amplop respons

Semua respons sukses memakai bentuk berikut.

```json
{
  "success": true,
  "message": "Daftar produk.",
  "data": {}
}
```

Respons gagal validasi (`422`) menyertakan `errors`.

```json
{
  "success": false,
  "message": "Data yang diberikan tidak valid.",
  "errors": {
    "email": ["Email sudah terdaftar."]
  }
}
```

Daftar yang dipaginasi memakai `data.items`, `data.meta`, dan `data.links`.

```json
{
  "success": true,
  "message": "Daftar produk.",
  "data": {
    "items": [],
    "meta": {
      "current_page": 1,
      "from": 1,
      "last_page": 1,
      "per_page": 15,
      "to": 1,
      "total": 1
    },
    "links": {
      "first": "...?page=1",
      "last": "...?page=1",
      "prev": null,
      "next": null
    }
  }
}
```

Parameter paginasi: `page` dan `per_page` (maksimal 100, default 15; pesanan
saya default 10 dan maksimal 50).

## Peran

| Peran | Akses |
| --- | --- |
| `admin` | Seluruh endpoint staf, termasuk menyetujui/menolak pengajuan stok. |
| `petugas` | Operasional: produk, pelanggan, pesanan, transaksi, stok masuk, pengajuan stok. |
| `warga` | Katalog produk aktif, pesanan sendiri, pembatalan pesanan sendiri, dashboard pribadi. |

Endpoint bertanda **Staf** dapat dipakai `admin` dan `petugas`.
Endpoint bertanda **Admin** hanya `admin`. Middleware peran mengembalikan
`403` bila peran tidak sesuai.

## Autentikasi

### POST `/auth/register`

Membuat akun warga (role `warga`) sekaligus data pelanggan dan token.

```json
{
  "name": "Warga Baru",
  "email": "warga@example.test",
  "password": "password123",
  "password_confirmation": "password123",
  "telepon": "081200001111",
  "alamat": "Jl. Melati No. 2",
  "device_name": "web"
}
```

Respons `201` berisi `data.user`, `data.token`, dan `data.token_type`.

### POST `/auth/login`

```json
{
  "email": "admin@gasrayhan.test",
  "password": "password",
  "device_name": "web"
}
```

Respons `200`:

```json
{
  "success": true,
  "message": "Login berhasil.",
  "data": {
    "user": { "id": 1, "name": "Administrator", "role": "admin" },
    "token": "1|xxxxxxxx",
    "token_type": "Bearer"
  }
}
```

Kredensial salah menghasilkan `401`. Endpoint login dan register dibatasi
10 permintaan per menit; endpoint lain 120 permintaan per menit.

### GET `/auth/me` — terautentikasi

Mengembalikan profil pengguna yang sedang login.

### POST `/auth/logout` — terautentikasi

Mencabut token yang sedang dipakai.

### POST `/auth/logout-all` — terautentikasi

Mencabut seluruh token milik pengguna.

Contoh memakai token:

```bash
curl -s http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{"email":"admin@gasrayhan.test","password":"password"}'
```

```bash
curl -s http://localhost:8080/api/v1/produk \
  -H "Authorization: Bearer 1|xxxxxxxx" \
  -H "Accept: application/json"
```

## Informasi layanan

### GET `/health`

Tanpa token. Mengembalikan status aplikasi, versi Laravel/PHP, koneksi
database, dan ketersediaan Sanctum.

### GET `/meta`

Tanpa token. Mengembalikan daftar peran, label status pesanan, jenis pesanan,
jenis transaksi, kategori transaksi yang sudah ada, dan satuan produk.

## Dashboard

### GET `/dashboard` — terautentikasi

Untuk staf, respons berisi `role`, `statistik` (pelanggan, produk, pesanan
hari ini, pemasukan/pengeluaran, saldo, pengajuan menunggu, pesanan perlu
diproses), `stok_gas_3kg`, `pesanan_terbaru`, `produk_stok_rendah`, dan
`lokasi`.

Untuk warga, respons dibatasi pada `pelanggan`, `statistik` pribadi
(`total_pesanan`, `pesanan_aktif`, `total_belanja`, `saldo`), dan
`pesanan_terbaru` miliknya.

## Produk

| Metode | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/produk` | Semua terautentikasi | Warga hanya melihat produk aktif. |
| GET | `/produk/{id}` | Semua terautentikasi | Warga mendapat `404` untuk produk nonaktif. |
| POST | `/produk` | Staf | Membuat produk. |
| PUT/PATCH | `/produk/{id}` | Staf | Memperbarui produk. |
| DELETE | `/produk/{id}` | Staf | `409` bila produk punya riwayat pesanan/pengajuan. |

Filter daftar: `q` (nama/kode), `status=menipis|habis`, `dijual=1`,
`per_page`.

Payload simpan/ubah:

```json
{
  "kode_produk": "GAS-01",
  "nama_produk": "Tabung Gas 3 kg",
  "satuan": "tabung",
  "harga_beli": 18500,
  "harga_jual": 22000,
  "stok": 120,
  "stok_minimal": 10,
  "is_aktif": true
}
```

Respons produk memuat `status_stok` (`aman`, `menipis`, `habis`) dan
`is_dijual`. Hanya produk gas 3 kg yang dianggap dapat dijual; harga jual
produk tersebut juga menyinkronkan pengaturan harga global.

## Pelanggan

| Metode | Path | Akses |
| --- | --- | --- |
| GET | `/pelanggan` | Staf |
| POST | `/pelanggan` | Staf |
| GET | `/pelanggan/{id}` | Staf |
| PUT/PATCH | `/pelanggan/{id}` | Staf |
| DELETE | `/pelanggan/{id}` | Staf |

Filter: `q` (nama/kode/telepon), `status=aktif|nonaktif`, `per_page`.
`DELETE` mengembalikan `409` bila pelanggan sudah memiliki pesanan.

Payload:

```json
{
  "kode_pelanggan": "PLG-0001",
  "nama": "Ibu Siti",
  "telepon": "081234567890",
  "no_hp": "081234567890",
  "alamat": "Jl. Kenanga No. 8",
  "saldo": 0,
  "status": "aktif"
}
```

## Pesanan

| Metode | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/pesanan` | Staf | Filter `q`, `status`, `jenis`, `dari`, `sampai`, `per_page`. |
| POST | `/pesanan` | Staf | Membuat pesanan, mengurangi stok, mencatat pemasukan. |
| GET | `/pesanan/{id}` | Staf | Detail pesanan. |
| PATCH | `/pesanan/{id}/status` | Staf | Ubah status, kelola stok dan pelunasan. |
| DELETE | `/pesanan/{id}` | Staf | `409` bila pesanan selesai. |
| GET | `/pesanan-saya` | Warga | Daftar pesanan milik sendiri. |
| POST | `/pesanan-saya/{id}/batalkan` | Warga | Hanya saat status menunggu. |

Payload buat pesanan:

```json
{
  "pelanggan_id": 1,
  "tanggal": "2026-12-14",
  "jenis_pesanan": "antar",
  "alamat_pengiriman": "Jl. Kenanga No. 8",
  "items": [
    { "produk_id": 1, "jumlah": 2 }
  ],
  "dibayar": 50000,
  "catatan": "Antar sebelum sore"
}
```

Aturan bisnis:

- Hanya produk yang `is_dijual` dan berstok cukup yang dapat dipesan.
- Total dihitung dari harga jual aktif; `kembalian` dihitung otomatis.
- Pesanan baru berstatus `diproses` dan langsung mencatat transaksi pemasukan.
- Status `selesai` melunasi sisa pembayaran dan memastikan pemasukan tercatat.
- Status `dibatalkan` mengembalikan stok dan menghapus transaksi terkait.
- Mengaktifkan kembali pesanan yang dibatalkan mengurangi stok lagi (dengan
  pemeriksaan kecukupan stok).
- Menghapus pesanan mengembalikan stok (kecuali sudah dibatalkan) dan
  menghapus transaksi terkait.

Payload ubah status:

```json
{
  "status": "selesai",
  "catatan_admin": "Sudah diterima pelanggan"
}
```

Status yang diterima: `menunggu_konfirmasi`, `diproses`,
`dalam_perjalanan`, `selesai`, `dibatalkan`.

## Transaksi

| Metode | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/transaksi` | Staf | Default bulan berjalan; filter `q`, `jenis`, `dari`, `sampai`. |
| POST | `/transaksi` | Staf | Catat transaksi manual. |
| GET | `/transaksi/{id}` | Staf | Detail transaksi. |
| DELETE | `/transaksi/{id}` | Staf | `409` untuk transaksi otomatis. |
| GET | `/laporan/ringkasan` | Staf | Ringkasan keuangan per rentang tanggal. |

Daftar transaksi menyertakan `data.ringkasan`
(`pemasukan`, `pengeluaran`, `saldo`) dan `data.periode`.

Payload transaksi manual:

```json
{
  "tanggal": "2026-12-14",
  "jenis": "pengeluaran",
  "kategori": "Operasional",
  "nominal": 25000,
  "keterangan": "Bensin kendaraan antar"
}
```

`nomor_transaksi` opsional; bila kosong dibuat otomatis. Transaksi hasil
pesanan, stok masuk, atau pengajuan stok bertanda otomatis dan tidak dapat
dihapus manual.

Ringkasan keuangan mengembalikan `periode`, `pemasukan`, `pengeluaran`,
`laba`, `jumlah_transaksi`, `per_kategori`, dan `per_hari`.

## Stok masuk

| Metode | Path | Akses |
| --- | --- | --- |
| GET | `/stok-masuk` | Staf |
| POST | `/stok-masuk` | Staf |
| GET | `/stok-masuk/{id}` | Staf |

Filter: `produk_id`, `dari`, `sampai`, `per_page`.

```json
{
  "tanggal": "2026-12-14",
  "produk_id": 1,
  "jumlah": 50,
  "keterangan": "Kiriman distributor"
}
```

Stok produk bertambah dan pengeluaran kategori `Kulakan Stok` otomatis
dibuat sebesar `harga_beli × jumlah`.

## Pengajuan stok

| Metode | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/pengajuan-stok` | Staf | Filter `q`, `status`, `per_page`. |
| POST | `/pengajuan-stok` | Staf | Ajukan restock. |
| GET | `/pengajuan-stok/{id}` | Staf | Detail pengajuan. |
| DELETE | `/pengajuan-stok/{id}` | Staf | Hanya status `menunggu`. |
| POST | `/pengajuan-stok/{id}/setujui` | Admin | Menambah stok dan mencatat pengeluaran. |
| POST | `/pengajuan-stok/{id}/tolak` | Admin | Menolak tanpa mengubah stok. |

```json
{
  "tanggal": "2026-12-14",
  "catatan": "Restock mingguan",
  "items": [
    { "produk_id": 1, "jumlah": 50, "harga_beli_satuan": 18500 }
  ]
}
```

Pengajuan yang sudah diproses tidak dapat disetujui/ditolak lagi (`409`).

## Kode status

| Kode | Arti |
| --- | --- |
| `200` | Permintaan berhasil. |
| `201` | Data berhasil dibuat. |
| `401` | Token tidak ada, tidak valid, atau sudah dicabut. |
| `403` | Peran tidak memiliki akses. |
| `404` | Data tidak ditemukan atau bukan milik pengguna. |
| `409` | Konflik aturan bisnis (stok, status, riwayat transaksi). |
| `422` | Validasi gagal; lihat `errors`. |
| `429` | Melebihi batas permintaan. |
| `500` | Kesalahan server. |

## Akun demo

| Email | Password | Peran |
| --- | --- | --- |
| `gugugaga@gmail.com` | `password` | Administrator (`admin`) |
| `haijamet@gmail.com` | `password` | Petugas (`petugas`) |
| `warga@gmail.com` | `password` | Warga (`warga`) |
| `admin@gasrayhan.test` | `password` | Administrator (demo lama) |
| `kasir@gasrayhan.test` | `password` | Petugas (demo lama, dulu `kasir`) |

Akun warga dapat dibuat melalui `/auth/register` (role `warga`). Nilai role lama
`kasir` dan `pelanggan` sudah dimigrasikan ke `petugas` dan `warga`. Semua peran
masuk lewat satu halaman login web `/login` (email + password), lalu diarahkan ke
`/dasbor/auth?peran=<peran>` yang menerbitkan token SSO HMAC dan membuka shell
Dasbor Pintar V12 di `/dasbor/app` (FastAPI menukar token lewat `POST /api/auth/bridge`).

## Menjalankan dan menguji

```powershell
cd C:\pro\elpijix-rayhan\apps\pangkalan
C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8080
```

```powershell
C:\xampp\php\php.exe artisan test tests/Feature/Api
```

Tes API memakai database MySQL `gas_rayhan` dengan pembungkus transaksi
(`DatabaseTransactions`) sehingga data uji di-rollback otomatis.
