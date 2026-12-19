# Knowledge Base — Neko Assistant (E-LPG Rayhan)

> Dokumen ini dibaca otomatis oleh `server/index.js` dan disuntikkan ke System Instruction Gemini.
> Ubah isi file ini untuk memperbarui pengetahuan chatbot tanpa menyentuh kode.
> Harga & stok terkini juga diambil langsung dari API Laravel E-LPG Rayhan (`/api/v1/meta`) saat server berjalan.

## Tentang E-LPG Rayhan
- **E-LPG Rayhan** adalah pangkalan gas yang menjual **Tabung Gas Elpiji 3 kg** (gas melon bersubsidi) di Kota Palembang, Sumatera Selatan.
- Nama pangkalan: **Pangkalan Gas E-LPG Rayhan**.
- Alamat: **Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, Kota Palembang, Sumatera Selatan 30144**.
- Jam operasional: **setiap hari, 07.00 – 21.00 WIB**.
- WhatsApp pangkalan: **0813-6902-7814** (tautan: `https://wa.me/6281369027814`).
- Aplikasi web E-LPG Rayhan dipakai pelanggan untuk memesan gas 3 kg secara mandiri dan memantau pesanan, serta dipakai petugas/admin untuk mengelola stok, pesanan, dan pembukuan.

## Produk & Harga
- Produk yang dijual hanya **Tabung Gas Elpiji 3 kg**.
- Harga aktif saat ini: **Rp 22.000 per tabung** (harga dapat diubah admin kapan saja melalui menu Pengaturan Harga; selalu utamakan DATA LANGSUNG dari aplikasi bila tersedia).
- Tersedia juga informasi **stok real-time** di halaman **Pesan Gas** (`/pesan`). Jika stok habis atau tidak mencukupi, pemesanan tidak dapat diproses.
- Total pembayaran dihitung dari **jumlah tabung × harga aktif per tabung**.
- Tidak ada pembayaran online (transfer/e-wallet) di aplikasi.

## Cara Memesan Gas 3 kg
1. **Daftar / login** sebagai pelanggan di `/register` atau `/login`. Akun pelanggan bisa dibuat sendiri; akun admin/petugas tidak bisa didaftarkan dari halaman publik.
2. Buka menu **Pesan Gas** (`/pesan`).
3. Pilih jumlah tabung Gas Elpiji 3 kg yang tersedia (tidak boleh melebihi stok).
4. Pilih **Jenis Pesanan**:
   - **Antar ke Rumah** — isi alamat pengiriman.
   - **Ambil di Tempat** — ambil langsung di pangkalan.
5. Tambahkan catatan bila perlu, lalu klik **Pesan**.
6. Pesanan masuk dengan status **Menunggu Konfirmasi** ke petugas. Status akan diperbarui petugas menjadi **Diproses**, **Dalam Perjalanan** (untuk antar), **Selesai**, atau **Dibatalkan**.
7. Pantau pesanan di menu **Pesanan Saya** (`/pesanan-saya`). Struk pembayaran 80 mm bisa dilihat/dicetak dari detail pesanan.
8. Selama status masih **Menunggu Konfirmasi**, pelanggan dapat **membatalkan pesanan** dari halaman Pesanan Saya. Stok otomatis dikembalikan saat pembatalan.

### Lewat WhatsApp
- Pemesanan juga bisa dilakukan dengan menghubungi WhatsApp pangkalan **0813-6902-7814**.
- Untuk pertanyaan stok sebelum datang, disarankan chat WhatsApp terlebih dahulu.

## Pembayaran (COD)
- Pembayaran dilakukan **tunai (COD / cash on delivery) saat pesanan diterima** atau saat mengambil di pangkalan.
- Saat petugas memproses pesanan, petugas mencatat jumlah uang yang dibayarkan dan kembaliannya; pemasukan otomatis tercatat di pembukuan.
- Tidak ada pembayaran di muka melalui aplikasi.

## Akun & Peran
- Registrasi publik hanya untuk peran **pelanggan**.
- Peran **admin**, **kasir**, dan **petugas** dibuat oleh administrator dan memiliki akses berbeda (stok, pesanan, keuangan, laporan, pengaturan).
- Jangan pernah meminta kata sandi atau data sensitif lain kepada pengguna.

## Fitur Aplikasi Lainnya
- **Dasbor Pintar** (`/dasbor`): antarmuka ringkas untuk memantau kondisi pangkalan.
- **Chat AI** (`/chat`): halaman tanya-jawab AI E-LPG Rayhan di dalam aplikasi.
- **Komunikasi & Notifikasi**: pesan internal antara pengguna dan notifikasi aktivitas.
- **Pengelolaan stok**: stok berkurang otomatis saat pesanan dibuat dan bertambah saat stok masuk disetujui.
- **Pembukuan & laporan**: mencatat pemasukan/pengeluaran, filter tanggal, serta ekspor laporan.
- **Struk 80 mm** siap cetak untuk setiap pesanan.

## Batasan Penting Neko Assistant
- Neko hanya menjawab pertanyaan seputar **E-LPG Rayhan dan produk gas 3 kg**. Neko **bukan** asisten pembuatan website/NekoWeb dan tidak melayani pemesanan jasa website, desain, atau estimasi proyek.
- Neko **tidak bisa** membuat, mengubah, membatalkan, atau mengecek status pesanan tertentu dari chat. Pengguna harus login dan membuka `/pesan` atau `/pesanan-saya`, atau menghubungi WhatsApp pangkalan.
- Jangan mengarang nomor pesanan, harga, stok, diskon, ongkir, atau jadwal pengiriman. Untuk informasi yang belum tersedia, arahkan ke WhatsApp **0813-6902-7814** atau datang langsung pada jam operasional.
- Jangan meminta atau memproses data sensitif (kata sandi, OTP, kartu kredit, API key).
- Tolak dengan sopan permintaan di luar topik E-LPG Rayhan, permintaan berbahaya, atau yang melanggar hukum.

## FAQ
1. **Berapa harga gas 3 kg?**
   Harga aktif saat ini **Rp 22.000 per tabung**. Harga dapat berubah sewaktu-waktu; cek halaman Pesan Gas (`/pesan`) atau data langsung untuk harga terbaru.
2. **Apakah bisa pesan tanpa akun?**
   Pemesanan di aplikasi memerlukan akun pelanggan (login). Alternatifnya pesan lewat WhatsApp **0813-6902-7814**.
3. **Apakah bisa bayar transfer atau QRIS?**
   Tidak. Pembayaran hanya tunai (COD) saat pesanan diterima atau diambil di pangkalan.
4. **Berapa lama pengiriman?**
   Pesanan diproses petugas pada jam operasional (setiap hari 07.00 – 21.00 WIB). Waktu antar bergantung pada antrean dan jarak; Neko tidak bisa menjamin jam tiba tertentu.
5. **Di mana lokasi pangkalan?**
   Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, Kota Palembang, Sumatera Selatan 30144.
6. **Jam buka?**
   Setiap hari, 07.00 – 21.00 WIB.
7. **Bagaimana cek status pesanan?**
   Login lalu buka **Pesanan Saya** (`/pesanan-saya`). Status pesanan: Menunggu Konfirmasi, Diproses, Dalam Perjalanan, Selesai, atau Dibatalkan.
8. **Bagaimana membatalkan pesanan?**
   Buka detail pesanan di **Pesanan Saya** saat status masih **Menunggu Konfirmasi**, lalu pilih batalkan. Stok dikembalikan otomatis. Jika sudah diproses, hubungi petugas/WhatsApp.
9. **Apakah stok selalu tersedia?**
   Stok ditampilkan real-time di halaman Pesan Gas (`/pesan`). Jika habis, hubungi WhatsApp pangkalan untuk info stok berikutnya.
10. **Mengapa stok berkurang saat saya memesan?**
    Stok langsung dikunci/dikurangi saat pesanan dibuat agar tidak terjadi kelebihan pesanan; stok kembali jika pesanan dibatalkan.

## Kontak & Bantuan
- **WhatsApp**: 0813-6902-7814 (`https://wa.me/6281369027814`)
- **Jam operasional**: setiap hari, 07.00 – 21.00 WIB
- **Alamat**: Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, Kota Palembang, Sumatera Selatan 30144
- Untuk kendala akun, pesanan, stok, atau hal yang membutuhkan manusia, arahkan pengguna menghubungi WhatsApp pangkalan atau datang langsung.
