import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  BrainCircuit,
  CornerDownLeft,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Map,
  NotebookPen,
  Plus,
  Repeat,
  Search,
  Settings,
  Sparkles,
  Target,
  Volume2,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  group: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

export function CommandPalette() {
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const toggleAudio = useUiStore((state) => state.toggleAudio);
  const audioEnabled = useUiStore((state) => state.audioEnabled);
  const navStyle = useUiStore((state) => state.navStyle);
  const setNavStyle = useUiStore((state) => state.setNavStyle);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  const commands: CommandItem[] = useMemo(
    () => [
      { id: "dashboard", label: "Dashboard Telemetry", hint: "Command center", group: "Navigasi", icon: LayoutDashboard, run: () => go("/app") },
      { id: "transactions", label: "Buka Ledger Transaksi", hint: "CRUD & filter", group: "Navigasi", icon: ArrowLeftRight, run: () => go("/app/transactions") },
      { id: "new-tx", label: "Catat Transaksi Baru", hint: "Form cepat", group: "Aksi", icon: Plus, run: () => go("/app/transactions?new=1") },
      { id: "budgets", label: "Budget Matrix", hint: "Guardrail kategori", group: "Navigasi", icon: Wallet, run: () => go("/app/budgets") },
      { id: "goals", label: "Savings Targets", hint: "Progress ring", group: "Navigasi", icon: Target, run: () => go("/app/goals") },
      { id: "recurring", label: "Recurring Rules", hint: "Otomasi tagihan", group: "Navigasi", icon: Repeat, run: () => go("/app/recurring") },
      { id: "lisa", label: "Tanya LISA AI", hint: "Chat + SSE stream", group: "Intelligence", icon: Sparkles, run: () => go("/app/lisa") },
      { id: "ml", label: "ML Analytics Studio", hint: "Forecast · anomaly · persona", group: "Intelligence", icon: BrainCircuit, run: () => go("/app/ml") },
      { id: "reports", label: "Reports & Audit Trail", hint: "Monthly statement", group: "System", icon: Search, run: () => go("/app/reports") },
      { id: "pangkalan", label: "Pangkalan Network Map", hint: "Leaflet · reseller · route", group: "Operasional", icon: Map, run: () => go("/app/pangkalan") },
      { id: "payments", label: "Payment Hub", hint: "Midtrans · Xendit · top up", group: "Operasional", icon: CreditCard, run: () => go("/app/payments") },
      { id: "notes", label: "Journal & Notes", hint: "Tiptap rich text · autosave", group: "Operasional", icon: NotebookPen, run: () => go("/app/notes") },
      { id: "settings", label: "Preferences & Nav Lab", hint: "6 navigation styles", group: "System", icon: Settings, run: () => go("/app/settings") },
      {
        id: "nav-style",
        label: "Ganti Gaya Navigasi",
        hint: `Sekarang: ${navStyle.replace(/_/g, " ")}`,
        group: "Aksi",
        icon: Sparkles,
        run: () => {
          const styles = ["liquid_glass", "neon_lens", "bounce", "neon_wave", "spotlight", "floating_button"] as const;
          setNavStyle(styles[(styles.indexOf(navStyle) + 1) % styles.length]);
          sfx.play("morph");
          setOpen(false);
        },
      },
      {
        id: "audio",
        label: audioEnabled ? "Matikan Audio SFX" : "Nyalakan Audio SFX",
        hint: "Web Audio procedural",
        group: "Aksi",
        icon: Volume2,
        run: () => {
          toggleAudio();
          sfx.play("toggle");
          setOpen(false);
        },
      },
      {
        id: "logout",
        label: "Keluar dari Sesi",
        hint: "Kembali ke auth",
        group: "System",
        icon: LogOut,
        run: () => {
          logout();
          setOpen(false);
          navigate("/auth");
        },
      },
    ],
    [audioEnabled, navStyle, navigate, setNavStyle, setOpen, toggleAudio, logout],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return commands;
    return commands.filter(
      (command) =>
        command.label.toLowerCase().includes(term) ||
        command.hint.toLowerCase().includes(term) ||
        command.group.toLowerCase().includes(term),
    );
  }, [commands, query]);

  useEffect(() => {
    setIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((current) => (filtered.length ? (current + 1) % filtered.length : 0));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((current) => (filtered.length ? (current - 1 + filtered.length) % filtered.length : 0));
      }
      if (event.key === "Enter") {
        event.preventDefault();
        const command = filtered[index];
        if (command) {
          sfx.play("click");
          command.run();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, index, open, setOpen]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const element = container.querySelector<HTMLElement>(`[data-index="${index}"]`);
    element?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]">
          <motion.button
            type="button"
            aria-label="Tutup command palette"
            className="absolute inset-0 bg-void/70 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="glass neon-border relative z-10 w-full max-w-xl overflow-hidden rounded-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/8 px-4">
              <Search className="h-4 w-4 text-teal" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari aksi, halaman, atau perintah..."
                className="h-14 w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[9px] text-slate-500">ESC</span>
            </div>
            <div ref={listRef} className="max-h-[52dvh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada perintah yang cocok.</p>
              ) : (
                filtered.map((command, commandIndex) => {
                  const previous = filtered[commandIndex - 1];
                  const showGroup = !previous || previous.group !== command.group;
                  const active = commandIndex === index;
                  const Icon = command.icon;
                  return (
                    <div key={command.id}>
                      {showGroup ? <p className="label-eyebrow px-3 pb-1 pt-3">{command.group}</p> : null}
                      <button
                        type="button"
                        data-index={commandIndex}
                        onMouseEnter={() => setIndex(commandIndex)}
                        onClick={() => command.run()}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                          active ? "bg-teal/10 text-white" : "text-slate-300 hover:bg-white/[0.04]",
                        )}
                      >
                        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border", active ? "border-teal/30 bg-teal/15 text-teal" : "border-white/8 bg-white/[0.03] text-slate-500")}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{command.label}</span>
                          <span className="block truncate text-[11px] text-slate-500">{command.hint}</span>
                        </span>
                        {active ? <CornerDownLeft className="h-3.5 w-3.5 text-teal/70" /> : null}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/8 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-600">
              <span>↑↓ navigasi · ↵ pilih</span>
              <span>E-LPG RAYHAN · ⌘K</span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
