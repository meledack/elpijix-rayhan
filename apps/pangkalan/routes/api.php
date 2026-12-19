<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MetaController;
use App\Http\Controllers\Api\V1\PelangganController;
use App\Http\Controllers\Api\V1\PengajuanStokController;
use App\Http\Controllers\Api\V1\PesananController;
use App\Http\Controllers\Api\V1\ProdukController;
use App\Http\Controllers\Api\V1\StokMasukController;
use App\Http\Controllers\Api\V1\TransaksiController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| REST API v1 — E-LPG Rayhan
|--------------------------------------------------------------------------
| Autentikasi memakai Laravel Sanctum (Bearer token). Semua respons JSON
| memakai amplop { success, message, data }.
*/

Route::prefix('v1')->middleware('throttle:120,1')->group(function () {
    Route::get('health', HealthController::class);
    Route::get('meta', MetaController::class);

    Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::post('auth/logout-all', [AuthController::class, 'logoutAll']);

        Route::get('dashboard', DashboardController::class);

        // Katalog produk dapat dibaca semua peran; pelanggan hanya melihat produk aktif.
        Route::get('produk', [ProdukController::class, 'index']);
        Route::get('produk/{produk}', [ProdukController::class, 'show']);

        // Pesanan milik pelanggan yang sedang login.
        Route::get('pesanan-saya', [PesananController::class, 'mine']);
        Route::post('pesanan-saya/{pesanan}/batalkan', [PesananController::class, 'cancel']);

        // Operasional pangkalan: admin, kasir, petugas.
        Route::middleware('role:admin,kasir,petugas')->group(function () {
            Route::post('produk', [ProdukController::class, 'store']);
            Route::put('produk/{produk}', [ProdukController::class, 'update']);
            Route::patch('produk/{produk}', [ProdukController::class, 'update']);
            Route::delete('produk/{produk}', [ProdukController::class, 'destroy']);

            Route::apiResource('pelanggan', PelangganController::class);

            Route::get('pesanan', [PesananController::class, 'index']);
            Route::post('pesanan', [PesananController::class, 'store']);
            Route::get('pesanan/{pesanan}', [PesananController::class, 'show']);
            Route::patch('pesanan/{pesanan}/status', [PesananController::class, 'updateStatus']);
            Route::delete('pesanan/{pesanan}', [PesananController::class, 'destroy']);

            Route::get('transaksi', [TransaksiController::class, 'index']);
            Route::post('transaksi', [TransaksiController::class, 'store']);
            Route::get('transaksi/{transaksi}', [TransaksiController::class, 'show']);
            Route::delete('transaksi/{transaksi}', [TransaksiController::class, 'destroy']);

            Route::get('stok-masuk', [StokMasukController::class, 'index']);
            Route::post('stok-masuk', [StokMasukController::class, 'store']);
            Route::get('stok-masuk/{stokMasuk}', [StokMasukController::class, 'show']);

            Route::get('pengajuan-stok', [PengajuanStokController::class, 'index']);
            Route::post('pengajuan-stok', [PengajuanStokController::class, 'store']);
            Route::get('pengajuan-stok/{pengajuan}', [PengajuanStokController::class, 'show']);
            Route::delete('pengajuan-stok/{pengajuan}', [PengajuanStokController::class, 'destroy']);
            Route::post('pengajuan-stok/{pengajuan}/setujui', [PengajuanStokController::class, 'setujui'])
                ->middleware('role:admin');
            Route::post('pengajuan-stok/{pengajuan}/tolak', [PengajuanStokController::class, 'tolak'])
                ->middleware('role:admin');

            Route::get('laporan/ringkasan', [TransaksiController::class, 'ringkasan']);
        });
    });
});
