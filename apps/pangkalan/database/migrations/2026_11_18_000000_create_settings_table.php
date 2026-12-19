<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('settings', function (Blueprint $table) {
            $table->id();
            // Nama kunci pengaturan, contoh: harga_gas_3kg
            $table->string('key_name', 100)->unique();
            // Nilai harga dalam Rupiah (tanpa desimal dipakai, tetap decimal agar aman)
            $table->decimal('price', 12, 2)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
    }
};
