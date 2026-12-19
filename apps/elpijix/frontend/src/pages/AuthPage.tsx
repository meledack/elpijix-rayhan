import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Home,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Server,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LisaAvatar } from "../components/lisa/LisaAvatar";
import { ServerSettings } from "../components/layout/ServerSettings";
import { SplitRevealHeading } from "../components/motion/Motion";
import { apiError } from "../lib/api";
import { sfx } from "../lib/audio";
import { hapticSuccess, hapticTap, hapticWarning } from "../lib/native";
import { isRole, loginPath, ROLE_META, ROLE_ORDER } from "../lib/roles";
import { useAuthStore } from "../stores/authStore";
import type { Role } from "../types";

const ROLE_ICONS: Record<Role, typeof Home> = {
  admin: ShieldCheck,
  petugas: ClipboardList,
  warga: Home,
};

const LISA_SPEECH: Record<Role, string> = {
  admin: "Portal admin siap. Konsolidasi, audit, dan prediksi ada di sini.",
  petugas: "Portal petugas siap. Yuk cek stok, pesanan, dan penjualan hari ini.",
  warga: "Portal warga siap. Kuota, pesanan, dan target keluarga ada di sini.",
};

/** Sesi demo Laravel hanya diteruskan di halaman /dasbor/auth, bukan dari rute SPA lain. */
function isLaravelBridge(): boolean {
  return typeof window !== "undefined" && /(^|\/)dasbor\/auth\/?$/.test(window.location.pathname);
}

/** Halaman pemilih portal: tidak ada form login gabungan. */
export function AuthPortalPage() {
  const navigate = useNavigate();
  const status = useAuthStore((state) => state.status);
  const demoLogin = useAuthStore((state) => state.demoLogin);
  const [searchParams] = useSearchParams();
  const peranParam = searchParams.get("peran");
  const bridgeRole = isRole(peranParam) ? peranParam : null;
  const bridge = bridgeRole !== null && isLaravelBridge();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoStarted = useRef(false);

  useEffect(() => {
    const state = useAuthStore.getState();
    if (!bridgeRole) {
      if (state.status === "authenticated") navigate("/app", { replace: true });
      return;
    }
    // Tautan lama /auth?peran=... di luar Laravel diarahkan ke portal khusus.
    if (!bridge) {
      navigate(loginPath(bridgeRole), { replace: true });
      return;
    }
    if (state.status === "idle" || state.status === "loading") return;
    if (state.status === "authenticated" && state.user?.role === bridgeRole) {
      navigate("/app", { replace: true });
      return;
    }
    if (autoStarted.current) return;
    autoStarted.current = true;
    setBusy(true);
    setError(null);
    void demoLogin(bridgeRole)
      .then(() => {
        sfx.playSuccessChime();
        navigate("/app", { replace: true });
      })
      .catch((caught) => setError(apiError(caught)))
      .finally(() => setBusy(false));
  }, [bridge, bridgeRole, demoLogin, navigate, status]);

  const openPortal = (role: Role): void => {
    sfx.playNavTick();
    void hapticTap();
    navigate(loginPath(role));
  };

  return (
    <div className="app-grid-texture app-washes min-h-dvh bg-canvas text-slate-950">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6">
          <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-melon to-flame text-white shadow-glass">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-black tracking-[-.02em]">E-LPG Rayhan</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">Pangkalan Gas Pintar</span>
            </span>
          </button>
          <button type="button" onClick={() => navigate("/")} className="ml-auto text-xs font-semibold text-slate-500 hover:text-slate-950">
            <ArrowLeft className="mr-1 inline h-3.5 w-3.5" />Beranda
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <motion.div className="mx-auto max-w-3xl text-center" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5 }}>
          <span className="inline-flex items-center gap-2 rounded-full border border-melon/25 bg-melon/10 px-3 py-1.5 text-[11px] font-bold text-melon-dark">
            <ShieldCheck className="h-3.5 w-3.5" />Login terpisah per peran
          </span>
          <SplitRevealHeading tag="h1" className="mt-5 text-4xl font-black leading-[1.06] tracking-[-.045em] sm:text-5xl" text="Pilih portal sesuai akun Anda." />
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
            Admin, petugas, dan warga masuk lewat pintu masing-masing. Tampilan, menu, dan fitur akan mengikuti peran akun yang digunakan.
          </p>
        </motion.div>

        {error ? (
          <div className="mx-auto mt-6 max-w-3xl rounded-2xl border border-safety/25 bg-safety/10 p-4 text-sm text-safety-crimson" role="alert">
            {error}
            {bridgeRole ? <button type="button" onClick={() => navigate(loginPath(bridgeRole))} className="ml-2 font-bold underline">Buka portal manual</button> : null}
          </div>
        ) : null}

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {ROLE_ORDER.map((role, index) => {
            const meta = ROLE_META[role];
            const Icon = ROLE_ICONS[role];
            return (
              <motion.button
                key={role}
                type="button"
                onClick={() => openPortal(role)}
                disabled={busy}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: .08 * index, duration: .4 }}
                whileHover={{ y: -4 }}
                className="group flex h-full flex-col rounded-3xl border border-slate-200 bg-white/90 p-5 text-left shadow-glass backdrop-blur-xl transition hover:border-slate-300 hover:shadow-lift disabled:opacity-60"
              >
                <span className={`grid h-12 w-12 place-items-center rounded-2xl border ${meta.chipClass}`}><Icon className="h-5 w-5" /></span>
                <span className={`mt-4 text-[10px] font-bold uppercase tracking-[.16em] ${meta.accentText}`}>{meta.portalLabel}</span>
                <span className="mt-1 text-xl font-black tracking-[-.03em]">{meta.workspace}</span>
                <span className="mt-2 text-xs leading-relaxed text-slate-500">{meta.description}</span>
                <span className="mt-4 space-y-1.5 border-t border-slate-100 pt-4">
                  {meta.features.slice(0, 3).map((feature) => (
                    <span key={feature} className="flex items-start gap-1.5 text-[10px] leading-4 text-slate-500">
                      <CheckCircle2 className={`mt-0.5 h-3 w-3 shrink-0 ${meta.accentText}`} />{feature}
                    </span>
                  ))}
                </span>
                <span className={`mt-5 inline-flex items-center gap-1.5 text-xs font-black ${meta.accentText}`}>
                  Masuk {meta.portalLabel}<ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </span>
                <span className="mt-3 rounded-xl bg-slate-50 px-2.5 py-2 font-mono text-[9px] text-slate-400">{meta.demoEmail}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="mx-auto mt-8 max-w-3xl rounded-3xl border border-slate-200 bg-white/75 p-4 shadow-glass backdrop-blur-xl">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <LisaAvatar emotion="happy" speech="Pilih portal sesuai akunmu. Setiap portal punya tampilan dan fitur sendiri." compact className="shrink-0" />
            <p className="text-center text-[11px] leading-relaxed text-slate-500 sm:text-left">
              <b className="text-slate-800">Satu akun, satu portal.</b> Akun admin tidak bisa masuk lewat portal petugas atau warga, dan sebaliknya.
              Sesi demo dari E-LPG Rayhan tetap diteruskan otomatis lewat jembatan <code className="rounded bg-slate-100 px-1">?peran=</code>.
            </p>
          </div>
        </div>

        {busy ? (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-4 backdrop-blur-sm" role="status" aria-live="polite">
            <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-sm font-semibold text-slate-700 shadow-lift">
              <LoaderCircle className="h-4 w-4 animate-spin text-melon-dark" />Menyiapkan sesi demo {bridgeRole ? ROLE_META[bridgeRole].label : ""}...
            </div>
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <ServerSettings />
          <span className="flex items-center gap-1 text-[10px] text-slate-400"><Server className="h-3 w-3" />API Base URL aman untuk LAN</span>
        </div>
      </main>
    </div>
  );
}

/** Halaman login khusus satu peran; akun dengan peran lain ditolak backend. */
export function RoleLoginPage() {
  const navigate = useNavigate();
  const { role: roleParam } = useParams<{ role: string }>();
  const role = isRole(roleParam) ? roleParam : null;
  const meta = ROLE_META[role ?? "warga"];
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const logout = useAuthStore((state) => state.logout);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("Rumah Tangga");
  const [email, setEmail] = useState(() => (role ? ROLE_META[role].demoEmail : ""));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = ROLE_ICONS[role ?? "warga"];
  const wrongSession = status === "authenticated" && user !== null && user.role !== role;

  useEffect(() => {
    if (!role) return;
    setEmail(ROLE_META[role].demoEmail);
    setPassword("");
    setMode("login");
    setError(null);
  }, [role]);

  useEffect(() => {
    if (role && status === "authenticated" && user?.role === role) navigate("/app", { replace: true });
  }, [navigate, role, status, user]);

  if (!role) return <Navigate to="/auth" replace />;

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        if (role !== "warga") {
          setMode("login");
          return;
        }
        await register(fullName, email.trim(), password, organization);
      } else {
        await login(email.trim(), password, role);
      }
      sfx.playSuccessChime();
      await hapticSuccess();
      navigate("/app", { replace: true });
    } catch (caught) {
      setError(apiError(caught));
      await hapticWarning();
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (): void => {
    setEmail(meta.demoEmail);
    setPassword("demo1234");
    setMode("login");
    setError(null);
    sfx.playNavTick();
    void hapticTap();
  };

  const openPortal = (next: Role): void => {
    sfx.playNavTick();
    void hapticTap();
    navigate(loginPath(next));
  };

  return (
    <div className="app-grid-texture app-washes grid min-h-dvh bg-canvas text-slate-950 lg:grid-cols-[1.02fr_.98fr]" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <section className={`relative hidden overflow-hidden bg-gradient-to-br p-10 text-white lg:flex lg:flex-col lg:justify-between ${meta.loginPanelGradient}`}>
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-white/5 blur-3xl" />
        <div className="relative">
          <button type="button" onClick={() => navigate("/auth")} className="text-sm font-semibold text-white/70 hover:text-white">
            <ArrowLeft className="mr-2 inline h-4 w-4" />Pilih portal lain
          </button>
          <div className={`mt-10 inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold ${meta.iconTileClass}`}>
            <Icon className="h-4 w-4" />{meta.portalLabel}
          </div>
          <SplitRevealHeading tag="h1" className="mt-5 max-w-xl text-4xl font-black leading-[1.08] tracking-[-.04em]" text={meta.tagline} />
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-white/65">{meta.description}</p>
          <div className="mt-8 space-y-3">
            {meta.features.map((feature) => (
              <div key={feature} className="flex items-start gap-2.5 text-sm text-white/80">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />{feature}
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-10 rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-xl">
          <LisaAvatar emotion="happy" speech={LISA_SPEECH[role]} tone="dark" compact />
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[.14em] text-white/45">Portal ini hanya menerima akun {meta.label}</p>
        </div>
      </section>

      <section className="grid min-h-dvh place-items-center p-4 sm:p-8">
        <div className="w-full max-w-md" style={{ perspective: "1400px" }}>
          <motion.div key={mode} initial={{ opacity: 0, y: 14, rotateY: mode === "login" ? -30 : 30 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} transition={{ duration: .5, ease: [.22, 1, .36, 1] }} style={{ transformStyle: "preserve-3d" }}>
            <button type="button" onClick={() => navigate("/auth")} className="mb-6 flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-950 lg:hidden">
              <ArrowLeft className="h-4 w-4" />Pilih portal lain
            </button>

            <div className="card p-5 shadow-lift sm:p-7">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.12em] ${meta.chipClass}`}>
                    <Icon className="h-3 w-3" />{meta.portalLabel}
                  </span>
                  <h2 className="mt-3 text-2xl font-black tracking-[-.03em]">{mode === "login" ? `Masuk ${meta.portalLabel}` : "Daftar akun warga"}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">{mode === "login" ? meta.loginDescription : "Pendaftaran publik hanya untuk akun warga. Akun akan langsung memakai Portal Warga."}</p>
                </div>
                <button type="button" onClick={() => navigate("/")} className="hidden text-xs text-slate-400 hover:text-slate-700 sm:block">Beranda</button>
              </div>

              {wrongSession && user ? (
                <div className="mb-4 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800" role="status">
                  Anda masih masuk sebagai <b>{user.role}</b>. Kredensial di portal ini akan mengganti sesi tersebut.
                  <button type="button" onClick={() => { logout(); setError(null); }} className="ml-1 font-bold underline">Keluar dulu</button>
                </div>
              ) : null}

              {role === "warga" ? (
                <div className="mb-5 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button type="button" className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === "login" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`} onClick={() => { setMode("login"); setError(null); }}>Masuk</button>
                  <button type="button" className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === "register" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`} onClick={() => { setMode("register"); setError(null); }}>Daftar</button>
                </div>
              ) : null}

              <form onSubmit={(event) => void submit(event)} className="space-y-4">
                {mode === "register" ? (
                  <>
                    <div>
                      <label className="label" htmlFor="full-name">Nama lengkap</label>
                      <input id="full-name" className="field" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} placeholder="Budi Santoso" autoComplete="name" />
                    </div>
                    <div>
                      <label className="label" htmlFor="organization">Rumah tangga / usaha</label>
                      <input id="organization" className="field" value={organization} onChange={(event) => setOrganization(event.target.value)} placeholder="Rumah Tangga RT 04" />
                    </div>
                  </>
                ) : null}

                <div>
                  <label className="label" htmlFor="email">Email {meta.label}</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input id="email" className="field pl-9" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder={meta.demoEmail} autoComplete="email" />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input id="password" className="field pl-9 pr-10" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "register" ? "new-password" : "current-password"} />
                    <button type="button" className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}>
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error ? <div className="rounded-xl border border-safety/25 bg-safety/10 p-3 text-xs leading-relaxed text-safety-crimson" role="alert">{error}</div> : null}

                <button type="submit" className="btn-primary w-full py-3" disabled={busy || status === "loading"}>
                  {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
                  {mode === "register" ? "Daftar sebagai warga" : `Masuk sebagai ${meta.label}`}
                </button>
              </form>

              {mode === "login" ? (
                <div className={`mt-5 rounded-2xl border border-dashed p-3 ${meta.chipClass}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[.14em] opacity-70">Akun demo {meta.label}</p>
                      <p className="mt-1 font-mono text-[10px]">{meta.demoEmail} · demo1234</p>
                    </div>
                    <button type="button" onClick={fillDemo} className="rounded-lg border border-current/30 bg-white/70 px-2.5 py-1.5 text-[10px] font-bold hover:bg-white">Isi akun demo</button>
                  </div>
                </div>
              ) : null}

              {role !== "warga" ? <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">Akun {meta.label.toLowerCase()} dibuat oleh pengelola. Tidak ada pendaftaran publik di portal ini.</p> : null}

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-center text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">Butuh portal lain?</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {ROLE_ORDER.filter((item) => item !== role).map((item) => (
                    <button key={item} type="button" onClick={() => openPortal(item)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:border-slate-300">
                      {ROLE_META[item].portalLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <ServerSettings />
              <span className="flex items-center gap-1 text-[10px] text-slate-400"><Server className="h-3 w-3" />API Base URL aman untuk LAN</span>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              <button type="button" onClick={() => navigate("/")} className="hover:underline">← Kembali ke beranda</button>
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
