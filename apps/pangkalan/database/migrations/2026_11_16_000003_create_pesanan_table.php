<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pesanan', function (Blueprint $table) {
            $table->id();
            $table->string('nomor_pesanan', 30)->unique();
            $table->foreignId('pelanggan_id')->constrained('pelanggan');
            $table->foreignId('user_id')->constrained('users'); // kasir yang input
            $table->date('tanggal');
            $table->enum('jenis_pesanan', ['antar', 'ambil'])->comment('antar=delivery COD, ambil=ambil di tempat');
            $table->text('alamat_pengiriman')->nullable(); // untuk jenis antar
            $table->enum('status', ['menunggu','diproses','dikirim','selesai','dibatalkan'])->default('menunggu');
            $table->integer('total')->default(0);
            $table->integer('dibayar')->default(0);
            $table->integer('kembalian')->default(0);
            $table->text('catatan')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pesanan');
    }
};
