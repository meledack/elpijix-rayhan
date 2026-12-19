import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  Flame,
  History,
  Layers,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/Feedback";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAuditTrail, useMonthlyReport } from "@/hooks/queries";
import { reportApi } from "@/lib/api";
import { extractErrorMessage } from "@/lib/client";
import { CATEGORY_COLORS } from "@/lib/constants";
import { cn, formatCompact, formatCurrency, formatDate, formatNumber, formatPercent, relativeTime } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { hapticTap } from "@/lib/native";
import { useUiStore } from "@/stores/uiStore";
import type { HeatmapResponse, TrendResponse } from "@/lib/types";

type ReportView = "monthly" | "trends" | "heatmap" | "audit";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const ACTION_LABELS: Record<string, string> = {
  CREATE_TRANSACTION: "Transaksi dibuat",
  UPDATE_TRANSACTION: "Transaksi diubah",
  DELETE_TRANSACTION: "Transaksi dihapus",
  BULK_DELETE_TRANSACTIONS: "Bulk delete",
  CREATE_BUDGET: "Budget dibuat",
  UPDATE_BUDGET: "Budget diubah",
  DELETE_BUDGET: "Budget dihapus",
  CREATE_GOAL: "Target dibuat",
  UPDATE_GOAL: "Target diubah",
  DELETE_GOAL: "Target dihapus",
  GOAL_DEPOSIT: "Deposit target",
  GOAL_WITHDRAW: "Withdraw target",
  CREATE_RECURRING: "Recurring dibuat",
  UPDATE_RECURRING: "Recurring diubah",
  DELETE_RECURRING: "Recurring dihapus",
  PROCESS_RECURRING: "Recurring diproses",
  ML_RETRAIN: "Model retrain",
  ML_ANOMALY_DISMISS: "Anomali review",
  ML_ANOMALY_RESCAN: "Anomali rescan",
  REPORT_MONTHLY: "Laporan bulanan",
  REPORT_STATEMENT_JSON: "Statement JSON",
  LOGIN: "Login",
  REGISTER: "Registrasi",
  UPDATE_PREFERENCES: "Preferensi diubah",
};

function ChartTip({
  active,
  payload,
  label,
  currency = true,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string | number;
  currency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-obsidian/95 px-3 py-2 shadow-2xl backdrop-blur-xl">
      {label !== undefined ? <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</p> : null}
      {payload.map((entry) => (
        <div key={`${entry.name}-${entry.value}`} className="flex items-center gap-2 py-0.5 text-[11px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-slate-400">{entry.name}</span>
          <span className="ml-auto font-mono font-medium text-slate-100">
            {currency ? formatCurrency(Number(entry.value ?? 0)) : formatNumber(Number(entry.value ?? 0))}
          </span>
        </div>
      ))}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  delta,
  icon: Icon,
  accent,
  sub,
}: {
  label: string;
  value: number;
  delta?: number;
  icon: typeof Wallet;
  accent: "teal" | "emerald" | "crimson" | "violet";
  sub: string;
}) {
  const tones = {
    teal: "border-teal/20 bg-teal/[0.06] text-teal",
    emerald: "border-emerald/20 bg-emerald/[0.06] text-emerald",
    crimson: "border-crimson/20 bg-crimson/[0.06] text-crimson",
    violet: "border-violet/20 bg-violet/[0.06] text-violet-300",
  };
  const positive = (delta ?? 0) >= 0;
  return (
    <Card padded={false} className="p-4" accent={accent}>
      <div className="flex items-start justify-between">
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border", tones[accent])}>
          <Icon className="h-4 w-4" />
        </span>
        {typeof delta === "number" ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 font-mono text-[9px]",
              positive ? "border-emerald/25 bg-emerald/10 text-emerald" : "border-crimson/25 bg-crimson/10 text-crimson",
            )}
          >
            {positive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
            {delta >= 0 ? "+" : ""}
            {delta.toFixed(1)}%
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="kpi-value mt-0.5 text-xl font-bold text-white">
        <CountUp value={value} format={(number) => formatCurrency(number)} />
      </p>
      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">{sub}</p>
    </Card>
  );
}

export function ReportsPage() {
  const now = new Date();
  const [view, setView] = useState<ReportView>("monthly");
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [trendMonths, setTrendMonths] = useState(6);
  const [auditPage, setAuditPage] = useState(1);
  const [auditAction, setAuditAction] = useState("");
  const [exporting, setExporting] = useState(false);
  const toast = useUiStore((state) => state.pushToast);

  const report = useMonthlyReport(year, month);
  const trends = useQuery({
    queryKey: ["reports", "trends", trendMonths],
    queryFn: () => reportApi.trends(trendMonths),
    staleTime: 120_000,
  });
  const heatmap = useQuery({
    queryKey: ["reports", "heatmap", 140],
    queryFn: () => reportApi.heatmap(140),
    staleTime: 120_000,
  });
  const audit = useAuditTrail(auditPage, auditAction);

  const shiftMonth = (direction: 1 | -1) => {
    let nextMonth = month + direction;
    let nextYear = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    }
    setMonth(nextMonth);
    setYear(nextYear);
    sfx.play("click");
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const statement = (await reportApi.statement()) as Record<string, unknown>;
      const blob = new Blob([JSON.stringify(statement, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `elpg-rayhan-statement-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      sfx.play("coin");
      toast({ tone: "success", title: "Statement JSON diunduh", description: "30 hari terakhir beserta ringkasan." });
    } catch (exportError) {
      toast({ tone: "error", title: "Ekspor gagal", description: extractErrorMessage(exportError) });
    } finally {
      setExporting(false);
    }
  };

  const heatmapGrid = useMemo(() => {
    const data = heatmap.data as HeatmapResponse | undefined;
    if (!data) return { cells: [] as (HeatmapResponse["cells"][number] | null)[], total: 0 };
    const cells: (HeatmapResponse["cells"][number] | null)[] = [];
    const firstWeekday = data.cells[0]?.weekday ?? 0;
    for (let index = 0; index < firstWeekday; index += 1) cells.push(null);
    data.cells.forEach((cell) => cells.push(cell));
    const total = data.cells.reduce((sum, cell) => sum + cell.amount, 0);
    return { cells, total };
  }, [heatmap.data]);

  if (report.isLoading) return <PageLoader label="Menyusun laporan bulanan..." />;
  if (report.error || !report.data) {
    return <ErrorState message={extractErrorMessage(report.error)} onRetry={() => void report.refetch()} />;
  }

  const { period, summary, daily, categories, budgets, top_expenses: topExpenses } = report.data;
  const monthlyNet = summary.net;
  const trendData = (trends.data as TrendResponse | undefined)?.labels.map((label, index) => ({
    label,
    income: trends.data?.totals[index]?.income ?? 0,
    expense: trends.data?.totals[index]?.expense ?? 0,
    net: trends.data?.totals[index]?.net ?? 0,
  })) ?? [];
  const topTrendCategories = [...((trends.data as TrendResponse | undefined)?.categories ?? [])]
    .sort((a, b) => b.total - a.total)
    .slice(0, 4);
  const heatmapColumns = Math.ceil(heatmapGrid.cells.length / 7);

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-white/[0.045] via-teal/[0.03] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <BarChart3 className="h-4 w-4 text-teal" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-teal/80">Report lab · monthly intelligence</span>
              <Badge tone="teal">{period.label}</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {formatCurrency(summary.expense)} keluar.
              <span className="ml-2 hidden text-slate-500 sm:inline">{formatCurrency(summary.income)} masuk.</span>
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              {formatNumber(summary.transaction_count)} transaksi · savings rate{" "}
              <span className={summary.savings_rate_pct >= 20 ? "text-emerald" : "text-amber"}>{formatPercent(summary.savings_rate_pct)}</span> · net{" "}
              <span className={monthlyNet >= 0 ? "text-emerald" : "text-crimson"}>{formatCurrency(monthlyNet)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-void/40 p-1">
              <button type="button" onClick={() => shiftMonth(-1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:text-teal" aria-label="Bulan sebelumnya">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[120px] text-center font-mono text-[10px] uppercase tracking-[0.1em] text-slate-300">
                {MONTH_NAMES[period.month - 1]} {period.year}
              </span>
              <button type="button" onClick={() => shiftMonth(1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:text-teal" aria-label="Bulan berikutnya">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <Button variant="secondary" size="sm" icon={<FileJson className="h-3.5 w-3.5" />} loading={exporting} onClick={() => void handleExport()}>
              JSON
            </Button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          size="sm"
          value={view}
          onChange={(next) => {
            setView(next);
            sfx.play("click");
          }}
          options={[
            { value: "monthly", label: "Bulanan" },
            { value: "trends", label: "Tren" },
            { value: "heatmap", label: "Heatmap" },
            { value: "audit", label: "Audit" },
          ]}
        />
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
          {period.start.slice(0, 10)} → {period.end.slice(0, 10)}
        </span>
      </div>

      {view === "monthly" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <SummaryCard label="Income" value={summary.income} delta={summary.income_delta} icon={TrendingUp} accent="emerald" sub={`prev ${formatCompact(summary.previous.income)}`} />
            <SummaryCard label="Expense" value={summary.expense} delta={summary.expense_delta} icon={TrendingDown} accent="crimson" sub={`prev ${formatCompact(summary.previous.expense)}`} />
            <SummaryCard label="Net" value={summary.net} icon={monthlyNet >= 0 ? ArrowUpRight : ArrowDownRight} accent={monthlyNet >= 0 ? "teal" : "crimson"} sub={`prev ${formatCompact(summary.previous.net)}`} />
            <Card padded={false} className="p-4" accent="violet">
              <div className="flex items-start justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet/20 bg-violet/[0.06] text-violet-300">
                  <Sparkles className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Savings rate</p>
              <p className={cn("kpi-value mt-0.5 text-xl font-bold", summary.savings_rate_pct >= 20 ? "text-emerald" : "text-amber")}>
                {formatPercent(summary.savings_rate_pct)}
              </p>
              <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">target 20% ideal</p>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="label-eyebrow">Daily ledger</p>
                  <h3 className="text-sm font-semibold text-slate-100">Pemasukan & pengeluaran harian</h3>
                </div>
                <Badge tone="slate">{period.days_in_month} hari</Badge>
              </div>
              <div className="mt-4 h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={daily} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                    <XAxis dataKey="day" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                    <Tooltip content={<ChartTip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                    <Bar dataKey="income" name="Income" fill="#10B981" radius={[3, 3, 0, 0]} maxBarSize={9} onClick={() => void hapticTap()} />
                    <Bar dataKey="expense" name="Expense" fill="#FF3B6B" radius={[3, 3, 0, 0]} maxBarSize={9} onClick={() => void hapticTap()} />
                    <Line type="monotone" dataKey="expense" name="Trend" stroke="#F59E0B" strokeWidth={1.4} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padded={false} className="p-4 sm:p-5">
              <div className="mb-1 flex items-center justify-between">
                <div>
                  <p className="label-eyebrow">Category mix</p>
                  <h3 className="text-sm font-semibold text-slate-100">Distribusi pengeluaran</h3>
                </div>
                <Badge tone="teal">{categories.length} kategori</Badge>
              </div>
              <div className="relative h-[170px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categories} dataKey="amount" nameKey="category" innerRadius={46} outerRadius={70} paddingAngle={3} stroke="none">
                      {categories.map((entry) => (
                        <Cell key={entry.category} fill={entry.color || CATEGORY_COLORS[entry.category] || "#64748B"} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="kpi-value text-sm font-bold text-white">{formatCompact(summary.expense)}</span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">expense</span>
                </div>
              </div>
              <div className="mt-1 max-h-[110px] space-y-1.5 overflow-y-auto pr-1">
                {categories.map((category) => (
                  <div key={category.category} className="flex items-center gap-2 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: category.color }} />
                    <span className="truncate text-slate-400">{category.category}</span>
                    <span className="ml-auto font-mono text-slate-500">{formatCompact(category.amount)}</span>
                    <span className="w-9 text-right font-mono text-slate-500">{category.share.toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-crimson" />
                <h3 className="text-sm font-semibold text-slate-100">Top pengeluaran</h3>
              </div>
              <div className="mt-3 space-y-2">
                {topExpenses.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Belum ada pengeluaran pada periode ini.</p>
                ) : (
                  topExpenses.map((expense, index) => (
                    <div key={expense.id} className="flex items-center gap-2.5 rounded-lg border border-white/5 bg-white/[0.015] px-2.5 py-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-crimson/10 font-mono text-[9px] text-crimson">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-slate-200">{expense.title}</p>
                        <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-slate-500">{expense.category} · {formatDate(expense.transaction_date)}</p>
                      </div>
                      <p className="kpi-value text-[11px] font-semibold text-crimson">{formatCurrency(expense.amount)}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-teal" />
                <h3 className="text-sm font-semibold text-slate-100">Budget vs actual</h3>
              </div>
              <div className="mt-3 space-y-3">
                {budgets.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Belum ada budget aktif.</p>
                ) : (
                  budgets.slice(0, 6).map((budget) => (
                    <div key={budget.id}>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-300">{budget.category}</span>
                        <span className={budget.status_level === "exceeded" ? "font-mono text-crimson" : "font-mono text-slate-500"}>
                          {formatCompact(budget.spent_amount)} / {formatCompact(budget.monthly_limit)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                        <motion.div
                          className={cn("h-full rounded-full", budget.status_level === "exceeded" ? "bg-crimson" : budget.status_level === "warning" ? "bg-amber" : "bg-teal")}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, budget.usage_percentage)}%` }}
                          transition={{ duration: 0.7 }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {view === "trends" ? (
        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="label-eyebrow">Multi-month telemetry</p>
                <h3 className="text-sm font-semibold text-slate-100">Income, expense & net trajectory</h3>
              </div>
              <SegmentedControl
                size="sm"
                value={trendMonths}
                onChange={setTrendMonths}
                options={[
                  { value: 3, label: "3M" },
                  { value: 6, label: "6M" },
                  { value: 12, label: "12M" },
                ]}
              />
            </div>
            <div className="mt-4 h-[280px]">
              {trendData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={trendData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                    <Tooltip content={<ChartTip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                    <Bar dataKey="income" name="Income" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="expense" name="Expense" fill="#FF3B6B" radius={[4, 4, 0, 0]} maxBarSize={26} />
                    <Line type="monotone" dataKey="net" name="Net" stroke="#00F5D4" strokeWidth={2} dot={{ r: 2.5, fill: "#00F5D4" }} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">memuat tren...</div>
              )}
            </div>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {topTrendCategories.map((category) => (
              <Card key={category.category} padded={false} className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: category.color }} />
                    <p className="text-[11px] font-semibold text-slate-200">{category.category}</p>
                  </div>
                  <Badge tone="slate">{formatCompact(category.total)}</Badge>
                </div>
                <div className="mt-2 h-[80px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={category.series.map((value, index) => ({ index: index + 1, value }))}
                      margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id={`cat-${category.category.replace(/\W/g, "")}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={category.color} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={category.color} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <Tooltip content={<ChartTip />} />
                      <Area
                        type="monotone"
                        dataKey="value"
                        name={category.category}
                        stroke={category.color}
                        strokeWidth={1.8}
                        fill={`url(#cat-${category.category.replace(/\W/g, "")})`}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-1 flex justify-between font-mono text-[8px] uppercase tracking-[0.08em] text-slate-600">
                  <span>{trends.data?.labels[0]}</span>
                  <span>{trends.data?.labels[trends.data.labels.length - 1]}</span>
                </div>
              </Card>
            ))}
          </div>

          <Card padded={false} className="p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal" />
              <h3 className="text-sm font-semibold text-slate-100">Trend ringkasan</h3>
            </div>
            <div className="space-y-1.5">
              {(trends.data as TrendResponse | undefined)?.labels.map((label, index) => {
                const total = trends.data?.totals[index];
                if (!total) return null;
                return (
                  <div key={label} className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.015] px-3 py-1.5 text-[10px]">
                    <span className="w-14 font-mono uppercase tracking-[0.08em] text-slate-400">{label}</span>
                    <span className="text-emerald">+{formatCompact(total.income)}</span>
                    <span className="text-crimson">−{formatCompact(total.expense)}</span>
                    <span className={cn("ml-auto font-mono", total.net >= 0 ? "text-teal" : "text-crimson")}>
                      net {formatCurrency(total.net)}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      ) : null}

      {view === "heatmap" ? (
        <Card padded={false} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="label-eyebrow">Spending heatmap · 140 hari</p>
              <h3 className="text-sm font-semibold text-slate-100">Intensitas pengeluaran harian</h3>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="teal">{formatCompact(heatmapGrid.total)} total</Badge>
              <Badge tone="crimson">peak {formatCompact((heatmap.data as HeatmapResponse | undefined)?.peak ?? 0)}</Badge>
            </div>
          </div>
          {heatmap.isLoading ? (
            <div className="mt-6 flex h-40 items-center justify-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
              memuat heatmap...
            </div>
          ) : (
            <>
              <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
                <div className="flex shrink-0 flex-col gap-1 pr-1 pt-1">
                  {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => (
                    <span key={day} className="flex h-3 items-center font-mono text-[8px] uppercase text-slate-600">{day}</span>
                  ))}
                </div>
                <div
                  className="grid shrink-0 gap-1"
                  style={{
                    gridTemplateRows: "repeat(7, 12px)",
                    gridAutoFlow: "column",
                    gridAutoColumns: "12px",
                    gridTemplateColumns: `repeat(${heatmapColumns}, 12px)`,
                  }}
                >
                  {heatmapGrid.cells.map((cell, index) =>
                    cell ? (
                      <div
                        key={cell.date}
                        title={`${cell.date} · ${formatCurrency(cell.amount)} · ${cell.count} tx`}
                        className={cn(
                          "h-3 w-3 rounded-[3px] transition-transform hover:scale-125",
                          cell.level === 0 && "bg-white/[0.035]",
                          cell.level === 1 && "bg-teal/20",
                          cell.level === 2 && "bg-teal/40",
                          cell.level === 3 && "bg-teal/70",
                          cell.level === 4 && "bg-teal shadow-[0_0_8px_rgba(0,245,212,0.5)]",
                        )}
                      />
                    ) : (
                      <div key={`empty-${index}`} className="h-3 w-3" />
                    ),
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3">
                <div className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
                  <span>low</span>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className={cn(
                        "h-2.5 w-2.5 rounded-[2px]",
                        level === 0 && "bg-white/[0.06]",
                        level === 1 && "bg-teal/20",
                        level === 2 && "bg-teal/40",
                        level === 3 && "bg-teal/70",
                        level === 4 && "bg-teal",
                      )}
                    />
                  ))}
                  <span>high</span>
                </div>
                <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
                  {(heatmap.data as HeatmapResponse | undefined)?.cells.filter((cell) => cell.amount > 0).length ?? 0} hari aktif
                </span>
              </div>
            </>
          )}
        </Card>
      ) : null}

      {view === "audit" ? (
        <div className="space-y-3">
          <Card padded={false} className="p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                <History className="h-3.5 w-3.5" /> filter aksi
              </span>
              <button
                type="button"
                onClick={() => {
                  setAuditAction("");
                  setAuditPage(1);
                }}
                className={cn("chip text-[9px]", auditAction === "" ? "border-teal/40 text-teal" : "hover:text-slate-200")}
              >
                Semua
              </button>
              {(audit.data?.action_counts ?? []).slice(0, 8).map((entry) => (
                <button
                  key={entry.action}
                  type="button"
                  onClick={() => {
                    setAuditAction(entry.action);
                    setAuditPage(1);
                    sfx.play("click");
                  }}
                  className={cn("chip text-[9px]", auditAction === entry.action ? "border-teal/40 text-teal" : "hover:text-slate-200")}
                >
                  {ACTION_LABELS[entry.action] ?? entry.action} · {entry.count}
                </button>
              ))}
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden">
            {audit.isLoading ? (
              <div className="flex h-40 items-center justify-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">memuat audit trail...</div>
            ) : !audit.data || audit.data.items.length === 0 ? (
              <EmptyState title="Belum ada event audit" description="Setiap aksi finansial dan AI yang tercatat akan muncul di sini." />
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {audit.data.items.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet/15 bg-violet/[0.06]">
                      <Activity className="h-3.5 w-3.5 text-violet-300" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[11px] font-medium text-slate-200">{ACTION_LABELS[entry.action] ?? entry.action}</p>
                        <Badge tone="slate">{entry.entity_type}</Badge>
                        {entry.entity_id ? <span className="font-mono text-[8px] text-slate-600">#{entry.entity_id}</span> : null}
                      </div>
                      {entry.detail ? (
                        <p className="mt-1 line-clamp-2 break-all font-mono text-[9px] text-slate-500">
                          {typeof entry.detail === "string" ? entry.detail : JSON.stringify(entry.detail)}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-mono text-[8px] uppercase tracking-[0.08em] text-slate-600">{relativeTime(entry.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {audit.data && audit.data.pages > 1 ? (
            <div className="flex items-center justify-between">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
                Halaman {audit.data.page} / {audit.data.pages} · {formatNumber(audit.data.total)} events
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage((value) => Math.max(1, value - 1))} icon={<ChevronLeft className="h-3.5 w-3.5" />}>
                  Prev
                </Button>
                <Button variant="secondary" size="sm" disabled={auditPage >= audit.data.pages} onClick={() => setAuditPage((value) => value + 1)} trailingIcon={<ChevronRight className="h-3.5 w-3.5" />}>
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.015] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
        <span className="flex items-center gap-1.5"><CalendarDays className="h-3 w-3 text-teal" /> {period.days_in_month} hari · {formatNumber(summary.transaction_count)} tx</span>
        <span className="hidden sm:flex items-center gap-1.5"><Download className="h-3 w-3 text-violet" /> JSON statement siap unduh</span>
        <span className="flex items-center gap-1.5"><Wallet className="h-3 w-3 text-emerald" /> {formatCompact(summary.income - summary.expense)} net</span>
      </div>
    </div>
  );
}
