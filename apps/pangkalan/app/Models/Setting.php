<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Pengaturan aplikasi berbasis key/value.
 *
 * Kolom price dipakai untuk pengaturan bernilai uang (harga gas 3 kg),
 * sedangkan kolom value dipakai untuk pengaturan teks seperti lokasi
 * pangkalan, jam operasional, dan nomor WhatsApp.
 */
class Setting extends Model
{
    public const KEY_HARGA_GAS_3KG = 'harga_gas_3kg';

    public const KEY_LOKASI_NAMA = 'lokasi_nama';

    public const KEY_LOKASI_ALAMAT = 'lokasi_alamat';

    public const KEY_LOKASI_LATITUDE = 'lokasi_latitude';

    public const KEY_LOKASI_LONGITUDE = 'lokasi_longitude';

    public const KEY_LOKASI_JAM = 'lokasi_jam_operasional';

    public const KEY_LOKASI_WHATSAPP = 'lokasi_whatsapp';

    public const KEY_LOKASI_CATATAN = 'lokasi_catatan';

    protected $table = 'settings';

    protected $fillable = [
        'key_name',
        'price',
        'value',
    ];

    protected $casts = [
        'price' => 'integer',
    ];

    /** Cache statis dalam satu request agar tidak query berulang. */
    protected static array $cache = [];

    /** Ambil pengaturan berdasarkan kunci (null bila belum ada). */
    public static function find(string $key): ?self
    {
        if (! array_key_exists($key, static::$cache)) {
            static::$cache[$key] = static::where('key_name', $key)->first();
        }

        return static::$cache[$key];
    }

    /** Ambil nilai teks sebuah pengaturan. */
    public static function nilai(string $key, ?string $default = null): ?string
    {
        $nilai = static::find($key)?->value;

        return ($nilai !== null && trim($nilai) !== '') ? $nilai : $default;
    }

    /** Simpan nilai teks tanpa mengubah kolom price. */
    public static function simpanNilai(string $key, ?string $value): self
    {
        $setting = static::updateOrCreate(
            ['key_name' => $key],
            ['value' => $value]
        );

        static::$cache[$key] = $setting;

        return $setting;
    }

    /**
     * Harga aktif Tabung Gas 3 kg.
     * Sumber utama: tabel settings; cadangan: harga_jual produk 3 kg.
     */
    public static function hargaGas3kg(): int
    {
        $setting = static::find(self::KEY_HARGA_GAS_3KG);

        if ($setting && (int) $setting->price > 0) {
            return (int) $setting->price;
        }

        $produk = Produk::dijual()->where('is_aktif', true)->orderBy('id')->first();

        return $produk ? (int) $produk->harga_jual : 0;
    }

    /**
     * Harga jual sebuah produk untuk pesanan: produk yang dijual (gas 3 kg)
     * selalu memakai harga aktif dari pengaturan, produk lain memakai
     * harga_jual pada tabel produk.
     */
    public static function hargaUntuk(Produk $produk): int
    {
        return $produk->isDijual() ? static::hargaGas3kg() : (int) $produk->harga_jual;
    }

    /**
     * Simpan harga gas 3 kg dan sinkronkan ke seluruh produk 3 kg
     * sehingga halaman staf, pembukuan, dan laporan ikut menyesuaikan.
     */
    public static function simpanHargaGas3kg(int $harga): self
    {
        $setting = static::updateOrCreate(
            ['key_name' => self::KEY_HARGA_GAS_3KG],
            ['price' => $harga]
        );

        static::$cache[self::KEY_HARGA_GAS_3KG] = $setting;

        // Sinkronkan harga jual produk 3 kg agar konsisten di semua halaman.
        Produk::dijual()->update(['harga_jual' => $harga]);

        return $setting;
    }

    /**
     * Data lokasi pangkalan yang dipakai peta, halaman Tentang, dan
     * halaman Pesan Gas. Nilai dari database menimpa nilai config.
     */
    public static function lokasi(): array
    {
        $bawaan = config('app.pangkalan', []);

        $nama = static::nilai(self::KEY_LOKASI_NAMA, $bawaan['nama'] ?? 'Pangkalan Gas E-LPG Rayhan');
        $alamat = static::nilai(self::KEY_LOKASI_ALAMAT, $bawaan['alamat'] ?? 'Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, Kota Palembang, Sumatera Selatan 30144');
        $latitude = (float) static::nilai(self::KEY_LOKASI_LATITUDE, (string) ($bawaan['latitude'] ?? -2.9967129));
        $longitude = (float) static::nilai(self::KEY_LOKASI_LONGITUDE, (string) ($bawaan['longitude'] ?? 104.7389599));
        $jam = static::nilai(self::KEY_LOKASI_JAM, $bawaan['jam'] ?? 'Setiap hari, 07.00 - 21.00 WIB');
        $whatsapp = static::nilai(self::KEY_LOKASI_WHATSAPP, config('app.wa_pemesanan.tampil'));
        $catatan = static::nilai(self::KEY_LOKASI_CATATAN);

        return [
            'nama' => $nama,
            'alamat' => $alamat,
            'latitude' => $latitude,
            'longitude' => $longitude,
            'jam' => $jam,
            'whatsapp' => $whatsapp,
            'whatsapp_link' => static::nomorWhatsappTautan($whatsapp),
            'catatan' => $catatan,
        ];
    }

    /** Ubah nomor 08xx / 8xx menjadi format internasional 62xx. */
    public static function nomorWhatsappTautan(?string $nomor): string
    {
        $angka = preg_replace('/\D+/', '', (string) $nomor);

        if ($angka === '') {
            return (string) config('app.wa_pemesanan.nomor');
        }

        if (str_starts_with($angka, '0')) {
            return '62'.substr($angka, 1);
        }

        if (str_starts_with($angka, '8')) {
            return '62'.$angka;
        }

        return $angka;
    }
}
