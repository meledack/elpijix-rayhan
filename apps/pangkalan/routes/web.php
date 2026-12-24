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

Route::get('/', function () {
    return auth()->check()
        ? redirect()->to(auth()->user()->halamanAwal())
        : redirect()->route('login');
});

Route::get('/lokasi', [LokasiController::class, 'index'])->name('lokasi.index');
Route::get('/tentang', [LaporanController::class, 'tentang'])->name('tentang');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.attempt');

    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->name('register.store');
});

Route::middleware(['auth'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/dashboard', fn () => redirect()->to(auth()->user()->halamanAwal()))->name('dashboard');

    Route::get('/dashboard/admin', DashboardController::class)
        ->middleware('role:admin')->name('dashboard.admin');
    Route::get('/dashboard/petugas', DashboardController::class)
        ->middleware('role:petugas')->name('dashboard.petugas');
    Route::get('/dashboard/warga', [PesananSayaController::class, 'riwayat'])
        ->middleware('role:warga')->name('dashboard.warga');

    Route::get('/profil', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::put('/profil', [ProfileController::class, 'update'])->name('profile.update');
    Route::put('/profil/password', [ProfileController::class, 'updatePassword'])->name('profile.password');

    Route::get('/dasbor/{any?}', function (Request $request, ?string $any = null) {
        $root = storage_path('app/dasbor');
        $index = $root.DIRECTORY_SEPARATOR.'index.html';
        abort_unless(is_file($index), 404, 'Dasbor pintar belum dibangun. Jalankan npm run build:laravel.');

        $mappedPeran = auth()->user()?->peranV12() ?? 'petugas';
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

        $html = file_get_contents($index);
        $bridge = app(\App\Services\V12Bridge::class);
        $meta = '<meta name="csrf-token" content="'.e(csrf_token()).'">';
        $meta .= '<meta name="elpijix-bridge-logout" content="'.e(route('logout')).'">';
        $bridgeUser = auth()->user();
        if ($bridgeUser) {
            $meta .= '<meta name="elpijix-bridge-email" content="'.e(strtolower((string) $bridgeUser->email)).'">';
            $meta .= '<meta name="elpijix-bridge-name" content="'.e((string) $bridgeUser->name).'">';
            $meta .= '<meta name="elpijix-bridge-role" content="'.e($bridgeUser->peranV12()).'">';
            if ($bridge->enabled()) {
                $meta .= '<meta name="elpijix-bridge-token" content="'.e($bridge->issueToken($bridgeUser)).'">';
                $meta .= '<meta name="elpijix-bridge-exp" content="'.e((string) (time() + $bridge->ttl())).'">';
            }
        }
        $html = str_replace('</head>', $meta.'</head>', $html);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    })->where('any', '.*')->name('dasbor');

    Route::get('/chat', [ChatController::class, 'index'])->name('chat.index');
    Route::get('/chat/history', [ChatController::class, 'history'])->name('chat.history');
    Route::get('/chat/memories', [ChatController::class, 'memories'])->name('chat.memories.index');
    Route::post('/chat', [ChatController::class, 'send'])->name('chat.send')->middleware('throttle:20,1');
    Route::post('/chat/reset', [ChatController::class, 'reset'])->name('chat.reset');
    Route::post('/chat/feedback', [ChatController::class, 'feedback'])->name('chat.feedback')->middleware('throttle:30,1');
    Route::post('/chat/memories/{memory}/hapus', [ChatController::class, 'forgetMemory'])->name('chat.memories.forget');
    Route::post('/chat/memories/hapus-semua', [ChatController::class, 'clearMemories'])->name('chat.memories.clear');

    Route::get('/komunikasi', [KomunikasiController::class, 'index'])->name('komunikasi.index');
    Route::post('/komunikasi', [KomunikasiController::class, 'store'])->name('komunikasi.store');
    Route::get('/komunikasi/room/{user}', [KomunikasiController::class, 'roomMessages'])->name('komunikasi.room');
    Route::get('/komunikasi/unread-count', [KomunikasiController::class, 'unreadCount'])->name('komunikasi.unread');
    Route::get('/notifikasi', [KomunikasiController::class, 'notifikasiIndex'])->name('notifikasi.index');
    Route::get('/notifikasi/unread-count', [KomunikasiController::class, 'notifikasiUnread'])->name('notifikasi.unread');
    Route::post('/notifikasi/{notifikasi}/baca', [KomunikasiController::class, 'notifikasiRead'])->name('notifikasi.read');
    Route::post('/notifikasi/baca-semua', [KomunikasiController::class, 'notifikasiReadAll'])->name('notifikasi.readAll');
    Route::post('/komunikasi/info', [KomunikasiController::class, 'kirimInfo'])->name('komunikasi.info');

    Route::middleware('role:warga')->group(function () {
        Route::get('/pesan', [PesananSayaController::class, 'index'])->name('pesan.index');
        Route::post('/pesan', [PesananSayaController::class, 'store'])->name('pesan.store');

        Route::get('/pesanan-saya', [PesananSayaController::class, 'riwayat'])->name('pesanan.saya.index');
        Route::get('/pesanan-saya/{pesanan}', [PesananSayaController::class, 'show'])->name('pesanan.saya.show');
        Route::get('/pesanan-saya/{pesanan}/struk', [PesananSayaController::class, 'struk'])->name('pesanan.saya.struk');
        Route::match(['post', 'delete'], '/pesanan-saya/{pesanan}/batalkan', [PesananSayaController::class, 'batalkan'])
            ->name('pesanan.saya.batalkan');
    });

    Route::middleware('role:admin,petugas')->group(function () {
        Route::resource('pelanggan', PelangganController::class)->except(['show']);
        Route::resource('produk', ProdukController::class)->except(['show']);

        Route::get('/stok-masuk', [StokMasukController::class, 'index'])->name('stok_masuk.index');
        Route::post('/stok-masuk', [StokMasukController::class, 'store'])->name('stok_masuk.store');

        Route::resource('pesanan', PesananController::class)->except(['edit', 'update']);
        Route::get('/pesanan/{pesanan}/struk', [PesananController::class, 'struk'])->name('pesanan.struk');
        Route::match(['post', 'put'], '/pesanan/{pesanan}/status', [PesananController::class, 'updateStatus'])
            ->name('pesanan.status');

        Route::get('/keuangan', [KeuanganController::class, 'index'])->name('keuangan.index');
        Route::post('/keuangan', [KeuanganController::class, 'store'])->name('keuangan.store');
        Route::get('/keuangan/export', [LaporanController::class, 'export'])->name('keuangan.export');
        Route::delete('/keuangan/{transaksi}', [KeuanganController::class, 'destroy'])->name('keuangan.destroy');

        Route::resource('transaksi', TransaksiController::class)
            ->except(['show', 'index'])
            ->parameters(['transaksi' => 'transaksi']);
        Route::get('/transaksi', fn () => redirect()->route('keuangan.index'))
            ->name('transaksi.index');

        Route::resource('pengajuan_stok', PengajuanStokController::class)
            ->except(['edit', 'update'])
            ->parameters(['pengajuan_stok' => 'pengajuan']);

        Route::get('/laporan', fn () => redirect()->route('keuangan.index'))->name('laporan.index');

        Route::prefix('ai')->name('ai.')->middleware('throttle:15,1')->group(function () {
            Route::post('/deskripsi-produk', [AiFeatureController::class, 'deskripsiProduk'])->name('deskripsi-produk');
            Route::post('/pesanan/{pesanan}/pesan', [AiFeatureController::class, 'pesanPesanan'])->name('pesan-pesanan');
            Route::post('/ringkasan-dashboard', [AiFeatureController::class, 'ringkasanDashboard'])->name('ringkasan-dashboard');
            Route::post('/analisis-laporan', [AiFeatureController::class, 'analisisLaporan'])->name('analisis-laporan');
            Route::post('/rekomendasi-stok', [AiFeatureController::class, 'rekomendasiStok'])->name('rekomendasi-stok');
        });

        Route::middleware('role:admin')->group(function () {
            Route::get('/pengaturan/harga', [PengaturanHargaController::class, 'index'])
                ->name('pengaturan.harga.index');
            Route::post('/pengaturan/harga', [PengaturanHargaController::class, 'update'])
                ->name('pengaturan.harga.update');

            Route::get('/pengaturan/lokasi', [PengaturanLokasiController::class, 'index'])
                ->name('pengaturan.lokasi.index');
            Route::post('/pengaturan/lokasi', [PengaturanLokasiController::class, 'update'])
                ->name('pengaturan.lokasi.update');

            Route::resource('pengguna', UserController::class)
                ->except(['show'])
                ->parameters(['pengguna' => 'user']);

            Route::post('/pengajuan_stok/{pengajuan}/setujui', [PengajuanStokController::class, 'setujui'])
                ->name('pengajuan_stok.setujui');
            Route::post('/pengajuan_stok/{pengajuan}/tolak', [PengajuanStokController::class, 'tolak'])
                ->name('pengajuan_stok.tolak');

            Route::get('/backup-database', BackupController::class)->name('backup.database');

            Route::get('/machine-learning', [MachineLearningController::class, 'index'])->name('ml.index');
            Route::post('/machine-learning/train', [MachineLearningController::class, 'train'])->name('ml.train');
        });
    });
});
