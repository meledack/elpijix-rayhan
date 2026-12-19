# LAPORAN PENERAPAN CRUD — E-LPG RAYHAN

**Tanggal uji:** 23 November 2026
**Aplikasi:** E-LPG Rayhan (pangkalan gas Elpiji 3 kg)
**Lokasi proyek:** `e-lpg-rayhan`

## 1. Lingkungan Pengujian

| Komponen | Versi / Keterangan |
|---|---|
| Framework | **Laravel 13.42.0** |
| PHP | 8.5.11 (CLI) |
| DBMS | **MariaDB 10.4.32** (server MySQL-compatible, engine InnoDB) |
| Koneksi Laravel | `DB_CONNECTION=mysql` |
| Nama database | `gas_rayhan` |
| Web server uji | `http://127.0.0.1:8000` (`php artisan serve`) |

> Catatan: proyek memakai driver `mysql` milik Laravel, sedangkan server basis data yang terpasang adalah MariaDB 10.4.32. MariaDB kompatibel dengan sintaks MySQL yang dipakai aplikasi.

![Versi Laravel, PHP, dan DBMS](laporan-crud-gambar/versi-stack.png)

## 2. Apakah CRUD sudah diterapkan?

**Sudah.** CRUD diterapkan pada beberapa modul dengan pola Laravel MVC: *route → controller → model Eloquent → view Blade*. Contoh penerapan CRUD paling lengkap ada pada modul **Pelanggan** dan **Produk**.

| Modul | C | R | U | D | Lokasi utama |
|---|---|---|---|---|---|
| Pelanggan | ✅ | ✅ | ✅ | ✅ | `routes/web.php:76`, `PelangganController`, `resources/views/pelanggan/` |
| Produk & Stok | ✅ | ✅ | ✅ | ✅ | `routes/web.php:78`, `ProdukController`, `resources/views/produk/` |
| Pesanan | ✅ | ✅ | ⚠️ status | ✅ | `routes/web.php:85-90`, `PesananController`, `resources/views/pesanan/` |
| Pengajuan Stok | ✅ | ✅ | ⚠️ setujui/tolak | ✅ | `routes/web.php:106-112`, `PengajuanStokController` |
| Transaksi / Keuangan | ✅ | ✅ | ✅ | ✅ | `routes/web.php:93-103`, `TransaksiController`, `KeuanganController` |
| Komunikasi / Notifikasi | ✅ | ✅ | — | — | `KomunikasiController` |

Keterangan: Pesanan tidak memakai `edit/update` umum karena perubahan data pesanan dibatasi lewat aksi **ubah status** dan **batalkan pesanan**. Ini disengaja agar nominal dan detail pesanan tidak diubah sembarangan setelah dibuat.

## 3. Kode Inti CRUD (contoh: Pelanggan)

### a. Definisi route — `routes/web.php:76`

```php
Route::resource('pelanggan', PelangganController::class)->except(['show']);
```

`Route::resource` otomatis membentuk enam endpoint CRUD:

```text
GET|HEAD  /pelanggan                  pelanggan.index
GET|HEAD  /pelanggan/create           pelanggan.create
POST      /pelanggan                  pelanggan.store
GET|HEAD  /pelanggan/{pelanggan}/edit pelanggan.edit
PUT|PATCH /pelanggan/{pelanggan}      pelanggan.update
DELETE    /pelanggan/{pelanggan}      pelanggan.destroy
```

**Screenshot `routes/web.php`:**

![Deklarasi Route::resource untuk CRUD](laporan-crud-gambar/kode-route.png)

### b. Controller — `app/Http/Controllers/PelangganController.php`

```php
public function store(Request $request): RedirectResponse
{
    $data = $request->validate([
        'kode_pelanggan' => ['required', 'string', 'max:20', 'unique:pelanggan,kode_pelanggan'],
        'nama'           => ['required', 'string', 'max:120'],
        'telepon'        => ['required', 'string', 'max:20'],
        'alamat'         => ['required', 'string', 'max:500'],
        'saldo'          => ['nullable', 'integer', 'min:0'],
        'status'         => ['required', 'in:aktif,nonaktif'],
    ]);

    $data['saldo'] = (int) ($data['saldo'] ?? 0);

    Pelanggan::create($data);                         // CREATE

    return redirect()->route('pelanggan.index')
        ->with('sukses', 'Pelanggan "'.$data['nama'].'" berhasil ditambahkan.');
}

public function update(Request $request, Pelanggan $pelanggan): RedirectResponse
{
    $data = $request->validate([
        'kode_pelanggan' => ['required', 'string', 'max:20',
            'unique:pelanggan,kode_pelanggan,'.$pelanggan->id],   // abaikan ID sendiri
        'nama'    => ['required', 'string', 'max:120'],
        'telepon' => ['required', 'string', 'max:20'],
        'alamat'  => ['required', 'string', 'max:500'],
        'saldo'   => ['nullable', 'integer', 'min:0'],
        'status'  => ['required', 'in:aktif,nonaktif'],
    ]);

    $pelanggan->update($data);                        // UPDATE

    return redirect()->route('pelanggan.index')
        ->with('sukses', 'Data pelanggan berhasil diperbarui.');
}

public function destroy(Pelanggan $pelanggan): RedirectResponse
{
    if ($pelanggan->pesanan()->exists()) {            // jaga integritas relasi
        return back()->with('gagal',
            'Pelanggan memiliki riwayat pesanan sehingga tidak dapat dihapus.');
    }

    $pelanggan->delete();                             // DELETE

    return redirect()->route('pelanggan.index')
        ->with('sukses', 'Pelanggan berhasil dihapus.');
}
```

**Screenshot `PelangganController.php`:**

![Method store(), update(), destroy() pada PelangganController](laporan-crud-gambar/kode-controller.png)

### c. Model Eloquent — `app/Models/Pelanggan.php`

```php
protected $fillable = [
    'user_id', 'kode_pelanggan', 'nama', 'telepon',
    'alamat', 'saldo', 'status',
];

public function pesanan(): HasMany
{
    return $this->hasMany(Pesanan::class, 'pelanggan_id');
}
```

**Screenshot `Pelanggan.php`:**

![Model Eloquent Pelanggan (fillable + relasi)](laporan-crud-gambar/kode-model.png)

### d. Form Blade — `resources/views/pelanggan/form.blade.php:22-24`

```blade
<form method="POST"
      action="{{ $pelanggan->exists ? route('pelanggan.update', $pelanggan) : route('pelanggan.store') }}">
    @csrf
    @if ($pelanggan->exists) @method('PUT') @endif
```

**Screenshot `form.blade.php`:**

![Form Blade dengan @csrf dan @method](laporan-crud-gambar/kode-form.png)

**Screenshot `index.blade.php` (baris data + aksi Ubah/Hapus):**

![Tombol Ubah dan Hapus pada daftar pelanggan](laporan-crud-gambar/kode-index.png)

### e. Skema tabel — `database/migrations/2026_11_16_000001_create_pelanggan_table.php`

```php
Schema::create('pelanggan', function (Blueprint $table) {
    $table->id();
    $table->string('kode_pelanggan', 20)->unique();
    $table->string('nama', 120);
    $table->string('telepon', 20);
    $table->text('alamat');
    $table->decimal('saldo', 15, 0)->default(0);
    $table->string('status', 20)->default('aktif');
    $table->timestamps();
});
```

**Screenshot migration:**

![Skema tabel pelanggan pada migration](laporan-crud-gambar/kode-migration.png)

## 4. Hasil Uji CRUD

Pengujian dilakukan **end-to-end lewat HTTP** terhadap aplikasi yang berjalan, memakai sesi login admin asli, token CSRF, dan data uji sementara `PLG-UTS1` yang dihapus kembali setelah pengujian.

| No | Skenario | Metode & URL | Hasil | Status |
|---|---|---|---|---|
| 1 | Login admin | `POST /login` | 302 → `/dashboard` | ✅ PASS |
| 2 | READ daftar pelanggan | `GET /pelanggan` | 200, judul "Data Pelanggan" tampil | ✅ PASS |
| 3 | READ form tambah | `GET /pelanggan/create` | 200, form tampil | ✅ PASS |
| 4 | CREATE pelanggan | `POST /pelanggan` | 302 → `/pelanggan`, data tersimpan (id 86) | ✅ PASS |
| 5 | Verifikasi CREATE | `GET /pelanggan?q=PLG-UTS1` | 200, nama baru tampil | ✅ PASS |
| 6 | Validasi field wajib | `POST /pelanggan` (kosong) | 302 kembali ke form, 5 pesan error | ✅ PASS |
| 7 | Validasi kode unik | `POST /pelanggan` (kode sama) | 302, error "has already been taken" | ✅ PASS |
| 8 | READ form edit | `GET /pelanggan/86/edit` | 200, data lama terisi | ✅ PASS |
| 9 | UPDATE pelanggan | `PUT /pelanggan/86` | 302 → `/pelanggan`, nama/saldo/status berubah | ✅ PASS |
| 10 | Verifikasi UPDATE | `GET /pelanggan?q=PLG-UTS1` | 200, nilai baru tampil | ✅ PASS |
| 11 | DELETE pelanggan berpesanan | `DELETE /pelanggan/2` | 302, data Siti Aminah **tetap ada**, pesan penolakan tampil | ✅ PASS |
| 12 | DELETE pelanggan uji | `DELETE /pelanggan/86` | 302 → `/pelanggan` | ✅ PASS |
| 13 | Verifikasi DELETE | `GET /pelanggan?q=PLG-UTS1` | 200, data tidak lagi tampil | ✅ PASS |
| 14 | Keamanan: tamu | `GET /pelanggan` tanpa login | 302 → `/login` | ✅ PASS |
| 15 | Keamanan: role pelanggan | `GET /pelanggan` sebagai pelanggan | 302 → `/pesanan-saya` | ✅ PASS |
| 16 | READ modul produk | `GET /produk` dan `GET /produk/1/edit` | 200/200, GAS-01 tampil | ✅ PASS |

**Ringkasan: 16/16 pengujian PASS (0 gagal).**

- Jumlah pelanggan sebelum uji: **67**
- Setelah CREATE: **68** (record uji id 86)
- Setelah DELETE: **67** (tidak ada data uji tersisa)
- Data lama (Siti Aminah, id 2) tetap utuh beserta 1 pesanannya.

Pengujian juga membuktikan validasi server-side berjalan: pesan yang muncul antara lain
`The kode pelanggan field is required.` dan `The kode pelanggan has already been taken.`

**Screenshot hasil pengujian:**

![Hasil uji CRUD 16 dari 16 PASS](laporan-crud-gambar/hasil-uji.png)

## 5. Alasan Pendekatan yang Dipilih

1. **Pola MVC + Eloquent ORM.** Route, controller, model, dan view dipisahkan sesuai tanggung jawab. Eloquent memakai *prepared statement* sehingga aman dari SQL injection dan menyediakan relasi (`pelanggan → pesanan`) untuk kebutuhan aplikasi.
2. **`Route::resource` dan resource controller.** Enam endpoint CRUD Pelanggan/Produk terbentuk konsisten mengikuti konvensi REST, mengurangi penulisan route dan method berulang. `except(['show'])` dipakai karena halaman detail pelanggan tidak diperlukan — daftar sudah menampilkan data lengkap.
3. **Validasi di controller (`$request->validate`).** Validasi dilakukan di server agar tidak bisa dilewati dari browser; aturan `unique` diberi pengecualian ID saat update. Pesan error dikembalikan ke form melalui Blade.
4. **Route model binding.** Parameter `{pelanggan}` otomatis diubah menjadi objek `Pelanggan`; jika ID tidak ada, Laravel mengembalikan 404 tanpa kode pencarian manual.
5. **Pola PRG (Post/Redirect/Get) + flash message.** Setelah CREATE/UPDATE/DELETE pengguna dialihkan ke halaman daftar dengan pesan sukses, sehingga refresh tidak mengirim ulang data (mencegah duplikasi).
6. **CSRF token dan method spoofing.** Form Blade memakai `@csrf`; operasi `PUT`/`DELETE` dikirim lewat `@method(...)` karena form HTML hanya mendukung GET/POST. Ini menjaga keamanan operasi tulis.
7. **Middleware role.** Hanya `admin`, `kasir`, dan `petugas` yang boleh mengakses panel data; pelanggan diarahkan ke halaman pesanannya, tamu diarahkan ke login.

   ![Middleware EnsureUserRole sebagai penjaga akses peran](laporan-crud-gambar/kode-middleware.png)
8. **Penjagaan integritas data sebelum DELETE.** Pelanggan yang sudah memiliki pesanan dan produk yang sudah dipakai transaksi tidak dihapus, sehingga riwayat transaksi tetap valid.
9. **Pagination dan pencarian di sisi server.** Daftar pelanggan/produk memakai `paginate(10)` dan filter `q`, sehingga tetap ringan saat data bertambah.
10. **Pengujian HTTP langsung, bukan `RefreshDatabase` pada data asli.** Pengujian memakai record sementara yang dibuat dan dihapus kembali, sehingga CRUD terverifikasi tanpa merusak data pangkalan yang sudah ada.

## 6. Kesimpulan

Project **E-LPG Rayhan** sudah menerapkan CRUD secara nyata, bukan hanya halaman statis. Implementasi utama berada pada modul **Pelanggan**, **Produk & Stok**, **Pesanan**, **Pengajuan Stok**, dan **Transaksi/Keuangan**. Pengujian end-to-end modul Pelanggan menunjukkan **16 dari 16 skenario berhasil**, mencakup Create, Read, Update, Delete, validasi, keamanan akses, dan penjagaan integritas data.

---

**Lampiran berkas kode utama**

- `routes/web.php`
- `app/Http/Controllers/PelangganController.php`
- `app/Http/Controllers/ProdukController.php`
- `app/Http/Controllers/PesananController.php`
- `app/Models/Pelanggan.php`, `app/Models/Produk.php`, `app/Models/Pesanan.php`
- `resources/views/pelanggan/`, `resources/views/produk/`, `resources/views/pesanan/`
- `database/migrations/2026_11_16_000001_create_pelanggan_table.php`
- `app/Http/Middleware/EnsureUserRole.php`
