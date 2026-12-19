import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCcw } from "lucide-react";
import { cn } from "@/lib/format";
import { Button } from "./Button";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} />;
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-slate-400", className)}>
      <Loader2 className="h-4 w-4 animate-spin" />
      {label ? <span className="text-xs">{label}</span> : null}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-500">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      {description ? <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-crimson/20 bg-crimson/5 px-6 py-12 text-center", className)}>
      <AlertTriangle className="mb-3 h-7 w-7 text-crimson" />
      <p className="max-w-md text-sm text-slate-300">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-4" icon={<RefreshCcw className="h-3.5 w-3.5" />} onClick={onRetry}>
          Coba lagi
        </Button>
      ) : null}
    </div>
  );
}

export function PageLoader({ label = "Menyinkronkan telemetry..." }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4">
      <div className="relative h-16 w-16">
        <span className="absolute inset-0 animate-pulse-ring rounded-full border border-teal/50" />
        <span className="absolute inset-2 animate-[spinSlow_2.8s_linear_infinite] rounded-full border-2 border-transparent border-t-teal border-r-cyber/50" />
        <span className="absolute inset-5 rounded-full bg-teal/20 blur-md" />
      </div>
      <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">{label}</p>
    </div>
  );
}
