<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class PengajuanStok extends Model
{
    use HasFactory;

    protected $table = 'pengajuan_stok';

    protected $fillable = [
        'nomor_pengajuan',
        'user_id',
        'tanggal',
        'status',
        'total',
        'catatan',
        'disetujui_pada',
        'disetujui_oleh',
    ];

    protected $casts = [
        'tanggal' => 'date',
        'total' => 'integer',
        'disetujui_pada' => 'datetime',
    ];

    public function kasir(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function disetujuiOleh(): BelongsTo
    {
        return $this->belongsTo(User::class, 'disetujui_oleh');
    }

    public function detail(): HasMany
    {
        return $this->hasMany(DetailPengajuanStok::class, 'pengajuan_stok_id');
    }

    public function isMenunggu(): bool
    {
        return $this->status === 'menunggu';
    }
}
