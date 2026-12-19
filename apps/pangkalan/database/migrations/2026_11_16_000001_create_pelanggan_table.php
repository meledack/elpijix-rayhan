<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pelanggan', function (Blueprint $table) {
            $table->id();
            $table->string('kode_pelanggan', 20)->unique();
            $table->string('nama', 120);
            $table->string('telepon', 20);
            $table->string('no_hp', 20)->nullable();
            $table->text('alamat');
            $table->date('tanggal_daftar')->useCurrent();
            $table->decimal('saldo', 15, 0)->default(0); // saldo utang/pengajuan COD
            $table->string('status', 20)->default('aktif'); // aktif | nonaktif
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pelanggan');
    }
};
