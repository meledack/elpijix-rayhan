import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "modal" | "sheet";
  accent?: "teal" | "crimson" | "violet";
}

const sizes = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

const accentLine = {
  teal: "from-teal/70",
  crimson: "from-crimson/70",
  violet: "from-violet/70",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "modal",
  accent = "teal",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
          <motion.button
            type="button"
            aria-label="Tutup dialog"
            className="absolute inset-0 bg-void/75 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            initial={
              variant === "sheet" ? { y: "100%", opacity: 0.7 } : { y: 24, opacity: 0, scale: 0.97 }
            }
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={variant === "sheet" ? { y: "100%", opacity: 0.7 } : { y: 16, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={cn(
              "glass relative z-10 w-full overflow-hidden rounded-t-3xl border-white/10 sm:rounded-2xl",
              sizes[size],
              variant === "sheet" ? "max-h-[92dvh] pb-[env(safe-area-inset-bottom)]" : "max-h-[90dvh]",
              "mx-0 sm:mx-4",
            )}
          >
            <div className={cn("h-px w-full bg-gradient-to-r to-transparent", accentLine[accent])} />
            {title ? (
              <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
                  {description ? <p className="mt-1 text-xs text-slate-400">{description}</p> : null}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="touch-target flex items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label="Tutup"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            ) : null}
            <div className={cn("overflow-y-auto px-5 sm:px-6", title ? "pb-2" : "pt-5", "max-h-[70dvh]")}>{children}</div>
            {footer ? (
              <div className="flex items-center justify-end gap-2 border-t border-white/5 px-5 py-4 sm:px-6">{footer}</div>
            ) : (
              <div className="h-3" />
            )}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
