import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LisaAvatar } from "../components/lisa/LisaAvatar";
import { ServerSettings } from "../components/layout/ServerSettings";
import { SplitRevealHeading } from "../components/motion/Motion";
import { apiError } from "../lib/api";
import { sfx } from "../lib/audio";
import { hapticSuccess, hapticTap, hapticWarning } from "../lib/native";
import { isRole } from "../lib/roles";
import { useAuthStore } from "../stores/authStore";
import type { Role } from "../types";

interface BridgeMeta {
  token: string;
  role: Role;
  email: string;
  name: string;
}

/** Meta SSO Laravel yang disuntikkan ke index.html V12 pada rute /dasbor. */
function readLaravelBridge(): BridgeMeta | null {
  if (typeof document === "undefined") return null;
  const meta = (name: string): string =>
    document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content?.trim() ?? "";
  const token = meta("elpijix-bridge-token");
  const role = meta("elpijix-bridge-role");
  const email = meta("elpijix-bridge-email").toLowerCase();
  if (!token || !email || !isRole(role)) return null;
  return { token, role, email, name: meta("elpijix-bridge-name") };
}

const ROLE_HINTS: Array<{ role: Role; label: string; text: string }> = [
  { role: "admin", label: "Admin", text: "Command center, audit, dan pengawasan operasional." },
  { role: "petugas", label: "Petugas", text: "Kasir, stok tabung, pesanan, dan pengantaran." },
  { role: "warga", label: "Warga", text: "Kuota subsidi, pesanan, dan target keluarga." },
];

/**
 * Satu halaman login untuk semua akun. Tidak ada pemilih portal/peran:
 * backend mengenali peran dari akun, lalu frontend membuka workspace sesuai peran.
 */
export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const status = useAuthStore((state) => state.status);
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const bridgeLogin = useAuthStore((state) => state.bridgeLogin);
  const bridge = useMemo(() => readLaravelBridge(), []);
  const from = (location.state as { from?: string } | null)?.from;
  const target = typeof from === "string" && /^\/app(\/|$)/.test(from) ? from : "/app";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("Rumah Tangga");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bridgeFailed, setBridgeFailed] = useState(false);
  const autoStarted = useRef(false);

  useEffect(() => {
    const state = useAuthStore.getState();
    if (bridge) {
      const roleAligned = state.user?.role === bridge.role;
      const emailAligned = state.user?.email?.trim().toLowerCase() === bridge.email;
      if (state.status === "authenticated" && roleAligned && emailAligned) {
        navigate(target, { replace: true });
        return;
      }
      if (state.status === "idle" || state.status === "loading") return;
      if (autoStarted.current) return;
      autoStarted.current = true;
      setBusy(true);
      setError(null);
      setBridgeFailed(false);
      void bridgeLogin(bridge.token, bridge.role, bridge.email)
        .then(() => {
          sfx.playSuccessChime();
          navigate(target, { replace: true });
        })
        .catch((caught) => {
          setError(apiError(caught));
          setBridgeFailed(true);
        })
        .finally(() => setBusy(false));
      return;
    }
    if (state.status === "authenticated" && state.user) {
      navigate(target, { replace: true });
    }
  }, [bridge, bridgeLogin, navigate, status, target]);

  const switchMode = (next: "login" | "register"): void => {
    setMode(next);
    setError(null);
    sfx.playNavTick();
    void hapticTap();
  };

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        await register(fullName.trim(), email.trim(), password, organization.trim() || "Rumah Tangga");
      } else {
        await login(email.trim(), password);
      }
      sfx.playSuccessChime();
      await hapticSuccess();
      navigate(target, { replace: true });
    } catch (caught) {
      setError(apiError(caught));
      await hapticWarning();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="app-grid-texture app-washes grid min-h-dvh bg-canvas text-slate-950 lg:grid-cols-[1.02fr_.98fr]"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-900 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-white/5 blur-3xl" />
        <div className="relative">
          <button type="button" onClick={() => navigate("/")} className="text-sm font-semibold text-white/70 hover:text-white">
            <ArrowLeft className="mr-2 inline h-4 w-4" />Beranda
          </button>
          <div className="mt-10 inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold">
            <ShieldCheck className="h-4 w-4" />Login terpadu · satu akun untuk semua peran
          </div>
          <SplitRevealHeading
            tag="h1"
            className="mt-5 max-w-xl text-4xl font-black leading-[1.08] tracking-[-.04em]"
            text="Masuk sekali, langsung ke ruang kerja sesuai peran."
          />
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-white/65">
            Cukup masukkan email dan password. Sistem mengenali peran akun Anda lalu mengarahkan ke dashboard admin,
            petugas, atau warga secara otomatis — tanpa memilih portal.
          </p>
          <div className="mt-8 space-y-3">
            {ROLE_HINTS.map((item) => (
              <div key={item.role} className="flex items-start gap-2.5 text-sm text-white/80">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />
                <span><b className="font-bold text-white">{item.label}.</b> {item.text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-10 rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-xl">
          <LisaAvatar emotion="happy" speech="Masuk dengan akunmu, biar aku antar ke ruang kerja yang sesuai peran." tone="dark" compact />
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[.14em] text-white/45">Tampilan & menu menyesuaikan peran akun</p>
        </div>
      </section>

      <section className="grid min-h-dvh place-items-center p-4 sm:p-8">
        <div className="w-full max-w-md" style={{ perspective: "1400px" }}>
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 14, rotateY: mode === "login" ? -20 : 20 }}
            animate={{ opacity: 1, y: 0, rotateY: 0 }}
            transition={{ duration: .45, ease: [.22, 1, .36, 1] }}
            style={{ transformStyle: "preserve-3d" }}
          >
            <button type="button" onClick={() => navigate("/")} className="mb-6 flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-950 lg:hidden">
              <ArrowLeft className="h-4 w-4" />Beranda
            </button>

            <div className="card p-5 shadow-lift sm:p-7">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-melon-dark">
                    <Sparkles className="h-3 w-3" />E-LPG Rayhan
                  </span>
                  <h2 className="mt-3 text-2xl font-black tracking-[-.03em]">
                    {mode === "login" ? "Masuk ke akun Anda" : "Daftar akun baru"}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    {mode === "login"
                      ? "Masukkan email dan password. Anda otomatis diarahkan ke dashboard sesuai peran akun."
                      : "Pendaftaran publik membuat akun warga. Masuk setelahnya akan langsung ke ruang kerja warga."}
                  </p>
                </div>
                <button type="button" onClick={() => navigate("/")} className="hidden text-xs text-slate-400 hover:text-slate-700 sm:block">Beranda</button>
              </div>

              <div className="mb-5 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === "login" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}
                  onClick={() => switchMode("login")}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === "register" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}
                  onClick={() => switchMode("register")}
                >
                  Daftar Akun Baru
                </button>
              </div>

              <form onSubmit={(event) => void submit(event)} className="space-y-4">
                {mode === "register" ? (
                  <>
                    <div>
                      <label className="label" htmlFor="full-name">Nama lengkap</label>
                      <div className="relative">
                        <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                        <input id="full-name" className="field pl-9" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} placeholder="Budi Santoso" autoComplete="name" />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="organization">Rumah tangga / usaha</label>
                      <input id="organization" className="field" value={organization} onChange={(event) => setOrganization(event.target.value)} placeholder="Rumah Tangga RT 04" />
                    </div>
                  </>
                ) : null}

                <div>
                  <label className="label" htmlFor="email">Email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input id="email" className="field pl-9" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="nama@email.com" autoComplete="email" />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="password"
                      className="field pl-9 pr-10"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      minLength={mode === "register" ? 8 : 1}
                      autoComplete={mode === "register" ? "new-password" : "current-password"}
                    />
                    <button
                      type="button"
                      className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error ? (
                  <div className="rounded-xl border border-safety/25 bg-safety/10 p-3 text-xs leading-relaxed text-safety-crimson" role="alert">
                    <p>{error}</p>
                    {bridgeFailed ? (
                      <button
                        type="button"
                        className="btn-secondary mt-2 w-full py-2 text-xs"
                        onClick={() => window.location.assign("/login")}
                      >
                        Muat ulang portal login
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <button type="submit" className="btn-primary w-full py-3" disabled={busy || status === "loading"}>
                  {busy || status === "loading" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
                  {mode === "register" ? "Daftar & Masuk" : "Masuk"}
                </button>
              </form>

              {mode === "login" ? (
                <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
                  Gunakan akun portal pangkalan Anda. Peran dikenali otomatis dari database.
                </p>
              ) : (
                <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
                  Akun admin dan petugas dibuat oleh pengelola pangkalan.
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <ServerSettings />
              <span className="flex items-center gap-1 text-[10px] text-slate-400"><LockKeyhole className="h-3 w-3" />API Base URL aman untuk LAN</span>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              <button type="button" onClick={() => navigate("/")} className="hover:underline">← Kembali ke beranda</button>
            </p>
          </motion.div>
        </div>
      </section>

      {busy ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-4 backdrop-blur-sm" role="status" aria-live="polite">
          <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-sm font-semibold text-slate-700 shadow-lift">
            <LoaderCircle className="h-4 w-4 animate-spin text-melon-dark" />Menyiapkan sesi...
          </div>
        </div>
      ) : null}
    </div>
  );
}
