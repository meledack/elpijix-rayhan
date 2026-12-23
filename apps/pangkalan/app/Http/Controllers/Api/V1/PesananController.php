<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\Pesanan\StorePesananRequest;
use App\Http\Requests\Api\V1\Pesanan\UpdatePesananStatusRequest;
use App\Http\Resources\PesananResource;
use App\Models\DetailPesanan;
use App\Models\Pelanggan;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use App\Models\Transaksi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PesananController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $query = Pesanan::with(['pelanggan', 'kasir', 'detail.produk', 'transaksi'])
            ->when($request->string('q')->toString() !== '', function ($builder) use ($request) {
                $q = $request->string('q')->toString();
                $builder->where(function ($sub) use ($q) {
                    $sub->where('nomor_pesanan', 'like', "%{$q}%")
                        ->orWhereHas('pelanggan', fn ($pelanggan) => $pelanggan->where('nama', 'like', "%{$q}%"));
                });
            })
            ->when($request->string('status')->toString() !== '', fn ($builder) => $builder->where('status', $request->string('status')->toString()))
            ->when($request->string('jenis')->toString() !== '', fn ($builder) => $builder->where('jenis_pesanan', $request->string('jenis')->toString()))
            ->when($request->filled('dari'), fn ($builder) => $builder->whereDate('tanggal', '>=', $request->date('dari')))
            ->when($request->filled('sampai'), fn ($builder) => $builder->whereDate('tanggal', '<=', $request->date('sampai')));

        if ($request->user()?->isPelanggan()) {
            $query->whereHas('pelanggan', fn ($pelanggan) => $pelanggan->where('user_id', $request->user()->id));
        }

        $pesanan = $query->orderByDesc('tanggal')->orderByDesc('id')
            ->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($pesanan, PesananResource::class, 'Daftar pesanan.');
    }

    public function show(Request $request, Pesanan $pesanan): JsonResponse
    {
        if ($request->user()?->isPelanggan() && $pesanan->pelanggan?->user_id !== $request->user()->id) {
            return $this->error('Pesanan tidak ditemukan.', 404);
        }

        $pesanan->load(['pelanggan', 'kasir', 'detail.produk', 'transaksi']);

        return $this->ok(new PesananResource($pesanan), 'Detail pesanan.');
    }

    /** Buat pesanan baru (staf/kasir) lengkap dengan pengurangan stok dan pemasukan. */
    public function store(StorePesananRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        $pesanan = DB::transaction(function () use ($data, $user) {
            $total = 0;
            $baris = [];
            $dipesan = []; // total per produk, agar baris ganda tidak lolos cek stok

            foreach ($data['items'] as $item) {
                $produk = Produk::lockForUpdate()->find($item['produk_id']);

                if (! $produk) {
                    throw ValidationException::withMessages(['items' => 'Produk tidak ditemukan.']);
                }

                if (! $produk->isDijual()) {
                    throw ValidationException::withMessages([
                        'items' => 'Hanya Tabung Gas Elpiji 3 kg yang dapat dipesan — "'.$produk->nama_produk.'" tidak dijual.',
                    ]);
                }

                $jumlah = (int) $item['jumlah'];

                $dipesan[$produk->id] = ($dipesan[$produk->id] ?? 0) + $jumlah;

                if ($produk->stok < $dipesan[$produk->id]) {
                    throw ValidationException::withMessages([
                        'items' => 'Stok "'.$produk->nama_produk.'" tidak mencukupi (tersisa '.$produk->stok.').',
                    ]);
                }

                $harga = Setting::hargaUntuk($produk);
                $subtotal = $harga * $jumlah;
                $total += $subtotal;

                $baris[] = [
                    'produk' => $produk,
                    'jumlah' => $jumlah,
                    'harga' => $harga,
                    'subtotal' => $subtotal,
                ];
            }

            if ($baris === []) {
                throw ValidationException::withMessages(['items' => 'Pilih minimal satu produk.']);
            }

            $dibayar = (int) ($data['dibayar'] ?? 0);

            $pesanan = Pesanan::create([
                'nomor_pesanan' => $this->nomorPesananOtomatis(),
                'pelanggan_id' => $data['pelanggan_id'],
                'user_id' => $user->id,
                'tanggal' => $data['tanggal'],
                'jenis_pesanan' => $data['jenis_pesanan'],
                'alamat_pengiriman' => $data['alamat_pengiriman'] ?? null,
                'status' => 'diproses',
                'total' => $total,
                'dibayar' => $dibayar,
                'kembalian' => max(0, $dibayar - $total),
                'catatan' => $data['catatan'] ?? null,
            ]);

            foreach ($baris as $barisItem) {
                $barisItem['produk']->decrement('stok', $barisItem['jumlah']);

                DetailPesanan::create([
                    'pesanan_id' => $pesanan->id,
                    'produk_id' => $barisItem['produk']->id,
                    'jumlah' => $barisItem['jumlah'],
                    'harga_satuan' => $barisItem['harga'],
                    'subtotal' => $barisItem['subtotal'],
                ]);
            }

            $this->catatPemasukan($pesanan, $user->id, $data['tanggal']);

            return $pesanan;
        });

        $pesanan->load(['pelanggan', 'kasir', 'detail.produk', 'transaksi']);

        return $this->created(new PesananResource($pesanan), 'Pesanan '.$pesanan->nomor_pesanan.' berhasil dibuat.');
    }

    /** Ubah status pesanan, termasuk pengembalian stok dan pencatatan pelunasan. */
    public function updateStatus(UpdatePesananStatusRequest $request, Pesanan $pesanan): JsonResponse
    {
        $data = $request->validated();
        $baru = $data['status'];
        $lama = $pesanan->status;
        $user = $request->user();

        if ($baru === $lama && empty($data['catatan_admin'])) {
            return $this->ok(new PesananResource($pesanan->load(['pelanggan', 'kasir', 'detail.produk', 'transaksi'])), 'Status pesanan tidak berubah.');
        }

        DB::transaction(function () use ($pesanan, $baru, $lama, $data, $user) {
            if (! empty($data['catatan_admin'])) {
                $pesanan->update(['catatan_admin' => $data['catatan_admin']]);
            }

            if ($baru === 'selesai') {
                $pesanan->update(['dibayar' => (int) $pesanan->total, 'kembalian' => 0]);

                if (! $pesanan->transaksi) {
                    $this->catatPemasukan($pesanan, $user->id);
                }
            }

            if ($baru === 'dibatalkan' && $lama !== 'dibatalkan') {
                foreach ($pesanan->detail as $detail) {
                    $detail->produk->increment('stok', $detail->jumlah);
                }
                $pesanan->transaksi?->delete();
            }

            if ($lama === 'dibatalkan' && $baru !== 'dibatalkan') {
                foreach ($pesanan->detail as $detail) {
                    if ($detail->produk->stok < $detail->jumlah) {
                        throw ValidationException::withMessages([
                            'status' => 'Stok "'.$detail->produk->nama_produk.'" tidak mencukupi untuk mengaktifkan kembali pesanan.',
                        ]);
                    }
                }

                foreach ($pesanan->detail as $detail) {
                    $detail->produk->decrement('stok', $detail->jumlah);
                }
            }

            $pesanan->update(['status' => $baru]);
        });

        $pesanan->load(['pelanggan', 'kasir', 'detail.produk', 'transaksi']);

        return $this->ok(new PesananResource($pesanan), 'Status pesanan diperbarui menjadi '.$baru.'.');
    }

    public function destroy(Pesanan $pesanan): JsonResponse
    {
        if ($pesanan->status === 'selesai') {
            return $this->error('Pesanan selesai tidak dapat dihapus.', 409);
        }

        DB::transaction(function () use ($pesanan) {
            if ($pesanan->status !== 'dibatalkan') {
                foreach ($pesanan->detail as $detail) {
                    $detail->produk->increment('stok', $detail->jumlah);
                }
            }

            $pesanan->transaksi?->delete();
            $pesanan->delete();
        });

        return $this->ok(null, 'Pesanan berhasil dihapus.');
    }

    /** Daftar pesanan milik pelanggan yang sedang login. */
    public function mine(Request $request): JsonResponse
    {
        $pelanggan = Pelanggan::where('user_id', $request->user()->id)->first();

        if (! $pelanggan) {
            return $this->ok([], 'Akun ini belum terhubung ke data pelanggan.');
        }

        $pesanan = Pesanan::with(['pelanggan', 'detail.produk', 'transaksi'])
            ->where('pelanggan_id', $pelanggan->id)
            ->when($request->string('status')->toString() !== '', fn ($builder) => $builder->where('status', $request->string('status')->toString()))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(min(50, max(1, $request->integer('per_page', 10))));

        return $this->paginated($pesanan, PesananResource::class, 'Pesanan saya.');
    }

    /** Batalkan pesanan sendiri selama masih menunggu konfirmasi. */
    public function cancel(Request $request, Pesanan $pesanan): JsonResponse
    {
        $pelanggan = Pelanggan::where('user_id', $request->user()->id)->first();

        if (! $pelanggan || $pesanan->pelanggan_id !== $pelanggan->id) {
            return $this->error('Pesanan tidak ditemukan.', 404);
        }

        if (! in_array($pesanan->status, ['menunggu', 'menunggu_konfirmasi'], true)) {
            return $this->error('Pesanan hanya dapat dibatalkan selama menunggu konfirmasi.', 409);
        }

        DB::transaction(function () use ($pesanan) {
            foreach ($pesanan->detail as $detail) {
                $detail->produk->increment('stok', $detail->jumlah);
            }

            $pesanan->transaksi?->delete();
            $pesanan->update(['status' => 'dibatalkan']);
        });

        return $this->ok(new PesananResource($pesanan->fresh()->load(['pelanggan', 'detail.produk', 'transaksi'])), 'Pesanan berhasil dibatalkan.');
    }

    protected function catatPemasukan(Pesanan $pesanan, int $userId, ?string $tanggal = null): void
    {
        Transaksi::catatOtomatis([
            'nomor_transaksi' => $this->nomorTransaksiOtomatis(),
            'tanggal' => $tanggal ?? now()->toDateString(),
            'jenis' => 'pemasukan',
            'kategori' => 'Penjualan Gas',
            'nominal' => (int) $pesanan->total,
            'pesanan_id' => $pesanan->id,
            'referensi_id' => 'pesanan:'.$pesanan->id,
            'keterangan' => 'Pesanan '.$pesanan->nomor_pesanan.' ('.$pesanan->jenis_pesanan.')',
            'user_id' => $userId,
        ]);
    }

    protected function nomorPesananOtomatis(): string
    {
        $prefix = 'ORD-'.now()->format('Ymd').'-';
        $terakhir = Pesanan::where('nomor_pesanan', 'like', $prefix.'%')
            ->orderByDesc('nomor_pesanan')
            ->value('nomor_pesanan');
        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }

    protected function nomorTransaksiOtomatis(): string
    {
        $prefix = 'TRX-'.now()->format('Ymd').'-';
        $terakhir = Transaksi::where('nomor_transaksi', 'like', $prefix.'%')
            ->orderByDesc('nomor_transaksi')
            ->value('nomor_transaksi');
        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }
}
