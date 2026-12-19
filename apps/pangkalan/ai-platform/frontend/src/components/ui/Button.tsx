import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/format";
import { hapticPress } from "@/lib/native";
import { Loader2 } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "success";
type Size = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-teal/90 via-teal-soft/80 to-violet/80 text-void font-semibold shadow-[0_0_28px_rgba(0,245,212,0.28)] hover:shadow-[0_0_44px_rgba(0,245,212,0.42)] hover:brightness-110 border border-white/10",
  secondary:
    "bg-white/[0.06] text-slate-100 border border-white/10 hover:bg-white/[0.11] hover:border-teal/30",
  ghost: "bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent",
  danger:
    "bg-crimson/15 text-crimson border border-crimson/35 hover:bg-crimson/25 hover:shadow-[0_0_28px_rgba(255,59,107,0.25)]",
  outline:
    "bg-transparent text-teal border border-teal/40 hover:bg-teal/10 hover:shadow-[0_0_24px_rgba(0,245,212,0.2)]",
  success:
    "bg-emerald/15 text-emerald border border-emerald/35 hover:bg-emerald/25 hover:shadow-[0_0_28px_rgba(16,185,129,0.22)]",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-xs gap-1.5 rounded-xl",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-[3.25rem] px-7 text-base gap-2.5 rounded-2xl",
  icon: "h-11 w-11 rounded-xl justify-center",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = "primary",
    size = "md",
    loading = false,
    icon,
    trailingIcon,
    block,
    children,
    disabled,
    type = "button",
    onClick,
    ...props
  },
  ref,
) {
  const handleClick: typeof onClick = (event) => {
    if (!disabled && !loading) void hapticPress();
    onClick?.(event);
  };
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      onClick={handleClick}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-medium tracking-tight transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
      {!loading && trailingIcon}
    </button>
  );
});
