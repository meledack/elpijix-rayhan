import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Activity, ArrowLeft, Clock3, Database, Filter, RefreshCw, Search, ShieldCheck, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SplitRevealHeading } from "../components/motion/Motion";
import { api, apiError } from "../lib/api";
import { sfx } from "../lib/audio";
import { cn, formatDateTime } from "../lib/format";
import type { AuditEntry } from "../types";

const ACTION_TONES: Array<{ match: (action: string) => boolean; className: string }> = [
  { match: (action) => action.includes("delete") || action.includes("cancel"), className: "border-rose-200 bg-rose-50 text-rose-700" },
  { match: (action) => action.includes("create") || action.includes("register"), className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  { match: (action) => action.includes("login") || action.includes("demo"), className: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  { match: (action) => action.includes("ml") || action.includes("anomaly"), className: "border-purple-200 bg-purple-50 text-purple-700" },
  { match: (action) => action.includes("order"), className: "border-orange-200 bg-orange-50 text-orange-700" },
  { match: (action) => action.includes("update") || action.includes("review"), className: "border-sky-200 bg-sky-50 text-sky-700" },
];

function actionTone(action: string): string {
  return ACTION_TONES.find((tone) => tone.match(action))?.className ?? "border-slate-200 bg-slate-50 text-slate-600";
}

function detailValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  try { return JSON.stringify(value); } catch { return String(value); }
}

export function AuditPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("Semua");
  const query = useQuery({
    queryKey: ["audit", "admin"],
    queryFn: async () => (await api.get<AuditEntry[]>("/api/audit", { params: { limit: 300 } })).data,
    refetchInterval: 30_000,
  });
  const rows = query.data ?? [];
  const entities = useMemo(() => Array.from(new Set(rows.map((row) => row.entity))).sort(), [rows]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (entity !== "Semua" && row.entity !== entity) return false;
      if (!term) return true;
      const haystack = `${row.action} ${row.entity} ${row.user_name ?? ""} ${JSON.stringify(row.detail)}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [entity, rows, search]);
  const actors = new Set(filtered.map((row) => row.user_name ?? "Sistem")).size;
  const entityCount = new Set(filtered.map((row) => row.entity)).size;
  const latest = filtered[0]?.created_at;
  const refresh = (): void => { sfx.playNavTick(); void query.refetch(); };

  return <div className="space-y-5">
    <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-indigo-700">Khusus Admin · Jejak operasional agen</p>
        <SplitRevealHeading tag="h1" className="mt-1 text-3xl font-black tracking-[-.04em]" text="Audit & Pengawasan" />
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Pantau seluruh aktivitas transaksi, stok, pesanan, LISA, dan perubahan data lintas peran. Halaman ini hanya tersedia untuk Portal Admin.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={() => navigate("/app")}><ArrowLeft className="h-4 w-4" />Beranda</button>
        <button type="button" className="btn-primary" onClick={refresh} disabled={query.isFetching}>
          <RefreshCw className={cn("h-4 w-4", query.isFetching && "animate-spin")} />Muat ulang
        </button>
      </div>
    </section>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: "Entri ditampilkan", value: filtered.length, hint: `${rows.length} terbaru dimuat`, icon: ShieldCheck, tone: "text-indigo-700 bg-indigo-50 border-indigo-200" },
        { label: "Pelaku aktif", value: actors, hint: "Admin, petugas, warga, sistem", icon: UserRound, tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
        { label: "Jenis entitas", value: entityCount, hint: entity === "Semua" ? "Semua entitas" : `Filter: ${entity}`, icon: Database, tone: "text-sky-700 bg-sky-50 border-sky-200" },
        { label: "Aktivitas terakhir", value: latest ? formatDateTime(latest) : "—", hint: "Waktu WIB", icon: Clock3, tone: "text-orange-700 bg-orange-50 border-orange-200" },
      ].map((card) => (
        <article key={card.label} className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p><p className="mt-2 text-lg font-black tracking-[-.02em] text-slate-950">{card.value}</p><p className="mt-1 text-[9px] text-slate-400">{card.hint}</p></div>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${card.tone}`}><card.icon className="h-4 w-4" /></span>
          </div>
        </article>
      ))}
    </div>

    <section className="card p-4 sm:p-5">
      <div className="grid gap-3 md:grid-cols-[1.5fr_.8fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input className="field pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari aksi, aktor, entitas, atau detail..." aria-label="Cari jejak audit" />
        </div>
        <select className="field" value={entity} onChange={(event) => setEntity(event.target.value)} aria-label="Filter entitas audit">
          <option value="Semua">Semua entitas</option>
          {entities.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <button type="button" className="btn-secondary" onClick={() => { setSearch(""); setEntity("Semua"); }}><Filter className="h-4 w-4" />Reset filter</button>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400"><Activity className="h-3 w-3" />Log audit bersifat read-only dan tidak dapat diubah dari dasbor.</p>
    </section>

    {query.isError ? <div className="card p-5 text-sm text-safety-crimson" role="alert">{apiError(query.error)}</div> : null}

    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div><h2 className="font-black">Jejak audit terbaru</h2><p className="text-[10px] text-slate-400">{filtered.length} dari {rows.length} entri · diperbarui otomatis tiap 30 detik</p></div>
        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[10px] font-bold text-indigo-700">Admin only</span>
      </div>
      {query.isLoading ? <p className="p-10 text-center text-sm text-slate-400">Memuat jejak audit...</p> : filtered.length ? (
        <div className="divide-y divide-slate-100">
          {filtered.slice(0, 120).map((entry, index) => (
            <motion.article key={entry.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * .012, .2), duration: .25 }} className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-start">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700"><ShieldCheck className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold", actionTone(entry.action))}>{entry.action}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">{entry.entity}{entry.entity_id ? ` #${entry.entity_id}` : ""}</span>
                  <span className="text-[10px] font-semibold text-slate-500">{entry.user_name ?? "Sistem"}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Object.entries(entry.detail ?? {}).slice(0, 8).map(([key, value]) => (
                    <span key={key} className="max-w-full truncate rounded-lg bg-slate-50 px-2 py-1 text-[9px] text-slate-500" title={`${key}: ${detailValue(value)}`}><b className="text-slate-700">{key}</b> {detailValue(value)}</span>
                  ))}
                  {Object.keys(entry.detail ?? {}).length === 0 ? <span className="text-[9px] text-slate-400">Tanpa detail tambahan</span> : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-slate-400 sm:flex-col sm:items-end">
                <span>{formatDateTime(entry.created_at)}</span>
                <span className="font-mono text-[9px]">#{entry.id}</span>
              </div>
            </motion.article>
          ))}
        </div>
      ) : <p className="p-10 text-center text-sm text-slate-400">Tidak ada entri audit yang cocok dengan filter.</p>}
    </section>
  </div>;
}
