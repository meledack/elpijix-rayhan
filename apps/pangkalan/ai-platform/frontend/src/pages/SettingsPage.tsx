import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AudioLines,
  BadgeCheck,
  Bell,
  Check,
  ChevronRight,
  Cpu,
  Database,
  Gauge,
  Globe,
  Layers,
  LogOut,
  MonitorSmartphone,
  Palette,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Volume2,
  VolumeX,
  Wand2,
  Wifi,
  Zap,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";
import { CloudBackupCard } from "@/components/settings/CloudBackupCard";
import { authApi, metaApi } from "@/lib/api";
import { extractErrorMessage, getApiBaseUrl, normalizeBaseUrl, setApiBaseUrl } from "@/lib/client";
import { NAV_STYLES } from "@/lib/constants";
import { cn, amountInputValue, formatCurrency, parseAmountInput } from "@/lib/format";
import { isNativePlatform, nativePlatform } from "@/lib/native";
import { sfx } from "@/lib/audio";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import { useChatStore } from "@/stores/chatStore";
import type { NavStyleMode } from "@/lib/types";

const NAV_ICONS: Record<NavStyleMode, typeof Layers> = {
  liquid_glass: Layers,
  neon_lens: Zap,
  bounce: Gauge,
  neon_wave: AudioLines,
  spotlight: Wand2,
  floating_button: Sparkles,
};

function NavPreview({ mode }: { mode: NavStyleMode }) {
  const base = "flex h-7 w-full items-center justify-between gap-0.5 rounded-lg border px-1.5";
  const dot = (active: boolean, index: number) => (
    <span
      key={index}
      className={cn(
        "h-1.5 rounded-full transition-all",
        active ? "w-4" : "w-1.5",
        mode === "liquid_glass" && (active ? "bg-white shadow-[0_0_6px_rgba(255,255,255,0.7)]" : "bg-white/30"),
        mode === "neon_lens" && (active ? "bg-teal shadow-[0_0_10px_rgba(0,245,212,0.9)]" : "bg-teal/15"),
        mode === "bounce" && (active ? "relative -top-1 bg-teal shadow-[0_0_8px_rgba(0,245,212,0.8)]" : "bg-white/20"),
        mode === "neon_wave" && (active ? "bg-violet shadow-[0_0_8px_rgba(139,92,246,0.9)]" : "bg-violet/15"),
        mode === "spotlight" && (active ? "bg-white shadow-[0_0_12px_rgba(0,245,212,0.9)]" : "bg-white/20"),
        mode === "floating_button" && (active ? "relative -top-1 bg-amber shadow-[0_0_8px_rgba(245,158,11,0.8)]" : "bg-white/15"),
      )}
    />
  );
  return (
    <div
      className={cn(
        base,
        mode === "liquid_glass" && "border-white/15 bg-white/[0.08] backdrop-blur",
        mode === "neon_lens" && "border-teal/30 bg-teal/[0.06]",
        mode === "bounce" && "border-white/8 bg-void/60",
        mode === "neon_wave" && "border-violet/25 bg-violet/[0.05]",
        mode === "spotlight" && "border-white/8 bg-gradient-to-r from-white/[0.02] via-white/[0.12] to-white/[0.02]",
        mode === "floating_button" && "border-white/8 bg-void/70",
      )}
    >
      {[0, 1, 2, 3, 4].map((index) => dot(index === 1, index))}
    </div>
  );
}

export function SettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const updateUser = useAuthStore((state) => state.updateUser);
  const navStyle = useUiStore((state) => state.navStyle);
  const setNavStyle = useUiStore((state) => state.setNavStyle);
  const audioEnabled = useUiStore((state) => state.audioEnabled);
  const toggleAudio = useUiStore((state) => state.toggleAudio);
  const burstMode = useUiStore((state) => state.burstMode);
  const toggleBurst = useUiStore((state) => state.toggleBurst);
  const pushToast = useUiStore((state) => state.pushToast);
  const resetChat = useChatStore((state) => state.reset);

  const [name, setName] = useState(user?.name ?? "");
  const [incomeTarget, setIncomeTarget] = useState(amountInputValue(user?.monthly_income_target ?? 0));
  const [expenseLimit, setExpenseLimit] = useState(amountInputValue(user?.monthly_expense_limit ?? 0));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [baseUrl, setBaseUrl] = useState(getApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<"unknown" | "ok" | "fail">("unknown");
  const [healthLabel, setHealthLabel] = useState("belum diuji");
  const [baseError, setBaseError] = useState<string | null>(null);

  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setIncomeTarget(amountInputValue(user.monthly_income_target));
      setExpenseLimit(amountInputValue(user.monthly_expense_limit));
    }
  }, [user]);

  const platform = useMemo(() => (isNativePlatform() ? nativePlatform() : "web"), []);
  const activeNav = NAV_STYLES.find((style) => style.value === navStyle) ?? NAV_STYLES[0];

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setProfileError(null);
    if (name.trim().length < 2) {
      setProfileError("Nama minimal 2 karakter.");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await authApi.updatePreferences({
        name: name.trim(),
        monthly_income_target: parseAmountInput(incomeTarget),
        monthly_expense_limit: parseAmountInput(expenseLimit),
      });
      updateUser(updated);
      sfx.play("success");
      pushToast({ tone: "success", title: "Profil diperbarui", description: "Limit dan target bulanan tersimpan." });
    } catch (error) {
      const message = extractErrorMessage(error);
      setProfileError(message);
      sfx.play("error");
    } finally {
      setSavingProfile(false);
    }
  };

  const chooseNavStyle = async (style: NavStyleMode) => {
    setNavStyle(style);
    sfx.play("navigate");
    try {
      const updated = await authApi.updatePreferences({ preferred_nav_style: style });
      updateUser(updated);
      pushToast({ tone: "info", title: "Nav style tersimpan", description: NAV_STYLES.find((item) => item.value === style)?.label });
    } catch {
      pushToast({ tone: "warning", title: "Gaya diterapkan lokal", description: "Preferensi gagal disimpan ke server." });
    }
  };

  const testConnection = async () => {
    setTesting(true);
    setBaseError(null);
    const previous = getApiBaseUrl();
    const normalized = normalizeBaseUrl(baseUrl);
    try {
      setApiBaseUrl(normalized);
      const result = await metaApi.health();
      setHealth(result.status === "ok" || result.status === "healthy" ? "ok" : "ok");
      setHealthLabel(`online · ${normalized}`);
      setBaseUrl(normalized);
      sfx.play("success");
      pushToast({ tone: "success", title: "Koneksi berhasil", description: normalized });
    } catch (error) {
      setApiBaseUrl(previous);
      setHealth("fail");
      setHealthLabel("offline");
      setBaseError(extractErrorMessage(error));
      sfx.play("error");
    } finally {
      setTesting(false);
    }
  };

  const clearCache = () => {
    const keep = ["elpg-rayhan-auth-token", "elpg-rayhan-user", "elpg-rayhan-api-base"];
    try {
      const keys: string[] = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && !keep.includes(key)) keys.push(key);
      }
      keys.forEach((key) => localStorage.removeItem(key));
      pushToast({ tone: "success", title: "Cache lokal dibersihkan", description: `${keys.length} entri dihapus, sesi login dipertahankan.` });
      sfx.play("toggle");
    } catch {
      pushToast({ tone: "error", title: "Gagal membersihkan cache" });
    }
  };

  const resetLisaSession = async () => {
    await resetChat();
    setResetConfirm(false);
    sfx.play("toggle");
    pushToast({ tone: "success", title: "Sesi LISA direset", description: "Riwayat chat server dan lokal dibersihkan." });
  };

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-white/[0.045] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-teal/25 bg-gradient-to-br from-teal/15 to-violet/10 font-display text-xl font-bold text-teal">
                {(user?.name ?? "R").slice(0, 1).toUpperCase()}
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-void bg-emerald">
                <Check className="h-3 w-3 text-void" />
              </span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">{user?.name ?? "Pengguna"}</h2>
                <Badge tone="teal">{platform}</Badge>
              </div>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500">{user?.email ?? "—"}</p>
              <p className="mt-1 flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
                <BadgeCheck className="h-3 w-3 text-teal" /> akun terverifikasi lokal · {user?.currency ?? "IDR"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-white/8 bg-void/40 px-3 py-2">
              <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">Nav style</p>
              <p className="text-[11px] font-medium text-slate-200">{activeNav.label}</p>
            </div>
            <Button variant="secondary" size="sm" icon={<Palette className="h-3.5 w-3.5" />} onClick={() => document.getElementById("nav-style-section")?.scrollIntoView({ behavior: "smooth" })}>
              Kustom
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Card padded={false} className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-teal" />
            <div>
              <p className="label-eyebrow">Identity & limits</p>
              <h3 className="text-sm font-semibold text-slate-100">Profil finansial</h3>
            </div>
          </div>
          <form onSubmit={saveProfile} className="mt-4 space-y-4">
            <div>
              <label htmlFor="settings-name" className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                Nama lengkap
              </label>
              <Input id="settings-name" value={name} onChange={(event) => setName(event.target.value)} leading={<User className="h-4 w-4" />} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-income" className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                  Target income / bulan
                </label>
                <Input
                  id="settings-income"
                  inputMode="numeric"
                  value={incomeTarget}
                  onChange={(event) => setIncomeTarget(amountInputValue(parseAmountInput(event.target.value)))}
                  leading={<span className="font-mono text-[10px]">Rp</span>}
                />
              </div>
              <div>
                <label htmlFor="settings-expense" className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                  Limit expense / bulan
                </label>
                <Input
                  id="settings-expense"
                  inputMode="numeric"
                  value={expenseLimit}
                  onChange={(event) => setExpenseLimit(amountInputValue(parseAmountInput(event.target.value)))}
                  leading={<span className="font-mono text-[10px]">Rp</span>}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">Ringkasan limit</p>
                <p className="mt-0.5 truncate text-[10px] text-slate-400">
                  Income {formatCurrency(parseAmountInput(incomeTarget))} · Expense {formatCurrency(parseAmountInput(expenseLimit))}
                </p>
              </div>
              <Badge tone="slate">IDR</Badge>
            </div>
            {profileError ? <div className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2 text-xs text-crimson">{profileError}</div> : null}
            <div className="flex items-center justify-between">
              <p className="max-w-[210px] text-[9px] leading-relaxed text-slate-600">
                Limit dipakai untuk alert LISA, budget guardrails, dan skor kesehatan finansial.
              </p>
              <Button type="submit" size="sm" loading={savingProfile} icon={<Save className="h-3.5 w-3.5" />}>
                Simpan profil
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-violet-300" />
              <div>
                <p className="label-eyebrow">Experience</p>
                <h3 className="text-sm font-semibold text-slate-100">Audio & motion</h3>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  {audioEnabled ? <Volume2 className="h-4 w-4 text-teal" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
                  <div>
                    <p className="text-[11px] font-medium text-slate-200">Web Audio SFX</p>
                    <p className="text-[9px] text-slate-500">Klik, sukses, navigasi, coin, morph</p>
                  </div>
                </div>
                <Toggle checked={audioEnabled} onChange={() => { toggleAudio(); sfx.play("toggle"); }} label="Audio" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-200">Burst animations</p>
                    <p className="text-[9px] text-slate-500">Efek partikel berlebih pada interaksi</p>
                  </div>
                </div>
                <Toggle checked={burstMode} onChange={() => { toggleBurst(); sfx.play("toggle"); }} label="Burst" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-teal" />
                  <div>
                    <p className="text-[11px] font-medium text-slate-200">Budget alerts</p>
                    <p className="text-[9px] text-slate-500">Notifikasi saat ambang budget terlampaui</p>
                  </div>
                </div>
                <Badge tone="emerald">aktif</Badge>
              </div>
            </div>
          </Card>

          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-teal" />
              <div>
                <p className="label-eyebrow">Connectivity</p>
                <h3 className="text-sm font-semibold text-slate-100">API base URL</h3>
              </div>
              <div className="ml-auto">
                <Badge tone={health === "ok" ? "emerald" : health === "fail" ? "crimson" : "slate"}>
                  {health === "ok" ? <Wifi className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                  {healthLabel}
                </Badge>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="http://192.168.1.10:8100"
                leading={<Server className="h-4 w-4" />}
                className="font-mono text-xs"
              />
              <Button variant="secondary" size="sm" loading={testing} onClick={() => void testConnection()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
                Tes
              </Button>
            </div>
            {baseError ? <p className="mt-2 rounded-lg border border-crimson/20 bg-crimson/5 px-2.5 py-2 text-[10px] leading-relaxed text-crimson">{baseError}</p> : null}
            <p className="mt-2 text-[9px] leading-relaxed text-slate-600">
              Web desktop memakai host yang sama. Android emulator default ke 10.0.2.2; perangkat fisik gunakan IP LAN backend (port 8100) dan pastikan server bind ke 0.0.0.0.
            </p>
          </Card>
        </div>
      </div>

      <CloudBackupCard />

      <Card padded={false} className="p-4 sm:p-5" id="nav-style-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-violet-300" />
            <div>
              <p className="label-eyebrow">Six animated navigation systems</p>
              <h3 className="text-sm font-semibold text-slate-100">Nav style engine</h3>
            </div>
          </div>
          <Badge tone="violet">{activeNav.label}</Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {NAV_STYLES.map((style) => {
            const Icon = NAV_ICONS[style.value];
            const active = navStyle === style.value;
            return (
              <button
                key={style.value}
                type="button"
                onClick={() => void chooseNavStyle(style.value)}
                className={cn(
                  "group rounded-xl border p-2.5 text-left transition-all",
                  active ? "border-teal/40 bg-teal/[0.07]" : "border-white/8 bg-white/[0.015] hover:border-white/20",
                )}
              >
                <div className="mb-2 flex items-center justify-between">
                  <Icon className={cn("h-3.5 w-3.5", active ? "text-teal" : "text-slate-500")} />
                  {active ? <Check className="h-3 w-3 text-teal" /> : <ChevronRight className="h-3 w-3 text-slate-700 transition-transform group-hover:translate-x-0.5" />}
                </div>
                <NavPreview mode={style.value} />
                <p className={cn("mt-2 text-[10px] font-semibold", active ? "text-teal" : "text-slate-300")}>{style.label}</p>
                <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-slate-600">{style.hint}</p>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
          <Sparkles className="h-3 w-3 text-teal" /> preferensi disinkronkan ke profil · berlaku di desktop dan mobile
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card padded={false} className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-teal" />
            <div>
              <p className="label-eyebrow">Runtime</p>
              <h3 className="text-sm font-semibold text-slate-100">Platform telemetry</h3>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { label: "Platform", value: platform, icon: Smartphone },
              { label: "Frontend", value: "React + Vite", icon: MonitorSmartphone },
              { label: "Backend", value: "FastAPI 8100", icon: Server },
              { label: "Storage", value: "SQLite WAL", icon: Database },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <item.icon className="h-3 w-3 text-slate-500" />
                  <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">{item.label}</p>
                </div>
                <p className="mt-0.5 truncate text-[10px] font-medium text-slate-300">{item.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
            <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">user agent</p>
            <p className="mt-0.5 line-clamp-2 break-all font-mono text-[8px] text-slate-500">{navigator.userAgent}</p>
          </div>
        </Card>

        <Card padded={false} className="border-crimson/15 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-crimson" />
            <div>
              <p className="label-eyebrow">Session control</p>
              <h3 className="text-sm font-semibold text-slate-100">Danger zone</h3>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => setResetConfirm(true)}
              className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-left transition-colors hover:border-amber/25"
            >
              <div className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-amber" />
                <div>
                  <p className="text-[11px] font-medium text-slate-200">Reset riwayat LISA</p>
                  <p className="text-[9px] text-slate-500">Hapus chat server & memori sesi lokal</p>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={clearCache}
              className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-left transition-colors hover:border-violet/25"
            >
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-violet-300" />
                <div>
                  <p className="text-[11px] font-medium text-slate-200">Bersihkan cache lokal</p>
                  <p className="text-[9px] text-slate-500">Toast, sesi LISA, preferensi motion</p>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={() => setLogoutConfirm(true)}
              className="flex w-full items-center justify-between rounded-xl border border-crimson/15 bg-crimson/[0.04] px-3 py-2.5 text-left transition-colors hover:border-crimson/35"
            >
              <div className="flex items-center gap-2">
                <LogOut className="h-4 w-4 text-crimson" />
                <div>
                  <p className="text-[11px] font-medium text-crimson">Keluar akun</p>
                  <p className="text-[9px] text-slate-500">Token JWT dihapus dari perangkat ini</p>
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            </button>
          </div>
          <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
            Demo data dipulihkan lewat seeder backend, bukan dari sini.
          </p>
        </Card>
      </div>

      <ConfirmDialog
        open={resetConfirm}
        onClose={() => setResetConfirm(false)}
        onConfirm={() => void resetLisaSession()}
        title="Reset riwayat LISA?"
        description="Semua pesan pada sesi ini akan dihapus dari database dan perangkat. Tindakan ini tidak bisa dibatalkan."
        confirmLabel="Reset sesi"
        tone="crimson"
      />
      <ConfirmDialog
        open={logoutConfirm}
        onClose={() => setLogoutConfirm(false)}
        onConfirm={() => {
          logout();
          navigate("/auth", { replace: true });
          sfx.play("toggle");
        }}
        title="Keluar dari akun?"
        description="Kamu perlu login ulang untuk mengakses dashboard dan LISA."
        confirmLabel="Keluar"
        tone="crimson"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.015] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-600">
        <span className="flex items-center gap-1.5"><Zap className="h-3 w-3 text-teal" /> E-LPG Rayhan AI · v1.0.0</span>
        <span className="hidden sm:block">cross-platform · web + capacitor android</span>
        <span className="flex items-center gap-1.5"><Wifi className="h-3 w-3 text-emerald" /> {getApiBaseUrl()}</span>
      </div>
    </div>
  );
}
