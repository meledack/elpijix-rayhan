import { ArrowDownLeft, Flame, MoreHorizontal, Plus, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Role } from "../../../types";
import { cn } from "../../../lib/format";
import { SlotOdometer } from "../../../components/v12/V12Counters";
import { formatRupiah, type NovaWalletQuota } from "../../v12Data";
import type { WalletActionKind } from "./types";

interface BalanceActionCardProps {
  balance: number;
  quota: NovaWalletQuota;
  role: Role;
  revealVersion: number;
  onAction: (kind: WalletActionKind) => void;
  className?: string;
}

/**
 * Saldo tersedia + tiga aksi dompet. Angka memakai `<SlotOdometer />` agar rollout
 * dari 0 tidak pernah bertumpuk; kuota subsidi hanya tampil untuk peran warga.
 */
export function BalanceActionCard({
  balance,
  quota,
  role,
  revealVersion,
  onAction,
  className,
}: BalanceActionCardProps) {
  const navigate = useNavigate();
  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d flex min-w-0 flex-1 flex-col justify-between gap-6 p-6",
        className,
      )}
      aria-label="Saldo dompet dan aksi cepat"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-[var(--v12-text-muted)]">Saldo Tersedia</p>
          {role === "warga" && quota.applicable && quota.total > 0 ? (
            <span className="v12-chip is-primary text-[10.5px]">
              <Flame className="h-3 w-3" aria-hidden="true" />
              Kuota 3kg: {quota.used}/{quota.total}
            </span>
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="v12-tabular text-[36px] font-extrabold leading-[1.18] tracking-tight text-[var(--v12-text-primary)] sm:text-[42px]">
            <SlotOdometer
              value={balance}
              suffix="Rp"
              replayKey={revealVersion}
              delay={0.18}
              duration={1.45}
              affixClassName="ml-2 text-[15px] font-semibold text-[var(--v12-text-muted)] sm:text-[16px]"
              ariaLabel={`Saldo tersedia ${formatRupiah(balance)}`}
            />
          </div>
          <p className="mt-1.5 text-[11px] font-medium text-[var(--v12-text-muted)]">
            {balance > 0
              ? "Dana aman di dompet ELPIJI-X PAY · sinkron dengan mutasi terbaru."
              : "Belum ada saldo tercatat. Saldo akan tampil setelah ada transaksi masuk."}
          </p>
          {balance <= 0 ? (
            <button
              type="button"
              className="v12-cta-inline mt-3"
              onClick={() => navigate("/app/transactions?action=new&type=income")}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Catat pemasukan pertama
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <button
          type="button"
          className="v12-wallet-action is-primary h-11 translate-x-0 rounded-2xl text-[13.5px] font-semibold hover:-translate-y-0.5 active:scale-[0.97]"
          onClick={() => onAction("kirim")}
          aria-label="Kirim saldo dompet"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Kirim
        </button>
        <button
          type="button"
          className="v12-wallet-action is-secondary h-11 translate-x-0 rounded-2xl text-[13.5px] font-semibold hover:-translate-y-0.5 active:scale-[0.97]"
          onClick={() => onAction("terima")}
          aria-label="Terima pembayaran dompet"
        >
          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
          Terima
        </button>
        <button
          type="button"
          className="v12-wallet-action is-secondary h-11 translate-x-0 rounded-2xl text-[13.5px] font-semibold hover:-translate-y-0.5 active:scale-[0.97]"
          onClick={() => onAction("lainnya")}
          aria-label="Buka layanan dompet lainnya"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          Lainnya
        </button>
      </div>
    </article>
  );
}
