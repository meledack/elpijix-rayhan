import gsap from "gsap";
import {
  ArrowDownLeft,
  CheckCircle2,
  CreditCard,
  Flame,
  Handshake,
  MoreHorizontal,
  ReceiptText,
  RefreshCcw,
  Send,
  Smartphone,
  Truck,
  Users,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { SlotOdometer } from "../../components/v12/V12Counters";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { cn } from "../../lib/format";
import { buildV12Wallet, formatRupiah, type V12TxCategory, type V12WalletData } from "../../lib/v12Data";
import type { V12PageProps } from "./pageProps";

/* -------------------------------------------------------------------------- */
/* Category meta                                                               */
/* -------------------------------------------------------------------------- */

interface CategoryMeta {
  label: string;
  tone: "is-primary" | "is-blue" | "is-pink" | "is-amber";
  icon: ReactNode;
}

const CATEGORY_META: Record<V12TxCategory, CategoryMeta> = {
  penjualan: { label: "Penjualan", tone: "is-primary", icon: <Flame className="h-[18px] w-[18px]" /> },
  topup: { label: "Setoran", tone: "is-blue", icon: <Smartphone className="h-[18px] w-[18px]" /> },
  penebusan: { label: "Penebusan", tone: "is-amber", icon: <RefreshCcw className="h-[18px] w-[18px]" /> },
  armada: { label: "Armada", tone: "is-blue", icon: <Truck className="h-[18px] w-[18px]" /> },
  mitra: { label: "Kemitraan", tone: "is-pink", icon: <Handshake className="h-[18px] w-[18px]" /> },
  upah: { label: "Operasional", tone: "is-amber", icon: <Users className="h-[18px] w-[18px]" /> },
  lainnya: { label: "Lainnya", tone: "is-primary", icon: <ReceiptText className="h-[18px] w-[18px]" /> },
};

/* -------------------------------------------------------------------------- */
/* Virtual 3D metallic pay card (cursor tilt ±8deg)                            */
/* -------------------------------------------------------------------------- */

function PayCard({ holderName, cardNumber, expiry }: { holderName: string; cardNumber: string; expiry: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);

  useEffect(() => {
    const card = cardRef.current;
    return () => {
      if (card) gsap.killTweensOf(card);
    };
  }, []);

  const clampUnit = (value: number): number => Math.max(-1, Math.min(1, value));

  const handleMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === "touch" || prefersReducedMotion()) return;
    const card = cardRef.current;
    const stage = stageRef.current;
    if (!card || !stage) return;
    if (!rectRef.current) rectRef.current = stage.getBoundingClientRect();
    const rect = rectRef.current;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const nx = clampUnit(((event.clientX - rect.left) / rect.width) * 2 - 1);
    const ny = clampUnit(((event.clientY - rect.top) / rect.height) * 2 - 1);
    const rotateY = nx * 8;
    const rotateX = -ny * 8;
    card.classList.add("is-tilting");
    gsap.to(card, {
      rotateX,
      rotateY,
      scale: 1.03,
      transformPerspective: 1100,
      duration: 0.28,
      ease: "power2.out",
      overwrite: "auto",
    });
    const gloss = card.querySelector<HTMLElement>(".v12-pay-gloss");
    if (gloss) gloss.style.transform = `translate3d(${(nx * 14).toFixed(2)}%, ${(ny * 8).toFixed(2)}%, 0) rotate(${(nx * 4).toFixed(2)}deg)`;
  };

  const handleLeave = (): void => {
    rectRef.current = null;
    const card = cardRef.current;
    if (!card) return;
    card.classList.remove("is-tilting");
    gsap.to(card, {
      rotateX: 0,
      rotateY: 0,
      scale: 1,
      duration: prefersReducedMotion() ? 0.01 : 0.6,
      ease: "elastic.out(1, 0.62)",
      overwrite: "auto",
      clearProps: "transform",
    });
    const gloss = card.querySelector<HTMLElement>(".v12-pay-gloss");
    if (gloss) gloss.style.transform = "";
  };

  return (
    <div
      ref={stageRef}
      className="v12-pay-stage"
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerCancel={handleLeave}
    >
      <div
        ref={cardRef}
        className="v12-pay-card"
        style={{ transition: "box-shadow 0.35s ease" }}
        role="img"
        aria-label={`Kartu virtual ELPIJI-X PAY ${cardNumber} atas nama ${holderName}, berlaku sampai ${expiry}`}
      >
        <span className="v12-pay-sheen" aria-hidden="true" />
        <span className="v12-pay-gloss" aria-hidden="true" />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-black tracking-[0.16em]" style={{ color: "var(--v12-text-inverse)" }}>
              ELPIJI-X
            </p>
            <p className="v12-pay-meta mt-0.5">PAY · Pangkalan Digital</p>
          </div>
          <span
            className="v12-chip"
            style={{ background: "var(--v12-border-on-anchor)", borderColor: "var(--v12-border-on-anchor)", color: "var(--v12-text-inverse)" }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--v12-accent-primary)" }} aria-hidden="true" />
            Aktif
          </span>
        </div>

        <div className="relative z-10 flex items-center gap-2.5">
          <span className="v12-pay-chip" aria-hidden="true">
            <svg viewBox="0 0 42 32" className="h-full w-full">
              <rect x="0.5" y="0.5" width="41" height="31" rx="7.5" fill="none" stroke="var(--v12-border-on-anchor)" />
              <path
                d="M1 11h12M1 21h12M29 11h12M29 21h12M13 1v30M29 1v30M13 16h16"
                fill="none"
                stroke="var(--v12-border-on-anchor)"
                strokeWidth="1.2"
                opacity="0.8"
              />
              <rect x="15" y="10" width="12" height="12" rx="3" fill="none" stroke="var(--v12-on-anchor-muted)" strokeWidth="1.1" />
            </svg>
          </span>
          <svg viewBox="0 0 44 28" className="h-6 w-10" aria-hidden="true" fill="none" stroke="var(--v12-on-anchor-muted)" strokeWidth="2" strokeLinecap="round">
            <path d="M12 8c3.4 3.2 3.4 8.8 0 12" />
            <path d="M18 5c5.6 5.2 5.6 12.8 0 18" />
            <path d="M24 2c8 7.4 8 16.6 0 24" />
          </svg>
        </div>

        <div className="relative z-10">
          <p className="v12-pay-number v12-tabular">{cardNumber}</p>
          <div className="mt-2.5 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="v12-pay-meta" style={{ fontSize: 9 }}>Pemegang Kartu</p>
              <p className="v12-pay-holder v12-tabular mt-0.5 leading-tight">{holderName}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="v12-pay-meta" style={{ fontSize: 9 }}>Berlaku s/d</p>
              <p className="v12-pay-holder v12-tabular mt-0.5">{expiry}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Action sheet definitions                                                    */
/* -------------------------------------------------------------------------- */

type ActionKind = "kirim" | "terima" | "lainnya";

interface ActionConfig {
  kind: ActionKind;
  label: string;
  title: string;
  description: string;
  cta: string;
  toast: (option: string) => string;
  icon: ReactNode;
  options: string[];
}

const ACTIONS: ActionConfig[] = [
  {
    kind: "kirim",
    label: "Kirim",
    title: "Kirim Saldo",
    description: "Pindahkan saldo dompet ELPIJI-X ke rekening bank, dompet warga lain, atau tarik tunai.",
    cta: "Lanjutkan Kirim",
    toast: (option) => `Permintaan Kirim dibuat · ${option}`,
    icon: <Send className="h-5 w-5" />,
    options: ["Transfer Bank (SeaBank)", "Sesama Dompet ELPIJI-X", "Tarik ke Rekening Pribadi"],
  },
  {
    kind: "terima",
    label: "Terima",
    title: "Terima Pembayaran",
    description: "Buat tagihan atau QRIS agar warga dan agen bisa membayar pesanan tabung LPG langsung ke dompet.",
    cta: "Buat Tagihan",
    toast: (option) => `Tagihan diterbitkan · ${option}`,
    icon: <ArrowDownLeft className="h-5 w-5" />,
    options: ["QRIS Dinamis · Rp 250.000", "Tagihan WhatsApp Order", "Tautan Pembayaran Warga"],
  },
  {
    kind: "lainnya",
    label: "Lainnya",
    title: "Layanan Dompet",
    description: "Kelola mutasi lengkap, limit harian, dan bantuan kendala dompet ELPIJI-X.",
    cta: "Buka Layanan",
    toast: (option) => `Layanan dompet dibuka · ${option}`,
    icon: <MoreHorizontal className="h-5 w-5" />,
    options: ["Riwayat Mutasi Lengkap", "Atur Limit Harian", "Bantuan & Laporan Kendala"],
  },
];

/* -------------------------------------------------------------------------- */
/* PAGE                                                                         */
/* -------------------------------------------------------------------------- */

export function WalletPage({ search, revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const wallet: V12WalletData = useMemo(() => buildV12Wallet(dashboard.data), [dashboard.data]);
  const rowsRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const [sheet, setSheet] = useState<ActionConfig | null>(null);
  const [selectedOption, setSelectedOption] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const query = search.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!query) return wallet.transactions;
    return wallet.transactions.filter((tx) => {
      const haystack = [tx.title, tx.subtitle, tx.time, CATEGORY_META[tx.category].label, formatRupiah(tx.amount), String(tx.amount), tx.type === "income" ? "pemasukan masuk" : "pengeluaran keluar"].join(" ");
      return haystack.toLowerCase().includes(query);
    });
  }, [wallet.transactions, query]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === "income") income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense };
  }, [filtered]);

  /* Row stagger on page reveal + filter change */
  useEffect(() => {
    const root = rowsRef.current;
    if (!root) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>(".v12-tx-row"));
    if (!rows.length) return;
    if (prefersReducedMotion()) {
      gsap.set(rows, { clearProps: "transform,opacity" });
      return;
    }
    const tween = gsap.fromTo(
      rows,
      { y: 16, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, ease: "power3.out", stagger: 0.05, delay: 0.22, clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
      gsap.set(rows, { clearProps: "transform,opacity" });
    };
  }, [filtered, revealVersion]);

  /* Cleanup timers */
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  /* Escape closes the sheet */
  useEffect(() => {
    if (!sheet) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sheet]);

  /* Focus confirm button when the sheet opens */
  useEffect(() => {
    if (!sheet) return;
    const id = window.setTimeout(() => confirmBtnRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [sheet]);

  /* Toast entrance */
  useEffect(() => {
    const node = toastRef.current;
    if (!node || prefersReducedMotion()) return;
    gsap.fromTo(node, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "back.out(1.8)", clearProps: "transform,opacity" });
  }, [toast]);

  const showToast = useCallback((message: string): void => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const bounceButton = (el: HTMLElement): void => {
    if (prefersReducedMotion()) return;
    gsap.fromTo(el, { scale: 0.9 }, { scale: 1, duration: 0.55, ease: "elastic.out(1.1, 0.45)", clearProps: "transform" });
  };

  const openAction = (action: ActionConfig, el: HTMLElement): void => {
    bounceButton(el);
    setSelectedOption(0);
    setSheet(action);
  };

  const confirmAction = (): void => {
    if (!sheet) return;
    const option = sheet.options[selectedOption] ?? sheet.options[0] ?? "";
    setSheet(null);
    showToast(sheet.toast(option));
  };

  return (
    <section className="space-y-5" aria-label="Halaman Dompet & Kartu">
      <div className="v12-stage-3d grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT — virtual card + balance + 3 actions */}
        <div className="min-w-0 lg:col-span-5">
          <article className="v12-carte v12-card-3d v12-glass-card flex flex-col gap-5 p-5 sm:p-6">
            <div className="v12-card-head">
              <div className="min-w-0">
                <p className="v12-card-label">Dompet Digital</p>
                <h2 className="v12-card-title">ELPIJI-X PAY</h2>
              </div>
              <span className="v12-chip is-primary">
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                {wallet.live ? "Live API" : "Aurora LPG"}
              </span>
            </div>

            <PayCard holderName={wallet.holderName} cardNumber={wallet.cardNumber} expiry={wallet.expiry} />

            <div className="min-w-0">
              <p className="v12-card-label">Saldo Aktif</p>
              <div className="mt-1.5 min-w-0 text-[30px] font-black leading-none tracking-[-0.035em] sm:text-[36px]" style={{ color: "var(--v12-text-primary)" }}>
                <SlotOdometer value={wallet.balance} prefix="Rp" replayKey={revealVersion} delay={0.18} />
              </div>
              <p className="mt-2 text-[11px] font-medium" style={{ color: "var(--v12-text-muted)" }}>
                Saldo mengendap aman di dompet ELPIJI-X · {wallet.holderName}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {ACTIONS.map((action) => (
                <button
                  key={action.kind}
                  type="button"
                  className={cn("v12-action-btn translate-x-0", action.kind === "kirim" && "is-primary")}
                  onClick={(event) => openAction(action, event.currentTarget)}
                  aria-label={`${action.label} — ${action.title}`}
                >
                  {action.icon}
                  <span>{action.label}</span>
                </button>
              ))}
            </div>
          </article>
        </div>

        {/* RIGHT — transaction history (9 rows, searchable) */}
        <div className="min-w-0 lg:col-span-7">
          <article className="v12-carte v12-card-3d v12-glass-card flex h-full min-w-0 flex-col p-5 sm:p-6">
            <div className="v12-card-head">
              <div className="min-w-0">
                <p className="v12-card-label">Mutasi Terbaru</p>
                <h2 className="v12-card-title">Riwayat Transaksi</h2>
              </div>
              <span className="v12-chip is-secondary">
                {filtered.length} dari {wallet.transactions.length} transaksi
              </span>
            </div>
            <p className="v12-card-sub">
              {query ? (
                <>
                  Hasil pencarian untuk <strong style={{ color: "var(--v12-accent-secondary)" }}>“{search.trim()}”</strong>
                </>
              ) : (
                "Sembilan transaksi terakhir · ikut tersaring oleh kolom pencarian di header."
              )}
            </p>

            <div ref={rowsRef} className="mt-3 flex flex-1 flex-col gap-1">
              {filtered.length > 0 ? (
                filtered.map((tx) => {
                  const meta = CATEGORY_META[tx.category];
                  return (
                    <div key={tx.id} className="v12-tx-row">
                      <span className={cn("v12-tx-icon", meta.tone)} aria-hidden="true">
                        {meta.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="v12-tx-title">{tx.title}</p>
                        <p className="v12-tx-sub">
                          {tx.subtitle} · {tx.time}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={cn("v12-tx-amount", tx.type === "income" ? "is-income" : "is-expense")}>
                          {tx.type === "income" ? "+" : "−"}
                          {formatRupiah(tx.amount)}
                        </p>
                        <p className="v12-tx-sub mt-0.5">{meta.label}</p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="v12-empty my-auto">
                  <ReceiptText className="h-6 w-6" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
                  <p>Tidak ada transaksi yang cocok dengan “{search.trim()}”.</p>
                  <p style={{ fontWeight: 500 }}>Coba kata kunci lain seperti “QRIS”, “tabung”, atau “setoran”.</p>
                </div>
              )}
            </div>

            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3"
              style={{ background: "var(--v12-surface-chip)", border: "1px solid var(--v12-border-subtle)" }}
            >
              <span className="v12-chip" style={{ color: "var(--v12-accent-positive)", background: "var(--v12-accent-primary-soft)", borderColor: "transparent" }}>
                Masuk +{formatRupiah(totals.income)}
              </span>
              <span className="v12-chip">
                Keluar −{formatRupiah(totals.expense)}
              </span>
              <span className="text-[10px] font-bold" style={{ color: "var(--v12-text-muted)" }}>
                Total {filtered.length} transaksi
              </span>
            </div>
          </article>
        </div>
      </div>

      {/* Action sheet */}
      {sheet
        ? createPortal(
            <div
              className="v12-sheet-backdrop"
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) setSheet(null);
              }}
            >
              <div className="v12-sheet" role="dialog" aria-modal="true" aria-labelledby="v12-sheet-title" aria-describedby="v12-sheet-desc">
                <div className="flex items-start justify-between gap-3">
                  <span className="v12-icon-tile" style={{ width: 44, height: 44, borderRadius: 16 }}>
                    {sheet.icon}
                  </span>
                  <button
                    type="button"
                    className="v12-icon-btn translate-x-0"
                    style={{ width: 36, height: 36 }}
                    onClick={() => setSheet(null)}
                    aria-label="Tutup panel aksi"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <h2 id="v12-sheet-title" className="mt-4 text-lg font-black tracking-[-0.02em]" style={{ color: "var(--v12-text-primary)" }}>
                  {sheet.title}
                </h2>
                <p id="v12-sheet-desc" className="mt-1 text-xs font-medium leading-relaxed" style={{ color: "var(--v12-text-muted)" }}>
                  {sheet.description}
                </p>

                <div className="mt-4 space-y-2" role="radiogroup" aria-label={`Pilihan ${sheet.title}`}>
                  {sheet.options.map((option, index) => {
                    const selected = index === selectedOption;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={cn("v12-option-btn translate-x-0", selected && "is-selected")}
                        onClick={() => setSelectedOption(index)}
                      >
                        <span className="v12-radio-dot" aria-hidden="true" />
                        <span className="flex-1">{option}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    className="v12-action-btn translate-x-0"
                    style={{ height: 48, flexDirection: "row", gap: 8 }}
                    onClick={() => setSheet(null)}
                  >
                    Batal
                  </button>
                  <button
                    ref={confirmBtnRef}
                    type="button"
                    className="v12-action-btn is-primary translate-x-0"
                    style={{ height: 48, flexDirection: "row", gap: 8 }}
                    onClick={confirmAction}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {sheet.cta}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Toast confirmation */}
      {toast
        ? createPortal(
            <div ref={toastRef} className="v12-toast" role="status" aria-live="polite">
              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
              <span>{toast}</span>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
