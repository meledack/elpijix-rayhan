<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * referensi_id = penanda sumber transaksi otomatis, contoh:
     *   'pesanan:12', 'stok_masuk:3', 'pengajuan_stok:7'
     * Dipakai untuk mencegah pencatatan ganda bila tombol ditekan 2x.
     */
    public function up(): void
    {
        Schema::table('transaksi', function (Blueprint $table) {
            $table->string('referensi_id', 40)->nullable()->after('pesanan_id');
            $table->index('referensi_id');
        });
    }

    public function down(): void
    {
        Schema::table('transaksi', function (Blueprint $table) {
            $table->dropIndex(['referensi_id']);
            $table->dropColumn('referensi_id');
        });
    }
};
