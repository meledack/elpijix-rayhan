@extends('layouts.app')

@section('title', $produk->exists ? '- Ubah Produk' : '- Tambah Produk')

@section('content')
<div class="max-w-lg mx-auto">
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
            <h2 class="text-2xl font-bold text-gray-800">{{ $produk->exists ? 'Ubah' : 'Tambah' }} Produk</h2>
            <p class="text-sm text-gray-500">Katalog produk dan manajemen stok pangkalan</p>
        </div>
        <a href="{{ route('produk.index') }}" class="text-sm text-emerald-600 hover:text-emerald-700 font-medium">← Kembali</a>
    </div>

    @if ($errors->any())
        <div class="alert-error p-3 rounded-lg text-sm mb-6">
            <ul class="list-disc list-inside">@foreach ($errors->all() as $error) <li>{{ $error }}</li> @endforeach</ul>
        </div>
    @endif

    <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <form method="POST" action="{{ $produk->exists ? route('produk.update', $produk) : route('produk.store') }}" class="space-y-4">
            @csrf
            @if ($produk->exists) @method('PUT') @endif

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Kode Produk</label>
                <input name="kode_produk" value="{{ old('kode_produk', $produk->kode_produk) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
            </div>

            <div>
                <div class="flex items-center justify-between gap-3 mb-1">
                    <label class="block text-sm font-medium text-gray-700">Nama Produk</label>
                    <button type="button" id="btn-deskripsi-produk" class="text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition">
                        ✨ Buat Deskripsi AI
                    </button>
                </div>
                <input name="nama_produk" value="{{ old('nama_produk', $produk->nama_produk) }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                <p class="text-xs text-gray-500 mt-1">Contoh: Tabung Gas 3 kg, Regulator, Selang</p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
                    <input name="satuan" value="{{ old('satuan', $produk->satuan ?? 'tabung') }}" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Aktif</label>
                    <div class="flex items-center gap-2">
                        <input name="is_aktif" type="checkbox" value="1" @checked(old('is_aktif', $produk->exists ? $produk->is_aktif : true)) class="w-5 h-5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500">
                        <label class="text-sm text-gray-700">Produk aktif untuk dijual</label>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Harga Beli (Rp)</label>
                    <input name="harga_beli" value="{{ old('harga_beli', $produk->harga_beli) }}" type="number" min="0" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Harga Jual (Rp)</label>
                    <input name="harga_jual" value="{{ old('harga_jual', $produk->harga_jual) }}" type="number" min="0" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                </div>
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">Stok Minimal</label>
                    <input name="stok_minimal" value="{{ old('stok_minimal', $produk->stok_minimal ?? 5) }}" type="number" min="0" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
                </div>
            </div>

            <p class="text-xs text-gray-500 -mt-2">
                Khusus <strong>Tabung Gas 3 kg</strong>, harga jual ini otomatis menjadi <strong>harga aktif</strong> di halaman pelanggan (tersinkron dengan menu Pengaturan Harga).
            </p>

            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Stok Awal (tabung)</label>
                <input name="stok" value="{{ old('stok', $produk->stok) }}" type="number" min="0" required class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none">
            </div>

            <div id="hasil-deskripsi-produk" class="hidden rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                <div class="flex items-start justify-between gap-3 mb-2">
                    <div>
                        <p class="text-xs font-bold uppercase tracking-wide text-emerald-700">Deskripsi promosi dari AI</p>
                        <p class="text-[11px] text-emerald-600">Groq · key khusus produk</p>
                    </div>
                    <button type="button" id="copy-deskripsi-produk" class="text-xs font-semibold text-emerald-700 hover:text-emerald-900 shrink-0">Salin</button>
                </div>
                <p id="teks-deskripsi-produk" class="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap"></p>
            </div>

            <div class="flex justify-end gap-3 pt-4">
                <a href="{{ route('produk.index') }}" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm">Batal</a>
                <button type="submit" class="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg font-medium text-sm transition shadow-sm">{{ $produk->exists ? 'Perbarui' : 'Simpan' }}</button>
            </div>
        </form>
    </div>
</div>
@endsection

@push('scripts')
<script>
document.getElementById('btn-deskripsi-produk')?.addEventListener('click', async function () {
    const button = this;
    const nama = document.querySelector('input[name="nama_produk"]');
    const satuan = document.querySelector('input[name="satuan"]');
    const harga = document.querySelector('input[name="harga_jual"]');
    const box = document.getElementById('hasil-deskripsi-produk');
    const text = document.getElementById('teks-deskripsi-produk');

    if (!nama.value.trim()) {
        GasAI.toast('Isi nama produk terlebih dahulu.', 'error');
        nama.focus();
        return;
    }

    GasAI.setBusy(button, true, 'Menulis…');
    box.classList.add('hidden');

    const payload = {
        nama_produk: nama.value.trim(),
        satuan: satuan.value.trim(),
    };

    const hargaJual = parseInt(harga.value || '', 10);

    if (!Number.isNaN(hargaJual) && hargaJual > 0) {
        payload.harga_jual = hargaJual;
    }

    try {
        const data = await GasAI.post('{{ route('ai.deskripsi-produk') }}', payload);

        text.innerHTML = GasAI.format(data.text);
        box.classList.remove('hidden');
        GasAI.toast('Deskripsi produk siap.');
    } catch (error) {
        GasAI.toast(error.message, 'error');
    } finally {
        GasAI.setBusy(button, false);
    }
});

document.getElementById('copy-deskripsi-produk')?.addEventListener('click', () => {
    const text = document.getElementById('teks-deskripsi-produk')?.textContent || '';
    GasAI.copy(text);
});
</script>
@endpush
