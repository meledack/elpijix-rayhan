<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class DetailPengajuanStok extends Model
{
    use HasFactory;

    protected $table = 'detail_pengajuan_stok';

    protected $fillable = [
        'pengajuan_stok_id',
        'produk_id',
        'jumlah',
        'harga_beli_satuan',
        'subtotal',
    ];

    protected $casts = [
        'jumlah' => 'integer',
        'harga_beli_satuan' => 'integer',
        'subtotal' => 'integer',
    ];

    public function pengajuanStok(): BelongsTo
    {
        return $this->belongsTo(PengajuanStok::class, 'pengajuan_stok_id');
    }

    public function produk(): BelongsTo
    {
        return $this->belongsTo(Produk::class, 'produk_id');
    }
}
