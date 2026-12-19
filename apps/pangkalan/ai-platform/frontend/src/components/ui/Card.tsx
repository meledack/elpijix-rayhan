import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/format";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  accent?: "teal" | "emerald" | "crimson" | "violet" | "amber" | "none";
  padded?: boolean;
  hover?: boolean;
  children: ReactNode;
}

const accentRing: Record<NonNullable<CardProps["accent"]>, string> = {
  teal: "before:bg-gradient-to-b before:from-teal/80 before:via-teal-soft/30 before:to-transparent",
  emerald: "before:bg-gradient-to-b before:from-emerald/80 before:via-emerald/30 before:to-transparent",
  crimson: "before:bg-gradient-to-b before:from-crimson/80 before:via-crimson/30 before:to-transparent",
  violet: "before:bg-gradient-to-b before:from-violet/80 before:via-violet/30 before:to-transparent",
  amber: "before:bg-gradient-to-b before:from-amber/80 before:via-amber/30 before:to-transparent",
  none: "before:hidden",
};

export function Card({ className, accent = "none", padded = true, hover = false, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "glass relative overflow-hidden rounded-2xl",
        "before:pointer-events-none before:absolute before:inset-y-4 before:left-0 before:w-px before:content-['']",
        accentRing[accent],
        hover && "glass-hover",
        padded && "p-5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  eyebrow,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  eyebrow?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="label-eyebrow mb-1.5">{eyebrow}</p> : null}
        <h3 className="truncate text-base font-semibold text-slate-100">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
