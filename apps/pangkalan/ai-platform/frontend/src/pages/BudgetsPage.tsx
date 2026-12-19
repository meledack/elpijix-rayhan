import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, BellRing, ChevronRight, Pencil, Plus, ShieldCheck, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Feedback";
import { Field, Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { useBudgetMutations, useBudgets } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { CATEGORY_COLORS, CATEGORY_ICONS, EXPENSE_CATEGORIES } from "@/lib/constants";
import { cn, formatCurrency, formatPercent, parseAmountInput, amountInputValue, safeNumber } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { BudgetInput, CategoryBudget } from "@/lib/types";

const STATUS_META = {
  safe: { label: "Aman", tone: "text-emerald", bar: "bg-emerald", ring: "#10B981" },
  warning: { label: "Waspada", tone: "text-amber", bar: "bg-amber", ring: "#F59E0B" },
  exceeded: { label: "Terlampaui", tone: "text-crimson", bar: "bg-crimson", ring: "#FF3B6B" },
};

interface BudgetFormState {
  category: string;
  monthly_limit: string;
  alert_threshold_pct: number;
}

const EMPTY_FORM: BudgetFormState = { category: "", monthly_limit: "", alert_threshold_pct: 80 };

export function BudgetsPage() {
  const { data, isLoading, error, refetch } = useBudgets();
  const { create, update, remove } = useBudgetMutations();
  const toast = useUiStore((state) => state.pushToast);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryBudget | null>(null);
  const [form, setForm] = useState<BudgetFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryBudget | null>(null);

  const budgets = data ?? [];
  const totals = useMemo(() => {
    const limit = budgets.reduce((sum, budget) => sum + budget.monthly_limit, 0);
    const spent = budgets.reduce((sum, budget) => sum + budget.spent_amount, 0);
    const exceeded = budgets.filter((budget) => budget.status_level === "exceeded").length;
    const warning = budgets.filter((budget) => budget.status_level === "warning").length;
    return { limit, spent, exceeded, warning, usage: limit > 0 ? (spent / limit) * 100 : 0 };
  }, [budgets]);

  const availableCategories = EXPENSE_CATEGORIES.filter(
    (category) => !budgets.some((budget) => budget.category === category && budget.id !== editing?.id),
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, category: availableCategories[0] ?? "" });
    setFormError(null);
    setFormOpen(true);
    sfx.play("click");
  };

  const openEdit = (budget: CategoryBudget) => {
    setEditing(budget);
    setForm({
      category: budget.category,
      monthly_limit: amountInputValue(budget.monthly_limit),
      alert_threshold_pct: budget.alert_threshold_pct,
    });
    setFormError(null);
    setFormOpen(true);
    sfx.play("click");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const limit = parseAmountInput(form.monthly_limit);
    if (!form.category) {
      setFormError("Pilih kategori budget.");
      return;
    }
    if (limit <= 0) {
      setFormError("Limit bulanan harus lebih besar dari nol.");
      return;
    }
    const payload: BudgetInput = {
      category: form.category,
      monthly_limit: limit,
      alert_threshold_pct: form.alert_threshold_pct,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload });
        toast({ tone: "success", title: "Budget diperbarui", description: `${form.category} · ${formatCurrency(limit)}` });
      } else {
        await create.mutateAsync(payload);
        toast({ tone: "success", title: "Budget dibuat", description: `${form.category} · ${formatCurrency(limit)}` });
      }
      sfx.play("success");
      setFormOpen(false);
    } catch (submitError) {
      setFormError(extractErrorMessage(submitError));
      sfx.play("error");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast({ tone: "success", title: "Budget dihapus", description: deleteTarget.category });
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-52" />)}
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
        title={editing ? "Edit budget kategori" : "Buat budget kategori"}
        description="Budget dipakai LISA dan dashboard untuk memberi peringatan otomatis."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button size="sm" type="submit" form="budget-form" loading={create.isPending || update.isPending}>
              {editing ? "Simpan" : "Buat budget"}
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={submit} className="space-y-4 pb-2">
          <Field label="Kategori pengeluaran">
            <Select
              value={form.category}
              onChange={(event) => setForm((state) => ({ ...state, category: event.target.value }))}
              disabled={Boolean(editing)}
            >
              <option value="">Pilih kategori</option>
              {(editing ? EXPENSE_CATEGORIES : availableCategories).map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Limit bulanan (Rp)">
            <Input
              inputMode="numeric"
              value={form.monthly_limit}
              onChange={(event) => setForm((state) => ({ ...state, monthly_limit: amountInputValue(parseAmountInput(event.target.value)) }))}
              placeholder="0"
            />
          </Field>
          <Field label="Ambang peringatan" hint={`${form.alert_threshold_pct}% dari limit`}>
            <input
              type="range"
              min={50}
              max={100}
              step={5}
              value={form.alert_threshold_pct}
              onChange={(event) => setForm((state) => ({ ...state, alert_threshold_pct: safeNumber(event.target.value, 80) }))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-teal"
            />
            <div className="mt-2 flex justify-between font-mono text-[9px] text-slate-600">
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>
          </Field>
          {formError ? <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-xs text-crimson">{formError}</div> : null}
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus budget?"
        description={deleteTarget ? `Budget ${deleteTarget.category} akan dihapus dari guardrails.` : undefined}
        loading={remove.isPending}
      />

      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Card padded={false} className="relative overflow-hidden p-5" accent="teal">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-teal/10 blur-3xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Wallet className="h-4 w-4 text-teal" />
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-teal/80">Guardrail matrix · current month</span>
              </div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">Total limit</p>
              <p className="kpi-value mt-1 text-2xl font-bold text-white">{formatCurrency(totals.limit)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="chip text-emerald">{formatCurrency(totals.spent)} terpakai</span>
                <span className="chip text-slate-400">{formatCurrency(Math.max(0, totals.limit - totals.spent))} sisa</span>
              </div>
            </div>
            <ProgressRing progress={totals.usage} size={124} stroke={9} color={totals.usage > 90 ? "#FF3B6B" : totals.usage > 70 ? "#F59E0B" : "#00F5D4"}>
              <span className="kpi-value text-2xl font-bold text-white">{Math.round(totals.usage)}%</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">utilized</span>
            </ProgressRing>
          </div>
          <div className="relative mt-4 flex items-center justify-between border-t border-white/5 pt-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">{budgets.length} kategori aktif</span>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Budget baru</Button>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          {[
            { label: "Aman", value: budgets.filter((b) => b.status_level === "safe").length, tone: "text-emerald", bar: "bg-emerald" },
            { label: "Waspada", value: totals.warning, tone: "text-amber", bar: "bg-amber" },
            { label: "Terlampaui", value: totals.exceeded, tone: "text-crimson", bar: "bg-crimson" },
            { label: "Kategori", value: budgets.length, tone: "text-teal", bar: "bg-teal" },
          ].map((item) => (
            <div key={item.label} className="glass-soft flex flex-col justify-between rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className={`h-2 w-2 rounded-full ${item.bar}`} />
                <ChevronRight className="h-3.5 w-3.5 text-slate-700" />
              </div>
              <p className={`kpi-value mt-4 text-2xl font-bold ${item.tone}`}>{item.value}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      {budgets.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada budget kategori"
            description="Buat guardrail untuk kategori yang paling sering bocor, atau minta LISA membuatkannya lewat chat."
            icon={<ShieldCheck className="h-6 w-6 text-teal" />}
            action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Buat budget pertama</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {budgets.map((budget, index) => {
            const meta = STATUS_META[budget.status_level];
            const over = budget.spent_amount > budget.monthly_limit;
            return (
              <motion.div
                key={budget.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.045, duration: 0.45 }}
              >
                <Card padded={false} className="group h-full p-4 sm:p-5" hover>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl border text-base"
                        style={{
                          borderColor: `${CATEGORY_COLORS[budget.category] ?? "#64748B"}33`,
                          background: `${CATEGORY_COLORS[budget.category] ?? "#64748B"}14`,
                        }}
                      >
                        {CATEGORY_ICONS[budget.category] ?? "•"}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-100">{budget.category}</p>
                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">limit {formatCurrency(budget.monthly_limit)}</p>
                      </div>
                    </div>
                    <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => openEdit(budget)}
                        className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-teal"
                        aria-label="Edit budget"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(budget)}
                        className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-crimson"
                        aria-label="Hapus budget"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-end justify-between">
                    <div>
                      <p className="kpi-value text-xl font-bold text-white">{formatCurrency(budget.spent_amount)}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-slate-500">dari {formatCurrency(budget.monthly_limit)}</p>
                    </div>
                    <span className={cn("font-mono text-[10px] font-semibold", meta.tone)}>{budget.usage_percentage.toFixed(0)}%</span>
                  </div>

                  <div className="relative mt-2.5 h-2 overflow-hidden rounded-full bg-white/8">
                    <motion.div
                      className={cn("h-full rounded-full", meta.bar)}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, budget.usage_percentage)}%` }}
                      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <span
                      className="absolute top-0 h-full w-px bg-white/40"
                      style={{ left: `${budget.alert_threshold_pct}%` }}
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <span className={cn("inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em]", meta.tone)}>
                      {budget.status_level === "exceeded" ? <AlertTriangle className="h-3 w-3" /> : <BellRing className="h-3 w-3" />}
                      {meta.label} · alert {budget.alert_threshold_pct}%
                    </span>
                    <span className={cn("font-mono text-[9px]", over ? "text-crimson" : "text-slate-500")}>
                      {over ? `${formatCurrency(budget.spent_amount - budget.monthly_limit)} over` : `${formatCurrency(budget.remaining_amount)} sisa`}
                    </span>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet/20 bg-violet/10">
            <BellRing className="h-4 w-4 text-violet-300" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-200">Alert threshold aktif di semua budget</p>
            <p className="text-[10px] text-slate-500">Dashboard dan LISA akan memperingatkan sebelum limit terlampaui.</p>
          </div>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
          {formatPercent(totals.usage)} utilized · {totals.warning + totals.exceeded} perlu perhatian
        </span>
      </Card>
    </div>
  );
}
