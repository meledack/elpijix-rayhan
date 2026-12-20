<?php

use App\Http\Controllers\AiFeatureController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\KeuanganController;
use App\Http\Controllers\KomunikasiController;
use App\Http\Controllers\LaporanController;
use App\Http\Controllers\LokasiController;
use App\Http\Controllers\MachineLearningController;
use App\Http\Controllers\PelangganController;
use App\Http\Controllers\PengajuanStokController;
use App\Http\Controllers\PengaturanHargaController;
use App\Http\Controllers\PengaturanLokasiController;
use App\Http\Controllers\PesananController;
use App\Http\Controllers\PesananSayaController;
use App\Http\Controllers\ProdukController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\StokMasukController;
use App\Http\Controllers\TransaksiController;
use App\Http\Controllers\UserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// --- Halaman awal arahkan ke login ---
Route::get('/', function () {
    return auth()->check()
        ? redirect()->to(auth()->user()->halamanAwal())
        : redirect()->route('login');
});

// --- Peta lokasi pangkalan & info publik (bisa dilihat tanpa login) ---
Route::get('/lokasi', [LokasiController::class, 'index'])->name('lokasi.index');
Route::get('/tentang', [LaporanController::class, 'tentang'])->name('tentang');

// --- Tamu (belum login) ---
Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.attempt');

    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->name('register.store');
});

// --- Sudah login ---
Route::middleware(['auth'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    // --- Dasbor per peran: satu tujuan untuk setiap peran akun ---
    // `/dashboard` lama tetap bekerja dan langsung mengarah ke dasbor sesuai peran.
    Route::get('/dashboard', fn () => redirect()->to(auth()->user()->halamanAwal()))->name('dashboard');

    // Akses ke dasbor peran lain ditolak tegas 403 oleh RoleMiddleware.
    Route::get('/dashboard/admin', DashboardController::class)
        ->middleware('role:admin')->name('dashboard.admin');
    Route::get('/dashboard/petugas', DashboardController::class)
        ->middleware('role:petugas')->name('dashboard.petugas');
    Route::get('/dashboard/warga', [PesananSayaController::class, 'riwayat'])
        ->middleware('role:warga')->name('dashboard.warga');

    // Profil & keamanan akun (semua peran)
    Route::get('/profil', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::put('/profil', [ProfileController::class, 'update'])->name('profile.update');
    Route::put('/profil/password', [ProfileController::class, 'updatePassword'])->name('profile.password');

    // --- Dasbor pintar (React) ---
    // Disajikan langsung oleh Laravel dari storage/app/dasbor. Aset & rute dalam
    // SPA dilewatkan lewat handler ini agar tetap berada di balik sesi pangkalan.
    Route::get('/dasbor/{any?}', function (Request $request, ?string $any = null) {
        $root = storage_path('app/dasbor');
        $index = $root.DIRECTORY_SEPARATOR.'index.html';
        abort_unless(is_file($index), 404, 'Dasbor pintar belum dibangun. Jalankan npm run build:laravel.');

        // Jangan biarkan peran di URL menaikkan hak akses sesi demo.
        $mappedPeran = auth()->user()?->isAdmin()
            ? 'admin'
            : (auth()->user()?->isPelanggan() ? 'warga' : 'petugas');
        $requestedPeran = $request->query('peran');
        if ($requestedPeran !== null && $requestedPeran !== $mappedPeran) {
            return redirect()->route('dasbor', ['any' => 'auth', 'peran' => $mappedPeran]);
        }

        if ($any !== null && $any !== '') {
            $base = realpath($root);
            $file = realpath($root.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $any));
            if ($base && $file && is_file($file) && str_starts_with(strtolower($file), strtolower($base).DIRECTORY_SEPARATOR)) {
                $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
                $mime = match ($extension) {
                    'css' => 'text/css; charset=UTF-8',
                    'js', 'mjs' => 'text/javascript; charset=UTF-8',
                    'json', 'map' => 'application/json; charset=UTF-8',
                    'svg' => 'image/svg+xml',
                    'png' => 'image/png',
                    'jpg', 'jpeg' => 'image/jpeg',
                    'webp' => 'image/webp',
                    'gif' => 'image/gif',
                    'ico' => 'image/x-icon',
                    'woff2' => 'font/woff2',
                    'woff' => 'font/woff',
                    'ttf' => 'font/ttf',
                    'glb' => 'model/gltf-binary',
                    'gltf' => 'model/gltf+json',
                    'hdr' => 'application/octet-stream',
                    default => 'application/octet-stream',
                };

                return response()->file($file, [
                    'Content-Type' => $mime,
                    'Cache-Control' => 'public, max-age=31536000, immutable',
                ]);
            }
            if (preg_match('/\.[a-z0-9]{1,8}$/i', $any)) {
                abort(404);
            }
        }

        return response()->file($index, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    })->where('any', '.*')->name('dasbor');

    // --- Chatbot AI: semua peran ---
    Route::get('/chat', [ChatController::class, 'index'])->name('chat.index');
    Route::get('/chat/history', [ChatController::class, 'history'])->name('chat.history');
    Route::get('/chat/memories', [ChatController::class, 'memories'])->name('chat.memories.index');
    Route::post('/chat', [ChatController::class, 'send'])->name('chat.send')->middleware('throttle:20,1');
    Route::post('/chat/reset', [ChatController::class, 'reset'])->name('chat.reset');
    Route::post('/chat/feedback', [ChatController::class, 'feedback'])->name('chat.feedback')->middleware('throttle:30,1');
    Route::post('/chat/memories/{memory}/hapus', [ChatController::class, 'forgetMemory'])->name('chat.memories.forget');
    Route::post('/chat/memories/hapus-semua', [ChatController::class, 'clearMemories'])->name('chat.memories.clear');

    // --- Komunikasi: live chat + notifikasi (semua role yang login) ---
    Route::get('/komunikasi', [KomunikasiController::class, 'index'])->name('komunikasi.index');
    Route::post('/komunikasi', [KomunikasiController::class, 'store'])->name('komunikasi.store');
    Route::get('/komunikasi/room/{user}', [KomunikasiController::class, 'roomMessages'])->name('komunikasi.room');
    Route::get('/komunikasi/unread-count', [KomunikasiController::class, 'unreadCount'])->name('komunikasi.unread');
    Route::get('/notifikasi', [KomunikasiController::class, 'notifikasiIndex'])->name('notifikasi.index');
    Route::get('/notifikasi/unread-count', [KomunikasiController::class, 'notifikasiUnread'])->name('notifikasi.unread');
    Route::post('/notifikasi/{notifikasi}/baca', [KomunikasiController::class, 'notifikasiRead'])->name('notifikasi.read');
    Route::post('/notifikasi/baca-semua', [KomunikasiController::class, 'notifikasiReadAll'])->name('notifikasi.readAll');
    Route::post('/komunikasi/info', [KomunikasiController::class, 'kirimInfo'])->name('komunikasi.info');

    // --- Khusus warga (pelanggan): pesan gas sendiri & pantau pesanan sendiri ---
    Route::middleware('role:warga')->group(function () {
        Route::get('/pesan', [PesananSayaController::class, 'index'])->name('pesan.index');
        Route::post('/pesan', [PesananSayaController::class, 'store'])->name('pesan.store');

        Route::get('/pesanan-saya', [PesananSayaController::class, 'riwayat'])->name('pesanan.saya.index');
        Route::get('/pesanan-saya/{pesanan}', [PesananSayaController::class, 'show'])->name('pesanan.saya.show');
        Route::get('/pesanan-saya/{pesanan}/struk', [PesananSayaController::class, 'struk'])->name('pesanan.saya.struk');
        Route::match(['post', 'delete'], '/pesanan-saya/{pesanan}/batalkan', [PesananSayaController::class, 'batalkan'])
            ->name('pesanan.saya.batalkan');
    });

    // --- Khusus petugas (admin / petugas) ---
    Route::middleware('role:admin,petugas')->group(function () {
        // Master data
        Route::resource('pelanggan', PelangganController::class)->except(['show']);
        // Produk & stok
        Route::resource('produk', ProdukController::class)->except(['show']);

        // Stok masuk: input barang datang (mis. Senin gas masuk 100) → stok bertambah langsung
        Route::get('/stok-masuk', [StokMasukController::class, 'index'])->name('stok_masuk.index');
        Route::post('/stok-masuk', [StokMasukController::class, 'store'])->name('stok_masuk.store');

        // Pemesanan pelanggan (COD antar rumah / ambil di tempat)
        Route::resource('pesanan', PesananController::class)->except(['edit', 'update']);
        // Struk pembayaran siap cetak (80 mm) untuk petugas
        Route::get('/pesanan/{pesanan}/struk', [PesananController::class, 'struk'])->name('pesanan.struk');
        // Form ubah status memakai method spoofing PUT (dropdown di halaman Pesanan)
        Route::match(['post', 'put'], '/pesanan/{pesanan}/status', [PesananController::class, 'updateStatus'])
            ->name('pesanan.status');

        // --- Modul terpadu: Keuangan & Laporan (menggabung Pembukuan + Laporan) ---
        Route::get('/keuangan', [KeuanganController::class, 'index'])->name('keuangan.index');
        Route::post('/keuangan', [KeuanganController::class, 'store'])->name('keuangan.store');
        Route::get('/keuangan/export', [LaporanController::class, 'export'])->name('keuangan.export');
        Route::delete('/keuangan/{transaksi}', [KeuanganController::class, 'destroy'])->name('keuangan.destroy');

        // Pembukuan: pemasukan & pengeluaran (form tambah/ubah masih aktif,
        // daftarnya sudah pindah ke modul Keuangan & Laporan)
        Route::resource('transaksi', TransaksiController::class)
            ->except(['show', 'index'])
            ->parameters(['transaksi' => 'transaksi']);
        Route::get('/transaksi', fn () => redirect()->route('keuangan.index'))
            ->name('transaksi.index');

        // Pengajuan stok ke distributor
        Route::resource('pengajuan_stok', PengajuanStokController::class)
            ->except(['edit', 'update'])
            ->parameters(['pengajuan_stok' => 'pengajuan']);

        // Laporan (sudah menyatu ke modul Keuangan & Laporan)
        Route::get('/laporan', fn () => redirect()->route('keuangan.index'))->name('laporan.index');

        // --- Fitur AI pendukung (data usaha) ---
        Route::prefix('ai')->name('ai.')->middleware('throttle:15,1')->group(function () {
            Route::post('/deskripsi-produk', [AiFeatureController::class, 'deskripsiProduk'])->name('deskripsi-produk');
            Route::post('/pesanan/{pesanan}/pesan', [AiFeatureController::class, 'pesanPesanan'])->name('pesan-pesanan');
            Route::post('/ringkasan-dashboard', [AiFeatureController::class, 'ringkasanDashboard'])->name('ringkasan-dashboard');
            Route::post('/analisis-laporan', [AiFeatureController::class, 'analisisLaporan'])->name('analisis-laporan');
            Route::post('/rekomendasi-stok', [AiFeatureController::class, 'rekomendasiStok'])->name('rekomendasi-stok');
        });

        // --- Khusus admin ---
        Route::middleware('role:admin')->group(function () {
            // Pengaturan harga jual (otomatis berlaku untuk pesanan pelanggan)
            Route::get('/pengaturan/harga', [PengaturanHargaController::class, 'index'])
                ->name('pengaturan.harga.index');
            Route::post('/pengaturan/harga', [PengaturanHargaController::class, 'update'])
                ->name('pengaturan.harga.update');

            // Pengaturan lokasi pangkalan + peta interaktif
            Route::get('/pengaturan/lokasi', [PengaturanLokasiController::class, 'index'])
                ->name('pengaturan.lokasi.index');
            Route::post('/pengaturan/lokasi', [PengaturanLokasiController::class, 'update'])
                ->name('pengaturan.lokasi.update');

            // Kelola akun staf (admin, petugas)
            Route::resource('pengguna', UserController::class)
                ->except(['show'])
                ->parameters(['pengguna' => 'user']);

            // Pengajuan stok hanya boleh disetujui/ditolak oleh administrator
            Route::post('/pengajuan_stok/{pengajuan}/setujui', [PengajuanStokController::class, 'setujui'])
                ->name('pengajuan_stok.setujui');
            Route::post('/pengajuan_stok/{pengajuan}/tolak', [PengajuanStokController::class, 'tolak'])
                ->name('pengajuan_stok.tolak');

            // Backup database satu klik (unduh berkas .sql) — khusus admin
            Route::get('/backup-database', BackupController::class)->name('backup.database');

            // Machine Learning: insight prediktif & pelatihan model
            Route::get('/machine-learning', [MachineLearningController::class, 'index'])->name('ml.index');
            Route::post('/machine-learning/train', [MachineLearningController::class, 'train'])->name('ml.train');
        });
    });
});
