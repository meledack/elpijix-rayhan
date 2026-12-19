# DOKUMEN SPESIFIKASI KEBUTUHAN DAN DESAIN PERANGKAT LUNAK (SRS & SDD)

**Proyek Terintegrasi: Analisis & Perancangan Sistem (IF301)**
Terintegrasi dengan: Technopreneurship, Pemrograman Web Lanjutan, Metode Pengujian, & Rekayasa Perangkat Lunak

---

## INFORMASI PROYEK & DOKUMEN

| Item | Keterangan |
|---|---|
| Nama Judul Proyek | **E-LPG RAYHAN** — Sistem Informasi Pangkalan Gas Elpiji 3 kg |
| Kode / Nama Mata Kuliah | IF301 RPL — (2 SKS) |
| Tim Penyusun / Kelompok | Adam Nugraha · Kgs M Rayhan · M. Ilham Ishaq Ibrahim |
| Versi Dokumen | v1.0 (Dokumen Terintegrasi SRS & SDD) |
| Tanggal Penyusunan | 04 / November / 2026 |
| Teknologi Sistem | Laravel 13 · PHP 8.5 · MySQL/MariaDB 10.4 · Blade (Server-Rendered) |

### Pembagian Penyusunan Bagian Dokumen

| Bagian | Judul Bagian | Penanggung Jawab |
|---|---|---|
| 1 | Pendahuluan (SRS) | Kgs M Rayhan |
| 2 | Spesifikasi Kebutuhan Sistem (SRS) | M. Ilham Ishaq Ibrahim |
| 3 | Pemodelan Proses Bisnis & Fungsi Sistem (SRS) | M. Ilham Ishaq Ibrahim |
| 4 | Matriks Ketertelusuran Kebutuhan (SRS) | Kgs M Rayhan |
| 5 | Perancangan Struktur Objek & Dinamis (SDD) | Adam Nugraha |
| 6 | Perancangan Arsitektur & Antarmuka (SDD) | Adam Nugraha |

---

# BAGIAN I: SPESIFIKASI KEBUTUHAN PERANGKAT LUNAK (SRS)

## 1. PENDAHULUAN
*Penanggung jawab: Kgs M Rayhan*

### 1.1 Latar Belakang & Pernyataan Masalah (Problem Statement)
*(Acuan Pertemuan 2 — Sub-CPMK2)*

Pangkalan gas elpiji merupakan usaha mikro yang menjual satu produk utama, yaitu **tabung gas elpiji 3 kg**, dengan skema penjualan **COD (Cash on Delivery)** — pembayaran dilakukan saat barang diterima. Dalam praktiknya, proses pemesanan, pencatatan stok, dan pembukuan masih dilakukan secara manual: pesanan masuk melalui pesan WhatsApp, dicatat pada buku tulis, stok dihitung dengan opname berkala, dan rekap keuangan disusun di akhir bulan. Kondisi ini menimbulkan ketelitian yang rendah dan waktu pemrosesan yang lama.

**Tabel 1.1 — Aspek Masalah**

| Aspek Masalah | Deskripsi Rinci |
|---|---|
| **Pernyataan Masalah (Problem Statement)** | Pemilik dan kasir pangkalan gas elpiji 3 kg kesulitan mengelola pesanan masuk, memantau sisa stok, dan menyusun pembukuan karena seluruh proses dilakukan manual (buku tulis + WhatsApp), tanpa satu sistem terpadu yang menampilkan data secara *real-time*. |
| **Bukti Masalah (Evidence)** | Hasil observasi lapangan pada pangkalan gas: (1) pesanan yang masuk melalui WhatsApp sering terlewat saat kasir sedang melayani pembeli datang; (2) pencatatan transaksi kulakan (stok masuk) dan penjualan tidak saling terhubung, sehingga rekap keuangan baru disusun beberapa hari setelahnya; (3) stok fisik dan catatan buku tidak jarang selisih karena opname dilakukan tidak terjadwal; (4) tidak ada arsip struk sehingga komplikasi pelanggan (barang kurang/salah) sulit ditelusuri. |
| **Dampak Masalah** | (a) **Waktu**: rekap keuangan bulanan memakan waktu berhari-hari; (b) **Biaya**: selisih stok menimbulkan kerugian langsung karena tabung hilang/tidak tercatat; (c) **Efisiensi**: kasir menggandakan pekerjaan (melayani sekaligus mencatat manual) sehingga pelanggan menunggu lama; (d) **Keputusan**: pemilik tidak mengetahui sisa stok dan arus kas terkini sehingga sering kehabisan stok di saat ramai (langka) atau menumpuk di saat sepi. |
| **Tujuan & Manfaat Solusi** | Membangun aplikasi web **E-LPG Rayhan** yang mengintegrasikan: pemesanan (oleh kasir maupun mandiri oleh pelanggan), pengelolaan stok masuk, pembukuan transaksi pemasukan/pengeluaran, laporan keuangan berfilter tanggal, cetak struk termal 80 mm, serta notifikasi dan komunikasi terpusat — sehingga data akurat *real-time*, pencatatan cukup satu kali (*single entry*), dan pemilik dapat mengambil keputusan berbasis data. |

### 1.2 Pemetaan Pemangku Kepentingan (Stakeholder Mapping)
*(Acuan Pertemuan 2 — Sub-CPMK2)*

**Tabel 1.2 — Stakeholder Mapping**

| Stakeholder | Peran dalam Sistem | Kepentingan / Kebutuhan Utama | Tingkat Pengaruh / Prioritas |
|---|---|---|---|
| **Admin (Pemilik Pangkalan)** | Pengelola data master, pemegang otoritas tertinggi (persetujuan pengajuan stok, pengaturan harga jual) | Memantau arus kas, stok, dan kinerja penjualan; menyetujui/menolak pengajuan restock | **Tinggi / Utama** |
| **Kasir / Petugas** | Pengguna operasional harian: membuat pesanan, mencatat stok masuk & transaksi, melayani pelanggan | Input cepat, data selalu akurat, struk siap cetak, laporan siap pakai | **Tinggi / Utama** |
| **Pelanggan** | Pengguna akhir aplikasi web: memesan mandiri, memantau status pesanan, mencetak struk | Kemudahan memesan (harga jelas, bayar COD), transparansi status, bantuan cepat via chatbot/chat | **Tinggi / Utama** |
| **Chatbot AI (E-LPG Rayhan AI)** | Agen otomatis pendamping: menjawab pertanyaan, menganalisis laporan, merumuskan rekomendasi stok | Ketersediaan layanan (fallback provider), jawaban akurat sesuai data | Sedang / Pendukung |
| **Penyedia Layanan Eksternal** (Gemini/Groq API, WhatsApp) | Penyedia infrastruktur AI dan kanal komunikasi pesanan | Ketersediaan API dan kepatuhan terhadap batas kuota (*rate limit*) | Sedang / Eksternal |

### 1.3 Ruang Lingkup & Kelayakan (Scope & Feasibility)
*(Acuan Pertemuan 2 — Sub-CPMK2)*

**Batas Sistem (System Scope)**

| **TERMASUK dalam cakupan** | **TIDAK TERMASUK dalam cakupan** |
|---|---|
| Penjualan **hanya satu produk**: tabung gas elpiji 3 kg (harga tetap Rp 22.000) | Penjualan produk lain (elpiji 12 kg, kompor, aksesoris) |
| Pemesanan oleh kasir dan pemesanan mandiri pelanggan | Integrasi dengan *marketplace* atau aplikasi pihak ketiga |
| Pembayaran **COD (tunai saat terima)** dengan perhitungan kembalian | Pembayaran *online* (transfer bank, QRIS, *e-wallet*) dan saldo akun pelanggan (semua Rp 0) |
| Stok masuk (kulakan), pengajuan restock dengan persetujuan admin | Multi-gudang / multi-cabang dan prediksi stok berbasis *machine learning* |
| Pembukuan transaksi (pemasukan/pengeluaran), laporan berfilter tanggal, cetak struk termal 80 mm | Laporan keuangan otomatis terhubung perpajakan/surat jalan resmi |
| Notifikasi internal, *live chat* antar pengguna, kiriman info pesanan via WhatsApp, chatbot AI | Aplikasi mobile asli (iOS/Android); cakupan hanya *web responsive* |

**Asumsi & Kendala**
1. Sistem dijalankan pada lingkungan XAMPP (Apache/PHP 8.5 + MariaDB 10.4) di jaringan lokal kampus/rumah; koneksi internet hanya diperlukan untuk fitur AI dan tautan WhatsApp.
2. Tenggat waktu proyek integrasi IF301 menuntut cakupan tetap pada satu lini produk agar kualitas pengujian terjaga.
3. Ketersediaan API AI (Gemini/Groq) bergantung pada kuota dan kondisi jaringan eksternal — oleh karena itu sistem dirancang memiliki **cadangan model (*fallback*) lintas provider** dan menampilkan pesan yang ramah bila layanan sedang gangguan.
4. Nama, foto, dan data pelanggan pada dokumen uji bersifat contoh (*sample data*) untuk keperluan pengujian.

**Kajian Kelayakan (Business Case)**
- **Teknis**: layak — Laravel 13 + MySQL merupakan *stack* matang, gratis, dan didukung dokumentasi luas; seluruh fitur inti telah dibangun dan diuji (96 file PHP lolos pemeriksaan sintaks, 76 route aktif, pengujian fungsional lulus).
- **Operasional**: layak — antarmuka *server-rendered* sederhana, responsif untuk ponsel, dan tidak memerlukan pelatihan panjang (kasir cukup mengikuti alur form; pelanggan cukup menekan tombol pemesanan).
- **Ekonomis**: layak — biaya infrastruktur Rp 0 (perangkat lunak *open-source*), biaya AI memakai API *free tier*, biaya satu-satunya adalah koneksi internet.

### 1.4 Rencana & Instrumen Elisitasi Kebutuhan
*(Acuan Pertemuan 3 — Sub-CPMK3 / Tugas 1)*

**Metode Elisitasi**: Wawancara Terstruktur & Observasi Lapangan

| Item | Keterangan |
|---|---|
| Responden | Bpk. Rayhan (Pemilik pangkalan gas elpiji) · Kasir pangkalan · 2 pelanggan tetap |
| Tanggal/Tempat | 04–10 November 2026 · Pangkalan gas Rayhan dan sesi daring (WhatsApp) |
| Instrumen Utama | 1. Bagaimanakah alur pencatatan transaksi saat ini?<br>2. Masalah apa yang paling sering muncul saat pemrosesan data?<br>3. Fitur apa yang paling penting ada di sistem web yang baru?<br>4. Bagaimana pelanggan biasanya memesan dan kapan mereka menanyakan pesanannya?<br>5. Bagaimana pemilik mengetahui sisa stok dan keuntungan bulanan? |

**Temuan Ringkas Elisitasi**

| No | Temuan | Kebutuhan yang Ditimbulkan |
|---|---|---|
| 1 | Pesanan masuk via WhatsApp dan dicatat manual; sering terlewat saat ramai | Pemesanan terstruktur (kasir & mandiri pelanggan) + notifikasi |
| 2 | Stok dicatat terpisah dari transaksi penjualan | Stok masuk otomatis memicu catatan pengeluaran |
| 3 | Rekap keuangan disusun manual di akhir bulan | Modul transaksi + laporan berfilter tanggal |
| 4 | Pelanggan menanyakan status pesanan berulang | Halaman "Pesanan Saya" + *live chat* + chatbot AI |
| 5 | Tidak ada bukti transaksi saat COD | Cetak struk termal 80 mm (cetak/PDF) |

## 2. SPESIFIKASI KEBUTUHAN SISTEM
*Penanggung jawab: M. Ilham Ishaq Ibrahim*

### 2.1 Kebutuhan Fungsional (Functional Requirements) & Acceptance Criteria
*(Acuan Pertemuan 4 — Sub-CPMK4)*

**Tabel 2.1 — Kebutuhan Fungsional**

| ID Kebutuhan | Deskripsi Kebutuhan Fungsional | Prioritas | Acceptance Criteria (Kriteria Penerimaan) |
|---|---|---|---|
| FR-001 | Sistem harus memungkinkan pengguna melakukan login dengan email dan kata sandi. | High | Kredensial valid → dialihkan ke halaman awal sesuai peran (pelanggan → Pesanan Saya; petugas → Dashboard). Kredensial salah → pesan error "Email atau kata sandi salah" dan tetap di halaman login. |
| FR-002 | Sistem harus memungkinkan pendaftaran akun baru dengan pemilihan peran (pelanggan atau petugas) — petugas wajib mengisi kode petugas. | High | Form register menampilkan/menyembunyikan kode petugas sesuai peran yang dipilih; akun tersimpan dengan peran yang dipilih dan sandi terenkripsi *bcrypt*; pendaftar langsung masuk ke halaman awalnya. |
| FR-003 | Sistem harus menampilkan dashboard operasional berisi ringkasan data (pesanan, stok, keuangan, pengajuan) beserta tombol ringkasan AI. | High | Dashboard memuat 4 kartu ringkasan + tabel pesanan terbaru; menekan tombol ringkasan AI menampilkan analisis naratif (atau pesan ramah bila layanan AI gangguan) tanpa memuat ulang halaman. |
| FR-004 | Sistem harus memungkinkan pengelolaan data produk (tambah, ubah, hapus, nonaktifkan) termasuk foto produk. | High | Form produk tersimpan dan tampil di daftar; produk tidak valid (nama/harga kosong) ditolak dengan pesan validasi; foto tampil pada kartu produk. |
| FR-005 | Sistem harus memungkinkan petugas membuat pesanan baru dengan baris item dinamis dan perhitungan total serta kembalian otomatis. | High | Menambah/menghapus baris item berfungsi; total = Σ(jumlah × harga) dan kembalian = dibayar − total dihitung otomatis; stok berkurang sesuai jumlah setelah pesanan tersimpan. |
| FR-006 | Sistem harus memungkinkan perubahan status pesanan melalui dropdown pada daftar pesanan. | High | Memilih status baru langsung menyimpan (AJAX) dan menampilkan konfirmasi; status berubah di database dan tampil konsisten di daftar, detail, serta riwayat pelanggan. |
| FR-007 | Sistem harus menyediakan struk pembayaran berformat termal 80 mm yang dapat dicetak atau disimpan sebagai PDF. | High | Halaman struk menampilkan nomor pesanan, nomor transaksi, tanggal, kasir, pelanggan, rincian item (jumlah × harga), TOTAL, TUNAI, dan status LUNAS; dialog cetak menghasilkan dokumen selebar 80 mm. |
| FR-008 | Sistem harus memungkinkan pelanggan memesan mandiri melalui halaman "Pesan Gas" (pilih jumlah → isi data pengiriman → buat pesanan). | High | Pelanggan memilih jumlah > 0 lalu menekan "Buat Pesanan" → pesanan baru berstatus *Menunggu Konfirmasi* tersimpan milik pelanggan yang bersangkutan; jumlah 0 ditolak dengan pesan "Pilih minimal satu produk dengan jumlah lebih dari 0." |
| FR-009 | Sistem harus memungkinkan pelanggan membatalkan pesanan miliknya sendiri dengan konfirmasi. | High | Tombol "Batalkan Pesanan" memunculkan dialog konfirmasi berisi nomor pesanan; setelah dikonfirmasi status berubah menjadi *Dibatalkan* dan tampil pada daftar pesanan pelanggan. |
| FR-010 | Sistem harus menampilkan riwayat pesanan pelanggan lengkap dengan detail item dan struk. | High | Halaman "Pesanan Saya" menampilkan daftar pesanan (nomor, status, tanggal, jumlah item, total) dan halaman detail memuat tabel item + tombol cetak struk. |
| FR-011 | Sistem harus memungkinkan pencatatan stok masuk (kulakan) yang otomatis menambah stok produk dan mencatat transaksi pengeluaran. | High | Form stok masuk tersimpan → stok produk bertambah sejumlah inputan → transaksi pengeluaran kategori "Kulakan Stok" tercipta otomatis dengan nomor dan tanggal yang sama. |
| FR-012 | Sistem harus memungkinkan petugas mengajukan pembelian stok dan **hanya admin** yang menyetujui/menolaknya. | High | Pengajuan tersimpan berstatus *Menunggu*; petugas/kasir **tidak** melihat tombol setujui/tolak; admin menekan Setujui → status *Disetujui* + transaksi pengeluaran tercatat; menekan Tolak → status *Ditolak*. |
| FR-013 | Sistem harus memungkinkan pencatatan transaksi keuangan manual (pemasukan/pengeluaran) beserta penghapusan. | High | Form transaksi tersimpan dengan nomor transaksi unik (TRX-YYYYMMDD-NNN); terhapus → hilang dari daftar dan total ringkasan menyesuaikan. |
| FR-014 | Sistem harus menyediakan laporan keuangan dengan filter rentang tanggal, ringkasan pemasukan/pengeluaran/saldo, dan tombol analisis AI. | High | Memilih tanggal awal–akhir dan menekan Terapkan menampilkan transaksi pada rentang tersebut beserta total; tombol AI menampilkan analisis naratif (atau pesan gangguan yang ramah). |
| FR-015 | Sistem harus memungkinkan pengelolaan data pelanggan (tambah, ubah, hapus, pencarian). | High | Form pelanggan tersimpan dengan kode pelanggan otomatis (PLG-NNN); pencarian menyaring berdasarkan nama/kode/telepon; data tampil lengkap dengan email agar identitas tidak tertukar. |
| FR-016 | Sistem harus memungkinkan admin mengatur harga jual produk. | High | Hanya admin yang dapat membuka menu Pengaturan Harga; harga baru langsung dipakai pada form pesanan berikutnya. |
| FR-017 | Sistem harus menyediakan notifikasi internal per pengguna dengan penanda belum dibaca dan aksi "Tandai semua dibaca". | High | Lonceng notifikasi menampilkan jumlah belum dibaca; menekan notifikasi menandai terbaca per item; "Tandai semua dibaca" menghapus seluruh penanda sekaligus. |
| FR-018 | Sistem harus menyediakan *live chat* antar pengguna dan pengiriman info pesanan via WhatsApp. | High | Pesan terkirim tampil di ruang percakapan dan penanda pesan belum dibaca berkurang setelah dibuka; tombol "Kirim Info via WhatsApp" membuka WhatsApp dengan nomor pelanggan terpilih (tampilan Nama + email) dan teks siap kirim. |
| FR-019 | Sistem harus menyediakan chatbot AI yang dapat diakses semua peran (balon mengambang + halaman chat penuh). | High | Menekan balon AI membuka panel chat dengan sapaan sesuai nama pengguna dan saran pertanyaan sesuai peran (pelanggan → harga/cara pesan/status); mengirim pertanyaan memunculkan jawaban AI beserta tombol "Salin jawaban"; halaman chat menyimpan riwayat dan mendukung "Chat Baru". |
| FR-020 | Sistem harus menyediakan fitur AI pendukung: deskripsi produk, pembuat pesan WA, ringkasan dashboard, analisis laporan, dan rekomendasi pengajuan stok. | Med | Tiap tombol AI mengirim data konteks ke layanan AI dan menampilkan hasil di halaman yang sama; bila provider utama gagal, sistem otomatis mencoba model/provider cadangan; bila seluruh percobaan gagal, ditampilkan pesan "Layanan AI sedang tidak tersedia atau kuota key habis. Coba lagi beberapa menit lagi." |
| FR-021 | Sistem harus menerapkan otorisasi berbasis peran (*RBAC*) pada seluruh rute — khususnya persetujuan pengajuan stok dan pengaturan harga khusus admin. | High | Mengakses rute admin sebagai petugas/pelanggan menghasilkan penolakan (403); menu terkait tidak dirender pada sidebar peran yang tidak berwenang; rute hanya untuk pelanggan (Pesan, Pesanan Saya) tidak dapat dibuka petugas, dan sebaliknya. |

### 2.2 Kebutuhan Non-Fungsional (Non-Functional Requirements)
*(Acuan Pertemuan 4 — Sub-CPMK4)*

**Tabel 2.2 — Kebutuhan Non-Fungsional**

| ID Kebutuhan | Kategori | Spesifikasi Target Terukur |
|---|---|---|
| NFR-001 | Performance / Kecepatan | Waktu respon (*response time*) halaman kurang dari 2 detik pada kondisi normal; seluruh 38 halaman uji dimuat dalam < 1 detik pada server lokal. |
| NFR-002 | Security / Keamanan | Kata sandi dienkripsi *bcrypt*; seluruh form dilindungi CSRF token; validasi input *server-side* (Form Request/validation); proteksi *SQL Injection* melalui *prepared statement* Eloquent; pembatasan percobaan login & *throttle* endpoint AI. |
| NFR-003 | Usability / Kemudahan Pakai | *Mobile-first* (sidebar lipat, tabel berubah kartu di layar kecil); alur inti ≤ 4 langkah; aksi destruktif (hapus, batalkan) selalu diawali dialog konfirmasi; format rupiah konsisten (Rp 22.000). |
| NFR-004 | Availability / Ketersediaan | Fitur AI memiliki fallback lintas provider (Groq → Gemini) dan model cadangan sehingga tetap berfungsi saat satu provider bermasalah; aplikasi tetap dapat dipakai penuh tanpa koneksi internet (hanya AI & tautan WA yang terganggu). |
| NFR-005 | Integrity / Integritas Data | Relasi *foreign key* antar tabel; pencatatan stok + transaksi dilakukan dalam satu transaksi database (atomik); subtotal selalu = jumlah × harga (diverifikasi otomatis); status pesanan memakai ENUM terbatas. |
| NFR-006 | Maintainability / Dapat Dirawat | Arsitektur MVC Laravel; kode melalui pemeriksaan gaya (Laravel Pint) dan pengujian otomatis (`php artisan test`); konfigurasi terpusat (`.env`, `config/*.php`). |
| NFR-007 | Compatibility / Kompatibilitas | Berjalan pada browser modern (Chrome, Edge, Firefox, Safari) versi terkini; tampilan responsif 360 px–1920 px; cetak struk mendukung kertas termal 80 mm. |

## 3. PEMODELAN PROSES BISNIS & FUNGSI SISTEM
*Penanggung jawab: M. Ilham Ishaq Ibrahim*

### 3.1 Pemodelan Proses Bisnis (BPMN)
*(Acuan Pertemuan 5 — Sub-CPMK5)*

**(a) Proses SEBELUM adanya sistem (manual — buku tulis + WhatsApp)**

```mermaid
flowchart LR
    A(["Pelanggan memesan<br/>via WhatsApp"]) --> B["Kasir mencatat<br/>pesanan di buku tulis"]
    B --> C{"Stok cukup?"}
    C -- "Ya" --> D["Pesanan diantar,<br/>bayar tunai dicatat manual"]
    C -- "Tidak" --> E["Kasir menelfon<br/>kulakan → catat di buku"]
    D --> F["Catatan penjualan<br/>tercecer di banyak buku"]
    E --> F
    F --> G["Pemilik menyusun rekap<br/>keuangan manual akhir bulan"]
    G --> H(["Selisih stok &<br/>rekap telat"])

    classDef proses fill:#fef3c7,stroke:#b45309,color:#78350f
    classDef masalah fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
    class B,D,E,F,G proses
    class H masalah
```

**(b) Proses SESUDAH adanya sistem E-LPG Rayhan (terintegrasi)**

```mermaid
flowchart LR
    subgraph PESANAN
        A1(["Pelanggan pesan mandiri<br/>di aplikasi"]) --> C1["Pesanan tersimpan<br/>otomatis (Menunggu Konfirmasi)"]
        A2(["Kasir input pesanan<br/>saat COD datang"]) --> C2["Form pesanan:<br/>item, total, kembalian"]
        C1 --> D1["Kasir mengubah status<br/>via dropdown"]
        C2 --> D1
        D1 --> E1["Struk termal 80 mm<br/>dicetak / PDF"]
    end
    subgraph STOK
        F1["Stok masuk dicatat"] --> F2["Stok bertambah +<br/>transaksi pengeluaran<br/>tercatat otomatis"]
        F3["Petugas ajukan restock"] --> F4{"Admin setujui?"}
        F4 -- "Setujui" --> F5["Transaksi pengeluaran<br/>+ status Disetujui"]
        F4 -- "Tolak" --> F6["Status Ditolak"]
    end
    subgraph KEUANGAN
        G1["Semua transaksi<br/>terpusat di modul Keuangan"] --> G2["Laporan filter tanggal<br/>+ analisis AI"]
    end
    subgraph LAYANAN
        H1["Notifikasi internal"] --> H2["Live chat + info via WA"]
        H3["Chatbot AI 24/7"] --> H2
    end
    E1 --> G1
    F2 --> G1
    F5 --> G1
    G2 --> I(["Pemilik mengetahui stok &<br/>arus kas real-time"])

    classDef baik fill:#d1fae5,stroke:#047857,color:#064e3b
    class I,E1,G2 baik
```

### 3.2 Diagram Use Case (Use Case Diagram)
*(Acuan Pertemuan 5 — Sub-CPMK5)*

```mermaid
flowchart LR
    admin(("Admin"))
    kasir(("Kasir /<br/>Petugas"))
    pelanggan(("Pelanggan"))
    ai(("Sistem AI<br/>(Eksternal)"))

    subgraph SISTEM["Sistem E-LPG Rayhan"]
        UC01(["Autentikasi Pengguna"])
        UC02(["Kelola Data Produk"])
        UC03(["Membuat Pesanan"])
        UC04(["Mengelola Status Pesanan"])
        UC05(["Cetak Struk 80 mm"])
        UC06(["Pesan & Batalkan Mandiri"])
        UC07(["Catat Stok Masuk"])
        UC08(["Pengajuan & Persetujuan Stok"])
        UC09(["Kelola Keuangan & Laporan"])
        UC10(["Berkomunikasi (Chat & WA)"])
        UC11(["Tanya Chatbot AI"])
    end

    admin --> UC01 & UC02 & UC08 & UC09
    kasir --> UC01 & UC02 & UC03 & UC04 & UC05 & UC07 & UC09 & UC10
    pelanggan --> UC01 & UC06 & UC05 & UC10 & UC11
    admin -.-> UC11
    kasir -.-> UC11
    ai -.-> UC11
```

### 3.3 Deskripsi Use Case & Activity Diagram
*(Acuan Pertemuan 5 — Sub-CPMK5 / Tugas 2)*

**Tabel 3.1 — Ringkasan Use Case**

| ID | Nama Use Case | Aktor Utama | Deskripsi Singkat |
|---|---|---|---|
| UC-01 | Autentikasi Pengguna | Semua peran | Login dan pendaftaran akun dengan pemilihan peran. |
| UC-02 | Kelola Data Produk | Admin, Kasir | Tambah/ubah/hapus data produk & foto. |
| UC-03 | Membuat Pesanan | Kasir/Petugas | Input item dinamis, hitung total & kembalian, simpan pesanan. |
| UC-04 | Mengelola Status Pesanan | Kasir/Petugas | Mengubah status pesanan melalui dropdown. |
| UC-05 | Cetak Struk 80 mm | Kasir, Pelanggan | Menampilkan & mencetak struk termal. |
| UC-06 | Pesan & Batalkan Mandiri | Pelanggan | Pesanan mandiri dan pembatalan dengan konfirmasi. |
| UC-07 | Catat Stok Masuk | Petugas/Kasir | Pencatatan kulakan + transaksi pengeluaran otomatis. |
| UC-08 | Pengajuan & Persetujuan Stok | Petugas → Admin | Pengajuan restock dan persetujuan khusus admin. |
| UC-09 | Kelola Keuangan & Laporan | Admin, Petugas | Transaksi, ringkasan, laporan berfilter + analisis AI. |
| UC-10 | Berkomunikasi (Chat & WA) | Semua peran | Live chat, notifikasi, dan kirim info via WhatsApp. |
| UC-11 | Tanya Chatbot AI | Semua peran | Pertanyaan jawab AI tentang harga, pesanan, operasional. |

---

**UC-01: Autentikasi Pengguna**
- **Aktor Utama**: Admin, Kasir/Petugas, Pelanggan
- **Deskripsi Singkat**: Pengguna masuk ke sistem dengan email & kata sandi, atau mendaftarkan akun baru beserta perannya.
- **Pre-condition**: Pengguna membuka halaman login/register (hanya tamu yang dapat mengakses).
- **Post-condition**: Pengguna terautentikasi dan mendarat di halaman awal sesuai peran.
- **Alur Utama**: (1) Pengguna membuka `/login`. (2) Mengisi email & kata sandi, menekan "Masuk". (3) Sistem memvalidasi kredensial (bcrypt). (4) Sistem mengarahkan ke halaman awal: pelanggan → Pesanan Saya; petugas → Dashboard.
- **Alur Alternatif / Error**: (a) Kredensial salah → pesan "Email atau kata sandi salah" dan form tidak dikosongkan. (b) Tamu mengakses halaman login saat sudah login → dialihkan ke halaman awal. (c) Pada `/register`, memilih peran "Petugas" → kolom kode petugas muncul (`toggleRole`); peran "Pelanggan" → kolom kode petugas disembunyikan dan kolom telepon muncul.

**UC-02: Kelola Data Produk**
- **Aktor Utama**: Admin, Kasir/Petugas
- **Deskripsi Singkat**: Tambah, ubah, dan hapus data produk tabung gas beserta foto dan harga.
- **Pre-condition**: Pengguna sudah login dengan peran admin/kasir/petugas.
- **Post-condition**: Data produk tersimpan/terubah di basis data dan tampil pada daftar produk.
- **Alur Utama**: (1) Pilih menu "Produk". (2) Sistem menampilkan daftar produk (kode, nama, harga, stok, foto). (3) Tekan "Tambah Produk", isi formulir (nama, kode otomatis, harga beli, harga jual, stok minimal, foto). (4) Sistem memvalidasi dan menyimpan. (5) Produk baru tampil di daftar dan pada form pesanan.
- **Alur Alternatif / Error**: (a) Data tidak lengkap/angka tidak valid → pesan validasi per field. (b) Foto tidak dipilih saat ubah → foto lama dipertahankan. (c) Menghapus produk → dialog konfirmasi; produk dengan riwayat pesanan tidak menghapus riwayat transaksi (integritas data).

**UC-03: Membuat Pesanan**
- **Aktor Utama**: Kasir/Petugas
- **Deskripsi Singkat**: Input pesanan baru dengan baris item dinamis, perhitungan total & kembalian, lalu cetak struk.
- **Pre-condition**: Pengguna login; stok produk mencukupi.
- **Post-condition**: Pesanan tersimpan (status *Menunggu Konfirmasi*), stok berkurang, dan siap dicetak struknya.
- **Alur Utama**: (1) Pilih menu "Pesanan" → "Buat Pesanan". (2) Tambah baris item, pilih produk (GAS-01), isi jumlah — sistem menampilkan "Stok tersedia: n". (3) Sistem menghitung total otomatis (contoh: 3 × Rp 22.000 = Rp 66.000). (4) Isi "Dibayar" → kembalian dihitung otomatis (Rp 100.000 − Rp 66.000 = Rp 34.000). (5) Pilih jenis pesanan (Antar/Ambil), isi alamat bila antar. (6) Tekan "Buat Pesanan" → pesanan tersimpan. (7) Buka struk → cetak/PDF.
- **Alur Alternatif / Error**: (a) Jumlah melebihi stok → input dibatasi stok tersedia. (b) Baris tanpa produk/jumlah 0 → validasi "Pilih minimal satu produk dengan jumlah lebih dari 0." (c) Dibayar < total → pesan bahwa pembayaran kurang.

**UC-04: Mengelola Status Pesanan**
- **Aktor Utama**: Kasir/Petugas
- **Deskripsi Singkat**: Mengubah status pesanan melalui dropdown pada daftar pesanan.
- **Pre-condition**: Pesanan sudah ada; status saat ini diketahui.
- **Post-condition**: Status pesanan diperbarui dan tercermin pada semua tampilan (daftar, detail, riwayat pelanggan, struk).
- **Alur Utama**: (1) Buka menu "Pesanan". (2) Pada baris pesanan, pilih status baru di dropdown (Diproses → Dalam Perjalanan → Selesai). (3) Form otomatis dikirim (AJAX). (4) Sistem menyimpan dan menampilkan pesan konfirmasi "Status pesanan …".
- **Alur Alternatif / Error**: (a) Status dipilih sama dengan sebelumnya → pesan "Status pesanan tetap …" (tidak ada perubahan). (b) Pesanan sudah *Selesai*/*Dibatalkan* → status final tidak diubah kembali.

**UC-05: Cetak Struk 80 mm**
- **Aktor Utama**: Kasir/Petugas, Pelanggan
- **Deskripsi Singkat**: Menampilkan struk pembayaran format termal 80 mm untuk dicetak atau disimpan sebagai PDF.
- **Pre-condition**: Pesanan sudah tersimpan dan memiliki rincian item.
- **Post-condition**: Struk siap cetak (dialog print browser terbuka).
- **Alur Utama**: (1) Dari halaman detail pesanan, tekan "🖨️ Cetak Struk". (2) Sistem menampilkan struk: kop pangkalan, nomor pesanan, nomor transaksi, tanggal, kasir, pelanggan, jenis (COD), rincian item, TOTAL/TUNAI/LUNAS, catatan. (3) Pengguna memilih "Save as PDF" atau printer (lebar 80 mm).
- **Alur Alternatif / Error**: (a) Transaksi belum tercatat → struk tetap tampil dengan nomor transaksi bila tersedia; tanpa transaksi, field dikosongkan. (b) Printer tidak tersedia → simpan sebagai PDF.

**UC-06: Pesan & Batalkan Mandiri**
- **Aktor Utama**: Pelanggan
- **Deskripsi Singkat**: Pelanggan memesan sendiri dan membatalkan pesanan menunggu konfirmasi.
- **Pre-condition**: Pelanggan login dan memiliki akun profil.
- **Post-condition**: Pesanan baru tersimpan atas namanya; atau pesanan berubah menjadi *Dibatalkan*.
- **Alur Utama**: (1) Pilih menu "Pesan Gas". (2) Atur jumlah tabung (tombol +/− atau isi kolom). (3) Pilih jenis pesanan, isi alamat & catatan. (4) Tekan "🛒 Buat Pesanan" → sistem membuat `id_produk[]` & `jumlah[]` otomatis → pesanan tersimpan. (5) Untuk membatalkan: buka "Pesanan Saya" → detail → tekan "Batalkan Pesanan".
- **Alur Alternatif / Error**: (a) Jumlah 0 → alert "Pilih minimal satu produk dengan jumlah lebih dari 0." (b) Saat membatalkan, dialog konfirmasi "Batalkan pesanan ORD-…?" muncul — bila dibatalkan pengguna, pesanan tetap berjalan. (c) Pesanan berstatus *Selesai* tidak dapat dibatalkan.

**UC-07: Catat Stok Masuk**
- **Aktor Utama**: Petugas/Kasir
- **Deskripsi Singkat**: Mencatat pembelian (kulakan) yang menambah stok sekaligus mencatat pengeluaran.
- **Pre-condition**: Pengguna login; produk sudah ada.
- **Post-condition**: Stok bertambah dan transaksi pengeluaran tercipta otomatis.
- **Alur Utama**: (1) Buka menu "Stok Masuk". (2) Isi tanggal, pilih produk, jumlah, harga beli satuan (opsional keterangan). (3) Sistem menghitung total pengeluaran. (4) Simpan → stok produk bertambah → transaksi "Kulakan Stok" tercatat dengan nomor `TRX-YYYYMMDD-NNN`.
- **Alur Alternatif / Error**: (a) Jumlah ≤ 0 → validasi ditolak. (b) Nomor transaksi kembar pada hari sama → sistem melanjutkan nomor urut berikutnya.

**UC-08: Pengajuan & Persetujuan Stok**
- **Aktor Utama**: Petugas (pengajuan) → **hanya Admin** (persetujuan)
- **Deskripsi Singkat**: Petugas mengajukan pembelian stok; admin menyetujui atau menolaknya.
- **Pre-condition**: Petugas login untuk mengajukan; admin login untuk memutuskan.
- **Post-condition**: Pengajuan berstatus *Disetujui* (pengeluaran tercatat) atau *Ditolak*.
- **Alur Utama**: (1) Petugas buka "Pengajuan Stok" → "Buat Pengajuan". (2) Tambah baris item (produk, jumlah, harga beli), total terhitung otomatis (contoh: 10 × Rp 18.500 + … = Rp 203.500). (3) Simpan → status *Menunggu*. (4) Admin membuka daftar pengajuan → menekan **Setujui** → status *Disetujui*, `disetujui_oleh` & `disetujui_pada` terisi, transaksi pengeluaran tercatat.
- **Alur Alternatif / Error**: (a) Admin menekan **Tolak** → status *Ditolak*, tanpa transaksi. (b) Petugas/kasir membuka rute `setujui`/`tolak` → ditolak sistem (otorisasi admin-only, HTTP 403). (c) Pengajuan tanpa item valid → validasi "Pilih minimal satu produk dengan jumlah lebih dari 0."

**UC-09: Kelola Keuangan & Laporan**
- **Aktor Utama**: Admin, Petugas
- **Deskripsi Singkat**: Mencatatan transaksi manual, meninjau ringkasan, dan menyusun laporan berfilter tanggal.
- **Pre-condition**: Pengguna login dengan peran staf.
- **Post-condition**: Data transaksi & laporan akurat sesuai rentang tanggal.
- **Alur Utama**: (1) Buka "Keuangan" → transaksi tercatat (manual maupun otomatis dari pesanan/stok/pengajuan). (2) Tekan "Tambah Transaksi" untuk input manual (pemasukan/pengeluaran + kategori). (3) Buka "Laporan" → pilih tanggal awal–akhir → "Terapkan". (4) Sistem menampilkan daftar transaksi + total pemasukan, pengeluaran, dan saldo. (5) Opsional: tekan tombol analisis AI.
- **Alur Alternatif / Error**: (a) Rentang kosong/tanggal terbalik → validasi. (b) Analisis AI gagal (provider padat) → toast "Layanan AI sedang tidak tersedia atau kuota key habis. Coba lagi beberapa menit lagi." (c) Menghapus transaksi → konfirmasi; total ikut menyesuaikan.

**UC-10: Berkomunikasi (Chat & WA)**
- **Aktor Utama**: Semua peran
- **Deskripsi Singkat**: Pesan internal antar pengguna, notifikasi sistem, dan pengiriman info pesanan via WhatsApp.
- **Pre-condition**: Pengguna login; untuk WA, pelanggan memiliki nomor yang valid.
- **Post-condition**: Pesan/notifikasi tersampaikan; info pesanan terkirim ke WhatsApp pelanggan.
- **Alur Utama**: (1) Buka "Pesan & Notifikasi" → pilih ruang percakapan pengguna lain → kirim pesan. (2) Penanda pesan belum dibaca tampil pada daftar dan berkurang setelah dibuka. (3) Pada detail pesanan, buka modal "Kirim Info via WhatsApp" → pilih pelanggan (tampil **Nama (email)** agar identitas jelas) → tekan kirim → tab WhatsApp terbuka dengan nomor tujuan dan pesan siap kirim. (4) Notifikasi sistem masuk ke lonceng; "Tandai semua dibaca" menghapus seluruh penanda.
- **Alur Alternatif / Error**: (a) Pelanggan tanpa nomor → tombol memakai nomor cadangan sistem dan tetap terbuka. (b) Nomor tidak valid di WhatsApp → pesan gagal terkirim (ketergantungan eksternal).

**UC-11: Tanya Chatbot AI**
- **Aktor Utama**: Semua peran (pelanggan, kasir, admin)
- **Deskripsi Singkat**: Bertanya kepada E-LPG Rayhan AI melalui balon chat mengambang atau halaman chat penuh.
- **Pre-condition**: Pengguna login; koneksi internet tersedia.
- **Post-condition**: Jawaban AI tampil beserta tombol salin; riwayat tersimpan.
- **Alur Utama**: (1) Tekan balon 🤖 (atau menu chat penuh). (2) Panel menampilkan sapaan "Halo (nama)!" + saran pertanyaan sesuai peran (pelanggan: *Berapa harga tabung gas 3 kg sekarang?*, *Gimana cara pesan tabung gas?*, *Pesanan saya kapan sampai?*). (3) Pilih saran atau ketik pertanyaan → kirim. (4) Sistem menampilkan indikator mengetik → jawaban AI muncul. (5) Tekan "Salin jawapan" bila perlu; "Chat Baru" mereset riwayat.
- **Alur Alternatif / Error**: (a) Layanan AI gangguan → pesan ramah ditampilkan pada panel, percakapan tidak terputus. (b) Melebihi batas 20 permintaan/menit → pembatasan *throttle* berlaku. (c) Mengakses halaman chat saat sudah di halaman chat penuh → balon mengambang disembunyikan (tidak duplikat).

---

**Activity Diagram — UC-03: Membuat Pesanan (Kasir)**

```mermaid
flowchart TD
    S(["Mulai"]) --> A["Kasir membuka<br/>Pesanan → Buat Pesanan"]
    A --> B["Tambah baris item"]
    B --> C["Pilih produk & isi jumlah"]
    C --> D{"Jumlah valid<br/>dan stok cukup?"}
    D -- "Tidak" --> C
    D -- "Ya" --> E["Hitung total &<br/>kembalian otomatis"]
    E --> F["Isi jenis pesanan,<br/>alamat, catatan"]
    F --> G{"Pembayaran<br/>cukup?"}
    G -- "Kurang" --> E
    G -- "Cukup" --> H["Simpan pesanan"]
    H --> I["Stok berkurang &<br/>struk ditampilkan"]
    I --> J{"Cetak struk?"}
    J -- "Ya" --> K["Cetak / Simpan PDF<br/>80 mm"]
    J -- "Tidak" --> L(["Selesai"])
    K --> L

    classDef ok fill:#d1fae5,stroke:#047857,color:#064e3b
    class H,I,L ok
```

**Activity Diagram — UC-06: Pesan Mandiri (Pelanggan)**

```mermaid
flowchart TD
    S(["Pelanggan login"]) --> A["Buka menu<br/>Pesan Gas"]
    A --> B["Atur jumlah tabung<br/>(tombol + / −)"]
    B --> C{"Jumlah > 0?"}
    C -- "0" --> D["Alert: pilih minimal<br/>satu produk"] --> B
    C -- "Ya" --> E["Pilih jenis pesanan<br/>+ isi alamat/catatan"]
    E --> F["Tekan Buat Pesanan"]
    F --> G["Sistem mengirim<br/>id_produk[] & jumlah[]"]
    G --> H["Pesanan tersimpan<br/>Menunggu Konfirmasi"]
    H --> I{"Ingin<br/>membatalkan?"}
    I -- "Ya" --> J["Dialog konfirmasi<br/>'Batalkan pesanan ORD-…?'"]
    J -- "Konfirmasi" --> K["Status → Dibatalkan"]
    J -- "Batal" --> L["Pesanan tetap berjalan"]
    I -- "Tidak" --> L
    K --> M(["Selesai"])
    L --> M

    classDef warn fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
    class K warn
```

**Activity Diagram — UC-08: Pengajuan & Persetujuan Stok**

```mermaid
flowchart TD
    S(["Petugas login"]) --> A["Buka Pengajuan Stok<br/>→ Buat Pengajuan"]
    A --> B["Tambah item:<br/>produk, jumlah, harga beli"]
    B --> C["Total terhitung<br/>otomatis"]
    C --> D["Simpan → status Menunggu"]
    D --> E(["Admin login<br/>membuka daftar pengajuan"])
    E --> F{"Keputusan?"}
    F -- "Setujui" --> G["Status Disetujui +<br/>transaksi pengeluaran tercatat"]
    F -- "Tolak" --> H["Status Ditolak"]
    F -- "Bukan admin" --> I["Ditolak sistem (403)<br/>hanya admin yang berwenang"]
    G --> J(["Selesai"])
    H --> J
    I --> J

    classDef admin fill:#d1fae5,stroke:#047857,color:#064e3b
    classDef gagal fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
    class G admin
    class H,I gagal
```

## 4. MATRIKS KETERTELUSURAN KEBUTUHAN (TRACEABILITY MATRIX)
*Penanggung jawab: Kgs M Rayhan*

*(Acuan Pertemuan 6 — Sub-CPMK3-5)*

**Tabel 4.1 — Matriks Ketertelusuran Masalah → Kebutuhan → Use Case**

| Masalah / Stakeholder | ID Kebutuhan (FR) | ID Use Case (UC) | Status Validasi |
|---|---|---|---|
| Pesanan via WhatsApp sering terlewat (Kasir) | FR-005, FR-006, FR-017 | UC-03, UC-04, UC-10 | Tervalidasi Pengguna |
| Pelanggan tidak tahu status pesanannya (Pelanggan) | FR-008, FR-009, FR-010 | UC-06, UC-05 | Tervalidasi Pengguna |
| Tidak ada bukti transaksi saat COD (Pelanggan/Admin) | FR-007 | UC-05 | Tervalidasi Pengguna |
| Stok & catatan buku tidak selisih (Admin) | FR-004, FR-011 | UC-02, UC-07 | Tervalidasi Pengguna |
| Pengeluaran kulakan tidak tercatat (Admin) | FR-011, FR-013 | UC-07, UC-09 | Tervalidasi Pengguna |
| Restock tanpa persetujuan pemilik (Admin) | FR-012, FR-021 | UC-08 | Tervalidasi Pengguna (khusus admin) |
| Rekap keuangan telat disusun (Admin) | FR-013, FR-014 | UC-09 | Tervalidasi Pengguna |
| Harga jual berubah tanpa pusat kontrol (Admin) | FR-016, FR-021 | UC-02 | Tervalidasi Pengguna |
| Identitas pelanggan tertukar saat kirim info (Kasir) | FR-015, FR-018 | UC-10 | Tervalidasi Pengguna |
| Pertanyaan berulang membebani kasir (Kasir/Pelanggan) | FR-019, FR-020 | UC-11 | Tervalidasi Pengguna |
| Akses tidak berwenang ke fitur sensitif (Sistem) | FR-001, FR-002, FR-021 | UC-01 | Tervalidasi Pengguna |
| Fitur AI kadang tidak tersedia (Sistem) | FR-019, FR-020, NFR-004 | UC-11 | Tervalidasi Pengguna |

**Tabel 4.2 — Ketertelusuran FR ↔ UC (cakupan penuh)**

| FR | UC | FR | UC | FR | UC |
|---|---|---|---|---|---|
| FR-001 | UC-01 | FR-008 | UC-06 | FR-015 | UC-09 |
| FR-002 | UC-01 | FR-009 | UC-06 | FR-016 | UC-02 |
| FR-003 | UC-09 | FR-010 | UC-06 | FR-017 | UC-10 |
| FR-004 | UC-02 | FR-011 | UC-07 | FR-018 | UC-10 |
| FR-005 | UC-03 | FR-012 | UC-08 | FR-019 | UC-11 |
| FR-006 | UC-04 | FR-013 | UC-09 | FR-020 | UC-11 |
| FR-007 | UC-05 | FR-014 | UC-09 | FR-021 | UC-01, UC-08 |

> Seluruh FR (FR-001 s/d FR-021) terpetakan ke minimal satu Use Case, dan seluruh UC terpetakan ke minimal satu FR — tidak ada kebutuhan tanpa implementasi (*orphan requirement*).

---

# BAGIAN II: SPESIFIKASI DESAIN PERANGKAT LUNAK (SDD)

## 5. PERANCANGAN STRUKTUR OBJEK & DINAMIS
*Penanggung jawab: Adam Nugraha*

### 5.1 Pemodelan Struktur Domain (Class Diagram)
*(Acuan Pertemuan 7 — Sub-CPMK6)*

```mermaid
classDiagram
    class User {
        +bigint id
        +string name
        +string email
        +string password
        +enum role
        +string telepon
        +boolean isAdmin() boolean
        +boolean isPetugas() boolean
        +boolean isPelanggan() boolean
        +string halamanAwal() string
    }

    class Pelanggan {
        +bigint id
        +bigint user_id
        +string kode_pelanggan
        +string nama
        +string telepon
        +string alamat
        +date tanggal_daftar
        +int saldo
        +string status
    }

    class Produk {
        +bigint id
        +string kode_produk
        +string nama_produk
        +string satuan
        +int harga_beli
        +int harga_jual
        +int stok
        +int stok_minimal
        +boolean is_aktif
    }

    class Pesanan {
        +bigint id
        +string nomor_pesanan
        +bigint pelanggan_id
        +bigint user_id
        +date tanggal
        +enum jenis_pesanan
        +string alamat_pengiriman
        +enum status
        +int total
        +int dibayar
        +int kembalian
        +string catatan
        +ubahStatus(string status) void
        +batalkan() void
    }

    class DetailPesanan {
        +bigint id
        +bigint pesanan_id
        +bigint produk_id
        +int jumlah
        +int harga_satuan
        +int subtotal
    }

    class StokMasuk {
        +bigint id
        +bigint produk_id
        +bigint user_id
        +date tanggal
        +int jumlah
        +string keterangan
    }

    class PengajuanStok {
        +bigint id
        +string nomor_pengajuan
        +bigint user_id
        +date tanggal
        +enum status
        +int total
        +string catatan
        +timestamp disetujui_pada
        +bigint disetujui_oleh
        +setujui() void
        +tolak() void
    }

    class DetailPengajuanStok {
        +bigint id
        +bigint pengajuan_stok_id
        +bigint produk_id
        +int jumlah
        +int harga_beli_satuan
        +int subtotal
    }

    class Transaksi {
        +bigint id
        +string nomor_transaksi
        +date tanggal
        +enum jenis
        +string kategori
        +int nominal
        +bigint pesanan_id
        +string referensi_id
        +string keterangan
        +bigint user_id
        +catatOtomatis(array data) Transaksi
    }

    class Notifikasi {
        +bigint id
        +bigint user_id
        +string judul
        +string isi
        +string jenis
        +string tindakan_url
        +boolean dibaca
        +tandaiDibaca() void
    }

    class Message {
        +bigint id
        +bigint user_id
        +bigint receiver_id
        +bigint pesanan_id
        +string isi
        +string tipe
        +boolean dibaca
        +timestamp dibaca_pada
    }

    class Setting {
        +string key_name
        +int price
    }

    class AiManager {
        -array roleConfig
        +chat(string role, array messages) array
        -attemptGroups(array roleConfig) array
        -callGemini() string
        -callGroq() string
        -coolDown() void
    }

    User "1" --> "0..*" Pesanan : membuat (kasir)
    User "1" --> "0..*" Pelanggan : mendaftarkan
    User "1" --> "0..*" StokMasuk : mencatat
    User "1" --> "0..*" PengajuanStok : mengajukan
    User "1" --> "0..*" Transaksi : mencatat
    User "1" --> "0..*" Notifikasi : menerima
    User "1" --> "0..*" Message : mengirim & menerima
    Pelanggan "1" --> "0..*" Pesanan : memiliki pesanan
    Pesanan "1" --> "1..*" DetailPesanan : berisi
    Produk "1" --> "0..*" DetailPesanan : dipesan sebagai
    Pesanan "0..1" --> "0..1" Transaksi : dibukukan pada
    PengajuanStok "1" --> "1..*" DetailPengajuanStok : berisi
    Produk "1" --> "0..*" DetailPengajuanStok : diajukan sebagai
    Produk "1" --> "0..*" StokMasuk : masuk sebagai
    PengajuanStok "0..1" --> "0..1" User : disetujui oleh
    AiManager ..> User : melayani pertanyaan
```

> Catatan: seluruh kelas pada diagram merupakan *model* Eloquent yang ada pada aplikasi (`app/Models`) ditambah `AiManager` (`app/Services/Ai`) sebagai layanan AI; pengendali (Controller) memediasi interaksi antara *view* dan model sesuai pola MVC.

### 5.2 Pemodelan Interaksi (Sequence Diagram)
*(Acuan Pertemuan 10 — Sub-CPMK6)*

**SQ-01 — Autentikasi (Login)**

```mermaid
sequenceDiagram
    actor P as Pengguna
    participant V as View Login (Blade)
    participant C as AuthController
    participant U as Model User
    participant DB as Database MySQL

    P->>V: isi email & kata sandi
    V->>C: POST /login (CSRF token)
    C->>U: where email = ?
    U->>DB: SELECT * FROM users
    DB-->>U: data user
    U-->>C: objek User atau null
    alt kredensial valid
        C->>C: verifikasi hash bcrypt
        C->>V: set session login
        V-->>P: redirect halaman awal (Dashboard / Pesanan Saya)
    else kredensial salah
        C-->>V: error "Email atau kata sandi salah"
        V-->>P: tampilkan form dengan pesan error
    end
```

**SQ-02 — Membuat Pesanan oleh Kasir (FR-005)**

```mermaid
sequenceDiagram
    actor K as Kasir
    participant V as View Form Pesanan
    participant C as PesananController
    participant P as Model Produk
    participant S as Model Pesanan
    participant T as Model Transaksi
    participant DB as Database MySQL

    K->>V: buka /pesanan/create
    V-->>K: tampilkan daftar produk + stok
    K->>V: pilih produk, jumlah, bayar, jenis
    V->>V: hitung total & kembalian (JavaScript)
    K->>C: POST /pesanan (id_produk[], jumlah[], dibayar)
    C->>C: validasi input & stok mencukupi
    C->>DB: BEGIN TRANSACTION
    C->>S: simpan pesanan + detail item
    S->>DB: INSERT pesanan & detail_pesanan
    C->>P: kurangi stok produk
    P->>DB: UPDATE stok = stok - jumlah
    C->>T: catatOtomatis pemasukan (TRX-YYYYMMDD-NNN)
    T->>DB: INSERT transaksi
    C->>DB: COMMIT
    DB-->>C: ok
    C-->>V: redirect ke detail pesanan + flash sukses
    V-->>K: pesanan tampil, tombol "Cetak Struk" tersedia
```

**SQ-03 — Membatalkan Pesanan oleh Pelanggan (FR-009)**

```mermaid
sequenceDiagram
    actor PL as Pelanggan
    participant V as View Pesanan Saya
    participant J as JavaScript (dialog konfirmasi)
    participant C as PesananSayaController
    participant DB as Database MySQL

    PL->>V: buka detail pesanan (status Menunggu Konfirmasi)
    V-->>PL: tampilkan tombol "Batalkan Pesanan"
    PL->>J: menekan tombol Batalkan
    J-->>PL: dialog "Batalkan pesanan ORD-…?"
    alt pengguna mengonfirmasi
        PL->>C: POST /pesanan-saya/{id}/batalkan
        C->>C: pastikan pesanan milik pengguna & masih bisa dibatalkan
        C->>DB: UPDATE status = 'dibatalkan'
        DB-->>C: ok
        C-->>V: redirect daftar + flash sukses
        V-->>PL: kartu pesanan menampilkan status "Dibatalkan"
    else pengguna membatalkan dialog
        J-->>PL: tidak ada request terkirim
    end
```

**SQ-04 — Persetujuan Pengajuan Stok oleh Admin (FR-012, FR-021)**

```mermaid
sequenceDiagram
    actor A as Admin
    actor PT as Petugas
    participant V as View Pengajuan Stok
    participant C as PengajuanStokController
    participant M as Model PengajuanStok
    participant T as Model Transaksi
    participant DB as Database MySQL

    PT->>V: isi form pengajuan (produk, jumlah, harga)
    V->>C: POST /pengajuan_stok
    C->>M: simpan pengajuan (status = menunggu)
    M->>DB: INSERT pengajuan_stok + detail
    C-->>V: flash "Pengajuan menunggu persetujuan"
    A->>V: buka daftar pengajuan
    V-->>A: tampilkan tombol Setujui / Tolak
    A->>C: POST /pengajuan_stok/{id}/setujui
    C->>C: middleware role:admin + guard isAdmin()
    alt admin berwenang
        C->>M: status = disetujui, disetujui_oleh = admin
        C->>T: catatOtomatis pengeluaran (Pengajuan Stok)
        C->>DB: UPDATE pengajuan + INSERT transaksi
        C-->>V: flash sukses
        V-->>A: status "Disetujui" + transaksi tercatat
    else bukan admin
        C-->>V: penolakan akses (403)
    end
```

### 5.3 Pemodelan Perilaku Sistem (State Machine Diagram)
*(Acuan Pertemuan 10 — Sub-CPMK6)*

**Status Pesanan (ENUM `pesanan.status`)**

```mermaid
stateDiagram-v2
    [*] --> menunggu_konfirmasi: pesanan dibuat (kasir / pelanggan)
    menunggu_konfirmasi --> diproses: kasir memproses
    menunggu_konfirmasi --> dibatalkan: pelanggan membatalkan (konfirmasi)
    menunggu_konfirmasi --> dibatalkan: admin membatalkan
    diproses --> dalam_perjalanan: pesanan diantar
    diproses --> dibatalkan: pembatalan admin
    dalam_perjalanan --> selesai: pesanan diterima (COD lunas)
    selesai --> [*]
    dibatalkan --> [*]
```

**Status Pengajuan Stok (ENUM `pengajuan_stok.status`)**

```mermaid
stateDiagram-v2
    [*] --> menunggu: petugas mengajukan
    menunggu --> disetujui: admin menyetujui (transaksi pengeluaran tercatat)
    menunggu --> ditolak: admin menolak
    disetujui --> [*]
    ditolak --> [*]
```

> Kedua entitas bersifat **final-state**: pesanan *Selesai/Dibatalkan* dan pengajuan *Disetujui/Ditolak* tidak dapat berpindah status kembali — menjaga konsistensi riwayat transaksi dan pembukuan.

---

## 6. PERANCANGAN ARSITEKTUR & ANTARMUKA
*Penanggung jawab: Adam Nugraha*

### 6.1 Arsitektur Aplikasi & Deployment Diagram
*(Acuan Pertemuan 9 — Sub-CPMK7 / Tugas 3)*

Aplikasi E-LPG Rayhan memakai pola **MVC (Model–View–Controller)** pada kerangka **Laravel 13** dengan pendekatan ***Server-Rendered Web* (Client–Server)**:

- **View (Blade)** — antarmuka HTML + Tailwind CSS yang dirender di server; JavaScript ringan untuk interaksi dinamis (baris item pesanan, dialog konfirmasi, panel chat AI).
- **Controller** — menangani request, validasi input, otorisasi peran (`middleware role`), dan mengarahkan response.
- **Model (Eloquent)** — pemetaan tabel + relasi *foreign key*; pencatatan terkait (stok + transaksi) dibungkus **transaksi database atomik**.
- **Service** — `AiManager` sebagai lapisan layanan AI dengan rotasi key, model cadangan, dan *fallback* lintas provider.

```mermaid
flowchart LR
    subgraph K1["Perangkat Pengguna"]
        B1["Browser Desktop<br/>(Chrome / Edge)"]
        B2["Browser Mobile<br/>(Android / iOS)"]
    end

    subgraph K2["Server Aplikasi (XAMPP / Localhost)"]
        W["Apache + PHP 8.5<br/>php artisan serve :8000"]
        L["Laravel 13 (MVC)<br/>Route 76 endpoint · Middleware auth & RBAC · Blade View"]
        S["Storage<br/>foto produk &amp; file"]
    end

    subgraph K3["Basis Data"]
        M["MySQL / MariaDB 10.4<br/>database: gas_rayhan<br/>19 tabel (users, pesanan, produk, transaksi, …)"]
    end

    subgraph K4["Layanan Eksternal (Internet)"]
        G1["Google Gemini API<br/>(chat, laporan, stok)"]
        G2["Groq API<br/>(deskripsi, pesanan, dashboard)"]
        WA["WhatsApp wa.me<br/>0813-6902-7814"]
    end

    B1 --> L
    B2 --> L
    W --> L
    L --> M
    L --> S
    L -- "HTTPS JSON" --> G1
    L -- "HTTPS JSON" --> G2
    L -- "tautan deep-link" --> WA
    G1 -. "fallback otomatis" .-> G2
```

**Penjelasan lapisan deployment**

| Node | Perangkat Keras / Software | Fungsi |
|---|---|---|
| Browser pengguna | PC/laptop/smartphone dengan browser modern | Menampilkan antarmuka, menjalankan JS klien (hitung total, dialog) |
| Web server | XAMPP: Apache + PHP 8.5, Laravel 13, `php artisan serve` port 8000 | Menjalankan aplikasi, otorisasi, render Blade |
| Basis data | MariaDB 10.4 (XAMPP), DB `gas_rayhan` | Penyimpanan 19 tabel relasional |
| Penyimpanan | Folder `storage/app/public` | Foto produk |
| AI eksternal | Gemini API (utama chat/analisis) & Groq API + fallback lintas provider | Chatbot, analisis laporan, rekomendasi stok, ringkasan dashboard |
| Kanal pesan | WhatsApp Web deep-link `wa.me/6281369027814` | Pengiriman info pesanan ke pelanggan |

### 6.2 Rancangan Antarmuka Pengguna (UI Wireframe & Mockup)
*(Acuan Pertemuan 9 & 12 — Sub-CPMK7-8 / Tugas 3)*

**Tabel 6.1 — Daftar Layar Utama (UI Inventory)**

| Kode | Nama Layar | Elemen Utama | Rasional Usability |
|---|---|---|---|
| UI-01 | Login | Form email + kata sandi, tombol Masuk, tautan Daftar | Satu layar satu tujuan; fokus langsung ke kolom pertama |
| UI-02 | Register | Pilihan peran (Pelanggan/Petugas), toggle kolom kode petugas/telepon | Form adaptif — hanya muncul yang relevan, mengurangi kebingungan |
| UI-03 | Dashboard (staf) | 4 kartu ringkasan + tabel pesanan terbaru + tombol AI ringkasan | "Satu layar untuk tahu kondisi hari ini"; kartu besar terbaca sekali lihat |
| UI-04 | Daftar Produk | Kartu produk berfoto + harga Rp 22.000 + stok + tombol CRUD | Foto nyata mempercepat identifikasi; warna badge stok hijau/merah = status sekilas |
| UI-05 | Form Pesanan | Baris item dinamis (+/−), stok info real-time, total & kembalian otomatis | Mengurangi kesalahan hitung; stok tampil sebelum pesanan disimpan |
| UI-06 | Detail Pesanan & Struk | Tabel item, dropdown status, tombol Cetak Struk 80 mm | Perubahan status tanpa halaman baru (dropdown AJAX); struk siap cetak |
| UI-07 | Pesanan Saya (pelanggan) | Kartu riwayat (nomor, status, total), detail + tombol Batalkan | Status berwarna + bahasa sehari-hari; pembatalan selalu ada dialog konfirmasi |
| UI-08 | Pesan Gas (pelanggan) | Katalog + tombol jumlah (±), pilih Antar/Ambil, total belanja, tombol "Buat Pesanan" | Alur 1 halaman — dari pilih sampai pesan tanpa pindah layar |
| UI-09 | Stok Masuk | Form tanggal, produk, jumlah, harga beli, ringkasan pengeluaran | Satu form untuk dua efek (stok + transaksi) — tidak ada pencatatan ganda |
| UI-10 | Pengajuan Stok | Daftar + form baris dinamis; kolom aksi Setujui/Tolak hanya untuk admin | Kepatuhan prosedur terlihat langsung di UI (tombol admin-only) |
| UI-11 | Keuangan | Tabel transaksi + filter + tombol Tambah/Hapus + ringkasan pemasukan/pengeluaran | Angka besar (kartu ringkasan) untuk pembacaan cepat pemilik |
| UI-12 | Laporan | Filter tanggal awal–akhir, tabel hasil, total, tombol analisis AI | Rentang tanggal default bulan berjalan — tidak perlu isi manual |
| UI-13 | Pesan & Notifikasi | Daftar ruang percakapan + kotak pesan; modal "Kirim Info via WhatsApp" dengan Nama (email) | Menampilkan email mencegah salah pilih "Adam" vs "adam" |
| UI-14 | Tanya AI (chat penuh + balon mengambang) | Sapaan personal, saran pertanyaan sesuai peran, indikator mengetik, tombol Salin | Saran pertanyaan memandu pengguna awam agar langsung tahu bisa bertanya apa |
| UI-15 | Pengaturan Harga | Form harga jual (khusus admin) | Perubahan harga terpusat & terbatas pada pemilik |

**Wireframe — UI-03 Dashboard (staf)**

```
┌──────────────────────────────────────────────────────────────┐
│ ☰ E-LPG RAYHAN          🔔 3   👤 Admin        [Keluar]     │
├───────────┬──────────────────────────────────────────────────┤
│ 📊Dashboard│ Dashboard                          [Buat Ringkasan AI]
│ 📦 Produk │ ┌──────────┐ ┌──────────┐ ┌────────┐ ┌────────┐ │
│ 🧾 Pesanan │ │Pesanan 12│ │Stok 350  │ │Kas +322│ │Pengaj. │ │
│ 📥 Stok   │ │  hari ini│ │  tabung  │ │  ribu  │ │ 1 menunggu│
│ 📋 Pengaj.│ └──────────┘ └──────────┘ └────────┘ └────────┘ │
│ 💰Keuangan│ Pesanan Terbaru                                  │
│ 📈Laporan │ ┌────────────────────────────────────────────┐   │
│ 👥Pelanggan│ │ ORD-…-0002 │ Siti │ Selesai │ Rp 88.000  │   │
│ ⚙️ Harga  │ │ ORD-…-0001 │ Adam │ Diproses│ Rp 88.000  │   │
│ ℹ️ Tentang │ └────────────────────────────────────────────┘   │
└───────────┴──────────────────────────────────────────────────┘
```

**Wireframe — UI-08 Pesan Gas (pelanggan)**

```
┌──────────────────────────────────────────────────────────────┐
│ ☰ E-LPG RAYHAN                 🔔 1   👤 Adam    [Keluar]   │
├───────────┬──────────────────────────────────────────────────┤
│ 🛒Pesan Gas│ Pesan Gas                                       │
│ 🧾Pesanan │ ┌────────────────────────────────────────────┐   │
│ 💬 Chat   │ │ [foto] GAS-01  Tabung Gas 3 kg             │   │
│ ℹ️ Tentang │ │          Rp 22.000        Stok: 350        │   │
│           │ │          [−] [ 2 ] [+]                      │   │
│           │ └────────────────────────────────────────────┘   │
│           │ Jenis: (●) Antar  ( ) Ambil                      │
│           │ Alamat: [ Jl. Griya Intikom …          ]         │
│           │ Catatan: [ …                                 ]   │
│           │ ────────────────────────────────────────────     │
│           │ Total Belanja            Rp 44.000               │
│           │ [        🛒 Buat Pesanan         ]               │
└───────────┴──────────────────────────────────────────────────┘
```

**Wireframe — UI-06 Struk Termal 80 mm**

```
┌────────────────────────────┐
│      E-LPG RAYHAN          │
│  PANGKALAN GAS ELPIJI 3 KG │
│  WA 0813-6902-7814         │
│ ────────────────────────── │
│ Struk Pembayaran           │
│ No.   : ORD-20261119-0002  │
│ Trx   : TRX-20261119-0002  │
│ Tgl   : 19/11/2026 22:17   │
│ Kasir : Kasir              │
│ Pelg  : Adam (PLG-005)     │
│ Jenis : Antar (COD)        │
│ ────────────────────────── │
│ Tabung Gas 3 kg            │
│   10 x 22.000    220.000   │
│ ────────────────────────── │
│ TOTAL         Rp 220.000   │
│ TUNAI         Rp 220.000   │
│ Status: LUNAS               │
└────────────────────────────┘
   (lebar kertas: 80 mm)
```

**Rasional desain usability ringkas**: (1) *konsistensi* — navigasi sidebar identik di seluruh halaman staf dan pelanggan; (2) *umpan balik* — setiap aksi memberi pesan konfirmasi (flash message, toast AI, dialog); (3) *pencegahan kesalahan* — dialog konfirmasi pada aksi destruktif, validasi batas stok, dan perhitungan otomatis; (4) *aksesibilitas mobile* — seluruh tabel berubah menjadi kartu pada layar kecil dan sidebar dapat dilipat.
