<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class Pesanan extends Model
{
    use HasFactory;

    /** Label status untuk ditampilkan di UI (enum baru: menunggu_konfirmasi / dalam_perjalanan). */
    public const LABEL_STATUS = [
        'menunggu_konfirmasi' => 'Menunggu Konfirmasi',
        'diproses' => 'Diproses',
        'dalam_perjalanan' => 'Dalam Perjalanan',
        'selesai' => 'Selesai',
        'dibatalkan' => 'Dibatalkan',
    ];

    protected $table = 'pesanan';

    protected $fillable = [
        'nomor_pesanan',
        'pelanggan_id',
        'user_id',
        'tanggal',
        'jenis_pesanan',
        'alamat_pengiriman',
        'status',
        'catatan_admin',
        'total',
        'dibayar',
        'kembalian',
        'catatan',
    ];

    protected $casts = [
        'tanggal' => 'date',
        'total' => 'integer',
        'dibayar' => 'integer',
        'kembalian' => 'integer',
    ];

    public function pelanggan(): BelongsTo
    {
        return $this->belongsTo(Pelanggan::class, 'pelanggan_id');
    }

    public function kasir(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function detail(): HasMany
    {
        return $this->hasMany(DetailPesanan::class, 'pesanan_id');
    }

    public function transaksi()
    {
        return $this->hasOne(Transaksi::class, 'pesanan_id');
    }

    public function sisaTagihan(): int
    {
        return max(0, (int) $this->total - (int) $this->dibayar);
    }

    public function isLunas(): bool
    {
        return $this->sisaTagihan() <= 0;
    }
}
