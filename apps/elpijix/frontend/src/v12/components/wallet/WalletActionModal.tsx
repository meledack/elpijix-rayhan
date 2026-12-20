import {
  ArrowDownLeft,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  MoreHorizontal,
  QrCode,
  ReceiptText,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../../lib/format";
import type { PaymentMethod, Role } from "../../../types";
import {
  formatNumberId,
  formatRupiah,
  type NovaWalletQuota,
  type NovaWalletTx,
} from "../../v12Data";
import type {
  WalletActionModalProps,
  WalletLimits,
  WalletQuickAction,
  WalletReceivePayload,
  WalletTransferPayload,
} from "./types";

const TRANSFER_METHODS: readonly PaymentMethod[] = ["Transfer Bank", "SeaBank", "GoPay", "DANA"];
const QUICK_AMOUNTS = [50_000, 100_000, 250_000, 500_000] as const;
const QR_PATTERN = [
  "1111111011101",
  "1000001010101",
  "1011101011101",
  "1011101000101",
  "1011101011101",
  "1000001010001",
  "1111111010101",
  "0000000011101",
  "1101011100010",
  "1010110011011",
  "0111001110100",
  "1100110101011",
  "1011010011101",
] as const;

function digitsToAmount(value: string): number {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  return digits ? Number(digits) : 0;
}

function modalMeta(state: WalletActionModalProps["state"]): { title: string; description: string; icon: ReactNode } {
  switch (state.kind) {
    case "kirim":
      return {
        title: "Kirim Saldo",
        description: "Pindahkan saldo ke rekening bank atau dompet digital. Saldo dan ledger diperbarui seketika.",
        icon: <Send className="h-5 w-5" />,
      };
    case "terima":
      return {
        title: "Terima Pembayaran",
        description: "Buat tagihan QRIS / Virtual Account dan catat pembayaran masuk ke dompet.",
        icon: <ArrowDownLeft className="h-5 w-5" />,
      };
    case "lainnya":
      return {
        title: "Layanan Dompet",
        description: "Aksi cepat untuk kartu, mutasi CSV, dan batas transaksi ELPIJI-X PAY.",
        icon: <MoreHorizontal className="h-5 w-5" />,
      };
    case "limits":
      return {
        title: "Batas Kartu & Kuota",
        description: "Atur batas harian kartu dan kuota subsidi LPG 3 kg untuk akun ini.",
        icon: <SlidersHorizontal className="h-5 w-5" />,
      };
    case "receipt":
      return {
        title: "Detail Transaksi",
        description: "Rincian transaksi dompet ELPIJI-X PAY.",
        icon: <ReceiptText className="h-5 w-5" />,
      };
    default:
      return {
        title: "Dompet ELPIJI-X",
        description: "Kelola kartu dan saldo dompet ELPIJI-X PAY.",
        icon: <CreditCard className="h-5 w-5" />,
      };
  }
}

/**
 * Modal aksi Wallet NOVA V12: Kirim, Terima (QRIS/VA), Lainnya, batas kartu,
 * dan struk transaksi. Semua form memakai token V12, tanpa hex hardcoded.
 */
export function WalletActionModal(props: WalletActionModalProps) {
  const { state, onClose } = props;
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const meta = modalMeta(state);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const target = sheetRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? closeRef.current;
      target?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, [state.kind]);

  return createPortal(
    <div
      className="v12-sheet-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className="v12-sheet v12-wallet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="v12-wallet-modal-title"
        aria-describedby="v12-wallet-modal-desc"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="v12-icon-tile" style={{ width: 44, height: 44, borderRadius: 16 }}>
            {meta.icon}
          </span>
          <button
            ref={closeRef}
            type="button"
            className="v12-icon-btn translate-x-0"
            style={{ width: 36, height: 36 }}
            onClick={onClose}
            aria-label="Tutup panel dompet"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2
          id="v12-wallet-modal-title"
          className="mt-4 text-lg font-black tracking-[-0.02em] text-[var(--v12-text-primary)]"
        >
          {meta.title}
        </h2>
        <p
          id="v12-wallet-modal-desc"
          className="mt-1 text-xs font-medium leading-relaxed text-[var(--v12-text-muted)]"
        >
          {meta.description}
        </p>

        {state.kind === "kirim" ? (
          <TransferForm
            balance={props.balance}
            limits={props.limits}
            onTransfer={props.onTransfer}
            onClose={onClose}
          />
        ) : null}
        {state.kind === "terima" ? (
          <ReceiveForm balance={props.balance} onReceive={props.onReceive} onClose={onClose} />
        ) : null}
        {state.kind === "lainnya" ? (
          <OtherMenu
            cardNumber={props.cardNumber}
            cardRevealed={props.cardRevealed}
            onQuickAction={props.onQuickAction}
          />
        ) : null}
        {state.kind === "limits" ? (
          <LimitsForm
            limits={props.limits}
            quota={props.quota}
            role={props.role}
            onSaveLimits={props.onSaveLimits}
            onClose={onClose}
          />
        ) : null}
        {state.kind === "receipt" ? <ReceiptView tx={state.tx} onClose={onClose} /> : null}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------------- */
/* Transfer                                                                    */
/* -------------------------------------------------------------------------- */

interface TransferFormProps {
  balance: number;
  limits: WalletLimits;
  onTransfer: (payload: WalletTransferPayload) => void;
  onClose: () => void;
}

function TransferForm({ balance, limits, onTransfer, onClose }: TransferFormProps) {
  const [recipient, setRecipient] = useState("SeaBank · 9012 3456 7890");
  const [amount, setAmount] = useState(85_000);
  const [method, setMethod] = useState<PaymentMethod>("Transfer Bank");
  const [note, setNote] = useState("");

  const error = useMemo<string | null>(() => {
    if (!recipient.trim()) return "Tujuan transfer wajib diisi.";
    if (amount <= 0) return "Nominal harus lebih dari nol.";
    if (amount > balance) return `Saldo tidak cukup. Tersedia ${formatRupiah(balance)}.`;
    if (amount > limits.dailyLimit) return `Melebihi batas harian ${formatRupiah(limits.dailyLimit)}.`;
    return null;
  }, [amount, balance, limits.dailyLimit, recipient]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (error) return;
    onTransfer({ amount, recipient: recipient.trim(), method, note: note.trim() });
  };

  return (
    <form className="v12-wallet-form" onSubmit={handleSubmit}>
      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Tujuan Transfer</span>
        <input
          className="v12-wallet-input"
          value={recipient}
          onChange={(event) => setRecipient(event.target.value)}
          placeholder="Nama penerima atau rekening"
          data-autofocus
        />
      </label>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Nominal</span>
        <span className="v12-wallet-amount-wrap">
          <span className="v12-wallet-amount-prefix">Rp</span>
          <input
            className="v12-wallet-input v12-wallet-amount-input"
            inputMode="numeric"
            value={amount > 0 ? formatNumberId(amount) : ""}
            onChange={(event) => setAmount(digitsToAmount(event.target.value))}
            placeholder="0"
            aria-invalid={Boolean(error)}
          />
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        {QUICK_AMOUNTS.map((value) => (
          <button
            key={value}
            type="button"
            className={cn("v12-wallet-chip-btn translate-x-0", amount === value && "is-selected")}
            onClick={() => setAmount(value)}
          >
            {formatNumberId(value)}
          </button>
        ))}
      </div>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Metode</span>
        <select
          className="v12-wallet-input"
          value={method}
          onChange={(event) => setMethod(event.target.value as PaymentMethod)}
        >
          {TRANSFER_METHODS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Catatan (opsional)</span>
        <input
          className="v12-wallet-input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Contoh: setoran pangkalan"
        />
      </label>

      <div className="v12-wallet-summary">
        <span>Saldo setelah kirim</span>
        <strong className={cn(balance - amount < 0 && "text-[var(--v12-accent-warning)]")}>
          {formatRupiah(Math.max(0, balance - amount))}
        </strong>
      </div>

      {error ? (
        <p className="v12-wallet-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="v12-wallet-note">
          Batas harian {formatRupiah(limits.dailyLimit)} · dana tersedia {formatRupiah(balance)}.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button type="button" className="v12-wallet-modal-btn translate-x-0" onClick={onClose}>
          Batal
        </button>
        <button type="submit" disabled={Boolean(error)} className="v12-wallet-modal-btn is-primary translate-x-0">
          <Send className="h-4 w-4" aria-hidden="true" />
          Kirim Sekarang
        </button>
      </div>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Terima                                                                      */
/* -------------------------------------------------------------------------- */

interface ReceiveFormProps {
  balance: number;
  onReceive: (payload: WalletReceivePayload) => void;
  onClose: () => void;
}

function ReceiveForm({ balance, onReceive, onClose }: ReceiveFormProps) {
  const [method, setMethod] = useState<"QRIS" | "Transfer Bank">("QRIS");
  const [payer, setPayer] = useState("Pelanggan QRIS");
  const [amount, setAmount] = useState(250_000);
  const [note, setNote] = useState("");

  const chooseMethod = (next: "QRIS" | "Transfer Bank"): void => {
    setMethod(next);
    setPayer(next === "QRIS" ? "Pelanggan QRIS" : "Pelanggan Virtual Account");
  };

  const error = useMemo<string | null>(() => {
    if (!payer.trim()) return "Nama pembayar wajib diisi.";
    if (amount <= 0) return "Nominal harus lebih dari nol.";
    return null;
  }, [amount, payer]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (error) return;
    onReceive({ amount, payer: payer.trim(), method, note: note.trim() });
  };

  return (
    <form className="v12-wallet-form" onSubmit={handleSubmit}>
      <div className="v12-wallet-segment" role="tablist" aria-label="Metode penerimaan">
        <button
          type="button"
          role="tab"
          aria-selected={method === "QRIS"}
          className={cn("translate-x-0", method === "QRIS" && "is-selected")}
          onClick={() => chooseMethod("QRIS")}
        >
          QRIS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === "Transfer Bank"}
          className={cn("translate-x-0", method === "Transfer Bank" && "is-selected")}
          onClick={() => chooseMethod("Transfer Bank")}
        >
          Virtual Account
        </button>
      </div>

      <div className="v12-wallet-preview">
        {method === "QRIS" ? (
          <QrPreview />
        ) : (
          <span className="v12-wallet-menu-icon h-[96px] w-[96px] rounded-[12px]">
            <QrCode className="h-8 w-8" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[12px] font-extrabold text-[var(--v12-text-primary)]">
            {method === "QRIS" ? "QRIS Dinamis" : "Virtual Account"}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium text-[var(--v12-text-muted)]">
            {method === "QRIS" ? "NMID: ID1024512345678" : "Bank Sumsel Babel · a.n. ELPIJI-X"}
          </p>
          <p className="v12-wallet-va mt-1.5">
            {method === "QRIS" ? "ELPIJI-X PAY" : "8808 0812 3456 7890"}
          </p>
          <p className="mt-1 text-[10px] font-medium text-[var(--v12-text-muted)]">
            {method === "QRIS" ? "Pembayar memindai kode lalu konfirmasi." : "Pembayar menyalin nomor VA ini."}
          </p>
        </div>
      </div>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Nama Pembayar</span>
        <input
          className="v12-wallet-input"
          value={payer}
          onChange={(event) => setPayer(event.target.value)}
          placeholder="Nama pelanggan"
          data-autofocus
        />
      </label>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Nominal Masuk</span>
        <span className="v12-wallet-amount-wrap">
          <span className="v12-wallet-amount-prefix">Rp</span>
          <input
            className="v12-wallet-input v12-wallet-amount-input"
            inputMode="numeric"
            value={amount > 0 ? formatNumberId(amount) : ""}
            onChange={(event) => setAmount(digitsToAmount(event.target.value))}
            placeholder="0"
            aria-invalid={Boolean(error)}
          />
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        {QUICK_AMOUNTS.map((value) => (
          <button
            key={value}
            type="button"
            className={cn("v12-wallet-chip-btn translate-x-0", amount === value && "is-selected")}
            onClick={() => setAmount(value)}
          >
            {formatNumberId(value)}
          </button>
        ))}
      </div>

      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Catatan (opsional)</span>
        <input
          className="v12-wallet-input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Contoh: pesanan 3 tabung"
        />
      </label>

      <div className="v12-wallet-summary">
        <span>Saldo setelah terima</span>
        <strong>{formatRupiah(balance + amount)}</strong>
      </div>

      {error ? (
        <p className="v12-wallet-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="v12-wallet-note">Dana masuk langsung menambah saldo dan baris hijau di ledger.</p>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button type="button" className="v12-wallet-modal-btn translate-x-0" onClick={onClose}>
          Batal
        </button>
        <button type="submit" disabled={Boolean(error)} className="v12-wallet-modal-btn is-primary translate-x-0">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Catat Pemasukan
        </button>
      </div>
    </form>
  );
}

function QrPreview() {
  return (
    <div className="v12-wallet-qr" aria-hidden="true">
      {QR_PATTERN.flatMap((row, rowIndex) =>
        row.split("").map((cell, columnIndex) => (
          <span
            key={`${rowIndex}-${columnIndex}`}
            className={cn("v12-wallet-qr-cell", cell === "1" && "is-on")}
          />
        )),
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Lainnya                                                                     */
/* -------------------------------------------------------------------------- */

interface OtherMenuProps {
  cardNumber: string;
  cardRevealed: boolean;
  onQuickAction: (action: WalletQuickAction) => void;
}

function OtherMenu({ cardNumber, cardRevealed, onQuickAction }: OtherMenuProps) {
  const items: Array<{
    action: WalletQuickAction;
    title: string;
    subtitle: string;
    icon: ReactNode;
  }> = [
    {
      action: "copy-card",
      title: "Salin Nomor Kartu",
      subtitle: "Salin 16 digit ke clipboard",
      icon: <Copy className="h-4 w-4" />,
    },
    {
      action: "toggle-number",
      title: cardRevealed ? "Sembunyikan Digit Kartu" : "Tampilkan Digit Kartu",
      subtitle: "Ubah nomor bertopeng pada kartu virtual",
      icon: cardRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />,
    },
    {
      action: "download-csv",
      title: "Unduh Mutasi CSV",
      subtitle: "Ekspor sembilan transaksi terakhir",
      icon: <Download className="h-4 w-4" />,
    },
    {
      action: "limits",
      title: "Atur Batas Kartu / Kuota Subsidi 3 kg",
      subtitle: "Batas harian transaksi & kuota LPG 3 kg",
      icon: <SlidersHorizontal className="h-4 w-4" />,
    },
  ];

  return (
    <div className="mt-4 flex flex-col gap-2">
      <div className="v12-wallet-mini-card">
        <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--v12-on-anchor-muted)]">
          ELPIJI-X PAY
        </span>
        <span className="v12-wallet-mono text-[11px] text-[var(--v12-text-inverse)]">
          {cardRevealed && cardNumber
            ? cardNumber
            : cardNumber
              ? "••••  ••••  ••••  ••••"
              : "Nomor kartu belum tersedia"}
        </span>
      </div>

      {items.map((item, index) => (
        <button
          key={item.action}
          type="button"
          className="v12-wallet-menu-item translate-x-0"
          onClick={() => onQuickAction(item.action)}
          data-autofocus={index === 0 ? true : undefined}
        >
          <span className="v12-wallet-menu-icon" aria-hidden="true">
            {item.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-[var(--v12-text-primary)]">{item.title}</span>
            <span className="mt-0.5 block text-[10.5px] font-medium text-[var(--v12-text-muted)]">
              {item.subtitle}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--v12-text-muted)]" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Batas kartu & kuota                                                         */
/* -------------------------------------------------------------------------- */

interface LimitsFormProps {
  limits: WalletLimits;
  quota: NovaWalletQuota;
  role: Role;
  onSaveLimits: (limits: WalletLimits) => void;
  onClose: () => void;
}

const DAILY_LIMIT_PRESETS = [1_000_000, 2_500_000, 5_000_000, 10_000_000] as const;

function LimitsForm({ limits, quota, role, onSaveLimits, onClose }: LimitsFormProps) {
  const [dailyLimit, setDailyLimit] = useState(limits.dailyLimit);
  const [subsidyQuota, setSubsidyQuota] = useState(() =>
    limits.subsidyQuota > 0 ? limits.subsidyQuota : Math.max(0, quota.total),
  );

  const error = useMemo<string | null>(() => {
    if (dailyLimit < 10_000) return "Batas harian minimal Rp 10.000.";
    if (dailyLimit > 100_000_000) return "Batas harian maksimal Rp 100.000.000.";
    if (role === "warga" && (subsidyQuota < 0 || subsidyQuota > 50)) return "Kuota subsidi harus antara 0 dan 50 tabung.";
    return null;
  }, [dailyLimit, role, subsidyQuota]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (error) return;
    onSaveLimits({ dailyLimit, subsidyQuota: role === "warga" ? subsidyQuota : limits.subsidyQuota });
  };

  return (
    <form className="v12-wallet-form" onSubmit={handleSubmit}>
      <label className="v12-wallet-field">
        <span className="v12-wallet-label">Batas Transaksi Harian</span>
        <span className="v12-wallet-amount-wrap">
          <span className="v12-wallet-amount-prefix">Rp</span>
          <input
            className="v12-wallet-input v12-wallet-amount-input"
            inputMode="numeric"
            value={dailyLimit > 0 ? formatNumberId(dailyLimit) : ""}
            onChange={(event) => setDailyLimit(digitsToAmount(event.target.value))}
            placeholder="0"
            data-autofocus
          />
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        {DAILY_LIMIT_PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            className={cn("v12-wallet-chip-btn translate-x-0", dailyLimit === value && "is-selected")}
            onClick={() => setDailyLimit(value)}
          >
            {formatNumberId(value)}
          </button>
        ))}
      </div>

      {role === "warga" ? (
        <>
          <label className="v12-wallet-field">
            <span className="v12-wallet-label">Kuota Subsidi 3 kg</span>
            <input
              className="v12-wallet-input"
              inputMode="numeric"
              value={subsidyQuota}
              onChange={(event) => setSubsidyQuota(digitsToAmount(event.target.value))}
              placeholder="0"
            />
          </label>
          <p className="v12-wallet-note">
            {quota.total > 0
              ? `Sisa kuota saat ini ${quota.remaining} dari ${quota.total}. Isi 0 untuk mengikuti kuota akun.`
              : "Belum ada kuota subsidi tercatat untuk akun ini. Isi 0 untuk mengikuti kuota akun."}
          </p>
        </>
      ) : (
        <p className="v12-wallet-note">Kuota subsidi 3 kg hanya berlaku untuk akun warga.</p>
      )}

      {error ? (
        <p className="v12-wallet-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button type="button" className="v12-wallet-modal-btn translate-x-0" onClick={onClose}>
          Batal
        </button>
        <button type="submit" disabled={Boolean(error)} className="v12-wallet-modal-btn is-primary translate-x-0">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Simpan Batas
        </button>
      </div>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Struk transaksi                                                             */
/* -------------------------------------------------------------------------- */

function ReceiptView({ tx, onClose }: { tx: NovaWalletTx; onClose: () => void }) {
  const isIncome = tx.type === "income";
  return (
    <div className="mt-4">
      <div className="v12-wallet-receipt-hero">
        <span className="v12-chip is-primary">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          {tx.status}
        </span>
        <p
          className={cn(
            "v12-tabular mt-2 text-[26px] font-black tracking-tight",
            isIncome ? "text-[var(--v12-accent-positive)]" : "text-[var(--v12-text-primary)]",
          )}
        >
          {isIncome ? "+" : "-"}
          {formatNumberId(tx.amount)}{" "}
          <span className="text-[14px] font-semibold text-[var(--v12-text-muted)]">Rp</span>
        </p>
        <p className="mt-0.5 text-[12px] font-semibold text-[var(--v12-text-secondary)]">{tx.title}</p>
      </div>

      <div className="mt-4 divide-y divide-[var(--v12-border-subtle)]">
        <ReceiptRow label="Lawan Transaksi" value={tx.counterparty} />
        <ReceiptRow label="Varian LPG" value={tx.variant} />
        <ReceiptRow label="Metode Bayar" value={tx.paymentMethod} />
        <ReceiptRow label="Kategori" value={tx.category} />
        <ReceiptRow label="Kode Referensi" value={<span className="v12-wallet-mono">{tx.reference}</span>} />
        <ReceiptRow label="Tanggal & Jam" value={tx.time} />
        <ReceiptRow
          label="Status"
          value={
            <span className="v12-chip is-primary">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {tx.status}
            </span>
          }
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3">
        <button type="button" className="v12-wallet-modal-btn is-primary translate-x-0" onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  );
}

function ReceiptRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <span className="text-[11px] font-semibold text-[var(--v12-text-muted)]">{label}</span>
      <span className="max-w-[62%] text-right text-[11.5px] font-bold text-[var(--v12-text-primary)]">{value}</span>
    </div>
  );
}
