import { motion } from "framer-motion";
import { CircleAlert, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { cn, formatCurrency, formatDate, formatNumber } from "../../lib/format";
import type { ProfitPrediction } from "../../types";

function CashflowRow({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "positive" | "negative" | "neutral";
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-slate-500">{label}</span>
      <b
        className={cn(
          "tabular-nums",
          tone === "positive"
            ? "text-melon-dark"
            : tone === "negative"
              ? "text-safety-crimson"
              : "text-slate-900",
        )}
      >
        {formatCurrency(value)}
      </b>
    </div>
  );
}

export function ProfitPredictionCard({
  prediction,
  loading = false,
  error = false,
  errorMessage = null,
}: {
  prediction?: ProfitPrediction;
  loading?: boolean;
  error?: boolean;
  errorMessage?: string | null;
}) {
  if (loading) {
    return (
      <section className="card p-5 text-xs text-slate-400">
        Menghitung prediksi laba/rugi bulan ini dari ledger terbaru...
      </section>
    );
  }
  if (error) {
    return (
      <section className="card flex items-start gap-2.5 p-5 text-xs text-slate-600" role="status">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
        <div>
          <p className="font-bold text-slate-700">Prediksi laba/rugi bulan ini</p>
          <p className="mt-0.5 leading-relaxed text-slate-500">
            {errorMessage?.trim() || "Prediksi laba/rugi belum dapat dimuat. Perbarui model atau coba lagi."}
          </p>
        </div>
      </section>
    );
  }
  if (!prediction) return null;

  const profit = prediction.prediction === "profit";
  const profitPercent = Math.round(prediction.probability_profit * 1000) / 10;
  const lossPercent = Math.round(prediction.probability_loss * 1000) / 10;
  const maxAbsNet = Math.max(1, ...prediction.history.map((item) => Math.abs(item.net)));

  return (
    <motion.section
      className={cn(
        "card overflow-hidden border p-4 sm:p-5",
        profit ? "border-emerald-200/80" : "border-red-200/80",
      )}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Prediksi laba/rugi bulan ini · {prediction.month_label}
          </p>
          <h3 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-black">
            {profit ? (
              <TrendingUp className="h-5 w-5 text-melon-dark" />
            ) : (
              <TrendingDown className="h-5 w-5 text-safety-crimson" />
            )}
            {profit ? "Diprediksi Profit" : "Diprediksi Rugi"}
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Data s.d. {formatDate(prediction.as_of)}
            </span>
          </h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">{prediction.summary}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-wider",
              profit ? "bg-melon/10 text-melon-dark" : "bg-red-50 text-safety-crimson",
            )}
          >
            {profit ? "Profit" : "Rugi"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5" />
            Keyakinan {prediction.confidence_percent.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div
          className={cn(
            "rounded-2xl border p-4",
            profit ? "border-emerald-200 bg-emerald-50/60" : "border-red-200 bg-red-50/60",
          )}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Proyeksi akhir bulan
          </p>
          <p
            className={cn(
              "mt-1 text-2xl font-black tracking-tight tabular-nums",
              profit ? "text-melon-dark" : "text-safety-crimson",
            )}
          >
            {formatCurrency(prediction.projected_month_end.net)}
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            Pemasukan {formatCurrency(prediction.projected_month_end.income)} · Pengeluaran{" "}
            {formatCurrency(prediction.projected_month_end.expense)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Peluang profit</span>
            <span className="text-melon-dark">{profitPercent.toFixed(1)}%</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-melon to-flame"
              style={{ width: `${Math.min(100, Math.max(0, profitPercent))}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Peluang rugi</span>
            <span className="text-safety-crimson">{lossPercent.toFixed(1)}%</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-safety-crimson/80"
              style={{ width: `${Math.min(100, Math.max(0, lossPercent))}%` }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-500">
            Monte Carlo {formatNumber(prediction.simulations)} jalur · sisa {prediction.days_remaining}{" "}
            hari
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Rentang keyakinan 90%
          </p>
          <p className="mt-1 text-lg font-black tabular-nums text-slate-900">
            {formatCurrency(prediction.net_interval_90.lower)}{" "}
            <span className="text-slate-300">–</span>{" "}
            {formatCurrency(prediction.net_interval_90.upper)}
          </p>
          <div className="mt-3 space-y-1.5">
            <CashflowRow
              label="Realisasi bulan ini"
              value={prediction.actual.net}
              tone={prediction.actual.net >= 0 ? "positive" : "negative"}
            />
            <CashflowRow
              label={`Proyeksi sisa ${prediction.days_remaining} hari`}
              value={prediction.projected_remaining.net}
              tone={prediction.projected_remaining.net >= 0 ? "positive" : "negative"}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Faktor pembentuk prediksi
          </p>
          <div className="mt-2 space-y-3">
            {prediction.factors.length === 0 ? (
              <p className="text-[10px] leading-relaxed text-slate-400">
                Belum ada faktor pembentuk prediksi yang tercatat.
              </p>
            ) : null}
            {prediction.factors.map((factor) => (
              <div key={factor.label}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <b>{factor.label}</b>
                  <span
                    className={cn(
                      "font-black tabular-nums",
                      factor.tone === "positive"
                        ? "text-melon-dark"
                        : factor.tone === "negative"
                          ? "text-safety-crimson"
                          : "text-slate-600",
                    )}
                  >
                    {formatCurrency(factor.amount)}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                  {factor.description}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Riwayat laba bersih bulanan
          </p>
          <div className="mt-2 space-y-2">
            {prediction.history.length === 0 ? (
              <p className="text-[10px] leading-relaxed text-slate-400">
                Belum ada riwayat laba bersih bulanan.
              </p>
            ) : null}
            {prediction.history.map((item) => (
              <div key={item.month}>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-slate-600">
                    {item.label}
                    {item.is_partial ? " (berjalan)" : ""}
                  </span>
                  <span
                    className={cn(
                      "font-black tabular-nums",
                      item.outcome === "profit" ? "text-melon-dark" : "text-safety-crimson",
                    )}
                  >
                    {formatCurrency(item.net)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      item.outcome === "profit"
                        ? "bg-gradient-to-r from-melon to-flame"
                        : "bg-safety-crimson/80",
                    )}
                    style={{
                      width: `${Math.max(4, Math.min(100, (Math.abs(item.net) / maxAbsNet) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
        {prediction.method} {prediction.note}
      </p>
    </motion.section>
  );
}
