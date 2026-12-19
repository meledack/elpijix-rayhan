<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase;

/**
 * Pengujian fitur Backup Database satu klik (khusus admin).
 */
class BackupDatabaseTest extends TestCase
{
    /** Kandidat peran yang tidak berhak mengunduh backup. */
    private function peranNonAdmin(): array
    {
        return [
            'kasir' => User::where('role', 'kasir')->firstOrFail(),
            'petugas' => User::where('role', 'petugas')->firstOrFail(),
            'pelanggan' => User::where('role', 'pelanggan')->firstOrFail(),
        ];
    }

    public function test_non_admin_tidak_boleh_mengunduh_backup(): void
    {
        foreach ($this->peranNonAdmin() as $pengguna) {
            // Request biasa (HTML) → dialihkan, berkas tidak terunduh.
            $this->actingAs($pengguna)
                ->get('/backup-database')
                ->assertRedirect($pengguna->halamanAwal());

            // Request JSON → ditolak tegas 403.
            $this->actingAs($pengguna)
                ->get('/backup-database', ['Accept' => 'application/json'])
                ->assertForbidden();
        }
    }

    public function test_admin_dapat_mengunduh_backup_sql(): void
    {
        $admin = User::where('role', 'admin')->firstOrFail();

        $response = $this->actingAs($admin)->get('/backup-database');

        $response->assertOk();

        $isi = (string) $response->getContent();
        $this->assertStringContainsString('CREATE TABLE', $isi);
        $this->assertStringContainsString('gas_rayhan', $isi);

        $kontenDisposisi = (string) $response->headers->get('Content-Disposition');
        $this->assertStringContainsString('attachment;', $kontenDisposisi);
        $this->assertStringContainsString('backup-gas_rayhan-', $kontenDisposisi);
        $this->assertStringContainsString('.sql', $kontenDisposisi);
    }
}
