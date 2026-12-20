import * as THREE from "three";
import type { DockVariantConfig } from "../dockConfig";
import { roundRectPath } from "./scaleScreen";

const FONT = '"Segoe UI", Inter, system-ui, sans-serif';
const cache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawFlameMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, outer: string, inner: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, -66);
  ctx.bezierCurveTo(30, -34, 56, -8, 56, 26);
  ctx.bezierCurveTo(56, 58, 32, 78, 0, 78);
  ctx.bezierCurveTo(-32, 78, -56, 58, -56, 26);
  ctx.bezierCurveTo(-56, 2, -38, -14, -26, -30);
  ctx.bezierCurveTo(-20, -18, -12, -10, -4, -8);
  ctx.bezierCurveTo(-4, -30, -2, -50, 0, -66);
  ctx.closePath();
  ctx.fillStyle = outer;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, -16);
  ctx.bezierCurveTo(22, 6, 30, 22, 30, 40);
  ctx.bezierCurveTo(30, 60, 16, 72, 0, 72);
  ctx.bezierCurveTo(-16, 72, -30, 60, -30, 40);
  ctx.bezierCurveTo(-30, 24, -16, 12, 2, -16);
  ctx.closePath();
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.restore();
}

/** Label tabung melingkar (2048x512, rasio 4:1) yang dipetakan ke kerucut silinder. */
export function labelTexture(variant: DockVariantConfig): THREE.CanvasTexture {
  const existing = cache.get(variant.key);
  if (existing) return existing;
  const W = 2048;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
    bg.addColorStop(0, variant.labelBgTop);
    bg.addColorStop(1, variant.labelBgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Bentuk dekoratif
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.arc(1890, 40, 240, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(90, 500, 200, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(560, 0);
    ctx.lineTo(760, 0);
    ctx.lineTo(600, H);
    ctx.lineTo(400, H);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1500, 0);
    ctx.lineTo(1600, 0);
    ctx.lineTo(1440, H);
    ctx.lineTo(1340, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Pita aksen atas & bawah
    ctx.fillStyle = variant.labelAccent;
    ctx.fillRect(0, 0, W, 12);
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(0, H - 20, W, 20);

    // Emblem kiri
    ctx.save();
    ctx.beginPath();
    ctx.arc(322, 256, 148, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(15,23,42,0.12)";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(322, 256, 128, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = variant.rimColor;
    ctx.stroke();
    drawFlameMark(ctx, 322, 248, 1.05, "#F59E0B", variant.labelAccent);
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = variant.labelBgBottom;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("LPG · SAFE", 322, 380);
    ctx.restore();

    // Lockup merek di tengah
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#FFFFFF";
    ctx.shadowColor = "rgba(0,0,0,0.32)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    if (variant.brand === "BRIGHT GAS") {
      ctx.font = `900 142px ${FONT}`;
      ctx.fillText(variant.brand, 1068, 226);
    } else {
      ctx.font = `italic 900 210px ${FONT}`;
      ctx.fillText(variant.brand, 1068, 236);
    }
    ctx.restore();

    // Pil berat
    ctx.save();
    const pillW = 320;
    const pillH = 112;
    roundRectPath(ctx, 1068 - pillW / 2, 252, pillW, pillH, 34);
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = variant.labelAccent;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.font = `900 78px ${FONT}`;
    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(variant.weightLabel, 1068, 252 + pillH / 2 + 3);
    ctx.restore();

    // Tagline
    ctx.save();
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("LIQUEFIED PETROLEUM GAS  ·  ISI ULANG DI PANGKALAN RESMI", 1068, 412);
    ctx.restore();

    // Segel kanan
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 11]);
    ctx.beginPath();
    ctx.arc(1802, 256, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,255,255,0.26)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(1802, 256, 108, 0, Math.PI * 2);
    ctx.stroke();
    drawFlameMark(ctx, 1802, 206, 0.3, variant.labelAccent, "#F59E0B");
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.fillText("PANGKALAN", 1802, 274);
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText("RAYHAN", 1802, 308);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText("SAFE · 2026", 1802, 334);
    ctx.restore();

    // Teks kecil sudut kiri atas
    ctx.save();
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("NETTO " + variant.weightLabel.toUpperCase() + "  ·  ELPIJI-X", 78, 58);
    ctx.restore();

    // Kilau vertikal halus
    const sheen = ctx.createLinearGradient(0, 0, 0, H);
    sheen.addColorStop(0, "rgba(255,255,255,0.12)");
    sheen.addColorStop(0.28, "rgba(255,255,255,0)");
    sheen.addColorStop(0.8, "rgba(0,0,0,0)");
    sheen.addColorStop(1, "rgba(0,0,0,0.16)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  cache.set(variant.key, texture);
  return texture;
}
