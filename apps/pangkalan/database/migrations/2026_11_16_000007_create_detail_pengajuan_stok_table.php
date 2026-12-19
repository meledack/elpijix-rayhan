<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('detail_pengajuan_stok', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pengajuan_stok_id')->constrained('pengajuan_stok')->cascadeOnDelete();
            $table->foreignId('produk_id')->constrained('produk');
            $table->integer('jumlah');
            $table->integer('harga_beli_satuan');
            $table->integer('subtotal');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('detail_pengajuan_stok');
    }
};
