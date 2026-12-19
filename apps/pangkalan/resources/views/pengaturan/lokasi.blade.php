@extends('layouts.app')

@section('title', '- Lokasi & Kontak')

@section('content')
<div class="max-w-6xl mx-auto">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
            <p class="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-600 mb-1">Administrator</p>
            <h2 class="text-2xl font-extrabold text-slate-900 tracking-tight">Lokasi &amp; Kontak Pangkalan</h2>
            <p class="text-sm text-slate-500 mt-1">Tentukan titik peta, alamat, jam buka, dan nomor WhatsApp yang tampil ke pelanggan.</p>
        </div>
        <div class="flex flex-wrap gap-2">
            <a href="{{ route('lokasi.index') }}" target="_blank" rel="noopener" class="btn-secondary">
                <x-icon name="external" class="w-4 h-4" />
                Lihat Halaman Lokasi
            </a>
            <a href="{{ route('dashboard') }}" class="btn-secondary">Kembali</a>
        </div>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3.5 rounded-xl text-sm mb-5">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3.5 rounded-xl text-sm mb-5">{{ session('gagal') }}</div>
    @endif
    @if ($errors->any())
        <div class="alert-error p-3.5 rounded-xl text-sm mb-5">
            <ul class="list-disc list-inside space-y-1">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <form method="POST" action="{{ route('pengaturan.lokasi.update') }}" class="grid grid-cols-1 lg:grid-cols-5 gap-6">
        @csrf

        <div class="lg:col-span-3 space-y-5">
            <div class="card-soft p-5 sm:p-6">
                <div class="flex items-center gap-3 mb-5">
                    <span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <x-icon name="map-pin" class="w-5 h-5" />
                    </span>
                    <div>
                        <h3 class="text-sm font-bold text-slate-800">Identitas Pangkalan</h3>
                        <p class="text-[11px] text-slate-400">Tampil di halaman Lokasi, Tentang, dan halaman masuk.</p>
                    </div>
                </div>

                <div class="space-y-4">
                    <div>
                        <label for="nama" class="form-label">Nama Pangkalan</label>
                        <input id="nama" name="nama" type="text" value="{{ old('nama', $lokasi['nama']) }}" required
                               class="form-input" placeholder="Pangkalan Gas E-LPG Rayhan">
                        @error('nama') <p class="form-error">{{ $message }}</p> @enderror
                    </div>

                    <div>
                        <label for="alamat" class="form-label">Alamat Lengkap</label>
                        <textarea id="alamat" name="alamat" rows="3" required class="form-textarea"
                                  placeholder="Nama jalan, nomor, RT/RW, kelurahan, kecamatan, kota">{{ old('alamat', $lokasi['alamat']) }}</textarea>
                        <p class="form-hint">Tulis alamat yang mudah ditemukan kurir dan pelanggan.</p>
                        @error('alamat') <p class="form-error">{{ $message }}</p> @enderror
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label for="jam" class="form-label">Jam Operasional</label>
                            <input id="jam" name="jam" type="text" value="{{ old('jam', $lokasi['jam']) }}" required
                                   class="form-input" placeholder="Setiap hari, 07.00 - 21.00 WIB">
                            @error('jam') <p class="form-error">{{ $message }}</p> @enderror
                        </div>
                        <div>
                            <label for="whatsapp" class="form-label">Nomor WhatsApp</label>
                            <input id="whatsapp" name="whatsapp" type="text" value="{{ old('whatsapp', $lokasi['whatsapp']) }}" required
                                   class="form-input" placeholder="0813-6902-7814">
                            @error('whatsapp') <p class="form-error">{{ $message }}</p> @enderror
                        </div>
                    </div>

                    <div>
                        <label for="catatan" class="form-label">Patokan Lokasi <span class="font-normal text-slate-400">(opsional)</span></label>
                        <textarea id="catatan" name="catatan" rows="2" class="form-textarea"
                                  placeholder="Contoh: Sebelah warung Bu Siti, cat merah, depan pos ronda.">{{ old('catatan', $lokasi['catatan']) }}</textarea>
                        @error('catatan') <p class="form-error">{{ $message }}</p> @enderror
                    </div>
                </div>
            </div>

            <div class="card-soft p-5 sm:p-6">
                <div class="flex items-center gap-3 mb-5">
                    <span class="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                        <x-icon name="navigation" class="w-5 h-5" />
                    </span>
                    <div>
                        <h3 class="text-sm font-bold text-slate-800">Koordinat Peta</h3>
                        <p class="text-[11px] text-slate-400">Klik peta di samping untuk memindahkan pin. Koordinat terisi otomatis.</p>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label for="latitude" class="form-label">Latitude</label>
                        <input id="latitude" name="latitude" type="text" inputmode="decimal"
                               value="{{ old('latitude', $lokasi['latitude']) }}" required
                               class="form-input font-mono text-xs">
                        <p class="form-hint">Bisa juga diketik manual. Contoh: -6.200000</p>
                        @error('latitude') <p class="form-error">{{ $message }}</p> @enderror
                    </div>
                    <div>
                        <label for="longitude" class="form-label">Longitude</label>
                        <input id="longitude" name="longitude" type="text" inputmode="decimal"
                               value="{{ old('longitude', $lokasi['longitude']) }}" required
                               class="form-input font-mono text-xs">
                        <p class="form-hint">Bisa juga diketik manual. Contoh: 106.816666</p>
                        @error('longitude') <p class="form-error">{{ $message }}</p> @enderror
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 mt-4">
                    <button type="button" id="btnLokasiSaya"
                            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition">
                        <x-icon name="navigation" class="w-4 h-4" />
                        Gunakan Lokasi Saat Ini
                    </button>
                    <a id="pratinjauRute" href="#" target="_blank" rel="noopener"
                       class="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50 transition">
                        <x-icon name="external" class="w-4 h-4" />
                        Cek di Google Maps
                    </a>
                    <span id="statusLokasi" class="text-[11px] text-slate-400"></span>
                </div>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center justify-end gap-2">
                <a href="{{ route('pengaturan.lokasi.index') }}" class="btn-secondary">Batal</a>
                <button type="submit" class="btn-primary">
                    <x-icon name="check" class="w-4 h-4" />
                    Simpan Lokasi &amp; Kontak
                </button>
            </div>
        </div>

        <div class="lg:col-span-2">
            <div class="lg:sticky lg:top-24 space-y-4">
                <div class="card-soft overflow-hidden">
                    <div class="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-bold text-slate-800">Pilih Titik di Peta</h3>
                            <p class="text-[10px] text-slate-400">Klik atau geser pin ke lokasi pangkalan.</p>
                        </div>
                        <span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">Interaktif</span>
                    </div>
                    <div class="p-3">
                        <x-peta
                            :lat="old('latitude', $lokasi['latitude'])"
                            :lng="old('longitude', $lokasi['longitude'])"
                            :nama="old('nama', $lokasi['nama'])"
                            :alamat="old('alamat', $lokasi['alamat'])"
                            height="430px"
                            :zoom="16"
                            :picker="true"
                            lat-input="latitude"
                            lng-input="longitude" />
                    </div>
                </div>

                <div class="card-soft p-4 bg-amber-50/60 border-amber-100">
                    <div class="flex gap-2.5">
                        <span class="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0"><x-icon name="alert" class="w-4 h-4" /></span>
                        <div class="text-xs text-amber-900 leading-relaxed">
                            <p class="font-bold mb-0.5">Penting</p>
                            <p>Peta memakai OpenStreetMap. Pastikan titik sudah tepat sebelum menyimpan — pelanggan akan memakai tombol <strong>Buka Rute</strong> dari titik ini.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </form>
</div>
@endsection

@push('scripts')
<script>
    (function () {
        var peta = document.querySelector('.peta-lokasi');
        var latInput = document.getElementById('latitude');
        var lngInput = document.getElementById('longitude');
        var rute = document.getElementById('pratinjauRute');
        var status = document.getElementById('statusLokasi');

        function refreshRute() {
            if (!rute || !latInput || !lngInput) return;
            var lat = latInput.value;
            var lng = lngInput.value;
            if (!lat || !lng) return;
            rute.href = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng);
        }

        refreshRute();

        if (peta) {
            peta.addEventListener('peta:change', function (e) {
                if (status) {
                    status.textContent = 'Pin dipindahkan ke ' + e.detail.lat.toFixed(5) + ', ' + e.detail.lng.toFixed(5);
                }
                refreshRute();
            });
        }

        var tombol = document.getElementById('btnLokasiSaya');
        if (tombol) {
            tombol.addEventListener('click', function () {
                if (!navigator.geolocation) {
                    if (status) status.textContent = 'Browser tidak mendukung geolokasi.';
                    return;
                }

                tombol.disabled = true;
                if (status) status.textContent = 'Mengambil lokasi…';

                navigator.geolocation.getCurrentPosition(function (pos) {
                    var lat = pos.coords.latitude;
                    var lng = pos.coords.longitude;

                    if (peta && peta._peta) {
                        peta._peta.setView(lat, lng);
                        peta._peta.map.setView([lat, lng], 17);
                    } else {
                        if (latInput) latInput.value = lat.toFixed(7);
                        if (lngInput) lngInput.value = lng.toFixed(7);
                    }

                    if (status) status.textContent = 'Lokasi perangkat dipakai. Geser pin bila perlu.';
                    refreshRute();
                    tombol.disabled = false;
                }, function () {
                    if (status) status.textContent = 'Izin lokasi ditolak. Silakan klik peta secara manual.';
                    tombol.disabled = false;
                }, { enableHighAccuracy: true, timeout: 10000 });
            });
        }
    })();
</script>
@endpush
