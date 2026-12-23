import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Lightbulb, RefreshCw, Target, TrendingDown, TrendingUp } from "lucide-react";
import { SplitRevealHeading } from "../components/motion/Motion";
import { api, apiError } from "../lib/api";
import { cn, formatCurrency, formatDateTime, formatNumber } from "../lib/format";
import { useAuthStore } from "../stores/authStore";
import type { SwotQuadrantKey, SwotResponse } from "../types";

const QUADRANT_META: Array<{
  key: SwotQuadrantKey;
  code: string;
  title: string;
  english: string;
  caption: string;
  icon: typeof TrendingUp;
  card: string;
  badge: string;
  bar: string;
  iconWrap: string;
}> = [
  {
    key: "strengths",
    code: "S",
    title: "Kekuatan",
    english: "Strengths",
    caption: "Faktor internal positif",
    icon: TrendingUp,
    card: "border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white",
    badge: "bg-emerald-100 text-emerald-800",
    bar: "bg-emerald-500",
    iconWrap: "bg-emerald-100 text-emerald-700",
  },
  {
    key: "weaknesses",
    code: "W",
    title: "Kelemahan",
    english: "Weaknesses",
    caption: "Faktor internal yang perlu dibenahi",
    icon: TrendingDown,
    card: "border-rose-200 bg-gradient-to-br from-rose-50 via-white to-white",
    badge: "bg-rose-100 text-rose-700",
    bar: "bg-rose-500",
    iconWrap: "bg-rose-100 text-rose-700",
  },
  {
    key: "opportunities",
    code: "O",
    title: "Peluang",
    english: "Opportunities",
    caption: "Faktor eksternal yang bisa dimanfaatkan",
    icon: Lightbulb,
    card: "border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white",
    badge: "bg-sky-100 text-sky-700",
    bar: "bg-sky-500",
    iconWrap: "bg-sky-100 text-sky-700",
  },
  {
    key: "threats",
    code: "T",
    title: "Ancaman",
    english: "Threats",
    caption: "Faktor eksternal yang perlu diantisipasi",
    icon: AlertTriangle,
    card: "border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white",
    badge: "bg-amber-100 text-amber-800",
    bar: "bg-amber-500",
    iconWrap: "bg-amber-100 text-amber-800",
  },
];

const STRATEGY_META = [
  { key: "so" as const, code: "SO", title: "Strategi SO", caption: "Kekuatan × Peluang", tone: "border-emerald-200 bg-emerald-50/60", chip: "bg-emerald-100 text-emerald-800" },
  { key: "wo" as const, code: "WO", title: "Strategi WO", caption: "Kelemahan × Peluang", tone: "border-sky-200 bg-sky-50/60", chip: "bg-sky-100 text-sky-700" },
  { key: "st" as const, code: "ST", title: "Strategi ST", caption: "Kekuatan × Ancaman", tone: "border-teal-200 bg-teal-50/60", chip: "bg-teal-100 text-teal-800" },
  { key: "wt" as const, code: "WT", title: "Strategi WT", caption: "Kelemahan × Ancaman", tone: "border-rose-200 bg-rose-50/60", chip: "bg-rose-100 text-rose-700" },
];

export function SwotPage() {
  const role = useAuthStore((state) => state.user?.role) ?? "petugas";
  const query = useQuery({
    queryKey: ["swot"],
    queryFn: async () => (await api.get<SwotResponse>("/api/swot")).data,
    staleTime: 30_000,
  });
  const data = query.data;
  const basis = data?.data_basis;
  const refresh = (): void => {
    void query.refetch();
  };

  return (
    <div className="space-y-5">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-melon-dark">
            {role === "admin" ? "Perencanaan strategis · analisis 4 kuadran agen" : "Perencanaan strategis · analisis 4 kuadran pangkalan"}
          </p>
          <SplitRevealHeading tag="h1" className="mt-1 text-3xl font-black tracking-[-.04em]" text="Analisis SWOT" />
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Ringkasan kekuatan, kelemahan, peluang, dan ancaman yang dihitung otomatis dari stok, keuangan, target, anggaran, serta model machine learning.
          </p>
        </div>
        <button type="button" className="btn-primary px-4 py-3" onClick={refresh} disabled={query.isFetching}>
          <RefreshCw className={cn("h-4 w-4", query.isFetching && "animate-spin")} />
          Hitung ulang
        </button>
      </section>

      {query.isLoading ? (
        <section className="card p-6 text-sm text-slate-400" role="status">Menghitung SWOT dari data pangkalan...</section>
      ) : null}

      {query.isError ? (
        <section className="card p-5" role="alert">
          <p className="text-sm font-bold text-safety-crimson">Analisis SWOT belum termuat</p>
          <p className="mt-1 text-xs text-slate-500">{apiError(query.error)}</p>
          <button type="button" className="btn-secondary mt-3 px-3 py-2 text-xs" onClick={refresh}>Coba lagi</button>
        </section>
      ) : null}

      {data && basis ? (
        <>
          <section className="relative overflow-hidden rounded-3xl border border-sky-300/70 bg-gradient-to-br from-indigo-50 via-white to-emerald-100/80 p-5 shadow-glass">
            <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl" />
            <div className="relative flex items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-950 text-white">
                <Lightbulb className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-indigo-700">Ringkasan eksekutif</p>
                <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-800">{data.summary}</p>
                <p className="mt-2 text-[10px] text-slate-400">
                  Dihitung {formatDateTime(data.generated_at)} dari data live pangkalan · skor 0–100, semakin tinggi semakin kuat atau mendesak.
                </p>
              </div>
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {QUADRANT_META.map((meta) => {
              const quadrant = data.quadrants[meta.key];
              const Icon = meta.icon;
              return (
                <article key={meta.key} className={cn("rounded-3xl border p-4 shadow-glass", meta.card)} data-swot-score={meta.key}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("grid h-9 w-9 place-items-center rounded-xl", meta.iconWrap)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[9px] font-bold", meta.badge)}>{meta.code} · {quadrant.items.length} faktor</span>
                  </div>
                  <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">{meta.title} · {meta.english}</p>
                  <p className="mt-1 text-2xl font-black text-slate-950">
                    {formatNumber(quadrant.score, 1)} <span className="text-xs font-bold text-slate-400">/100</span>
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/80">
                    <div className={cn("h-full rounded-full", meta.bar)} style={{ width: `${Math.max(2, Math.min(100, quadrant.score))}%` }} />
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {QUADRANT_META.map((meta) => {
              const quadrant = data.quadrants[meta.key];
              const Icon = meta.icon;
              return (
                <section key={meta.key} className={cn("rounded-3xl border p-5 shadow-glass", meta.card)} data-swot-quadrant={meta.key}>
                  <div className="mb-4 flex items-start gap-3">
                    <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-2xl", meta.iconWrap)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{meta.caption}</p>
                      <h2 className="text-lg font-black text-slate-950">
                        {meta.title} <span className="text-xs font-bold text-slate-400">({meta.english})</span>
                      </h2>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black", meta.badge)}>{formatNumber(quadrant.score, 1)}</span>
                  </div>
                  <div className="space-y-2.5">
                    {quadrant.items.map((item, index) => (
                      <article key={`${meta.key}-${index}`} className="rounded-2xl border border-white/80 bg-white/85 p-3.5 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={cn("rounded-full px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide", meta.badge)}>{item.tag}</span>
                              <span className="text-[9px] font-semibold text-slate-400">{item.metric}</span>
                            </div>
                            <h3 className="mt-1 text-sm font-black leading-snug text-slate-900">{item.title}</h3>
                          </div>
                          <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-black text-slate-700">{formatNumber(item.score, 0)}</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.detail}</p>
                        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={cn("h-full rounded-full", meta.bar)} style={{ width: `${Math.max(3, Math.min(100, item.score))}%` }} />
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          <section className="card p-4 sm:p-5">
            <div className="mb-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Matriks strategi · kombinasi kuadran</p>
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-950">
                <Target className="h-4 w-4 text-melon-dark" />Rekomendasi Strategi SWOT
              </h2>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {STRATEGY_META.map((meta) => (
                <article key={meta.key} className={cn("rounded-2xl border p-4", meta.tone)} data-swot-strategy={meta.key}>
                  <div className="flex items-center gap-2">
                    <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-black", meta.chip)}>{meta.code}</span>
                    <div>
                      <b className="text-sm text-slate-950">{meta.title}</b>
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{meta.caption}</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {data.strategies[meta.key].map((entry, index) => (
                      <li key={`${meta.key}-${index}`} className="rounded-xl bg-white/85 p-3">
                        <p className="flex items-start gap-2 text-xs font-black text-slate-900">
                          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {entry.title}
                        </p>
                        <p className="mt-1 pl-5 text-[11px] leading-relaxed text-slate-600">{entry.detail}</p>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <section className="card p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Dasar perhitungan</p>
                <h2 className="text-lg font-black text-slate-950">Data live yang dianalisis</h2>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600">
                Engine ML: {basis.ml.engine} · v{basis.ml.model_version}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Stok siap jual", value: `${formatNumber(basis.stocks.full)} tabung`, hint: `${formatNumber(basis.stocks.ready_percent, 1)}% dari ${formatNumber(basis.stocks.total)} tabung beredar` },
                { label: "Tabung kosong", value: `${formatNumber(basis.stocks.empty)} tabung`, hint: `${formatNumber(basis.stocks.empty_percent, 1)}% menunggu isi ulang` },
                { label: "Kapasitas terisi", value: `${formatNumber(basis.stocks.utilization_percent, 1)}%`, hint: `${formatNumber(basis.stocks.headroom)} slot tersisa dari ${formatNumber(basis.stocks.capacity)}` },
                { label: "Transaksi tercatat", value: `${formatNumber(basis.transactions.count)} transaksi`, hint: `${formatNumber(basis.transactions.anomalies)} anomali · ${formatCurrency(basis.transactions.income)} masuk` },
                { label: "Target dana", value: formatCurrency(basis.goals.current), hint: `${formatNumber(basis.goals.progress_percent, 1)}% dari ${formatCurrency(basis.goals.target)}` },
                { label: "Anggaran bulanan", value: formatCurrency(basis.budgets.monthly_limit), hint: `${basis.budgets.count} kategori · ${basis.budgets.month}` },
                { label: "Beban rutin", value: `${formatCurrency(basis.recurring.monthly_expense)}/bln`, hint: `${basis.recurring.active} jadwal aktif` },
                { label: "Status ML", value: basis.ml.data_available ? "Terlatih" : "Menunggu data", hint: `${basis.ml.transaction_count} transaksi · akurasi ${formatNumber(basis.ml.accuracy_percent, 1)}%` },
              ].map((tile) => (
                <div key={tile.label} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{tile.label}</p>
                  <p className="mt-1 text-sm font-black text-slate-900">{tile.value}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{tile.hint}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
