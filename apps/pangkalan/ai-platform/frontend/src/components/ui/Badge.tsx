import type { ReactNode } from "react";
import { cn } from "@/lib/format";

type Tone = "teal" | "crimson" | "amber" | "violet" | "emerald" | "slate" | "blue";

const tones: Record<Tone, string> = {
  teal: "border-teal/30 bg-teal/10 text-teal",
  crimson: "border-crimson/30 bg-crimson/10 text-crimson",
  amber: "border-amber/30 bg-amber/10 text-amber",
  violet: "border-violet/30 bg-violet/10 text-violet-300",
  emerald: "border-emerald/30 bg-emerald/10 text-emerald",
  slate: "border-white/10 bg-white/5 text-slate-300",
  blue: "border-cyber/30 bg-cyber/10 text-cyber",
};

export function Badge({
  children,
  tone = "slate",
  pulse = false,
  className,
  icon,
}: {
  children: ReactNode;
  tone?: Tone;
  pulse?: boolean;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em]",
        tones[tone],
        className,
      )}
    >
      {pulse ? <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" /></span> : icon}
      {children}
    </span>
  );
}
