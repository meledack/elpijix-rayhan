import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  ChevronDown,
  Cpu,
  Fingerprint,
  Globe2,
  Layers,
  LineChart,
  Radar,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LandingScene } from "@/components/landing/LandingScene";
import { LiquidInkCursor } from "@/components/landing/LiquidInkCursor";
import { Button } from "@/components/ui/Button";
import { BRAND } from "@/lib/constants";
import { sfx } from "@/lib/audio";
import { cn } from "@/lib/format";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";

const PILLARS = [
  {
    id: "forecast",
    icon: LineChart,
    title: "Ensemble Forecast",
    description:
      "RandomForest, GradientBoosting, dan Ridge dilatih pada fitur kalender, lag, dan volatilitas untuk proyeksi 30 hari dengan interval 80%.",
    metric: "R² 0.51",
    accent: "teal",
  },
  {
    id: "anomaly",
    icon: ShieldAlert,
    title: "Anomaly Radar",
    description:
      "IsolationForest dikombinasikan dengan modified z-score per kategori. Transaksi besar atau larut malam langsung naik ke Critical Alert.",
    metric: "5 alerts",
    accent: "crimson",
  },
  {
    id: "nlp",
    icon: Cpu,
    title: "NLP Categorizer",
    description:
      "TF-IDF word + char n-gram dengan SVM memprediksi kategori transaksi secara real-time saat kamu mengetik judul.",
    metric: "< 40 ms",
    accent: "violet",
  },
  {
    id: "persona",
    icon: Fingerprint,
    title: "Persona Clustering",
    description:
      "KMeans + PCA memetakan kebiasaan mingguanmu menjadi persona keuangan dengan rekomendasi yang bisa langsung dieksekusi.",
    metric: "4 clusters",
    accent: "amber",
  },
];

const METRICS = [
  "705 TRANSAKSI DEMO",
  "180 HARI TELEMETRY",
  "10 AI TOOLS",
  "4 ML PILLARS",
  "6 NAV STYLES",
  "5000 PARTIKEL LISA",
  "SSE TOKEN STREAM",
  "OFFLINE NLP FALLBACK",
];

function MiniLisa() {
  return (
    <div className="relative mx-auto w-full max-w-[290px]">
      <div className="relative overflow-hidden rounded-[26px] border border-white/10 bg-gradient-to-b from-[#0c1e23] to-[#050b12] p-4 shadow-[0_30px_80px_-20px_rgba(0,245,212,0.25)]">
        <div className="scanlines pointer-events-none absolute inset-0 opacity-70" />
        <div className="mb-3 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.2em] text-teal/60">
          <span>LISA · v1.0</span>
          <span className="flex items-center gap-1.5"><span className="h-1 w-1 rounded-full bg-emerald" /> ONLINE</span>
        </div>
        <div className="relative rounded-2xl border border-teal/20 bg-[#03110f] p-4 shadow-[inset_0_0_30px_rgba(0,245,212,0.08)]">
          <div className="flex items-center justify-center gap-5 py-4">
            <div className="relative h-16 w-16 rounded-full border border-teal/30 bg-teal/10 p-2">
              <div className="relative h-full w-full overflow-hidden rounded-full bg-[#02120f]">
                <motion.div
                  className="absolute h-7 w-7 rounded-full bg-gradient-to-br from-teal to-cyber shadow-[0_0_20px_rgba(0,245,212,0.8)]"
                  animate={{ x: [14, 22, 14], y: [12, 16, 12] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}
                >
                  <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-void" />
                </motion.div>
              </div>
            </div>
            <div className="relative h-16 w-16 rounded-full border border-teal/30 bg-teal/10 p-2">
              <div className="relative h-full w-full overflow-hidden rounded-full bg-[#02120f]">
                <motion.div
                  className="absolute h-7 w-7 rounded-full bg-gradient-to-br from-teal to-cyber shadow-[0_0_20px_rgba(0,245,212,0.8)]"
                  animate={{ x: [14, 20, 14], y: [12, 15, 12] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut", delay: 0.08 }}
                >
                  <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-void" />
                </motion.div>
              </div>
            </div>
          </div>
          <div className="mx-auto mb-3 h-2.5 w-16 rounded-full bg-teal/20 shadow-[0_0_14px_rgba(0,245,212,0.35)]" />
          <div className="rounded-lg border border-teal/15 bg-void/60 p-2.5">
            <p className="font-mono text-[9px] leading-relaxed text-teal/80">
              &gt; anomali terdeteksi: sneakers Rp 2.750.000
              <span className="ml-0.5 inline-block h-2 w-1 animate-[blink_1.2s_steps(2)_infinite] bg-teal align-middle" />
            </p>
          </div>
        </div>
        <div className="mt-3 flex gap-1.5">
          {["Analisis", "Prediksi", "Nabung"].map((chip) => (
            <span key={chip} className="chip flex-1 justify-center py-1.5 text-[8px]">
              {chip}
            </span>
          ))}
        </div>
      </div>
      <div className="absolute -inset-6 -z-10 rounded-[40px] bg-teal/10 blur-3xl" />
    </div>
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);
  const [diving, setDiving] = useState(false);
  const status = useAuthStore((state) => state.status);
  const toast = useUiStore((state) => state.pushToast);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, 0.82]);
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, -60]);

  const quality = useMemo(() => {
    if (typeof window === "undefined") return 1;
    const cores = navigator.hardwareConcurrency ?? 4;
    const width = window.innerWidth;
    if (width < 640) return 0.45;
    if (width < 1100 || cores <= 4) return 0.7;
    return 1;
  }, []);

  const enter = (target = "/auth") => {
    if (diving) return;
    sfx.play("whoosh");
    setDiving(true);
    window.setTimeout(() => navigate(target), 900);
  };

  const handleWorkspace = () => {
    if (status === "authenticated") {
      enter("/app");
      return;
    }
    toast({
      tone: "info",
      title: "Mode demo tersedia",
      description: "Masuk dengan satu klik di halaman berikutnya.",
    });
    enter("/auth");
  };

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-void">
      <div className="noise-overlay" />
      <LiquidInkCursor />

      <AnimatePresence>
        {diving ? (
          <motion.div
            className="fixed inset-0 z-[150] flex flex-col items-center justify-center bg-void"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35 }}
          >
            <motion.div
              className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-teal/60"
              animate={{ scale: [1, 34], opacity: [1, 0] }}
              transition={{ duration: 0.85, ease: [0.7, 0, 0.3, 1] }}
            />
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="relative z-10 text-center"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-teal/80">Initializing workspace</p>
              <p className="mt-3 font-display text-2xl font-bold tracking-tight text-white">E-LPG RAYHAN</p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <nav className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.05] bg-void/55 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-abyss">
              <span className="neon-text font-display text-base font-bold">E</span>
              <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_8px_rgba(0,245,212,0.9)]" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-white">
                E-LPG <span className="neon-text">RAYHAN</span>
              </p>
              <p className="font-mono text-[7px] uppercase tracking-[0.28em] text-slate-500">AI Finance Telemetry</p>
            </div>
          </Link>

          <div className="hidden items-center gap-1 md:flex">
            {[
              { href: "#pillars", label: "ML Pillars" },
              { href: "#lisa", label: "LISA AI" },
              { href: "#platform", label: "Platform" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-xs text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => enter(status === "authenticated" ? "/app" : "/auth")}
            >
              Sign in
            </Button>
            <Button
              size="sm"
              onClick={handleWorkspace}
              trailingIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
            >
              Launch OS
            </Button>
          </div>
        </div>
      </nav>

      <section ref={heroRef} className="relative flex min-h-[100dvh] items-center overflow-hidden pt-16">
        <motion.div style={reduced ? undefined : { y: sceneY }} className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_65%_45%,rgba(0,245,212,0.1),transparent_65%)]" />
          <LandingScene quality={quality} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-void via-void/55 to-transparent lg:via-void/30" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-void to-transparent" />
        </motion.div>

        <motion.div
          style={reduced ? undefined : { opacity: heroOpacity, scale: heroScale, y: heroY }}
          className="relative z-10 mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8"
        >
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.7 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 backdrop-blur-md"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal" />
              <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-teal/90">
                Neural cashflow · live in Palembang
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "font-display text-[13vw] font-bold leading-[0.86] tracking-[-0.055em] text-white sm:text-7xl lg:text-[5.6rem]",
                "lg:[filter:url(#liquid-ink-distortion)]",
              )}
            >
              UANGMU.
              <br />
              <span className="neon-text">TERLACAK.</span>
              <br />
              DIKENDALIKAN.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42, duration: 0.8 }}
              className="mt-7 max-w-lg text-sm leading-relaxed text-slate-400 sm:text-base"
            >
              Platform keuangan personal dengan empat pilar machine learning, telemetry dashboard
              real-time, dan <span className="text-teal">LISA</span> — asisten dua arah yang benar-benar
              mengeksekusi transaksi, budget, dan target tabunganmu.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.54, duration: 0.7 }}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Button
                size="lg"
                onClick={handleWorkspace}
                trailingIcon={<ArrowRight className="h-4 w-4" />}
                className="w-full sm:w-auto"
              >
                Masuk ke Workspace
              </Button>
              <a
                href="#pillars"
                className="inline-flex h-[3.25rem] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-6 text-sm text-slate-300 backdrop-blur-md transition-colors hover:border-teal/25 hover:text-white"
              >
                <Layers className="h-4 w-4 text-teal/80" />
                Lihat arsitektur ML
              </a>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.72 }}
              className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500"
            >
              <span className="flex items-center gap-1.5"><Zap className="h-3 w-3 text-teal" /> Ensemble forecast</span>
              <span className="flex items-center gap-1.5"><Radar className="h-3 w-3 text-cyber" /> IsolationForest</span>
              <span className="flex items-center gap-1.5"><ShieldAlert className="h-3 w-3 text-crimson" /> 5 anomalies</span>
              <span className="flex items-center gap-1.5"><Smartphone className="h-3 w-3 text-violet" /> Android ready</span>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.8 }}
            className="pointer-events-none absolute bottom-8 right-8 hidden items-center gap-3 rounded-2xl border border-white/8 bg-void/40 p-3 backdrop-blur-xl lg:flex"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-teal/25 bg-teal/10">
              <Wallet className="h-4 w-4 text-teal" />
            </div>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-slate-500">Demo liquidity</p>
              <p className="kpi-value text-sm font-semibold text-white">Rp 24.7jt</p>
            </div>
            <span className="ml-2 h-8 w-px bg-white/10" />
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-slate-500">Health score</p>
              <p className="kpi-value text-sm font-semibold text-emerald">82 / 100</p>
            </div>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
            className="flex flex-col items-center gap-1.5 text-slate-600"
          >
            <span className="font-mono text-[8px] uppercase tracking-[0.26em]">Scroll</span>
            <ChevronDown className="h-4 w-4" />
          </motion.div>
        </motion.div>
      </section>

      <div className="relative z-10 overflow-hidden border-y border-white/[0.06] bg-white/[0.015] py-3.5">
        <div className="flex w-max animate-marquee gap-8 whitespace-nowrap">
          {[...METRICS, ...METRICS].map((metric, index) => (
            <span key={`${metric}-${index}`} className="flex items-center gap-8 font-mono text-[9px] uppercase tracking-[0.26em] text-slate-500">
              {metric}
              <span className="h-1 w-1 rounded-full bg-teal/50" />
            </span>
          ))}
        </div>
      </div>

      <section id="pillars" className="relative z-10 mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="mb-12 grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7 }}
          >
            <p className="label-eyebrow mb-3">Four-Pillar Machine Learning</p>
            <h2 className="max-w-xl font-display text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
              Bukan dashboard biasa.
              <br />
              <span className="neon-text-soft">Ini mesin keputusan.</span>
            </h2>
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.12, duration: 0.6 }}
            className="text-sm leading-relaxed text-slate-400"
          >
            Setiap pilar dilatih dari 180 hari telemetry demo — artefak model dipersist per pengguna,
            di-retrain saat data berubah, dan diekspos lewat API FastAPI yang sama dengan yang dipakai LISA.
          </motion.p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {PILLARS.map((pillar, index) => (
            <motion.article
              key={pillar.id}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ delay: index * 0.08, duration: 0.6 }}
              className="group glass glass-hover relative overflow-hidden rounded-2xl p-6"
            >
              <div
                className={cn(
                  "pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full blur-3xl transition-opacity duration-500 group-hover:opacity-100",
                  pillar.accent === "teal" && "bg-teal/10",
                  pillar.accent === "crimson" && "bg-crimson/10",
                  pillar.accent === "violet" && "bg-violet/10",
                  pillar.accent === "amber" && "bg-amber/10",
                )}
              />
              <div className="mb-5 flex items-start justify-between">
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl border",
                    pillar.accent === "teal" && "border-teal/25 bg-teal/10 text-teal",
                    pillar.accent === "crimson" && "border-crimson/25 bg-crimson/10 text-crimson",
                    pillar.accent === "violet" && "border-violet/25 bg-violet/10 text-violet-300",
                    pillar.accent === "amber" && "border-amber/25 bg-amber/10 text-amber",
                  )}
                >
                  <pillar.icon className="h-5 w-5" />
                </div>
                <span className="chip">{pillar.metric}</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-white">{pillar.title}</h3>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">{pillar.description}</p>
              <div className="mt-5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-teal/70 opacity-0 transition-opacity group-hover:opacity-100">
                Live API endpoint <ArrowUpRight className="h-3 w-3" />
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      <section id="lisa" className="relative z-10 overflow-hidden border-y border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
          >
            <p className="label-eyebrow mb-3">LISA · Localized Intelligent Spending Assistant</p>
            <h2 className="font-display text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
              Ngobrol biasa.
              <br />
              <span className="neon-text-soft">Dieksekusi sungguhan.</span>
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-slate-400">
              Tulis “catat beli kopi 28rb pakai QRIS”, “nabung 500rb buat MacBook”, atau “kalau
              hemat 20% kapan targetku tercapai?”. LISA memanggil hingga 10 tool nyata lewat function
              calling — dengan fallback NLP Indonesia/English yang tetap bekerja offline.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                "SSE stream: status → tool_result → token → done",
                "CRUD transaksi, budget, target, recurring dari chat",
                "Deteksi anomali dan simulasi what-if dalam percakapan",
                "Emotion engine: netral, senang, berpikir, alert, sarkastik",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs text-slate-400">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-teal/25 bg-teal/10">
                    <span className="h-1 w-1 rounded-full bg-teal" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <Button className="mt-7" onClick={() => enter(status === "authenticated" ? "/app/lisa" : "/auth")} trailingIcon={<ArrowRight className="h-4 w-4" />}>
              Coba LISA demo
            </Button>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="relative"
          >
            <MiniLisa />
          </motion.div>
        </div>
      </section>

      <section id="platform" className="relative z-10 mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <p className="label-eyebrow mb-3">One Codebase · Every Surface</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Desktop, mobile web, <span className="neon-text">Android APK.</span>
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Globe2,
              title: "Desktop Web",
              body: "Dashboard V35 grid, 6 switchable nav engines, dan LISA studio layar lebar.",
              badge: "60–120 FPS",
            },
            {
              icon: Smartphone,
              title: "Mobile Web / PWA",
              body: "Bottom dock dengan safe-area, gesture-friendly touch target 44px, chart responsif.",
              badge: "100dvh",
            },
            {
              icon: BrainCircuit,
              title: "Capacitor Android",
              body: "Native bridge untuk haptics, status bar, back button, dan LAN API resolver.",
              badge: "APK ready",
            },
          ].map((item, index) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1, duration: 0.55 }}
              className="glass-soft rounded-2xl p-6"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-teal">
                  <item.icon className="h-5 w-5" />
                </div>
                <span className="chip">{item.badge}</span>
              </div>
              <h3 className="text-sm font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.body}</p>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="glass relative mt-16 overflow-hidden rounded-3xl p-8 text-center sm:p-14"
        >
          <div className="pointer-events-none absolute inset-0 bg-mesh-ambient opacity-80" />
          <div className="relative z-10">
            <p className="label-eyebrow mb-4">Ready for telemetry</p>
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              Arus kasmu sudah punya <span className="neon-text">otak baru.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm text-slate-400">
              Masuk dengan akun demo untuk melihat 705 transaksi, 5 anomali, 8 budget, dan 4 target
              tabungan yang sudah terhubung ke seluruh mesin ML.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button size="lg" onClick={() => enter(status === "authenticated" ? "/app" : "/auth")} trailingIcon={<ArrowRight className="h-4 w-4" />}>
                Mulai demo sekarang
              </Button>
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-[3.25rem] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-6 text-sm text-slate-300 transition-colors hover:border-teal/25 hover:text-white"
              >
                <Globe2 className="h-4 w-4" />
                Dokumentasi API
              </a>
            </div>
          </div>
        </motion.div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-abyss">
              <span className="neon-text font-display text-[11px] font-bold">E</span>
            </div>
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">
              {BRAND.name} · Palembang © 2026
            </span>
          </div>
          <div className="flex items-center gap-5 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-600">
            <span>FastAPI · React · Three.js · Capacitor</span>
            <span className="flex items-center gap-1.5"><span className="h-1 w-1 rounded-full bg-emerald" /> v{BRAND.version}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
