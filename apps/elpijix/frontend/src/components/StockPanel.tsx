import { useQuery } from "@tanstack/react-query";
import { TactileCard, emitConfirmation } from "./interaction/GlobalClickFeedbackLayer";
import { Box, Check, ChevronRight, CircleAlert, LocateFixed, Minus, Navigation, PackageCheck, Pencil, Plus, Trash2, Truck } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api, apiError } from "../lib/api";
import { cn, formatCurrency, formatDateTime, formatNumber } from "../lib/format";
import { sfx } from "../lib/audio";
import { hapticCylinder, hapticSuccess } from "../lib/native";
import { Modal } from "./Modal";
import { useInvalidateFinanceData } from "../hooks/useInvalidateFinanceData";
import { Lpg3DViewer } from "./3d/Lpg3DViewer";
import type { CylinderOrder, CylinderStock, CylinderVariant, DashboardOverview, OrderPage, OrderStatus, PaymentMethod, StockAggregate } from "../types";
import { CYLINDER_VARIANTS, LPG_VARIANTS, ORDER_STATUSES, PAYMENT_METHODS } from "../types";

const VARIANT_META: Record<string, { short: string; color: string; price: number; initial: number }> = { "LPG 3 kg (Melon)": { short: "Melon 3 kg", color: "#16A34A", price: 20_000, initial: 3 }, "Bright Gas 5.5 kg": { short: "Bright Gas 5.5 kg", color: "#DB2777", price: 95_000, initial: 5.5 }, "Elpiji 12 kg": { short: "Elpiji 12 kg", color: "#0284C7", price: 195_000, initial: 12 } };

const ORDER_ACTION: Partial<Record<OrderStatus, { label: string; next: OrderStatus; icon: "process" | "ship" | "done" }>> = {
  Menunggu: { label: "Proses", next: "Diproses", icon: "process" },
  Diproses: { label: "Kirim", next: "Diantar", icon: "ship" },
  Diantar: { label: "Selesai", next: "Selesai", icon: "done" },
};

export function StockPanel({ role }: { role: "warga" | "petugas" | "admin" }) {
  const operator = role !== "warga"; return <div className="space-y-5"><CylinderInventory operator={operator} /><CitizenOrders operator={operator} /></div>;
}

function CylinderInventory({ operator }: { operator: boolean }) {
  const query = useQuery({ queryKey: ["stocks"], queryFn: async () => (await api.get<CylinderStock[]>("/api/stocks")).data }); const summaryQuery = useQuery({ queryKey: ["stocks", "summary"], queryFn: async () => (await api.get<StockAggregate[]>("/api/stocks/summary")).data }); const invalidate = useInvalidateFinanceData();
  const [restockStock, setRestockStock] = useState<CylinderStock | null>(null); const [editStock, setEditStock] = useState<CylinderStock | null>(null); const [createOpen, setCreateOpen] = useState(false); const [message, setMessage] = useState<string | null>(null); const [xRayMode, setXRayMode] = useState(false); const [showFlame, setShowFlame] = useState(true); const [selectedVariant, setSelectedVariant] = useState<CylinderVariant>("LPG 3 kg (Melon)"); const [spinBoost, setSpinBoost] = useState(false); const [spinKick, setSpinKick] = useState(0);
  const stocks = query.data ?? []; const aggregates = summaryQuery.data ?? []; const selectedAggregate = aggregates.find((item) => item.variant === selectedVariant); const selectedMeta = VARIANT_META[selectedVariant]; const selectedPercent = selectedAggregate && selectedAggregate.max_capacity ? (selectedAggregate.full_cylinders / selectedAggregate.max_capacity) * 100 : 0; const selectedWeight = (selectedAggregate?.full_cylinders ?? 0) * (selectedMeta?.initial ?? 3); const refresh = async (): Promise<void> => { await invalidate(); };
  const restockQuick = async (stock: CylinderStock, qty: number): Promise<void> => { try { await api.post("/api/stocks/restock", { stock_id: stock.id, full_delta: qty, empty_delta: -Math.min(stock.empty_cylinders, qty) }); setMessage(`Restock ${qty} tabung isi pada ${stock.pangkalan_name}.`); setSelectedVariant(stock.variant); setSpinBoost(true); setSpinKick((value) => value + 1.6); window.setTimeout(() => setSpinBoost(false), 700); window.dispatchEvent(new Event("elpijix:pulse")); sfx.playSuccessChime(); void hapticSuccess(); emitConfirmation(`Restock ${qty} tabung isi pada ${stock.pangkalan_name}`, `+${qty} Tabung`); await refresh(); } catch { setMessage("Restock belum bisa disimpan."); } };
  const remove = async (stock: CylinderStock): Promise<void> => { try { await api.delete(`/api/stocks/${stock.id}`); setMessage("Stok terhapus."); await refresh(); } catch { setMessage("Stok sudah punya riwayat atau tidak bisa dihapus."); } };

  return <section className="card p-4 sm:p-5"><div className="mb-4 flex flex-wrap items-center gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Inventaris live</p><h3 className="text-lg font-black">Stok tabung isi & kosong</h3></div>{operator ? <button type="button" className="btn-primary ml-auto px-3 py-2 text-xs" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" />Tambah pangkalan stok</button> : null}</div>
    <div className="mt-5 grid gap-4 lg:grid-cols-12"><div className="lg:order-2 lg:col-span-7"><div className="grid gap-3 sm:grid-cols-3">{LPG_VARIANTS.map((variant, index) => { const meta = VARIANT_META[variant]; const aggregate = aggregates.find((item) => item.variant === variant); const totalFull = aggregate?.full_cylinders ?? 0; const totalEmpty = aggregate?.empty_cylinders ?? 0; const capacity = aggregate?.max_capacity ?? 0; const percent = capacity ? totalFull / capacity * 100 : 0; return <MotionCard key={variant} delay={index * .04} tone={index} active={selectedVariant === variant} onClick={() => { setSelectedVariant(variant); sfx.playCylinderClink(); void hapticCylinder(); }}><div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{meta?.short ?? variant}</span><i className="h-2.5 w-2.5 rounded-full" style={{ background: meta?.color }} /></div><div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-2xl bg-melon/10 p-3"><AnimatedNumber value={totalFull} /><span className="text-[10px] font-semibold text-melon-dark">Tabung isi</span></div><div className="rounded-2xl bg-slate-100 p-3"><AnimatedNumber value={totalEmpty} /><span className="text-[10px] font-semibold text-slate-500">Tabung kosong</span></div></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${Math.min(100, percent)}%`, background: meta?.color }} /></div><div className="mt-2 flex justify-between text-[9px] text-slate-400"><span>{formatNumber(percent, 0)}% kapasitas</span><span>HET {formatCurrency(meta?.price ?? 0)}</span></div>{aggregate?.low_stock ? <p className="mt-2 flex items-center gap-1 text-[9px] font-bold text-safety"><CircleAlert className="h-3 w-3" />Perlu restock</p> : null}{operator ? <button type="button" className="btn-secondary mt-3 w-full py-2 text-[10px]" onClick={() => { const first = stocks.find((row) => row.variant === variant); if (first) void restockQuick(first, 10); }}><Plus className="h-3 w-3" />Restock LO · +10</button> : <p className="mt-3 text-[9px] text-slate-400">Pangkalan: {aggregate?.pangkalan_count ?? 0}</p>}</MotionCard>; })}</div></div>
    <div className="lg:order-1 lg:col-span-5">
      <div className={cn("relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-slate-950 via-emerald-950 to-sky-950 p-4 shadow-lift transition", spinBoost && "ring-2 ring-emerald-300/80")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-white">
          <div><p className="text-[9px] font-bold uppercase tracking-[.15em] text-emerald-200/70">Inspector 3D</p><h3 className="text-sm font-black">Tabung {selectedMeta?.short ?? selectedVariant}</h3></div>
          <div className="flex gap-1.5">
            <button type="button" className={cn("rounded-full border px-2.5 py-1 text-[9px] font-bold backdrop-blur", xRayMode ? "border-emerald-300/60 bg-emerald-400/20 text-white" : "border-white/20 bg-black/25 text-slate-200")} onClick={() => setXRayMode((value) => !value)} aria-pressed={xRayMode}>Mode X-Ray Stok</button>
            <button type="button" className={cn("rounded-full border px-2.5 py-1 text-[9px] font-bold backdrop-blur", showFlame ? "border-sky-300/60 bg-sky-400/20 text-white" : "border-white/20 bg-black/25 text-slate-200")} onClick={() => setShowFlame((value) => !value)} aria-pressed={showFlame}>Nyala Api Biru</button>
          </div>
        </div>
        <div className="h-64 sm:h-72"><Lpg3DViewer variant={selectedVariant} xRayMode={xRayMode} showFlame={showFlame} stockPercent={selectedPercent} spinBoost={spinKick} /></div>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] text-white/80">
          <span className="rounded-full bg-white/10 px-2 py-1">Isi ± {formatNumber(selectedWeight, 0)} kg</span>
          <span className="rounded-full bg-white/10 px-2 py-1">Terisi {formatNumber(selectedPercent, 0)}%</span>
          <span className="rounded-full bg-white/10 px-2 py-1">HET {formatCurrency(selectedMeta?.price ?? 0)}</span>
        </div>
      </div>
    </div>
    </div>
    {message ? <p className="mt-3 text-xs text-melon-dark" role="status">{message}</p> : null}
    <details className="mt-5 rounded-2xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-bold">Multi-pangkalan & distribusi stok</summary><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="text-[9px] uppercase tracking-wider text-slate-400"><tr><th className="p-2">Pangkalan</th><th>Varian</th><th>Wilayah</th><th>Isi</th><th>Kosong</th><th>Kapasitas</th>{operator ? <th>Aksi</th> : null}</tr></thead><tbody>{stocks.map((stock) => <tr key={stock.id} className="border-t border-slate-100"><td className="p-2 font-semibold">{stock.pangkalan_name}<span className="block text-[9px] font-normal text-slate-400">{stock.address}</span></td><td>{VARIANT_META[stock.variant]?.short ?? stock.variant}</td><td>{stock.district}</td><td><input disabled={!operator} className="w-16 rounded border border-slate-200 px-1 py-1 disabled:bg-transparent" type="number" value={stock.full_cylinders} onChange={(event) => void api.patch(`/api/stocks/${stock.id}`, { full_cylinders: Math.max(0, Number(event.target.value)) }).then(refresh)} /></td><td><input disabled={!operator} className="w-16 rounded border border-slate-200 px-1 py-1 disabled:bg-transparent" type="number" value={stock.empty_cylinders} onChange={(event) => void api.patch(`/api/stocks/${stock.id}`, { empty_cylinders: Math.max(0, Number(event.target.value)) }).then(refresh)} /></td><td>{stock.full_cylinders + stock.empty_cylinders}/{stock.max_capacity}</td>{operator ? <td><div className="flex gap-1"><button type="button" className="grid h-7 w-7 place-items-center rounded border border-slate-200" onClick={() => void restockQuick(stock, 1)} title="+1 isi"><Plus className="h-3 w-3" /></button><button type="button" className="grid h-7 w-7 place-items-center rounded border border-slate-200" onClick={() => setRestockStock(stock)} title="Atur perubahan"><Minus className="h-3 w-3" /></button><button type="button" className="grid h-7 w-7 place-items-center rounded border border-slate-200" onClick={() => setEditStock(stock)} title="Edit"><Pencil className="h-3 w-3" /></button><button type="button" className="grid h-7 w-7 place-items-center rounded border border-slate-200 text-safety" onClick={() => void remove(stock)} title="Hapus"><Trash2 className="h-3 w-3" /></button></div></td> : null}</tr>)}</tbody></table></div></details>
    <Modal open={createOpen} title="Tambah stok pangkalan" onClose={() => setCreateOpen(false)}><StockForm onDone={async () => { setCreateOpen(false); await refresh(); }} onCancel={() => setCreateOpen(false)} /></Modal><Modal open={editStock !== null} title="Edit stok" onClose={() => setEditStock(null)}>{editStock ? <StockForm initial={editStock} onDone={async () => { setEditStock(null); await refresh(); }} onCancel={() => setEditStock(null)} /> : null}</Modal><Modal open={restockStock !== null} title="Sesuaikan stok" onClose={() => setRestockStock(null)}>{restockStock ? <RestockForm stock={restockStock} onDone={async () => { setRestockStock(null); await refresh(); }} onCancel={() => setRestockStock(null)} /> : null}</Modal>
  </section>;
}

function MotionCard({ children, delay, tone = 0, active = false, onClick }: { children: ReactNode; delay?: number; tone?: number; active?: boolean; onClick?: () => void }) { const surface = ["border-emerald-300/70 bg-gradient-to-br from-emerald-50 to-emerald-100/80", "border-pink-300/70 bg-gradient-to-br from-pink-50 to-rose-100/80", "border-sky-300/70 bg-gradient-to-br from-sky-50 to-cyan-100/80"][tone % 3]; return <TactileCard onClick={onClick} className={cn("cursor-pointer rounded-3xl border p-4 shadow-glass backdrop-blur transition", surface, active && "ring-2 ring-slate-900/15")} delay={delay ?? 0}>{children}</TactileCard>; }
function AnimatedNumber({ value }: { value: number }) { return <div className="mb-1 text-xl font-black tabular-nums">{formatNumber(value)}</div>; }

function StockForm({ initial, onDone, onCancel }: { initial?: CylinderStock; onDone: () => Promise<void>; onCancel: () => void }) {
  const [form, setForm] = useState({ variant: initial?.variant ?? "LPG 3 kg (Melon)", full_cylinders: initial?.full_cylinders ?? 20, empty_cylinders: initial?.empty_cylinders ?? 10, max_capacity: initial?.max_capacity ?? 100, unit_price: initial?.unit_price ?? 20_000, pangkalan_name: initial?.pangkalan_name ?? "Pangkalan Baru", district: initial?.district ?? "Palembang", address: initial?.address ?? "", is_primary: false }); const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]): void => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (): Promise<void> => { try { if (initial) await api.patch(`/api/stocks/${initial.id}`, form); else await api.post("/api/stocks", form); await onDone(); } catch { setError("Stok belum tersimpan. Pastikan nama pangkalan & varian belum duplikat."); } };
  return <div className="space-y-3"><div><label className="label">Varian</label><select className="field" disabled={Boolean(initial)} value={form.variant} onChange={(event) => update("variant", event.target.value as CylinderVariant)}>{CYLINDER_VARIANTS.filter((value) => value !== "Non-Tabung / Operasional").map((value) => <option key={value}>{value}</option>)}</select></div><div><label className="label">Nama pangkalan</label><input className="field" value={form.pangkalan_name} onChange={(event) => update("pangkalan_name", event.target.value)} /></div><div className="grid grid-cols-2 gap-2"><div><label className="label">Tabung isi</label><input className="field" type="number" min="0" value={form.full_cylinders} onChange={(event) => update("full_cylinders", Number(event.target.value))} /></div><div><label className="label">Tabung kosong</label><input className="field" type="number" min="0" value={form.empty_cylinders} onChange={(event) => update("empty_cylinders", Number(event.target.value))} /></div><div><label className="label">Kapasitas</label><input className="field" type="number" min="1" value={form.max_capacity} onChange={(event) => update("max_capacity", Number(event.target.value))} /></div><div><label className="label">Harga</label><input className="field" type="number" min="1" value={form.unit_price} onChange={(event) => update("unit_price", Number(event.target.value))} /></div></div><div><label className="label">Wilayah</label><input className="field" value={form.district} onChange={(event) => update("district", event.target.value)} /></div><div><label className="label">Alamat</label><input className="field" value={form.address} onChange={(event) => update("address", event.target.value)} /></div>{error ? <p className="text-xs text-safety-crimson">{error}</p> : null}<div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onCancel}>Batal</button><button type="button" className="btn-primary" onClick={() => void submit()}>Simpan</button></div></div>;
}

function RestockForm({ stock, onDone, onCancel }: { stock: CylinderStock; onDone: () => Promise<void>; onCancel: () => void }) { const [full, setFull] = useState(10); const [empty, setEmpty] = useState(0); return <div className="space-y-4"><p className="text-sm text-slate-500">{stock.pangkalan_name} · {stock.variant}</p><div className="grid grid-cols-2 gap-2"><div><label className="label">Perubahan tabung isi</label><input className="field" type="number" value={full} onChange={(event) => setFull(Number(event.target.value))} /></div><div><label className="label">Perubahan tabung kosong</label><input className="field" type="number" value={empty} onChange={(event) => setEmpty(Number(event.target.value))} /></div></div><p className="text-[10px] text-slate-400">Angka negatif untuk mengurangi. Backend menolak hasil negatif.</p><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onCancel}>Batal</button><button type="button" className="btn-primary" onClick={async () => { await api.post("/api/stocks/restock", { stock_id: stock.id, full_delta: full, empty_delta: empty }); await onDone(); }}>Simpan perubahan</button></div></div>; }

function CitizenOrders({ operator }: { operator: boolean }) {
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["orders"], queryFn: async () => (await api.get<OrderPage>("/api/orders", { params: { page_size: 100 } })).data }); const dashboardQuery = useQuery({ queryKey: ["dashboard"], queryFn: async () => (await api.get<DashboardOverview>("/api/dashboard")).data }); const invalidate = useInvalidateFinanceData(); const [createOpen, setCreateOpen] = useState(false); const [filter, setFilter] = useState<OrderStatus | "Semua">("Semua"); const [message, setMessage] = useState<string | null>(null); const role = dashboardQuery.data?.role ?? (operator ? "petugas" : "warga"); const quota = dashboardQuery.data?.quota;
  const orders = useMemo(() => query.data?.items.filter((order) => filter === "Semua" || order.status === filter) ?? [], [filter, query.data?.items]);
  const refresh = async (): Promise<void> => { await invalidate(); };
  const advance = async (order: CylinderOrder): Promise<void> => { const meta = ORDER_ACTION[order.status]; try { await api.post(`/api/orders/${order.id}/advance`); sfxSuccess(); emitConfirmation(`Pesanan #${order.order_code} → ${meta?.next ?? "diperbarui"}`, order.status); await refresh(); } catch { setMessage("Status pesanan belum bisa diproses. Cek stok atau status terkini."); } };
  const cancel = async (order: CylinderOrder): Promise<void> => { try { await api.post(`/api/orders/${order.id}/cancel`); await refresh(); } catch { setMessage("Pesanan tidak bisa dibatalkan pada status ini."); } };
  return <section className="card p-4 sm:p-5"><div className="mb-4 flex flex-wrap items-center gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pesanan warga</p><h3 className="text-lg font-black">{operator ? "Verifikasi & pengantaran" : "Pesanan saya"}</h3></div>{!operator ? <button type="button" className="btn-primary ml-auto px-3 py-2 text-xs" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" />Pesan tabung</button> : null}</div>
    {!operator && quota ? <div className="mb-4 grid gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3"><span>Kuota bulan ini <b className="block text-slate-950">{quota.total}</b></span><span>Sudah dipakai <b className="block text-slate-950">{quota.used}</b></span><span>Tersisa <b className="block text-melon-dark">{quota.remaining}</b></span></div> : null}
    <div className="mb-3 flex flex-wrap gap-2">{(["Semua", ...ORDER_STATUSES] as Array<OrderStatus | "Semua">).map((status) => <button key={status} type="button" className={cn("rounded-full border px-3 py-1.5 text-[9px] font-bold", filter === status ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 text-slate-500")} onClick={() => setFilter(status)}>{status}</button>)}</div>
    <div className="space-y-2">{orders.length ? orders.map((order) => { const steps = ["Menunggu", "Diproses", "Diantar", "Selesai"]; const current = Math.max(0, steps.indexOf(order.status)); const cancelled = order.status === "Dibatalkan"; return <MotionOrder key={order.id}><div className="flex flex-wrap items-start gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-flame/10 text-flame"><Truck className="h-4 w-4" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{order.quantity} tabung {VARIANT_META[order.cylinder_variant]?.short ?? order.cylinder_variant}</b><span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold">{order.status}</span></div><p className="mt-1 truncate text-[10px] text-slate-500">{order.warga_name ?? "Warga"} · {order.pangkalan_name ?? "Pangkalan"}</p><p className="mt-1 text-[9px] text-slate-400">{order.delivery_address} · {formatDateTime(order.created_at)}</p><p className="mt-1 text-xs font-bold">{formatCurrency(order.total_price)} · {order.payment_method}</p></div><div className="flex flex-wrap gap-2">{!cancelled ? <button type="button" className="btn-secondary px-3 py-1.5 text-[10px]" onClick={() => navigate(`/app/tracking?order=${order.id}`)}><Navigation className="h-3 w-3" />Lacak</button> : null}{!cancelled && order.status !== "Selesai" && !(!operator && order.status !== "Menunggu" && order.status !== "Diproses") ? <button type="button" className="btn-secondary px-3 py-1.5 text-[10px]" onClick={() => void cancel(order)}>Batal</button> : null}{operator && !cancelled && ORDER_ACTION[order.status] ? <button type="button" className="btn-primary px-3 py-1.5 text-[10px]" onClick={() => void advance(order)}>{ORDER_ACTION[order.status]!.label}{ORDER_ACTION[order.status]!.icon === "process" ? <ChevronRight className="h-3 w-3" /> : ORDER_ACTION[order.status]!.icon === "ship" ? <Truck className="h-3 w-3" /> : <Check className="h-3 w-3" />}</button> : null}{order.status === "Selesai" ? <span className="flex items-center gap-1 text-[10px] font-bold text-melon-dark"><Check className="h-3 w-3" />Stok & kas sinkron</span> : null}</div></div>{!cancelled ? <div className="mt-4 grid grid-cols-4 gap-1">{steps.map((step, index) => <div key={step} className="text-center"><div className={cn("mx-auto mb-1 h-1.5 rounded-full", index <= current ? "bg-melon" : "bg-slate-200")} /><span className="text-[8px] text-slate-400">{step}</span></div>)}</div> : null}</MotionOrder>; }) : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">Belum ada pesanan pada filter ini.</div>}</div>{message ? <p className="mt-3 text-xs text-safety-crimson">{message}</p> : null}<Modal open={createOpen} title="Pesan tabung LPG" onClose={() => setCreateOpen(false)}><OrderForm onDone={async () => { setCreateOpen(false); await refresh(); }} onCancel={() => setCreateOpen(false)} quotaRemaining={quota?.remaining ?? 50} /></Modal><span className="sr-only">Role {role}</span></section>;
}

function MotionOrder({ children }: { children: ReactNode }) { return <div className="rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-slate-300 hover:shadow-glass">{children}</div>; }
function sfxSuccess(): void { sfx.playSuccessChime(); void hapticSuccess(); }

function OrderForm({ onDone, onCancel, quotaRemaining }: { onDone: () => Promise<void>; onCancel: () => void; quotaRemaining: number }) {
  const [variant, setVariant] = useState<CylinderVariant>("LPG 3 kg (Melon)");
  const [qty, setQty] = useState(1);
  const [address, setAddress] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("QRIS");
  const [notes, setNotes] = useState("");
  const [destination, setDestination] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const useMyLocation = (): void => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setError("Browser ini tidak mendukung GPS/lokasi. Titik tujuan tetap bisa diatur dari peta di halaman Lacak Pengantaran.");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDestination({ latitude: Number(position.coords.latitude.toFixed(7)), longitude: Number(position.coords.longitude.toFixed(7)) });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError("Lokasi perangkat tidak dapat dibaca. Izinkan akses lokasi atau atur titik tujuan nanti di halaman Lacak Pengantaran.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const submit = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/api/orders", {
        cylinder_variant: variant,
        quantity: qty,
        delivery_address: address.trim(),
        payment_method: payment,
        notes: notes.trim() ? notes.trim() : null,
        destination_lat: destination?.latitude ?? null,
        destination_lon: destination?.longitude ?? null,
      });
      sfxSuccess();
      await onDone();
    } catch (caught) {
      setError(apiError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <label className="label">Varian tabung</label>
        <select className="field" value={variant} onChange={(event) => setVariant(event.target.value as CylinderVariant)}>
          {LPG_VARIANTS.map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">Jumlah</label>
          <input className="field" type="number" min="1" max={variant === "LPG 3 kg (Melon)" ? Math.max(1, quotaRemaining) : 50} value={qty} onChange={(event) => setQty(Math.max(1, Number(event.target.value)))} />
        </div>
        <div>
          <label className="label">Pembayaran</label>
          <select className="field" value={payment} onChange={(event) => setPayment(event.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((value) => <option key={value}>{value}</option>)}
          </select>
        </div>
      </div>
      {variant === "LPG 3 kg (Melon)" ? <p className="text-[10px] text-slate-500">Sisa kuota Melon {quotaRemaining}. Pesanan kuota khusus tabung 3 kg.</p> : <p className="text-[10px] text-slate-500">Pembayaran Melon subsidi hanya untuk 3 kg; varian ini mengikuti harga pangkalan.</p>}
      <div>
        <label className="label">Alamat pengantaran</label>
        <textarea className="field" value={address} onChange={(event) => setAddress(event.target.value)} minLength={5} required placeholder="Jl. ... No. ..., Palembang" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-slate-700">Titik tujuan di peta (opsional)</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
              {destination ? <>Tersimpan: <b className="font-mono text-slate-700">{destination.latitude.toFixed(5)}, {destination.longitude.toFixed(5)}</b></> : "Ambil dari GPS agar kurir dan estimasi jarak/ETA langsung tersedia. Bisa juga diatur nanti di halaman Lacak Pengantaran."}
            </p>
          </div>
          <button type="button" className="btn-secondary px-3 py-1.5 text-[10px]" disabled={locating} onClick={useMyLocation}>
            <LocateFixed className="h-3.5 w-3.5" />{locating ? "Membaca GPS..." : destination ? "Perbarui dari GPS" : "Pakai lokasi saya"}
          </button>
        </div>
      </div>
      <div>
        <label className="label">Catatan</label>
        <input className="field" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} />
      </div>
      {error ? <p className="rounded-xl bg-safety/10 p-3 text-xs text-safety-crimson">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Batal</button>
        <button type="button" className="btn-primary" disabled={address.trim().length < 5 || submitting} onClick={() => void submit()}>
          <Box className="h-4 w-4" />{submitting ? "Menyimpan..." : "Buat pesanan"}
        </button>
      </div>
    </div>
  );
}
