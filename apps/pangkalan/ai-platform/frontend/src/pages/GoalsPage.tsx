import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Flag,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { useGoalMutations, useGoals } from "@/hooks/queries";
import { extractErrorMessage } from "@/lib/client";
import { cn, amountInputValue, formatCurrency, formatDate, formatNumber, formatPercent, parseAmountInput } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import type { SavingsGoal, SavingsGoalInput } from "@/lib/types";

const ACCENTS = [
  { value: "#00F5D4", label: "Teal" },
  { value: "#8B5CF6", label: "Violet" },
  { value: "#38BDF8", label: "Sky" },
  { value: "#FF3B6B", label: "Crimson" },
  { value: "#10B981", label: "Emerald" },
  { value: "#F59E0B", label: "Amber" },
];

const ICONS = ["🎯", "💻", "🏠", "🛵", "✈️", "🎓", "💍", "📱", "🏔️", "🐣"];

interface GoalFormState {
  title: string;
  target_amount: string;
  current_amount: string;
  deadline: string;
  accent_color: string;
  icon: string;
}

const EMPTY_FORM: GoalFormState = {
  title: "",
  target_amount: "",
  current_amount: "",
  deadline: "",
  accent_color: "#00F5D4",
  icon: "🎯",
};

function daysLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  return Math.ceil(diff / 86_400_000);
}

export function GoalsPage() {
  const { data, isLoading, error, refetch } = useGoals();
  const { create, update, remove, mutate } = useGoalMutations();
  const toast = useUiStore((state) => state.pushToast);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [form, setForm] = useState<GoalFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);
  const [actionTarget, setActionTarget] = useState<SavingsGoal | null>(null);
  const [actionType, setActionType] = useState<"deposit" | "withdraw">("deposit");
  const [actionAmount, setActionAmount] = useState("");
  const [actionNotes, setActionNotes] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const goals = data ?? [];
  const totals = useMemo(() => {
    const target = goals.reduce((sum, goal) => sum + goal.target_amount, 0);
    const saved = goals.reduce((sum, goal) => sum + goal.current_amount, 0);
    const completed = goals.filter((goal) => goal.is_completed).length;
    return { target, saved, completed, progress: target > 0 ? (saved / target) * 100 : 0 };
  }, [goals]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
    sfx.play("click");
  };

  const openEdit = (goal: SavingsGoal) => {
    setEditing(goal);
    setForm({
      title: goal.title,
      target_amount: amountInputValue(goal.target_amount),
      current_amount: amountInputValue(goal.current_amount),
      deadline: goal.deadline ? goal.deadline.slice(0, 10) : "",
      accent_color: goal.accent_color || "#00F5D4",
      icon: goal.icon || "🎯",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const target = parseAmountInput(form.target_amount);
    const current = parseAmountInput(form.current_amount);
    if (form.title.trim().length < 2) {
      setFormError("Nama target minimal 2 karakter.");
      return;
    }
    if (target <= 0) {
      setFormError("Target nominal harus lebih besar dari nol.");
      return;
    }
    if (current > target) {
      setFormError("Nominal terkumpul tidak boleh melebihi target.");
      return;
    }
    const payload: SavingsGoalInput = {
      title: form.title.trim(),
      target_amount: target,
      current_amount: current,
      deadline: form.deadline || null,
      accent_color: form.accent_color,
      icon: form.icon,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload });
        toast({ tone: "success", title: "Target diperbarui", description: form.title });
      } else {
        await create.mutateAsync(payload);
        toast({ tone: "success", title: "Target dibuat", description: `${form.title} · ${formatCurrency(target)}` });
      }
      sfx.play("success");
      setFormOpen(false);
    } catch (submitError) {
      setFormError(extractErrorMessage(submitError));
      sfx.play("error");
    }
  };

  const openAction = (goal: SavingsGoal, kind: "deposit" | "withdraw") => {
    setActionTarget(goal);
    setActionType(kind);
    setActionAmount("");
    setActionNotes("");
    setActionError(null);
    sfx.play("click");
  };

  const submitAction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actionTarget) return;
    const amount = parseAmountInput(actionAmount);
    setActionError(null);
    if (amount <= 0) {
      setActionError("Nominal harus lebih besar dari nol.");
      return;
    }
    if (actionType === "withdraw" && amount > actionTarget.current_amount) {
      setActionError("Penarikan melebihi saldo target.");
      return;
    }
    try {
      await mutate.mutateAsync({
        id: actionTarget.id,
        action: actionType,
        amount,
        notes: actionNotes.trim() || null,
      });
      sfx.play(actionType === "deposit" ? "deposit" : "withdraw");
      toast({
        tone: "success",
        title: actionType === "deposit" ? "Dana ditambahkan" : "Dana ditarik",
        description: `${formatCurrency(amount)} · ${actionTarget.title}`,
      });
      setActionTarget(null);
    } catch (actionFailure) {
      setActionError(extractErrorMessage(actionFailure));
      sfx.play("error");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast({ tone: "success", title: "Target dihapus", description: deleteTarget.title });
      setDeleteTarget(null);
      sfx.play("success");
    } catch (deleteError) {
      toast({ tone: "error", title: "Gagal menghapus", description: extractErrorMessage(deleteError) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-64" />)}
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
        title={editing ? "Edit target tabungan" : "Target tabungan baru"}
        description="Target digunakan LISA untuk simulasi what-if dan proyeksi percepatan."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button size="sm" type="submit" form="goal-form" loading={create.isPending || update.isPending}>
              {editing ? "Simpan target" : "Buat target"}
            </Button>
          </>
        }
      >
        <form id="goal-form" onSubmit={submit} className="space-y-4 pb-2">
          <Field label="Nama target">
            <Input
              value={form.title}
              onChange={(event) => setForm((state) => ({ ...state, title: event.target.value }))}
              placeholder="MacBook Pro M5"
              leading={<Target className="h-4 w-4" />}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target nominal (Rp)">
              <Input
                inputMode="numeric"
                value={form.target_amount}
                onChange={(event) => setForm((state) => ({ ...state, target_amount: amountInputValue(parseAmountInput(event.target.value)) }))}
                placeholder="0"
              />
            </Field>
            <Field label="Sudah terkumpul (Rp)">
              <Input
                inputMode="numeric"
                value={form.current_amount}
                onChange={(event) => setForm((state) => ({ ...state, current_amount: amountInputValue(parseAmountInput(event.target.value)) }))}
                placeholder="0"
              />
            </Field>
          </div>
          <Field label="Deadline" hint="opsional">
            <Input
              type="date"
              value={form.deadline}
              onChange={(event) => setForm((state) => ({ ...state, deadline: event.target.value }))}
              leading={<CalendarClock className="h-4 w-4" />}
            />
          </Field>
          <Field label="Ikon">
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setForm((state) => ({ ...state, icon }))}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-lg border text-base transition-colors",
                    form.icon === icon ? "border-teal/50 bg-teal/10" : "border-white/8 bg-white/[0.02] hover:border-white/20",
                  )}
                >
                  {icon}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Warna aksen">
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.value}
                  type="button"
                  onClick={() => setForm((state) => ({ ...state, accent_color: accent.value }))}
                  className={cn(
                    "flex h-9 items-center gap-2 rounded-lg border px-2.5 text-[10px] font-medium transition-colors",
                    form.accent_color === accent.value ? "border-white/25 bg-white/10 text-white" : "border-white/8 text-slate-400 hover:border-white/20",
                  )}
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: accent.value }} />
                  {accent.label}
                </button>
              ))}
            </div>
          </Field>
          {formError ? <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-xs text-crimson">{formError}</div> : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={actionType === "deposit" ? "Tambah dana target" : "Tarik dana target"}
        description={actionTarget ? `${actionTarget.title} · saldo saat ini ${formatCurrency(actionTarget.current_amount)}` : undefined}
        accent={actionType === "deposit" ? "teal" : "crimson"}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setActionTarget(null)}>Batal</Button>
            <Button
              size="sm"
              type="submit"
              form="goal-action-form"
              loading={mutate.isPending}
              variant={actionType === "deposit" ? "primary" : "danger"}
            >
              {actionType === "deposit" ? "Simpan dana" : "Tarik dana"}
            </Button>
          </>
        }
      >
        <form id="goal-action-form" onSubmit={submitAction} className="space-y-4 pb-2">
          <Field label="Nominal (Rp)">
            <Input
              inputMode="numeric"
              value={actionAmount}
              onChange={(event) => setActionAmount(amountInputValue(parseAmountInput(event.target.value)))}
              placeholder="0"
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {[100_000, 250_000, 500_000, 1_000_000].map((value) => (
              <button key={value} type="button" onClick={() => setActionAmount(amountInputValue(value))} className="chip hover:text-teal">
                {formatNumber(value)}
              </button>
            ))}
          </div>
          <Field label="Catatan" hint="opsional">
            <Textarea rows={2} value={actionNotes} onChange={(event) => setActionNotes(event.target.value)} placeholder="Dari bonus proyek..." />
          </Field>
          {actionError ? <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-xs text-crimson">{actionError}</div> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus target?"
        description={deleteTarget ? `${deleteTarget.title} beserta riwayat progresnya akan dihapus.` : undefined}
        loading={remove.isPending}
      />

      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-br from-violet/[0.08] via-white/[0.02] to-transparent p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-violet/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Flag className="h-4 w-4 text-violet-300" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-violet/80">Goal engine · compound progress</span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {totals.saved > 0 ? `${formatCurrency(totals.saved)} sudah dikunci.` : "Mulai dari satu target."}
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              {goals.length} target aktif · {totals.completed} tercapai · total target {formatCurrency(totals.target)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Target baru</Button>
              <Button variant="secondary" size="sm" icon={<Sparkles className="h-4 w-4 text-teal" />} onClick={() => setActionTarget(goals[0] ?? null)} disabled={!goals.length}>
                Tambah dana cepat
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <ProgressRing progress={totals.progress} size={142} stroke={10}>
              <span className="kpi-value text-2xl font-bold text-white">{formatPercent(totals.progress, 0)}</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">all targets</span>
            </ProgressRing>
            <div className="space-y-3">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">Terkumpul</p>
                <p className="kpi-value text-sm font-semibold text-teal">{formatCurrency(totals.saved)}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">Sisa</p>
                <p className="kpi-value text-sm font-semibold text-slate-200">{formatCurrency(Math.max(0, totals.target - totals.saved))}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-500">Tercapai</p>
                <p className="kpi-value text-sm font-semibold text-violet-300">{totals.completed} / {goals.length}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada target tabungan"
            description="Buat target seperti dana darurat, laptop baru, atau liburan. LISA akan menghitung percepatannya."
            icon={<Trophy className="h-6 w-6 text-violet-300" />}
            action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>Buat target</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal, index) => {
            const left = daysLeft(goal.deadline);
            const accent = goal.accent_color || "#00F5D4";
            return (
              <motion.div
                key={goal.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05, duration: 0.5 }}
              >
                <Card padded={false} className="group relative h-full overflow-hidden p-5" hover>
                  <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-60 blur-3xl" style={{ background: `${accent}1f` }} />
                  <div className="relative">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-11 w-11 items-center justify-center rounded-2xl border text-xl"
                          style={{ borderColor: `${accent}33`, background: `${accent}14` }}
                        >
                          {goal.icon || "🎯"}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-slate-100">{goal.title}</p>
                          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                            {goal.is_completed ? "COMPLETED" : goal.deadline ? `deadline ${formatDate(goal.deadline)}` : "no deadline"}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button type="button" onClick={() => openEdit(goal)} className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-teal" aria-label="Edit target">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(goal)} className="touch-target flex items-center justify-center rounded-lg text-slate-500 hover:text-crimson" aria-label="Hapus target">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between">
                      <ProgressRing progress={goal.progress_percentage} size={104} stroke={8} color={accent}>
                        <span className="kpi-value text-lg font-bold text-white">{Math.round(goal.progress_percentage)}%</span>
                        <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-slate-500">funded</span>
                      </ProgressRing>
                      <div className="space-y-2 text-right">
                        <div>
                          <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">Terkumpul</p>
                          <p className="kpi-value text-sm font-semibold text-white">{formatCurrency(goal.current_amount)}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">Target</p>
                          <p className="kpi-value text-xs font-medium text-slate-300">{formatCurrency(goal.target_amount)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                        <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-500">ETA</p>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-200">
                          {goal.is_completed ? "Tercapai" : goal.estimated_days_to_completion ? `${goal.estimated_days_to_completion} hari` : "—"}
                        </p>
                      </div>
                      <div className={cn("rounded-lg border px-2.5 py-2", left !== null && left < 30 && !goal.is_completed ? "border-crimson/15 bg-crimson/5" : "border-white/5 bg-white/[0.02]")}>
                        <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-500">Deadline</p>
                        <p className={cn("mt-0.5 text-[11px] font-medium", left !== null && left < 30 && !goal.is_completed ? "text-crimson" : "text-slate-200")}>
                          {goal.is_completed ? <span className="inline-flex items-center gap-1 text-emerald"><CheckCircle2 className="h-3 w-3" /> done</span> : left === null ? "—" : left < 0 ? `${Math.abs(left)} hari lewat` : `${left} hari lagi`}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="secondary" className="flex-1" icon={<ArrowDownToLine className="h-3.5 w-3.5" />} onClick={() => openAction(goal, "deposit")}>
                        Deposit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="flex-1"
                        icon={<ArrowUpFromLine className="h-3.5 w-3.5" />}
                        onClick={() => openAction(goal, "withdraw")}
                        disabled={goal.current_amount <= 0}
                      >
                        Withdraw
                      </Button>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}

          <button
            type="button"
            onClick={openCreate}
            className="group flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/12 bg-white/[0.012] p-6 text-center transition-colors hover:border-teal/30 hover:bg-teal/[0.03]"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-slate-500 transition-colors group-hover:border-teal/30 group-hover:text-teal">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-sm font-medium text-slate-300">Tambah target baru</span>
            <span className="max-w-[180px] text-[11px] leading-relaxed text-slate-500">Target berikutnya bisa dimulai dengan nominal kecil.</span>
          </button>
        </div>
      )}

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal/20 bg-teal/10">
            <Sparkles className="h-4 w-4 text-teal" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-200">Simulasi what-if tersedia di ML Studio</p>
            <p className="text-[10px] text-slate-500">Lihat tanggal percepatan target jika kamu memangkas pengeluaran atau menambah income.</p>
          </div>
        </div>
        <Badge tone="teal"><Target className="h-3 w-3" /> {formatPercent(totals.progress)} funded</Badge>
      </Card>
    </div>
  );
}
