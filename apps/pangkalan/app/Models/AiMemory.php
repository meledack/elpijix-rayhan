<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiMemory extends Model
{
    protected $fillable = [
        'user_id',
        'category',
        'content',
        'hash',
        'confidence',
        'source',
        'hits',
        'last_used_at',
    ];

    protected function casts(): array
    {
        return [
            'last_used_at' => 'datetime',
            'confidence' => 'integer',
            'hits' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function labelKategori(): string
    {
        return match ($this->category) {
            'preferensi' => 'Preferensi',
            'instruksi' => 'Instruksi',
            'gaya' => 'Gaya disukai',
            default => 'Fakta',
        };
    }
}
