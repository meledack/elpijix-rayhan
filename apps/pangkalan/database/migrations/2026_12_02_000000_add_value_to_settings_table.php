<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tabel settings awalnya hanya menyimpan harga (kolom price).
     * Kolom value dipakai untuk pengaturan teks lain, misalnya lokasi
     * pangkalan, jam operasional, dan nomor WhatsApp.
     */
    public function up(): void
    {
        Schema::table('settings', function (Blueprint $table) {
            $table->text('value')->nullable()->after('price');
        });
    }

    public function down(): void
    {
        Schema::table('settings', function (Blueprint $table) {
            $table->dropColumn('value');
        });
    }
};
