import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownUp,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Filter,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, PageLoader, Skeleton } from "@/components/ui/Feedback";
import { Field, Input, Select } from "@/components/ui/Input";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import { useTransactionMutations, useTransactions } from "@/hooks/queries";
import { transactionApi, mlApi } from "@/lib/api";
import { extractErrorMessage } from "@/lib/client";
import { ALL_CATEGORIES, CATEGORY_ICONS, PAYMENT_METHODS, SOURCE_LABELS } from "@/lib/constants";
import { cn, formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { Transaction, TransactionFilters, TransactionType } from "@/lib/types";

const PAGE_SIZE = 15;

const SORT_OPTIONS = [
  { value: "newest", label: "Terbaru" },
  { value: "oldest", label: "Terlama" },
  { value: "amount_desc", label: "Nominal terbesar" },
  { value: "amount_asc", label: "Nominal terkecil" },
  { value: "anomaly_desc", label: "Skor anomali" },
];

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useUiStore((state) => state.pushToast);
  const { create, remove, bulkRemove } = useTransactionMutations();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") ?? "");
  const [type, setType] = useState<TransactionType | "">("");
  const [category, setCategory] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [formOpen, setFormOpen] = useState(searchParams.get("new") === "1");
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dismissing, setDismissing] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const urlSearch = searchParams.get("search");
    if (urlSearch !== null) {
      setSearch(urlSearch);
      setDebouncedSearch(urlSearch);
      setPage(1);
    }
    if (searchParams.get("new") === "1") setFormOpen(true);
  }, [searchParams]);

  const filters: TransactionFilters = useMemo(
    () => ({
      page,
      page_size: PAGE_SIZE,
      type: type || undefined,
      category: category || undefined,
      payment_method: paymentMethod || undefined,
      is_anomaly: anomalyOnly || undefined,
      start_date: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined,
      end_date: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined,
      search: debouncedSearch.trim() || undefined,
      sort,
    }),
    [anomalyOnly, category, debouncedSearch, endDate, page, paymentMethod, sort, startDate, type],
  );

  const { data, isLoading, isFetching, error, refetch } = useTransactions(filters);

  const activeFilterCount = [
    type,
    category,
    paymentMethod,
    startDate,
    endDate,
    anomalyOnly,
  ].filter(Boolean).length;

  const allSelected = Boolean(data && data.items.length > 0 && data.items.every((item) => selected.has(item.id)));

  const toggleAll = () => {
    if (!data) return;
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(data.items.map((item) => item.id)));
    }
  };

  const toggleOne = (id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setType("");
    setCategory("");
    setPaymentMethod("");
    setAnomalyOnly(false);
    setStartDate("");
    setEndDate("");
    setSort("newest");
    setPage(1);
    setSelected(new Set());
    sfx.play("toggle");
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
    setSearchParams((params) => {
      params.set("new", "1");
      return params;
    });
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setSearchParams((params) => {
      params.delete("new");
      return params;
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      sfx.play("success");
      toast({ tone: "success", title: "Transaksi dihapus", description: deleteTarget.title });
      setDeleteTarget(null);
      setSelected((current) => {
        const next = new Set(current);
        next.delete(deleteTarget.id);
        return next;
      });
    } catch (deleteError) {
      toast({ tone: "error", title: "Gagal menghapus", description: extractErrorMessage(deleteError) });
    }
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    try {
      const result = await bulkRemove.mutateAsync(Array.from(selected));
      toast({ tone: "success", title: `${result.deleted_count} transaksi dihapus`, description: "Audit trail mencatat aksi bulk delete." });
      setSelected(new Set());
      setBulkConfirm(false);
      sfx.play("success");
    } catch (bulkError) {
      toast({ tone: "error", title: "Bulk delete gagal", description: extractErrorMessage(bulkError) });
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await transactionApi.downloadCsv(filters);
      toast({ tone: "success", title: "CSV diekspor", description: `${formatNumber(data?.total_count ?? 0)} transaksi terfilter.` });
      sfx.play("coin");
    } catch (exportError) {
      toast({ tone: "error", title: "Ekspor gagal", description: extractErrorMessage(exportError) });
    } finally {
      setExporting(false);
    }
  };

  const handleDismissAnomaly = async (transaction: Transaction) => {
    setDismissing(transaction.id);
    try {
      await mlApi.dismissAnomaly(transaction.id);
      void refetch();
      sfx.play("toggle");
      toast({ tone: "success", title: "Anomali ditandai reviewed", description: transaction.title });
    } catch (dismissError) {
      toast({ tone: "error", title: "Gagal menandai", description: extractErrorMessage(dismissError) });
    } finally {
      setDismissing(null);
    }
  };

  return (
    <div className="space-y-4">
      <TransactionForm open={formOpen} onClose={closeForm} initial={editing} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Hapus transaksi?"
        description={deleteTarget ? `"${deleteTarget.title}" akan dihapus permanen dan tercatat di audit trail.` : undefined}
        loading={remove.isPending}
      />
      <ConfirmDialog
        open={bulkConfirm}
        onClose={() => setBulkConfirm(false)}
        onConfirm={handleBulkDelete}
        title={`Hapus ${selected.size} transaksi?`}
        description="Semua transaksi terpilih akan dihapus dan memicu re-scan anomali."
        confirmLabel={`Hapus ${selected.size}`}
        loading={bulkRemove.isPending}
      />

      <section className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-gradient-to-r from-white/[0.045] to-transparent p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-teal" />
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-teal/80">Ledger command surface</span>
          </div>
          <h2 className="font-display text-xl font-bold tracking-tight text-white">Setiap rupiah punya jejak.</h2>
          <p className="mt-1 text-xs text-slate-400">
            {data ? `${formatNumber(data.total_count)} transaksi terfilter` : "Menyinkronkan ledger..."} ·{" "}
            <span className="text-emerald">{data ? formatCurrency(data.filtered_income) : "—"}</span> masuk ·{" "}
            <span className="text-crimson">{data ? formatCurrency(data.filtered_expense) : "—"}</span> keluar
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} loading={exporting} onClick={handleExport}>
            CSV
          </Button>
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Transaksi baru
          </Button>
        </div>
      </section>

      <Card padded={false} className="p-3 sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari judul, catatan, tags, kategori..."
              leading={<Search className="h-4 w-4" />}
              trailing={
                search ? (
                  <button type="button" onClick={() => setSearch("")} aria-label="Bersihkan pencarian">
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
            />
            <Button
              variant={showFilters || activeFilterCount ? "outline" : "secondary"}
              size="icon"
              onClick={() => {
                setShowFilters((value) => !value);
                sfx.play("click");
              }}
              aria-label="Buka filter"
              className="relative shrink-0"
            >
              <Filter className="h-4 w-4" />
              {activeFilterCount ? (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-teal font-mono text-[9px] font-bold text-void">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/8 bg-void/40 p-1">
              {[
                { value: "", label: "Semua" },
                { value: "expense", label: "Keluar" },
                { value: "income", label: "Masuk" },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => {
                    setType(option.value as TransactionType | "");
                    setPage(1);
                  }}
                  className={cn(
                    "h-7 rounded-lg px-3 text-[11px] font-medium transition-colors",
                    type === option.value ? "bg-teal/15 text-teal" : "text-slate-500 hover:text-slate-300",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setAnomalyOnly((value) => !value);
                setPage(1);
                sfx.play("toggle");
              }}
              className={cn(
                "chip h-8 transition-colors",
                anomalyOnly ? "border-crimson/40 bg-crimson/10 text-crimson" : "text-slate-400 hover:text-slate-200",
              )}
            >
              <ShieldAlert className="h-3 w-3" /> Anomali only
            </button>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600 sm:block">Sort</span>
              <Select value={sort} onChange={(event) => setSort(event.target.value)} className="h-8 w-auto min-w-[150px] text-xs">
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {showFilters ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="overflow-visible"
            >
              <div className="grid gap-3 rounded-xl border border-white/8 bg-void/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Kategori">
                  <Select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="h-9 text-xs">
                    <option value="">Semua kategori</option>
                    {ALL_CATEGORIES.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Metode">
                  <Select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); setPage(1); }} className="h-9 text-xs">
                    <option value="">Semua metode</option>
                    {PAYMENT_METHODS.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Dari tanggal">
                  <Input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} className="h-9 text-xs" />
                </Field>
                <Field label="Sampai tanggal">
                  <Input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} className="h-9 text-xs" />
                </Field>
              </div>
              <div className="mt-2 flex justify-end">
                <Button variant="ghost" size="sm" onClick={resetFilters} icon={<X className="h-3.5 w-3.5" />}>
                  Reset semua filter
                </Button>
              </div>
            </motion.div>
          ) : null}

          {selected.size > 0 ? (
            <div className="flex items-center justify-between rounded-xl border border-crimson/20 bg-crimson/[0.06] px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-crimson">
                {selected.size} transaksi dipilih
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Batal
                </Button>
                <Button variant="danger" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setBulkConfirm(true)}>
                  Hapus terpilih
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-16" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => void refetch()} />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada transaksi yang cocok"
            description="Ubah filter, bersihkan pencarian, atau catat transaksi baru untuk mengisi ledger."
            action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Catat transaksi</Button>}
          />
        </Card>
      ) : (
        <>
          <Card padded={false} className={cn("overflow-hidden transition-opacity", isFetching && "opacity-70")}>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/8 bg-white/[0.02]">
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        className="h-3.5 w-3.5 rounded border-white/20 bg-void accent-teal"
                        aria-label="Pilih semua transaksi di halaman ini"
                      />
                    </th>
                    {["Tanggal", "Transaksi", "Kategori", "Metode", "Sumber", "Nominal", ""].map((header) => (
                      <th key={header} className="px-3 py-2.5 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-500">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((transaction, index) => {
                    const checked = selected.has(transaction.id);
                    return (
                      <motion.tr
                        key={transaction.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: index * 0.018 }}
                        className={cn(
                          "group border-b border-white/[0.04] transition-colors hover:bg-white/[0.025]",
                          checked && "bg-teal/[0.035]",
                        )}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(transaction.id)}
                            className="h-3.5 w-3.5 rounded border-white/20 bg-void accent-teal"
                            aria-label={`Pilih ${transaction.title}`}
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <p className="font-mono text-[10px] text-slate-300">{formatDate(transaction.transaction_date)}</p>
                          <p className="font-mono text-[9px] text-slate-600">
                            {new Date(transaction.transaction_date).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </td>
                        <td className="max-w-[260px] px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/8 bg-white/[0.03] text-[11px]">
                              {CATEGORY_ICONS[transaction.category] ?? "•"}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-medium text-slate-100">{transaction.title}</p>
                                {transaction.is_anomaly ? (
                                  <span title={transaction.anomaly_reason ?? "Anomaly"}>
                                    <ShieldAlert className="h-3 w-3 shrink-0 text-crimson" />
                                  </span>
                                ) : null}
                              </div>
                              {transaction.notes ? <p className="truncate text-[9px] text-slate-600">{transaction.notes}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="chip whitespace-nowrap">{transaction.category}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[11px] text-slate-400">{transaction.payment_method}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <Badge tone={transaction.source === "ai_chat" ? "violet" : transaction.source === "recurring" ? "amber" : transaction.source === "payment" ? "teal" : "slate"}>
                            {SOURCE_LABELS[transaction.source] ?? transaction.source}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <p className={cn("kpi-value text-xs font-semibold", transaction.type === "income" ? "text-emerald" : "text-slate-100")}>
                            {transaction.type === "income" ? "+" : "−"} {formatCurrency(transaction.amount)}
                          </p>
                          {transaction.is_anomaly ? (
                            <p className="font-mono text-[8px] text-crimson">score {(transaction.anomaly_score * 100).toFixed(0)}</p>
                          ) : (
                            <p className="font-mono text-[8px] text-slate-600">ML {(transaction.ml_confidence * 100).toFixed(0)}%</p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                            {transaction.is_anomaly && !transaction.is_reviewed ? (
                              <button
                                type="button"
                                onClick={() => void handleDismissAnomaly(transaction)}
                                disabled={dismissing === transaction.id}
                                className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:bg-emerald/10 hover:text-emerald"
                                title="Tandai review"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(transaction);
                                setFormOpen(true);
                                sfx.play("click");
                              }}
                              className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:bg-teal/10 hover:text-teal"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(transaction)}
                              className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:bg-crimson/10 hover:text-crimson"
                              title="Hapus"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-white/[0.04] lg:hidden">
              {data.items.map((transaction, index) => (
                <motion.div
                  key={transaction.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className={cn("p-3.5", selected.has(transaction.id) && "bg-teal/[0.035]")}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(transaction.id)}
                      onChange={() => toggleOne(transaction.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-white/20 bg-void accent-teal"
                      aria-label={`Pilih ${transaction.title}`}
                    />
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/[0.03] text-sm">
                      {CATEGORY_ICONS[transaction.category] ?? "•"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-100">{transaction.title}</p>
                            {transaction.is_anomaly ? <ShieldAlert className="h-3 w-3 shrink-0 text-crimson" /> : null}
                          </div>
                          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-slate-500">
                            {transaction.category} · {transaction.payment_method}
                          </p>
                        </div>
                        <p className={cn("kpi-value shrink-0 text-xs font-semibold", transaction.type === "income" ? "text-emerald" : "text-slate-100")}>
                          {transaction.type === "income" ? "+" : "−"} {formatCurrency(transaction.amount)}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono text-[9px] text-slate-600">{formatDateTime(transaction.transaction_date)}</span>
                        <div className="flex gap-1">
                          {transaction.is_anomaly && !transaction.is_reviewed ? (
                            <button
                              type="button"
                              onClick={() => void handleDismissAnomaly(transaction)}
                              className="chip border-crimson/25 text-crimson"
                            >
                              Review
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(transaction);
                              setFormOpen(true);
                            }}
                            className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-teal"
                            aria-label="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(transaction)}
                            className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-crimson"
                            aria-label="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </Card>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
              Halaman {data.page} / {Math.max(data.pages, 1)} · {formatNumber(data.total_count)} records
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                icon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                Prev
              </Button>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(5, Math.max(1, data.pages)) }).map((_, index) => {
                  const total = Math.max(1, data.pages);
                  let pageNumber = page - 2 + index;
                  if (total <= 5) pageNumber = index + 1;
                  else if (page <= 3) pageNumber = index + 1;
                  else if (page >= total - 2) pageNumber = total - 4 + index;
                  if (pageNumber < 1 || pageNumber > total) return null;
                  return (
                    <button
                      key={pageNumber}
                      type="button"
                      onClick={() => setPage(pageNumber)}
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg font-mono text-[10px] transition-colors",
                        pageNumber === page ? "bg-teal/15 text-teal ring-1 ring-teal/30" : "text-slate-500 hover:bg-white/5",
                      )}
                    >
                      {pageNumber}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= data.pages}
                onClick={() => setPage((value) => value + 1)}
                trailingIcon={<ChevronRight className="h-3.5 w-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/5 bg-white/[0.015] px-4 py-3">
        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
          <Sparkles className="h-3 w-3 text-teal" /> ML categorizer aktif
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
          <ArrowDownUp className="h-3 w-3 text-violet" /> Bulk delete {selected.size || 0} selected
        </span>
        <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.14em] text-slate-700 sm:block">
          {formatCurrency(data?.filtered_net ?? 0)} net filtered
        </span>
      </div>
    </div>
  );
}
