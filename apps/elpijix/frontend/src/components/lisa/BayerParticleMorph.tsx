import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export const PIXEL_PALETTE = ["#22C55E", "#38BDF8", "#F472B6", "#FFFFFF"] as const;
export const BAYER_8X8: number[][] = [
  [0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21],
];

export const PARTICLE_SHAPES = [
  { id: "tabung", label: "Tabung Gas Melon 3 kg" },
  { id: "flame", label: "Nyala Api Biru Kompor Gas" },
  { id: "truck", label: "Truk Armada Distribusi LPG" },
  { id: "building", label: "Gedung Pangkalan & Agen" },
  { id: "home", label: "Rumah Tangga Warga" },
  { id: "shield", label: "Perisai Keamanan Regulator" },
  { id: "growth", label: "Grafik Pertumbuhan & Prediksi" },
  { id: "robot", label: "Robot Asisten LISA" },
] as const;
export type ParticleShape = (typeof PARTICLE_SHAPES)[number]["id"];

interface Particle { x: number; y: number; vx: number; vy: number; tx: number; ty: number; phase: number; size: number }

function random(index: number, salt = 0): number { const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453; return value - Math.floor(value); }

function drawShape(ctx: CanvasRenderingContext2D, shape: ParticleShape, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height); ctx.fillStyle = "#FFF"; ctx.strokeStyle = "#FFF"; ctx.lineWidth = Math.max(3, width * .018); ctx.lineCap = "round"; ctx.lineJoin = "round";
  const cx = width / 2; const cy = height / 2; const unit = Math.min(width, height);
  if (shape === "tabung") {
    const bodyW = unit * .32; const bodyH = unit * .56; const x = cx - bodyW / 2; const y = cy - bodyH * .42;
    ctx.beginPath(); ctx.roundRect(x, y, bodyW, bodyH, unit * .04); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(cx, y, bodyW / 2, unit * .045, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(cx - unit * .035, y - unit * .09, unit * .07, unit * .1); ctx.fillRect(cx - unit * .015, y - unit * .14, unit * .03, unit * .08); ctx.fillRect(x + bodyW * .12, y + bodyH * .32, bodyW * .76, unit * .025); ctx.fillRect(x + bodyW * .12, y + bodyH * .5, bodyW * .76, unit * .025);
  } else if (shape === "flame") {
    ctx.beginPath(); ctx.moveTo(cx, height * .12); ctx.bezierCurveTo(width * .75, height * .3, width * .69, height * .65, cx, height * .82); ctx.bezierCurveTo(width * .28, height * .66, width * .28, height * .4, cx, height * .12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(cx, height * .57, unit * .1, unit * .18, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - unit * .18, height * .82, unit * .36, unit * .05);
  } else if (shape === "truck") {
    ctx.fillRect(width * .15, height * .38, width * .52, height * .28); ctx.fillRect(width * .5, height * .28, width * .22, height * .38); ctx.beginPath(); ctx.moveTo(width * .5, height * .3); ctx.lineTo(width * .68, height * .3); ctx.lineTo(width * .7, height * .43); ctx.lineTo(width * .5, height * .43); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(width * .29, height * .72, unit * .06, 0, Math.PI * 2); ctx.arc(width * .63, height * .72, unit * .06, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(width * .2, height * .42, width * .24, height * .12);
  } else if (shape === "building") {
    ctx.fillRect(width * .23, height * .24, width * .54, height * .58); ctx.beginPath(); ctx.moveTo(width * .18, height * .26); ctx.lineTo(cx, height * .1); ctx.lineTo(width * .82, height * .26); ctx.closePath(); ctx.fill(); ctx.fillRect(width * .34, height * .42, width * .12, height * .12); ctx.fillRect(width * .55, height * .42, width * .12, height * .12); ctx.fillRect(width * .44, height * .62, width * .12, height * .2); ctx.fillRect(width * .57, height * .15, width * .08, unit * .08);
  } else if (shape === "home") {
    ctx.fillRect(width * .28, height * .43, width * .44, height * .39); ctx.beginPath(); ctx.moveTo(width * .23, height * .45); ctx.lineTo(cx, height * .16); ctx.lineTo(width * .77, height * .45); ctx.closePath(); ctx.fill(); ctx.fillRect(width * .42, height * .63, width * .12, height * .19); ctx.fillRect(width * .3, height * .5, width * .09, height * .1); ctx.fillRect(width * .6, height * .5, width * .09, height * .1); ctx.fillRect(width * .12, height * .55, width * .055, height * .22);
  } else if (shape === "shield") {
    ctx.beginPath(); ctx.moveTo(cx, height * .1); ctx.lineTo(width * .78, height * .22); ctx.lineTo(width * .72, height * .62); ctx.quadraticCurveTo(cx, height * .88, width * .28, height * .62); ctx.lineTo(width * .22, height * .22); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, height * .46, unit * .14, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, height * .46, unit * .05, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - unit * .015, height * .25, unit * .03, unit * .12);
  } else if (shape === "growth") {
    ctx.fillRect(width * .18, height * .72, width * .64, unit * .025); ctx.fillRect(width * .18, height * .15, unit * .025, height * .59); ctx.fillRect(width * .28, height * .5, width * .07, height * .22); ctx.fillRect(width * .42, height * .38, width * .07, height * .34); ctx.fillRect(width * .56, height * .24, width * .07, height * .48); ctx.beginPath(); ctx.moveTo(width * .3, height * .5); ctx.lineTo(width * .45, height * .34); ctx.lineTo(width * .59, height * .4); ctx.lineTo(width * .75, height * .14); ctx.stroke(); ctx.fillRect(width * .72, height * .14, width * .06, unit * .03);
  } else {
    ctx.fillRect(width * .3, height * .27, width * .4, height * .43); ctx.beginPath(); ctx.arc(cx, height * .25, width * .14, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - unit * .02, height * .12, unit * .04, unit * .12); ctx.beginPath(); ctx.arc(cx, height * .12, unit * .02, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(width * .14, height * .34, width * .15, unit * .03); ctx.fillRect(width * .71, height * .34, width * .15, unit * .03); ctx.fillRect(width * .36, height * .75, width * .09, height * .15); ctx.fillRect(width * .55, height * .75, width * .09, height * .15); ctx.beginPath(); ctx.arc(width * .375, height * .4, unit * .035, 0, Math.PI * 2); ctx.arc(width * .625, height * .4, unit * .035, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(width * .39, height * .52, width * .22, unit * .02);
  }
}

function targetsFor(shape: ParticleShape, count: number, width: number, height: number): Array<{ x: number; y: number }> {
  const offscreen = document.createElement("canvas"); const canvasWidth = Math.max(1, Math.floor(width)); const canvasHeight = Math.max(1, Math.floor(height)); offscreen.width = canvasWidth; offscreen.height = canvasHeight; const ctx = offscreen.getContext("2d"); if (!ctx) return Array.from({ length: count }, () => ({ x: width / 2, y: height / 2 }));
  drawShape(ctx, shape, canvasWidth, canvasHeight); const pixels = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data; const sampled: Array<{ x: number; y: number }> = []; const stride = Math.max(2, Math.floor(unitFrom(width, height) / 90)); for (let y = 0; y < canvasHeight; y += stride) for (let x = 0; x < canvasWidth; x += stride) { const offset = (y * canvasWidth + x) * 4; if ((pixels[offset + 3] ?? 0) > 40) sampled.push({ x, y }); }
  if (!sampled.length) return Array.from({ length: count }, (_, index) => ({ x: width * random(index), y: height * random(index, 1) }));
  return Array.from({ length: count }, (_, index) => { const source = sampled[index % sampled.length] ?? { x: width / 2, y: height / 2 }; if (index < sampled.length) return source; const jitter = random(index, 4) * 1.8; const angle = random(index, 5) * Math.PI * 2; return { x: source.x + Math.cos(angle) * jitter, y: source.y + Math.sin(angle) * jitter }; });
}
function unitFrom(width: number, height: number): number { return Math.min(width, height); }

export function BayerParticleMorph({ compact = false, nested = false }: { compact?: boolean; nested?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shapeRef = useRef<ParticleShape>("tabung");
  const [shape, setShape] = useState<ParticleShape>("tabung");
  const particlesRef = useRef<Particle[]>([]);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const count = 3600;

  const selectShape = (next: ParticleShape): void => { shapeRef.current = next; setShape(next); };

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return; const ctx = canvas.getContext("2d"); if (!ctx) return;
    let width = 1; let height = 1; let frame = 0; let time = 0; let lastShape: ParticleShape = "tabung";

    const applyTargets = (nextShape: ParticleShape): void => { const targets = targetsFor(nextShape, count, width, height); particlesRef.current.forEach((particle, index) => { const target = targets[index] ?? { x: width / 2, y: height / 2 }; const angle = random(index, 9) * Math.PI * 2; particle.tx = target.x; particle.ty = target.y; particle.vx += Math.cos(angle) * 18; particle.vy += Math.sin(angle) * 18; }); };
    const resize = (): void => { const rect = canvas.getBoundingClientRect(); if (rect.width < 1 || rect.height < 1) return; width = Math.floor(rect.width); height = Math.floor(rect.height); canvas.width = width; canvas.height = height; canvas.style.width = `${width}px`; canvas.style.height = `${height}px`; ctx.imageSmoothingEnabled = false; if (!particlesRef.current.length) { const targets = targetsFor(shapeRef.current, count, width, height); particlesRef.current = Array.from({ length: count }, (_, index) => ({ x: random(index) * width, y: random(index, 2) * height, vx: 0, vy: 0, tx: targets[index]?.x ?? width / 2, ty: targets[index]?.y ?? height / 2, phase: random(index, 3) * Math.PI * 2, size: index % 17 === 0 ? 3 : 2 })); } else applyTargets(shapeRef.current); };
    const pointer = (event: PointerEvent): void => { const rect = canvas.getBoundingClientRect(); pointerRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }; }; const leave = (): void => { pointerRef.current = null; };
    canvas.addEventListener("pointermove", pointer); canvas.addEventListener("pointerdown", pointer); canvas.addEventListener("pointerleave", leave); canvas.addEventListener("pointerup", leave); const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null; observer?.observe(canvas); resize(); applyTargets(shapeRef.current); lastShape = shapeRef.current;

    const render = (): void => { time += 1 / 60; if (shapeRef.current !== lastShape) { lastShape = shapeRef.current; applyTargets(lastShape); } ctx.clearRect(0, 0, width, height); ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, width, height); const buckets: Particle[][] = PIXEL_PALETTE.map(() => []); const pointerPosition = pointerRef.current;
      for (let index = 0; index < particlesRef.current.length; index += 1) { const particle = particlesRef.current[index]; if (!particle) continue; const dx = particle.tx - particle.x; const dy = particle.ty - particle.y; particle.vx += dx * .024; particle.vy += dy * .024; const curl = Math.sin(time * 2.4 + particle.phase); particle.vx += Math.cos(particle.phase + time * .7) * .08 + curl * .035; particle.vy += Math.sin(particle.phase + time * .7) * .08 - curl * .035; if (pointerPosition) { const px = particle.x - pointerPosition.x; const py = particle.y - pointerPosition.y; const distance = Math.hypot(px, py); if (distance < 52 && distance > .01) { const force = (1 - distance / 52) * 2.4; particle.vx += (px / distance) * force; particle.vy += (py / distance) * force; } } particle.vx *= .86; particle.vy *= .86; particle.x += particle.vx; particle.y += particle.vy;
        const cellX = Math.max(0, Math.floor(particle.x) % 8); const cellY = Math.max(0, Math.floor(particle.y) % 8); const bayerValue = ((BAYER_8X8[cellY]?.[cellX] ?? 0) / 64); const tone = (particle.phase + time * .04 + bayerValue) % 1; const colorIndex = Math.max(0, Math.min(PIXEL_PALETTE.length - 1, Math.floor(tone * (PIXEL_PALETTE.length - 1)))); const colorIndexBayer = (colorIndex + (bayerValue > .5 ? 1 : 0)) % PIXEL_PALETTE.length; (buckets[colorIndexBayer] ?? buckets[0] ?? []).push(particle); }
      PIXEL_PALETTE.forEach((color, colorIndex) => { ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 6; for (const particle of buckets[colorIndex] ?? []) ctx.fillRect(Math.round(particle.x), Math.round(particle.y), particle.size, particle.size); }); ctx.shadowBlur = 0; ctx.imageSmoothingEnabled = false; frame = requestAnimationFrame(render); };
    render(); return () => { cancelAnimationFrame(frame); observer?.disconnect(); canvas.removeEventListener("pointermove", pointer); canvas.removeEventListener("pointerdown", pointer); canvas.removeEventListener("pointerleave", leave); canvas.removeEventListener("pointerup", leave); };
  }, []);

  return <motion.div className={compact ? "h-full rounded-2xl border border-white/10 bg-[#0F172A] p-1.5 shadow-lift" : nested ? "" : "rounded-3xl border border-white/10 bg-[#0F172A] p-4 shadow-lift"} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>{!compact && !nested ? <div className="mb-3 flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-white">Seni Partikel LISA</span><span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-slate-400">3.600 partikel pixel</span></div> : null}<canvas ref={canvasRef} className={compact ? "h-full w-full rounded-xl border border-white/10 bg-[#071318] [image-rendering:pixelated]" : nested ? "mx-auto h-[220px] w-full rounded-2xl border border-white/10 bg-[#071318] [image-rendering:pixelated]" : "mx-auto h-[300px] w-full rounded-2xl border border-white/10 bg-[#071318] [image-rendering:pixelated]"} aria-label="Partikel LPG yang bergerak dengan dispersi, siklus, dan repulsi kursor" />{!compact ? <div className="mt-3 flex flex-wrap justify-center gap-1.5">{PARTICLE_SHAPES.map((item) => <button key={item.id} type="button" onClick={() => selectShape(item.id)} className={`rounded-full border px-2 py-1 text-[9px] font-bold transition ${shape === item.id ? "border-emerald-300/60 bg-emerald-400/15 text-white" : "border-white/15 bg-white/5 text-slate-300 hover:border-white/30"}`} aria-pressed={shape === item.id}>{item.label}</button>)}</div> : null}</motion.div>;
}
