import { cn } from "@/lib/format";

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-300 disabled:opacity-40",
        checked ? "border-teal/40 bg-teal/25" : "border-white/10 bg-white/5",
        className,
      )}
    >
      <span
        className={cn(
          "ml-0.5 inline-block h-6 w-6 transform rounded-full shadow-lg transition-transform duration-300",
          checked
            ? "translate-x-5 bg-gradient-to-br from-teal to-teal-soft shadow-[0_0_16px_rgba(0,245,212,0.55)]"
            : "translate-x-0 bg-slate-400",
        )}
      />
    </button>
  );
}
