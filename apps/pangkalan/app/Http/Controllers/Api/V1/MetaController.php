<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class MetaController extends ApiController
{
    public function __invoke(): JsonResponse
    {
        $lokasi = Setting::lokasi();
        $stokGas3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->sum('stok');

        return $this->ok([
            'app' => 'E-LPG Rayhan API',
            'version' => 'v1',
            'roles' => User::LABEL_ROLE,
            'status_pesanan' => Pesanan::LABEL_STATUS,
            'jenis_pesanan' => ['antar', 'ambil'],
            'jenis_transaksi' => ['pemasukan', 'pengeluaran'],
            'kategori_transaksi' => Transaksi::query()->distinct()->orderBy('kategori')->pluck('kategori'),
            'satuan_produk' => ['tabung', 'unit', 'pcs'],
            // Info publik ringkas untuk asisten Neko Assistant (harga & stok real-time).
            'pangkalan' => [
                'nama' => $lokasi['nama'] ?? 'Pangkalan Gas E-LPG Rayhan',
                'alamat' => $lokasi['alamat'] ?? null,
                'jam_operasional' => $lokasi['jam'] ?? null,
                'whatsapp' => $lokasi['whatsapp'] ?? null,
                'whatsapp_link' => $lokasi['whatsapp_link'] ?? null,
            ],
            'gas_3kg' => [
                'nama' => 'Tabung Gas Elpiji 3 kg',
                'harga' => Setting::hargaGas3kg(),
                'stok' => $stokGas3kg,
            ],
        ], 'Metadata API.');
    }
}
