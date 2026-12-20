<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'role')) {
                // Tiga peran resmi. Database lama dimigrasikan oleh
                // 2026_12_20_000000_convert_users_role_to_enum.
                $table->enum('role', ['admin', 'petugas', 'warga'])->default('petugas')->after('password');
            }
            if (! Schema::hasColumn('users', 'telepon')) {
                $table->string('telepon', 20)->nullable()->after('role');
            }
            if (! Schema::hasColumn('users', 'alamat')) {
                $table->text('alamat')->nullable()->after('telepon');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['role', 'telepon', 'alamat']);
        });
    }
};
