<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class SettingSeeder extends Seeder
{
    /**
     * Nilai default pengaturan harga. Harga jual Tabung Gas 3 kg mengikuti
     * data awal katalog (Rp 23.000) agar konsisten dengan tabel produk.
     */
    public const HARGA_GAS_3KG = 23000;

    public function run(): void
    {
        Setting::updateOrCreate(
            ['key_name' => 'harga_gas_3kg'],
            ['price' => self::HARGA_GAS_3KG]
        );
    }
}
