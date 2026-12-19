import { cn } from "@/lib/format";

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  size = "md",
  className,
}: {
  options: { value: T; label: string; icon?: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-white/10 bg-void/50 p-1",
        className,
      )}
      role="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-lg font-medium transition-all duration-200",
              size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-9 px-3.5 text-xs",
              active
                ? "bg-gradient-to-r from-teal/20 to-cyber/15 text-teal shadow-[0_0_18px_rgba(0,245,212,0.12)]"
                : "text-slate-400 hover:text-slate-200",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
