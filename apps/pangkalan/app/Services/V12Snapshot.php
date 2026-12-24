<?php

namespace App\Services;

use App\Models\DetailPesanan;
use App\Models\Pelanggan;
use App\Models\Pesanan;
use App\Models\Produk;
use App\Models\Transaksi;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

class V12Snapshot
{
    private const VARIANTS = ['LPG 3 kg (Melon)', 'Bright Gas 5.5 kg', 'Elpiji 12 kg'];

    private const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    private const MONTH_NAMES = [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    private const ACTIVE_STATUSES = ['menunggu', 'menunggu_konfirmasi', 'diproses', 'dikirim', 'dalam_perjalanan'];

    public function build(User $user): array
    {
        $now = now();
        $today = $now->copy()->startOfDay();
        $isWarga = $user->role === 'warga';
        $pelanggan = $isWarga ? Pelanggan::where('user_id', $user->id)->first() : null;
        $pelangganId = $pelanggan?->id;
        $orderIds = [];
        if ($isWarga && $pelangganId) {
            $orderIds = Pesanan::where('pelanggan_id', $pelangganId)->pluck('id')->map(fn ($id) => (int) $id)->all();
        }

        $scopeOrders = function (Builder $query) use ($isWarga, $pelangganId) {
            if (! $isWarga) {
                return $query;
            }
            if (! $pelangganId) {
                return $query->whereRaw('1 = 0');
            }

            return $query->where('pelanggan_id', $pelangganId);
        };

        $scopeTx = function (Builder $query) use ($isWarga, $user, $orderIds) {
            if (! $isWarga) {
                return $query;
            }

            return $query->where(function (Builder $inner) use ($user, $orderIds) {
                $inner->where('user_id', $user->id);
                if ($orderIds !== []) {
                    $inner->orWhereIn('pesanan_id', $orderIds);
                }
            });
        };

        $txSum = function (string $jenis, ?string $from = null, ?string $to = null) use ($scopeTx) {
            $query = $scopeTx(Transaksi::query())->where('jenis', $jenis);
            if ($from !== null && $to !== null) {
                $query->whereBetween('tanggal', [$from, $to]);
            }

            return (float) $query->sum('nominal');
        };

        $orderSum = function (?string $from = null, ?string $to = null, array $excludeCancelled = []) use ($scopeOrders) {
            $query = $scopeOrders(Pesanan::query())->where('status', '!=', 'dibatalkan');
            if ($from !== null && $to !== null) {
                $query->whereBetween('tanggal', [$from, $to]);
            }
            if ($excludeCancelled !== []) {
                $query->whereNotIn('status', $excludeCancelled);
            }

            return (float) $query->sum('total');
        };

        $incomeRange = function (?string $from = null, ?string $to = null) use ($isWarga, $txSum) {
            return $isWarga ? 0.0 : $txSum('pemasukan', $from, $to);
        };
        $expenseRange = function (?string $from = null, ?string $to = null) use ($isWarga, $txSum, $orderSum) {
            return $isWarga ? $orderSum($from, $to) : $txSum('pengeluaran', $from, $to);
        };

        $qtyRange = function (string $from, string $to) use ($scopeOrders, $isWarga, $pelangganId) {
            $detailQuery = DetailPesanan::query()
                ->whereHas('pesanan', function (Builder $query) use ($from, $to, $isWarga, $pelangganId) {
                    $query->whereBetween('tanggal', [$from, $to])->where('status', '!=', 'dibatalkan');
                    if ($isWarga) {
                        $pelangganId
                            ? $query->where('pelanggan_id', $pelangganId)
                            : $query->whereRaw('1 = 0');
                    }
                });

            return (int) $detailQuery->sum('jumlah');
        };

        $currentStart = $now->copy()->startOfMonth();
        $currentEnd = $now->copy()->endOfMonth();
        $prevStart = $now->copy()->subMonthNoOverflow()->startOfMonth();
        $prevEnd = $now->copy()->subMonthNoOverflow()->endOfMonth();

        $currentIncome = $incomeRange($currentStart->toDateString(), $currentEnd->toDateString());
        $currentExpense = $expenseRange($currentStart->toDateString(), $currentEnd->toDateString());
        $prevIncome = $incomeRange($prevStart->toDateString(), $prevEnd->toDateString());
        $prevExpense = $expenseRange($prevStart->toDateString(), $prevEnd->toDateString());
        $allTimeIncome = $incomeRange();
        $allTimeExpense = $expenseRange();
        $cashBalance = $isWarga
            ? (float) ($pelanggan?->saldo ?? 0)
            : ($allTimeIncome - $allTimeExpense);

        $products = Produk::where('is_aktif', true)->orderBy('nama_produk')->get();
        $variantOf = function (?string $name): string {
            $lower = strtolower((string) $name);
            if (preg_match('/5[.,]5\s*kg|bright\s*gas|bright/', $lower)) {
                return self::VARIANTS[1];
            }
            if (preg_match('/\b12\s*kg\b|\belpiji\s*12\b/', $lower)) {
                return self::VARIANTS[2];
            }
            if (preg_match('/\b3\s*kg\b|\b3kg\b|melon/', $lower)) {
                return self::VARIANTS[0];
            }

            return 'Non-Tabung / Operasional';
        };

        $stockSummary = [];
        foreach (self::VARIANTS as $variant) {
            $matching = $products->filter(fn (Produk $produk) => $variantOf($produk->nama_produk) === $variant)->values();
            $full = (int) $matching->sum('stok');
            $minimal = (int) ($matching->min('stok_minimal') ?? 0);
            $maxCapacity = $matching->isEmpty() ? 0 : max($full, $minimal * 3 * $matching->count(), $full + 1);
            $stockSummary[] = [
                'variant' => $variant,
                'full_cylinders' => $full,
                'empty_cylinders' => 0,
                'max_capacity' => $maxCapacity,
                'unit_price' => (float) ($matching->first()->harga_jual ?? 0),
                'low_stock' => $matching->isNotEmpty() && $matching->contains(fn (Produk $produk) => $produk->stok <= $produk->stok_minimal),
                'pangkalan_count' => $matching->count(),
            ];
        }
        $totalFull = array_sum(array_column($stockSummary, 'full_cylinders'));
        $alerts = [];

        $activeOrders = (int) $scopeOrders(Pesanan::query())->whereIn('status', self::ACTIVE_STATUSES)->count();
        $ordersDone = (int) $scopeOrders(Pesanan::query())->where('status', 'selesai')->count();

        $weekly = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = $today->copy()->subDays($i);
            $date = $day->toDateString();
            $income = $incomeRange($date, $date);
            $expense = $expenseRange($date, $date);
            $top = $scopeTx(Transaksi::query())
                ->whereDate('tanggal', $date)
                ->orderByDesc('nominal')
                ->value('keterangan');
            $weekly[] = [
                'day' => self::DAY_NAMES[$day->dayOfWeek],
                'date' => $date,
                'label' => self::DAY_NAMES[$day->dayOfWeek],
                'income' => round($income, 2),
                'expense' => round($expense, 2),
                'net' => round($income - $expense, 2),
                'cylinders' => $qtyRange($date, $date),
                'top_item' => $top ?: 'Belum ada transaksi',
            ];
        }

        $cashflow = [];
        for ($offset = 6; $offset >= 0; $offset--) {
            $anchor = $now->copy()->startOfMonth()->subMonthsNoOverflow($offset);
            $from = $anchor->copy()->startOfMonth()->toDateString();
            $to = $anchor->copy()->endOfMonth()->toDateString();
            $income = $incomeRange($from, $to);
            $expense = $expenseRange($from, $to);
            $label = self::MONTH_NAMES[(int) $anchor->month].' '.$anchor->year;
            $cashflow[] = [
                'month' => $anchor->format('Y-m'),
                'name' => $label,
                'label' => $label,
                'income' => round($income, 2),
                'expense' => round($expense, 2),
                'net' => round($income - $expense, 2),
            ];
        }

        $mixStart = $today->copy()->subDays(89)->toDateString();
        $mixEnd = $today->toDateString();
        $mixRows = DetailPesanan::query()
            ->with('produk:id,nama_produk')
            ->whereHas('pesanan', function (Builder $query) use ($mixStart, $mixEnd, $scopeOrders) {
                $scopeOrders($query)->whereBetween('tanggal', [$mixStart, $mixEnd])->where('status', '!=', 'dibatalkan');
            })
            ->get();
        $mixValues = array_fill_keys(self::VARIANTS, 0.0);
        foreach ($mixRows as $row) {
            $variant = $variantOf($row->produk?->nama_produk);
            if (array_key_exists($variant, $mixValues)) {
                $mixValues[$variant] += (float) $row->jumlah;
            }
        }
        $mix = [];
        foreach (self::VARIANTS as $variant) {
            $mix[] = ['name' => $variant, 'value' => round($mixValues[$variant], 1), 'variant' => $variant];
        }

        $toDate = $today->copy();
        $from14 = $toDate->copy()->subDays(13);
        $income14 = $incomeRange($from14->toDateString(), $toDate->toDateString());
        $expense14 = $expenseRange($from14->toDateString(), $toDate->toDateString());
        $dailyBurn = $expense14 / 14;
        $qty14 = $qtyRange($from14->toDateString(), $toDate->toDateString());
        $qtyPerDay = $qty14 / 14;

        $rawWave = [];
        for ($i = 23; $i >= 0; $i--) {
            $date = $today->copy()->subDays($i)->toDateString();
            $rawWave[] = $incomeRange($date, $date) - $expenseRange($date, $date);
        }
        $waveform = [];
        if (count($rawWave) === 0 || max($rawWave) === min($rawWave)) {
            for ($index = 0; $index < 24; $index++) {
                $waveform[] = round(0.52 + 0.22 * sin($index * 0.7) + 0.08 * sin($index * 2.1), 4);
            }
        } else {
            $low = min($rawWave);
            $span = max($rawWave) - $low ?: 1.0;
            foreach ($rawWave as $value) {
                $waveform[] = round(0.12 + (($value - $low) / $span) * 0.78, 4);
            }
        }

        $netRatio = $income14 > 0 ? ($income14 - $expense14) / $income14 : 0.0;
        $healthScore = (int) round(max(5, min(98, 72 + $netRatio * 25 - min(18, count($alerts) * 3) + min(12, $totalFull / max(1, count(self::VARIANTS)) * 0.1))));

        $vitals = [
            'health_score' => $healthScore,
            'daily_burn' => round($dailyBurn, 2),
            'stock_runway_days' => round(min(999, $qtyPerDay > 0 ? $totalFull / $qtyPerDay : 999), 1),
            'cash_runway_days' => round(min(999, $dailyBurn > 0 && $cashBalance > 0 ? $cashBalance / $dailyBurn : 0), 1),
            'waveform' => $waveform,
            'alerts' => $alerts,
            'income_14d' => round($income14, 2),
            'expense_14d' => round($expense14, 2),
            'cash_balance' => round($cashBalance, 2),
            'active_orders' => $activeOrders,
        ];

        $recentTxRows = $scopeTx(Transaksi::query())
            ->with('kasir:id,name')
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->limit(8)
            ->get();
        $txOrderIds = $recentTxRows->pluck('pesanan_id')->filter()->unique()->values()->all();
        $txQtyByOrder = $txOrderIds === []
            ? []
            : DetailPesanan::query()
                ->whereIn('pesanan_id', $txOrderIds)
                ->selectRaw('pesanan_id, COALESCE(SUM(jumlah), 0) as qty')
                ->groupBy('pesanan_id')
                ->pluck('qty', 'pesanan_id')
                ->all();
        $recentTransactions = [];
        foreach ($recentTxRows as $row) {
            $isIncome = $row->jenis === 'pemasukan';
            $variant = $variantOf($row->kategori.' '.$row->keterangan);
            if ($variant === 'Non-Tabung / Operasional' && $isIncome && str_contains(strtolower((string) $row->kategori), 'penjualan')) {
                $variant = self::VARIANTS[0];
            }
            $recentTransactions[] = [
                'id' => (int) $row->id,
                'user_id' => (int) $row->user_id,
                'user_name' => $row->kasir?->name,
                'title' => $row->keterangan ?: ($row->kategori ?: $row->nomor_transaksi),
                'amount' => (float) $row->nominal,
                'type' => $isIncome ? 'income' : 'expense',
                'category' => (string) $row->kategori,
                'cylinder_variant' => $variant,
                'cylinder_qty' => $row->pesanan_id ? (int) ($txQtyByOrder[$row->pesanan_id] ?? 0) : 0,
                'payment_method' => str_contains(strtolower((string) $row->keterangan), 'transfer') ? 'Transfer Bank' : 'Tunai / Cash',
                'counterparty_name' => '',
                'notes' => $row->keterangan,
                'tags' => [],
                'is_anomaly' => false,
                'is_anomaly_reviewed' => false,
                'anomaly_score' => 0.0,
                'anomaly_reason' => null,
                'ml_confidence' => 0.0,
                'source' => 'manual',
                'transaction_date' => Carbon::parse($row->tanggal)->startOfDay()->toIso8601String(),
                'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
                'order_id' => $row->pesanan_id ? (int) $row->pesanan_id : null,
            ];
        }

        $statusMap = [
            'menunggu' => 'Menunggu',
            'menunggu_konfirmasi' => 'Menunggu',
            'diproses' => 'Diproses',
            'dikirim' => 'Diantar',
            'dalam_perjalanan' => 'Diantar',
            'selesai' => 'Selesai',
            'dibatalkan' => 'Dibatalkan',
        ];
        $recentOrderRows = $scopeOrders(Pesanan::query())
            ->with(['pelanggan:id,nama,alamat,user_id', 'detail.produk:id,nama_produk'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(8)
            ->get();
        $recentOrders = [];
        foreach ($recentOrderRows as $order) {
            $firstDetail = $order->detail->first();
            $variant = $variantOf($firstDetail?->produk?->nama_produk);
            if ($variant === 'Non-Tabung / Operasional') {
                $variant = self::VARIANTS[0];
            }
            $status = $statusMap[$order->status] ?? 'Menunggu';
            $completedAt = $status === 'Selesai' ? Carbon::parse($order->updated_at)->toIso8601String() : null;
            $recentOrders[] = [
                'id' => (int) $order->id,
                'order_code' => (string) $order->nomor_pesanan,
                'warga_id' => (int) ($order->pelanggan?->user_id ?? $order->pelanggan_id),
                'warga_name' => $order->pelanggan?->nama,
                'nik_verified' => true,
                'stock_id' => (int) ($firstDetail?->produk_id ?? 0),
                'cylinder_variant' => $variant,
                'quantity' => (int) $order->detail->sum('jumlah'),
                'total_price' => (float) $order->total,
                'payment_method' => 'Tunai / Cash',
                'status' => $status,
                'delivery_address' => $order->alamat_pengiriman ?: ($order->pelanggan?->alamat ?: 'Ambil di pangkalan'),
                'destination_lat' => null,
                'destination_lon' => null,
                'origin_lat' => null,
                'origin_lon' => null,
                'courier_name' => '',
                'courier_lat' => null,
                'courier_lon' => null,
                'courier_accuracy_m' => null,
                'courier_located_at' => null,
                'dispatched_at' => null,
                'notes' => $order->catatan,
                'pangkalan_name' => 'E-LPG Rayhan',
                'created_at' => Carbon::parse($order->created_at)->toIso8601String(),
                'updated_at' => Carbon::parse($order->updated_at)->toIso8601String(),
                'completed_at' => $completedAt,
            ];
        }

        $growth = $isWarga
            ? $this->periodDelta($currentExpense, $prevExpense)
            : $this->periodDelta($currentIncome - $currentExpense, $prevIncome - $prevExpense);

        $hero = $isWarga
            ? [
                'value' => round($currentExpense, 2),
                'balance' => round($currentExpense, 2),
                'growth' => $growth,
                'label' => 'Total Belanja & Kuota Gas',
                'subtitle' => 'Belanja bulan ini '.$this->rupiah($currentExpense),
                'cash_balance' => round($cashBalance, 2),
                'current_income' => 0.0,
                'current_expense' => round($currentExpense, 2),
                'monthly_spent' => round($currentExpense, 2),
                'remaining_quota' => 0,
            ]
            : [
                'value' => round($cashBalance, 2),
                'balance' => round($cashBalance, 2),
                'growth' => $growth,
                'label' => 'Saldo Kas Agen / Pangkalan',
                'subtitle' => 'Pemasukan '.$this->rupiah($currentIncome).' · Pengeluaran '.$this->rupiah($currentExpense),
                'cash_balance' => round($cashBalance, 2),
                'current_income' => round($currentIncome, 2),
                'current_expense' => round($currentExpense, 2),
                'monthly_spent' => round($currentExpense, 2),
                'remaining_quota' => 0,
            ];

        if ($isWarga) {
            $kpis = [
                [
                    'key' => 'spending',
                    'label' => 'Total Belanja Bulan Ini',
                    'value' => round($currentExpense, 2),
                    'delta' => $growth,
                    'format' => 'currency',
                    'hint' => 'Pembelian LPG & operasional rumah tangga',
                    'trend_inverse' => true,
                ],
                [
                    'key' => 'orders',
                    'label' => 'Pesanan Aktif',
                    'value' => $activeOrders,
                    'delta' => 0.0,
                    'format' => 'number',
                    'hint' => 'Menunggu, diproses, dan dalam pengantaran',
                ],
                [
                    'key' => 'orders_done',
                    'label' => 'Pesanan Selesai Bulan Ini',
                    'value' => $ordersDone,
                    'delta' => 0.0,
                    'format' => 'number',
                    'hint' => 'Tabung isi sudah diantar & tabung kosong tukar',
                ],
            ];
        } else {
            $kpis = [
                [
                    'key' => 'income',
                    'label' => 'Total Pemasukan Penjualan',
                    'value' => round($currentIncome, 2),
                    'delta' => $this->periodDelta($currentIncome, $prevIncome),
                    'format' => 'currency',
                    'hint' => 'Penjualan 3 kg, Bright Gas, 12 kg, deposit, insentif',
                ],
                [
                    'key' => 'expense',
                    'label' => 'Total Pengeluaran Operasional',
                    'value' => round($currentExpense, 2),
                    'delta' => $this->periodDelta($currentExpense, $prevExpense),
                    'format' => 'currency',
                    'hint' => 'LO, armada, upah, perawatan, retribusi',
                    'trend_inverse' => true,
                ],
                [
                    'key' => 'stock',
                    'label' => 'Stok Tabung Tersedia',
                    'value' => $totalFull,
                    'delta' => 0.0,
                    'format' => 'number',
                    'hint' => '3 kg · Bright Gas 5.5 kg · Elpiji 12 kg',
                    'breakdown' => [
                        '3kg '.$stockSummary[0]['full_cylinders'],
                        '5.5kg '.$stockSummary[1]['full_cylinders'],
                        '12kg '.$stockSummary[2]['full_cylinders'],
                    ],
                ],
                [
                    'key' => 'alerts',
                    'label' => 'Peringatan Kritis & Anomali',
                    'value' => count($alerts),
                    'delta' => 0.0,
                    'format' => 'number',
                    'hint' => 'Indikasi penimbunan, nominal, volume, dan waktu di luar pola',
                    'trend_inverse' => true,
                ],
            ];
        }

        return [
            'source' => 'mysql',
            'generated_at' => now()->toIso8601String(),
            'hero' => $hero,
            'kpis' => $kpis,
            'weekly' => $weekly,
            'cashflow' => $cashflow,
            'mix' => $mix,
            'vitals' => $vitals,
            'recent_transactions' => $recentTransactions,
            'recent_orders' => $recentOrders,
            'alerts' => $alerts,
            'stock_summary' => $stockSummary,
            'period' => [
                'month' => $now->format('Y-m'),
                'start' => $currentStart->copy()->startOfDay()->toIso8601String(),
                'end' => $currentEnd->copy()->endOfDay()->toIso8601String(),
            ],
        ];
    }

    private function periodDelta(float $current, float $previous): float
    {
        if ($previous == 0.0) {
            return $current > 0 ? 100.0 : 0.0;
        }

        return round(($current - $previous) / abs($previous) * 100.0, 1);
    }

    private function rupiah(float|int $value): string
    {
        return 'Rp '.number_format((float) $value, 0, ',', '.');
    }
}
