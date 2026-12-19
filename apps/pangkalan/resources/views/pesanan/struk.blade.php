<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title>{{ config('app.name') }} - Struk {{ $pesanan->nomor_pesanan }}</title>
    <style>
        * { box-sizing: border-box; }

        body {
            margin: 0;
            background: #e5e7eb;
            color: #111827;
            font-family: "Courier New", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 12px;
            line-height: 1.45;
        }

        .toolbar {
            width: 80mm;
            max-width: calc(100% - 24px);
            margin: 24px auto 12px;
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 8px;
        }

        .toolbar a,
        .toolbar button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 9px 14px;
            border-radius: 8px;
            border: 1px solid #cbd5e1;
            background: #fff;
            color: #0f172a;
            font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
            font-size: 13px;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            box-shadow: 0 1px 2px rgba(15, 23, 42, .08);
            transition: background-color .15s ease;
        }

        .toolbar a:hover { background: #f1f5f9; }

        .toolbar button {
            background: #059669;
            border-color: #059669;
            color: #fff;
        }

        .toolbar button:hover { background: #047857; }

        .print-hint {
            width: 80mm;
            max-width: calc(100% - 24px);
            margin: 0 auto 16px;
            text-align: center;
            font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
            font-size: 11px;
            color: #64748b;
        }

        .paper {
            width: 80mm;
            margin: 0 auto 40px;
            padding: 6mm 4mm;
            background: #fff;
            box-shadow: 0 12px 32px rgba(15, 23, 42, .16);
        }

        .center { text-align: center; }

        .store-name {
            font-size: 16px;
            font-weight: 700;
            letter-spacing: 1px;
        }

        .store-sub {
            font-size: 10px;
            letter-spacing: .4px;
        }

        .title {
            margin: 2px 0;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 1.5px;
        }

        .line {
            border: 0;
            border-top: 1px dashed #111827;
            margin: 6px 0;
        }

        .line-solid {
            border: 0;
            border-top: 1px solid #111827;
            margin: 6px 0;
        }

        .meta {
            display: flex;
            justify-content: space-between;
            gap: 8px;
        }

        .meta .label { flex: 0 0 auto; }
        .meta .value { text-align: right; word-break: break-word; }

        .address {
            margin-top: 2px;
            font-size: 10px;
            word-break: break-word;
        }

        .item { padding: 3px 0; page-break-inside: avoid; }

        .item-name { font-size: 11px; font-weight: 700; word-break: break-word; }

        .item-row {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            font-size: 11px;
        }

        .totals { width: 100%; border-collapse: collapse; }

        .totals td { padding: 1px 0; vertical-align: top; }

        .totals .value {
            text-align: right;
            white-space: nowrap;
        }

        .totals .grand {
            font-size: 14px;
            font-weight: 700;
        }

        .badge {
            display: inline-block;
            padding: 1px 8px;
            border: 1px solid #111827;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: .8px;
        }

        .small { font-size: 10px; }

        .footer {
            margin-top: 4px;
            font-size: 10px;
        }

        .footer .thanks {
            font-size: 12px;
            font-weight: 700;
            letter-spacing: .8px;
        }

        .footer .wa { margin-top: 3px; font-weight: 700; }

        .note { margin-top: 5px; font-size: 9px; color: #374151; }

        @media print {
            @page {
                size: 80mm 160mm;
                margin: 3mm 4mm;
            }

            body {
                background: #fff;
                color: #000;
                font-size: 11px;
            }

            .toolbar,
            .print-hint {
                display: none !important;
            }

            .paper {
                width: auto;
                margin: 0;
                padding: 0;
                box-shadow: none;
            }

            a { color: inherit; text-decoration: none; }
        }
    </style>
</head>
<body>
@php
    $lunas = $pesanan->isLunas();
    $dibatalkan = $pesanan->status === 'dibatalkan';
    $pelanggan = $pesanan->pelanggan;
    $kasir = $pesanan->kasir;
    $kasirNama = $kasir && ! $kasir->isPelanggan() ? $kasir->name : 'Pesanan Online';
    $statusLabel = \App\Models\Pesanan::LABEL_STATUS[$pesanan->status] ?? ucfirst($pesanan->status);

    if ($dibatalkan) {
        $badge = 'DIBATALKAN';
    } elseif ($lunas) {
        $badge = 'LUNAS';
    } elseif ((int) $pesanan->dibayar > 0) {
        $badge = 'BELUM LUNAS';
    } else {
        $badge = 'BELUM DIBAYAR (COD)';
    }

    $judulStruk = $lunas && ! $dibatalkan ? 'STRUK PEMBAYARAN' : 'BUKTI PESANAN';
    $jamPesanan = $pesanan->created_at
        ? $pesanan->created_at->copy()->timezone('Asia/Jakarta')->format('H:i:s')
        : '-';
@endphp

<div class="toolbar">
    <a href="{{ $kembaliUrl }}">← Kembali</a>
    <button type="button" onclick="window.print()">🖨️ Cetak / Simpan PDF</button>
</div>
<div class="print-hint">Ukuran kertas struk 80 mm (thermal). Pada dialog cetak pilih <strong>Save as PDF</strong> untuk menyimpan.</div>

<div class="paper">
    <div class="center">
        <div class="store-name">{{ strtoupper(config('app.name')) }}</div>
        <div class="store-sub">PANGKALAN GAS ELPIJI 3 KG</div>
        <div class="store-sub">RAYHAN</div>
        <div class="store-sub">WA {{ config('app.wa_pemesanan.tampil') }}</div>
    </div>

    <hr class="line">
    <div class="center title">{{ $judulStruk }}</div>
    <hr class="line">

    <div class="meta"><span class="label">No. Pesanan</span><span class="value">{{ $pesanan->nomor_pesanan }}</span></div>
    @if ($pesanan->transaksi)
        <div class="meta"><span class="label">No. Transaksi</span><span class="value">{{ $pesanan->transaksi->nomor_transaksi }}</span></div>
    @endif
    <div class="meta"><span class="label">Tanggal</span><span class="value">{{ $pesanan->tanggal->format('d/m/Y') }} {{ $jamPesanan }} WIB</span></div>
    <div class="meta"><span class="label">Kasir</span><span class="value">{{ $kasirNama }}</span></div>
    <div class="meta"><span class="label">Pelanggan</span><span class="value">{{ $pelanggan->nama }}</span></div>
    <div class="meta"><span class="label">Kode</span><span class="value">{{ $pelanggan->kode_pelanggan }}</span></div>
    <div class="meta"><span class="label">Jenis</span><span class="value">{{ $pesanan->jenis_pesanan === 'antar' ? 'Antar (COD)' : 'Ambil di Tempat' }}</span></div>
    <div class="meta"><span class="label">Status</span><span class="value">{{ $statusLabel }}</span></div>
    @if ($pesanan->jenis_pesanan === 'antar' && $pesanan->alamat_pengiriman)
        <div class="address">Alamat: {{ $pesanan->alamat_pengiriman }}</div>
    @endif

    <hr class="line">

    @foreach ($pesanan->detail as $d)
        <div class="item">
            <div class="item-name">{{ $d->produk->nama_produk }}</div>
            <div class="item-row">
                <span>{{ number_format($d->jumlah, 0, ',', '.') }} x {{ number_format($d->harga_satuan, 0, ',', '.') }}</span>
                <span>{{ number_format($d->subtotal, 0, ',', '.') }}</span>
            </div>
        </div>
    @endforeach

    <hr class="line">

    <table class="totals">
        <tr class="grand">
            <td>TOTAL</td>
            <td class="value">Rp {{ number_format($pesanan->total, 0, ',', '.') }}</td>
        </tr>
        <tr>
            <td>TUNAI / DIBAYAR</td>
            <td class="value">Rp {{ number_format($pesanan->dibayar, 0, ',', '.') }}</td>
        </tr>
        @if ((int) $pesanan->kembalian > 0)
            <tr>
                <td>KEMBALIAN</td>
                <td class="value">Rp {{ number_format($pesanan->kembalian, 0, ',', '.') }}</td>
            </tr>
        @endif
        @if (! $dibatalkan && $pesanan->sisaTagihan() > 0)
            <tr>
                <td>SISA TAGIHAN</td>
                <td class="value">Rp {{ number_format($pesanan->sisaTagihan(), 0, ',', '.') }}</td>
            </tr>
        @endif
    </table>

    <hr class="line">

    <div class="center"><span class="badge">{{ $badge }}</span></div>

    @if ($dibatalkan)
        <p class="note center">Pesanan dibatalkan — tidak ada tagihan yang perlu dibayar.</p>
    @elseif (! $lunas)
        <p class="note center">Pembayaran dilakukan saat gas diterima (COD).</p>
    @endif

    @if ($pesanan->catatan)
        <div class="note">Catatan: {{ $pesanan->catatan }}</div>
    @endif

    <hr class="line">

    <div class="center footer">
        <div class="thanks">TERIMA KASIH</div>
        <div>Terima kasih telah berbelanja di {{ config('app.name') }}.</div>
        <div class="wa">Pesan gas: {{ config('app.wa_pemesanan.tampil') }}</div>
        <div class="note">
            Struk ini merupakan bukti pembayaran yang sah.<br>
            Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.
        </div>
    </div>

    <hr class="line">

    <div class="center small">Dicetak {{ now()->timezone('Asia/Jakarta')->format('d/m/Y H:i:s') }} WIB</div>
</div>

<script>
    // Tinggi kertas struk mengikuti panjang isi (lebar tetap 80 mm).
    // Chrome tidak mendukung `size: 80mm auto`, jadi tinggi @page dihitung
    // dengan menyimulasikan gaya cetak (font 11px, tanpa padding kertas).
    (function () {
        const paper = document.querySelector('.paper');
        if (!paper) return;

        function aturTinggiKertas() {
            const fontSizeAsli = document.body.style.fontSize;
            const paddingAsli = paper.style.padding;
            const widthAsli = paper.style.width;

            // Simulasikan hasil cetak: font 11px, tanpa padding, lebar isi 72 mm
            // (80 mm dikurangi margin kiri-kanan 4 mm).
            document.body.style.fontSize = '11px';
            paper.style.padding = '0';
            paper.style.width = '72mm';

            const tinggiMm = paper.getBoundingClientRect().height / 96 * 25.4;

            document.body.style.fontSize = fontSizeAsli;
            paper.style.padding = paddingAsli;
            paper.style.width = widthAsli;

            // Margin cetak 3 mm atas + 3 mm bawah, plus toleransi 4 mm.
            const tinggiHalaman = Math.max(80, Math.ceil(tinggiMm) + 10);

            let style = document.getElementById('ukuran-kertas-struk');
            if (!style) {
                style = document.createElement('style');
                style.id = 'ukuran-kertas-struk';
                document.head.appendChild(style);
            }

            style.textContent = '@page { size: 80mm ' + tinggiHalaman + 'mm; margin: 3mm 4mm; }';
        }

        aturTinggiKertas();
        window.addEventListener('load', aturTinggiKertas);
        window.addEventListener('beforeprint', aturTinggiKertas);
    })();
</script>
</body>
</html>
