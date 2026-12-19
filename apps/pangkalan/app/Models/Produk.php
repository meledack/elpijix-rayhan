<?php

namespace App\Models;

use App\Services\StokNotifikasi;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Produk extends Model
{
    use HasFactory;

    protected $table = 'produk';

    protected $fillable = [
        'kode_produk',
        'nama_produk',
        'satuan',
        'harga_beli',
        'harga_jual',
        'stok',
        'stok_minimal',
        'is_aktif',
    ];

    protected $casts = [
        'harga_beli' => 'integer',
        'harga_jual' => 'integer',
        'stok' => 'integer',
        'stok_minimal' => 'integer',
        'is_aktif' => 'boolean',
    ];

    /**
     * Peringatan stok minimal: setiap perubahan stok (pembelian pelanggan,
     * stok masuk, persetujuan pengajuan, edit manual) otomatis diperiksa —
     * bila stok menyentuh batas minimal, notifikasi dikirim ke seluruh staf.
     */
    protected static function booted(): void
    {
        static::created(function (Produk $produk): void {
            StokNotifikasi::peringatkanStokMenipis($produk);
        });

        static::updated(function (Produk $produk): void {
            if ($produk->wasChanged('stok')) {
                StokNotifikasi::peringatkanStokMenipis($produk);
            }
        });
    }

    public function detailPesanan(): HasMany
    {
        return $this->hasMany(DetailPesanan::class, 'produk_id');
    }

    public function detailPengajuanStok(): HasMany
    {
        return $this->hasMany(DetailPengajuanStok::class, 'produk_id');
    }

    public function stokKurangDariMinimal(): bool
    {
        return (int) $this->stok <= (int) $this->stok_minimal;
    }

    /**
     * Produk yang dijual ke pelanggan: hanya Tabung Gas Elpiji 3 kg.
     * Produk lain (tabung ukuran lain, regulator, selang) tidak ditawarkan
     * pada form pesanan petugas maupun katalog pelanggan.
     */
    public function isDijual(): bool
    {
        $nama = strtolower($this->nama_produk);

        return str_contains($nama, '3 kg') || str_contains($nama, '3kg');
    }

    public function scopeDijual($query)
    {
        return $query->whereRaw("LOWER(nama_produk) LIKE '%3 kg%' OR LOWER(nama_produk) LIKE '%3kg%'");
    }
}
