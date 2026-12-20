import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, CircleAlert, Eraser, PackageCheck, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiError, streamChatSse } from "../lib/api";
import { cn, formatCurrency, formatDateTime, formatNumber, getRoleLabel } from "../lib/format";
import { sfx } from "../lib/audio";
import { hapticPress, hapticSuccess, hapticWarning } from "../lib/native";
import { useNavigate } from "react-router-dom";
import { useInvalidateFinanceData } from "../hooks/useInvalidateFinanceData";
import { useAuthStore } from "../stores/authStore";
import { LisaAvatar, LisaFace, LisaMoodStatus } from "../components/lisa/LisaAvatar";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { SplitRevealHeading } from "../components/motion/Motion";
import { TypewriterStreamText } from "../components/lisa/TypewriterStreamText";
import type { ChatMessage, EmotionState } from "../types";

interface UiMessage { id: string; role: "user" | "assistant"; content: string; created_at: string; intent_type?: string; action_payload?: Record<string, unknown> | null; emotion_state?: string; streaming?: boolean }

const EMOTIONS: EmotionState[] = ["neutral", "happy", "thinking", "sad", "alert", "sarcastic"];
function validEmotion(state: string | undefined): EmotionState | null {
  return state && (EMOTIONS as string[]).includes(state) ? (state as EmotionState) : null;
}
function messageEmotion(state: string | undefined, fallback: EmotionState): EmotionState {
  return validEmotion(state) ?? fallback;
}

function safeArray(value: unknown): Array<Record<string, unknown>> { return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : []; }
function value(item: Record<string, unknown>, key: string): string { const raw = item[key]; return raw === undefined || raw === null ? "" : String(raw); }
function numeric(item: Record<string, unknown>, key: string): number { const raw = Number(item[key]); return Number.isFinite(raw) ? raw : 0; }



function TransactionCard({ transaction }: { transaction: Record<string, unknown> }) { const income = value(transaction, "type") === "income"; return <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex justify-between gap-2"><b className="truncate text-xs">{value(transaction, "title")}</b>{income ? <CheckCircle2 className="h-4 w-4 shrink-0 text-melon-dark" /> : <CircleAlert className="h-4 w-4 shrink-0 text-safety" />}</div><p className="mt-1 truncate text-[9px] text-slate-400">{value(transaction, "category")}</p><div className="mt-2 flex items-center justify-between"><span className={cn("text-xs font-black", income ? "text-melon-dark" : "text-safety-crimson")}>{income ? "+" : "−"}{formatCurrency(numeric(transaction, "amount"))}</span><span className="text-[9px] text-slate-400">{numeric(transaction, "cylinder_qty")} tabung</span></div></div>; }

function StockCard({ payload }: { payload: Record<string, unknown> }) { const stocks = safeArray(payload.stocks); const summary = safeArray(payload.summary); const display = summary.length ? summary.map((item) => ({ ...item, full_cylinders: item.full, empty_cylinders: item.empty })) : stocks; return <div className="space-y-2">{display.slice(0, 4).map((stock, index) => <div key={value(stock, "id") || `${value(stock, "variant")}-${index}`} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex justify-between"><b className="text-xs">{value(stock, "variant")}</b><span className="text-[9px] text-slate-400">{value(stock, "pangkalan_name")}</span></div><div className="mt-2 grid grid-cols-2 gap-2 text-center"><span className="rounded-lg bg-melon/10 p-2"><b className="block text-sm">{numeric(stock, "full_cylinders")}</b><span className="text-[8px] text-melon-dark">isi</span></span><span className="rounded-lg bg-slate-100 p-2"><b className="block text-sm">{numeric(stock, "empty_cylinders")}</b><span className="text-[8px] text-slate-500">kosong</span></span></div></div>)}</div>; }

function OrderCard({ order }: { order: Record<string, unknown> }) { return <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between"><span className="flex items-center gap-2"><PackageCheck className="h-4 w-4 text-flame" /><b className="text-xs">Pesanan #{value(order, "id")}</b></span><span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold">{value(order, "status")}</span></div><p className="mt-2 text-xs">{numeric(order, "quantity")} tabung {value(order, "cylinder_variant")}</p><p className="mt-1 text-[9px] text-slate-400">{value(order, "pangkalan_name")} · {value(order, "delivery_address")}</p><p className="mt-2 text-xs font-black">{formatCurrency(numeric(order, "total_price"))} · {value(order, "payment_method")}</p></div>; }

function ForecastCard({ payload }: { payload: Record<string, unknown> }) { const forecast = (payload.forecast ?? payload) as Record<string, unknown>; const expense = (forecast.expense ?? {}) as Record<string, unknown>; const points = safeArray(expense.points).slice(0, 7); return <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="mb-2 flex justify-between"><b className="text-xs">Prediksi pengeluaran</b><span className="text-[9px] font-bold text-melon-dark">{formatCurrency(numeric(expense, "predicted_total"))}</span></div><div className="flex h-20 items-end gap-1">{points.map((point, index) => { const max = Math.max(1, ...points.map((item) => numeric(item, "predicted"))); const pointValue = numeric(point, "predicted"); return <div key={index} className="flex h-full flex-1 flex-col justify-end"><div className="rounded-t bg-gradient-to-t from-melon to-flame" style={{ height: `${Math.max(4, pointValue / max * 100)}%` }} /><span className="mt-1 truncate text-[7px] text-slate-400">{value(point, "label")}</span></div>; })}</div></div>; }

function SummaryCard({ summary }: { summary: Record<string, unknown> }) { return <div className="grid grid-cols-3 gap-2"><span className="rounded-xl bg-melon/10 p-3 text-center"><b className="block text-xs">{formatCurrency(numeric(summary, "income"))}</b><span className="text-[8px] text-melon-dark">masuk</span></span><span className="rounded-xl bg-flame/10 p-3 text-center"><b className="block text-xs">{formatCurrency(numeric(summary, "expense"))}</b><span className="text-[8px] text-flame">keluar</span></span><span className="rounded-xl bg-slate-100 p-3 text-center"><b className="block text-xs">{formatCurrency(numeric(summary, "net"))}</b><span className="text-[8px] text-slate-500">bersih</span></span></div>; }

function payloadFromToolEvent(data: Record<string, unknown>): Record<string, unknown> | null {
  const tool = value(data, "tool"); const inner = (data.data && typeof data.data === "object" ? data.data : {}) as Record<string, unknown>;
  if (tool === "create_transactions_batch" || tool === "create_transaction") { const created = safeArray(inner.created); return { kind: "transaction", transactions: created.length ? created : safeArray(inner.transactions) }; }
  if (tool === "get_stock" || tool === "restock") return { kind: "stock", stocks: safeArray(inner.stocks), summary: safeArray(inner.summary) };
  if (tool === "create_order" || tool === "complete_order") return inner.order && typeof inner.order === "object" ? { kind: "order", order: inner.order as Record<string, unknown> } : { kind: "order", order: inner };
  if (tool === "get_forecast") return { kind: "forecast", forecast: inner };
  if (tool === "list_anomalies") return { kind: "anomaly", anomalies: safeArray(inner.items) };
  if (tool === "get_summary") return { kind: "summary", summary: inner };
  if (tool === "get_quota") return { kind: "quota", ...inner };
  if (tool === "database_overview") return { ...inner, kind: "database_overview" };
  if (tool === "describe_table") return { ...inner, kind: "database_table" };
  if (tool === "query_table") return { ...inner, kind: "database_query" };
  if (tool === "aggregate_table") return { ...inner, kind: "database_aggregate" };
  return null;
}

function safeStrings(raw: unknown): string[] { return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : []; }
function displayCell(row: Record<string, unknown>, key: string): string { const raw = row[key]; if (raw === null || raw === undefined || raw === "") return "—"; if (typeof raw === "boolean") return raw ? "ya" : "tidak"; if (typeof raw === "object") return (JSON.stringify(raw) ?? "").slice(0, 80); return String(raw); }

function DatabaseMiniTable({ columns, rows }: { columns: string[]; rows: Array<Record<string, unknown>> }) {
  if (!columns.length || !rows.length) return <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-[9px] text-slate-400">Belum ada baris yang dapat ditampilkan.</p>;
  return <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100"><table className="w-full text-left text-[9px]"><thead className="bg-slate-50 text-slate-500"><tr>{columns.map((column) => <th key={column} className="whitespace-nowrap px-2 py-1.5 font-bold">{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t border-slate-100">{columns.map((column) => <td key={column} className="max-w-[150px] truncate px-2 py-1.5 text-slate-600">{displayCell(row, column)}</td>)}</tr>)}</tbody></table></div>;
}

function DatabaseCardHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return <div className="flex items-start justify-between gap-2"><div className="min-w-0"><b className="block truncate text-xs text-slate-800">{title}</b><p className="mt-0.5 truncate text-[9px] text-slate-400">{subtitle}</p></div><span className="shrink-0 rounded-full bg-melon/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-melon-dark">read-only</span></div>;
}

function DatabaseOverviewCard({ payload }: { payload: Record<string, unknown> }) {
  const tables = safeArray(payload.tables);
  return <div className="rounded-xl border border-melon/20 bg-white p-3"><DatabaseCardHeader title={`Studi database ${value(payload, "database") || "ELPIJI-X"}`} subtitle={`${numeric(payload, "table_count")} tabel · ${formatNumber(numeric(payload, "total_rows"))} baris`} /><div className="mt-2 grid gap-1.5 sm:grid-cols-2">{tables.slice(0, 9).map((table, index) => <div key={value(table, "table") || index} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2"><div className="flex items-center justify-between gap-2"><code className="truncate text-[10px] font-black text-slate-700">{value(table, "table")}</code><span className="shrink-0 text-[8px] font-bold text-melon-dark">{formatNumber(numeric(table, "row_count"))} baris</span></div><p className="mt-1 line-clamp-2 text-[8px] leading-4 text-slate-400">{value(table, "description")}</p></div>)}</div>{value(payload, "note") ? <p className="mt-2 text-[8px] leading-4 text-slate-400">{value(payload, "note")}</p> : null}</div>;
}

function DatabaseTableCard({ payload }: { payload: Record<string, unknown> }) {
  const columns = safeArray(payload.columns); const relations = safeArray(payload.relations); const sample = safeArray(payload.sample_rows);
  const names = columns.map((column) => value(column, "name")).filter((name) => name.length > 0);
  const firstSample = sample[0]; const sampleColumns = (names.length ? names : firstSample ? Object.keys(firstSample) : []).slice(0, 5);
  return <div className="rounded-xl border border-melon/20 bg-white p-3"><DatabaseCardHeader title={`Tabel ${value(payload, "table")}`} subtitle={`${formatNumber(numeric(payload, "row_count"))} baris · ${columns.length} kolom aman`} /><p className="mt-1.5 text-[9px] leading-4 text-slate-500">{value(payload, "description")}</p><div className="mt-2 flex flex-wrap gap-1">{columns.slice(0, 10).map((column) => <span key={value(column, "name")} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[8px] font-semibold text-slate-600">{value(column, "name")} · {value(column, "kind")}</span>)}{columns.length > 10 ? <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[8px] font-semibold text-slate-400">+{columns.length - 10} kolom</span> : null}</div>{relations.length ? <p className="mt-2 text-[8px] text-slate-400">Relasi: {relations.slice(0, 3).map((relation) => `${value(relation, "column")} → ${value(relation, "references")}`).join(" · ")}</p> : null}<p className="mt-2 text-[8px] font-bold uppercase tracking-wider text-slate-400">Contoh baris aman</p><DatabaseMiniTable columns={sampleColumns} rows={sample.slice(0, 3)} /></div>;
}

function DatabaseQueryCard({ payload }: { payload: Record<string, unknown> }) {
  const rows = safeArray(payload.rows); const firstRow = rows[0]; const declared = safeStrings(payload.columns);
  const columns = (declared.length ? declared : firstRow ? Object.keys(firstRow) : []).slice(0, 6);
  const direction = payload.descending === true ? "menurun" : "menaik";
  return <div className="rounded-xl border border-melon/20 bg-white p-3"><DatabaseCardHeader title={`Query tabel ${value(payload, "table")}`} subtitle={`${numeric(payload, "returned")} dari ${formatNumber(numeric(payload, "total_matched"))} baris cocok · urut ${value(payload, "order_by")} ${direction} · limit ${numeric(payload, "limit")}`} /><DatabaseMiniTable columns={columns} rows={rows.slice(0, 8)} />{rows.length > 8 ? <p className="mt-1.5 text-[8px] text-slate-400">Menampilkan 8 dari {rows.length} baris hasil.</p> : null}</div>;
}

function DatabaseAggregateCard({ payload }: { payload: Record<string, unknown> }) {
  const groupBy = value(payload, "group_by"); const metrics = safeArray(payload.metrics);
  const metricAliases = metrics.map((metric) => value(metric, "alias")).filter((alias) => alias.length > 0);
  const rows = safeArray(payload.rows); const columns = [...(groupBy ? [groupBy] : []), ...metricAliases].slice(0, 6);
  const metricLabel = metrics.slice(0, 4).map((metric) => `${value(metric, "op")}(${value(metric, "column") || "*"})`).join(" · ");
  return <div className="rounded-xl border border-melon/20 bg-white p-3"><DatabaseCardHeader title={`Agregasi tabel ${value(payload, "table")}`} subtitle={`${groupBy ? `Per ${groupBy} · ` : ""}${metricLabel}`} /><DatabaseMiniTable columns={columns} rows={rows.slice(0, 10)} /></div>;
}

function DatabaseCard({ payload }: { payload: Record<string, unknown> }) {
  const kind = value(payload, "kind");
  if (kind === "database_overview") return <DatabaseOverviewCard payload={payload} />;
  if (kind === "database_table") return <DatabaseTableCard payload={payload} />;
  if (kind === "database_query") return <DatabaseQueryCard payload={payload} />;
  if (kind === "database_aggregate") return <DatabaseAggregateCard payload={payload} />;
  return null;
}

function PayloadRenderer({ payload }: { payload?: Record<string, unknown> | null }) { if (!payload) return null; const kind = value(payload, "kind"); if (kind.startsWith("database_")) return <div className="mt-3"><DatabaseCard payload={payload} /></div>; if (kind === "transaction") { const transactions = safeArray(payload.transactions); const created = safeArray(payload.created); const list = transactions.length ? transactions : created; return <div className="mt-3 space-y-2">{list.slice(0, 5).map((item, index) => <TransactionCard key={value(item, "id") || index} transaction={item} />)}</div>; } if (kind === "stock") return <div className="mt-3"><StockCard payload={payload} /></div>; if (kind === "order") { const order = (payload.order ?? payload) as Record<string, unknown>; return <div className="mt-3"><OrderCard order={order} /></div>; } if (kind === "forecast") return <div className="mt-3"><ForecastCard payload={payload} /></div>; if (kind === "summary") return <div className="mt-3"><SummaryCard summary={(payload.summary ?? payload) as Record<string, unknown>} /></div>; if (kind === "anomaly") { const anomalies = safeArray(payload.anomalies); return <div className="mt-3 space-y-2">{anomalies.slice(0, 4).map((anomaly, index) => <div key={value(anomaly, "id") || index} className="rounded-xl border border-safety/20 bg-safety/5 p-3"><b className="block truncate text-xs">{value(anomaly, "title")}</b><p className="mt-1 text-[9px] leading-4 text-slate-500">{value(anomaly, "anomaly_reason")}</p></div>)}</div>; } if (kind === "quota") return <div className="mt-3 rounded-xl bg-melon/10 p-3 text-xs"><b>{numeric(payload, "remaining")}</b> sisa kuota dari <b>{numeric(payload, "total")}</b> · sudah digunakan {numeric(payload, "used")}</div>; return <div className="mt-3 rounded-xl bg-slate-50 p-3 text-[9px] text-slate-500">Kartu konfirmasi {kind || "tindakan"}</div>; }

const ROLE_WELCOME: Record<"admin" | "petugas" | "warga", string> = {
  admin: "Halo. Saya LISA. Bisa bantu studi database read-only, konsolidasi kas, stok, pesanan lintas pangkalan, prediksi, dan audit anomali.",
  petugas: "Halo. Saya LISA. Bisa bantu catat transaksi, cek stok, pesanan, kuota, prediksi, anomali, atau ringkasan pangkalan.",
  warga: "Halo. Saya LISA. Bisa bantu catat belanja LPG, cek sisa kuota, pesan tabung, dan simulasikan penghematan keluarga.",
};

export function LisaPage() {
  const user = useAuthStore((state) => state.user); const invalidate = useInvalidateFinanceData(); const navigate = useNavigate(); const [sessionId] = useState(() => typeof localStorage === "undefined" ? "lisa-main" : localStorage.getItem("elpijix_lisa_session") ?? "lisa-main"); const [messages, setMessages] = useState<UiMessage[]>([]); const [input, setInput] = useState(""); const [busy, setBusy] = useState(false); const [emotion, setEmotion] = useState<EmotionState>("neutral"); const [activePrompt, setActivePrompt] = useState<string | null>(null); const controllerRef = useRef<AbortController | null>(null); const scrollRef = useRef<HTMLDivElement | null>(null); const role = user?.role ?? "warga";
  const speechFallback = role === "warga" ? "Cek sisa kuota, catat belanja LPG, atau pesan tabung." : role === "admin" ? "Pelajari tabel database read-only, minta ringkasan kas, stok, atau audit semua pangkalan." : "Cek stok melon, pesan tabung, atau catat transaksi.";
  const historyQuery = useQuery({ queryKey: ["lisa", "history", sessionId], queryFn: async () => (await api.get<ChatMessage[]>("/api/chat/history", { params: { session_id: sessionId } })).data }); const promptsQuery = useQuery({ queryKey: ["lisa", "prompts"], queryFn: async () => (await api.get<string[]>("/api/chat/prompts")).data });
  useEffect(() => {
    if (messages.length || !historyQuery.data) return;
    const mapped: UiMessage[] = historyQuery.data.map((message) => ({ id: `server-${message.id}`, role: message.role === "user" ? "user" : "assistant", content: message.content, created_at: message.created_at, intent_type: message.intent_type, action_payload: message.action_payload, emotion_state: message.emotion_state }));
    setMessages(mapped);
    const lastAssistant = [...mapped].reverse().find((message) => message.role === "assistant");
    const lastEmotion = validEmotion(lastAssistant?.emotion_state);
    if (lastEmotion && lastEmotion !== "thinking") setEmotion(lastEmotion);
  }, [historyQuery.data, messages.length]); useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages]); useEffect(() => { if (typeof localStorage !== "undefined") localStorage.setItem("elpijix_lisa_session", sessionId); }, [sessionId]);
  const speech = useMemo(() => [...messages].reverse().find((message) => message.role === "assistant")?.content.slice(0, 220) ?? speechFallback, [messages, speechFallback]);
  const renderedMessages = messages.length ? messages : [{ id: "welcome", role: "assistant" as const, content: ROLE_WELCOME[role], created_at: new Date().toISOString(), emotion_state: "happy" }];

  const send = async (raw?: string): Promise<void> => { const message = (raw ?? input).trim(); if (!message || busy) return; setInput(""); setBusy(true); setEmotion("thinking"); setActivePrompt(message); sfx.playNavTick(); const userMessage: UiMessage = { id: `user-${Date.now()}`, role: "user", content: message, created_at: new Date().toISOString() }; const assistantId = `assistant-${Date.now()}`; const assistant: UiMessage = { id: assistantId, role: "assistant", content: "", created_at: new Date().toISOString(), streaming: true, emotion_state: "thinking" }; setMessages((current) => [...current, userMessage, assistant]); let accumulated = ""; const controller = new AbortController(); controllerRef.current = controller;
    try { await streamChatSse(message, sessionId, (event) => { const data = event.data; if (event.event === "status") { const nextEmotion = validEmotion(value(data, "emotion")); if (nextEmotion) setEmotion(nextEmotion); } else if (event.event === "token") { accumulated += String(data.text ?? ""); setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, content: accumulated } : item)); sfx.playChatToken(); } else if (event.event === "tool_result") {
        const toolPayload = payloadFromToolEvent(data);
        if (toolPayload) setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, action_payload: toolPayload } : item));
      } else if (event.event === "done") { const actionPayload = data.action_payload && typeof data.action_payload === "object" ? data.action_payload as Record<string, unknown> : null; const nextEmotion = validEmotion(value(data, "emotion")); const finalEmotion = nextEmotion === "thinking" ? "neutral" : nextEmotion; if (finalEmotion) setEmotion(finalEmotion); setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, streaming: false, intent_type: value(data, "intent"), action_payload: actionPayload ?? item.action_payload, emotion_state: finalEmotion ?? item.emotion_state } : item)); } }, controller.signal); await invalidate(); sfx.playSuccessChime(); await hapticSuccess(); } catch (caught) { if (controller.signal.aborted) { setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, streaming: false, content: accumulated || "Dihentikan." } : item)); } else { const error = apiError(caught); setEmotion("sad"); await hapticWarning(); setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, streaming: false, emotion_state: "sad", content: `Maaf, aksi belum berhasil. ${error}` } : item)); } } finally { setBusy(false); setActivePrompt(null); controllerRef.current = null; } };
  const stop = (): void => { controllerRef.current?.abort(); };
  const clear = async (): Promise<void> => { controllerRef.current?.abort(); await api.delete("/api/chat/history", { params: { session_id: sessionId } }); setMessages([]); await historyQuery.refetch(); };

  return <ErrorBoundary title="LISA perlu dipulihkan"><div className="space-y-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-melon-dark">{role === "admin" ? "Asisten admin · studi database read-only · kas · stok · prediksi" : role === "petugas" ? "Asisten pangkalan · suara · stok · kas · prediksi" : "Asisten rumah tangga · kuota · belanja · hemat"}</p><SplitRevealHeading tag="h1" className="mt-1 text-3xl font-black tracking-[-.04em]" text="LISA AI" /><p className="mt-1 text-sm text-slate-500">{role === "warga" ? "Tanya sisa kuota, catat belanja LPG, pesan tabung, dan minta simulasi penghematan keluarga." : role === "admin" ? "Studi database read-only (katalog, tabel, query terstruktur, agregasi), konsolidasi kas & stok, prediksi, dan audit anomali. Mode offline tetap siap." : "Perintah pencatatan, verifikasi pesanan, kuota, prediksi, anomali. Mode offline tetap siap."}</p></div><div className="flex gap-2"><button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => void clear()}><Trash2 className="h-3.5 w-3.5" />Hapus Riwayat Chat</button></div></div>
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-4">
        <div className="hidden lg:block">
          <div className="rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 p-4 shadow-xl">
            <LisaAvatar emotion={emotion} speech={speech} tone="dark" speaking={busy} />
            <div className="mt-3 space-y-2">
              {(role === "warga" ? [
                { icon: CheckCircle2, label: "Catat Belanja & Kuota", status: "Aktif", to: "/app/transactions" },
                { icon: PackageCheck, label: "Pesan Tabung dari Pangkalan", status: "Siap", to: "/app/transactions?tab=stok" },
                { icon: CircleAlert, label: "Simulasi Hemat & Prediksi", status: "Aktif", to: "/app/ml" },
              ] : role === "admin" ? [
                { icon: CheckCircle2, label: "Studi Database Read-Only", status: "Aktif", to: "/app/transactions" },
                { icon: PackageCheck, label: "Pesanan Warga Lintas Pangkalan", status: "Siap", to: "/app/transactions?tab=stok" },
                { icon: CircleAlert, label: "Prediksi & Audit Anomali", status: "Aktif", to: "/app/ml" },
              ] : [
                { icon: CheckCircle2, label: "Pencatatan Kas & Stok Otomatis", status: "Aktif", to: "/app/transactions" },
                { icon: PackageCheck, label: "Proses Pesanan Warga Instan", status: "Siap", to: "/app/transactions?tab=stok" },
                { icon: CircleAlert, label: "Audit Anomali & Prediksi Stok", status: "Aktif", to: "/app/ml" },
              ]).map(({ icon: Icon, label, status, to }) => (
                <button key={label} type="button" onClick={() => { sfx.playNavTick(); void hapticPress(); navigate(to); }} className="flex w-full items-center gap-2.5 rounded-xl border border-emerald-400/20 bg-white/5 px-3 py-2.5 text-left transition hover:border-emerald-400/50 hover:bg-white/10">
                  <Icon className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-emerald-50">{label}</span>
                  <span className="shrink-0 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[9px] font-bold text-emerald-200">{status}</span>
                </button>
              ))}
              <div className="mt-4 border-t border-emerald-400/15 pt-3">
                <LisaMoodStatus emotion={busy ? "thinking" : emotion} tone="dark" />
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 p-3.5 shadow-xl lg:hidden">
          <div className="flex items-center gap-3">
            <LisaAvatar emotion={emotion} compact tone="dark" />
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Asisten LISA</p>
              <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-emerald-50/85">{speech}</p>
              <p className="mt-2 text-[9px] font-semibold text-emerald-300/70">{busy ? "menulis..." : "siap membantu"}</p>
            </div>
          </div>
          <div className="mt-3 border-t border-emerald-400/15 pt-3">
            <LisaMoodStatus emotion={busy ? "thinking" : emotion} tone="dark" />
          </div>
        </div>
      </div>

      <section className="card flex h-[calc(100dvh-330px)] min-h-[360px] min-w-0 flex-col overflow-hidden lg:col-span-8 lg:h-[calc(100vh-190px)] lg:min-h-[480px]"><div className="flex items-center justify-between border-b border-slate-100 p-4"><div className="flex items-center gap-2.5"><LisaFace emotion={emotion} size={38} /><div><h3 className="text-sm font-black">Percakapan kerja</h3><p className="text-[9px] text-slate-400">Input CRUD + output analisis · peran {getRoleLabel(role)}</p></div></div><div className="text-right"><p className="text-[10px] font-black text-melon-dark">LISA</p><p className="text-[8px] text-slate-400">{busy ? "menulis..." : "siap membantu"}</p></div></div><div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-2">{(promptsQuery.data ?? []).map((prompt) => <button key={prompt} type="button" disabled={busy} className="rounded-full border border-slate-200 px-3 py-1 text-[10px] font-bold text-slate-600 transition hover:border-melon/30 hover:bg-melon/5" onClick={() => void send(prompt)}>{prompt}</button>)}</div><div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"><AnimatePresence initial={false}>{renderedMessages.map((message) => <motion.div key={message.id} className={cn("flex items-end gap-2", message.role === "user" ? "ml-auto max-w-[92%] flex-row-reverse" : "mr-auto max-w-[92%]")} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{message.role === "assistant" ? <LisaFace emotion={messageEmotion(message.emotion_state, emotion)} size={26} className="mb-1" /> : null}<div className={cn("min-w-0 break-words rounded-2xl px-3.5 py-3 text-xs", message.role === "user" ? "rounded-br-md bg-slate-950 text-white" : "rounded-bl-md border border-slate-200 bg-white text-slate-700 shadow-glass")}><p className="mb-1 text-[8px] font-bold uppercase tracking-wider opacity-50">{message.role === "user" ? "Anda" : "LISA"}</p><TypewriterStreamText value={message.content} streaming={message.streaming ?? true} /><PayloadRenderer payload={message.role === "assistant" ? message.action_payload : null} /><p className="mt-1.5 text-[8px] opacity-40">{message.created_at ? formatDateTime(message.created_at) : ""}</p></div></motion.div>)}</AnimatePresence>{busy ? <motion.div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[10px] text-slate-400"><LisaFace emotion="thinking" size={24} /><Sparkles className="h-3.5 w-3.5 animate-pulse text-melon-dark" />{activePrompt ? `LISA memproses: ${activePrompt.slice(0, 60)}` : "LISA sedang berpikir..."}</motion.div> : null}</div>
        <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 p-3 backdrop-blur"><form onSubmit={(event) => { event.preventDefault(); void send(); }} className="flex items-end gap-2"><textarea className="field min-h-12 flex-1 resize-none" value={input} onChange={(event) => setInput(event.target.value)} placeholder={role === "warga" ? "Contoh: Catat beli 1 tabung melon 20rb tunai..." : role === "admin" ? "Contoh: Pelajari struktur database atau hitung total amount per kategori..." : "Catat penjualan 15 tabung melon 300rb QRIS..."} maxLength={2000} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} /><button type="button" className="btn-secondary h-12 px-3" disabled={!busy} onClick={stop} aria-label="Hentikan"><Square className="h-4 w-4" /></button><button type="submit" className="btn-primary h-12 px-4" disabled={busy || !input.trim()} aria-label="Kirim"><Send className="h-4 w-4" /></button></form><p className="mt-2 flex items-center gap-1 text-[9px] text-slate-400"><Eraser className="h-3 w-3" />Perintah tidak pernah menghapus transaksi lama kecuali diminta melalui kontrol ledger.</p></div>
      </section></div>

    </div></ErrorBoundary>;
}
