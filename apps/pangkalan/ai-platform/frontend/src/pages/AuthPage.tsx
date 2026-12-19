import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { metaApi } from "@/lib/api";
import { extractErrorMessage, getApiBaseUrl, setApiBaseUrl } from "@/lib/client";
import { sfx } from "@/lib/audio";
import { cn } from "@/lib/format";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";

type Mode = "login" | "register";

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export function AuthPage() {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const demoLogin = useAuthStore((state) => state.demoLogin);
  const status = useAuthStore((state) => state.status);
  const authError = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);
  const toast = useUiStore((state) => state.pushToast);
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("demo@elpgrayhan.test");
  const [password, setPassword] = useState("demo12345");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [baseUrl, setBaseUrl] = useState(getApiBaseUrl());
  const [connectionState, setConnectionState] = useState<"idle" | "testing" | "online" | "offline">("idle");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") navigate("/app", { replace: true });
  }, [navigate, status]);

  useEffect(() => {
    clearError();
  }, [clearError, mode]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password) {
      setLocalError("Email dan password wajib diisi.");
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      setLocalError("Nama minimal 2 karakter.");
      return;
    }
    if (password.length < 6) {
      setLocalError("Password minimal 6 karakter.");
      return;
    }
    setSubmitting(true);
    sfx.play("click");
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        toast({ tone: "success", title: "Sesi terverifikasi", description: "Telemetry core tersambung." });
      } else {
        await register({ name: name.trim(), email: email.trim(), password });
        toast({ tone: "success", title: "Akun dibuat", description: "Selamat datang di E-LPG Rayhan AI." });
      }
      sfx.play("success");
      navigate("/app", { replace: true });
    } catch (error) {
      sfx.play("error");
      setLocalError(extractErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setDemoLoading(true);
    setLocalError(null);
    sfx.play("boot");
    try {
      await demoLogin();
      toast({
        tone: "success",
        title: "Mode demo aktif",
        description: "180 hari telemetry, 705 transaksi, dan 5 anomali dimuat.",
      });
      navigate("/app", { replace: true });
    } catch (error) {
      setLocalError(extractErrorMessage(error));
      sfx.play("error");
    } finally {
      setDemoLoading(false);
    }
  };

  const testConnection = async () => {
    setConnectionState("testing");
    setApiBaseUrl(baseUrl);
    try {
      await metaApi.health();
      setConnectionState("online");
      toast({ tone: "success", title: "Server online", description: setApiBaseUrl(baseUrl) });
    } catch {
      setConnectionState("offline");
      toast({ tone: "error", title: "Server tidak merespons", description: "Periksa IP LAN dan port 8100." });
    }
  };

  const strength = passwordScore(password);

  return (
    <div className="app-mesh relative flex min-h-[100dvh] items-stretch overflow-hidden bg-void">
      <div className="noise-overlay" />
      <div className="pointer-events-none absolute inset-0 bg-mesh-ambient" />

      <div className="relative z-10 hidden w-1/2 flex-col justify-between overflow-hidden border-r border-white/[0.06] p-10 lg:flex xl:p-14">
        <Link to="/" className="flex w-fit items-center gap-3">
          <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-abyss">
            <span className="neon-text font-display text-xl font-bold">E</span>
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_10px_rgba(0,245,212,0.9)]" />
          </div>
          <div>
            <p className="font-display text-sm font-bold tracking-tight text-white">
              E-LPG <span className="neon-text">RAYHAN</span>
            </p>
            <p className="font-mono text-[8px] uppercase tracking-[0.26em] text-slate-500">AI Finance OS · Palembang</p>
          </div>
        </Link>

        <div className="max-w-lg">
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="label-eyebrow mb-5"
          >
            Neural Cashflow Interface · V1.0
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.7 }}
            className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-white xl:text-6xl"
          >
            Kendalikan arus kas.
            <br />
            <span className="neon-text">Biarkan AI</span>
            <br />
            yang menghitung.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.28 }}
            className="mt-6 max-w-md text-sm leading-relaxed text-slate-400"
          >
            Ensemble forecasting, deteksi anomali IsolationForest, persona clustering, dan LISA —
            asisten keuangan dua arah dengan function calling.
          </motion.p>

          <div className="mt-9 grid max-w-md grid-cols-2 gap-3">
            {[
              { label: "Forecast Accuracy", value: "R² 0.51", icon: Sparkles },
              { label: "Anomaly Engine", value: "IsolationForest", icon: ShieldCheck },
              { label: "Telemetry", value: "180 hari", icon: Globe2 },
              { label: "AI Tools", value: "10 executable", icon: Lock },
            ].map((item, index) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.38 + index * 0.07 }}
                className="glass-soft rounded-xl p-3.5"
              >
                <item.icon className="mb-2 h-4 w-4 text-teal/80" />
                <p className="font-mono text-xs font-medium text-slate-200">{item.value}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-600">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald" /> API READY</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-teal" /> SSE STREAM</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-violet" /> OFFLINE NLP</span>
        </div>

        <div className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 animate-[spinSlow_38s_linear_infinite] rounded-full border border-teal/10">
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-teal/70 shadow-[0_0_18px_rgba(0,245,212,0.8)]" />
        </div>
        <div className="pointer-events-none absolute -right-10 bottom-24 h-52 w-52 animate-[spinSlow_26s_linear_infinite_reverse] rounded-full border border-violet/10">
          <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-violet/70" />
        </div>
      </div>

      <div className="relative z-10 flex w-full flex-col items-center justify-center px-4 py-10 lg:w-1/2 lg:px-10">
        <div className="mb-8 flex w-full max-w-md items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-abyss">
              <span className="neon-text font-display text-lg font-bold">E</span>
            </div>
            <p className="font-display text-sm font-bold text-white">
              E-LPG <span className="neon-text">RAYHAN</span>
            </p>
          </Link>
          <Link to="/" className="text-[11px] text-slate-500 transition-colors hover:text-teal">
            Kembali ke landing →
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 26, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 190, damping: 24 }}
          className="glass relative w-full max-w-md overflow-hidden rounded-3xl p-6 sm:p-8"
        >
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal/60 to-transparent" />
          <div className="mb-6">
            <p className="label-eyebrow mb-2">{mode === "login" ? "Secure Login" : "Create Identity"}</p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {mode === "login" ? "Masuk ke workspace" : "Mulai telemetry-mu"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {mode === "login"
                ? "Gunakan akun demo atau kredensialmu sendiri."
                : "Data keuanganmu dienkripsi dan hanya dapat diakses olehmu."}
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 rounded-xl border border-white/8 bg-void/40 p-1">
            {(["login", "register"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setLocalError(null);
                  sfx.play("click");
                }}
                className={cn(
                  "relative h-9 rounded-lg text-xs font-semibold transition-colors",
                  mode === tab ? "text-teal" : "text-slate-500 hover:text-slate-300",
                )}
              >
                {mode === tab ? (
                  <motion.span
                    layoutId="auth-tab"
                    className="absolute inset-0 rounded-lg border border-teal/25 bg-teal/10"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                ) : null}
                <span className="relative z-10">{tab === "login" ? "Masuk" : "Daftar"}</span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            <AnimatePresence mode="popLayout">
              {mode === "register" ? (
                <motion.div
                  key="name"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <Field label="Nama lengkap">
                    <Input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Rayhan Pratama"
                      leading={<User className="h-4 w-4" />}
                      autoComplete="name"
                    />
                  </Field>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <Field label="Email">
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@email.com"
                leading={<Mail className="h-4 w-4" />}
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Password" hint={mode === "register" ? `${strength}/5 kekuatan` : undefined}>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  leading={<Lock className="h-4 w-4" />}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:text-teal"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode === "register" ? (
                <div className="mt-2 flex gap-1">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span
                      key={step}
                      className={cn(
                        "h-1 flex-1 rounded-full transition-colors",
                        step <= strength
                          ? strength <= 2
                            ? "bg-amber"
                            : strength <= 3
                              ? "bg-cyber"
                              : "bg-teal"
                          : "bg-white/8",
                      )}
                    />
                  ))}
                </div>
              ) : null}
            </Field>

            <AnimatePresence>
              {localError || authError ? (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-2.5 text-xs leading-relaxed text-crimson"
                >
                  {localError || authError}
                </motion.div>
              ) : null}
            </AnimatePresence>

            <Button type="submit" block size="lg" loading={submitting} trailingIcon={<ArrowRight className="h-4 w-4" />}>
              {mode === "login" ? "Masuk" : "Buat akun"}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/8" />
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-600">atau</span>
            <span className="h-px flex-1 bg-white/8" />
          </div>

          <Button
            variant="secondary"
            block
            size="lg"
            loading={demoLoading}
            onClick={handleDemo}
            icon={<Sparkles className="h-4 w-4 text-teal" />}
            className="border-teal/20 bg-teal/5 hover:bg-teal/10"
          >
            Masuk sebagai Demo Rayhan
          </Button>

          <div className="mt-4 flex items-center justify-center gap-2 text-[10px] text-slate-500">
            <CheckCircle2 className="h-3 w-3 text-emerald" />
            demo@elpgrayhan.test · demo12345
          </div>

          <button
            type="button"
            onClick={() => setConnectionOpen((value) => !value)}
            className="mt-5 flex w-full items-center justify-between border-t border-white/5 pt-4 text-[11px] text-slate-500 transition-colors hover:text-slate-300"
          >
            <span className="flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5" />
              Koneksi server (Android/LAN)
            </span>
            {connectionState === "online" ? (
              <Wifi className="h-3.5 w-3.5 text-emerald" />
            ) : connectionState === "offline" ? (
              <WifiOff className="h-3.5 w-3.5 text-crimson" />
            ) : (
              <span className="font-mono text-[9px] uppercase tracking-wider">ubah</span>
            )}
          </button>

          <AnimatePresence>
            {connectionOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-2 rounded-xl border border-white/8 bg-void/40 p-3">
                  <Field label="API Base URL">
                    <Input
                      value={baseUrl}
                      onChange={(event) => setBaseUrl(event.target.value)}
                      placeholder="http://192.168.1.10:8100"
                      className="h-9 font-mono text-xs"
                    />
                  </Field>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={testConnection}
                      loading={connectionState === "testing"}
                      icon={<Wifi className="h-3.5 w-3.5" />}
                      className="flex-1"
                    >
                      Tes koneksi
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setApiBaseUrl(baseUrl);
                        toast({ tone: "info", title: "Endpoint disimpan", description: baseUrl });
                      }}
                    >
                      Simpan
                    </Button>
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    Untuk emulator Android gunakan <span className="mono">http://10.0.2.2:8100</span>. Untuk HP fisik, gunakan IP LAN komputer.
                  </p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {submitting || demoLoading ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-void/20 backdrop-blur-[1px]">
              <Loader2 className="h-5 w-5 animate-spin text-teal" />
            </div>
          ) : null}
        </motion.div>
      </div>
    </div>
  );
}
