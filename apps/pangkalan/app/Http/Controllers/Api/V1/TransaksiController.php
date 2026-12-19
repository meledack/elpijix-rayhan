<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\Transaksi\StoreTransaksiRequest;
use App\Http\Resources\TransaksiResource;
use App\Models\Transaksi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TransaksiController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $q = $request->string('q')->toString();
        $jenis = $request->string('jenis')->toString();
        $dari = $request->date('dari')?->toDateString() ?? now()->startOfMonth()->toDateString();
        $sampai = $request->date('sampai')?->toDateString() ?? now()->toDateString();

        $query = Transaksi::with(['kasir', 'pesanan.pelanggan'])
            ->when($q !== '', fn ($builder) => $builder->where(function ($sub) use ($q) {
                $sub->where('nomor_transaksi', 'like', "%{$q}%")
                    ->orWhere('kategori', 'like', "%{$q}%")
                    ->orWhere('keterangan', 'like', "%{$q}%");
            }))
            ->when($jenis !== '', fn ($builder) => $builder->where('jenis', $jenis))
            ->whereBetween('tanggal', [$dari, $sampai])
            ->orderByDesc('tanggal')
            ->orderByDesc('id');

        $ringkasan = [
            'pemasukan' => (int) (clone $query)->where('jenis', 'pemasukan')->sum('nominal'),
            'pengeluaran' => (int) (clone $query)->where('jenis', 'pengeluaran')->sum('nominal'),
        ];
        $ringkasan['saldo'] = $ringkasan['pemasukan'] - $ringkasan['pengeluaran'];

        $transaksi = $query->paginate(min(100, max(1, $request->integer('per_page', 15))));

        return $this->paginated($transaksi, TransaksiResource::class, 'Daftar transaksi.', [
            'ringkasan' => $ringkasan,
            'periode' => ['dari' => $dari, 'sampai' => $sampai],
        ]);
    }

    public function show(Transaksi $transaksi): JsonResponse
    {
        $transaksi->load(['kasir', 'pesanan.pelanggan']);

        return $this->ok(new TransaksiResource($transaksi), 'Detail transaksi.');
    }

    public function store(StoreTransaksiRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['nomor_transaksi'] = $data['nomor_transaksi'] ?? $this->nomorOtomatis();
        $data['user_id'] = $request->user()->id;

        $transaksi = Transaksi::create($data);

        return $this->created(new TransaksiResource($transaksi->load('kasir')), 'Transaksi berhasil dicatat.');
    }

    public function destroy(Transaksi $transaksi): JsonResponse
    {
        if ($transaksi->isOtomatis()) {
            return $this->error('Transaksi otomatis tidak dapat dihapus manual.', 409);
        }

        $transaksi->delete();

        return $this->ok(null, 'Transaksi berhasil dihapus.');
    }

    /** Ringkasan keuangan untuk rentang tanggal tertentu. */
    public function ringkasan(Request $request): JsonResponse
    {
        $dari = $request->date('dari')?->toDateString() ?? now()->startOfMonth()->toDateString();
        $sampai = $request->date('sampai')?->toDateString() ?? now()->toDateString();

        $dasar = Transaksi::whereBetween('tanggal', [$dari, $sampai]);
        $pemasukan = (int) (clone $dasar)->where('jenis', 'pemasukan')->sum('nominal');
        $pengeluaran = (int) (clone $dasar)->where('jenis', 'pengeluaran')->sum('nominal');

        $perKategori = Transaksi::select('kategori', 'jenis', DB::raw('SUM(nominal) as total'))
            ->whereBetween('tanggal', [$dari, $sampai])
            ->groupBy('kategori', 'jenis')
            ->orderBy('jenis')
            ->orderBy('kategori')
            ->get();

        $perHari = Transaksi::select('tanggal', 'jenis', DB::raw('SUM(nominal) as total'))
            ->whereBetween('tanggal', [$dari, $sampai])
            ->groupBy('tanggal', 'jenis')
            ->orderBy('tanggal')
            ->get();

        return $this->ok([
            'periode' => ['dari' => $dari, 'sampai' => $sampai],
            'pemasukan' => $pemasukan,
            'pengeluaran' => $pengeluaran,
            'laba' => $pemasukan - $pengeluaran,
            'jumlah_transaksi' => (int) (clone $dasar)->count(),
            'per_kategori' => $perKategori,
            'per_hari' => $perHari,
        ], 'Ringkasan keuangan.');
    }

    protected function nomorOtomatis(): string
    {
        $prefix = 'TRX-'.now()->format('Ymd').'-';
        $terakhir = Transaksi::where('nomor_transaksi', 'like', $prefix.'%')
            ->orderByDesc('nomor_transaksi')
            ->value('nomor_transaksi');
        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }
}
