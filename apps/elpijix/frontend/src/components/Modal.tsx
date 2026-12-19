import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export function Modal({ open, title, onClose, children, size = "md" }: { open: boolean; title: string; onClose: () => void; children: ReactNode; size?: "md" | "lg" | "sm" }) {
  useEffect(() => { if (!open) return; const key = (event: KeyboardEvent): void => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [open, onClose]);
  return (
    <AnimatePresence>
      {open ? <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.section className={`card max-h-[88dvh] w-full overflow-y-auto p-5 shadow-lift ${size === "lg" ? "max-w-3xl" : size === "sm" ? "max-w-md" : "max-w-xl"}`} role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 16, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: .98 }} onClick={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between gap-4"><h2 className="text-lg font-bold text-slate-950">{title}</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Tutup"><X className="h-4 w-4" /></button></div>
          {children}
        </motion.section>
      </motion.div> : null}
    </AnimatePresence>
  );
}
