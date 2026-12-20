<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Menyelaraskan kolom `users.role` ke tiga peran resmi: admin, petugas, warga.
 *
 * Database lama memakai nilai `kasir` (staf operasional) dan `pelanggan`
 * (warga). Keduanya dipetakan lebih dulu sebelum kolom diubah menjadi ENUM
 * agar data yang sudah ada tidak hilang dan kode aplikasi tetap konsisten.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        DB::statement("ALTER TABLE `users` MODIFY `role` VARCHAR(20) NOT NULL DEFAULT 'petugas'");
        DB::table('users')->where('role', 'kasir')->update(['role' => 'petugas']);
        DB::table('users')->where('role', 'pelanggan')->update(['role' => 'warga']);
        DB::statement("ALTER TABLE `users` MODIFY `role` ENUM('admin', 'petugas', 'warga') NOT NULL DEFAULT 'petugas'");
    }

    public function down(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        DB::statement("ALTER TABLE `users` MODIFY `role` VARCHAR(20) NOT NULL DEFAULT 'kasir'");
        DB::table('users')->where('role', 'warga')->update(['role' => 'pelanggan']);
        DB::statement("ALTER TABLE `users` MODIFY `role` VARCHAR(20) NOT NULL DEFAULT 'kasir'");
    }
};
