import * as THREE from "three";
import type { DockVariantConfig } from "../dockConfig";
import { roundRectPath } from "./scaleScreen";

const FONT = '"Segoe UI", Inter, system-ui, sans-serif';

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function cachedTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  configure?: (texture: THREE.CanvasTexture) => void,
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  configure?.(texture);
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

function drawHazardBand(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, stripe: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#FACC15";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#0F172A";
  const period = stripe * 2;
  const start = x - h - period + (x % period);
  for (let sx = start; sx < x + w + period; sx += period) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + stripe, y + h);
    ctx.lineTo(sx + stripe + h, y);
    ctx.lineTo(sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function spacedText(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  spacing: number,
  align: "left" | "center" = "left",
): number {
  const chars = [...value];
  const widths = chars.map((char) => ctx.measureText(char).width + spacing);
  const total = widths.reduce((sum, w) => sum + w, 0) - spacing;
  let cursor = align === "center" ? x - total / 2 : x;
  ctx.textAlign = "left";
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, y);
    cursor += widths[index] ?? 0;
  });
  return total;
}

/* ----------------------------- hazard tape ----------------------------- */

export function hazardTexture(repeatX = 1): THREE.CanvasTexture {
  return cachedTexture(
    `hazard-${repeatX}`,
    512,
    64,
    (ctx, w, h) => {
      drawHazardBand(ctx, 0, 0, w, h, 32);
    },
    (texture) => {
      texture.wrapS = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, 1);
    },
  );
}

/* ------------------------------- lantai -------------------------------- */

export function floorTexture(): THREE.CanvasTexture {
  return cachedTexture("floor", 1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const base = ctx.createRadialGradient(cx, cy, 80, cx, cy, 520);
    base.addColorStop(0, "#14323C");
    base.addColorStop(0.55, "#0C2029");
    base.addColorStop(1, "#05121A");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Grid lantai
    ctx.strokeStyle = "rgba(125,211,252,0.055)";
    ctx.lineWidth = 2;
    for (let pos = 0; pos <= w; pos += 64) {
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(w, pos);
      ctx.stroke();
    }

    // Noda halus
    let seed = 1337;
    const rnd = (): number => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 700; i += 1) {
      ctx.fillStyle = `rgba(148,197,214,${0.015 + rnd() * 0.03})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const ring = (radius: number, color: string, width: number, dash: number[] = []): void => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    ring(504, "rgba(148,163,184,0.2)", 5);
    ring(472, "rgba(250,204,21,0.4)", 9, [30, 22]);
    ring(408, "rgba(56,189,248,0.2)", 3);
    ring(344, "rgba(148,163,184,0.14)", 2);
    ring(262, "rgba(148,163,184,0.12)", 2);

    // Garis ukur radial
    ctx.save();
    ctx.strokeStyle = "rgba(148,197,214,0.13)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const inner = i % 3 === 0 ? 408 : 434;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * 472, cy + Math.sin(angle) * 472);
      ctx.stroke();
    }
    ctx.restore();

    // Kill text halus di depan
    ctx.save();
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = "rgba(148,197,214,0.28)";
    ctx.textAlign = "center";
    ctx.fillText("ZONA TIMBANG · PANGKALAN RAYHAN", cx, cy + 420);
    ctx.restore();
  });
}

/* ------------------------------ dek timbang ----------------------------- */

export function deckTexture(): THREE.CanvasTexture {
  return cachedTexture("deck", 1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const base = ctx.createRadialGradient(cx, cy, 60, cx, cy, 512);
    base.addColorStop(0, "#1C2E3A");
    base.addColorStop(0.6, "#14242F");
    base.addColorStop(1, "#0A151D");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Tekstur karet anti-selip
    let seed = 23;
    const rnd = (): number => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 3200; i += 1) {
      ctx.fillStyle = `rgba(226,232,240,${0.02 + rnd() * 0.05})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    const ring = (radius: number, color: string, width: number, dash: number[] = []): void => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    ring(492, "rgba(250,204,21,0.55)", 10, [28, 22]);
    ring(456, "rgba(148,163,184,0.26)", 3);
    ring(404, "rgba(56,189,248,0.22)", 3, [10, 14]);
    ring(352, "rgba(148,163,184,0.24)", 3);
    ring(292, "rgba(148,163,184,0.18)", 2);
    ring(232, "rgba(148,163,184,0.16)", 2);
    ring(172, "rgba(148,163,184,0.18)", 2);

    // Tick ukur radial
    ctx.save();
    for (let i = 0; i < 72; i += 1) {
      const angle = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      ctx.strokeStyle = major ? "rgba(226,232,240,0.5)" : "rgba(148,163,184,0.28)";
      ctx.lineWidth = major ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * (major ? 408 : 422), cy + Math.sin(angle) * (major ? 408 : 422));
      ctx.lineTo(cx + Math.cos(angle) * 444, cy + Math.sin(angle) * 444);
      ctx.stroke();
    }
    ctx.restore();

    // Garis silang tengah
    ctx.save();
    ctx.strokeStyle = "rgba(148,163,184,0.2)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 12]);
    ctx.beginPath();
    ctx.moveTo(cx - 430, cy);
    ctx.lineTo(cx + 430, cy);
    ctx.moveTo(cx, cy - 430);
    ctx.lineTo(cx, cy + 430);
    ctx.stroke();
    ctx.restore();

    // Legenda varian di depan
    const legend: Array<[string, string]> = [
      ["#22C55E", "3 KG"],
      ["#EC4899", "5,5 KG"],
      ["#0EA5E9", "12 KG"],
    ];
    ctx.textBaseline = "middle";
    legend.forEach(([color, label], index) => {
      const x = cx + (index - 1) * 190;
      ctx.beginPath();
      ctx.arc(x - 44, 778, 11, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = `700 24px ${FONT}`;
      ctx.fillStyle = "rgba(226,232,240,0.78)";
      ctx.textAlign = "left";
      ctx.fillText(label, x - 24, 780);
    });

    ctx.textAlign = "center";
    ctx.font = `800 32px ${FONT}`;
    ctx.fillStyle = "rgba(226,232,240,0.66)";
    ctx.fillText("ELPIJI-X · SMART WEIGHING", cx, 832);
    ctx.font = `600 22px ${FONT}`;
    ctx.fillStyle = "rgba(148,163,184,0.6)";
    ctx.fillText("LETAKKAN TABUNG DI TENGAH · MAKS 60 KG · RESOLUSI 10 G", cx, 868);

    // Teks belakang
    ctx.save();
    ctx.translate(cx, 196);
    ctx.rotate(Math.PI);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = "rgba(148,163,184,0.4)";
    ctx.fillText("PLATFORM STAINLESS · 4 LOAD CELL", 0, 0);
    ctx.restore();
  });
}

/* ------------------------------- dinding ------------------------------- */

export function wallTexture(): THREE.CanvasTexture {
  return cachedTexture("wall", 2048, 820, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w * 0.35, h);
    bg.addColorStop(0, "#103A36");
    bg.addColorStop(0.5, "#0A2429");
    bg.addColorStop(1, "#06151C");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Cahaya panggung
    const glow = ctx.createRadialGradient(620, 300, 30, 620, 300, 900);
    glow.addColorStop(0, "rgba(52,211,153,0.26)");
    glow.addColorStop(0.45, "rgba(14,165,233,0.09)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Berkas cahaya diagonal
    ctx.save();
    ctx.fillStyle = "rgba(94,234,212,0.05)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(360, 0);
    ctx.lineTo(90, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(125,211,252,0.045)";
    ctx.beginPath();
    ctx.moveTo(1980, 0);
    ctx.lineTo(2048, 0);
    ctx.lineTo(2048, h);
    ctx.lineTo(1820, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Pola titik & garis tipis
    ctx.fillStyle = "rgba(148,197,214,0.08)";
    for (let y = 40; y < h - 60; y += 44) {
      for (let x = 30; x < w; x += 44) ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = "rgba(148,197,214,0.07)";
    ctx.lineWidth = 2;
    for (let x = 256; x < w; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h - 60);
      ctx.stroke();
    }

    // Pil lokasi kiri atas
    ctx.save();
    roundRectPath(ctx, 96, 58, 604, 58, 29);
    ctx.fillStyle = "rgba(15,23,42,0.55)";
    ctx.fill();
    ctx.strokeStyle = "rgba(110,231,183,0.38)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(130, 87, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#34D399";
    ctx.fill();
    ctx.font = `700 24px ${FONT}`;
    ctx.fillStyle = "#D1FAE5";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("PANGKALAN RAYHAN · PALEMBANG", 154, 89);
    ctx.restore();

    // Judul kiri
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `900 66px ${FONT}`;
    ctx.fillText("SMART DIGITAL", 100, 208);
    ctx.fillStyle = "#A7F3D0";
    ctx.font = `800 58px ${FONT}`;
    ctx.fillText("WEIGHING STATION", 100, 278);
    ctx.fillStyle = "rgba(203,213,225,0.62)";
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText("FUEL  ·  MEASURE  ·  DELIVER", 102, 326);
    ctx.restore();

    // Wordmark besar kanan atas
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const word = ctx.createLinearGradient(1030, 150, 1900, 280);
    word.addColorStop(0, "#F8FAFC");
    word.addColorStop(0.55, "#D1FAE5");
    word.addColorStop(1, "#7DD3FC");
    ctx.fillStyle = word;
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.font = `900 168px ${FONT}`;
    ctx.fillText("ELPIJI-X", 1026, 262);
    ctx.restore();

    ctx.save();
    ctx.font = `700 28px ${FONT}`;
    ctx.fillStyle = "rgba(165,243,252,0.82)";
    spacedText(ctx, "FUEL · MEASURE · DELIVER", 1036, 312, 5);
    ctx.restore();

    // Spesifikasi kanan
    const specs: Array<[string, string]> = [
      ["60 kg", "KAPASITAS"],
      ["10 g", "RESOLUSI"],
      ["IoT", "TERHUBUNG"],
    ];
    ctx.save();
    ctx.strokeStyle = "rgba(148,163,184,0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1036, 350);
    ctx.lineTo(1950, 350);
    ctx.stroke();
    specs.forEach(([value, label], index) => {
      const x = 1036 + index * 310;
      ctx.font = `800 54px ${FONT}`;
      ctx.fillStyle = index === 2 ? "#7DD3FC" : "#F8FAFC";
      ctx.textAlign = "left";
      ctx.fillText(value, x, 420);
      ctx.font = `700 20px ${FONT}`;
      ctx.fillStyle = "rgba(148,163,184,0.86)";
      spacedText(ctx, label, x, 452, 3);
      if (index > 0) {
        ctx.strokeStyle = "rgba(148,163,184,0.22)";
        ctx.beginPath();
        ctx.moveTo(x - 36, 382);
        ctx.lineTo(x - 36, 458);
        ctx.stroke();
      }
    });
    ctx.restore();

    // Garis penggaris dekoratif kiri bawah
    ctx.save();
    ctx.strokeStyle = "rgba(148,197,214,0.22)";
    for (let i = 0; i < 46; i += 1) {
      const x = 102 + i * 18;
      const tall = i % 5 === 0;
      ctx.lineWidth = tall ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x, 540);
      ctx.lineTo(x, 540 + (tall ? 30 : 16));
      ctx.stroke();
    }
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = "rgba(148,197,214,0.48)";
    ctx.fillText("SKALA TERKALIBRASI · KELAS III · 60 kg × 10 g", 102, 606);
    ctx.restore();

    // Pita hazard bawah
    drawHazardBand(ctx, 0, 766, w, 54, 30);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(0, 760, w, 8);
  });
}

/* ------------------------------- manometer ------------------------------ */

export function gaugeTexture(): THREE.CanvasTexture {
  return cachedTexture("gauge", 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#0F172A";
    ctx.stroke();

    // Pita warna tekanan
    const arc = (start: number, end: number, color: string): void => {
      ctx.beginPath();
      ctx.arc(cx, cy, 96, start, end);
      ctx.strokeStyle = color;
      ctx.lineWidth = 12;
      ctx.stroke();
    };
    arc(Math.PI * 0.78, Math.PI * 1.32, "#22C55E");
    arc(Math.PI * 1.32, Math.PI * 1.72, "#F59E0B");
    arc(Math.PI * 1.72, Math.PI * 2.22, "#EF4444");

    // Skala
    ctx.fillStyle = "#0F172A";
    for (let i = 0; i <= 10; i += 1) {
      const angle = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
      const inner = i % 5 === 0 ? 68 : 78;
      ctx.save();
      ctx.lineWidth = i % 5 === 0 ? 5 : 3;
      ctx.strokeStyle = "#0F172A";
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * 86, cy + Math.sin(angle) * 86);
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = `800 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("0", cx - 62, cy + 66);
    ctx.fillText("5", cx, cy - 64);
    ctx.fillText("10", cx + 68, cy + 64);
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = "#475569";
    ctx.fillText("kg/cm²", cx, cy + 84);

    // Jarum
    const needle = Math.PI * 0.78 + 0.42 * Math.PI * 1.44;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needle);
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(0, -7);
    ctx.lineTo(76, 0);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fillStyle = "#DC2626";
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
  });
}

/* ----------------------------- badge stok 3D ---------------------------- */

export function stockBadgeTexture(variant: DockVariantConfig): THREE.CanvasTexture {
  return cachedTexture(`badge-${variant.key}-${variant.stockPercent}`, 512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    roundRectPath(ctx, 6, 6, w - 12, h - 12, 74);
    ctx.fillStyle = "rgba(4,24,16,0.86)";
    ctx.fill();
    ctx.strokeStyle = "#86EFAC";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.font = `800 64px ${FONT}`;
    ctx.fillStyle = "#D1FAE5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`ISI ${variant.stockPercent}%`, w / 2, h / 2 + 2);
  });
}

/* --------------------------- papan merek platform ---------------------- */

export function brandStripTexture(): THREE.CanvasTexture {
  return cachedTexture("brand-strip", 1024, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    roundRectPath(ctx, 10, 10, w - 20, h - 20, 38);
    ctx.fillStyle = "rgba(4,20,26,0.86)";
    ctx.fill();
    ctx.strokeStyle = "rgba(94,234,212,0.55)";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = "#E2E8F0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ELPIJI-X  ·  SMART WEIGHING PLATFORM  ·  CAP 60 KG", w / 2, h / 2 + 2);
  });
}
