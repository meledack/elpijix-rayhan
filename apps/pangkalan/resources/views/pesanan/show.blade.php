@extends('layouts.app')

@section('title', '- Detail Pesanan')

@section('content')
<div class="max-w-4xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Detail Pesanan</h2>
            <p class="text-sm text-gray-500">{{ $pesanan->nomor_pesanan }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
            <a href="{{ route('pesanan.struk', $pesanan) }}" target="_blank" rel="noopener"
               class="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                🖨️ Cetak Struk
            </a>
            <a href="{{ route('pesanan.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
        </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">No. Pesanan</p>
            <p class="text-lg font-bold text-gray-900">{{ $pesanan->nomor_pesanan }}</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">Tanggal</p>
            <p class="text-lg font-bold text-gray-900">{{ \Carbon\Carbon::parse($pesanan->tanggal)->format('d M Y') }}</p>
        </div>
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <p class="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-2">Total</p>
            <p class="text-lg font-bold text-gray-900">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</p>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-bold text-gray-800">Pelanggan</h3>
                <span class="inline-flex px-2.5 py-0.5 rounded text-xs font-semibold
                    {{ $pesanan->pelanggan->status === 'aktif' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700' }}">
                    {{ ucfirst($pesanan->pelanggan->status) }}
                </span>
            </div>
            <table class="w-full text-sm">
                <tr><td class="w-1/3 py-2 text-gray-600">Nama</td><td class="py-2 font-medium text-gray-800">{{ $pesanan->pelanggan->nama }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Kode</td><td class="py-2 font-medium text-gray-800">{{ $pesanan->pelanggan->kode_pelanggan }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Telepon</td><td class="py-2 font-medium text-gray-800">{{ $pesanan->pelanggan->telepon }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Alamat</td><td class="py-2 font-medium text-gray-800 max-w-xs break-words">{{ $pesanan->pelanggan->alamat }}</td></tr>
            </table>
            @if ($pesanan->jenis_pesanan === 'antar')
                <div class="mt-4 p-3 bg-blue-50 rounded border border-blue-100">
                    <p class="text-sm text-blue-800 font-medium mb-1">📍 Alamat Pengiriman</p>
                    <p class="text-sm text-blue-700">{{ $pesanan->alamat_pengiriman }}</p>
                </div>
            @endif
        </div>

        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-bold text-gray-800">Rincian Pembayaran</h3>
            </div>
            <table class="w-full text-sm divide-y">
                <tr><td class="w-1/2 py-2 text-gray-600">Total Belanja</td><td class="py-2 text-right font-medium text-gray-800">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</td></tr>
                <tr><td class="w-1/2 py-2 text-gray-600">Dibayar</td><td class="py-2 text-right font-medium text-gray-800">Rp {{ number_format($pesanan->dibayar, 0, ',', '.') }}</td></tr>
                <tr><td class="w-1/2 py-2 text-gray-600">Kembalian</td><td class="py-2 text-right font-medium text-gray-800">Rp {{ number_format($pesanan->kembalian, 0, ',', '.') }}</td></tr>
                <tr><td class="w-1/2 py-2 text-gray-600">Sisa Tagihan</td><td class="py-2 text-right font-medium text-gray-800 {{ $pesanan->sisaTagihan() > 0 ? 'text-red-600' : 'text-emerald-600' }}">Rp {{ number_format($pesanan->sisaTagihan(), 0, ',', '.') }}</td></tr>
            </table>
            @if ($pesanan->catatan)
                <div class="mt-4 p-3 bg-gray-50 rounded border border-gray-100">
                    <p class="text-sm text-gray-600 font-medium mb-1">Catatan</p>
                    <p class="text-sm text-gray-700">{{ $pesanan->catatan }}</p>
                </div>
            @endif
        </div>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 mt-6">
        <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-bold text-gray-800">Barang dalam Pesanan</h3>
            <span class="inline-flex px-2 py-0.5 rounded text-xs font-semibold
                @switch($pesanan->status)
                    @case('selesai') bg-green-100 text-green-700 @break
                    @case('diproses') bg-blue-100 text-blue-700 @break
                    @case('dalam_perjalanan') bg-indigo-100 text-indigo-700 @break
                    @case('menunggu_konfirmasi') bg-yellow-100 text-yellow-700 @break
                    @case('dibatalkan') bg-red-100 text-red-700 @break
                    @default bg-gray-100 text-gray-700 @endswitch
            ">
                {{ \App\Models\Pesanan::LABEL_STATUS[$pesanan->status] ?? ucfirst($pesanan->status) }}
            </span>
        </div>
        <table class="w-full text-left text-sm divide-y">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600">Produk</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-center">Jumlah</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-right">Harga Satuan</th>
                    <th class="px-4 py-3 text-sm font-semibold text-gray-600 text-right">Subtotal</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($pesanan->detail as $d)
                    <tr>
                        <td class="px-4 py-3 text-gray-700">{{ $d->produk->nama_produk }}</td>
                        <td class="px-4 py-3 text-center font-mono text-gray-800">{{ $d->jumlah }}</td>
                        <td class="px-4 py-3 text-right font-mono text-gray-700">Rp {{ number_format($d->harga_satuan, 0, ',', '.') }}</td>
                        <td class="px-4 py-3 text-right font-mono font-bold text-gray-900">Rp {{ number_format($d->subtotal, 0, ',', '.') }}</td>
                    </tr>
                @endforeach
            </tbody>
            <tfoot>
                <tr>
                    <td colspan="3" class="px-4 py-3 text-right font-bold text-gray-800">Total</td>
                    <td class="px-4 py-3 text-right font-bold text-emerald-600 text-lg">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</td>
                </tr>
            </tfoot>
        </table>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 mt-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
                <div class="flex items-center gap-2 mb-1">
                    <h3 class="text-lg font-bold text-gray-800">Pesan Konfirmasi WhatsApp</h3>
                    <span class="text-[10px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">AI</span>
                </div>
                <p class="text-xs text-gray-500">Groq · key khusus pesanan. Buat pesan siap kirim ke pelanggan.</p>
            </div>
            <button type="button" id="btn-pesan-ai"
                class="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                ✨ Buat Pesan
            </button>
        </div>
        <div id="hasil-pesan-ai" class="hidden mt-4 rounded-xl bg-gray-50 border border-gray-100 p-4">
            <div class="flex justify-end mb-2">
                <button type="button" id="copy-pesan-ai" class="text-xs font-semibold text-emerald-700 hover:text-emerald-900">Salin pesan</button>
            </div>
            <p id="teks-pesan-ai" class="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap"></p>
        </div>
    </div>

    @if ($pesanan->transaksi)
        <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 mt-6">
            <h3 class="text-lg font-bold text-gray-800 mb-3">Transaksi Pembukuan</h3>
            <table class="w-full text-sm divide-y">
                <tr><td class="w-1/3 py-2 text-gray-600">No. Transaksi</td><td class="py-2 font-medium text-gray-800">{{ $pesanan->transaksi->nomor_transaksi }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Kategori</td><td class="py-2 font-medium text-gray-800">{{ $pesanan->transaksi->kategori }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Nominal</td><td class="py-2 font-medium text-gray-800">Rp {{ number_format($pesanan->transaksi->nominal, 0, ',', '.') }}</td></tr>
                <tr><td class="w-1/3 py-2 text-gray-600">Dicatat oleh</td><td class="py-2 font-medium text-gray-800">{{ optional($pesanan->transaksi->kasir)->name }}</td></tr>
            </table>
        </div>
    @endif
</div>
@endsection

@push('scripts')
<script>
document.getElementById('btn-pesan-ai')?.addEventListener('click', async function () {
    const button = this;
    const box = document.getElementById('hasil-pesan-ai');
    const text = document.getElementById('teks-pesan-ai');

    GasAI.setBusy(button, true, 'Menulis pesan…');
    box.classList.add('hidden');

    try {
        const data = await GasAI.post('{{ route('ai.pesan-pesanan', $pesanan) }}');
        text.innerHTML = GasAI.format(data.text);
        box.classList.remove('hidden');
        GasAI.toast('Pesan konfirmasi siap.');
    } catch (error) {
        GasAI.toast(error.message, 'error');
    } finally {
        GasAI.setBusy(button, false);
    }
});

document.getElementById('copy-pesan-ai')?.addEventListener('click', () => {
    const text = document.getElementById('teks-pesan-ai')?.textContent || '';
    GasAI.copy(text);
});
</script>
@endpush
