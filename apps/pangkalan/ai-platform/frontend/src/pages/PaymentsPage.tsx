import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  ExternalLink,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/Feedback";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useGoals, usePaymentMethods, usePaymentMutations, usePaymentSummary, usePayments } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { cn, formatCompact, formatCurrency, formatDate, relativeTime } from "@/lib/format";
import { hapticSuccess, hapticTap } from "@/lib/native";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { GatewayType, Payment, PaymentCheckoutResponse } from "@/lib/types";

const PRESETS = [100_000, 250_000, 500_000, 1_000_000];

const STATUS_META: Record<Payment["status"], { label: string; tone: "teal" | "amber" | "crimson" | "slate"; icon: typeof CheckCircle2 }> = {
  paid: { label: "Lunas", tone: "teal", icon: CheckCircle2 },
  pending: { label: "Menunggu", tone: "amber", icon: Clock3 },
  expired: { label: "Kedaluwarsa", tone: "slate", icon: XCircle },
  failed: { label: "Gagal", tone: "crimson", icon: XCircle },
};

function GatewayLogo({ gateway }: { gateway: GatewayType }) {
  const isMidtrans = gateway === "midtrans";
  return (
    <span
      className={cn(
        "flex h-11 w-11 items-center justify-center rounded-xl border",
        isMidtrans
          ? "border-teal/25 bg-teal/10 text-teal"
          : "border-violet/25 bg-violet/10 text-violet-300",
      )}
    >
      {isMidtrans ? <QrCode className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
    </span>
  );
}

export function PaymentsPage() {
  const methodsQuery = usePaymentMethods();
  const summaryQuery = usePaymentSummary();
  const paymentsQuery = usePayments();
  const goalsQuery = useGoals();
  const { checkout, simulate, cancel } = usePaymentMutations();
  const toast = useUiStore((state) => state.pushToast);

  const [gateway, setGateway] = useState<GatewayType>("midtrans");
  const [amount, setAmount] = useState(250_000);
  const [goalId, setGoalId] = useState<string>("");
  const [checkoutResult, setCheckoutResult] = useState<PaymentCheckoutResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const methods = methodsQuery.data?.items ?? [];
  const activeMethod = methods.find((item) => item.gateway === gateway);
  const payments = paymentsQuery.data ?? [];
  const summary = summaryQuery.data;
  const goals = goalsQuery.data ?? [];

  const chartData = useMemo(() => {
    const monthly = summary?.monthly ?? [];
    if (monthly.length) return monthly;
    return [{ month: "now", label: "Now", amount: 0 }];
  }, [summary]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (amount < 10_000) {
      setError("Nominal minimum Rp 10.000.");
      return;
    }
    try {
      sfx.play("click");
      const result = await checkout.mutateAsync({
        gateway,
        amount,
        goal_id: goalId ? Number(goalId) : null,
        description: goalId
          ? `Top up target ${goals.find((goal) => goal.id === Number(goalId))?.title ?? ""}`.trim()
          : `Top up saldo via ${gateway === "midtrans" ? "Midtrans" : "Xendit"}`,
      });
      setCheckoutResult(result);
      toast({
        tone: "info",
        title: "Transaksi dibuat",
        description: result.simulated
          ? "Mode simulasi · selesaikan untuk menguji kredit otomatis."
          : "Halaman pembayaran gateway siap dibuka.",
      });
      if (result.checkout_url && !result.simulated) {
        window.open(result.checkout_url, "_blank", "noopener,noreferrer");
      }
    } catch (failure) {
      const message = extractErrorMessage(failure);
      setError(message);
      sfx.play("error");
      toast({ tone: "error", title: "Checkout gagal", description: message });
    }
  };

  const finishSimulation = async () => {
    if (!checkoutResult) return;
    try {
      await simulate.mutateAsync(checkoutResult.payment.id);
      sfx.play("success");
      void hapticSuccess();
      toast({
        tone: "success",
        title: "Pembayaran lunas",
        description: `${formatCurrency(checkoutResult.payment.amount)} dikreditkan otomatis.`,
      });
      setCheckoutResult(null);
    } catch (failure) {
      const message = extractErrorMessage(failure);
      toast({ tone: "error", title: "Simulasi gagal", description: message });
    }
  };

  const cancelPayment = async (payment: Payment) => {
    try {
      await cancel.mutateAsync(payment.id);
      toast({ tone: "warning", title: "Pembayaran dibatalkan", description: payment.reference });
    } catch (failure) {
      toast({ tone: "error", title: "Gagal membatalkan", description: extractErrorMessage(failure) });
    }
  };

  if (methodsQuery.isLoading || summaryQuery.isLoading) {
    return <PageLoader label="Menyiapkan payment gateway..." />;
  }
  if (methodsQuery.isError) {
    return <ErrorState message="Payment gateway tidak tersedia." onRetry={() => void methodsQuery.refetch()} />;
  }

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-teal/[0.08] via-violet/[0.05] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Zap className="h-4 w-4 text-teal" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-teal/80">Payment hub · Midtrans + Xendit</span>
              {methodsQuery.data?.demo_mode ? <Badge tone="amber">demo simulation</Badge> : <Badge tone="teal">live keys</Badge>}
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Top up yang langsung masuk ledger.
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-400">
              Checkout Midtrans Snap atau Xendit Invoice, kredit otomatis ke target tabungan, dan audit trail transaksi
              tanpa langkah manual.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/6 bg-white/[0.025] px-3 py-2.5">
              <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">Total lunas</p>
              <p className="mt-1 text-sm font-bold text-teal">
                <CountUp value={summary?.total_paid ?? 0} format={formatCurrency} />
              </p>
            </div>
            <div className="rounded-xl border border-white/6 bg-white/[0.025] px-3 py-2.5">
              <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">Menunggu</p>
              <p className="mt-1 text-sm font-bold text-amber">{formatCurrency(summary?.total_pending ?? 0)}</p>
            </div>
            <div className="col-span-2 rounded-xl border border-white/6 bg-white/[0.025] px-3 py-2.5 sm:col-span-1">
              <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">Transaksi</p>
              <p className="mt-1 text-sm font-bold text-slate-100">{summary?.count ?? 0}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
        <Card padded={false} className="p-4 sm:p-5" accent="teal">
          <CardHeader
            eyebrow="Checkout builder"
            title="Pilih gateway & nominal"
            action={<ShieldCheck className="h-4 w-4 text-teal" />}
          />
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {methods.map((method) => {
                const active = gateway === method.gateway;
                return (
                  <button
                    key={method.gateway}
                    type="button"
                    onClick={() => {
                      setGateway(method.gateway);
                      setCheckoutResult(null);
                      sfx.play("toggle");
                      void hapticTap();
                    }}
                    className={cn(
                      "relative rounded-xl border p-3 text-left transition-all",
                      active
                        ? "border-teal/35 bg-teal/[0.06] shadow-[0_0_26px_rgba(0,245,212,0.08)]"
                        : "border-white/8 bg-white/[0.02] hover:border-white/15",
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <GatewayLogo gateway={method.gateway} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100">{method.label}</p>
                        <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-slate-500">{method.description}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <Badge tone={method.configured ? "teal" : "amber"}>{method.mode}</Badge>
                      <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                        {method.configured ? "keys terpasang" : "simulasi"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Nominal top up</label>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-void/50 px-3">
                <span className="text-xs font-semibold text-slate-500">Rp</span>
                <input
                  type="number"
                  min={10_000}
                  max={100_000_000}
                  step={10_000}
                  value={amount}
                  onChange={(event) => setAmount(Number(event.target.value))}
                  className="h-11 w-full bg-transparent font-mono text-base font-semibold text-slate-100 outline-none"
                  aria-label="Nominal top up"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(preset);
                      sfx.play("click");
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 font-mono text-[10px] transition-colors",
                      amount === preset
                        ? "border-teal/40 bg-teal/10 text-teal"
                        : "border-white/8 text-slate-400 hover:text-slate-200",
                    )}
                  >
                    {formatCompact(preset)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="payment-goal" className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
                Kredit ke target tabungan <span className="text-slate-600">(opsional)</span>
              </label>
              <select
                id="payment-goal"
                value={goalId}
                onChange={(event) => setGoalId(event.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-void/60 px-3 text-xs text-slate-200 outline-none focus:border-teal/40"
              >
                <option value="">Saldo umum (tanpa target)</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title} · {formatCurrency(goal.current_amount)} / {formatCurrency(goal.target_amount)}
                  </option>
                ))}
              </select>
            </div>

            {error ? <p className="rounded-lg border border-crimson/25 bg-crimson/[0.06] px-3 py-2 text-[10px] text-crimson">{error}</p> : null}

            <Button type="submit" block loading={checkout.isPending} icon={<Wallet className="h-4 w-4" />}>
              Buat pembayaran {formatCurrency(amount)}
            </Button>

            {activeMethod ? (
              <p className="text-center font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
                {activeMethod.configured ? "live gateway · redirect + webhook" : "demo mode · simulasi pembayaran lokal"}
              </p>
            ) : null}
          </form>

          {checkoutResult ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "mt-4 rounded-xl border p-3",
                checkoutResult.simulated ? "border-amber/25 bg-amber/[0.05]" : "border-teal/25 bg-teal/[0.05]",
              )}
            >
              <div className="flex items-start gap-2">
                <Sparkles className={cn("mt-0.5 h-4 w-4", checkoutResult.simulated ? "text-amber" : "text-teal")} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-100">
                    {checkoutResult.simulated ? "Pembayaran simulasi siap" : "Halaman pembayaran dibuat"}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">{checkoutResult.instructions}</p>
                  <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                    {checkoutResult.payment.reference}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {checkoutResult.simulated ? (
                      <Button size="sm" variant="success" loading={simulate.isPending} onClick={() => void finishSimulation()} icon={<BadgeCheck className="h-3.5 w-3.5" />}>
                        Simulasikan pembayaran
                      </Button>
                    ) : checkoutResult.checkout_url ? (
                      <a href={checkoutResult.checkout_url} target="_blank" rel="noreferrer">
                        <Button size="sm" icon={<ExternalLink className="h-3.5 w-3.5" />}>Buka halaman gateway</Button>
                      </a>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => setCheckoutResult(null)}>
                      Tutup
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5">
            <CardHeader eyebrow="Recharts · arus top up" title="Volume pembayaran" action={<Banknote className="h-4 w-4 text-violet-300" />} />
            <div className="mt-4 h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 8 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatCompact(value)} />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.03)" }}
                    contentStyle={{ background: "#0b1220", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 10 }}
                    formatter={(value: number) => [formatCurrency(value), "Top up"]}
                  />
                  <Bar dataKey="amount" name="Top up" fill="#8B5CF6" fillOpacity={0.75} radius={[6, 6, 0, 0]} onClick={() => void hapticTap()} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card padded={false} className="p-4 sm:p-5">
            <CardHeader eyebrow="Riwayat gateway" title="Pembayaran terakhir" action={<ReceiptText className="h-4 w-4 text-teal" />} />
            <div className="mt-3 max-h-[240px] space-y-2 overflow-y-auto pr-1">
              {payments.length === 0 ? (
                <EmptyState title="Belum ada pembayaran" description="Buat checkout pertama untuk melihat riwayat di sini." className="py-8" />
              ) : (
                payments.map((payment) => {
                  const meta = STATUS_META[payment.status];
                  return (
                    <div key={payment.id} className="flex items-center gap-2.5 rounded-xl border border-white/6 bg-white/[0.02] px-3 py-2">
                      <GatewayLogo gateway={payment.gateway} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[10px] font-semibold text-slate-200">{payment.reference}</p>
                          <Badge tone={meta.tone}>
                            <meta.icon className="mr-1 h-2.5 w-2.5" /> {meta.label}
                          </Badge>
                        </div>
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                          {formatDate(payment.created_at)} · {relativeTime(payment.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[11px] font-semibold text-slate-100">{formatCurrency(payment.amount)}</p>
                        {payment.status === "pending" ? (
                          <div className="mt-1 flex justify-end gap-1">
                            {payment.is_simulated ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await simulate.mutateAsync(payment.id);
                                    sfx.play("success");
                                    void hapticSuccess();
                                    toast({ tone: "success", title: "Pembayaran lunas", description: payment.reference });
                                  } catch (failure) {
                                    toast({ tone: "error", title: "Gagal", description: extractErrorMessage(failure) });
                                  }
                                }}
                                className="font-mono text-[8px] uppercase tracking-wide text-teal hover:underline"
                              >
                                bayar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => void cancelPayment(payment)}
                              className="font-mono text-[8px] uppercase tracking-wide text-slate-600 hover:text-crimson"
                            >
                              batalkan
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: ShieldCheck, title: "Webhook aman", text: "Signature SHA-512 Midtrans dan callback token Xendit diverifikasi server-side." },
          { icon: ArrowUpRight, title: "Kredit otomatis", text: "Status lunas langsung menambah target tabungan dan menulis transaksi income." },
          { icon: BadgeCheck, title: "Audit lengkap", text: "Setiap checkout, pembayaran, dan pembatalan tercatat di audit trail." },
        ].map((item) => (
          <Card key={item.title} padded={false} className="p-4">
            <div className="flex items-center gap-2">
              <item.icon className="h-4 w-4 text-teal" />
              <p className="text-xs font-semibold text-slate-100">{item.title}</p>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{item.text}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
