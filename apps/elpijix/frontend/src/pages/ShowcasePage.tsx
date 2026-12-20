import { AnimatePresence, motion } from "framer-motion";
import {
  Boxes,
  Check,
  Flame,
  Gauge,
  Move3d,
  RefreshCw,
  RotateCw,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Weight,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Lpg3DViewer } from "../components/3d/Lpg3DViewer";
import {
  DOCK_VARIANTS,
  DOCK_VARIANT_ORDER,
  SmartWeighingDockViewer,
  formatHET,
  type DockVariantKey,
} from "../components/3d/SmartWeighingDock";
import { SIM_DURATION } from "../components/3d/dock/sim";
import { SplitRevealHeading } from "../components/motion/Motion";

type IconType = LucideIcon;
type Phase = "weighing" | "stable";

const WEIGH_HOLD_MS = Math.round(SIM_DURATION * 1000) + 180;

const VARIANT_TAG: Record<DockVariantKey, string> = {
  melon: "Tabung melon",
  bright: "Bright Gas",
  heavy: "Elpiji 12 kg",
};

const VARIANT_CATEGORY: Record<DockVariantKey, string> = {
  melon: "Bersubsidi",
  bright: "Non-subsidi",
  heavy: "Rumah tangga & usaha",
};

const FACTS: Array<{ icon: IconType; value: string; label: string }> = [
  { icon: Weight, value: "60 kg", label: "Kapasitas" },
  { icon: Gauge, value: "10 g", label: "Resolusi" },
  { icon: Boxes, value: "4 titik", label: "Load cell" },
  { icon: Wifi, value: "Online", label: "Indikator IoT" },
];

const SCENE_PARTS: Array<{ title: string; detail: string }> = [
  {
    title: "Platform timbang stainless",
    detail: "Dek karet anti-selip dengan peta zona timbang, pita hazard, cincin LED berdenyut, dan baut flange.",
  },
  {
    title: "Tabung LPG berlabel",
    detail: "Kerah pelindung tiga bilah, katup kuningan, roda tangan, regulator, dan manometer berjarum.",
  },
  {
    title: "Selang ke kompor satu tungku",
    detail: "Selang karet melengkung ke kompor di troli stainless, lengkap dengan kenop kontrol dan api biru beranimasi.",
  },
  {
    title: "Kolom indikator 7-segmen",
    detail: "Layar digital menampilkan berat aktual, status MENIMBANG atau STABIL, Wi-Fi, baterai, dan stok.",
  },
  {
    title: "Latar pangkalan & stok cadangan",
    detail: "Papan nama Pangkalan Rayhan, lantai beton bertanda zona timbang, dan tabung cadangan berjajar di belakang.",
  },
];

/** Meniru kurva pegas yang sama dengan simulasi 3D agar readout DOM sinkron dengan layar timbangan. */
function useWeighedValue(target: number, weighing: boolean, token: number): number {
  const [value, setValue] = useState(() => (weighing ? 0 : target));
  useEffect(() => {
    if (!weighing) {
      setValue(target);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    setValue(0);
    let raf = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      if (start === null) start = now;
      const p = Math.min(1, (now - start) / 1000 / SIM_DURATION);
      setValue(p >= 1 ? target : Math.max(0, target * (1 - Math.exp(-5.4 * p) * Math.cos(7.2 * p))));
      if (p < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [target, weighing, token]);
  return value;
}

function toggleClass(active: boolean): string {
  const base =
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06161F] active:scale-[0.97]";
  return `${base} ${
    active
      ? "border-sky-300/50 bg-sky-400/20 text-sky-50 shadow-[0_0_18px_rgba(56,189,248,0.22)]"
      : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:bg-white/10 hover:text-white"
  }`;
}

export function ShowcasePage() {
  const [variantKey, setVariantKey] = useState<DockVariantKey>("melon");
  const [xRay, setXRay] = useState(false);
  const [flameOn, setFlameOn] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [phase, setPhase] = useState<Phase>("weighing");
  const [simToken, setSimToken] = useState(0);
  const timerRef = useRef<number | null>(null);

  const variant = DOCK_VARIANTS[variantKey];
  const weighing = phase === "weighing";
  const weighed = useWeighedValue(variant.weight, weighing, simToken);

  const startWeighing = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPhase("weighing");
    setSimToken((value) => value + 1);
    timerRef.current = window.setTimeout(() => {
      setPhase("stable");
      timerRef.current = null;
    }, WEIGH_HOLD_MS);
  }, []);

  useEffect(() => {
    startWeighing();
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [startWeighing]);

  const selectVariant = (key: DockVariantKey): void => {
    setVariantKey(key);
    startWeighing();
  };

  const readouts: Array<{ label: string; value: string; sub: string; icon: IconType; iconClass: string; bar?: number; extra?: ReactNode }> = [
    {
      label: "Beban terukur",
      value: `${weighed.toFixed(2)} kg`,
      sub: `Target ${variant.weight.toFixed(2)} kg · Tare 0.00 kg`,
      icon: Weight,
      iconClass: "text-emerald-300",
    },
    {
      label: "Isi tabung",
      value: `${variant.stockPercent}%`,
      sub: "Stok pangkalan · estimasi isi tabung",
      icon: Gauge,
      iconClass: "text-sky-300",
      bar: variant.stockPercent,
    },
    {
      label: "Nyala api",
      value: flameOn ? "Menyala" : "Mati",
      sub: flameOn ? "Api biru kompor aktif" : "Kompor dalam keadaan padam",
      icon: Flame,
      iconClass: flameOn ? "text-sky-300" : "text-slate-500",
    },
    {
      label: "Mode tampilan",
      value: xRay ? "X-Ray" : "Solid",
      sub: xRay ? "Cairan & badge stok terlihat" : "Material tabung tampak penuh",
      icon: ScanEye,
      iconClass: xRay ? "text-sky-300" : "text-slate-400",
    },
  ];

  const specs: Array<{ label: string; value: string }> = [
    { label: "Berat isi", value: variant.weightLabel },
    { label: "Harga eceran", value: formatHET(variant.het) },
    { label: "Diameter", value: `${variant.diameterCm} cm` },
    { label: "Tinggi tabung", value: `${variant.heightCm} cm` },
    { label: "Kategori", value: VARIANT_CATEGORY[variantKey] },
    { label: "Stok pangkalan", value: `${variant.stockPercent}%` },
  ];

  return (
    <div className="mx-auto max-w-[1540px] space-y-5 px-4 py-8 sm:px-6">
      {/* Hero + pemilih varian */}
      <motion.section
        className="card relative overflow-hidden p-5 sm:p-7"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-melon/15 via-flame/10 to-transparent blur-2xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-melon via-flame to-bright" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-melon/25 bg-melon/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-melon-dark">
                <Sparkles className="h-3 w-3" /> Studio Timbang 3D
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                <ShieldCheck className="h-3 w-3 text-flame" /> Pangkalan Rayhan
              </span>
            </div>
            <SplitRevealHeading
              tag="h1"
              className="mt-3 text-2xl font-black tracking-[-0.03em] text-slate-950 sm:text-[34px] sm:leading-[1.08]"
              text="Smart Pangkalan Weighing Dock 3D"
            />
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              Adegan timbang digital yang jauh lebih hidup: platform stainless empat load cell, tabung LPG berlabel dengan
              kerah pelindung dan regulator, selang karet ke kompor berapi biru, layar indikator 7-segmen, sampai stok
              tabung cadangan di latar pangkalan.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {FACTS.map((fact) => (
              <div key={fact.label} className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white/85 px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <fact.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-black leading-tight text-slate-900">{fact.value}</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{fact.label}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative mt-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Pilih varian tabung</p>
            <p className="hidden text-[11px] font-semibold text-slate-400 sm:block">
              Mengganti varian akan menimbang ulang tabung secara otomatis
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {DOCK_VARIANT_ORDER.map((key) => {
              const item = DOCK_VARIANTS[key];
              const active = key === variantKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectVariant(key)}
                  aria-pressed={active}
                  className={`group relative flex items-center gap-3 overflow-hidden rounded-2xl border p-3 pr-9 text-left transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-melon/60 focus-visible:ring-offset-2 ${
                    active
                      ? "bg-white shadow-lift"
                      : "border-slate-200 bg-slate-50/80 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:shadow-glass"
                  }`}
                  style={
                    active
                      ? { borderColor: item.rimColor, boxShadow: `0 14px 34px ${item.rimColor}24, inset 0 1px 0 rgba(255,255,255,0.6)` }
                      : undefined
                  }
                >
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: active ? item.rimColor : "transparent" }} />
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-inner"
                    style={{ background: `linear-gradient(145deg, ${item.bodyColor}, ${item.bodyDeep})` }}
                  >
                    <Flame className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-extrabold uppercase tracking-[0.16em]" style={{ color: item.bodyDeep }}>
                      {VARIANT_TAG[key]} · {item.heightCm} cm
                    </span>
                    <span className="block truncate text-sm font-black text-slate-900">{item.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                      <span>HET {formatHET(item.het)}</span>
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                      <span>Stok {item.stockPercent}%</span>
                    </span>
                  </span>
                  <span
                    className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full text-white transition"
                    style={{ background: active ? item.rimColor : "#CBD5E1" }}
                  >
                    {active ? <Check className="h-3 w-3" strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* Panggung 3D utama */}
      <motion.section
        className="overflow-hidden rounded-3xl border border-slate-800/80 bg-[#04121A] shadow-[0_24px_70px_rgba(4,18,26,0.35)]"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.08, ease: "easeOut" }}
        aria-label="Adegan 3D Weighing Dock"
      >
        <div className="flex flex-col gap-3 border-b border-white/10 bg-[#06161F] px-4 py-3.5 sm:px-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300/80">
                Live render · Smart digital weighing platform
              </p>
              <p className="truncate text-sm font-black text-white">
                {variant.name}
                <span className="ml-2 font-semibold text-slate-400">
                  {variant.weightLabel} · {variant.diameterCm} × {variant.heightCm} cm
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Kontrol adegan 3D">
            <button type="button" onClick={() => setXRay((value) => !value)} aria-pressed={xRay} className={toggleClass(xRay)}>
              <ScanEye className="h-3.5 w-3.5" /> X-Ray Stok
            </button>
            <button type="button" onClick={() => setFlameOn((value) => !value)} aria-pressed={flameOn} className={toggleClass(flameOn)}>
              <Flame className="h-3.5 w-3.5" /> Api Biru
            </button>
            <button type="button" onClick={() => setAutoRotate((value) => !value)} aria-pressed={autoRotate} className={toggleClass(autoRotate)}>
              <RotateCw className={autoRotate ? "h-3.5 w-3.5 animate-spin [animation-duration:2.6s]" : "h-3.5 w-3.5"} /> Putar 3D
            </button>
            <button
              type="button"
              onClick={startWeighing}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/50 bg-gradient-to-r from-emerald-500 to-sky-500 px-3.5 py-1.5 text-[11px] font-extrabold text-white shadow-[0_6px_20px_rgba(16,185,129,0.3)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06161F] active:scale-[0.97]"
            >
              <RefreshCw className={weighing ? "h-3.5 w-3.5 animate-spin [animation-duration:0.9s]" : "h-3.5 w-3.5"} /> Timbang Ulang
            </button>
          </div>
        </div>

        <div className="relative">
          <div className="h-[430px] w-full sm:h-[500px] xl:h-[580px]">
            <SmartWeighingDockViewer
              variantKey={variantKey}
              xRay={xRay}
              flameOn={flameOn}
              weighing={weighing}
              simulateToken={simToken}
              autoRotate={autoRotate}
              className="h-full w-full"
            />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(2,8,14,0.45))]" />

          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
            <div className="rounded-2xl border border-white/10 bg-slate-950/55 px-3 py-2 backdrop-blur-md">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-emerald-300/90">Stasiun 01 · Pangkalan Rayhan</p>
              <p className="text-[11px] font-semibold text-slate-200">Platform timbang · Kompor · Indikator</p>
            </div>
            <AnimatePresence>
              {xRay ? (
                <motion.div
                  key="xray"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  className="rounded-full border border-sky-300/40 bg-sky-500/20 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-sky-100 backdrop-blur-md"
                >
                  X-Ray aktif · Isi {variant.stockPercent}%
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 sm:p-4">
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.35)] backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">
                <Weight className="h-3 w-3 text-emerald-300" /> Beban terukur
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-mono text-[30px] font-black leading-none tracking-tight text-emerald-200 tabular-nums sm:text-[38px]">
                  {weighed.toFixed(2)}
                </span>
                <span className="text-sm font-extrabold text-emerald-300/80">kg</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] ${
                    weighing
                      ? "border-amber-300/40 bg-amber-400/15 text-amber-200"
                      : "border-emerald-300/40 bg-emerald-400/15 text-emerald-200"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${weighing ? "animate-pulse bg-amber-300" : "bg-emerald-300"}`} />
                  {weighing ? "Menimbang" : "Stabil"}
                </span>
              </div>
              <p className="mt-1.5 text-[10px] font-semibold text-slate-400">
                Target {variant.weight.toFixed(2)} kg · Tare 0.00 kg · Resolusi 10 g
              </p>
            </div>
            <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/55 px-3 py-1.5 text-[10px] font-semibold text-slate-300 backdrop-blur-md sm:inline-flex">
              <Move3d className="h-3.5 w-3.5 text-sky-300" /> Seret untuk memutar tampilan
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 border-t border-white/10 bg-[#06161F] lg:grid-cols-4">
          {readouts.map((item, index) => (
            <div
              key={item.label}
              className={`px-4 py-4 sm:px-5 ${index % 2 === 1 ? "border-l border-white/10" : ""} ${
                index >= 2 ? "border-t border-white/10 lg:border-t-0" : ""
              } ${index === 2 ? "lg:border-l lg:border-white/10" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{item.label}</p>
                <item.icon className={`h-4 w-4 ${item.iconClass}`} />
              </div>
              <p className="mt-1.5 text-xl font-black tracking-tight text-white tabular-nums sm:text-2xl">{item.value}</p>
              {item.bar !== undefined ? (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-[width] duration-700"
                    style={{ width: `${item.bar}%`, background: variant.rimColor }}
                  />
                </div>
              ) : null}
              <p className="mt-1.5 text-[11px] leading-snug text-slate-400">{item.sub}</p>
            </div>
          ))}
        </div>
      </motion.section>

      {/* Kartu detail */}
      <div className="grid gap-4 lg:grid-cols-3">
        <motion.article
          className="card flex flex-col p-5"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Spesifikasi varian</p>
              <h3 className="mt-0.5 text-lg font-black tracking-tight text-slate-950">{variant.name}</h3>
            </div>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-inner"
              style={{ background: `linear-gradient(145deg, ${variant.bodyColor}, ${variant.bodyDeep})` }}
            >
              <Flame className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{variant.blurb}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2.5">
            {specs.map((spec) => (
              <div key={spec.label} className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
                <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{spec.label}</dt>
                <dd className="mt-0.5 text-sm font-black text-slate-900">{spec.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 rounded-2xl border border-slate-100 bg-white px-3.5 py-3">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-slate-500">Ketersediaan stok pangkalan</span>
              <span className="tabular-nums text-slate-900">{variant.stockPercent}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-[width] duration-700"
                style={{ width: `${variant.stockPercent}%`, background: `linear-gradient(90deg, ${variant.bodyDeep}, ${variant.rimColor})` }}
              />
            </div>
          </div>
        </motion.article>

        <motion.article
          className="card flex flex-col p-5"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, delay: 0.05, ease: "easeOut" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Isi adegan 3D</p>
              <h3 className="mt-0.5 text-lg font-black tracking-tight text-slate-950">Detail yang bisa dijelajahi</h3>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Boxes className="h-5 w-5" />
            </span>
          </div>
          <ul className="mt-4 space-y-3">
            {SCENE_PARTS.map((part, index) => (
              <li key={part.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-black text-slate-700">
                  {index + 1}
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900">{part.title}</span>
                  <span className="block text-xs leading-relaxed text-slate-500">{part.detail}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-melon/20 bg-melon/[0.06] px-3.5 py-3 text-xs leading-relaxed text-slate-600">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-melon" />
            <p>
              <span className="font-bold text-slate-800">Coba:</span> tekan <span className="font-semibold text-slate-800">Timbang Ulang</span>{" "}
              untuk melihat respons pegas timbangan, atau aktifkan <span className="font-semibold text-slate-800">X-Ray Stok</span> untuk
              mengintip cairan LPG di dalam tabung.
            </p>
          </div>
        </motion.article>

        <motion.article
          className="card flex flex-col p-5"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, delay: 0.1, ease: "easeOut" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Studio 3D · Tabung interaktif</p>
              <h3 className="mt-0.5 text-lg font-black tracking-tight text-slate-950">Tabung LPG interaktif</h3>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <RotateCw className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 h-[300px] overflow-hidden rounded-2xl border border-slate-900/10 bg-[#071318] sm:h-[360px]">
            <Lpg3DViewer
              variant={variant.name}
              stockPercent={variant.stockPercent}
              xRayMode={xRay}
              showFlame={flameOn}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Model tabung terpisah yang bisa diputar dengan seret. Pilihan varian, tombol <span className="font-semibold text-slate-700">X-Ray Stok</span>,
            dan <span className="font-semibold text-slate-700">Api Biru</span> di panggung utama ikut menyinkronkan tampilan tabung ini.
          </p>
        </motion.article>
      </div>

      <p className="px-1 pb-2 text-center text-[11px] text-slate-400">
        Adegan 3D dirender real-time dengan Three.js · Berat, HET, dan stok mengikuti konfigurasi demo ELPIJI-X.
      </p>
    </div>
  );
}
