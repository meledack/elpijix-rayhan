<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pengajuan_stok', function (Blueprint $table) {
            $table->id();
            $table->string('nomor_pengajuan', 30)->unique();
            $table->foreignId('user_id')->constrained('users'); // kasir yang ajukan
            $table->date('tanggal');
            $table->enum('status', ['menunggu','disetujui','ditolak'])->default('menunggu');
            $table->integer('total')->default(0);
            $table->text('catatan')->nullable();
            $table->timestamp('disetujui_pada')->nullable();
            $table->foreignId('disetujui_oleh')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pengajuan_stok');
    }
};
