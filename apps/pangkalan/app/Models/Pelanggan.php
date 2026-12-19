<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class Pelanggan extends Model
{
    use HasFactory;

    protected $table = 'pelanggan';

    protected $fillable = [
        'user_id',
        'kode_pelanggan',
        'nama',
        'telepon',
        'alamat',
        'saldo',
        'status',
    ];

    protected $casts = [
        'saldo' => 'integer',
        'tanggal_daftar' => 'date',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function pesanan(): HasMany
    {
        return $this->hasMany(Pesanan::class, 'pelanggan_id');
    }

    public function transaksi()
    {
        return $this->hasManyThrough(Transaksi::class, Pesanan::class);
    }

    /** Kode pelanggan otomatis: PLG-001, PLG-002, dst. */
    public static function kodeBaru(): string
    {
        $urut = static::where('kode_pelanggan', 'like', 'PLG-%')->count() + 1;

        while (static::where('kode_pelanggan', 'PLG-'.str_pad((string) $urut, 3, '0', STR_PAD_LEFT))->exists()) {
            $urut++;
        }

        return 'PLG-'.str_pad((string) $urut, 3, '0', STR_PAD_LEFT);
    }
}
