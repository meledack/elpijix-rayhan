<?php

return [


    'name' => env('APP_NAME', 'Laravel'),


    'wa_pemesanan' => [
        'tampil' => '0813-6902-7814',
        'nomor' => '6281369027814',
        'teks' => 'Halo E-LPG Rayhan, saya ingin pesan Tabung Gas Elpiji 3 kg.',
    ],


    'pangkalan' => [
        'nama' => env('PANGKALAN_NAMA', 'Pangkalan Gas E-LPG Rayhan'),
        'alamat' => env('PANGKALAN_ALAMAT', 'Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, Kota Palembang, Sumatera Selatan 30144'),
        'latitude' => (float) env('PANGKALAN_LATITUDE', -2.9967129),
        'longitude' => (float) env('PANGKALAN_LONGITUDE', 104.7389599),
        'jam' => env('PANGKALAN_JAM', 'Setiap hari, 07.00 - 21.00 WIB'),
    ],


    'env' => env('APP_ENV', 'production'),


    'debug' => (bool) env('APP_DEBUG', false),


    'url' => env('APP_URL', 'http://localhost'),


    'timezone' => env('APP_TIMEZONE', 'Asia/Jakarta'),


    'locale' => env('APP_LOCALE', 'en'),

    'fallback_locale' => env('APP_FALLBACK_LOCALE', 'en'),

    'faker_locale' => env('APP_FAKER_LOCALE', 'en_US'),


    'cipher' => 'AES-256-CBC',

    'key' => env('APP_KEY'),

    'previous_keys' => [
        ...array_filter(
            explode(',', (string) env('APP_PREVIOUS_KEYS', ''))
        ),
    ],


    'maintenance' => [
        'driver' => env('APP_MAINTENANCE_DRIVER', 'file'),
        'store' => env('APP_MAINTENANCE_STORE', 'database'),
    ],

];
