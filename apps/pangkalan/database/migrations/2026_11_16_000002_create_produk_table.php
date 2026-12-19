<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('produk', function (Blueprint $table) {
            $table->id();
            $table->string('kode_produk', 20)->unique();
            $table->string('nama_produk', 100); // misal: Tabung Gas 3 kg, 5.5 kg, 12 kg
            $table->string('satuan', 20)->default('tabung');
            $table->integer('harga_beli')->default(0);   // harga beli dari distributor
            $table->integer('harga_jual')->default(0);   // harga jual ke pelanggan
            $table->integer('stok')->default(0);         // stok tabung yang ada di pangkalan
            $table->integer('stok_minimal')->default(5); // ambang batas pengajuan stok
            $table->boolean('is_aktif')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('produk');
    }
};
