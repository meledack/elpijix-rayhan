<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // ============================
        // (a) Ubah enum status pesanan
        //    menunggu -> menunggu_konfirmasi
        //    dikirim  -> dalam_perjalanan
        //
        // MySQL strict tidak mengizinkan UPDATE nilai enum yang belum
        // ada di definisi kolom, jadi langkahnya:
        //   1. Perlebar ENUM supaya menampung nilai lama + baru
        //   2. Migrasi data lama ke baru
        //   3. Perketat kembali ke ENUM final
        // ============================
        DB::statement("ALTER TABLE pesanan MODIFY COLUMN status ENUM('menunggu','menunggu_konfirmasi','diproses','dikirim','dalam_perjalanan','selesai','dibatalkan') DEFAULT 'menunggu_konfirmasi'");
        DB::statement("UPDATE pesanan SET status = 'menunggu_konfirmasi' WHERE status = 'menunggu'");
        DB::statement("UPDATE pesanan SET status = 'dalam_perjalanan' WHERE status = 'dikirim'");
        Schema::table('pesanan', function (Blueprint $table) {
            $table->enum('status', [
                'menunggu_konfirmasi',
                'diproses',
                'dalam_perjalanan',
                'selesai',
                'dibatalkan',
            ])->default('menunggu_konfirmasi')->change();
            $table->text('catatan_admin')->nullable()->after('catatan');
            $table->index('status');
        });

        // ============================
        // (b) Tabel messages — live chat
        //     pelanggan <-> petugas/admin
        // ============================
        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete(); // pengirim
            $table->foreignId('receiver_id')->nullable()->constrained('users')->nullOnDelete(); // tujuan (null = broadcast)
            $table->foreignId('pesanan_id')->nullable()->constrained('pesanan')->nullOnDelete();
            $table->text('isi');
            $table->enum('tipe', ['chat_pelanggan', 'info_admin', 'sistem'])->default('chat_pelanggan');
            $table->boolean('dibaca')->default(false);
            $table->timestamp('dibaca_pada')->nullable();
            $table->index(['user_id', 'dibaca']);
            $table->index('created_at');
            $table->timestamps();
        });

        // ============================
        // (c) Tabel notifikasi database
        // ============================
        Schema::create('notifikasi', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete(); // penerima
            $table->string('judul', 100);
            $table->text('isi');
            $table->string('jenis', 40)->default('info'); // info, pesanan, stok, sistem, whatsapp
            $table->string('tindakan_url', 200)->nullable(); // link saat diklik
            $table->boolean('dibaca')->default(false);
            $table->index(['user_id', 'dibaca']);
            $table->index('created_at');
            $table->timestamps();
        });

        // ============================
        // (d) Users: alamat_utama & nomor_hp
        // ============================
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'alamat_utama')) {
                $table->text('alamat_utama')->nullable()->after('alamat');
            }
            if (! Schema::hasColumn('users', 'nomor_hp')) {
                $table->string('nomor_hp', 20)->nullable()->after('alamat_utama');
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifikasi');
        Schema::dropIfExists('messages');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['alamat_utama', 'nomor_hp']);
        });
        Schema::table('pesanan', function (Blueprint $table) {
            $table->dropColumn(['catatan_admin']);
            $table->enum('status', ['menunggu','diproses','dikirim','selesai','dibatalkan'])->default('menunggu')->change();
        });
    }
};
