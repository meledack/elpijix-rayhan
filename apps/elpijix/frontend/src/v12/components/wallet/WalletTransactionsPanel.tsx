import {
  Building2,
  Factory,
  Handshake,
  Landmark,
  MapPin,
  ReceiptText,
  SearchX,
  Store,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "../../../lib/format";
import {
  formatNumberId,
  formatRupiah,
  type NovaWalletIcon,
  type NovaWalletTx,
} from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";

const ICON_MAP: Record<NovaWalletIcon, LucideIcon> = {
  store: Store,
  factory: Factory,
  handshake: Handshake,
  truck: Truck,
  users: Users,
  landmark: Landmark,
  receipt: ReceiptText,
  building: Building2,
  pin: MapPin,
};

function rowHaystack(tx: NovaWalletTx): string {
  return [
    tx.title,
    tx.time,
    tx.counterparty,
    tx.variant,
    tx.paymentMethod,
    tx.reference,
    tx.category,
    tx.type === "income" ? "pemasukan masuk income" : "pengeluaran keluar expense",
    formatNumberId(tx.amount),
    `${tx.amount}`,
    formatRupiah(tx.amount),
  ]
    .join(" ")
    .toLowerCase();
}

interface WalletTransactionsPanelProps {
  transactions: NovaWalletTx[];
  search: string;
  revealVersion: number;
  onSelect: (tx: NovaWalletTx) => void;
  onResetSearch?: () => void;
  className?: string;
}

/**
 * Ledger dompet sembilan baris. Baris cocok disorot, baris lain diredupkan ke 0.35;
 * bila tidak ada yang cocok, panel menampilkan notice + tombol reset satu klik.
 */
export function WalletTransactionsPanel({
  transactions,
  search,
  revealVersion,
  onSelect,
  onResetSearch,
  className,
}: WalletTransactionsPanelProps) {
  const navigate = useNavigate();
  const tokens = useMemo(
    () =>
      search
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [search],
  );

  const states = useMemo(
    () =>
      transactions.map((tx) => {
        if (tokens.length === 0) return "normal" as const;
        const haystack = rowHaystack(tx);
        return tokens.every((token) => haystack.includes(token)) ? ("hit" as const) : ("dim" as const);
      }),
    [transactions, tokens],
  );

  const matchCount = states.filter((state) => state !== "dim").length;
  const hasQuery = tokens.length > 0;
  const showEmpty = transactions.length === 0 || (hasQuery && matchCount === 0);

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d relative flex min-w-0 flex-col justify-between overflow-hidden p-4 sm:p-6",
        !showEmpty && "h-full",
        showEmpty && "v12-card-compact",
        className,
      )}
      aria-label="Riwayat transaksi dompet"
    >
      {showEmpty ? (
        hasQuery ? (
          <V12EmptyCompact
            icon={SearchX}
            title="Tidak ada transaksi cocok"
            description={`Tidak ada baris ledger yang cocok dengan “${search.trim()}”. Coba kata kunci lain atau reset pencarian.`}
            action={onResetSearch ? { label: "Reset pencarian", onClick: onResetSearch } : undefined}
          />
        ) : (
          <V12EmptyCompact
            icon={ReceiptText}
            title="Belum ada transaksi"
            description="Mutasi akan muncul di sini setelah transaksi pertama tercatat di dompet ELPIJI-X."
            action={{
              label: "Catat transaksi",
              onClick: () => navigate("/app/transactions?action=new&type=income"),
            }}
          />
        )
      ) : (
        <div className="flex flex-1 flex-col justify-between divide-y divide-[var(--v12-border-subtle)]">
          {transactions.map((tx, index) => {
            const state = states[index] ?? "normal";
            const Icon = ICON_MAP[tx.icon] ?? ReceiptText;
            const isIncome = tx.type === "income";
            return (
              <button
                key={`${revealVersion}-${tx.id}`}
                type="button"
                data-v12-wallet-row={tx.id}
                onClick={() => onSelect(tx)}
                style={{ animationDelay: `${180 + index * 48}ms` }}
                className={cn(
                  "v12-wallet-row -mx-2.5 flex w-full translate-x-0 cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-left transition-colors duration-200 hover:bg-[var(--v12-surface-track)] sm:py-3.5",
                  state === "dim" && "is-dim",
                  state === "hit" && "is-hit",
                )}
                aria-label={`Lihat detail transaksi ${tx.title}, ${isIncome ? "pemasukan" : "pengeluaran"} ${formatRupiah(tx.amount)}`}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]",
                    isIncome
                      ? "bg-[var(--v12-accent-primary-soft)] text-[var(--v12-accent-positive)]"
                      : "bg-[var(--v12-surface-track)] text-[var(--v12-text-secondary)]",
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-[17px] w-[17px]" strokeWidth={2.1} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-[var(--v12-text-primary)]">
                    {tx.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] font-medium text-[var(--v12-text-muted)]">
                    {tx.time}
                  </span>
                </span>

                <span
                  className={cn(
                    "v12-tabular shrink-0 whitespace-nowrap text-[13.5px] font-bold",
                    isIncome ? "text-[var(--v12-accent-positive)]" : "text-[var(--v12-accent-negative)]",
                  )}
                >
                  {isIncome ? "+" : "-"}
                  {formatNumberId(tx.amount)} Rp
                </span>
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}
