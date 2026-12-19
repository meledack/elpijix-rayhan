@extends('layouts.app')

@push('styles')
<style type="text/tailwindcss">
    .page-header {
        @apply mb-8;
    }
    .page-title {
        @apply text-2xl font-semibold text-slate-900 tracking-tight;
    }
    .page-subtitle {
        @apply text-sm text-slate-500 mt-1;
    }

    /* Kartu stok real-time */
    .stock-card {
        @apply bg-white border border-slate-200 rounded-xl p-6 mb-6;
    }
    .stock-label {
        @apply text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5;
    }
    .stock-value {
        @apply text-3xl font-bold text-slate-900 tabular-nums leading-none;
    }
    .stock-badge {
        @apply inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border;
    }

    /* Katalog produk */
    .produk-grid {
        @apply grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4;
    }
    .produk-card {
        @apply bg-white border border-slate-200 rounded-xl p-5 hover:border-emerald-200 hover:shadow-sm transition-all duration-150;
    }
    .produk-header {
        @apply flex items-start justify-between gap-2 mb-1;
    }
    .produk-nama {
        @apply text-base font-semibold text-slate-900 leading-snug;
    }
    .produk-stok {
        @apply text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border;
    }
    .produk-stok-ada { @apply border-emerald-100 bg-emerald-50 text-emerald-700; }
    .produk-stok-habis { @apply border-red-100 bg-red-50 text-red-700; }
    .produk-kode {
        @apply text-xs text-slate-400 mb-3;
    }
    .produk-harga {
        @apply text-lg font-bold text-emerald-600 tabular-nums mb-4;
    }
    .qty-control {
        @apply flex items-center gap-2;
    }
    .qty-btn {
        @apply w-8 h-8 border border-slate-300 rounded-lg bg-white font-bold text-gray-600 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed;
    }
    .qty-input {
        @apply w-16 text-center border border-slate-300 rounded-lg px-1 py-1.5 text-sm font-mono text-slate-900 disabled:bg-slate-50 disabled:text-slate-400;
    }

    /* Form data pengiriman */
    .form-card {
        @apply bg-white border border-slate-200 rounded-xl p-6 mb-6 space-y-5;
    }
    .form-section-title {
        @apply text-sm font-bold text-slate-700 uppercase tracking-wider mb-3;
    }
    .role-choice {
        @apply grid grid-cols-1 sm:grid-cols-2 gap-3;
    }
    .role-label {
        @apply flex items-center gap-2 p-3 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors duration-150;
    }
    .role-label input {
        @apply w-5 h-5 text-emerald-600 shrink-0;
    }
    .alamat-field {
        @apply w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white text-sm;
    }

    /* Total */
    .total-bar {
        @apply border-t pt-4 flex justify-between items-center;
    }
    .total-label {
        @apply text-sm text-slate-600;
    }
    .total-sub {
        @apply text-xs text-slate-400;
    }
    .total-value {
        @apply text-2xl font-bold text-emerald-600 tabular-nums;
    }

    .btn-pesan {
        @apply w-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-lg font-semibold text-sm transition-colors duration-150 shadow-sm hover:shadow-md;
    }

    .empty-state {
        @apply text-center py-12;
    }
</style>
@endpush

@section('title', '- Pesan Gas')

@section('content')
    <!-- =================== Header Halaman =================== -->
    <div class="page-header">
        <h1 class="page-title">Pesan Gas</h1>
        <p class="page-subtitle">Kami hanya menjual <strong>Tabung Gas Elpiji 3 kg</strong> — bayar tunai (COD) saat pesanan diterima, atau ambil langsung di pangkalan.</p>
    </div>

    <!-- =================== Pesan via WhatsApp =================== -->
    <div class="bg-white border border-emerald-100 rounded-xl p-5 mb-6 shadow-sm">
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
            <div class="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center flex-shrink-0">
                <svg class="w-6 h-6 text-emerald-600" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
            </div>
            <div class="flex-1 min-w-0">
                <p class="text-sm font-bold text-slate-800">Pesan lewat WhatsApp</p>
                <p class="text-xs text-slate-500 mt-0.5">
                    Hubungi <a href="tel:+{{ config('app.wa_pemesanan.nomor') }}" class="font-semibold text-emerald-700 hover:underline">{{ config('app.wa_pemesanan.tampil') }}</a>
                    — pesanan juga bisa dibuat langsung lewat chat.
                </p>
            </div>
            <a href="https://wa.me/{{ config('app.wa_pemesanan.nomor') }}?text={{ rawurlencode(config('app.wa_pemesanan.teks')) }}"
               target="_blank" rel="noopener"
               class="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors shadow-sm shrink-0">
                Chat WhatsApp
            </a>
        </div>
    </div>

    <!-- =================== Kartu Stok Real-Time =================== -->
    <div class="stock-card">
        <div>
            <p class="stock-label">Stok Tabung Gas 3 kg</p>
            <p class="stock-value">{{ number_format($stokGas3kg, 0, ',', '.') }} <span class="text-sm font-medium text-slate-400">tabung tersedia</span></p>
            <span class="stock-badge
                {{ $stokGas3kg > $stokMinimal3kg ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-amber-100 bg-amber-50 text-amber-700' }}">
                {{ $stokGas3kg > $stokMinimal3kg ? '● Aman' : '● Menipis' }}
            </span>
        </div>
        <p class="text-xs text-slate-400 mt-3">Batas minimal {{ number_format($stokMinimal3kg, 0, ',', '.') }} tabung · stok diperbarui setiap kali stok masuk dikonfirmasi.</p>
    </div>

    <!-- =================== Lokasi Pangkalan =================== -->
    <div class="bg-white border border-slate-200 rounded-xl overflow-hidden mb-6 shadow-sm">
        <div class="grid grid-cols-1 lg:grid-cols-5">
            <div class="lg:col-span-3 p-3 order-2 lg:order-1">
                <x-peta
                    :lat="$lokasi['latitude']"
                    :lng="$lokasi['longitude']"
                    :nama="$lokasi['nama']"
                    :alamat="$lokasi['alamat']"
                    height="220px"
                    :zoom="15" />
            </div>
            <div class="lg:col-span-2 p-5 order-1 lg:order-2 flex flex-col justify-center">
                <p class="text-[10px] font-bold uppercase tracking-[.14em] text-emerald-600 mb-1">Lokasi Pangkalan</p>
                <h3 class="text-base font-bold text-slate-900 leading-snug">{{ $lokasi['nama'] }}</h3>
                <p class="text-xs text-slate-500 mt-1 leading-relaxed">{{ $lokasi['alamat'] }}</p>
                <p class="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
                    <x-icon name="clock" class="w-3.5 h-3.5 text-slate-400" />
                    {{ $lokasi['jam'] }}
                </p>
                <div class="flex flex-wrap gap-2 mt-4">
                    <a href="https://www.google.com/maps/dir/?api=1&destination={{ $lokasi['latitude'] }},{{ $lokasi['longitude'] }}"
                       target="_blank" rel="noopener"
                       class="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition">
                        <x-icon name="navigation" class="w-3.5 h-3.5" /> Buka Rute
                    </a>
                    <a href="{{ route('lokasi.index') }}"
                       class="inline-flex items-center gap-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold px-3 py-2 rounded-lg transition">
                        <x-icon name="map-pin" class="w-3.5 h-3.5" /> Detail Lokasi
                    </a>
                </div>
            </div>
        </div>
    </div>

    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6 bg-red-50 border border-red-100">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif
    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-6 bg-emerald-50 border border-emerald-100">{{ session('sukses') }}</div>
    @endif

    <form method="POST" action="{{ route('pesan.store') }}" id="formPesan" class="space-y-6">
        @csrf

        <!-- =================== Katalog Produk =================== -->
        <div class="form-card">
            <div class="flex items-center justify-between mb-4">
                <h3 class="form-section-title">Produk Tersedia</h3>
                <span class="text-xs font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100">
                    Harga aktif Tabung Gas 3 kg: <span class="font-mono">Rp {{ number_format($hargaGas, 0, ',', '.') }}</span>
                </span>
            </div>
            <div class="produk-grid">
                @foreach ($produks as $prd)
                    <div class="produk-card {{ $prd->stok < 1 ? 'opacity-50 grayscale' : '' }}" data-produk
                         data-id="{{ $prd->id }}" data-harga="{{ $prd->isDijual() ? $hargaGas : $prd->harga_jual }}" data-stok="{{ $prd->stok }}"
                         data-nama="{{ $prd->nama_produk }}">
                        <div class="produk-header">
                            <p class="produk-nama">{{ $prd->nama_produk }}</p>
                            <span class="produk-stok {{ $prd->stok > 0 ? 'produk-stok-ada' : 'produk-stok-habis' }}">
                                {{ $prd->stok > 0 ? 'Stok '.$prd->stok : 'Habis' }}
                            </span>
                        </div>
                        <p class="produk-kode">{{ $prd->kode_produk }}</p>
                        <div class="flex items-center justify-between gap-3">
                            <p class="produk-harga text-xl sm:text-2xl whitespace-nowrap">Rp {{ number_format($prd->isDijual() ? $hargaGas : $prd->harga_jual, 0, ',', '.') }}</p>
                            <img src="{{ asset('images/gas-3kg.jpg') }}" alt="Tabung Gas Elpiji 3 kg"
                                 class="w-24 sm:w-28 h-24 sm:h-28 object-cover rounded-xl shadow-md shrink-0" width="112" height="112">
                        </div>
                        <div class="qty-control">
                            <button type="button" class="qty-btn kurang" {{ $prd->stok < 1 ? 'disabled' : '' }}>−</button>
                            <input type="number" class="qty-input jumlah" min="0" max="{{ $prd->stok }}" value="0" {{ $prd->stok < 1 ? 'disabled' : '' }}>
                            <button type="button" class="qty-btn tambah" {{ $prd->stok < 1 ? 'disabled' : '' }}>+</button>
                        </div>
                    </div>
                @endforeach
            </div>
        </div>

        <!-- =================== Data Pengiriman =================== -->
        <div class="form-card">
            <h3 class="form-section-title">Data Pengiriman</h3>

            <div>
                <label class="block text-sm font-medium text-slate-700 mb-2">Jenis Pesanan</label>
                <div class="role-choice">
                    <label class="role-label {{ old('jenis_pesanan', 'antar') === 'antar' ? 'border-emerald-300 bg-emerald-50' : '' }}">
                        <input name="jenis_pesanan" type="radio" value="antar" {{ old('jenis_pesanan', 'antar') === 'antar' ? 'checked' : '' }}>
                        <span class="font-medium text-slate-800">Antar ke Rumah</span>
                        <span class="text-[10px] text-emerald-600 font-semibold ml-auto">COD</span>
                    </label>
                    <label class="role-label {{ old('jenis_pesanan') === 'ambil' ? 'border-emerald-300 bg-emerald-50' : '' }}">
                        <input name="jenis_pesanan" type="radio" value="ambil" {{ old('jenis_pesanan') === 'ambil' ? 'checked' : '' }}>
                        <span class="font-medium text-slate-800">Ambil di Tempat</span>
                    </label>
                </div>
            </div>

            <div id="alamatPengiriman" class="{{ old('jenis_pesanan') === 'ambil' ? 'hidden' : '' }}">
                <label class="block text-sm font-medium text-slate-700 mb-1">Alamat Pengiriman</label>
                <input name="alamat_pengiriman" type="text" value="{{ old('alamat_pengiriman', $pelanggan->alamat) }}" class="alamat-field" placeholder="Contoh: Jl. Melati No. 10, Rayhan">
            </div>

            <div>
                <label class="block text-sm font-medium text-slate-700 mb-1">Catatan (opsional)</label>
                <textarea name="catatan" rows="2" class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white text-sm" placeholder="Catatan tambahan untuk petugas">{{ old('catatan') }}</textarea>
            </div>
        </div>

        <!-- =================== Total & Tombol =================== -->
        <div class="total-bar">
            <div>
                <p class="total-label">Total Belanja</p>
                <p class="total-sub">Dibayar tunai saat pesanan diterima (COD)</p>
            </div>
            <p id="totalDisplay" class="total-value">Rp 0</p>
        </div>

        <div class="flex justify-end">
            <button type="submit" class="btn-pesan">
                🛒 Buat Pesanan
            </button>
        </div>
    </form>

    <!-- =================== Kosong State =================== -->
    <div class="empty-state hidden" id="emptyState">
        <p class="text-slate-400 text-sm">Stok Tabung Gas 3 kg sedang kosong. Silakan coba lagi nanti.</p>
    </div>

<script>
const rupiah = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

function kartu(el) { return el.closest('[data-produk]'); }

function updateTotal() {
    let total = 0;
    document.querySelectorAll('[data-produk]').forEach(k => {
        const harga = parseInt(k.dataset.harga) || 0;
        const qty = parseInt(k.querySelector('.jumlah').value) || 0;
        total += harga * qty;
    });
    document.getElementById('totalDisplay').textContent = rupiah(total);
}

document.querySelectorAll('[data-produk]').forEach(k => {
    const input = k.querySelector('.jumlah');
    const max = parseInt(k.dataset.stok) || 0;

    k.querySelector('.tambah')?.addEventListener('click', () => {
        input.value = Math.min(max, (parseInt(input.value) || 0) + 1);
        updateTotal();
    });
    k.querySelector('.kurang')?.addEventListener('click', () => {
        input.value = Math.max(0, (parseInt(input.value) || 0) - 1);
        updateTotal();
    });
    input.addEventListener('input', () => {
        if (parseInt(input.value) > max) input.value = max;
        if (parseInt(input.value) < 0) input.value = 0;
        updateTotal();
    });
});

document.querySelectorAll('input[name="jenis_pesanan"]').forEach(r => r.addEventListener('change', () => {
    document.getElementById('alamatPengiriman').classList.toggle('hidden', r.value !== 'antar' || !r.checked);
}));

// Masukkan hanya produk dengan jumlah > 0 ke dalam form
document.getElementById('formPesan').addEventListener('submit', function (e) {
    document.querySelectorAll('.input-ghost')?.forEach(el => el.remove());

    let terpilih = 0;
    document.querySelectorAll('[data-produk]').forEach(k => {
        const qty = parseInt(k.querySelector('.jumlah').value) || 0;
        if (qty < 1) return;

        terpilih++;
        const id = document.createElement('input');
        id.type = 'hidden'; id.name = 'id_produk[]'; id.value = k.dataset.id;
        id.className = 'input-ghost';
        this.appendChild(id);

        const jml = document.createElement('input');
        jml.type = 'hidden'; jml.name = 'jumlah[]'; jml.value = qty;
        jml.className = 'input-ghost';
        this.appendChild(jml);
    });

    if (terpilih === 0) {
        e.preventDefault();
        alert('Pilih minimal satu produk dengan jumlah lebih dari 0.');
    }
});

updateTotal();

// Tampilkan kosong state bila stok habis
const semuaHabis = Array.from(document.querySelectorAll('[data-produk]')).every(k => {
    return parseInt(k.dataset.stok || 0) < 1;
});
if (semuaHabis && document.querySelectorAll('[data-produk]').length > 0) {
    document.getElementById('emptyState')?.classList.remove('hidden');
    document.getElementById('formPesan')?.classList.add('hidden');
}
</script>
@endsection
