import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Flame,
  Gauge,
  HeartPulse,
  Plus,
  Radar,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  Waves,
  Zap,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { Card, CardHeader } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { EmptyState, PageLoader, ErrorState } from "@/components/ui/Feedback";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import { useDashboard } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { CATEGORY_COLORS, CATEGORY_ICONS, SOURCE_LABELS } from "@/lib/constants";
import {
  formatCompact,
  formatCurrency,
  formatDate,
  formatDelta,
  formatNumber,
  formatPercent,
  greeting,
  relativeTime,
} from "@/lib/format";
import { sfx } from "@/lib/audio";
import { hapticTap } from "@/lib/native";
import { useAuthStore } from "@/stores/authStore";
import type { CategorySlice, MonthlyCashflowPoint } from "@/lib/types";

const CHART_COLORS = ["#00F5D4", "#FF3B6B", "#8B5CF6"];

function ChartTooltip({
  active,
  payload,
  label,
  currency = true,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: Record<string, unknown> }>;
  label?: string;
  currency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-obsidian/95 px-3 py-2 shadow-2xl backdrop-blur-xl">
      <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 py-0.5 text-[11px]">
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

function KpiCard({
  label,
  value,
  delta,
  icon: Icon,
  accent,
  sub,
  index,
}: {
  label: string;
  value: number;
  delta?: number;
  icon: typeof Wallet;
  accent: "teal" | "emerald" | "crimson" | "violet";
  sub: string;
  index: number;
}) {
  const accentMap = {
    teal: "border-teal/20 bg-teal/[0.06] text-teal",
    emerald: "border-emerald/20 bg-emerald/[0.06] text-emerald",
    crimson: "border-crimson/20 bg-crimson/[0.06] text-crimson",
    violet: "border-violet/20 bg-violet/[0.06] text-violet-300",
  };
  const positive = (delta ?? 0) >= 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <Card padded={false} accent={accent} className="group h-full p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${accentMap[accent]}`}>
            <Icon className="h-4 w-4" />
          </div>
          {typeof delta === "number" ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 font-mono text-[9px] ${
                positive ? "border-emerald/25 bg-emerald/10 text-emerald" : "border-crimson/25 bg-crimson/10 text-crimson"
              }`}
            >
              {positive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
              {formatDelta(delta)}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
        <p className="kpi-value mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
          <CountUp value={value} format={(number) => formatCurrency(number)} />
        </p>
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">{sub}</p>
      </Card>
    </motion.div>
  );
}

function WeeklyStrip({ days }: { days: ReturnType<typeof useDashboard>["data"] extends infer T ? never : never }) {
  return null;
}

export function DashboardPage() {
  const [period, setPeriod] = useState<"7D" | "30D" | "90D">("30D");
  const [formOpen, setFormOpen] = useState(false);
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const days = period === "7D" ? 7 : period === "90D" ? 90 : 30;
  const { data, isLoading, error, refetch, isFetching } = useDashboard(days);

  const categoryData = useMemo<CategorySlice[]>(() => data?.categories.slice(0, 7) ?? [], [data]);
  const cashflow = useMemo<MonthlyCashflowPoint[]>(() => data?.monthly_cashflow ?? [], [data]);
  const maxWeek = Math.max(...(data?.week.days.map((day) => day.total) ?? [0]), 1);
  const budgetAlerts = data?.budget_alerts ?? [];
  const goals = data?.savings_goals ?? [];

  if (isLoading) return <PageLoader label="Menyusun telemetry dashboard..." />;
  if (error || !data) {
    return <ErrorState message={extractErrorMessage(error)} onRetry={() => void refetch()} />;
  }

  const { kpis, vitals, week } = data;
  const hour = new Date().getHours();

  return (
    <div className="space-y-4 pb-6 sm:space-y-5">
      <TransactionForm open={formOpen} onClose={() => setFormOpen(false)} />

      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-br from-white/[0.055] via-white/[0.02] to-transparent p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-teal/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-violet/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald" />
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-emerald/80">
                Live telemetry · {data.period_days} hari
              </span>
              {isFetching ? <Badge tone="slate" pulse>sync</Badge> : null}
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {greeting()}, {user?.name?.split(" ")[0] ?? "Rayhan"}.
              <span className="ml-2 hidden text-slate-500 sm:inline">Ini kondisi uangmu.</span>
            </h2>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400">
              {hour >= 21
                ? "Sudah malam. LISA mencatat semua transaksi larut malam — termasuk yang nanti kamu sesali."
                : "Empat pilar ML sudah memindai arus kas, anomali, dan progres targetmu."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                Catat transaksi
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<Sparkles className="h-4 w-4 text-teal" />}
                onClick={() => navigate("/app/lisa")}
              >
                Tanya LISA
              </Button>
              <Link
                to="/app/ml"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs text-slate-400 transition-colors hover:bg-white/5 hover:text-teal"
              >
                <BrainCircuit className="h-3.5 w-3.5" /> ML Studio
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/8 bg-void/30 p-4 backdrop-blur-md">
            <ProgressRing progress={vitals.financial_health_score} size={92} stroke={7} color="#00F5D4">
              <span className="kpi-value text-xl font-bold text-white">{Math.round(vitals.financial_health_score)}</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">Health</span>
            </ProgressRing>
            <div className="space-y-2.5">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">Runway</p>
                <p className="text-sm font-semibold text-slate-100">{vitals.runway_days ? `${formatNumber(vitals.runway_days)} hari` : "Stabil"}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">Savings rate</p>
                <p className={`text-sm font-semibold ${vitals.savings_rate_pct >= 20 ? "text-emerald" : "text-amber"}`}>
                  {formatPercent(vitals.savings_rate_pct)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    vitals.status === "healthy" ? "bg-emerald" : vitals.status === "warning" ? "bg-amber" : "bg-crimson"
                  }`}
                />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">{vitals.status}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label="Total balance"
          value={kpis.total_balance}
          delta={kpis.total_balance_delta}
          icon={Wallet}
          accent="teal"
          sub="Liquidity all-time"
          index={0}
        />
        <KpiCard
          label={`Income ${period}`}
          value={kpis.income}
          delta={kpis.income_delta}
          icon={TrendingUp}
          accent="emerald"
          sub={`Bulan ini ${formatCompact(kpis.month_income)}`}
          index={1}
        />
        <KpiCard
          label={`Expense ${period}`}
          value={kpis.expense}
          delta={kpis.expense_delta}
          icon={TrendingDown}
          accent="crimson"
          sub={`Bulan ini ${formatCompact(kpis.month_expense)}`}
          index={2}
        />
        <KpiCard
          label="Critical alerts"
          value={kpis.critical_alerts}
          icon={ShieldAlert}
          accent="violet"
          sub="Anomaly terdeteksi"
          index={3}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5" accent="teal">
            <CardHeader
              eyebrow="Cashflow telemetry"
              title="Income vs expense trajectory"
              subtitle="Enam bulan terakhir, termasuk net savings."
              action={
                <SegmentedControl
                  size="sm"
                  value={period}
                  onChange={setPeriod}
                  options={[
                    { value: "7D", label: "7D" },
                    { value: "30D", label: "30D" },
                    { value: "90D", label: "90D" },
                  ]}
                />
              }
            />
            <div className="mt-5 h-[248px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashflow} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00F5D4" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#00F5D4" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF3B6B" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="#FF3B6B" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 9 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value: number) => formatCompact(value)}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="income" name="Income" stroke="#00F5D4" strokeWidth={2} fill="url(#incomeFill)" />
                  <Area type="monotone" dataKey="expense" name="Expense" stroke="#FF3B6B" strokeWidth={2} fill="url(#expenseFill)" />
                  <Line type="monotone" dataKey="net_savings" name="Net" stroke="#8B5CF6" strokeWidth={1.8} dot={false} strokeDasharray="5 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/5 pt-3">
              {[
                { label: "Income", value: kpis.income, tone: "text-teal" },
                { label: "Expense", value: kpis.expense, tone: "text-crimson" },
                { label: "Net period", value: kpis.period_net, tone: kpis.period_net >= 0 ? "text-emerald" : "text-crimson" },
              ].map((item) => (
                <div key={item.label}>
                  <p className="font-mono text-[8px] uppercase tracking-[0.15em] text-slate-500">{item.label}</p>
                  <p className={`kpi-value mt-0.5 text-sm font-semibold ${item.tone}`}>{formatCurrency(item.value)}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-[1.35fr_1fr]">
            <Card padded={false} className="p-4 sm:p-5">
              <CardHeader
                eyebrow="Weekly rhythm"
                title="Spending pulse"
                subtitle={`${formatDate(week.start)} — ${formatDate(week.end)}`}
                action={<Badge tone="teal">{formatCompact(week.total)}</Badge>}
              />
              <div className="mt-4 h-[150px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={week.days} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                    <Bar
                      dataKey="total"
                      name="Spend"
                      radius={[5, 5, 0, 0]}
                      onClick={() => {
                        void hapticTap();
                        sfx.play("click");
                      }}
                    >
                      {week.days.map((day) => (
                        <Cell key={day.date} fill={day.is_today ? "#00F5D4" : day.total > maxWeek * 0.7 ? "#FF3B6B" : "#1e3a4a"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                  Peak day ·{" "}
                  <span className="text-crimson">{week.days.reduce((top, day) => (day.total > top.total ? day : top), week.days[0]).label}</span>
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-300">
                  {formatCurrency(Math.max(...week.days.map((day) => day.total)))} on{" "}
                  {week.days.find((day) => day.total === Math.max(...week.days.map((item) => item.total)))?.top_title ?? "no dominant expense"}
                </p>
              </div>
            </Card>

            <Card padded={false} className="p-4 sm:p-5">
              <CardHeader eyebrow="Category mix" title="30-day split" action={<Link to="/app/reports" className="text-[10px] text-teal hover:underline">Detail</Link>} />
              <div className="relative mt-2 h-[152px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={44}
                      outerRadius={67}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color || CATEGORY_COLORS[entry.category] || "#64748B"} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="kpi-value text-sm font-bold text-white">{formatCompact(data.monthly_expense_total)}</span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">this month</span>
                </div>
              </div>
              <div className="mt-2 space-y-1.5">
                {categoryData.slice(0, 3).map((category) => (
                  <div key={category.category} className="flex items-center gap-2 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: category.color }} />
                    <span className="truncate text-slate-400">{category.category}</span>
                    <span className="ml-auto font-mono tabular-nums text-slate-300">{category.share.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card padded={false}>
            <div className="flex items-center justify-between border-b border-white/5 p-4 sm:px-5">
              <div>
                <p className="label-eyebrow mb-1">Ledger stream</p>
                <h3 className="text-sm font-semibold text-slate-100">Transaksi terbaru</h3>
              </div>
              <Link to="/app/transactions" className="inline-flex items-center gap-1 text-[10px] font-medium text-teal transition-opacity hover:opacity-80">
                Semua transaksi <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="divide-y divide-white/[0.04]">
              {data.recent_transactions.slice(0, 6).map((transaction) => (
                <div key={transaction.id} className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.025] sm:px-5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs ${
                      transaction.type === "income"
                        ? "border-emerald/20 bg-emerald/10"
                        : "border-white/8 bg-white/[0.03]"
                    }`}
                  >
                    {CATEGORY_ICONS[transaction.category] ?? (transaction.type === "income" ? "↓" : "↑")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-slate-200">{transaction.title}</p>
                      {transaction.is_anomaly ? (
                        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-crimson/15" title="Anomaly">
                          <span className="h-1 w-1 rounded-full bg-crimson" />
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[9px] uppercase tracking-[0.08em] text-slate-500">
                      {transaction.category} · {transaction.payment_method} · {SOURCE_LABELS[transaction.source] ?? transaction.source}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`kpi-value text-xs font-semibold ${transaction.type === "income" ? "text-emerald" : "text-slate-200"}`}>
                      {transaction.type === "income" ? "+" : "−"} {formatCurrency(transaction.amount)}
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-600">{relativeTime(transaction.transaction_date)}</p>
                  </div>
                  <ChevronRight className="hidden h-3.5 w-3.5 text-slate-700 transition-transform group-hover:translate-x-0.5 group-hover:text-teal sm:block" />
                </div>
              ))}
              {data.recent_transactions.length === 0 ? (
                <EmptyState title="Belum ada transaksi" description="Catat transaksi pertamamu untuk memulai telemetry." action={<Button size="sm" onClick={() => setFormOpen(true)}>Catat sekarang</Button>} />
              ) : null}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5" accent="crimson">
            <CardHeader
              eyebrow="IsolationForest radar"
              title="Critical alerts"
              subtitle={`${data.anomalies.length} transaksi mencurigakan`}
              action={<Badge tone="crimson" pulse>{data.anomalies.length}</Badge>}
            />
            <div className="mt-3 space-y-2">
              {data.anomalies.slice(0, 4).map((anomaly) => (
                <div key={anomaly.id} className="rounded-xl border border-crimson/15 bg-crimson/[0.04] p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-slate-200">{anomaly.title}</p>
                      <p className="mt-0.5 truncate font-mono text-[8px] uppercase tracking-[0.1em] text-crimson/80">{anomaly.category} · {formatDate(anomaly.transaction_date)}</p>
                    </div>
                    <p className="kpi-value shrink-0 text-xs font-semibold text-crimson">−{formatCompact(anomaly.amount)}</p>
                  </div>
                  {anomaly.anomaly_reason ? (
                    <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-slate-500">{anomaly.anomaly_reason}</p>
                  ) : null}
                </div>
              ))}
              {data.anomalies.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald/15 bg-emerald/5 p-3 text-[11px] text-emerald">
                  <CheckCircle2 className="h-4 w-4" /> Tidak ada anomali. Untuk sekarang.
                </div>
              ) : null}
            </div>
            <Link
              to="/app/ml?view=anomalies"
              className="mt-3 flex items-center justify-center gap-1 rounded-lg border border-white/8 py-2 text-[10px] text-slate-400 transition-colors hover:border-crimson/25 hover:text-crimson"
            >
              Buka anomaly audit <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>

          <Card padded={false} className="p-4 sm:p-5">
            <CardHeader
              eyebrow="Budget guardrails"
              title="Category limits"
              action={<Link to="/app/budgets" className="text-[10px] text-teal hover:underline">Kelola</Link>}
            />
            <div className="mt-3 space-y-2.5">
              {data.budgets.slice(0, 4).map((budget) => {
                const tone = budget.status_level === "exceeded" ? "bg-crimson" : budget.status_level === "warning" ? "bg-amber" : "bg-teal";
                return (
                  <div key={budget.id}>
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="truncate text-slate-300">{budget.category}</span>
                      <span className={`font-mono ${budget.status_level === "exceeded" ? "text-crimson" : "text-slate-500"}`}>
                        {budget.usage_percentage.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-white/8">
                      <motion.div
                        className={`h-full rounded-full ${tone}`}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, budget.usage_percentage)}%` }}
                        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                  </div>
                );
              })}
              {data.budgets.length === 0 ? <p className="text-[11px] text-slate-500">Belum ada budget. LISA bisa membuatkannya.</p> : null}
            </div>
            {budgetAlerts.length > 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber/20 bg-amber/5 px-2.5 py-2 text-[10px] text-amber">
                <Bell className="h-3 w-3" /> {budgetAlerts.length} budget di atas ambang peringatan
              </div>
            ) : null}
          </Card>

          <Card padded={false} className="p-4 sm:p-5" accent="violet">
            <CardHeader
              eyebrow="Goal engine"
              title="Target tabungan"
              action={<Link to="/app/goals" className="text-[10px] text-violet-300 hover:underline">Semua</Link>}
            />
            <div className="mt-3 space-y-2.5">
              {goals.slice(0, 3).map((goal) => (
                <div key={goal.id} className="flex items-center gap-3">
                  <ProgressRing progress={goal.progress_percentage} size={40} stroke={4} color={goal.accent_color || "#8B5CF6"}>
                    <span className="text-[8px] font-bold text-slate-200">{Math.round(goal.progress_percentage)}%</span>
                  </ProgressRing>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-slate-200">{goal.title}</p>
                    <p className="font-mono text-[9px] text-slate-500">
                      {formatCompact(goal.current_amount)} / {formatCompact(goal.target_amount)}
                    </p>
                  </div>
                  {goal.is_completed ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald" /> : null}
                </div>
              ))}
              {goals.length === 0 ? <p className="text-[11px] text-slate-500">Belum ada target. Mulai dari satu mimpi.</p> : null}
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden p-4 sm:p-5">
            <CardHeader
              eyebrow="Spending persona"
              title={data.persona?.persona ?? "Menghitung persona"}
              subtitle="KMeans + PCA clustering"
              action={<Badge tone="violet"><Radar className="h-3 w-3" /> live</Badge>}
            />
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              {data.persona?.description ?? "Telemetry mingguanmu sedang dipetakan ke persona keuangan."}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: "Food", value: data.persona?.signals.food_share ?? 0 },
                { label: "Weekend", value: data.persona?.signals.weekend_ratio ?? 0 },
                { label: "Impulse", value: data.persona?.signals.impulse_frequency ?? 0 },
              ].map((signal) => (
                <div key={signal.label} className="rounded-lg border border-white/5 bg-white/[0.02] p-2 text-center">
                  <p className="kpi-value text-xs font-semibold text-slate-100">{formatPercent(signal.value * 100, 0)}</p>
                  <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">{signal.label}</p>
                </div>
              ))}
            </div>
            <Link
              to="/app/ml?view=persona"
              className="mt-3 flex items-center justify-center gap-1 rounded-lg border border-violet/15 bg-violet/5 py-2 text-[10px] text-violet-300 transition-colors hover:bg-violet/10"
            >
              Lihat cluster map <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>

          <Card padded={false} className="relative overflow-hidden p-4 sm:p-5">
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-teal/10 blur-2xl" />
            <div className="relative">
              <div className="mb-2 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal" />
                <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-teal/80">LISA · two-way AI</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                “Ada 5 anomali. Mau aku audit, atau kamu pura-pura tidak lihat seperti biasa?”
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {data.limits.monthly_expense_limit > 0 ? (
                  <span className="chip">
                    <Flame className="h-3 w-3 text-amber" /> {formatPercent(data.limits.expense_vs_limit_pct)} limit
                  </span>
                ) : null}
                <span className="chip">
                  <Target className="h-3 w-3 text-violet" /> {goals.length} target
                </span>
                <span className="chip">
                  <Activity className="h-3 w-3 text-teal" /> {formatCompact(vitals.daily_burn_rate)}/hari
                </span>
              </div>
              <Button size="sm" block className="mt-3" onClick={() => navigate("/app/lisa")} trailingIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                Buka LISA studio
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-eyebrow mb-1">Vitals waveform</p>
              <h3 className="text-sm font-semibold text-slate-100">Cashflow pulse</h3>
            </div>
            <HeartPulse className="h-4 w-4 text-crimson" />
          </div>
          <div className="mt-4 flex h-16 items-end gap-0.5">
            {vitals.waveform.map((value, index) => (
              <motion.span
                key={`${index}-${value.toFixed(2)}`}
                className="flex-1 rounded-t-sm bg-gradient-to-t from-teal/15 to-teal/80"
                initial={{ height: 2 }}
                animate={{ height: `${Math.max(8, value * 100)}%` }}
                transition={{ delay: index * 0.02, duration: 0.5 }}
              />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">Daily burn</p>
              <p className="kpi-value mt-0.5 text-sm font-semibold text-slate-100">{formatCurrency(vitals.daily_burn_rate)}</p>
            </div>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">Liquidity ratio</p>
              <p className="kpi-value mt-0.5 text-sm font-semibold text-slate-100">{vitals.liquidity_ratio.toFixed(2)}×</p>
            </div>
          </div>
        </Card>

        <Card className="md:col-span-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-eyebrow mb-1">Recurring automation</p>
              <h3 className="text-sm font-semibold text-slate-100">Auto-processing</h3>
            </div>
            <Zap className="h-4 w-4 text-amber" />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            {data.recurring.message || "Tidak ada tagihan yang jatuh tempo saat ini."}
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
            <CalendarDays className="h-3.5 w-3.5 text-teal" />
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
              {data.recurring.processed} transaksi otomatis dibuat
            </span>
          </div>
          <Link to="/app/recurring" className="mt-3 flex items-center gap-1 text-[10px] text-teal hover:underline">
            Kelola recurring rules <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>

        <Card className="md:col-span-1">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-eyebrow mb-1">Audit trail</p>
              <h3 className="text-sm font-semibold text-slate-100">System events</h3>
            </div>
            <Gauge className="h-4 w-4 text-violet" />
          </div>
          <div className="mt-3 space-y-2">
            {data.audit_trail.slice(0, 4).map((entry) => (
              <div key={entry.id} className="flex items-start gap-2">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-violet/70" />
                <div className="min-w-0">
                  <p className="truncate font-mono text-[9px] uppercase tracking-[0.08em] text-slate-300">{entry.action}</p>
                  <p className="text-[9px] text-slate-600">{relativeTime(entry.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
          <Link to="/app/reports" className="mt-3 flex items-center gap-1 text-[10px] text-violet-300 hover:underline">
            Open audit trail <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.015] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
        <span className="flex items-center gap-1.5"><Waves className="h-3 w-3 text-teal/70" /> Snapshot {relativeTime(data.generated_at)}</span>
        <span className="hidden sm:block">Financial health {Math.round(vitals.financial_health_score)} / 100</span>
        <span className="flex items-center gap-1.5"><Activity className="h-3 w-3 text-emerald" /> {formatNumber(data.period_days)}D telemetry</span>
      </div>
    </div>
  );
}
