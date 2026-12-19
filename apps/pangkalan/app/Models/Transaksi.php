<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class Transaksi extends Model
{
    use HasFactory;

    protected $table = 'transaksi';

    protected $fillable = [
        'nomor_transaksi',
        'tanggal',
        'jenis',
        'kategori',
        'nominal',
        'pesanan_id',
        'referensi_id',
        'keterangan',
        'user_id',
    ];

    protected $casts = [
        'tanggal' => 'date',
        'nominal' => 'integer',
    ];

    /**
     * Catat transaksi otomatis dengan penanda referensi.
     * Mengembalikan null bila referensi yang sama sudah pernah dicatat
     * (mencegah duplikasi saat tombol ditekan dua kali).
     */
    public static function catatOtomatis(array $data): ?self
    {
        $referensi = $data['referensi_id'] ?? null;

        if ($referensi !== null && static::where('referensi_id', $referensi)->exists()) {
            return null;
        }

        return static::create($data);
    }

    /** Transaksi otomatis (dari pesanan/stok) tidak boleh diubah manual. */
    public function isOtomatis(): bool
    {
        return $this->pesanan_id !== null || filled($this->referensi_id);
    }

    public function pesanan(): BelongsTo
    {
        return $this->belongsTo(Pesanan::class, 'pesanan_id');
    }

    public function kasir(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
