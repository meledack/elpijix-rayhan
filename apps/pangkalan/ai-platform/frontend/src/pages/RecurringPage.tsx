import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Toggle } from "@/components/ui/Toggle";
import { useRecurring, useRecurringMutations } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { ALL_CATEGORIES, CATEGORY_ICONS, PAYMENT_METHODS } from "@/lib/constants";
import { amountInputValue, cn, formatCurrency, formatDate, formatNumber, parseAmountInput } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { Frequency, RecurringInput, RecurringRule, TransactionType } from "@/lib/types";

const FREQUENCY_META: Record<Frequency, { label: string; days: number }> = {
  daily: { label: "Harian", days: 1 },
  weekly: { label: "Mingguan", days: 7 },
  monthly: { label: "Bulanan", days: 30 },
};

interface RecurringFormState {
  title: string;
  amount: string;
  type: TransactionType;
  category: string;
  payment_method: string;
  frequency: Frequency;
  next_run_date: string;
  notes: string;
  is_active: boolean;
}

function todayInput(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

const EMPTY_FORM: RecurringFormState = {
  title: "",
  amount: "",
  type: "expense",
  category: "Tagihan & Utilitas",
  payment_method: "SeaBank",
  frequency: "monthly",
  next_run_date: todayInput(),
  notes: "",
  is_active: true,
};

function nextRun(rule: RecurringRule): number {
  return new Date(rule.next_run_date).getTime() - Date.now();
}

export function RecurringPage() {
  const { data, isLoading, error, refetch } = useRecurring();
  const { create, update, remove, process } = useRecurringMutations();
  const toast = useUiStore((state) => state.pushToast);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [form, setForm] = useState<RecurringFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringRule | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const rules = data ?? [];
  const sorted = useMemo(() => [...rules].sort((a, b) => nextRun(a) - nextRun(b)), [rules]);
  const summary = useMemo(() => {
    const active = rules.filter((rule) => rule.is_active);
    const monthlyExpense = rules
      .filter((rule) => rule.is_active && rule.type === "expense")
      .reduce((total, rule) => {
        const multiplier = rule.frequency === "daily" ? 30 : rule.frequency === "weekly" ? 4.345 : 1;
        return total + rule.amount * multiplier;
      }, 0);
    const dueSoon = rules.filter((rule) => rule.is_active && nextRun(rule) <= 3 * 86_400_000 && nextRun(rule) >= -86_400_000);
    return { active: active.length, monthlyExpense, dueSoon };
  }, [rules]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, next_run_date: todayInput() });
    setFormError(null);
    setFormOpen(true);
    sfx.play("click");
  };

  const openEdit = (rule: RecurringRule) => {
    setEditing(rule);
    setForm({
      title: rule.title,
      amount: amountInputValue(rule.amount),
      type: rule.type,
      category: rule.category,
      payment_method: rule.payment_method,
      frequency: rule.frequency,
      next_run_date: rule.next_run_date.slice(0, 10),
      notes: rule.notes ?? "",
      is_active: rule.is_active,
    });
    setFormError(null);
    setFormOpen(true);
    sfx.play("click");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const amount = parseAmountInput(form.amount);
    if (form.title.trim().length < 2) {
      setFormError("Nama rule minimal 2 karakter.");
      return;
    }
    if (amount <= 0) {
      setFormError("Nominal harus lebih besar dari nol.");
      return;
    }
    const payload: RecurringInput = {
      title: form.title.trim(),
      amount,
      type: form.type,
      category: form.category,
      payment_method: form.payment_method,
      frequency: form.frequency,
      next_run_date: new Date(`${form.next_run_date}T09:00:00`).toISOString(),
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload });
        toast({ tone: "success", title: "Rule diperbarui", description: form.title });
      } else {
        await create.mutateAsync(payload);
        toast({ tone: "success", title: "Recurring rule dibuat", description: `${form.title} · ${FREQUENCY_META[form.frequency].label}` });
      }
      sfx.play("success");
      setFormOpen(false);
    } catch (submitError) {
      setFormError(extractErrorMessage(submitError));
      sfx.play("error");
    }
  };

  const toggleActive = async (rule: RecurringRule) => {
    setTogglingId(rule.id);
    try {
      await update.mutateAsync({ id: rule.id, payload: { is_active: !rule.is_active } });
      sfx.play("toggle");
      toast({
        tone: "info",
        title: rule.is_active ? "Rule dijeda" : "Rule diaktifkan",
        description: rule.title,
      });
    } catch (toggleError) {
      toast({ tone: "error", title: "Gagal mengubah status", description: extractErrorMessage(toggleError) });
    } finally {
      setTogglingId(null);
    }
  };

  const runNow = async () => {
    try {
      const result = await process.mutateAsync();
      sfx.play(result.processed > 0 ? "coin" : "click");
      toast({
        tone: result.processed > 0 ? "success" : "info",
        title: result.processed > 0 ? `${result.processed} transaksi dibuat` : "Tidak ada yang jatuh tempo",
        description: result.message,
      });
    } catch (processError) {
      toast({ tone: "error", title: "Proses gagal", description: extractErrorMessage(processError) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast({ tone: "success", title: "Rule dihapus", description: deleteTarget.title });
      setDeleteTarget(null);
      sfx.play("success");
    } catch (deleteError) {
      toast({ tone: "error", title: "Gagal menghapus", description: extractErrorMessage(deleteError) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-48" />)}
        </div>
      </div>
    );
  }
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-4">
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit recurring rule" : "Recurring rule baru"}
        description="Transaksi otomatis dibuat saat next run date terlewati."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button size="sm" type="submit" form="recurring-form" loading={create.isPending || update.isPending}>
              {editing ? "Simpan rule" : "Buat rule"}
            </Button>
          </>
        }
      >
        <form id="recurring-form" onSubmit={submit} className="space-y-4 pb-2">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/8 bg-void/40 p-1">
            {(["expense", "income"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setForm((state) => ({ ...state, type: option }))}
                className={cn(
                  "h-9 rounded-lg text-xs font-semibold transition-colors",
                  form.type === option
                    ? option === "expense"
                      ? "bg-crimson/15 text-crimson"
                      : "bg-emerald/15 text-emerald"
                    : "text-slate-500 hover:text-slate-300",
                )}
              >
                {option === "expense" ? "Pengeluaran" : "Pemasukan"}
              </button>
            ))}
          </div>
          <Field label="Nama rule">
            <Input
              value={form.title}
              onChange={(event) => setForm((state) => ({ ...state, title: event.target.value }))}
              placeholder="Spotify Premium"
              leading={<Repeat className="h-4 w-4" />}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nominal (Rp)">
              <Input
                inputMode="numeric"
                value={form.amount}
                onChange={(event) => setForm((state) => ({ ...state, amount: amountInputValue(parseAmountInput(event.target.value)) }))}
                placeholder="0"
              />
            </Field>
            <Field label="Frekuensi">
              <Select value={form.frequency} onChange={(event) => setForm((state) => ({ ...state, frequency: event.target.value as Frequency }))}>
                {(Object.keys(FREQUENCY_META) as Frequency[]).map((frequency) => (
                  <option key={frequency} value={frequency}>{FREQUENCY_META[frequency].label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kategori">
              <Select value={form.category} onChange={(event) => setForm((state) => ({ ...state, category: event.target.value }))}>
                {ALL_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </Select>
            </Field>
            <Field label="Metode">
              <Select value={form.payment_method} onChange={(event) => setForm((state) => ({ ...state, payment_method: event.target.value }))}>
                {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Next run date">
            <Input
              type="date"
              value={form.next_run_date}
              onChange={(event) => setForm((state) => ({ ...state, next_run_date: event.target.value }))}
              leading={<CalendarClock className="h-4 w-4" />}
            />
          </Field>
          <Field label="Catatan" hint="opsional">
            <Textarea rows={2} value={form.notes} onChange={(event) => setForm((state) => ({ ...state, notes: event.target.value }))} placeholder="Langganan musik keluarga..." />
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
            <div>
              <p className="text-xs font-medium text-slate-200">Aktifkan rule</p>
              <p className="text-[10px] text-slate-500">Rule nonaktif tidak akan membuat transaksi.</p>
            </div>
            <Toggle checked={form.is_active} onChange={(checked) => setForm((state) => ({ ...state, is_active: checked }))} label="Aktif" />
          </div>
          {formError ? <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-xs text-crimson">{formError}</div> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus recurring rule?"
        description={deleteTarget ? `${deleteTarget.title} tidak akan membuat transaksi otomatis lagi.` : undefined}
        loading={remove.isPending}
      />

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card padded={false} className="relative overflow-hidden p-5" accent="amber">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-amber/10 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Repeat className="h-4 w-4 text-amber" />
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-amber/80">Automation engine · recurring</span>
              </div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">Estimasi beban bulanan</p>
              <p className="kpi-value mt-1 text-2xl font-bold text-white">{formatCurrency(summary.monthlyExpense)}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {summary.active} rule aktif · {rules.length - summary.active} dijeda · {summary.dueSoon.length} jatuh tempo ≤ 3 hari
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={process.isPending} onClick={runNow}>
                Run now
              </Button>
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Rule baru</Button>
            </div>
          </div>
          {summary.dueSoon.length > 0 ? (
            <div className="relative mt-4 flex items-center gap-2 rounded-xl border border-amber/20 bg-amber/5 px-3 py-2 text-[10px] text-amber">
              <Clock className="h-3.5 w-3.5" />
              {summary.dueSoon.map((rule) => rule.title).join(", ")} akan diproses pada startup berikutnya.
            </div>
          ) : null}
        </Card>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Aktif", value: summary.active, icon: Play, tone: "text-emerald" },
            { label: "Dijeda", value: rules.length - summary.active, icon: Pause, tone: "text-slate-400" },
            { label: "Jatuh tempo", value: summary.dueSoon.length, icon: Zap, tone: "text-amber" },
          ].map((item) => (
            <div key={item.label} className="glass-soft flex flex-col justify-between rounded-2xl p-3">
              <item.icon className={cn("h-4 w-4", item.tone)} />
              <div>
                <p className={cn("kpi-value mt-3 text-xl font-bold", item.tone)}>{item.value}</p>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-500">{item.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {rules.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada recurring rule"
            description="Tambahkan langganan, cicilan, atau gaji bulanan agar tercatat otomatis setiap jatuh tempo."
            icon={<CalendarDays className="h-6 w-6 text-amber" />}
            action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Buat rule</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((rule, index) => {
            const days = Math.ceil(nextRun(rule) / 86_400_000);
            const due = days <= 0;
            return (
              <motion.div
                key={rule.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <Card padded={false} className={cn("group h-full p-4", !rule.is_active && "opacity-60")}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl border text-base", due && rule.is_active ? "border-amber/25 bg-amber/10" : "border-white/8 bg-white/[0.03]")}>
                        {CATEGORY_ICONS[rule.category] ?? "🔁"}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">{rule.title}</p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                          {FREQUENCY_META[rule.frequency].label} · {rule.payment_method}
                        </p>
                      </div>
                    </div>
                    <Toggle
                      checked={rule.is_active}
                      onChange={() => void toggleActive(rule)}
                      disabled={togglingId === rule.id}
                      label={`Aktifkan ${rule.title}`}
                    />
                  </div>

                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className={cn("kpi-value text-lg font-bold", rule.type === "income" ? "text-emerald" : "text-slate-100")}>
                        {rule.type === "income" ? "+" : "−"} {formatCurrency(rule.amount)}
                      </p>
                      <p className="mt-0.5 text-[9px] text-slate-500">{rule.category}</p>
                    </div>
                    <Badge tone={!rule.is_active ? "slate" : due ? "amber" : "teal"}>
                      {!rule.is_active ? "paused" : due ? "due" : `in ${days}d`}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5">
                    <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-slate-500">
                      <CalendarClock className="h-3 w-3" /> Next {formatDate(rule.next_run_date)}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(rule)}
                        className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-teal"
                        aria-label="Edit rule"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rule)}
                        className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-crimson"
                        aria-label="Hapus rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {rule.notes ? <p className="mt-2 line-clamp-2 text-[10px] text-slate-500">{rule.notes}</p> : null}
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-4 w-4 text-emerald" />
          <p className="text-[11px] text-slate-400">
            Proses otomatis dijalankan saat backend startup, dan dapat dipicu manual kapan saja.
          </p>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
          {formatNumber(rules.length)} rules · {formatCurrency(summary.monthlyExpense)}/bulan
        </span>
      </Card>
    </div>
  );
}
