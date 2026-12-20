import gsap from "gsap";
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { prefersReducedMotion } from "../../../hooks/useV12Transition";
import { cn } from "../../../lib/format";

interface VirtualWalletCardProps {
  holderName: string;
  cardNumberMasked: string;
  cardNumberFull: string;
  expiry: string;
  revealed: boolean;
  revealVersion: number;
  onToggleReveal: () => void;
  className?: string;
}

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

/**
 * Kartu virtual ELPIJI-X PAY — anchor gradient, orb, glint kursor, sheen satu kali
 * per `revealVersion`, tilt pointer ±8° X / ±10° Y, dan toggle nomor kartu.
 */
export function VirtualWalletCard({
  holderName,
  cardNumberMasked,
  cardNumberFull,
  expiry,
  revealed,
  revealVersion,
  onToggleReveal,
  className,
}: VirtualWalletCardProps) {
  const hasCardNumber = cardNumberFull.trim().length > 0;
  const cardLabel = revealed && hasCardNumber ? cardNumberFull : cardNumberMasked.trim();
  const displayHolder = holderName.trim() || "—";
  const displayExpiry = expiry.trim() || "—";
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);

  useEffect(() => {
    const card = cardRef.current;
    return () => {
      if (card) gsap.killTweensOf(card);
    };
  }, []);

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
    card.classList.add("is-tilting");
    gsap.to(card, {
      rotateX: -ny * 8,
      rotateY: nx * 10,
      scale: 1.02,
      transformPerspective: 900,
      duration: 0.28,
      ease: "power2.out",
      overwrite: "auto",
    });
    card.style.setProperty("--v12-wallet-glare-x", `${(((nx + 1) / 2) * 100).toFixed(1)}%`);
    card.style.setProperty("--v12-wallet-glare-y", `${(((ny + 1) / 2) * 100).toFixed(1)}%`);
    card.style.setProperty("--v12-wallet-glint-x", `${(nx * 16).toFixed(1)}%`);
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
    card.style.setProperty("--v12-wallet-glint-x", "-16%");
    card.style.setProperty("--v12-wallet-glare-x", "50%");
    card.style.setProperty("--v12-wallet-glare-y", "50%");
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onToggleReveal();
  };

  return (
    <div
      ref={stageRef}
      className="v12-wallet-stage w-full"
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerCancel={handleLeave}
    >
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        aria-pressed={revealed}
        aria-label={
          hasCardNumber
            ? `Kartu virtual ELPIJI-X PAY ${cardNumberMasked} atas nama ${displayHolder}. Klik untuk ${revealed ? "menyembunyikan" : "menampilkan"} nomor kartu.`
            : "Kartu virtual ELPIJI-X PAY. Nomor kartu belum tersedia."
        }
        data-v12-wallet-card="1"
        onClick={onToggleReveal}
        onKeyDown={handleKeyDown}
        className={cn(
          "v12-wallet-card v12-carte v12-card-3d relative aspect-[1.586/1] w-full cursor-pointer select-none overflow-hidden rounded-[24px] border border-white/15 p-6 sm:p-7",
          className,
        )}
      >
        <span className="v12-wallet-wash" aria-hidden="true" />
        <span className="v12-wallet-orb pointer-events-none absolute -right-8 top-6 h-48 w-48 rounded-full" aria-hidden="true" />
        <span className="v12-wallet-glint" aria-hidden="true" />
        <span className="v12-wallet-glare" aria-hidden="true" />
        <span key={`wallet-sheen-${revealVersion}`} className="v12-wallet-sheen" aria-hidden="true" />

        <div className="relative z-10 flex h-full flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <span className="v12-wallet-chip relative h-[34px] w-[46px] overflow-hidden rounded-[7px]" aria-hidden="true">
              <svg viewBox="0 0 46 34" className="h-full w-full" fill="none">
                <rect x="0.5" y="0.5" width="45" height="33" rx="6.5" stroke="var(--v12-card-chip-line)" />
                <path
                  d="M1 11h13M1 23h13M32 11h13M32 23h13M15 1v32M31 1v32M15 17h16"
                  stroke="var(--v12-card-chip-line)"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
                <rect x="18" y="11" width="10" height="12" rx="2.5" stroke="var(--v12-card-chip-line)" strokeWidth="1.1" />
              </svg>
            </span>
            <span className="text-[20px] font-extrabold leading-none tracking-tight text-[var(--v12-text-inverse)] opacity-95 sm:text-[22px]">
              elpijix
            </span>
          </div>

          {cardLabel ? (
            <p className="v12-wallet-number whitespace-nowrap text-[20px] font-semibold tracking-[0.14em] text-[var(--v12-text-inverse)] sm:text-[23px]">
              {cardLabel}
            </p>
          ) : (
            <p className="v12-wallet-number text-[14px] font-semibold tracking-[0.04em] text-[var(--v12-text-inverse)] opacity-85 sm:text-[16px]">
              Nomor kartu belum tersedia
            </p>
          )}

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--v12-on-anchor-muted)]">PEMEGANG</p>
              <p className="mt-0.5 truncate text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--v12-text-inverse)] sm:text-[12px]">
                {displayHolder}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--v12-on-anchor-muted)]">BERLAKU</p>
              <p className="v12-tabular mt-0.5 text-[11px] font-extrabold tracking-[0.08em] text-[var(--v12-text-inverse)] sm:text-[12px]">
                {displayExpiry}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
