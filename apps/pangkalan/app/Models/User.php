<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /** Label peran untuk tampilan (tiga peran resmi: admin, petugas, warga). */
    public const LABEL_ROLE = [
        'admin' => 'Administrator',
        'petugas' => 'Petugas',
        'warga' => 'Warga',
    ];

    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'telepon',
        'alamat',
        'alamat_utama',
        'nomor_hp',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isPetugas(): bool
    {
        return in_array($this->role, ['admin', 'petugas'], true);
    }

    /** Akun warga (pelanggan pangkalan) dengan akses terbatas ke data sendiri. */
    public function isPelanggan(): bool
    {
        return $this->role === 'warga';
    }

    public function labelRole(): string
    {
        return self::LABEL_ROLE[$this->role] ?? ucfirst($this->role);
    }

    /** Inisial nama untuk avatar sederhana. */
    public function inisial(): string
    {
        $kata = preg_split('/\s+/', trim((string) $this->name)) ?: [];

        if (count($kata) === 0) {
            return '?';
        }

        $awal = mb_substr($kata[0], 0, 1);

        if (count($kata) > 1) {
            $awal .= mb_substr($kata[count($kata) - 1], 0, 1);
        }

        return mb_strtoupper($awal);
    }

    /** Halaman awal (dasbor) sesuai peran pengguna. */
    public function halamanAwal(): string
    {
        return match ($this->role) {
            'admin' => route('dasbor', ['any' => 'auth', 'peran' => 'admin']),
            'warga' => route('dashboard.warga'),
            default => route('dashboard.petugas'),
        };
    }

    public function pelanggan()
    {
        return $this->hasMany(Pelanggan::class);
    }

    public function pesanan()
    {
        return $this->hasMany(Pesanan::class, 'user_id');
    }

    public function transaksi()
    {
        return $this->hasMany(Transaksi::class, 'user_id');
    }

    public function pengajuanStok()
    {
        return $this->hasMany(PengajuanStok::class, 'user_id');
    }
}
