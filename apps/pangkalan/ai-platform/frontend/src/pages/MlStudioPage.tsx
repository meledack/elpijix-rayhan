import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  FlaskConical,
  Gauge,
  GitBranch,
  Layers,
  LineChart as LineChartIcon,
  PencilLine,
  Radar,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  Sliders,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Label,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { ErrorState, PageLoader } from "@/components/ui/Feedback";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useAnomalies, useMlInsights, useMlMutations, useTransactions } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { mlApi } from "@/lib/api";
import { cn, formatCompact, formatCurrency, formatDate, formatNumber, formatPercent, relativeTime } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { hapticWarning } from "@/lib/native";
import { useUiStore } from "@/stores/uiStore";
import type { WhatIfSimulation } from "@/lib/types";

type StudioView = "overview" | "forecast" | "anomalies" | "persona" | "simulate";

const VIEWS: { value: StudioView; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "forecast", label: "Forecast" },
  { value: "anomalies", label: "Anomalies" },
  { value: "persona", label: "Persona" },
  { value: "simulate", label: "What-if" },
];

const CLUSTER_COLORS = ["#00F5D4", "#8B5CF6", "#FF3B6B", "#F59E0B", "#38BDF8", "#10B981"];
const TARGET_CATEGORIES = ["Makanan & Minuman", "Belanja", "Hiburan"] as const;

function TooltipCard({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: Record<string, unknown> }>;
  label?: string | number;
  currency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-obsidian/95 px-3 py-2 shadow-2xl backdrop-blur-xl">
      {label !== undefined ? (
        <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">{label}</p>
      ) : null}
      {payload.map((entry) => (
        <div key={`${entry.name}-${entry.value}`} className="flex items-center gap-2 py-0.5 text-[11px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-slate-400">{entry.name}</span>
          <span className="ml-auto font-mono font-medium text-slate-100">
            {currency ? formatCurrency(Number(entry.value ?? 0)) : Number(entry.value ?? 0).toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  );
}

function MetricCard({
  label,
  r2,
  mae,
  rmse,
  accent,
  icon: Icon,
}: {
  label: string;
  r2: number;
  mae: number;
  rmse: number;
  accent: "teal" | "violet";
  icon: typeof TrendingUp;
}) {
  const quality = r2 >= 0.7 ? "excellent" : r2 >= 0.45 ? "stable" : "forming";
  const tone = r2 >= 0.7 ? "text-emerald" : r2 >= 0.45 ? "text-teal" : "text-amber";
  return (
    <Card padded={false} className="p-4" accent={accent}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border", accent === "teal" ? "border-teal/20 bg-teal/10 text-teal" : "border-violet/20 bg-violet/10 text-violet-300")}>
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold text-slate-200">{label}</p>
            <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">holdout ensemble</p>
          </div>
        </div>
        <Badge tone={quality === "excellent" ? "emerald" : quality === "stable" ? "teal" : "amber"}>{quality}</Badge>
      </div>
      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">R² score</p>
          <p className={cn("kpi-value mt-0.5 text-2xl font-bold", tone)}>{r2.toFixed(3)}</p>
        </div>
        <div className="space-y-1 text-right">
          <p className="font-mono text-[9px] text-slate-500">MAE {formatCompact(mae)}</p>
          <p className="font-mono text-[9px] text-slate-500">RMSE {formatCompact(rmse)}</p>
        </div>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/8">
        <motion.div
          className={cn("h-full rounded-full", accent === "teal" ? "bg-teal" : "bg-violet")}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(4, Math.min(100, r2 * 100))}%` }}
          transition={{ duration: 0.8 }}
        />
      </div>
    </Card>
  );
}

function WhatIfPanel({ baseBalance }: { baseBalance: number }) {
  const [reduction, setReduction] = useState(20);
  const [extraIncome, setExtraIncome] = useState(0);
  const [months, setMonths] = useState(12);
  const [categoryCuts, setCategoryCuts] = useState<Record<string, number>>(() =>
    Object.fromEntries(TARGET_CATEGORIES.map((category) => [category, 0])),
  );
  const [result, setResult] = useState<WhatIfSimulation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const simulate = useMutation({
    mutationFn: () =>
      mlApi.simulate({
        expense_reduction_pct: reduction,
        additional_monthly_income: extraIncome,
        target_category_cuts: categoryCuts,
        simulation_months: months,
      }),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
      sfx.play("success");
    },
    onError: (simulationError) => {
      setError(extractErrorMessage(simulationError));
      sfx.play("error");
    },
  });

  useEffect(() => {
    simulate.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = useMemo(() => {
    if (!result) return [];
    return result.simulated.trajectory.map((point, index) => ({
      label: point.label,
      baseline: result.baseline.trajectory[index]?.balance ?? null,
      simulated: point.balance,
      gain: point.gain_vs_baseline ?? 0,
    }));
  }, [result]);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-teal" />
          <div>
            <p className="label-eyebrow">Scenario engine</p>
            <h3 className="text-sm font-semibold text-slate-100">What-if parameters</h3>
          </div>
        </div>
        <div className="mt-5 space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Pemangkasan pengeluaran</span>
              <span className="font-mono text-[11px] text-teal">{reduction}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={5}
              value={reduction}
              onChange={(event) => setReduction(Number(event.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-teal"
            />
            <div className="mt-1 flex justify-between font-mono text-[8px] text-slate-600">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Tambahan income bulanan</span>
              <span className="font-mono text-[11px] text-emerald">{formatCurrency(extraIncome)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={10_000_000}
              step={250_000}
              value={extraIncome}
              onChange={(event) => setExtraIncome(Number(event.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-teal"
            />
            <div className="mt-1 flex justify-between font-mono text-[8px] text-slate-600">
              <span>Rp 0</span>
              <span>Rp 5 jt</span>
              <span>Rp 10 jt</span>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Horizon simulasi</span>
              <span className="font-mono text-[11px] text-violet-300">{months} bulan</span>
            </div>
            <SegmentedControl
              size="sm"
              value={months}
              onChange={setMonths}
              options={[
                { value: 3, label: "3M" },
                { value: 6, label: "6M" },
                { value: 12, label: "12M" },
                { value: 24, label: "24M" },
              ]}
            />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Targeted category cuts</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-600">opsional</span>
            </div>
            <div className="space-y-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
              {TARGET_CATEGORIES.map((category) => (
                <div key={category}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">{category}</span>
                    <span className="font-mono text-[10px] text-teal">{categoryCuts[category] ?? 0}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={categoryCuts[category] ?? 0}
                    onChange={(event) =>
                      setCategoryCuts((current) => ({
                        ...current,
                        [category]: Number(event.target.value),
                      }))
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-teal"
                    aria-label={`Pemangkasan ${category}`}
                  />
                </div>
              ))}
            </div>
          </div>
          <Button
            block
            size="sm"
            icon={<FlaskConical className="h-4 w-4" />}
            loading={simulate.isPending}
            onClick={() => simulate.mutate()}
          >
            Jalankan simulasi
          </Button>
          {error ? <p className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-[11px] text-crimson">{error}</p> : null}
        </div>

        {result ? (
          <div className="mt-5 space-y-2 border-t border-white/5 pt-4">
            {[
              { label: "Baseline monthly net", value: formatCurrency(result.baseline.monthly_net), tone: "text-slate-200" },
              { label: "Simulated monthly net", value: formatCurrency(result.simulated.monthly_net), tone: "text-teal" },
              { label: "Gain vs baseline", value: `+${formatCurrency(result.simulated.monthly_saving_vs_baseline)}`, tone: "text-emerald" },
              { label: "Runway", value: result.simulated.runway_days ? `${formatNumber(result.simulated.runway_days)} hari` : "Stabil", tone: "text-slate-300" },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">{row.label}</span>
                <span className={cn("font-mono", row.tone)}>{row.value}</span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="space-y-4">
        <Card padded={false} className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-eyebrow">Projected trajectory</p>
              <h3 className="text-sm font-semibold text-slate-100">Baseline vs simulated balance</h3>
            </div>
            <Badge tone="teal">{formatCompact(baseBalance)} start</Badge>
          </div>
          <div className="mt-4 h-[240px]">
            {chartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="simFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00F5D4" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#00F5D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                  <Tooltip content={<TooltipCard currency />} />
                  <Area type="monotone" dataKey="simulated" name="Simulated" stroke="#00F5D4" strokeWidth={2} fill="url(#simFill)" />
                  <Line type="monotone" dataKey="baseline" name="Baseline" stroke="#64748B" strokeWidth={1.6} strokeDasharray="5 4" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600">
                menyiapkan simulasi...
              </div>
            )}
          </div>
          {result ? (
            <p className="mt-2 rounded-lg border border-teal/15 bg-teal/[0.04] px-3 py-2 text-[11px] leading-relaxed text-slate-300">
              {result.summary}
            </p>
          ) : null}
        </Card>

        {result && result.goals.length > 0 ? (
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-violet-300" />
              <h3 className="text-sm font-semibold text-slate-100">Goal acceleration</h3>
            </div>
            <div className="mt-3 space-y-2">
              {result.goals.map((goal) => (
                <div key={goal.id} className="rounded-xl border border-white/5 bg-white/[0.02] p-2.5">
                  <div className="flex items-center justify-between">
                    <p className="truncate text-[11px] font-medium text-slate-200">{goal.title}</p>
                    <Badge tone={goal.accelerated ? "emerald" : "slate"}>
                      {goal.accelerated ? `−${goal.days_saved} hari` : "no change"}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[9px] text-slate-500">
                    <span>baseline {goal.baseline_completion_date ? formatDate(goal.baseline_completion_date) : "—"}</span>
                    <ArrowRight className="h-3 w-3 text-teal" />
                    <span className={goal.accelerated ? "text-teal" : ""}>
                      {goal.accelerated_completion_date ? formatDate(goal.accelerated_completion_date) : "—"}
                    </span>
                    <span className="ml-auto">{formatCompact(goal.remaining_amount)} sisa</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

export function MlStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView = ((): StudioView => {
    const view = searchParams.get("view");
    return view === "forecast" || view === "anomalies" || view === "persona" || view === "simulate"
      ? view
      : "overview";
  })();
  const [view, setView] = useState<StudioView>(initialView);
  const [horizon, setHorizon] = useState<7 | 14 | 30>(30);
  const [forecastMetric, setForecastMetric] = useState<"expense" | "income" | "net">("expense");
  const [lastTrain, setLastTrain] = useState<{ duration: number; transactions: number; at: string } | null>(null);
  const navigate = useNavigate();
  const insightsQuery = useMlInsights();
  const anomaliesQuery = useAnomalies();
  const { retrain, rescan, dismiss } = useMlMutations();
  const toast = useUiStore((state) => state.pushToast);

  const actualWindow = useMemo(() => {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() - 1);
    const start = new Date(end);
    start.setDate(end.getDate() - 13);
    const format = (value: Date) =>
      `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
    return { start: format(start), end: format(end) };
  }, []);
  const actualQuery = useTransactions({
    page: 1,
    page_size: 200,
    start_date: actualWindow.start,
    end_date: actualWindow.end,
    sort: "date_asc",
  });
  const actualDaily = useMemo(() => {
    const days: { date: string; label: string; expense: number; income: number }[] = [];
    const cursor = new Date(`${actualWindow.start}T00:00:00`);
    for (let index = 0; index < 14; index += 1) {
      const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      days.push({
        date,
        label: cursor.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
        expense: 0,
        income: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    const byDate = new Map(days.map((day) => [day.date, day]));
    for (const transaction of actualQuery.data?.items ?? []) {
      const day = byDate.get(transaction.transaction_date.slice(0, 10));
      if (!day) continue;
      if (transaction.type === "income") day.income += transaction.amount;
      else day.expense += transaction.amount;
    }
    return days;
  }, [actualQuery.data, actualWindow.start]);

  const data = insightsQuery.data;
  const anomalies = anomaliesQuery.data?.items ?? data?.anomalies ?? [];
  const activeAnomalies = anomalies.filter((item) => !item.is_reviewed);

  // Persona hooks must run before the loading/error returns below, otherwise
  // the first data render calls more hooks than the loader render.
  const scatterData = useMemo(
    () => (data?.persona.points ?? []).map((point) => ({ ...point })),
    [data],
  );
  const scatterBounds = useMemo(() => {
    const xs = scatterData.map((point) => point.x);
    const ys = scatterData.map((point) => point.y);
    const pad = (values: number[]) => {
      const min = Math.min(...values, 0);
      const max = Math.max(...values, 0);
      const span = Math.max(max - min, 1);
      return { min: min - span * 0.18, max: max + span * 0.18 };
    };
    return { x: pad(xs), y: pad(ys) };
  }, [scatterData]);
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!warnedRef.current && activeAnomalies.length > 0) {
      warnedRef.current = true;
      void hapticWarning();
    }
  }, [activeAnomalies.length]);

  useEffect(() => {
    const param = searchParams.get("view");
    if (param && param !== view && VIEWS.some((entry) => entry.value === param)) {
      setView(param as StudioView);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const changeView = (next: StudioView) => {
    setView(next);
    setSearchParams((params) => {
      params.set("view", next);
      return params;
    });
    sfx.play("click");
  };

  const handleRetrain = async () => {
    try {
      const result = await retrain.mutateAsync();
      sfx.playSuccessChime();
      setLastTrain({ duration: result.duration_ms, transactions: result.transactions_used, at: result.trained_at });
      toast({
        tone: "success",
        title: "Model dilatih ulang",
        description: `${formatNumber(result.transactions_used)} transaksi · R² ${result.metrics.expense.r2.toFixed(3)} · ${formatNumber(result.duration_ms)}ms`,
      });
    } catch (retrainError) {
      toast({ tone: "error", title: "Retrain gagal", description: extractErrorMessage(retrainError) });
    }
  };

  const handleRescan = async () => {
    try {
      const result = await rescan.mutateAsync();
      sfx.play("alert");
      toast({ tone: "success", title: "Anomali dipindai ulang", description: `${result.updated} transaksi diperbarui.` });
    } catch (rescanError) {
      toast({ tone: "error", title: "Rescan gagal", description: extractErrorMessage(rescanError) });
    }
  };

  const handleDismiss = async (id: number) => {
    try {
      await dismiss.mutateAsync(id);
      sfx.play("toggle");
      toast({ tone: "info", title: "Anomali ditandai reviewed" });
    } catch (dismissError) {
      toast({ tone: "error", title: "Gagal menandai", description: extractErrorMessage(dismissError) });
    }
  };

  if (insightsQuery.isLoading) return <PageLoader label="Menjalankan empat pilar ML..." />;
  if (insightsQuery.error || !data) {
    return <ErrorState message={extractErrorMessage(insightsQuery.error)} onRetry={() => void insightsQuery.refetch()} />;
  }

  const { metrics, feature_importance: features, forecast, forecast_totals: totals, persona } = data;
  const weightRows = [
    { key: "random_forest", label: "Random Forest", value: metrics.ensemble_weights.random_forest, color: "#00F5D4" },
    { key: "gradient_boosting", label: "Gradient Boosting", value: metrics.ensemble_weights.gradient_boosting, color: "#8B5CF6" },
    { key: "ridge", label: "Ridge", value: metrics.ensemble_weights.ridge, color: "#38BDF8" },
  ].sort((a, b) => b.value - a.value);

  const forecastData = forecast.map((point) => ({
    label: new Date(point.date).toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
    predicted: point.predicted,
    lower: point.lower_bound,
    upper: point.upper_bound,
    income: point.predicted_income,
    incomeLower: point.income_lower_bound,
    incomeUpper: point.income_upper_bound,
    net: point.net,
  }));

  const currentCluster = scatterData[scatterData.length - 1]?.cluster ?? 0;
  const archetypeZones = [
    { name: "Disciplined Wealth", x1: scatterBounds.x.min, x2: 0, y1: scatterBounds.y.min, y2: 0, color: "#00F5D4" },
    { name: "Weekend Lifestyle", x1: scatterBounds.x.min, x2: 0, y1: 0, y2: scatterBounds.y.max, color: "#8B5CF6" },
    { name: "High-Volatility Impulse", x1: 0, x2: scatterBounds.x.max, y1: 0, y2: scatterBounds.y.max, color: "#FF3B6B" },
    { name: "Subscription Heavy", x1: 0, x2: scatterBounds.x.max, y1: scatterBounds.y.min, y2: 0, color: "#38BDF8" },
  ];

  const activeMetrics = forecastMetric === "income" ? metrics.income : metrics.expense;
  const horizonForecast = forecastData.slice(0, horizon);
  const chartRows = [
    ...actualDaily.map((day) => ({
      label: day.label,
      value:
        forecastMetric === "expense"
          ? day.expense
          : forecastMetric === "income"
            ? day.income
            : day.income - day.expense,
      lower: null as number | null,
      upper: null as number | null,
      phase: "actual" as const,
    })),
    ...horizonForecast.map((point) => ({
      label: point.label,
      value:
        forecastMetric === "expense"
          ? point.predicted
          : forecastMetric === "income"
            ? point.income
            : point.net,
      lower:
        forecastMetric === "expense"
          ? point.lower
          : forecastMetric === "income"
            ? point.incomeLower
            : null,
      upper:
        forecastMetric === "expense"
          ? point.upper
          : forecastMetric === "income"
            ? point.incomeUpper
            : null,
      phase: "forecast" as const,
    })),
  ];

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-violet/[0.08] via-teal/[0.04] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-violet-300" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-violet/80">ML Studio · four pillars</span>
              <Badge tone="violet">model v{data.model_version}</Badge>
              <Badge tone="teal">{formatNumber(data.transaction_count)} tx</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Ensemble intelligence.
              <span className="ml-2 hidden text-slate-500 sm:inline">Live dari ledger kamu.</span>
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-400">
              Random Forest + Gradient Boosting + Ridge untuk regresi, SVM untuk kategori, IsolationForest untuk anomali, dan KMeans + PCA untuk persona.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={rescan.isPending} onClick={() => void handleRescan()}>
              Rescan anomali
            </Button>
            <Button size="sm" icon={<Cpu className="h-4 w-4" />} loading={retrain.isPending} onClick={() => void handleRetrain()}>
              Retrain model
            </Button>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/5 pt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
          <span className="flex items-center gap-1"><Database className="h-3 w-3" /> train {formatDate(data.training_range.start)} → {formatDate(data.training_range.end)}</span>
          <span className="flex items-center gap-1"><Activity className="h-3 w-3" /> holdout {metrics.holdout_days} hari</span>
          <span className="flex items-center gap-1"><ShieldAlert className="h-3 w-3" /> baseline bersih: anomali dikecualikan</span>
          <span className="flex items-center gap-1"><GitBranch className="h-3 w-3" /> persona: {persona.persona}</span>
          <span className="ml-auto hidden sm:block">snapshot {relativeTime(data.generated_at)}</span>
          {lastTrain ? (
            <span className="flex items-center gap-1 text-teal">
              <Cpu className="h-3 w-3" /> retrain {formatNumber(lastTrain.duration)}ms · {formatNumber(lastTrain.transactions)} tx
            </span>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl size="sm" value={view} onChange={changeView} options={VIEWS} />
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
            {activeAnomalies.length} anomali aktif
          </span>
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-crimson" />
        </div>
      </div>

      {view === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <MetricCard label="Expense regressor" r2={metrics.expense.r2} mae={metrics.expense.mae} rmse={metrics.expense.rmse} accent="teal" icon={TrendingDown} />
            <MetricCard label="Income regressor" r2={metrics.income.r2} mae={metrics.income.mae} rmse={metrics.income.rmse} accent="violet" icon={TrendingUp} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-teal" />
                <div>
                  <p className="label-eyebrow">Ensemble composition</p>
                  <h3 className="text-sm font-semibold text-slate-100">Model weights</h3>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {weightRows.map((row, index) => (
                  <div key={row.key}>
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: row.color }} />
                        {row.label}
                      </span>
                      <span className="font-mono text-slate-400">{formatPercent(row.value * 100)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: row.color }}
                        initial={{ width: 0 }}
                        animate={{ width: `${row.value * 100}%` }}
                        transition={{ delay: index * 0.08, duration: 0.7 }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2.5">
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">Projected end of month</p>
                <p className="kpi-value mt-0.5 text-lg font-bold text-teal">
                  <CountUp value={data.projected_end_of_month_balance} format={(value) => formatCurrency(value)} />
                </p>
                <p className="mt-0.5 text-[9px] text-slate-600">dari saldo saat ini {formatCurrency(data.current_balance)}</p>
              </div>
            </Card>

            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="label-eyebrow">Explainability</p>
                  <h3 className="text-sm font-semibold text-slate-100">Feature importance</h3>
                </div>
                <Badge tone="slate"><Gauge className="h-3 w-3" /> top {Math.min(8, features.length)}</Badge>
              </div>
              <div className="mt-4 space-y-2">
                {features.slice(0, 8).map((feature, index) => (
                  <div key={feature.feature} className="flex items-center gap-2">
                    <span className="w-5 font-mono text-[8px] text-slate-600">{String(index + 1).padStart(2, "0")}</span>
                    <span className="w-28 truncate text-[10px] text-slate-300">{feature.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-teal/40 to-teal"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(3, feature.percentage)}%` }}
                        transition={{ delay: index * 0.04, duration: 0.6 }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-[9px] text-slate-500">{feature.percentage.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[10px] leading-relaxed text-slate-400">
                {data.explanation}
              </p>
            </Card>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Expense 7D", value: totals.expense_7d, tone: "text-crimson", icon: TrendingDown },
              { label: "Expense 30D", value: totals.expense_30d, tone: "text-crimson", icon: TrendingDown },
              { label: "Income 30D", value: totals.income_30d, tone: "text-emerald", icon: TrendingUp },
            ].map((item) => (
              <Card key={item.label} padded={false} className="p-4">
                <div className="flex items-center gap-2">
                  <item.icon className={cn("h-3.5 w-3.5", item.tone)} />
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
                </div>
                <p className={cn("kpi-value mt-2 text-lg font-bold", item.tone)}>{formatCurrency(item.value)}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {Object.entries(metrics.expense_components).slice(0, 4).map(([key, value]) => (
              <div key={key} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.015] px-3 py-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">{key.replace(/_/g, " ")}</span>
                <span className="font-mono text-[10px] text-slate-300">R² {value.r2.toFixed(3)} · MAE {formatCompact(value.mae)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {view === "forecast" ? (
        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="label-eyebrow">Time-series forecast · actual → ML</p>
                <h3 className="text-sm font-semibold text-slate-100">
                  14 hari aktual + {horizon} hari proyeksi · 80% confidence band
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="chip text-teal">R² {activeMetrics.r2.toFixed(3)}</span>
                <span className="chip text-slate-300">MAE {formatCompact(activeMetrics.mae)}</span>
                <span className="chip text-slate-300">RMSE {formatCompact(activeMetrics.rmse)}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                size="sm"
                value={horizon}
                onChange={(value) => setHorizon(value as 7 | 14 | 30)}
                options={[
                  { value: 7, label: "7 hari" },
                  { value: 14, label: "14 hari" },
                  { value: 30, label: "30 hari" },
                ]}
              />
              <SegmentedControl
                size="sm"
                value={forecastMetric}
                onChange={setForecastMetric}
                options={[
                  { value: "expense", label: "Expense" },
                  { value: "income", label: "Income" },
                  { value: "net", label: "Net" },
                ]}
              />
            </div>
            <div className="mt-4 h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartRows} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00F5D4" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="#00F5D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                  <Tooltip content={<TooltipCard currency />} />
                  <Area type="monotone" dataKey="value" name={forecastMetric === "net" ? "Net" : forecastMetric === "income" ? "Income" : "Expense"} stroke="#00F5D4" strokeWidth={2} fill="url(#forecastFill)" connectNulls />
                  <Line type="monotone" dataKey="upper" name="Upper bound" stroke="#00F5D4" strokeWidth={1} strokeDasharray="4 4" dot={false} opacity={0.45} connectNulls />
                  <Line type="monotone" dataKey="lower" name="Lower bound" stroke="#00F5D4" strokeWidth={1} strokeDasharray="4 4" dot={false} opacity={0.45} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-amber" /> 14 hari aktual</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-teal" /> proyeksi ensemble</span>
              <span>{actualQuery.isLoading ? "memuat aktual..." : `${chartRows.length} titik data`}</span>
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Expense 7 hari", value: totals.expense_7d, tone: "text-crimson" },
              { label: "Expense 14 hari", value: totals.expense_14d, tone: "text-crimson" },
              { label: "Income 14 hari", value: totals.income_14d, tone: "text-emerald" },
              { label: "Net 30 hari", value: totals.income_30d - totals.expense_30d, tone: "text-teal" },
            ].map((item) => (
              <Card key={item.label} padded={false} className="p-4">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
                <p className={cn("kpi-value mt-1.5 text-lg font-bold", item.tone)}>{formatCurrency(item.value)}</p>
              </Card>
            ))}
          </div>

          <Card padded={false} className="p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <LineChartIcon className="h-4 w-4 text-violet-300" />
              <h3 className="text-sm font-semibold text-slate-100">Daily forecast table</h3>
            </div>
            <div className="max-h-[280px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-obsidian/95">
                  <tr className="border-b border-white/8">
                    {["Tanggal", "Prediksi", "Lower", "Upper", "Income", "Net"].map((header) => (
                      <th key={header} className="px-2 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {horizonForecast.map((point, index) => (
                    <tr key={`${point.label}-${index}`} className="border-b border-white/[0.03]">
                      <td className="px-2 py-1.5 font-mono text-[9px] text-slate-400">{point.label}</td>
                      <td className="px-2 py-1.5 font-mono text-[9px] text-teal">{formatCompact(point.predicted)}</td>
                      <td className="px-2 py-1.5 font-mono text-[9px] text-slate-600">{formatCompact(point.lower)}</td>
                      <td className="px-2 py-1.5 font-mono text-[9px] text-slate-600">{formatCompact(point.upper)}</td>
                      <td className="px-2 py-1.5 font-mono text-[9px] text-emerald">{formatCompact(point.income)}</td>
                      <td className={cn("px-2 py-1.5 font-mono text-[9px]", point.net >= 0 ? "text-emerald" : "text-crimson")}>{formatCompact(point.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {view === "anomalies" ? (
        <Card padded={false} className="p-4 sm:p-5" accent="crimson">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="label-eyebrow">IsolationForest + z-score hybrid</p>
              <h3 className="text-sm font-semibold text-slate-100">Anomaly audit queue</h3>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="crimson" pulse>{activeAnomalies.length} aktif</Badge>
              <Badge tone="slate">{anomalies.length} total</Badge>
              <Button variant="secondary" size="sm" icon={<ScanSearch className="h-3.5 w-3.5" />} loading={rescan.isPending} onClick={() => void handleRescan()}>
                Rescan
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {anomalies.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald/20 bg-emerald/5 p-4 text-xs text-emerald">
                <CheckCircle2 className="h-4 w-4" /> Tidak ada anomali terdeteksi. Ledger bersih untuk sekarang.
              </div>
            ) : (
              anomalies.map((anomaly, index) => (
                <motion.div
                  key={anomaly.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center",
                    anomaly.is_reviewed ? "border-white/5 bg-white/[0.015] opacity-60" : "border-crimson/15 bg-crimson/[0.04]",
                  )}
                >
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border", anomaly.is_reviewed ? "border-white/8 bg-white/[0.03]" : "border-crimson/25 bg-crimson/10")}>
                    <AlertTriangle className={cn("h-4 w-4", anomaly.is_reviewed ? "text-slate-500" : "text-crimson")} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-slate-100">{anomaly.title}</p>
                      {anomaly.is_reviewed ? <Badge tone="slate">reviewed</Badge> : <Badge tone="crimson" pulse>critical</Badge>}
                    </div>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-500">
                      {anomaly.category} · {formatDate(anomaly.transaction_date)} · score {(anomaly.anomaly_score * 100).toFixed(1)}
                    </p>
                    {anomaly.anomaly_reason ? <p className="mt-1 line-clamp-2 text-[10px] text-slate-400">{anomaly.anomaly_reason}</p> : null}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <p className="kpi-value text-sm font-bold text-crimson">−{formatCurrency(anomaly.amount)}</p>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<PencilLine className="h-3.5 w-3.5" />}
                        onClick={() => navigate(`/app/transactions?search=${encodeURIComponent(anomaly.title)}`)}
                      >
                        Inspect
                      </Button>
                      {!anomaly.is_reviewed ? (
                        <Button variant="ghost" size="sm" onClick={() => void handleDismiss(anomaly.id)} loading={dismiss.isPending}>
                          Tandai reviewed
                        </Button>
                      ) : (
                        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-emerald">cleared</span>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </Card>
      ) : null}

      {view === "persona" ? (
        <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
          <Card padded={false} className="p-4 sm:p-5" accent="violet">
            <div className="flex items-center justify-between">
              <div>
                <p className="label-eyebrow">KMeans + PCA · 2D projection</p>
                <h3 className="text-sm font-semibold text-slate-100">Weekly spending clusters</h3>
              </div>
              <Badge tone="violet">{persona.cluster_count} clusters</Badge>
            </div>
            <div className="mt-3 h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 10, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(148,163,184,0.07)" strokeDasharray="3 6" />
                  <XAxis type="number" dataKey="x" name="PC1" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis type="number" dataKey="y" name="PC2" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                  {archetypeZones.map((zone) => (
                    <ReferenceArea
                      key={zone.name}
                      x1={zone.x1}
                      x2={zone.x2}
                      y1={zone.y1}
                      y2={zone.y2}
                      fill={zone.color}
                      fillOpacity={0.045}
                      stroke={zone.color}
                      strokeOpacity={0.12}
                      strokeDasharray="3 6"
                    >
                      <Label
                        value={zone.name}
                        position={zone.x1 < 0 && zone.y2 > 0 ? "insideTopLeft" : zone.x2 > 0 && zone.y2 > 0 ? "insideTopRight" : zone.x1 < 0 ? "insideBottomLeft" : "insideBottomRight"}
                        fill={zone.color}
                        fontSize={7}
                        opacity={0.55}
                      />
                    </ReferenceArea>
                  ))}
                  <ZAxis range={[46, 46]} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const point = payload[0]?.payload as { week?: string; cluster?: number } | undefined;
                      return (
                        <div className="rounded-lg border border-white/10 bg-obsidian/95 px-2.5 py-1.5 text-[10px] text-slate-300">
                          {point?.week} · cluster {point?.cluster}
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterData}>
                    {scatterData.map((point, index) => (
                      <Cell key={`${point.week}-${index}`} fill={CLUSTER_COLORS[point.cluster % CLUSTER_COLORS.length]} fillOpacity={0.75} />
                    ))}
                  </Scatter>
                  <Scatter data={[persona.current_point]} shape="star" fill="#FFFFFF">
                    <Cell fill="#FFFFFF" />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {Array.from({ length: persona.cluster_count }).map((_, index) => (
                <span key={index} className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: CLUSTER_COLORS[index % CLUSTER_COLORS.length] }} />
                  cluster {index}
                </span>
              ))}
              <span className="ml-auto flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white" /> current week
              </span>
            </div>
          </Card>

          <div className="space-y-4">
            <Card padded={false} className="relative overflow-hidden p-5" accent="violet">
              <div className="pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-violet/15 blur-2xl" />
              <div className="relative">
                <div className="flex items-center gap-2">
                  <Radar className="h-4 w-4 text-violet-300" />
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-violet/80">Spending persona</span>
                </div>
                <h3 className="font-display mt-2 text-2xl font-bold text-white">{persona.persona}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{persona.description}</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {Object.entries(persona.signals).map(([key, value]) => (
                    <div key={key} className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                      <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">{key.replace(/_/g, " ")}</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-100">{formatPercent(value * 100, 0)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <Card padded={false} className="p-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal" />
                <h3 className="text-sm font-semibold text-slate-100">Recommendations</h3>
              </div>
              <div className="mt-3 space-y-2">
                {persona.recommendations.map((recommendation) => (
                  <div key={recommendation} className="flex gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
                    <Zap className="mt-0.5 h-3 w-3 shrink-0 text-teal" />
                    {recommendation}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {view === "simulate" ? <WhatIfPanel baseBalance={data.current_balance} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.015] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
        <span className="flex items-center gap-1.5"><Cpu className="h-3 w-3 text-violet" /> sklearn core · numpy linear algebra · pandas-free</span>
        <span className="hidden sm:block">model v{data.model_version} · {formatNumber(data.transaction_count)} records</span>
        <span className="flex items-center gap-1.5"><ShieldAlert className="h-3 w-3 text-crimson" /> {data.anomaly_count} anomalies</span>
      </div>
    </div>
  );
}
