import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BrainCircuit, CalendarClock, Check, Loader2, Sparkles, Tag, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { mlApi } from "@/lib/api";
import { extractErrorMessage } from "@/lib/client";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { amountInputValue, fromDateInput, parseAmountInput, toDateInput } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useTransactionMutations } from "@/hooks/queries";
import { useUiStore } from "@/stores/uiStore";
import type { PredictCategoryResponse, Transaction, TransactionType } from "@/lib/types";

interface TransactionFormProps {
  open: boolean;
  onClose: () => void;
  initial?: Transaction | null;
  defaultType?: TransactionType;
  onSaved?: (transaction: Transaction) => void;
}

export function TransactionForm({ open, onClose, initial, defaultType = "expense", onSaved }: TransactionFormProps) {
  const { create, update } = useTransactionMutations();
  const toast = useUiStore((state) => state.pushToast);
  const [type, setType] = useState<TransactionType>(initial?.type ?? defaultType);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [amount, setAmount] = useState(initial ? amountInputValue(initial.amount) : "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [paymentMethod, setPaymentMethod] = useState(initial?.payment_method ?? "QRIS");
  const [date, setDate] = useState(toDateInput(initial?.transaction_date ?? new Date()));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [tags, setTags] = useState(initial?.tags ?? "");
  const [error, setError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<PredictCategoryResponse | null>(null);
  const [predicting, setPredicting] = useState(false);
  const categoryTouched = useRef(Boolean(initial?.category));
  const lastPredictedTitle = useRef("");

  useEffect(() => {
    if (!open) return;
    setType(initial?.type ?? defaultType);
    setTitle(initial?.title ?? "");
    setAmount(initial ? amountInputValue(initial.amount) : "");
    setCategory(initial?.category ?? "");
    setPaymentMethod(initial?.payment_method ?? "QRIS");
    setDate(toDateInput(initial?.transaction_date ?? new Date()));
    setNotes(initial?.notes ?? "");
    setTags(initial?.tags ?? "");
    setError(null);
    setPrediction(null);
    categoryTouched.current = Boolean(initial?.category);
    lastPredictedTitle.current = "";
  }, [defaultType, initial, open]);

  const categories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  useEffect(() => {
    if (!open) return;
    if (type !== (initial?.type ?? defaultType)) {
      setCategory("");
      categoryTouched.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  useEffect(() => {
    const trimmed = title.trim();
    if (!open || trimmed.length < 3) {
      setPrediction(null);
      return;
    }
    if (trimmed === lastPredictedTitle.current) return;
    const timer = window.setTimeout(async () => {
      setPredicting(true);
      try {
        const result = await mlApi.predictCategory(trimmed, type);
        lastPredictedTitle.current = trimmed;
        setPrediction(result);
        if (!categoryTouched.current && result.category) {
          setCategory(result.category);
        }
      } catch {
        setPrediction(null);
      } finally {
        setPredicting(false);
      }
    }, 720);
    return () => window.clearTimeout(timer);
  }, [title, type, open]);

  const parsedAmount = useMemo(() => parseAmountInput(amount), [amount]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (title.trim().length < 2) {
      setError("Judul transaksi minimal 2 karakter.");
      return;
    }
    if (parsedAmount <= 0) {
      setError("Nominal harus lebih besar dari nol.");
      return;
    }
    if (!category) {
      setError("Pilih kategori transaksi.");
      return;
    }
    const payload = {
      title: title.trim(),
      amount: parsedAmount,
      type,
      category,
      payment_method: paymentMethod,
      notes: notes.trim() || null,
      tags: tags.trim() || null,
      transaction_date: fromDateInput(date),
    };
    try {
      const saved = initial
        ? await update.mutateAsync({ id: initial.id, payload })
        : await create.mutateAsync(payload);
      sfx.play("success");
      toast({
        tone: "success",
        title: initial ? "Transaksi diperbarui" : "Transaksi tercatat",
        description: `${saved.title} · ${saved.category}`,
      });
      onSaved?.(saved);
      onClose();
    } catch (submitError) {
      sfx.play("error");
      setError(extractErrorMessage(submitError));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={initial ? "Edit transaksi" : "Catat transaksi"}
      description="Kategori diprediksi otomatis oleh model NLP saat kamu mengetik judul."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button
            size="sm"
            type="submit"
            form="transaction-form"
            loading={create.isPending || update.isPending}
            icon={<Check className="h-4 w-4" />}
          >
            {initial ? "Simpan perubahan" : "Simpan transaksi"}
          </Button>
        </>
      }
    >
      <form id="transaction-form" onSubmit={submit} className="space-y-4 pb-2">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/8 bg-void/40 p-1">
          {(["expense", "income"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setType(option);
                sfx.play("click");
              }}
              className={`relative h-9 rounded-lg text-xs font-semibold transition-colors ${
                type === option
                  ? option === "expense"
                    ? "bg-crimson/15 text-crimson"
                    : "bg-emerald/15 text-emerald"
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {option === "expense" ? "Pengeluaran" : "Pemasukan"}
            </button>
          ))}
        </div>

        <Field label="Judul transaksi">
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Contoh: Beli kopi Kenangan"
            leading={<Tag className="h-4 w-4" />}
            autoFocus
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nominal (Rp)">
            <Input
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(amountInputValue(parseAmountInput(event.target.value)))}
              placeholder="0"
              leading={<span className="font-mono text-xs">Rp</span>}
            />
          </Field>
          <Field label="Metode pembayaran">
            <Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Kategori"
          hint={predicting ? "Memprediksi..." : prediction ? `ML confidence ${(prediction.confidence * 100).toFixed(1)}%` : undefined}
        >
          <Select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              categoryTouched.current = true;
            }}
          >
            <option value="">Pilih kategori</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>

        <AnimatePresence>
          {prediction && prediction.top_3_candidates.length > 1 ? (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-violet/20 bg-violet/5 p-3"
            >
              <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-300">
                {predicting ? <Loader2 className="h-3 w-3 animate-spin" /> : <BrainCircuit className="h-3 w-3" />}
                SVM candidate ranking
              </div>
              <div className="flex flex-wrap gap-1.5">
                {prediction.top_3_candidates.map((candidate) => (
                  <button
                    key={candidate.category}
                    type="button"
                    onClick={() => {
                      setCategory(candidate.category);
                      categoryTouched.current = true;
                    }}
                    className="chip transition-colors hover:border-teal/40 hover:text-teal"
                  >
                    {candidate.category} · {(candidate.confidence * 100).toFixed(0)}%
                  </button>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Field label="Tanggal & waktu">
          <Input
            type="datetime-local"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            leading={<CalendarClock className="h-4 w-4" />}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Catatan" hint="opsional">
            <Textarea
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Detail tambahan..."
            />
          </Field>
          <Field label="Tags" hint="pisahkan koma">
            <Textarea
              rows={2}
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="kopi, pagi, rutin"
            />
          </Field>
        </div>

        {error ? (
          <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2.5 text-xs text-crimson">{error}</div>
        ) : null}

        <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[10px] text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-teal" />
          Transaksi baru langsung memicu re-scan anomali dan invalidasi cache dashboard.
        </div>
      </form>
    </Modal>
  );
}

export function QuickAmountChips({ onPick }: { onPick: (value: number) => void }) {
  const chips = [15000, 25000, 50000, 100000, 500000];
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((value) => (
        <button key={value} type="button" onClick={() => onPick(value)} className="chip hover:text-teal">
          Rp {value.toLocaleString("id-ID")}
        </button>
      ))}
    </div>
  );
}

export function LogoMark() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-abyss">
      <Wallet className="h-4 w-4 text-teal" />
    </span>
  );
}
