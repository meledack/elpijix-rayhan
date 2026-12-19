import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BellRing, CircleAlert, CircleDollarSign, ListPlus, Minus, PackageCheck, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedCounter, AnimatedRoleGreeting, OdometerDigits, SplitRevealHeading } from "../components/motion/Motion";
import { Lpg3DViewer } from "../components/3d/Lpg3DViewer";
import { TactileCard, emitConfirmation } from "../components/interaction/GlobalClickFeedbackLayer";
import { api } from "../lib/api";
import { cn, formatCompact, formatCurrency, formatDate, formatDateTime, formatNumber, formatPercent, safeNumber } from "../lib/format";
import { ROLE_META } from "../lib/roles";
import { sfx } from "../lib/audio";
import { hapticCylinder, hapticSuccess, hapticWarning } from "../lib/native";
import { useInvalidateFinanceData } from "../hooks/useInvalidateFinanceData";
import type { AnomalyItem, AuditEntry, DashboardOverview, Kpi, SavingsGoal } from "../types";

const MIX_COLORS = ["#16A34A", "#DB2777", "#0284C7"];
const VARIANT_COLORS: Record<string, string> = { "LPG 3 kg (Melon)": "#16A34A", "Bright Gas 5.5 kg": "#DB2777", "Elpiji 12 kg": "#0284C7" };
const VARIANT_SHORT: Record<string, string> = { "LPG 3 kg (Melon)": "Melon 3 kg", "Bright Gas 5.5 kg": "Bright Gas", "Elpiji 12 kg": "Elpiji 12 kg" };

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color?: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return <motion.div className="rounded-xl border border-slate-200 bg-slate-950 px-3 py-2 text-xs text-white shadow-lift" initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }}><p className="mb-1 font-semibold text-slate-300">{label}</p>{payload.map((item) => <p key={item.name} className="my-0.5"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: item.color ?? "#22C55E" }} />{item.name}: <b><AnimatedCounter value={safeNumber(item.value)} format="currency" duration={500} /></b></p>)}</motion.div>;
}

/** Seven proportional track rails with a spring-lifted selection and a dark floating recap pill. */
export function WeeklyBar({ data }: { data: DashboardOverview["weekly"] }) {
  const [selected, setSelected] = useState<number | null>(data.length ? data.length - 1 : null);
  useEffect(() => { setSelected((current) => (data.length === 0 ? null : current === null || current > data.length - 1 ? data.length - 1 : current)); }, [data.length]);
  const selectedDay = selected === null ? null : data[selected];
  const max = Math.max(1, ...data.flatMap((day) => [day.income, day.expense]));
  if (!data.length) return <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">Belum ada arus kas tujuh hari terakhir.</p>;
  return <div className="relative">
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {data.map((day, index) => {
        const active = selected === index;
        const incomePercent = Math.max(2, (day.income / max) * 100);
        const expensePercent = Math.max(2, (day.expense / max) * 100);
        return <button
          key={`${day.date}-${day.day}`}
          type="button"
          onClick={() => { setSelected(index); sfx.playNavTick(); }}
          onPointerEnter={() => setSelected(index)}
          className={cn("group flex h-52 flex-col items-center justify-end gap-1.5 rounded-2xl border p-1.5 transition sm:p-2", active ? "border-emerald-300 bg-gradient-to-b from-emerald-50 to-sky-50 ring-2 ring-emerald-200/70" : "border-slate-200/70 bg-slate-100/95 hover:border-sky-200 hover:bg-sky-50/70")}
          aria-label={`${day.day}: pemasukan ${formatCurrency(day.income)}, pengeluaran ${formatCurrency(day.expense)}`}
          aria-pressed={active}
        >
          <span className="flex h-full w-full items-end justify-center gap-1">
            <motion.span className="w-2.5 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 sm:w-3.5" animate={{ height: `${incomePercent}%` }} transition={{ type: "spring", stiffness: 180, damping: 20 }} whileHover={{ scaleY: 1.04, originY: 1 }} title={`Pemasukan ${formatCurrency(day.income)}`} />
            <motion.span className="w-2.5 rounded-t-md bg-gradient-to-t from-sky-600 to-sky-400 sm:w-3.5" animate={{ height: `${expensePercent}%` }} transition={{ type: "spring", stiffness: 180, damping: 20 }} whileHover={{ scaleY: 1.04, originY: 1 }} title={`Pengeluaran ${formatCurrency(day.expense)}`} />
          </span>
          <span className={cn("text-[9px] font-bold", active ? "text-emerald-800" : "text-slate-500")}>{day.day}</span>
        </button>;
      })}
    </div>
    <AnimatePresence mode="wait">
      {selectedDay ? <motion.div key={`${selectedDay.date}-summary`} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#0F172A] px-4 py-3 text-white shadow-lift" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]">
          <span className="font-bold text-slate-200">{selectedDay.day} · {formatDate(selectedDay.date)}</span>
          <span>Masuk <b className="text-melon-bright"><AnimatedCounter value={selectedDay.income} format="currency" duration={500} /></b></span>
          <span>Keluar <b className="text-flame-sky"><AnimatedCounter value={selectedDay.expense} format="currency" duration={500} /></b></span>
          <span>Tabung <b><AnimatedCounter value={selectedDay.cylinders} duration={500} /></b></span>
        </div>
        <span className="max-w-full truncate text-[9px] text-slate-400">Top: {selectedDay.top_item}</span>
      </motion.div> : null}
    </AnimatePresence>
  </div>;
}

/** Single stacked composition bar: pemasukan vs pengeluaran share of the 7-day flow. */
export function CompositionBar({ data }: { data: DashboardOverview["weekly"] }) {
  const income = data.reduce((sum, day) => sum + day.income, 0);
  const expense = data.reduce((sum, day) => sum + day.expense, 0);
  const total = income + expense;
  const incomePercent = total > 0 ? (income / total) * 100 : 50;
  if (!data.length) return null;
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
      <div className="mb-2 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400">
        <span>Komposisi arus 7 hari</span>
        <span className="normal-case tracking-normal text-slate-500">Total {formatCurrency(total)}</span>
      </div>
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-200 shadow-inner" role="img" aria-label={`Komposisi pemasukan ${formatNumber(incomePercent, 1)} persen, pengeluaran ${formatNumber(100 - incomePercent, 1)} persen`}>
        <motion.span className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400" initial={{ width: 0 }} animate={{ width: `${incomePercent}%` }} transition={{ duration: .9, ease: [.22, 1, .36, 1] }} />
        <motion.span className="h-full bg-gradient-to-r from-sky-500 to-sky-400" initial={{ width: 0 }} animate={{ width: `${100 - incomePercent}%` }} transition={{ duration: .9, delay: .12, ease: [.22, 1, .36, 1] }} />
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-[10px]">
        <span className="flex items-center gap-1.5 text-slate-500"><i className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />Masuk <b className="text-slate-900"><AnimatedCounter value={income} format="currency" duration={700} /></b></span>
        <span className="flex items-center gap-1.5 text-slate-500"><i className="h-2 w-2 shrink-0 rounded-full bg-sky-500" />Keluar <b className="text-slate-900"><AnimatedCounter value={expense} format="currency" duration={700} /></b></span>
        <span className="text-right text-slate-500">Rasio <b className="text-slate-900">{formatNumber(incomePercent, 1)}%</b> masuk</span>
      </div>
    </div>
  );
}

export function CashflowChart({ data }: { data: DashboardOverview["cashflow"] }) {
  return <ResponsiveContainer width="100%" height={275}><AreaChart data={data} margin={{ top: 12, right: 10, left: -12, bottom: 0 }}><defs><linearGradient id="cashIncome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22C55E" stopOpacity={.38} /><stop offset="1" stopColor="#22C55E" stopOpacity={0} /></linearGradient><linearGradient id="cashExpense" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0284C7" stopOpacity={.3} /><stop offset="1" stopColor="#0284C7" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 5" stroke="#E2E8F0" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#475569", fontSize: 8 }} axisLine={false} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} /><YAxis tick={{ fill: "#475569", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${Number(value) / 1_000_000}M`} /><Tooltip content={<CustomTooltip />} /><Area type="monotone" dataKey="income" name="Pemasukan" stroke="#16A34A" strokeWidth={2.5} fill="url(#cashIncome)" /><Area type="monotone" dataKey="expense" name="Pengeluaran" stroke="#0284C7" strokeWidth={2.5} fill="url(#cashExpense)" /></AreaChart></ResponsiveContainer>;
}

export function MixDonut({ data }: { data: DashboardOverview["mix"] }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return <div className="relative"><ResponsiveContainer width="100%" height={250}><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3} stroke="none">{data.map((entry, index) => <Cell key={entry.name} fill={VARIANT_COLORS[entry.variant] ?? MIX_COLORS[index % MIX_COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="text-center"><AnimatedCounter value={total} className="block text-xl font-black" /><span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Tabung</span></div></div><div className="space-y-1.5">{data.map((item, index) => <div key={item.name} className="flex items-center justify-between rounded-full border border-slate-200/70 bg-white px-3 py-1.5 text-xs"><span className="flex items-center gap-2 text-slate-500"><i className="h-2.5 w-2.5 rounded-full" style={{ background: VARIANT_COLORS[item.variant] ?? MIX_COLORS[index % MIX_COLORS.length] }} />{VARIANT_SHORT[item.name] ?? item.name}</span><b><AnimatedCounter value={item.value} digits={1} /></b></div>)}</div></div>;
}

export function EkgCanvas({ waveform, live = true }: { waveform: number[]; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null); const phase = useRef(0);
  useEffect(() => { const canvas = ref.current; if (!canvas) return; const ctx = canvas.getContext("2d"); if (!ctx) return; let frame = 0; const draw = (): void => { const rect = canvas.getBoundingClientRect(); if (rect.width > 0 && rect.height > 0) { const dpr = window.devicePixelRatio || 1; if (canvas.width !== Math.floor(rect.width * dpr)) { canvas.width = Math.floor(rect.width * dpr); canvas.height = Math.floor(rect.height * dpr); } ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const width = rect.width; const height = rect.height; ctx.clearRect(0, 0, width, height); ctx.fillStyle = "#0F172A"; ctx.fillRect(0, 0, width, height); ctx.strokeStyle = "rgba(148,163,184,.12)"; ctx.lineWidth = 1; for (let x = 0; x < width; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); } for (let y = 12; y < height; y += 18) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); } phase.current = live ? phase.current + .12 : 0; ctx.beginPath(); const source = waveform.length ? waveform : Array.from({ length: 24 }, () => .5); for (let x = 0; x <= width; x += 3) { const sample = source[Math.floor((x / width) * source.length + phase.current) % source.length] ?? .5; const pulse = Math.sin(x * .08 + phase.current * .35) * .04; const y = height / 2 - (sample - .5 + pulse) * (height * .58); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.strokeStyle = "#22C55E"; ctx.shadowColor = "#22C55E"; ctx.shadowBlur = 9; ctx.lineWidth = 1.7; ctx.stroke(); ctx.shadowBlur = 0; } frame = requestAnimationFrame(draw); }; draw(); return () => cancelAnimationFrame(frame); }, [live, waveform]); return <canvas ref={ref} className="h-full w-full rounded-2xl" aria-label="Tekanan gas dan arus kas 24 titik" />;
}

export function CircularRing({ percent, label, value, color = "#16A34A", onDeposit }: { percent: number; label: string; value?: string; color?: string; onDeposit?: () => void }) {
  const safe = Math.max(0, Math.min(100, percent)); const radius = 34; const circumference = 2 * Math.PI * radius;
  return <motion.div className="rounded-2xl border border-slate-200 bg-white p-4" whileInView={{ opacity: 1, scale: 1 }} initial={{ opacity: 0, scale: .96 }} viewport={{ once: true }}><div className="flex items-center gap-4"><div className="relative grid h-24 w-24 shrink-0 place-items-center"><svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84"><circle cx="42" cy="42" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="7" /><motion.circle cx="42" cy="42" r={radius} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={circumference} initial={{ strokeDashoffset: circumference }} animate={{ strokeDashoffset: circumference - (circumference * safe) / 100 }} transition={{ duration: 1.1, ease: [.22, 1, .36, 1] }} /></svg><div className="absolute text-center"><AnimatedCounter value={safe} format="percent" digits={1} className="text-xs font-black" /></div></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{label}</p><p className="mt-1 text-[10px] text-slate-500">{value ?? formatCurrency(0)}</p>{onDeposit ? <button type="button" className="btn-secondary mt-2 px-2 py-1.5 text-[10px]" onClick={onDeposit}><Plus className="h-3 w-3" />Setor Dana</button> : null}</div></div></motion.div>;
}

export function GoalRings({ goals, onDeposit }: { goals: SavingsGoal[]; onDeposit: (goal: SavingsGoal, amount: number) => void }) {
  return <div className="space-y-3">{goals.slice(0, 2).map((goal, index) => { const percent = goal.target_amount ? (goal.current_amount / goal.target_amount) * 100 : 0; return <CircularRing key={goal.id} percent={percent} label={goal.name} value={`${formatCompactRupiah(goal.current_amount)} / ${formatCompactRupiah(goal.target_amount)}`} color={MIX_COLORS[index % MIX_COLORS.length] ?? "#16A34A"} onDeposit={() => { const amount = Math.max(1, Math.round(goal.target_amount * .01)); onDeposit(goal, amount); }} />; })}</div>;
}

function formatCompactRupiah(value: number): string { return `Rp ${formatNumber(value / 1_000_000, 1)} jt`; }

const KPI_TINTS: Record<string, { card: string; badge: string; icon: typeof ArrowUpRight }> = {
  income: { card: "border-emerald-300/80 bg-gradient-to-br from-emerald-50/95 via-white to-emerald-100/80", badge: "bg-emerald-500/15 text-emerald-700", icon: ArrowUpRight },
  expense: { card: "border-sky-300/80 bg-gradient-to-br from-sky-50/95 via-white to-cyan-100/80", badge: "bg-sky-500/15 text-sky-700", icon: ArrowDownRight },
  stock: { card: "border-pink-300/80 bg-gradient-to-br from-pink-50/95 via-white to-rose-100/80", badge: "bg-pink-500/15 text-pink-700", icon: PackageCheck },
  alerts: { card: "border-orange-300/85 bg-gradient-to-br from-orange-50/95 via-white to-amber-100/85", badge: "bg-orange-500/15 text-orange-700", icon: CircleAlert },
};

function KpiCards({ kpis, onNavigate }: { kpis: Kpi[]; onNavigate: (kpi: Kpi) => void }) {
  return <section data-kpi-grid className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{kpis.map((kpi, index) => {
    const key = kpi.key ?? ["income", "expense", "stock", "alerts"][index] ?? "income";
    const tint = KPI_TINTS[key] ?? { card: "border-slate-200 bg-white", badge: "bg-slate-100 text-slate-600", icon: ArrowUpRight };
    const Icon = tint.icon;
    const clickable = key === "alerts";
    return <TactileCard
      key={`${key}-${kpi.label}`}
      data-kpi-card
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={() => onNavigate(kpi)}
      onKeyDown={clickable ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onNavigate(kpi); } } : undefined}
      className={cn("rounded-3xl border p-4 shadow-glass backdrop-blur transition", tint.card, clickable && "cursor-pointer hover:-translate-y-0.5 hover:shadow-lift")}
      delay={index * .04}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-h-8 text-[10px] font-bold uppercase leading-4 tracking-wider text-slate-500">{kpi.label}</p>
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", tint.badge)}><Icon className="h-4 w-4" /></span>
      </div>
      <AnimatedCounter value={safeNumber(kpi.value)} format={kpi.format === "currency" ? "currency" : "number"} suffix={key === "stock" ? " Tabung" : key === "alerts" ? " Kasus" : undefined} className="mt-2 block text-xl font-black text-slate-900 sm:text-2xl" />
      {kpi.breakdown ? <div className="mt-2 flex flex-wrap gap-1">{kpi.breakdown.map((part) => <span key={part} className="rounded-full bg-pink-500/10 px-2 py-0.5 text-[8px] font-bold text-pink-700">{part}</span>)}</div> : kpi.delta ? <motion.p className="mt-1 text-[9px] font-bold" animate={{ scale: [1, 1.04, 1] }}><span className={(kpi.delta >= 0) !== Boolean(kpi.trend_inverse) ? "text-melon-dark" : "text-safety-crimson"}>{kpi.delta >= 0 ? "+" : ""}{formatPercent(kpi.delta, 1)}</span><span className="ml-1 text-slate-400">vs bulan lalu</span></motion.p> : null}
      <p className="mt-2 hidden text-[9px] leading-4 text-slate-400 sm:block">{clickable ? "Ketuk untuk membuka audit anomali." : kpi.hint}</p>
    </TactileCard>;
  })}</section>;
}

function QuickAction({ icon: Icon, label, tone, onClick }: { icon: typeof Plus; label: string; tone: "emerald" | "rose" | "sky" | "amber"; onClick: () => void }) {
  const tones = { emerald: "bg-emerald-400/15 text-emerald-100 hover:bg-emerald-400/25", rose: "bg-rose-400/15 text-rose-100 hover:bg-rose-400/25", sky: "bg-sky-400/15 text-sky-100 hover:bg-sky-400/25", amber: "bg-amber-400/15 text-amber-100 hover:bg-amber-400/25" };
  return <button type="button" onClick={onClick} className={cn("group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 px-2 py-3 text-center backdrop-blur transition active:scale-[.97]", tones[tone])}><Icon className="h-5 w-5 transition group-hover:scale-110" /><span className="text-[9px] font-bold leading-3">{label}</span></button>;
}

/** Ringkasan audit khusus admin di beranda; halaman penuh ada di /app/audit. */
function AdminAuditPreview() {
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["audit", "preview"], queryFn: async () => (await api.get<AuditEntry[]>("/api/audit", { params: { limit: 6 } })).data, refetchInterval: 30_000 });
  return <section className="card p-4">
    <div className="mb-3 flex items-center justify-between">
      <div><p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">Khusus admin</p><h3 className="flex items-center gap-1.5 text-sm font-black"><ShieldCheck className="h-4 w-4 text-indigo-700" />Jejak audit terbaru</h3></div>
      <button type="button" className="text-xs font-bold text-indigo-700" onClick={() => navigate("/app/audit")}>Buka audit</button>
    </div>
    {query.isLoading ? <p className="py-3 text-center text-[10px] text-slate-400">Memuat audit...</p> : query.isError ? <p className="text-[10px] text-safety-crimson">Audit belum termuat.</p> : (
      <div className="space-y-1.5">{(query.data ?? []).map((entry) => <div key={entry.id} className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/40 px-2.5 py-2 text-[10px]">
        <span className="min-w-0 flex-1"><b className="block truncate text-slate-800">{entry.action}</b><span className="block truncate text-[9px] text-slate-400">{entry.user_name ?? "Sistem"} · {entry.entity}{entry.entity_id ? ` #${entry.entity_id}` : ""}</span></span>
        <span className="shrink-0 font-mono text-[8px] text-slate-400">{formatDateTime(entry.created_at)}</span>
      </div>)}</div>
    )}
  </section>;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const invalidate = useInvalidateFinanceData();
  const [depositMessage, setDepositMessage] = useState<string | null>(null);
  const [viewerVariant, setViewerVariant] = useState("LPG 3 kg (Melon)");
  const query = useQuery({ queryKey: ["dashboard"], queryFn: async () => (await api.get<DashboardOverview>("/api/dashboard")).data, refetchInterval: 60_000 });
  const data = query.data;
  const activeAnomalies = useMemo(() => data?.alerts.filter((item) => !item.is_reviewed) ?? [], [data]);
  const anomalyCount = activeAnomalies.length; const lastAnomalyCount = useRef(0);
  useEffect(() => { if (anomalyCount > lastAnomalyCount.current) { sfx.playAnomalyAlert(); void hapticWarning(); } lastAnomalyCount.current = anomalyCount; }, [anomalyCount]);
  const role = data?.role ?? "warga"; const operator = role !== "warga"; const meta = ROLE_META[role];
  const summary = role === "admin" ? "Ini ringkasan seluruh jaringan pangkalan yang Anda awasi." : role === "petugas" ? "Ini kondisi operasional pangkalan Anda hari ini." : "Ini ringkasan kuota dan belanja LPG rumah tangga Anda.";
  const heroGreeting = role === "admin" ? "Telemetry kas & distribusi agen" : role === "petugas" ? "Telemetry kas & distribusi pangkalan" : "Kuota & belanja rumah tangga";
  const expenseLabel = role === "warga" ? "Catat Belanja" : "Pengeluaran"; const incomeLabel = role === "warga" ? "Catat Pemasukan" : "Pemasukan";
  const quota = data?.quota;
  const stockSummary = data?.stock_summary ?? [];
  const selectedStock = stockSummary.find((stock) => stock.variant === viewerVariant) ?? stockSummary[0];
  const selectedPercent = selectedStock && selectedStock.max_capacity ? (selectedStock.full_cylinders / selectedStock.max_capacity) * 100 : undefined;
  const deposit = async (goal: SavingsGoal, amount: number): Promise<void> => { try { await api.post(`/api/goals/${goal.id}/deposit`, { amount }); sfx.playSuccessChime(); await hapticSuccess(); await invalidate(); setDepositMessage(`Setoran ${formatCurrency(amount)} untuk ${goal.name} berhasil.`); emitConfirmation(`Setoran ${formatCurrency(amount)} untuk ${goal.name}`, "Target"); } catch { setDepositMessage("Setoran belum bisa disimpan."); } };
  const alerts = activeAnomalies.slice(0, 3);
  const goNew = (type: "income" | "expense"): void => { void navigate(`/app/transactions?action=new&type=${type}`); };
  const goStock = (): void => { void navigate("/app/transactions?tab=stok"); };
  const goLisa = (): void => { void navigate("/app/lisa"); };

  const kpiAction = (kpi: Kpi): void => {
    const key = kpi.key;
    if (key === "alerts") navigate("/app/transactions?anomalies=true");
    else if (key === "stock") goStock();
    else navigate("/app/transactions");
  };

  return <div className="space-y-5">
    <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-melon-dark">{meta.eyebrow}</p><SplitRevealHeading tag="h1" className="mt-1 text-3xl font-black tracking-[-.04em] sm:text-4xl" text={data?.greeting.replace(/,.*/, ".") ?? "Selamat datang."} /><motion.p className="mt-1 text-sm text-slate-500" key={data?.greeting ?? "loading"} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{data ? `${data.user.full_name}. ${summary}` : "Memuat telemetry pangkalan..."}</motion.p></div><div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={() => goNew("expense")}><Minus className="h-4 w-4" />{expenseLabel}</button><button type="button" className="btn-primary" onClick={() => goNew("income")}><Plus className="h-4 w-4" />{incomeLabel}</button></div></section>

    {query.isError ? <div className="card p-5 text-sm text-safety-crimson">Data dashboard belum termuat. Cek koneksi server lalu coba lagi.</div> : null}

    <motion.section className={cn("relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br p-5 text-white shadow-[0_20px_50px_rgba(6,78,59,0.28)] sm:p-7", meta.heroGradient)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r", meta.barGradient)} />
      <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl" />
      <div className="relative grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[.14em] text-emerald-100">{meta.portalLabel}</span>
            <AnimatedRoleGreeting roleKey={role} text={heroGreeting} className="text-[10px] font-semibold text-white/60" />
          </div>
          <p className="mt-4 text-[10px] font-bold uppercase tracking-[.16em] text-white/60">{data?.hero.label ?? "Saldo"}</p>
          {operator ? <div className="mt-2 flex flex-wrap items-end gap-3"><OdometerDigits value={data?.hero.value ?? 0} prefix="Rp " className="text-3xl font-black tracking-[-.04em] sm:text-4xl" /><motion.span className={cn("mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", (data?.hero.growth ?? 0) >= 0 ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/15 text-rose-200")} animate={{ scale: [1, 1.04, 1] }} transition={{ duration: .5 }}>{(data?.hero.growth ?? 0) >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}<AnimatedCounter value={Math.abs(data?.hero.growth ?? 0)} format="percent" digits={1} /><span className="hidden font-semibold opacity-70 sm:inline">bulan ini</span></motion.span></div> : <div className="mt-2"><div className="flex flex-wrap items-end gap-2"><span className="text-3xl font-black tracking-[-.04em] sm:text-4xl">Sisa <OdometerDigits value={quota?.remaining ?? data?.hero.remaining_quota ?? 0} /> <span className="text-lg font-bold text-white/70">dari {quota?.total ?? 6} Tabung Melon</span></span></div><p className="mt-2 text-xs text-white/60">Belanja LPG bulan ini <b className="text-white">{formatCurrency(data?.hero.monthly_spent ?? 0)}</b></p></div>}
          {!operator && quota ? <div className="mt-3 h-2.5 max-w-md overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400" initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, quota.percent))}%` }} transition={{ duration: .9, ease: [.22, 1, .36, 1] }} /></div> : null}
          <p className="mt-2 text-xs text-white/60">{data?.hero.subtitle ?? "Memuat..."}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[.14em] text-white/50">Stok Aktif</span>
            {stockSummary.map((stock) => <span key={stock.variant} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-white/80"><i className="h-2 w-2 rounded-full" style={{ background: VARIANT_COLORS[stock.variant] ?? "#22C55E" }} /><AnimatedCounter value={stock.full_cylinders} duration={700} /> {VARIANT_SHORT[stock.variant] ?? stock.variant}</span>)}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-5">
            {role === "admin" ? <><QuickAction icon={Plus} label="+ Pemasukan" tone="emerald" onClick={() => goNew("income")} /><QuickAction icon={Minus} label="- Pengeluaran" tone="rose" onClick={() => goNew("expense")} /><QuickAction icon={PackageCheck} label="Stok & Pesanan" tone="sky" onClick={goStock} /><QuickAction icon={ShieldCheck} label="Audit Trail" tone="amber" onClick={() => void navigate("/app/audit")} /></> : role === "petugas" ? <><QuickAction icon={Plus} label="+ Pemasukan" tone="emerald" onClick={() => goNew("income")} /><QuickAction icon={Minus} label="- Pengeluaran" tone="rose" onClick={() => goNew("expense")} /><QuickAction icon={ListPlus} label="Catat Baru" tone="sky" onClick={() => void navigate("/app/transactions?action=new")} /><QuickAction icon={PackageCheck} label="Stok & Pesanan" tone="sky" onClick={goStock} /></> : <><QuickAction icon={PackageCheck} label="Pesan Tabung" tone="emerald" onClick={goStock} /><QuickAction icon={Plus} label="Catat Belanja" tone="rose" onClick={() => goNew("expense")} /><QuickAction icon={ListPlus} label="Catat Baru" tone="sky" onClick={() => void navigate("/app/transactions?action=new")} /><QuickAction icon={ListPlus} label="Catat Pemasukan" tone="sky" onClick={() => goNew("income")} /></>}
            <QuickAction icon={Sparkles} label="Tanya LISA" tone="amber" onClick={goLisa} />
          </div>
        </div>
        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-3xl border border-white/10 bg-black/25 p-3 backdrop-blur">
            <div className="h-[240px] sm:h-[260px]"><Lpg3DViewer variant={viewerVariant} stockPercent={selectedPercent} /></div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {stockSummary.map((stock) => { const active = stock.variant === viewerVariant; return <button key={stock.variant} type="button" onClick={() => { setViewerVariant(stock.variant); sfx.playCylinderClink(); void hapticCylinder(); }} className={cn("rounded-2xl border px-2 py-2 text-center transition active:scale-[.97]", active ? "border-white/60 bg-white/15 text-white" : "border-white/15 bg-white/5 text-white/65 hover:border-white/35")} aria-pressed={active}><span className="block text-[9px] font-bold">{VARIANT_SHORT[stock.variant] ?? stock.variant}</span><span className="mt-1 block text-[10px] font-black"><AnimatedCounter value={stock.full_cylinders} duration={500} /> tbg</span><span className="block text-[8px] text-white/50">HET Rp {formatCompact(stock.unit_price)}</span></button>; })}
            </div>
          </div>
        </div>
      </div>
    </motion.section>

    <KpiCards kpis={data?.kpis ?? []} onNavigate={kpiAction} />

    <div className="grid gap-5 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-8">
        <section className="card p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">7 hari</p><h3 className="text-lg font-black">Pemasukan vs pengeluaran harian</h3></div><button type="button" className="chip" onClick={() => navigate("/app/transactions")}>Semua transaksi <ArrowRight className="h-3 w-3" /></button></div><WeeklyBar data={data?.weekly ?? []} /><div className="mt-4"><CompositionBar data={data?.weekly ?? []} /></div></section>
        <div className="grid gap-4 md:grid-cols-2"><section className="card p-5"><div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">7 bulan</p><h3 className="text-lg font-black">Arus kas per bulan</h3></div><CashflowChart data={data?.cashflow ?? []} /></section><section className="card p-5"><div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">90 hari</p><h3 className="text-lg font-black">Komposisi varian tabung</h3></div><MixDonut data={data?.mix ?? []} /></section></div>
      </div>

      <aside className="min-w-0 space-y-4 lg:col-span-4">
        <motion.section className="overflow-hidden rounded-3xl border border-slate-800 bg-[#0F172A] p-4 text-white shadow-lift" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}><div className="mb-3 flex items-center justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.15em] text-slate-400">Tekanan gas & arus kas</p><h3 className="text-sm font-bold">Kesehatan pangkalan</h3></div><motion.span className="flex items-center gap-1.5 rounded-full bg-melon/15 px-2 py-1 text-[9px] font-bold text-melon-bright" animate={{ opacity: [1, .45, 1] }} transition={{ repeat: Infinity, duration: 1.5 }}><i className="h-1.5 w-1.5 rounded-full bg-melon-bright" />LIVE</motion.span></div><div className="h-36"><EkgCanvas waveform={data?.vitals.waveform ?? []} /></div><div className="mt-4 grid grid-cols-3 gap-2 text-center"><div><AnimatedCounter value={data?.vitals.health_score ?? 0} className="block text-lg font-black text-melon-bright" /><span className="text-[8px] text-slate-400">Skor Kesehatan Kas</span></div><div><AnimatedCounter value={data?.vitals.daily_burn ?? 0} format="currency" className="block text-lg font-black" /><span className="text-[8px] text-slate-400">Biaya Operasional/Hari</span></div><div><AnimatedCounter value={Math.min(999, data?.vitals.stock_runway_days ?? 0)} className="block text-lg font-black" /><span className="text-[8px] text-slate-400">Estimasi Ketahanan Stok</span></div></div>{alerts.length ? <div className="mt-4 space-y-2 border-t border-white/10 pt-3"><div className="flex items-center gap-2 text-[10px] font-bold text-safety"><BellRing className="h-3.5 w-3.5" />{activeAnomalies.length} peringatan anomali</div>{alerts.slice(0, 2).map((item: AnomalyItem) => <button key={item.id} type="button" className="block w-full rounded-2xl border border-orange-400/40 bg-gradient-to-br from-orange-500/15 to-amber-500/10 p-2.5 text-left transition hover:border-orange-300/70" onClick={() => navigate("/app/transactions?anomalies=true")}><p className="truncate text-[10px] font-semibold text-orange-100">{item.title}</p><p className="mt-1 line-clamp-2 text-[9px] leading-4 text-orange-200/70">{item.anomaly_reason}</p></button>)}<button type="button" className="text-[9px] font-bold text-flame-sky hover:underline" onClick={() => navigate("/app/transactions?anomalies=true")}>Audit semua <ArrowRight className="inline h-3 w-3" /></button></div> : null}</motion.section>

        <section className="card p-4"><div className="mb-3 flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{role === "warga" ? "Target rumah tangga" : "Target operasional"}</p><h3 className="text-sm font-black">{role === "warga" ? "Progress target dana keluarga" : role === "admin" ? "Progress target agen & cadangan" : "Progress modal & cadangan"}</h3></div><button type="button" className="text-xs font-bold text-melon-dark" onClick={() => navigate("/app/planning")}>Kelola</button></div><GoalRings goals={data?.goals ?? []} onDeposit={(goal, amount) => void deposit(goal, amount)} />{depositMessage ? <p className="mt-3 text-[10px] text-melon-dark" role="status">{depositMessage}</p> : null}</section>

        {role === "admin" ? <AdminAuditPreview /> : null}

        <section className="card p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-black">{role === "warga" ? "Transaksi & pesanan saya" : "Transaksi & pesanan terbaru"}</h3><CircleDollarSign className="h-4 w-4 text-melon-dark" /></div><div className="space-y-1">{(data?.recent_transactions ?? []).slice(0, 5).map((transaction) => <motion.div key={transaction.id} className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50" whileHover={{ x: 3 }}><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${transaction.type === "income" ? "bg-melon/10 text-melon-dark" : "bg-flame/10 text-flame"}`}>{transaction.type === "income" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{transaction.title}</p><p className="truncate text-[9px] text-slate-400">{transaction.category}</p></div><b className={`text-[10px] ${transaction.type === "income" ? "text-melon-dark" : "text-safety-crimson"}`}>{transaction.type === "income" ? "+" : "−"}{formatNumber(transaction.amount / 1000)}k</b></motion.div>)}</div><div className="mt-3 border-t border-slate-100 pt-3">{(data?.recent_orders ?? []).slice(0, 3).map((order) => <div key={order.id} className="flex items-center justify-between py-1.5 text-[10px]"><span className="truncate">{order.warga_name ?? "Warga"} · {order.quantity} {order.cylinder_variant}</span><span className="ml-2 shrink-0 rounded-full bg-slate-100 px-2 py-1 font-bold">{order.status}</span></div>)}</div><button type="button" className="btn-secondary mt-3 w-full py-2 text-xs" onClick={goStock}><ListPlus className="h-3.5 w-3.5" />Lihat semua</button></section>
      </aside>
    </div>
  </div>;
}
