import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/format";

export interface EmptyCompactAction {
  label: string;
  onClick: () => void;
  solid?: boolean;
}

export interface V12EmptyCompactProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: EmptyCompactAction;
  /** `row` = banner mendatar (ikon + teks kiri, CTA kanan) untuk strip di bawah grid. */
  layout?: "column" | "row";
  className?: string;
}

/**
 * Empty state ringkas bersama untuk seluruh kartu V12.
 * Ikon dalam tile aksen peran + judul + penjelasan jujur + CTA satu klik.
 */
export function V12EmptyCompact({
  icon: Icon,
  title,
  description,
  action,
  layout = "column",
  className,
}: V12EmptyCompactProps) {
  return (
    <div
      className={cn("v12-empty-compact", layout === "row" && "is-row", className)}
      role="status"
      aria-live="polite"
    >
      <span className="v12-empty-icon" aria-hidden="true">
        <Icon className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <div className="v12-empty-copy">
        <p className="text-[12px] font-extrabold leading-snug text-[var(--v12-text-primary)]">{title}</p>
        <p className="max-w-[42ch] text-[10.5px] font-medium leading-relaxed text-[var(--v12-text-muted)]">
          {description}
        </p>
      </div>
      {action ? (
        <button
          type="button"
          className={cn("v12-cta-inline", action.solid && "is-solid")}
          onClick={action.onClick}
        >
          {action.label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
