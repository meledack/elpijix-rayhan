import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useUiStore, type ToastTone } from "@/stores/uiStore";
import { cn } from "@/lib/format";

const toneStyles: Record<ToastTone, { wrap: string; icon: JSX.Element }> = {
  info: { wrap: "border-cyber/30 bg-cyber/10", icon: <Info className="h-4 w-4 text-cyber" /> },
  success: { wrap: "border-emerald/30 bg-emerald/10", icon: <CheckCircle2 className="h-4 w-4 text-emerald" /> },
  error: { wrap: "border-crimson/30 bg-crimson/10", icon: <AlertTriangle className="h-4 w-4 text-crimson" /> },
  warning: { wrap: "border-amber/30 bg-amber/10", icon: <AlertTriangle className="h-4 w-4 text-amber" /> },
};

export function ToastViewport() {
  const toasts = useUiStore((state) => state.toasts);
  const dismiss = useUiStore((state) => state.dismissToast);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[120] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
      <AnimatePresence>
        {toasts.map((toast) => {
          const tone = toneStyles[toast.tone];
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 32, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className={cn(
                "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-xl",
                "bg-obsidian/90",
                tone.wrap,
              )}
            >
              <span className="mt-0.5">{tone.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-100">{toast.title}</p>
                {toast.description ? <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{toast.description}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="text-slate-500 transition-colors hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
