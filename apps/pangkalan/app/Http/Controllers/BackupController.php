<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

/**
 * Backup database satu klik (mysqldump) — khusus admin.
 * Menghasilkan file .sql yang langsung terunduh ke perangkat pengguna,
 * menjadi lapisan pengamanan data sebelum perubahan besar (demo, migrasi, dll).
 */
class BackupController extends Controller
{
    /**
     * Jalankan mysqldump dan unduh hasilnya sebagai berkas .sql.
     *
     * @return Response|RedirectResponse
     */
    public function __invoke()
    {
        $koneksi = config('database.connections.'.config('database.default'));

        if (($koneksi['driver'] ?? null) !== 'mysql') {
            return redirect()->route('pengaturan.harga.index')
                ->with('gagal', 'Backup satu klik hanya tersedia untuk koneksi database MySQL/MariaDB.');
        }

        $hasil = $this->jalankanMysqldump($koneksi);

        if ($hasil['sql'] === null) {
            return redirect()->route('pengaturan.harga.index')
                ->with('gagal', 'Backup gagal dijalankan — '.$hasil['pesan']);
        }

        $namaFile = 'backup-'.$koneksi['database'].'-'.now()->format('Ymd-His').'.sql';

        return response($hasil['sql'], 200, [
            'Content-Type' => 'application/sql; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$namaFile.'"',
            'Content-Length' => (string) strlen($hasil['sql']),
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Coba binary mysqldump secara berurutan: konfigurasi .env, lokasi
     * XAMPP umum, lalu binary yang ada di PATH. Mengembalikan isi dump
     * dan pesan kegagalan bila semua percobaan gagal.
     *
     * @param  array<string, mixed>  $koneksi
     * @return array{sql: ?string, pesan: string}
     */
    private function jalankanMysqldump(array $koneksi): array
    {
        $kandidat = array_values(array_unique(array_filter([
            config('database.mysqldump'),
            'C:/xampp/mysql/bin/mysqldump.exe',
            'mysqldump',
        ])));

        $password = (string) ($koneksi['password'] ?? '');
        $pesanTerakhir = 'binary mysqldump tidak ditemukan.';

        foreach ($kandidat as $binary) {
            $perintah = [
                $binary,
                '--host='.($koneksi['host'] ?? '127.0.0.1'),
                '--port='.($koneksi['port'] ?? '3306'),
                '--user='.($koneksi['username'] ?? 'root'),
                '--single-transaction',
                '--routines',
                '--triggers',
                '--no-tablespaces',
            ];

            if ($password !== '') {
                $perintah[] = '--password='.$password;
            }

            $perintah[] = $koneksi['database'];

            $hasil = $this->jalankanPerintah($perintah);

            if ($hasil['sql'] !== null && trim($hasil['sql']) !== '') {
                return $hasil;
            }

            $pesanTerakhir = $hasil['pesan'];
            Log::warning('Backup database: percobaan mysqldump gagal.', [
                'binary' => $binary,
                'error' => $pesanTerakhir,
            ]);
        }

        Log::error('Backup database: seluruh kandidat mysqldump gagal.', [
            'kandidat' => $kandidat,
            'pesan' => $pesanTerakhir,
        ]);

        return ['sql' => null, 'pesan' => $pesanTerakhir];
    }

    /**
     * Jalankan sebuah perintah lewat proc_open dengan keluaran dialihkan
     * langsung ke berkas sementara internal.
     *
     * Pada Windows, Symfony Process menulis keluaran binary ke berkas pada
     * sys_get_temp_dir() yang bisa jatuh ke folder sistem (C:\Windows) dan
     * ditolak — sehingga backup gagal. Dengan proc_open + descriptor berkas,
     * seluruh keluaran tertulis ke storage aplikasi sehingga selalu berhasil
     * di lingkungan mana pun (XAMPP, Herd, produksi Linux).
     *
     * @param  list<string>  $perintah
     * @return array{sql: ?string, pesan: string}
     */
    private function jalankanPerintah(array $perintah): array
    {
        $direktori = storage_path('framework/process-temp');

        if (! is_dir($direktori) && ! mkdir($direktori, 0755, true) && ! is_dir($direktori)) {
            return ['sql' => null, 'pesan' => 'folder sementara storage tidak dapat dibuat.'];
        }

        $berkasKeluaran = $direktori.'/backup-'.bin2hex(random_bytes(8)).'.sql';
        $berkasGalat = $direktori.'/backup-'.bin2hex(random_bytes(8)).'.err';

        $proses = @proc_open($perintah, [
            1 => ['file', $berkasKeluaran, 'w'],
            2 => ['file', $berkasGalat, 'w'],
        ], $pipes, null, null);

        if (! is_resource($proses)) {
            @unlink($berkasKeluaran);
            @unlink($berkasGalat);

            return ['sql' => null, 'pesan' => 'binary mysqldump tidak dapat dijalankan.'];
        }

        $kodeKeluaran = proc_close($proses);

        $sql = is_file($berkasKeluaran) ? file_get_contents($berkasKeluaran) : false;
        $galat = is_file($berkasGalat) ? trim((string) file_get_contents($berkasGalat)) : '';

        @unlink($berkasKeluaran);
        @unlink($berkasGalat);

        if ($kodeKeluaran !== 0 || $sql === false) {
            return [
                'sql' => null,
                'pesan' => $galat !== ''
                    ? mb_strimwidth($galat, 0, 300, '…')
                    : 'mysqldump selesai dengan kode keluar '.$kodeKeluaran.'.',
            ];
        }

        return ['sql' => $sql, 'pesan' => ''];
    }
}
