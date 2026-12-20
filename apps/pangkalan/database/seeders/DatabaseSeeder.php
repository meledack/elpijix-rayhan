<?php

namespace Database\Seeders;

use App\Models\DetailPesanan;
use App\Models\DetailPengajuanStok;
use App\Models\Pelanggan;
use App\Models\PengajuanStok;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Transaksi;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Pengaturan aplikasi (harga jual gas) — selalu dijalankan agar tidak kosong.
        $this->call(SettingSeeder::class);

        // --- Akun pengguna ---
        User::updateOrCreate(['email' => 'admin@gasrayhan.test'], [
            'name' => 'Administrator',
            'password' => Hash::make('password'),
            'role' => 'admin',
            'telepon' => '081234567890',
            'alamat' => 'E-LPG Rayhan',
        ]);

        User::updateOrCreate(['email' => 'kasir@gasrayhan.test'], [
            'name' => 'Kasir Pangkalan',
            'password' => Hash::make('password'),
            'role' => 'petugas',
            'telepon' => '081234567891',
            'alamat' => 'E-LPG Rayhan',
        ]);

        // Akun seeder dengan email yang diminta (password: password).
        // Tiga peran resmi: admin, petugas, warga.
        User::updateOrCreate(['email' => 'gugugaga@gmail.com'], [
            'name' => 'Gugugaga Admin',
            'password' => Hash::make('password'),
            'role' => 'admin',
            'telepon' => '081234567892',
            'alamat' => 'E-LPG Rayhan',
        ]);

        User::updateOrCreate(['email' => 'haijamet@gmail.com'], [
            'name' => 'Haijamet Petugas',
            'password' => Hash::make('password'),
            'role' => 'petugas',
            'telepon' => '081234567893',
            'alamat' => 'E-LPG Rayhan',
        ]);

        $wargaSeeder = User::updateOrCreate(['email' => 'warga@gmail.com'], [
            'name' => 'Warga Elpiji',
            'password' => Hash::make('password'),
            'role' => 'warga',
            'telepon' => '081234567894',
            'alamat' => 'Rumah Tangga RT 04, Rayhan',
        ]);

        if (! $wargaSeeder->pelanggan()->exists()) {
            Pelanggan::create([
                'user_id' => $wargaSeeder->id,
                'kode_pelanggan' => Pelanggan::kodeBaru(),
                'nama' => $wargaSeeder->name,
                'telepon' => $wargaSeeder->telepon,
                'alamat' => $wargaSeeder->alamat,
                'saldo' => 0,
                'status' => 'aktif',
            ]);
        }

        if (Produk::exists()) {
            return; // Seed sudah dijalankan, hindari duplikasi
        }

        // --- Produk gas ---
        $produk = [
            ['kode_produk' => 'GAS-03', 'nama_produk' => 'Tabung Gas 3 kg', 'satuan' => 'tabung', 'harga_beli' => 18000, 'harga_jual' => 23000, 'stok' => 40, 'stok_minimal' => 10, 'is_aktif' => true],
            ['kode_produk' => 'GAS-55', 'nama_produk' => 'Tabung Gas 5.5 kg', 'satuan' => 'tabung', 'harga_beli' => 32000, 'harga_jual' => 38000, 'stok' => 35, 'stok_minimal' => 10, 'is_aktif' => true],
            ['kode_produk' => 'GAS-12', 'nama_produk' => 'Tabung Gas 12 kg', 'satuan' => 'tabung', 'harga_beli' => 68000, 'harga_jual' => 78000, 'stok' => 30, 'stok_minimal' => 8, 'is_aktif' => true],
            ['kode_produk' => 'REG-01', 'nama_produk' => 'Regulator Gas', 'satuan' => 'pcs', 'harga_beli' => 45000, 'harga_jual' => 65000, 'stok' => 15, 'stok_minimal' => 5, 'is_aktif' => true],
            ['kode_produk' => 'HOS-01', 'nama_produk' => 'Selang Gas 1,5 m', 'satuan' => 'pcs', 'harga_beli' => 35000, 'harga_jual' => 50000, 'stok' => 12, 'stok_minimal' => 5, 'is_aktif' => true],
        ];

        $produkIds = [];
        foreach ($produk as $baris) {
            $produkIds[] = Produk::create(array_merge($baris, ['created_at' => now(), 'updated_at' => now()]))->id;
        }

        // --- Pelanggan ---
        $pelanggan = [
            ['kode_pelanggan' => 'PLG-001', 'nama' => 'Budi Santoso', 'telepon' => '081234567801', 'alamat' => 'Jl. Melati No. 10, Rayhan', 'saldo' => 0, 'status' => 'aktif'],
            ['kode_pelanggan' => 'PLG-002', 'nama' => 'Siti Aminah', 'telepon' => '081234567802', 'alamat' => 'Jl. Mawar No. 5, Rayhan', 'saldo' => 0, 'status' => 'aktif'],
            ['kode_pelanggan' => 'PLG-003', 'nama' => 'Ahmad Hidayat', 'telepon' => '081234567803', 'alamat' => 'Jl. Anggrek No. 12, Rayhan', 'saldo' => 0, 'status' => 'aktif'],
            ['kode_pelanggan' => 'PLG-004', 'nama' => 'Dewi Lestari', 'telepon' => '081234567804', 'alamat' => 'Jl. Kenanga No. 7, Rayhan', 'saldo' => 50000, 'status' => 'aktif'],
        ];

        $pelangganIds = [];
        foreach ($pelanggan as $baris) {
            $pelangganIds[] = Pelanggan::create(array_merge($baris, ['tanggal_daftar' => now()->subMonths(3)->toDateString(), 'created_at' => now(), 'updated_at' => now()]))->id;
        }

        $admin = User::where('email', 'admin@gasrayhan.test')->first();
        $kasir = User::where('email', 'kasir@gasrayhan.test')->first();

        // --- Modal awal usaha ---
        Transaksi::create([
            'nomor_transaksi' => 'TRX-'.now()->startOfMonth()->format('Ymd').'-0001',
            'tanggal' => now()->startOfMonth()->toDateString(),
            'jenis' => 'pemasukan',
            'kategori' => 'Modal Awal',
            'nominal' => 5000000,
            'keterangan' => 'Modal awal usaha pangkalan gas',
            'user_id' => $admin->id,
            'created_at' => now()->startOfMonth(),
            'updated_at' => now()->startOfMonth(),
        ]);

        // --- Pesanan contoh ---
        $pesanans = [
            // [pelanggan, [produkIndex, jumlah], jenis, alamat, dibayar, tanggalOffset, status]
            [0, [[0, 2]], 'antar', 'Jl. Melati No. 10, Rayhan', 46000, -2, 'selesai'],
            [1, [[1, 1], [4, 1]], 'ambil', null, 88000, -1, 'selesai'],
            [2, [[2, 1]], 'antar', 'Jl. Anggrek No. 12, Rayhan', 100000, 0, 'diproses'],
            [3, [[0, 1], [2, 1]], 'antar', 'Jl. Kenanga No. 7, Rayhan', 101000, 0, 'menunggu'],
        ];

        foreach ($pesanans as $idx => [$plgIdx, $items, $jenis, $alamat, $dibayar, $offset, $status]) {
            $tgl = now()->addDays($offset)->toDateString();
            $total = 0;
            foreach ($items as [$pi, $jml]) {
                $total += Produk::find($produkIds[$pi])->harga_jual * $jml;
            }

            $pesanan = Pesanan::create([
                'nomor_pesanan' => 'ORD-'.now()->addDays($offset)->format('Ymd').'-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'pelanggan_id' => $pelangganIds[$plgIdx],
                'user_id' => $kasir->id,
                'tanggal' => $tgl,
                'jenis_pesanan' => $jenis,
                'alamat_pengiriman' => $alamat,
                'status' => $status,
                'total' => $total,
                'dibayar' => $dibayar,
                'kembalian' => max(0, $dibayar - $total),
                'catatan' => 'Pesanan contoh UTS',
                'created_at' => now()->addDays($offset),
                'updated_at' => now()->addDays($offset),
            ]);

            foreach ($items as [$pi, $jml]) {
                $produk = Produk::find($produkIds[$pi]);
                DetailPesanan::create([
                    'pesanan_id' => $pesanan->id,
                    'produk_id' => $produk->id,
                    'jumlah' => $jml,
                    'harga_satuan' => $produk->harga_jual,
                    'subtotal' => $produk->harga_jual * $jml,
                ]);
                $produk->decrement('stok', $jml);
            }

            Transaksi::create([
                'nomor_transaksi' => 'TRX-'.now()->addDays($offset)->format('Ymd').'-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'tanggal' => $tgl,
                'jenis' => 'pemasukan',
                'kategori' => 'Penjualan Gas',
                'nominal' => $total,
                'pesanan_id' => $pesanan->id,
                'keterangan' => 'Pesanan '.$pesanan->nomor_pesanan.' ('.$jenis.')',
                'user_id' => $kasir->id,
                'created_at' => now()->addDays($offset),
                'updated_at' => now()->addDays($offset),
            ]);
        }

        // --- Pengajuan stok contoh ---
        $pengajuan = PengajuanStok::create([
            'nomor_pengajuan' => 'STK-'.now()->format('Ymd').'-0001',
            'user_id' => $kasir->id,
            'tanggal' => now()->subDays(1)->toDateString(),
            'status' => 'menunggu',
            'total' => 0,
            'catatan' => 'Pengisian ulang stok tabung gas',
            'created_at' => now()->subDays(1),
            'updated_at' => now()->subDays(1),
        ]);

        $totalPengajuan = 0;
        foreach ([0 => 20, 1 => 20, 2 => 15] as $pi => $jml) {
            $produk = Produk::find($produkIds[$pi]);
            $subtotal = $produk->harga_beli * $jml;
            $totalPengajuan += $subtotal;
            DetailPengajuanStok::create([
                'pengajuan_stok_id' => $pengajuan->id,
                'produk_id' => $produk->id,
                'jumlah' => $jml,
                'harga_beli_satuan' => $produk->harga_beli,
                'subtotal' => $subtotal,
            ]);
        }
        $pengajuan->update(['total' => $totalPengajuan]);
    }
}
