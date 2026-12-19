@extends('layouts.app')

@section('title', '- Pengaturan Harga')

@section('content')
<div class="max-w-3xl mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">Pengaturan Harga Gas</h2>
            <p class="text-sm text-gray-500">Atur harga jual Tabung Gas Elpiji 3 kg — perubahan langsung berlaku untuk halaman <strong>Pesan Gas</strong> pelanggan dan pesanan baru.</p>
        </div>
        <a href="{{ route('produk.index') }}" class="text-sm text-accent hover:underline font-medium">← Kembali ke Produk & Stok</a>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6" id="flash-sukses">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-6">{{ session('gagal') }}</div>
    @endif
    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="flex items-center gap-3 mb-5">
            <div class="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-xl">💵</div>
            <div>
                <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider">Harga Jual Aktif</h3>
                <p class="text-xs text-gray-500">Tersimpan di tabel <code class="bg-gray-100 px-1 rounded">settings</code> (<code class="bg-gray-100 px-1 rounded">harga_gas_3kg</code>)</p>
            </div>
        </div>

        <form method="POST" action="{{ route('pengaturan.harga.update') }}" class="space-y-5">
            @csrf

            <div>
                <label for="harga_gas_3kg" class="block text-sm font-medium text-gray-700 mb-1">Harga Tabung Gas 3 kg</label>
                <div class="relative">
                    <span class="absolute inset-y-0 left-0 flex items-center px-3 text-sm font-semibold text-gray-500 bg-gray-50 border border-r-0 border-gray-300 rounded-l-lg">Rp</span>
                    <input type="number" name="harga_gas_3kg" id="harga_gas_3kg"
                           value="{{ old('harga_gas_3kg', $hargaGas3kg) }}"
                           min="0" step="100" required
                           class="w-full pl-12 pr-4 py-2.5 border border-gray-300 rounded-lg rounded-l-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-lg font-mono font-semibold text-gray-800 bg-white"
                           placeholder="23000">
                    <p class="text-xs text-gray-400 mt-1.5">Masukkan angka saja (tanpa titik). Contoh: <strong>23000</strong> = Rp 23.000.</p>
                </div>
            </div>

            <!-- Pratinjau langsung -->
            <div class="bg-emerald-50 border border-emerald-100 rounded-lg p-4">
                <p class="text-xs font-bold uppercase tracking-wide text-emerald-700 mb-1">Pratinjau untuk pelanggan</p>
                <p class="text-sm text-emerald-900">
                    Tabung Gas 3 kg — <strong id="previewHarga" class="font-mono">Rp {{ number_format($hargaGas3kg, 0, ',', '.') }}</strong> per tabung
                </p>
                <p class="text-xs text-emerald-700 mt-1">Total di halaman Pesan Gas = jumlah tabung × harga aktif ini.</p>
            </div>

            <div class="flex justify-end">
                <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-lg font-semibold text-sm transition shadow-md">
                    💾 Simpan Harga
                </button>
            </div>
        </form>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="flex items-center gap-3 mb-3">
            <div class="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-xl">💾</div>
            <div>
                <h4 class="text-sm font-bold text-gray-700">Backup Database</h4>
                <p class="text-xs text-gray-500">Salinan satu klik seluruh data pangkalan (pelanggan, pesanan, stok, pembukuan).</p>
            </div>
        </div>
        <p class="text-xs text-gray-500 mb-4">Menghasilkan berkas <code class="bg-gray-100 px-1 rounded">backup-gas_rayhan-TANGGAL.sql</code> yang bisa dipulihkan kapan saja lewat phpMyAdmin. Disarankan dilakukan <strong>sebelum demo, akhir bulan, atau perubahan besar</strong>.</p>
        <a href="{{ route('backup.database') }}" class="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-semibold text-sm transition shadow-md">
            ⬇️ Unduh Backup (.sql)
        </a>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
        <h4 class="text-sm font-bold text-gray-700 mb-2">Cara kerja</h4>
        <ul class="text-sm text-gray-600 space-y-1.5 list-disc list-inside">
            <li>Harga disimpan pada tabel <code class="bg-gray-100 px-1 rounded">settings</code> dengan kunci <code class="bg-gray-100 px-1 rounded">harga_gas_3kg</code>.</li>
            <li>Saat disimpan, harga jual produk <strong>Tabung Gas 3 kg</strong> pada tabel <code class="bg-gray-100 px-1 rounded">produk</code> ikut disinkronkan (staf, pembukuan, laporan).</li>
            <li>Form <strong>Pesan Gas</strong> membaca harga langsung dari database — total otomatis menyesuaikan jumlah tabung.</li>
            <li>Pesanan yang sudah dibuat tidak berubah (harga terkunci di rincian pesanan).</li>
        </ul>
    </div>
</div>

<script>
    // Pratinjau harga langsung saat admin mengetik
    (function () {
        const input = document.getElementById('harga_gas_3kg');
        const preview = document.getElementById('previewHarga');
        if (!input || !preview) return;
        input.addEventListener('input', function () {
            const v = parseInt(this.value, 10) || 0;
            preview.textContent = 'Rp ' + v.toLocaleString('id-ID');
        });
    })();
</script>
@endsection
