import { useQuery } from "@tanstack/react-query";
import gsap from "gsap";
import { CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, downloadCsv } from "../../lib/api";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { useAuthStore } from "../../stores/authStore";
import type { Transaction, TransactionInput, TransactionPage } from "../../types";
import type { V12PageProps } from "../../pages/v12/pageProps";
import {
  buildNovaWallet,
  formatNumberId,
  formatRupiah,
  formatWalletTxTime,
  type NovaWalletData,
  type NovaWalletQuota,
  type NovaWalletTx,
} from "../v12Data";
import { BalanceActionCard } from "../components/wallet/BalanceActionCard";
import { VirtualWalletCard } from "../components/wallet/VirtualWalletCard";
import { WalletActionModal } from "../components/wallet/WalletActionModal";
import { WalletTransactionsPanel } from "../components/wallet/WalletTransactionsPanel";
import type {
  WalletActionKind,
  WalletLimits,
  WalletModalState,
  WalletQuickAction,
  WalletReceivePayload,
  WalletTransferPayload,
} from "../components/wallet/types";

const WALLET_LIMITS_KEY = "v12_wallet_limits";
const DEFAULT_LIMITS: WalletLimits = { dailyLimit: 5_000_000, subsidyQuota: 0 };

function readLimits(): WalletLimits {
  if (typeof window === "undefined") return { ...DEFAULT_LIMITS };
  try {
    const raw = window.localStorage.getItem(WALLET_LIMITS_KEY);
    if (!raw) return { ...DEFAULT_LIMITS };
    const parsed = JSON.parse(raw) as Partial<WalletLimits>;
    const dailyLimit = Number(parsed.dailyLimit);
    const subsidyQuota = Number(parsed.subsidyQuota);
    return {
      dailyLimit:
        Number.isFinite(dailyLimit) && dailyLimit >= 10_000
          ? Math.round(dailyLimit)
          : DEFAULT_LIMITS.dailyLimit,
      subsidyQuota:
        Number.isFinite(subsidyQuota) && subsidyQuota >= 0
          ? Math.round(subsidyQuota)
          : DEFAULT_LIMITS.subsidyQuota,
    };
  } catch {
    return { ...DEFAULT_LIMITS };
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through ke textarea legacy */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadLocalCsv(rows: NovaWalletTx[]): void {
  const header = ["Tanggal", "Judul", "Tipe", "Nominal", "Metode", "Referensi"];
  const lines = rows.map((tx) =>
    [
      tx.time,
      tx.title,
      tx.type === "income" ? "Pemasukan" : "Pengeluaran",
      tx.amount,
      tx.paymentMethod,
      tx.reference,
    ]
      .map(csvCell)
      .join(";"),
  );
  const blob = new Blob([`\uFEFF${[header.join(";"), ...lines].join("\r\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "mutasi-elpijix.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * WalletPage — NOVA-V12 `Portefeuille`.
 * Split 5:7: kartu virtual + saldo/aksi di kiri, ledger 9 baris di kanan.
 * Data live `GET /api/dashboard/overview` + `GET /api/transactions?page_size=9`;
 * tanpa data, kartu & ledger menampilkan keadaan kosong yang jujur. Aksi
 * Kirim/Terima/Lainnya memperbarui saldo & ledger lokal lalu disinkronkan ke
 * FastAPI saat online.
 */
export function WalletPage({ search, revealVersion, onSearchChange }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const authUser = useAuthStore((state) => state.user);
  const transactionsQuery = useQuery<TransactionPage>({
    queryKey: ["wallet-transactions"],
    queryFn: async () => {
      const response = await api.get<TransactionPage>("/api/transactions", {
        params: { page_size: 9 },
      });
      return response.data;
    },
    staleTime: 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });

  const data = useMemo<NovaWalletData>(
    () => buildNovaWallet(dashboard.data, transactionsQuery.data, authUser),
    [authUser, dashboard.data, transactionsQuery.data],
  );

  const [mutationDelta, setMutationDelta] = useState(0);
  const [localRows, setLocalRows] = useState<NovaWalletTx[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [modal, setModal] = useState<WalletModalState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [limits, setLimits] = useState<WalletLimits>(readLimits);

  const toastRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const balance = Math.max(0, data.balance + mutationDelta);

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const merged: NovaWalletTx[] = [];
    for (const tx of [...localRows, ...data.transactions]) {
      if (seen.has(tx.id)) continue;
      seen.add(tx.id);
      merged.push(tx);
      if (merged.length >= 9) break;
    }
    return merged;
  }, [data.transactions, localRows]);

  const quota = useMemo<NovaWalletQuota>(() => {
    if (data.role !== "warga") {
      return { applicable: false, used: 0, total: 0, remaining: 0, percent: 0 };
    }
    const total = limits.subsidyQuota > 0 ? limits.subsidyQuota : data.quota.total;
    const safeTotal = Math.max(0, total);
    const used = safeTotal > 0 ? Math.max(0, Math.min(data.quota.used, safeTotal)) : 0;
    return {
      applicable: safeTotal > 0,
      used,
      total: safeTotal,
      remaining: Math.max(0, safeTotal - used),
      percent: safeTotal > 0 ? Math.round((used / safeTotal) * 1000) / 10 : 0,
    };
  }, [data.quota, data.role, limits.subsidyQuota]);

  const showToast = useCallback((message: string): void => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const node = toastRef.current;
    if (!node || prefersReducedMotion()) return;
    gsap.fromTo(
      node,
      { y: 18, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.45, ease: "back.out(1.8)", clearProps: "transform,opacity" },
    );
  }, [toast]);

  const handleToggleReveal = useCallback((): void => {
    if (!data.cardNumberFull) {
      setRevealed(false);
      showToast("Nomor kartu belum tersedia");
      return;
    }
    setRevealed(!revealed);
    showToast(revealed ? "Nomor kartu disembunyikan" : "Nomor kartu ditampilkan");
  }, [data.cardNumberFull, revealed, showToast]);

  const handleAction = useCallback((kind: WalletActionKind): void => {
    setModal({ kind });
  }, []);

  const handleSelect = useCallback((tx: NovaWalletTx): void => {
    setModal({ kind: "receipt", tx });
  }, []);

  const handleSaveLimits = useCallback(
    (next: WalletLimits): void => {
      setLimits(next);
      try {
        window.localStorage.setItem(WALLET_LIMITS_KEY, JSON.stringify(next));
      } catch {
        /* storage penuh / private mode: batas tetap aktif di sesi ini */
      }
      setModal(null);
      showToast("Batas kartu & kuota diperbarui");
    },
    [showToast],
  );

  const handleQuickAction = useCallback(
    async (action: WalletQuickAction): Promise<void> => {
      if (action === "limits") {
        setModal({ kind: "limits" });
        return;
      }
      if (action === "copy-card") {
        if (!data.cardNumberFull) {
          setModal(null);
          showToast("Nomor kartu belum tersedia");
          return;
        }
        const copied = await copyText(data.cardNumberFull);
        setModal(null);
        showToast(copied ? "Nomor kartu disalin" : "Gagal menyalin nomor kartu");
        return;
      }
      if (action === "toggle-number") {
        setModal(null);
        handleToggleReveal();
        return;
      }
      try {
        await downloadCsv("mutasi-elpijix.csv", { page_size: 9 });
        showToast("Mutasi CSV berhasil diunduh");
      } catch {
        downloadLocalCsv(rows);
        showToast("Mutasi CSV diunduh dari data lokal");
      }
      setModal(null);
    },
    [data.cardNumberFull, handleToggleReveal, rows, showToast],
  );

  const handleTransfer = useCallback(
    (payload: WalletTransferPayload): void => {
      const now = new Date();
      const localId = `local-out-${now.getTime()}`;
      const row: NovaWalletTx = {
        id: localId,
        title: `Kirim ke ${payload.recipient}`,
        time: formatWalletTxTime(now),
        amount: payload.amount,
        type: "expense",
        icon: "building",
        counterparty: payload.recipient,
        variant: "Non-Tabung / Operasional",
        paymentMethod: payload.method,
        reference: `ELX-LOCAL-${String(now.getTime()).slice(-6)}`,
        status: "Berhasil",
        category: "Transfer Dompet",
      };

      setMutationDelta((current) => current - payload.amount);
      setLocalRows((current) => [row, ...current.filter((item) => item.id !== localId)].slice(0, 9));
      setModal(null);
      showToast(`Transfer ${formatRupiah(payload.amount)} ke ${payload.recipient} dicatat`);

      const input: TransactionInput = {
        title: `Kirim Saldo · ${payload.recipient}`,
        amount: payload.amount,
        type: "expense",
        category: null,
        cylinder_variant: "Non-Tabung / Operasional",
        cylinder_qty: 0,
        payment_method: payload.method,
        counterparty_name: payload.recipient,
        notes: payload.note || "Transfer dari dompet ELPIJI-X PAY",
        tags: ["wallet", "transfer"],
      };
      void api
        .post<Transaction>("/api/transactions", input, { timeout: 6000 })
        .then((response) => {
          const liveId = `live-${response.data.id}`;
          setLocalRows((current) =>
            current.map((item) =>
              item.id === localId
                ? {
                    ...item,
                    id: liveId,
                    reference: `ELX-${String(response.data.id).padStart(6, "0")}`,
                  }
                : item,
            ),
          );
        })
        .catch(() => {
          /* Backend offline: baris lokal + delta saldo tetap berlaku. */
        });
    },
    [showToast],
  );

  const handleReceive = useCallback(
    (payload: WalletReceivePayload): void => {
      const now = new Date();
      const localId = `local-in-${now.getTime()}`;
      const category =
        payload.method === "QRIS" ? "Penjualan LPG 3 kg (Melon)" : "Deposit & Tukar Tabung";
      const row: NovaWalletTx = {
        id: localId,
        title: `Terima dari ${payload.payer}`,
        time: formatWalletTxTime(now),
        amount: payload.amount,
        type: "income",
        icon: "receipt",
        counterparty: payload.payer,
        variant: "LPG 3 kg (Melon)",
        paymentMethod: payload.method,
        reference: `ELX-LOCAL-${String(now.getTime()).slice(-6)}`,
        status: "Berhasil",
        category,
      };

      setMutationDelta((current) => current + payload.amount);
      setLocalRows((current) => [row, ...current.filter((item) => item.id !== localId)].slice(0, 9));
      setModal(null);
      showToast(`Pemasukan ${formatRupiah(payload.amount)} via ${payload.method} dicatat`);

      const input: TransactionInput = {
        title: `Terima Pembayaran · ${payload.payer}`,
        amount: payload.amount,
        type: "income",
        category,
        cylinder_variant: "LPG 3 kg (Melon)",
        cylinder_qty: 0,
        payment_method: payload.method,
        counterparty_name: payload.payer,
        notes: payload.note || `Pembayaran masuk via ${payload.method}`,
        tags: ["wallet", "terima"],
      };
      void api
        .post<Transaction>("/api/transactions", input, { timeout: 6000 })
        .then((response) => {
          const liveId = `live-${response.data.id}`;
          setLocalRows((current) =>
            current.map((item) =>
              item.id === localId
                ? {
                    ...item,
                    id: liveId,
                    reference: `ELX-${String(response.data.id).padStart(6, "0")}`,
                  }
                : item,
            ),
          );
        })
        .catch(() => {
          /* Backend offline: baris lokal + delta saldo tetap berlaku. */
        });
    },
    [showToast],
  );

  const handleResetSearch = useCallback((): void => {
    onSearchChange?.("");
  }, [onSearchChange]);

  return (
    <section
      className="v12-stage-3d grid w-full grid-cols-1 items-stretch gap-5 pb-8 lg:grid-cols-12"
      aria-label="Halaman Dompet & Kartu NOVA V12"
    >
      <div className="flex min-w-0 flex-col justify-between gap-5 lg:col-span-5">
        <VirtualWalletCard
          holderName={data.holderName}
          cardNumberMasked={data.cardNumberMasked}
          cardNumberFull={data.cardNumberFull}
          expiry={data.expiry}
          revealed={revealed && Boolean(data.cardNumberFull)}
          revealVersion={revealVersion}
          onToggleReveal={handleToggleReveal}
        />
        <BalanceActionCard
          balance={balance}
          quota={quota}
          role={data.role}
          revealVersion={revealVersion}
          onAction={handleAction}
        />
      </div>

      <div className="flex min-w-0 flex-col lg:col-span-7">
        <WalletTransactionsPanel
          transactions={rows}
          search={search}
          revealVersion={revealVersion}
          onSelect={handleSelect}
          onResetSearch={handleResetSearch}
        />
      </div>

      {modal ? (
        <WalletActionModal
          state={modal}
          balance={balance}
          cardNumber={data.cardNumberFull}
          cardRevealed={revealed && Boolean(data.cardNumberFull)}
          role={data.role}
          limits={limits}
          quota={quota}
          onClose={() => setModal(null)}
          onTransfer={handleTransfer}
          onReceive={handleReceive}
          onQuickAction={handleQuickAction}
          onSaveLimits={handleSaveLimits}
        />
      ) : null}

      {toast
        ? createPortal(
            <div ref={toastRef} className="v12-toast" role="status" aria-live="polite">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-[var(--v12-accent-primary)]"
                aria-hidden="true"
              />
              <span>{toast}</span>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
