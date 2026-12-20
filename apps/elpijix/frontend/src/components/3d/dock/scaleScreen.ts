import type { DockVariantConfig } from "../dockConfig";

export const SCREEN_W = 1024;
export const SCREEN_H = 600;

const SEG_MAP: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgecd",
  "7": "abc",
  "8": "abcdefg",
  "9": "abfgcd",
  "-": "g",
};

const FONT = '"Segoe UI", Inter, system-ui, sans-serif';

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawSevenSegment(
  ctx: CanvasRenderingContext2D,
  char: string,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: string,
  dim: string,
): void {
  const lit = SEG_MAP[char] ?? "";
  const on = (key: string): boolean => lit.includes(key);
  const gap = Math.max(3, t * 0.28);
  const innerW = w - t * 2 - gap * 2;
  const bar = (sx: number, sy: number, sw: number, sh: number, isOn: boolean): void => {
    ctx.save();
    if (isOn) {
      ctx.shadowColor = color;
      ctx.shadowBlur = t * 1.35;
      ctx.fillStyle = color;
    } else {
      ctx.fillStyle = dim;
    }
    roundRectPath(ctx, sx, sy, sw, sh, Math.min(sw, sh) * 0.42);
    ctx.fill();
    ctx.restore();
  };
  if (innerW > 4) {
    bar(x + t + gap, y, innerW, t, on("a"));
    bar(x + t + gap, y + h / 2 - t / 2, innerW, t, on("g"));
    bar(x + t + gap, y + h - t, innerW, t, on("d"));
  }
  const vh = h / 2 - t - gap * 1.35;
  if (vh > 4) {
    bar(x, y + t + gap, t, vh, on("f"));
    bar(x + w - t, y + t + gap, t, vh, on("b"));
    bar(x, y + h / 2 + gap * 0.35, t, vh, on("e"));
    bar(x + w - t, y + h / 2 + gap * 0.35, t, vh, on("c"));
  }
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left",
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
  ctx.restore();
}

function chip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  bg: string,
  stroke: string,
  color: string,
  glow = false,
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 20);
  if (glow) {
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 22;
  }
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 20);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.font = `800 ${Math.round(h * 0.42)}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

export interface ScaleScreenOpts {
  weight: number;
  target: number;
  variant: DockVariantConfig;
  weighing: boolean;
  xRay: boolean;
}

/** Menggambar layar indikator timbangan digital 7-segmen (1024x600). */
export function drawScaleScreen(ctx: CanvasRenderingContext2D, opts: ScaleScreenOpts): void {
  const { weight, target, variant, weighing, xRay } = opts;
  const W = SCREEN_W;
  const H = SCREEN_H;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#071D23");
  bg.addColorStop(0.55, "#05161C");
  bg.addColorStop(1, "#030D12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Titik grid halus
  ctx.fillStyle = "rgba(94,234,212,0.06)";
  for (let gy = 26; gy < H; gy += 28) {
    for (let gx = 24; gx < W; gx += 28) ctx.fillRect(gx, gy, 2, 2);
  }

  // Bingkai layar
  roundRectPath(ctx, 14, 14, W - 28, H - 28, 38);
  ctx.strokeStyle = "rgba(52,211,153,0.34)";
  ctx.lineWidth = 4;
  ctx.stroke();

  // Header: logo kotak
  const logo = ctx.createLinearGradient(44, 32, 96, 86);
  logo.addColorStop(0, "#34D399");
  logo.addColorStop(1, "#0EA5E9");
  roundRectPath(ctx, 44, 32, 52, 52, 14);
  ctx.fillStyle = logo;
  ctx.fill();
  text(ctx, "EX", 70, 67, `900 26px ${FONT}`, "#04141A", "center");
  text(ctx, "ELPIJI-X", 110, 58, `800 29px ${FONT}`, "#F8FAFC");
  text(ctx, "SMART WEIGHING TERMINAL", 110, 83, `600 16px ${FONT}`, "#8BA6A6");

  // Ikon wifi + ONLINE
  for (const radius of [9, 18, 27]) {
    ctx.beginPath();
    ctx.arc(884, 62, radius, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.strokeStyle = "#34D399";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(884, 62, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#34D399";
  ctx.fill();
  text(ctx, "ONLINE", 902, 70, `700 22px ${FONT}`, "#34D399");

  ctx.strokeStyle = "rgba(148,163,184,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 108);
  ctx.lineTo(980, 108);
  ctx.stroke();

  // Digit 7-segmen
  const display = weight.toFixed(2);
  const digitW = 116;
  const digitH = 218;
  const thick = 26;
  let cursor = 70;
  const digitTop = 134;
  for (const char of display) {
    if (char === ".") {
      ctx.save();
      ctx.shadowColor = "#22C55E";
      ctx.shadowBlur = 28;
      ctx.fillStyle = "#6EF7B0";
      roundRectPath(ctx, cursor + 2, digitTop + digitH - 30, 30, 30, 8);
      ctx.fill();
      ctx.restore();
      cursor += 30 + 22;
    } else {
      drawSevenSegment(ctx, char, cursor, digitTop, digitW, digitH, thick, "#6EF7B0", "rgba(52,211,153,0.075)");
      cursor += digitW + 22;
    }
  }
  text(ctx, "kg", cursor + 4, digitTop + digitH - 22, `800 88px ${FONT}`, "#A7F3D0");

  // Nama varian & detail
  text(ctx, variant.name.toUpperCase(), 70, 402, `800 34px ${FONT}`, "#E2E8F0");
  text(
    ctx,
    `TARGET ${target.toFixed(2)} kg  ·  TARE 0.00 kg  ·  NETTO ${weight.toFixed(2)} kg`,
    70,
    436,
    `600 21px ${FONT}`,
    "#7DD3FC",
  );

  // Bar beban terhadap kapasitas
  text(ctx, `BEBAN / KAPASITAS 60 kg`, 70, 478, `700 17px ${FONT}`, "#94A3B8");
  roundRectPath(ctx, 70, 488, 600, 12, 6);
  ctx.fillStyle = "rgba(148,163,184,0.2)";
  ctx.fill();
  const loadRatio = Math.max(0.015, Math.min(1, target / 60));
  roundRectPath(ctx, 70, 488, 600 * loadRatio, 12, 6);
  ctx.fillStyle = variant.rimColor;
  ctx.fill();

  // Panel status kanan
  const statusText = weighing ? "MENIMBANG" : "STABIL";
  chip(
    ctx,
    744,
    134,
    240,
    64,
    statusText,
    weighing ? "rgba(245,158,11,0.16)" : "rgba(34,197,94,0.16)",
    weighing ? "#F59E0B" : "#34D399",
    weighing ? "#FCD34D" : "#86EFAC",
    !weighing,
  );
  chip(ctx, 744, 212, 114, 46, "ZERO", "rgba(148,163,184,0.08)", "rgba(148,163,184,0.35)", "#CBD5E1");
  chip(
    ctx,
    870,
    212,
    114,
    46,
    "X-RAY",
    xRay ? "rgba(56,189,248,0.18)" : "rgba(148,163,184,0.06)",
    xRay ? "#38BDF8" : "rgba(148,163,184,0.28)",
    xRay ? "#7DD3FC" : "#64748B",
    xRay,
  );

  // Stok tabung
  roundRectPath(ctx, 744, 272, 240, 104, 22);
  ctx.fillStyle = "rgba(15,23,42,0.55)";
  ctx.fill();
  ctx.strokeStyle = "rgba(148,163,184,0.24)";
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, "STOK TABUNG", 762, 302, `700 17px ${FONT}`, "#94A3B8");
  text(ctx, `${variant.stockPercent}%`, 966, 324, `800 34px ${FONT}`, "#F8FAFC", "right");
  roundRectPath(ctx, 762, 340, 204, 14, 7);
  ctx.fillStyle = "rgba(148,163,184,0.2)";
  ctx.fill();
  roundRectPath(ctx, 762, 340, 204 * (variant.stockPercent / 100), 14, 7);
  ctx.fillStyle = variant.rimColor;
  ctx.fill();

  // Baterai / daya
  roundRectPath(ctx, 748, 404, 62, 30, 7);
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 3;
  ctx.stroke();
  roundRectPath(ctx, 811, 412, 6, 14, 2);
  ctx.fillStyle = "#94A3B8";
  ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i < 3 ? "#34D399" : "rgba(148,163,184,0.3)";
    ctx.fillRect(754 + i * 13, 410, 9, 18);
  }
  text(ctx, "PWR 220V · CH 01", 828, 427, `600 20px ${FONT}`, "#94A3B8");

  // Footer
  ctx.strokeStyle = "rgba(148,163,184,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 524);
  ctx.lineTo(980, 524);
  ctx.stroke();
  text(ctx, "NO. 0042 · 20 DES 2026 · 16.45 WIB", 70, 558, `600 20px ${FONT}`, "#64748B");
  text(ctx, "CAP 60 kg · d = 10 g", 966, 558, `600 20px ${FONT}`, "#64748B", "right");

  // Scanline halus
  ctx.fillStyle = "rgba(255,255,255,0.018)";
  for (let y = 18; y < H - 18; y += 8) ctx.fillRect(18, y, W - 36, 2);
}
