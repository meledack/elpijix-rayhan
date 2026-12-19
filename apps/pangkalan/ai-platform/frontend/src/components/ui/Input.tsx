import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/format";

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      {label ? (
        <span className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          {label}
          {hint ? <span className="font-normal normal-case tracking-normal text-slate-500">{hint}</span> : null}
        </span>
      ) : null}
      {children}
      {error ? <span className="mt-1.5 block text-xs text-crimson">{error}</span> : null}
    </label>
  );
}

const baseField =
  "w-full rounded-xl border border-white/10 bg-void/50 px-3.5 text-sm text-slate-100 placeholder:text-slate-500 shadow-inner shadow-black/20 transition-colors focus:border-teal/50 focus:bg-void/70 focus:outline-none focus:ring-1 focus:ring-teal/30 disabled:cursor-not-allowed disabled:opacity-50";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leading?: ReactNode;
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, leading, trailing, ...props },
  ref,
) {
  if (leading || trailing) {
    return (
      <div className="relative">
        {leading ? (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
            {leading}
          </span>
        ) : null}
        <input
          ref={ref}
          className={cn(baseField, "h-11", leading && "pl-10", trailing && "pr-10", className)}
          {...props}
        />
        {trailing ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">{trailing}</span>
        ) : null}
      </div>
    );
  }
  return <input ref={ref} className={cn(baseField, "h-11", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 3, ...props }, ref) {
    return <textarea ref={ref} rows={rows} className={cn(baseField, "resize-none py-2.5", className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <div className="relative">
        <select
          ref={ref}
          className={cn(
            baseField,
            "h-11 appearance-none pr-9 [&>option]:bg-obsidian [&>option]:text-slate-100",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <svg
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden
        >
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  },
);

export const NumberInput = forwardRef<HTMLInputElement, InputProps>(function NumberInput(props, ref) {
  return <Input ref={ref} inputMode="numeric" autoComplete="off" {...props} />;
});
