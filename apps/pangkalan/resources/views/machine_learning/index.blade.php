@extends('layouts.app')

@section('title', '- Machine Learning')

@section('content')
@php
    $mode = $insights['data_mode'] ?? 'real';
    $quality = $insights['data_quality'] ?? [];
    $dataset = $insights['dataset'] ?? [];
    $forecast = $insights['forecast'] ?? [];
    $stock = $insights['stock'] ?? [];
    $segments = $insights['segments'] ?? [];
    $churn = $insights['churn'] ?? [];
    $anomalies = $insights['anomalies'] ?? [];
    $models = $insights['models'] ?? [];
    $modelList = $models['models'] ?? [];
    $isDemo = $mode === 'demo';

    $history = array_slice($forecast['history'] ?? [], -21);
    $series = $forecast['series'] ?? [];

    $forecast7 = array_sum(array_map(fn ($item) => (float) ($item['value'] ?? 0), array_slice($series, 0, 7)));
    $stockHigh = (int) (($stock['summary']['critical'] ?? 0) + ($stock['summary']['high'] ?? 0));
    $churnHigh = (int) ($churn['distribution']['tinggi'] ?? 0);
    $anomalyCount = (int) ($anomalies['count'] ?? 0);

    $segmentColors = collect($segments['summary'] ?? [])->pluck('color', 'label')->all();
    $segmentPoints = collect($segments['customers'] ?? [])->take(90);
    $minX = (float) ($segmentPoints->min('x') ?? 0);
    $maxX = (float) ($segmentPoints->max('x') ?? 1);
    $minY = (float) ($segmentPoints->min('y') ?? 0);
    $maxY = (float) ($segmentPoints->max('y') ?? 1);
    $rangeX = max(0.0001, $maxX - $minX);
    $rangeY = max(0.0001, $maxY - $minY);

    $riskClass = [
        'kritis' => 'bg-rose-100 text-rose-700 border-rose-200',
        'tinggi' => 'bg-orange-100 text-orange-700 border-orange-200',
        'sedang' => 'bg-amber-100 text-amber-700 border-amber-200',
        'rendah' => 'bg-emerald-100 text-emerald-700 border-emerald-200',
    ];
@endphp

<div class="max-w-7xl mx-auto">
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
            <div class="flex items-center gap-2 mb-1">
                <span class="inline-flex w-9 h-9 rounded-xl bg-emerald-600 text-white items-center justify-center shadow-sm">
                    <x-icon name="brain" class="w-5 h-5" />
                </span>
                <h2 class="text-2xl font-bold text-slate-800">Machine Learning</h2>
                <span class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full {{ $insights ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700' }}">
                    <span class="w-1.5 h-1.5 rounded-full {{ $insights ? 'bg-emerald-500' : 'bg-rose-500' }}"></span>
                    {{ $insights ? 'Engine Online' : 'Engine Offline' }}
                </span>
            </div>
            <p class="text-sm text-slate-500">Prediksi permintaan, risiko stok, segmentasi pelanggan, churn, dan anomali transaksi.</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
            <a href="{{ route('ml.index', ['refresh' => 1]) }}"
               class="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm">
                <x-icon name="history" class="w-4 h-4" /> Muat Ulang
            </a>
            <form method="POST" action="{{ route('ml.train') }}" onsubmit="return confirm('Latih ulang seluruh model ML sekarang? Proses ini bisa memakan beberapa detik.')">
                @csrf
                <button type="submit" class="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg font-semibold text-sm transition shadow-sm">
                    <x-icon name="sparkles" class="w-4 h-4" /> Latih Ulang Model
                </button>
            </form>
        </div>
    </div>

    @if (session('sukses'))
        <div class="alert-success p-3 rounded-lg text-sm mb-4">{{ session('sukses') }}</div>
    @endif
    @if (session('gagal'))
        <div class="alert-error p-3 rounded-lg text-sm mb-4">{{ session('gagal') }}</div>
    @endif

    @if ($error)
        <div class="bg-rose-50 border border-rose-200 rounded-2xl p-5 mb-6">
            <div class="flex items-start gap-3">
                <span class="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <x-icon name="alert" class="w-5 h-5" />
                </span>
                <div class="min-w-0">
                    <h3 class="font-bold text-rose-800">Layanan ML belum dapat diakses</h3>
                    <p class="text-sm text-rose-700 mt-1">{{ $error }}</p>
                    <div class="mt-3 rounded-xl bg-white/70 border border-rose-100 p-3 text-xs text-slate-600 space-y-1">
                        <p class="font-semibold text-slate-700">Cara menyalakan service ML:</p>
                        <p>1. Buka terminal di folder <code class="font-mono bg-slate-100 px-1 rounded">ml-service</code>.</p>
                        <p>2. Jalankan <code class="font-mono bg-slate-100 px-1 rounded">.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8100</code>.</p>
                        <p>3. Pastikan <code class="font-mono bg-slate-100 px-1 rounded">ML_SERVICE_TOKEN</code> di <code class="font-mono bg-slate-100 px-1 rounded">.env</code> sama dengan token service ML.</p>
                    </div>
                    <p class="text-[11px] text-rose-700 mt-2">Target: {{ $mlUrl }} · Status konfigurasi: {{ $mlEnabled ? 'aktif' : 'nonaktif' }}</p>
                </div>
            </div>
        </div>
    @endif

    @if ($insights)
        <div class="rounded-2xl border {{ $isDemo ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50' }} p-4 sm:p-5 mb-6">
            <div class="flex items-start gap-3">
                <span class="w-10 h-10 rounded-xl {{ $isDemo ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700' }} flex items-center justify-center shrink-0">
                    <x-icon :name="$isDemo ? 'alert' : 'database'" class="w-5 h-5" />
                </span>
                <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                        <h3 class="font-bold {{ $isDemo ? 'text-amber-900' : 'text-emerald-900' }}">
                            {{ $isDemo ? 'Mode Simulasi Aktif' : 'Data Asli Digunakan' }}
                        </h3>
                        <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full {{ $isDemo ? 'bg-amber-200/70 text-amber-800' : 'bg-emerald-200/70 text-emerald-800' }}">
                            {{ $isDemo ? 'Demo dataset' : 'Real dataset' }}
                        </span>
                    </div>
                    <p class="text-xs {{ $isDemo ? 'text-amber-800' : 'text-emerald-800' }} mt-1 leading-relaxed max-w-3xl">
                        {{ $quality['reason'] ?? 'Dataset sesuai untuk pelatihan model.' }}
                    </p>
                </div>
            </div>
            <div class="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div class="rounded-lg bg-white/70 border border-white px-3 py-2">
                    <p class="text-[10px] font-semibold uppercase text-slate-400">Pesanan</p>
                    <p class="text-sm font-bold text-slate-800">{{ number_format($dataset['orders'] ?? 0, 0, ',', '.') }}</p>
                </div>
                <div class="rounded-lg bg-white/70 border border-white px-3 py-2">
                    <p class="text-[10px] font-semibold uppercase text-slate-400">Hari</p>
                    <p class="text-sm font-bold text-slate-800">{{ number_format($dataset['days'] ?? 0, 0, ',', '.') }}</p>
                </div>
                <div class="rounded-lg bg-white/70 border border-white px-3 py-2">
                    <p class="text-[10px] font-semibold uppercase text-slate-400">Pelanggan</p>
                    <p class="text-sm font-bold text-slate-800">{{ number_format($dataset['customers'] ?? 0, 0, ',', '.') }}</p>
                </div>
                <div class="rounded-lg bg-white/70 border border-white px-3 py-2">
                    <p class="text-[10px] font-semibold uppercase text-slate-400">Omzet</p>
                    <p class="text-sm font-bold text-slate-800">Rp {{ number_format((float) ($dataset['revenue'] ?? 0), 0, ',', '.') }}</p>
                </div>
            </div>
            <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] {{ $isDemo ? 'text-amber-700' : 'text-emerald-700' }}">
                <span>Data asli: {{ number_format($quality['real_orders'] ?? 0, 0, ',', '.') }} pesanan · {{ number_format($quality['real_customers'] ?? 0, 0, ',', '.') }} pelanggan · {{ number_format($quality['real_days'] ?? 0, 0, ',', '.') }} hari</span>
                <span>Ambang model: {{ number_format($quality['min_orders'] ?? 0, 0, ',', '.') }} pesanan · {{ number_format($quality['min_customers'] ?? 0, 0, ',', '.') }} pelanggan · {{ number_format($quality['min_days'] ?? 0, 0, ',', '.') }} hari</span>
                <span>Dibuat: {{ \Carbon\Carbon::parse($insights['generated_at'] ?? now())->format('d M Y H:i') }}</span>
                @if (! empty($insights['training_seconds']))
                    <span>Latih: {{ $insights['training_seconds'] }} detik</span>
                @endif
            </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div class="flex items-center justify-between">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Prediksi 7 Hari</p>
                    <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><x-icon name="chart" class="w-4 h-4" /></span>
                </div>
                <p class="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{{ number_format($forecast7, 0, ',', '.') }}</p>
                <p class="text-xs text-slate-500 mt-1">tabung · total {{ number_format((float) ($forecast['total'] ?? 0), 0, ',', '.') }} untuk {{ $forecast['horizon'] ?? 0 }} hari</p>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div class="flex items-center justify-between">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Risiko Stok</p>
                    <span class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><x-icon name="alert" class="w-4 h-4" /></span>
                </div>
                <p class="text-2xl font-bold {{ $stockHigh > 0 ? 'text-amber-700' : 'text-emerald-700' }} mt-2">{{ $stockHigh }}<span class="text-sm font-medium text-slate-400"> produk</span></p>
                <p class="text-xs text-slate-500 mt-1">berisiko tinggi/kritis · rekomendasi restock {{ number_format((float) ($stock['summary']['total_recommended'] ?? 0), 0, ',', '.') }} unit</p>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div class="flex items-center justify-between">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Churn Tinggi</p>
                    <span class="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><x-icon name="users" class="w-4 h-4" /></span>
                </div>
                <p class="text-2xl font-bold {{ $churnHigh > 0 ? 'text-rose-700' : 'text-emerald-700' }} mt-2">{{ $churnHigh }}<span class="text-sm font-medium text-slate-400"> pelanggan</span></p>
                <p class="text-xs text-slate-500 mt-1">probabilitas churn ≥ 70% · {{ number_format((float) ($churn['customers_total'] ?? 0), 0, ',', '.') }} pelanggan dianalisis</p>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                <div class="flex items-center justify-between">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Anomali</p>
                    <span class="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center"><x-icon name="search" class="w-4 h-4" /></span>
                </div>
                <p class="text-2xl font-bold {{ $anomalyCount > 0 ? 'text-violet-700' : 'text-emerald-700' }} mt-2">{{ $anomalyCount }}<span class="text-sm font-medium text-slate-400"> hari</span></p>
                <p class="text-xs text-slate-500 mt-1">pola transaksi tidak biasa terdeteksi</p>
            </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm mb-6 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h3 class="font-bold text-slate-800">Peramalan Permintaan</h3>
                    <p class="text-xs text-slate-500 mt-0.5">{{ $forecast['note'] ?? '' }}</p>
                </div>
                <span class="inline-flex text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-slate-100 text-slate-600">
                    {{ $forecast['method'] ?? '-' }}
                </span>
            </div>
            <div class="p-5">
                <div class="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 mb-4">
                    <span class="inline-flex items-center gap-1.5">
                        <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="#64748B" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="4" r="3" fill="#64748B" stroke="#fff" stroke-width="1.2"/></svg>
                        Riwayat (aktual)
                    </span>
                    <span class="inline-flex items-center gap-1.5">
                        <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="#10B981" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round"/><circle cx="11" cy="4" r="3" fill="#10B981" stroke="#fff" stroke-width="1.2"/></svg>
                        Prediksi
                    </span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm border border-emerald-300 bg-emerald-100"></span> Rentang keyakinan 95%</span>
                </div>

                @php
                    $historyPoints = array_values($history);
                    $seriesPoints = array_values($series);
                    $historyCount = count($historyPoints);
                    $seriesCount = count($seriesPoints);
                    $totalPoints = $historyCount + $seriesCount;
                    $chartWidth = 1000;
                    $chartHeight = 300;
                    $padLeft = 46;
                    $padRight = 16;
                    $padTop = 18;
                    $padBottom = 32;
                    $plotWidth = $chartWidth - $padLeft - $padRight;
                    $plotHeight = $chartHeight - $padTop - $padBottom;
                    $baseline = $padTop + $plotHeight;
                    $chartValues = [];
                    foreach ($historyPoints as $point) {
                        $chartValues[] = (float) ($point['value'] ?? 0);
                    }
                    foreach ($seriesPoints as $point) {
                        $chartValues[] = (float) ($point['upper'] ?? $point['value'] ?? 0);
                        $chartValues[] = (float) ($point['lower'] ?? $point['value'] ?? 0);
                    }
                    $maxChartValue = max(1, ...($chartValues ?: [1]));
                    $yMax = max(4, (float) (ceil(($maxChartValue * 1.12) / 4) * 4));
                    $xFor = fn (int $index): float => $totalPoints > 1
                        ? $padLeft + ($index / ($totalPoints - 1)) * $plotWidth
                        : $padLeft + $plotWidth / 2;
                    $yFor = fn (float $value): float => $padTop + $plotHeight - (max(0.0, min($yMax, $value)) / $yMax) * $plotHeight;
                    $fmt = fn (float $value): string => number_format($value, 1, '.', '');

                    $historyChart = [];
                    foreach ($historyPoints as $index => $point) {
                        $value = (float) ($point['value'] ?? 0);
                        $historyChart[] = [
                            'x' => $xFor($index),
                            'y' => $yFor($value),
                            'date' => $point['date'] ?? '',
                            'value' => $value,
                        ];
                    }
                    $forecastChart = [];
                    foreach ($seriesPoints as $index => $point) {
                        $value = (float) ($point['value'] ?? 0);
                        $lower = (float) ($point['lower'] ?? $value);
                        $upper = (float) ($point['upper'] ?? $value);
                        $forecastChart[] = [
                            'x' => $xFor($historyCount + $index),
                            'y' => $yFor($value),
                            'upperY' => $yFor($upper),
                            'lowerY' => $yFor($lower),
                            'date' => $point['date'] ?? '',
                            'value' => $value,
                            'lower' => $lower,
                            'upper' => $upper,
                        ];
                    }

                    $toPointString = fn (array $points): string => implode(' ', array_map(fn (array $point): string => $fmt($point['x']).','.$fmt($point['y']), $points));
                    $historyLine = $toPointString($historyChart);
                    $anchor = $historyChart ? $historyChart[count($historyChart) - 1] : null;
                    $forecastLinePoints = $forecastChart;
                    if ($anchor) {
                        array_unshift($forecastLinePoints, ['x' => $anchor['x'], 'y' => $anchor['y']]);
                    }
                    $forecastLine = $toPointString($forecastLinePoints);
                    $historyArea = '';
                    if ($historyChart) {
                        $firstHistory = $historyChart[0];
                        $lastHistory = $historyChart[count($historyChart) - 1];
                        $historyArea = $fmt($firstHistory['x']).','.$fmt($baseline).' '.$historyLine.' '.$fmt($lastHistory['x']).','.$fmt($baseline);
                    }
                    $forecastArea = '';
                    if ($forecastChart) {
                        $firstForecastX = $anchor ? $anchor['x'] : $forecastChart[0]['x'];
                        $lastForecast = $forecastChart[count($forecastChart) - 1];
                        $forecastArea = $fmt($firstForecastX).','.$fmt($baseline).' '.$forecastLine.' '.$fmt($lastForecast['x']).','.$fmt($baseline);
                    }
                    $bandPolygon = '';
                    if ($forecastChart) {
                        $bandPoints = [];
                        if ($anchor) {
                            $bandPoints[] = $fmt($anchor['x']).','.$fmt($anchor['y']);
                        }
                        foreach ($forecastChart as $point) {
                            $bandPoints[] = $fmt($point['x']).','.$fmt($point['upperY']);
                        }
                        foreach (array_reverse($forecastChart) as $point) {
                            $bandPoints[] = $fmt($point['x']).','.$fmt($point['lowerY']);
                        }
                        if ($anchor) {
                            $bandPoints[] = $fmt($anchor['x']).','.$fmt($anchor['y']);
                        }
                        $bandPolygon = implode(' ', $bandPoints);
                    }
                    $gridLines = [];
                    for ($grid = 0; $grid <= 4; $grid++) {
                        $gridLines[] = [
                            'y' => $padTop + $plotHeight * (1 - $grid / 4),
                            'label' => number_format($yMax * ($grid / 4), 0, ',', '.'),
                        ];
                    }
                    $xLabelStep = max(1, (int) ceil(max(1, $totalPoints) / 6));
                    $boundaryX = $anchor ? $anchor['x'] : $padLeft;
                @endphp

                <div class="relative" data-ml-chart>
                    <div class="overflow-x-auto">
                        <div class="min-w-[760px]">
                            <svg viewBox="0 0 {{ $chartWidth }} {{ $chartHeight }}" class="w-full h-auto select-none" role="img" aria-label="Grafik riwayat dan prediksi permintaan tabung LPG">
                                <defs>
                                    <linearGradient id="mlHistoryFill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stop-color="#94A3B8" stop-opacity="0.25" />
                                        <stop offset="100%" stop-color="#94A3B8" stop-opacity="0.02" />
                                    </linearGradient>
                                    <linearGradient id="mlForecastFill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stop-color="#10B981" stop-opacity="0.22" />
                                        <stop offset="100%" stop-color="#10B981" stop-opacity="0.02" />
                                    </linearGradient>
                                    <linearGradient id="mlBandFill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stop-color="#34D399" stop-opacity="0.22" />
                                        <stop offset="100%" stop-color="#34D399" stop-opacity="0.04" />
                                    </linearGradient>
                                </defs>

                                @foreach ($gridLines as $line)
                                    <line x1="{{ $padLeft }}" x2="{{ $chartWidth - $padRight }}" y1="{{ $fmt($line['y']) }}" y2="{{ $fmt($line['y']) }}" stroke="#E2E8F0" stroke-width="1" />
                                    <text x="{{ $padLeft - 8 }}" y="{{ $fmt($line['y'] + 3) }}" text-anchor="end" font-size="10" fill="#94A3B8">{{ $line['label'] }}</text>
                                @endforeach

                                @if ($historyArea !== '')
                                    <polygon points="{{ $historyArea }}" fill="url(#mlHistoryFill)" />
                                @endif
                                @if ($forecastArea !== '')
                                    <polygon points="{{ $forecastArea }}" fill="url(#mlForecastFill)" />
                                @endif
                                @if ($bandPolygon !== '')
                                    <polygon points="{{ $bandPolygon }}" fill="url(#mlBandFill)" stroke="#34D399" stroke-opacity="0.4" stroke-width="1" />
                                @endif

                                @if ($seriesCount > 0 && $historyCount > 0)
                                    <line x1="{{ $fmt($boundaryX) }}" x2="{{ $fmt($boundaryX) }}" y1="{{ $padTop }}" y2="{{ $baseline }}" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="3 4" />
                                    <text x="{{ $fmt($boundaryX + 6) }}" y="{{ $padTop + 10 }}" font-size="9" font-weight="700" fill="#64748B">HARI INI</text>
                                @endif

                                @if ($historyLine !== '')
                                    <polyline points="{{ $historyLine }}" fill="none" stroke="#64748B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                                @endif
                                @if ($forecastLine !== '')
                                    <polyline points="{{ $forecastLine }}" fill="none" stroke="#10B981" stroke-width="2.5" stroke-dasharray="6 5" stroke-linecap="round" stroke-linejoin="round" />
                                @endif

                                @foreach (array_merge($historyChart, $forecastChart) as $index => $point)
                                    @if ($index % $xLabelStep === 0 || $index === $totalPoints - 1)
                                        <text x="{{ $fmt($point['x']) }}" y="{{ $chartHeight - 8 }}" text-anchor="middle" font-size="9" fill="{{ $index >= $historyCount && $seriesCount > 0 ? '#059669' : '#94A3B8' }}">{{ $point['date'] !== '' ? \Carbon\Carbon::parse($point['date'])->format('d/m') : '' }}</text>
                                    @endif
                                @endforeach

                                @foreach ($historyChart as $point)
                                    <g class="cursor-crosshair" data-ml-point data-kind="Riwayat" data-date="{{ $point['date'] !== '' ? \Carbon\Carbon::parse($point['date'])->format('d M Y') : '-' }}" data-value="{{ number_format($point['value'], 0, ',', '.') }} tabung">
                                        <circle cx="{{ $fmt($point['x']) }}" cy="{{ $fmt($point['y']) }}" r="10" fill="transparent" />
                                        <circle cx="{{ $fmt($point['x']) }}" cy="{{ $fmt($point['y']) }}" r="3" fill="#64748B" stroke="#FFFFFF" stroke-width="1.5" />
                                        <title>{{ $point['date'] }}: {{ number_format($point['value'], 0, ',', '.') }} tabung</title>
                                    </g>
                                @endforeach
                                @foreach ($forecastChart as $point)
                                    <g class="cursor-crosshair" data-ml-point data-kind="Prediksi" data-date="{{ $point['date'] !== '' ? \Carbon\Carbon::parse($point['date'])->format('d M Y') : '-' }}" data-value="{{ number_format($point['value'], 0, ',', '.') }} tabung" data-range="Rentang 95%: {{ number_format($point['lower'], 0, ',', '.') }}?{{ number_format($point['upper'], 0, ',', '.') }} tabung">
                                        <circle cx="{{ $fmt($point['x']) }}" cy="{{ $fmt($point['y']) }}" r="10" fill="transparent" />
                                        <circle cx="{{ $fmt($point['x']) }}" cy="{{ $fmt($point['y']) }}" r="3.5" fill="#10B981" stroke="#FFFFFF" stroke-width="1.5" />
                                        <title>{{ $point['date'] }}: {{ number_format($point['value'], 0, ',', '.') }} tabung ({{ number_format($point['lower'], 0, ',', '.') }}?{{ number_format($point['upper'], 0, ',', '.') }})</title>
                                    </g>
                                @endforeach
                            </svg>
                        </div>
                    </div>
                    <div data-ml-tip class="pointer-events-none absolute z-20 hidden min-w-[150px] -translate-x-1/2 -translate-y-full rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[10px] shadow-lg backdrop-blur"></div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                    <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <p class="text-[10px] font-bold uppercase text-slate-400">MAE</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ isset($forecast['metrics']['mae']) ? number_format((float) $forecast['metrics']['mae'], 2, ',', '.') : '—' }}</p>
                    </div>
                    <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <p class="text-[10px] font-bold uppercase text-slate-400">RMSE</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ isset($forecast['metrics']['rmse']) ? number_format((float) $forecast['metrics']['rmse'], 2, ',', '.') : '—' }}</p>
                    </div>
                    <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <p class="text-[10px] font-bold uppercase text-slate-400">MAPE</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ isset($forecast['metrics']['mape']) ? number_format((float) $forecast['metrics']['mape'], 1, ',', '.').'%' : '—' }}</p>
                    </div>
                    <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
                        <p class="text-[10px] font-bold uppercase text-slate-400">R²</p>
                        <p class="text-sm font-bold text-slate-800 mt-1">{{ isset($forecast['metrics']['r2']) ? number_format((float) $forecast['metrics']['r2'], 3, ',', '.') : '—' }}</p>
                    </div>
                </div>
            </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm mb-6 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h3 class="font-bold text-slate-800">Risiko Stok & Reorder Point</h3>
                    <p class="text-xs text-slate-500 mt-0.5">{{ $stock['note'] ?? '' }}</p>
                </div>
                <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-amber-50 text-amber-700">Monte Carlo</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full min-w-[860px] text-left">
                    <thead class="bg-slate-50">
                        <tr>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Produk</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Stok</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Permintaan/Hari</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Hari Habis</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Prob. Habis</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Reorder Point</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">Saran Restock</th>
                            <th class="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-center">Risiko</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @forelse ($stock['products'] ?? [] as $product)
                            <tr>
                                <td class="px-4 py-3">
                                    <p class="text-sm font-semibold text-slate-800">{{ $product['nama'] }}</p>
                                    <p class="text-[11px] text-slate-400">Minimal {{ $product['stok_minimal'] }} {{ $product['satuan'] }}</p>
                                </td>
                                <td class="px-4 py-3 text-right text-sm font-bold text-slate-800">{{ number_format((float) $product['stok'], 0, ',', '.') }}</td>
                                <td class="px-4 py-3 text-right text-sm text-slate-700">{{ number_format((float) $product['permintaan_harian'], 2, ',', '.') }}</td>
                                <td class="px-4 py-3 text-right text-sm text-slate-700">{{ $product['hari_habis'] !== null ? number_format((float) $product['hari_habis'], 1, ',', '.') : '—' }}</td>
                                <td class="px-4 py-3 text-right">
                                    <div class="inline-flex items-center gap-2">
                                        <div class="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div class="h-full rounded-full {{ $product['probabilitas_habis'] >= 70 ? 'bg-rose-500' : ($product['probabilitas_habis'] >= 40 ? 'bg-orange-500' : 'bg-emerald-500') }}" style="width: {{ min(100, (float) $product['probabilitas_habis']) }}%"></div>
                                        </div>
                                        <span class="text-xs font-bold text-slate-700">{{ number_format((float) $product['probabilitas_habis'], 1, ',', '.') }}%</span>
                                    </div>
                                </td>
                                <td class="px-4 py-3 text-right text-sm text-slate-700">{{ number_format((float) $product['reorder_point'], 0, ',', '.') }}</td>
                                <td class="px-4 py-3 text-right text-sm font-bold text-emerald-700">{{ number_format((float) $product['rekomendasi_restock'], 0, ',', '.') }}</td>
                                <td class="px-4 py-3 text-center">
                                    <span class="inline-flex text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border {{ $riskClass[$product['risiko']] ?? 'bg-slate-100 text-slate-600 border-slate-200' }}">
                                        {{ ucfirst($product['risiko']) }}
                                    </span>
                                </td>
                            </tr>
                        @empty
                            <tr><td colspan="8" class="px-4 py-6 text-center text-sm text-slate-500">Belum ada produk aktif.</td></tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-100">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h3 class="font-bold text-slate-800">Segmentasi Pelanggan</h3>
                            <p class="text-xs text-slate-500 mt-0.5">{{ $segments['note'] ?? '' }}</p>
                        </div>
                        <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-blue-50 text-blue-700">{{ $segments['method'] ?? '-' }}</span>
                    </div>
                </div>
                <div class="p-5">
                    @if (! empty($segments['summary']))
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
                            @foreach ($segments['summary'] as $segment)
                                <div class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                                    <div class="flex items-center gap-1.5">
                                        <span class="w-2 h-2 rounded-full" style="background: {{ $segment['color'] }}"></span>
                                        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">{{ $segment['label'] }}</p>
                                    </div>
                                    <p class="text-lg font-bold text-slate-800 mt-1">{{ $segment['count'] }}<span class="text-[10px] font-medium text-slate-400"> pelanggan</span></p>
                                    <p class="text-[10px] text-slate-500">Rp {{ number_format((float) $segment['avg_monetary'], 0, ',', '.') }} rata-rata</p>
                                </div>
                            @endforeach
                        </div>

                        <div class="relative h-64 rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50 to-white overflow-hidden">
                            <div class="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200"></div>
                            <div class="absolute inset-y-0 left-1/2 border-l border-dashed border-slate-200"></div>
                            @foreach ($segmentPoints as $point)
                                @php
                                    $left = (($point['x'] - $minX) / $rangeX) * 100;
                                    $bottom = (($point['y'] - $minY) / $rangeY) * 100;
                                    $color = $segmentColors[$point['segmen']] ?? '#64748b';
                                @endphp
                                <span class="absolute w-2.5 h-2.5 rounded-full ring-2 ring-white shadow-sm -translate-x-1/2 translate-y-1/2 hover:scale-150 transition"
                                      style="left: {{ max(2, min(98, $left)) }}%; bottom: {{ max(2, min(98, $bottom)) }}%; background: {{ $color }}"
                                      title="{{ $point['nama'] }} · {{ $point['segmen'] }} · {{ $point['frequency'] }}x · Rp {{ number_format((float) $point['monetary'], 0, ',', '.') }}"></span>
                            @endforeach
                            <span class="absolute bottom-2 left-3 text-[9px] text-slate-400">{{ $segments['chart']['x_label'] ?? 'X' }}</span>
                            <span class="absolute top-2 left-2 text-[9px] text-slate-400">{{ $segments['chart']['y_label'] ?? 'Y' }}</span>
                        </div>
                        <div class="flex flex-wrap gap-3 mt-3">
                            @foreach ($segments['summary'] as $segment)
                                <span class="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
                                    <span class="w-2 h-2 rounded-full" style="background: {{ $segment['color'] }}"></span>{{ $segment['label'] }}
                                </span>
                            @endforeach
                        </div>
                    @else
                        <p class="text-sm text-slate-500">Belum ada pelanggan dengan pesanan untuk disegmentasi.</p>
                    @endif
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-100">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h3 class="font-bold text-slate-800">Prediksi Churn</h3>
                            <p class="text-xs text-slate-500 mt-0.5">{{ $churn['note'] ?? '' }}</p>
                        </div>
                        <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-rose-50 text-rose-700">{{ $churn['method'] ?? '-' }}</span>
                    </div>
                </div>
                <div class="p-5">
                    <div class="grid grid-cols-3 gap-2 mb-4">
                        <div class="rounded-xl bg-rose-50 border border-rose-100 p-3 text-center">
                            <p class="text-[10px] font-bold uppercase text-rose-700">Tinggi</p>
                            <p class="text-lg font-bold text-rose-700">{{ $churn['distribution']['tinggi'] ?? 0 }}</p>
                        </div>
                        <div class="rounded-xl bg-amber-50 border border-amber-100 p-3 text-center">
                            <p class="text-[10px] font-bold uppercase text-amber-700">Sedang</p>
                            <p class="text-lg font-bold text-amber-700">{{ $churn['distribution']['sedang'] ?? 0 }}</p>
                        </div>
                        <div class="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-center">
                            <p class="text-[10px] font-bold uppercase text-emerald-700">Rendah</p>
                            <p class="text-lg font-bold text-emerald-700">{{ $churn['distribution']['rendah'] ?? 0 }}</p>
                        </div>
                    </div>

                    @if (! empty($churn['metrics']))
                        <div class="grid grid-cols-3 gap-2 mb-4 text-center">
                            <div class="rounded-lg bg-slate-50 p-2"><p class="text-[9px] uppercase text-slate-400">AUC</p><p class="text-xs font-bold text-slate-700">{{ $churn['metrics']['roc_auc'] ?? '—' }}</p></div>
                            <div class="rounded-lg bg-slate-50 p-2"><p class="text-[9px] uppercase text-slate-400">Recall</p><p class="text-xs font-bold text-slate-700">{{ $churn['metrics']['recall'] ?? '—' }}</p></div>
                            <div class="rounded-lg bg-slate-50 p-2"><p class="text-[9px] uppercase text-slate-400">F1</p><p class="text-xs font-bold text-slate-700">{{ $churn['metrics']['f1'] ?? '—' }}</p></div>
                        </div>
                    @endif

                    <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
                        @forelse (array_slice($churn['at_risk'] ?? [], 0, 10) as $customer)
                            <div class="rounded-xl border border-slate-100 p-3 hover:bg-slate-50/60 transition">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="text-xs font-bold text-slate-800 truncate">{{ $customer['nama'] }}</p>
                                        <p class="text-[10px] text-slate-400">{{ $customer['kode'] }} · {{ $customer['frequency'] }}x pesanan · {{ $customer['recency_days'] }} hari lalu</p>
                                    </div>
                                    <span class="text-xs font-bold {{ $customer['risk'] === 'tinggi' ? 'text-rose-700' : ($customer['risk'] === 'sedang' ? 'text-amber-700' : 'text-emerald-700') }}">{{ $customer['probability'] }}%</span>
                                </div>
                                <div class="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                    <div class="h-full rounded-full {{ $customer['risk'] === 'tinggi' ? 'bg-rose-500' : ($customer['risk'] === 'sedang' ? 'bg-amber-500' : 'bg-emerald-500') }}" style="width: {{ min(100, (float) $customer['probability']) }}%"></div>
                                </div>
                                <p class="text-[10px] text-slate-500 mt-1.5">{{ implode(' · ', $customer['reasons'] ?? []) }}</p>
                            </div>
                        @empty
                            <p class="text-sm text-slate-500">Belum ada pelanggan berisiko.</p>
                        @endforelse
                    </div>
                </div>
            </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-100">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h3 class="font-bold text-slate-800">Deteksi Anomali</h3>
                            <p class="text-xs text-slate-500 mt-0.5">{{ $anomalies['note'] ?? '' }}</p>
                        </div>
                        <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-violet-50 text-violet-700">{{ $anomalies['method'] ?? '-' }}</span>
                    </div>
                </div>
                <div class="divide-y divide-slate-100">
                    @forelse ($anomalies['items'] ?? [] as $item)
                        <div class="px-5 py-3 flex items-start gap-3">
                            <span class="w-8 h-8 rounded-lg {{ $item['direction'] === 'lonjakan' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-700' }} flex items-center justify-center shrink-0">
                                <x-icon :name="$item['direction'] === 'lonjakan' ? 'chart' : 'alert'" class="w-4 h-4" />
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center justify-between gap-2">
                                    <p class="text-xs font-bold text-slate-800">{{ \Carbon\Carbon::parse($item['date'])->format('d M Y') }}</p>
                                    <span class="text-[10px] font-bold uppercase {{ $item['direction'] === 'lonjakan' ? 'text-violet-600' : 'text-amber-700' }}">{{ $item['direction'] }}</span>
                                </div>
                                <p class="text-[11px] text-slate-500 mt-0.5">{{ $item['explanation'] }}</p>
                                <p class="text-[10px] text-slate-400 mt-1">Rp {{ number_format((float) $item['revenue'], 0, ',', '.') }} · {{ $item['qty'] }} tabung · {{ $item['orders'] }} pesanan · skor {{ $item['score'] }}</p>
                            </div>
                        </div>
                    @empty
                        <div class="px-5 py-8 text-center text-sm text-slate-500">Tidak ada anomali signifikan pada periode ini.</div>
                    @endforelse
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-100">
                    <h3 class="font-bold text-slate-800">Registry Model</h3>
                    <p class="text-xs text-slate-500 mt-0.5">Versi artefak, metode, dan metrik evaluasi terakhir.</p>
                </div>
                <div class="p-5 space-y-3">
                    @forelse ($modelList as $key => $model)
                        <div class="rounded-xl border border-slate-100 p-3">
                            <div class="flex items-center justify-between gap-2">
                                <p class="text-xs font-bold text-slate-800">{{ $model['label'] ?? ucfirst($key) }}</p>
                                <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{{ $model['method'] ?? '-' }}</span>
                            </div>
                            <div class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                                @if (! empty($model['metrics']))
                                    @foreach ($model['metrics'] as $metric => $value)
                                        <span>{{ strtoupper($metric) }}: <strong class="text-slate-700">{{ is_numeric($value) ? number_format((float) $value, 3, ',', '.') : $value }}</strong></span>
                                    @endforeach
                                @else
                                    <span>Fallback / belum ada metrik evaluasi.</span>
                                @endif
                                @if (! empty($model['saved_at']))
                                    <span>Disimpan {{ \Carbon\Carbon::parse($model['saved_at'])->diffForHumans() }}</span>
                                @endif
                            </div>
                        </div>
                    @empty
                        <p class="text-sm text-slate-500">Belum ada artefak model.</p>
                    @endforelse
                    <div class="rounded-xl bg-slate-900 text-slate-200 p-3 text-[10px] leading-relaxed">
                        <p class="font-bold text-white">Catatan penggunaan</p>
                        <p class="mt-1 text-slate-300">Prediksi adalah alat bantu. Keputusan restock, promo, dan tindakan pelanggan tetap perlu diverifikasi dengan kondisi lapangan.</p>
                    </div>
                </div>
            </div>
        </div>
    @endif
</div>

@push('scripts')
<script>
document.querySelectorAll('[data-ml-chart]').forEach((wrap) => {
    const tip = wrap.querySelector('[data-ml-tip]');
    if (!tip) return;
    const show = (event) => {
        const point = event.currentTarget;
        const wrapRect = wrap.getBoundingClientRect();
        const pointRect = point.getBoundingClientRect();
        const isForecast = point.dataset.kind === 'Prediksi';
        tip.replaceChildren();
        const kind = document.createElement('div');
        kind.className = `text-[9px] font-bold uppercase tracking-wide ${isForecast ? 'text-emerald-600' : 'text-slate-500'}`;
        kind.textContent = point.dataset.kind;
        const date = document.createElement('div');
        date.className = 'mt-0.5 font-semibold text-slate-700';
        date.textContent = point.dataset.date;
        const value = document.createElement('div');
        value.className = 'mt-1 text-sm font-bold text-slate-900';
        value.textContent = point.dataset.value;
        tip.append(kind, date, value);
        if (point.dataset.range) {
            const range = document.createElement('div');
            range.className = 'mt-0.5 text-slate-500';
            range.textContent = point.dataset.range;
            tip.append(range);
        }
        tip.style.left = `${pointRect.left + pointRect.width / 2 - wrapRect.left}px`;
        tip.style.top = `${pointRect.top - wrapRect.top - 6}px`;
        tip.classList.remove('hidden');
    };
    wrap.querySelectorAll('[data-ml-point]').forEach((point) => {
        point.addEventListener('mouseenter', show);
        point.addEventListener('mouseleave', () => tip.classList.add('hidden'));
    });
});
</script>
@endpush
@endsection
