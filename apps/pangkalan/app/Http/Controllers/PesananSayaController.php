<?php

namespace App\Http\Controllers;

use App\Models\DetailPesanan;
use App\Models\Pelanggan;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class PesananSayaController extends Controller
{
    /** Katalog produk + form pemesanan mandiri pelanggan. */
    public function index(): View
    {
        $pelanggan = $this->pelanggan();

        // Stok real-time Tabung Gas 3 kg (untuk kartu stok di halaman pesan)
        $stokGas3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->sum('stok');
        $stokMinimal3kg = (int) Produk::where('nama_produk', 'like', '%3 kg%')
            ->where('is_aktif', true)
            ->min('stok_minimal');

        return view('pesanan_saya.index', [
            'pelanggan' => $pelanggan,
            // Yang dijual hanya Tabung Gas Elpiji 3 kg.
            'produks' => Produk::where('is_aktif', true)->dijual()->orderBy('nama_produk')->get(),
            // Harga aktif dari pengaturan admin (tabel settings), bukan teks statis.
            'hargaGas' => Setting::hargaGas3kg(),
            'tanggal' => now()->toDateString(),
            'stokGas3kg' => $stokGas3kg,
            'stokMinimal3kg' => $stokMinimal3kg,
            'lokasi' => Setting::lokasi(),
        ]);
    }

    /** Simpan pesanan mandiri (status menunggu, pembayaran COD saat selesai). */
    public function store(Request $request): RedirectResponse
    {
        $pelanggan = $this->pelanggan();

        $validator = Validator::make($request->all(), [
            'jenis_pesanan' => ['required', 'in:antar,ambil'],
            'alamat_pengiriman' => ['required_if:jenis_pesanan,antar', 'nullable', 'string', 'max:500'],
            'id_produk' => ['required', 'array', 'min:1'],
            'id_produk.*' => ['integer', 'exists:produk,id'],
            'jumlah.*' => ['required', 'integer', 'min:0'],
            'catatan' => ['nullable', 'string', 'max:500'],
        ]);

        if ($validator->fails()) {
            throw ValidationException::withMessages($validator->errors()->toArray());
        }

        $data = $validator->validated();

        DB::beginTransaction();

        try {
            $total = 0;
            $baris = [];

            foreach ($data['id_produk'] as $indeks => $idProduk) {
                $produk = Produk::lockForUpdate()->find($idProduk);
                $jumlah = (int) ($data['jumlah'][$indeks] ?? 0);

                if ($jumlah < 1) {
                    continue;
                }

                if (! $produk->isDijual()) {
                    throw ValidationException::withMessages([
                        'id_produk' => 'Hanya Tabung Gas Elpiji 3 kg yang dijual — "'.$produk->nama_produk.'" tidak dapat dipesan.',
                    ]);
                }

                if ($produk->stok < $jumlah) {
                    throw ValidationException::withMessages([
                        'jumlah.*' => 'Stok "'.$produk->nama_produk.'" tidak mencukupi (tersisa '.$produk->stok.').',
                    ]);
                }

                // Harga mengikuti pengaturan harga aktif dari admin (tabel settings).
                $harga = Setting::hargaUntuk($produk);
                $subtotal = $harga * $jumlah;
                $total += $subtotal;

                $baris[] = ['produk' => $produk, 'jumlah' => $jumlah, 'subtotal' => $subtotal, 'harga' => $harga];
            }

            if (count($baris) === 0) {
                throw ValidationException::withMessages([
                    'id_produk' => 'Pilih minimal satu produk dengan jumlah lebih dari 0.',
                ]);
            }

            $pesanan = Pesanan::create([
                'nomor_pesanan' => $this->nomorOtomatis(),
                'pelanggan_id' => $pelanggan->id,
                'user_id' => $request->user()->id,
                'tanggal' => now()->toDateString(),
                'jenis_pesanan' => $data['jenis_pesanan'],
                'alamat_pengiriman' => $data['alamat_pengiriman'] ?? $pelanggan->alamat,
                'status' => 'menunggu_konfirmasi',
                'total' => $total,
                'dibayar' => 0, // COD: bayar saat pesanan selesai
                'kembalian' => 0,
                'catatan' => $data['catatan'] ?? null,
            ]);

            foreach ($baris as $b) {
                $b['produk']->decrement('stok', $b['jumlah']);

                DetailPesanan::create([
                    'pesanan_id' => $pesanan->id,
                    'produk_id' => $b['produk']->id,
                    'jumlah' => $b['jumlah'],
                    'harga_satuan' => $b['harga'],
                    'subtotal' => $b['subtotal'],
                ]);
            }

            DB::commit();

            return redirect()->route('pesanan.saya.show', $pesanan)
                ->with('sukses', 'Pesanan '.$pesanan->nomor_pesanan.' berhasil dibuat. Total Rp '.number_format($total, 0, ',', '.').' — bayar tunai saat pesanan diterima.');
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }
    }

    /** Riwayat pesanan milik pelanggan yang sedang login. */
    public function riwayat(Request $request): View
    {
        $q = $request->string('q')->toString();

        $pesanans = Pesanan::with(['detail.produk'])
            ->whereHas('pelanggan', fn ($x) => $x->where('user_id', $request->user()->id))
            ->when($q !== '', fn ($query) => $query->where('nomor_pesanan', 'like', "%{$q}%"))
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->paginate(10)
            ->withQueryString();

        return view('pesanan_saya.riwayat', compact('pesanans', 'q'));
    }

    /** Detail pesanan (hanya milik sendiri). */
    public function show(Request $request, Pesanan $pesanan): View
    {
        abort_unless($this->owns($request, $pesanan), 403);

        $pesanan->load(['pelanggan', 'detail.produk', 'transaksi']);

        return view('pesanan_saya.show', compact('pesanan'));
    }

    /** Struk pembayaran milik pelanggan sendiri (siap cetak 80 mm). */
    public function struk(Request $request, Pesanan $pesanan): View
    {
        abort_unless($this->owns($request, $pesanan), 403);

        $pesanan->load(['pelanggan', 'detail.produk', 'transaksi', 'kasir']);

        return view('pesanan.struk', [
            'pesanan' => $pesanan,
            'kembaliUrl' => route('pesanan.saya.show', $pesanan),
        ]);
    }

    /** Batalkan pesanan selama masih berstatus menunggu; stok dikembalikan. */
    public function batalkan(Request $request, Pesanan $pesanan): RedirectResponse
    {
        abort_unless($this->owns($request, $pesanan), 403);

        if ($pesanan->status !== 'menunggu_konfirmasi') {
            return back()->with('gagal', 'Pesanan yang sudah diproses petugas tidak dapat dibatalkan. Hubungi penjual.');
        }

        DB::beginTransaction();

        try {
            foreach ($pesanan->detail as $d) {
                $d->produk->increment('stok', $d->jumlah);
            }

            $pesanan->transaksi?->delete();
            $pesanan->update(['status' => 'dibatalkan']);

            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }

        return redirect()->route('pesanan.saya.index')->with('sukses', 'Pesanan '.$pesanan->nomor_pesanan.' dibatalkan dan stok dikembalikan.');
    }

    /** Data pelanggan milik user login (buat otomatis bila belum ada). */
    private function pelanggan(): Pelanggan
    {
        $pelanggan = Pelanggan::where('user_id', auth()->id())->first();

        if (! $pelanggan) {
            $user = auth()->user();

            $pelanggan = Pelanggan::create([
                'user_id' => $user->id,
                'kode_pelanggan' => Pelanggan::kodeBaru(),
                'nama' => $user->name,
                'telepon' => $user->telepon,
                'alamat' => $user->alamat,
                'saldo' => 0,
                'status' => 'aktif',
            ]);
        }

        return $pelanggan;
    }

    private function owns(Request $request, Pesanan $pesanan): bool
    {
        return $pesanan->pelanggan !== null
            && $pesanan->pelanggan->user_id === $request->user()->id;
    }

    private function nomorOtomatis(): string
    {
        $prefix = 'ORD-'.now()->format('Ymd').'-';

        $terakhir = Pesanan::where('nomor_pesanan', 'like', $prefix.'%')
            ->orderByDesc('nomor_pesanan')
            ->value('nomor_pesanan');

        $urut = $terakhir ? ((int) substr($terakhir, -4)) + 1 : 1;

        return $prefix.str_pad((string) $urut, 4, '0', STR_PAD_LEFT);
    }
}
