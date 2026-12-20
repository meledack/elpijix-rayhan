import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import type { MotionValue } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../lib/format";
import type { EmotionState } from "../../types";
import neutralPortrait from "../../assets/lisa/normal.webp";
import happyPortrait from "../../assets/lisa/ceria.webp";
import sadPortrait from "../../assets/lisa/sedih.webp";
import alertPortrait from "../../assets/lisa/tersipu.webp";
import sarcasticPortrait from "../../assets/lisa/kesal.webp";
import neutralWarp from "../../assets/lisa/warp/normal-warp.png";
import happyWarp from "../../assets/lisa/warp/ceria-warp.png";
import sadWarp from "../../assets/lisa/warp/sedih-warp.png";
import alertWarp from "../../assets/lisa/warp/tersipu-warp.png";
import sarcasticWarp from "../../assets/lisa/warp/kesal-warp.png";
import alertFace from "../../assets/lisa/tersipu-face.webp";
import happyFace from "../../assets/lisa/ceria-face.webp";
import neutralFace from "../../assets/lisa/normal-face.webp";
import sadFace from "../../assets/lisa/sedih-face.webp";
import sarcasticFace from "../../assets/lisa/kesal-face.webp";
import neutralBlink from "../../assets/lisa/normal-blink.webp";
import sadBlink from "../../assets/lisa/sedih-blink.webp";
import alertBlink from "../../assets/lisa/tersipu-blink.webp";
import sarcasticBlink from "../../assets/lisa/kesal-blink.webp";

type PortraitRig = {
  portrait: string;
  weights: string;
  pivotL: [number, number];
  pivotR: [number, number];
};

// Procedural ear rig: the flat portrait is deformed by a continuous warp field
// encoded in a per-mood weight map (R = left ear, G = right ear), laid out in
// the 768x768 art space. Ears bend, perk and swivel around their root pivots
// while the surrounding hair stretches organically, so there are no cut seams.
const PORTRAIT_RIG: Record<EmotionState, PortraitRig> = {
  neutral: { portrait: neutralPortrait, weights: neutralWarp, pivotL: [205, 190], pivotR: [612, 205] },
  happy: { portrait: happyPortrait, weights: happyWarp, pivotL: [200, 181], pivotR: [612, 197] },
  thinking: { portrait: neutralPortrait, weights: neutralWarp, pivotL: [205, 190], pivotR: [612, 205] },
  sad: { portrait: sadPortrait, weights: sadWarp, pivotL: [203, 187], pivotR: [612, 201] },
  alert: { portrait: alertPortrait, weights: alertWarp, pivotL: [188, 212], pivotR: [578, 215] },
  sarcastic: { portrait: sarcasticPortrait, weights: sarcasticWarp, pivotL: [200, 255], pivotR: [598, 258] },
};

const FACES: Record<EmotionState, string> = {
  neutral: neutralFace,
  happy: happyFace,
  thinking: neutralFace,
  sad: sadFace,
  alert: alertFace,
  sarcastic: sarcasticFace,
};

// Closed-eye layer for the blink rig. "happy" (ceria) already has closed smiling eyes.
const BLINKS: Partial<Record<EmotionState, string>> = {
  neutral: neutralBlink,
  thinking: neutralBlink,
  sad: sadBlink,
  alert: alertBlink,
  sarcastic: sarcasticBlink,
};

export const LISA_MOOD_META: Record<EmotionState, { label: string; hint: string }> = {
  neutral: { label: "Tenang", hint: "Siap mendengarkan" },
  happy: { label: "Ceria", hint: "Senang membantu" },
  thinking: { label: "Berpikir", hint: "Membaca data" },
  sad: { label: "Sedih", hint: "Ada kendala" },
  alert: { label: "Tersipu", hint: "Kaget atau waspada" },
  sarcastic: { label: "Kesal", hint: "Tegas menegur" },
};

const AURA: Record<EmotionState, string> = {
  neutral: "from-emerald-400/25 via-teal-400/10 to-transparent",
  happy: "from-amber-300/40 via-emerald-300/20 to-transparent",
  thinking: "from-sky-400/30 via-emerald-300/10 to-transparent",
  sad: "from-sky-400/30 via-indigo-400/15 to-transparent",
  alert: "from-pink-400/40 via-rose-300/20 to-transparent",
  sarcastic: "from-orange-400/35 via-red-400/15 to-transparent",
};

const IDLE: Record<EmotionState, { y: number[]; rotate: number[]; duration: number }> = {
  neutral: { y: [0, -3.5, 0], rotate: [-0.4, 0.4, -0.4], duration: 4.4 },
  happy: { y: [0, -7, 0], rotate: [-1.8, 1.8, -1.8], duration: 1.7 },
  thinking: { y: [0, -2.5, 0], rotate: [-3.4, -1.4, -3.4], duration: 2.6 },
  sad: { y: [1.5, 5, 1.5], rotate: [-0.8, 0.8, -0.8], duration: 4.8 },
  alert: { y: [0, -4.5, 0], rotate: [-1.6, 1.6, -1.6], duration: 1.3 },
  sarcastic: { y: [0, -2, 0], rotate: [0.5, -0.7, 0.5], duration: 2.7 },
};

// Static ear posture per mood (degrees, clockwise positive; lift in 768-space
// art px, negative = perk up). Left positive / right negative = perk inward.
const EAR_POSE: Record<EmotionState, { left: number; right: number; lift: number }> = {
  neutral: { left: 0, right: 0, lift: 0 },
  happy: { left: 4, right: -4, lift: -0.8 },
  thinking: { left: -3.2, right: -3.6, lift: -0.6 },
  sad: { left: -5.5, right: 5.5, lift: 1.8 },
  alert: { left: 5, right: -5, lift: -1.2 },
  sarcastic: { left: -5, right: 5, lift: 1 },
};

// Autonomous ear motion per mood: twitch interval range (ms), flick size (deg),
// lift (art px), spring settle time (s), outward droop/splay, echo flick,
// damping, plus continuous idle sway (deg amplitude / seconds per cycle).
const EAR_TWITCH: Record<
  EmotionState,
  { min: number; max: number; kick: number; lift: number; duration: number; outward?: boolean; echo?: boolean; damping: number; sway: number; swayPeriod: number }
> = {
  neutral: { min: 2300, max: 4200, kick: 6.4, lift: -3.4, duration: 0.5, damping: 0.42, sway: 1.5, swayPeriod: 2.8 },
  happy: { min: 1150, max: 2150, kick: 7.4, lift: -3, duration: 0.42, damping: 0.36, echo: true, sway: 2, swayPeriod: 1.9 },
  thinking: { min: 1700, max: 3100, kick: 6.6, lift: -2.6, duration: 0.55, damping: 0.46, sway: 1.6, swayPeriod: 2.6 },
  sad: { min: 3100, max: 5000, kick: 4.4, lift: 2.4, duration: 0.9, damping: 0.62, outward: true, sway: 1, swayPeriod: 3.4 },
  alert: { min: 1300, max: 2400, kick: 8, lift: -3.4, duration: 0.36, damping: 0.34, echo: true, sway: 2.2, swayPeriod: 1.7 },
  sarcastic: { min: 2000, max: 3600, kick: 7, lift: 2.2, duration: 0.5, damping: 0.42, outward: true, sway: 1.6, swayPeriod: 2.4 },
};

function safeEmotion(emotion: EmotionState): EmotionState {
  return emotion in LISA_MOOD_META ? emotion : "neutral";
}

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

/** Head/body parallax rig: the portrait leans toward the pointer with spring easing. */
function usePointerRig(amplitude: number) {
  const targetRef = useRef<HTMLDivElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, { stiffness: 130, damping: 18, mass: 0.45 });
  const smoothY = useSpring(rawY, { stiffness: 130, damping: 18, mass: 0.45 });
  const rotateY = useTransform(smoothX, [-1, 1], [-7 * amplitude, 7 * amplitude]);
  const rotateX = useTransform(smoothY, [-1, 1], [5 * amplitude, -5 * amplitude]);
  const x = useTransform(smoothX, [-1, 1], [-3 * amplitude, 3 * amplitude]);
  const y = useTransform(smoothY, [-1, 1], [-2 * amplitude, 2 * amplitude]);
  // Independent ear reaction: both ears swivel toward the pointer horizontally
  // (deg) and drift vertically with the pointer (art px, + = down).
  const earSwivel = useTransform(smoothX, [-1, 1], [-2.4 * amplitude, 2.4 * amplitude]);
  const earLift = useTransform(smoothY, [-1, 1], [-2.4 * amplitude, 2.4 * amplitude]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const node = targetRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const radius = Math.max(rect.width, rect.height, 160) * 1.5;
      rawX.set(clampUnit((event.clientX - (rect.left + rect.width / 2)) / radius));
      rawY.set(clampUnit((event.clientY - (rect.top + rect.height / 2)) / radius));
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [rawX, rawY]);

  return { targetRef, rotateX, rotateY, x, y, earSwivel, earLift };
}

const EAR_WARP_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const EAR_WARP_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform sampler2D uW;
uniform vec2 uSize;
// xy = root pivot (art px), z = angle (rad, clockwise), w = vertical shift (art px)
uniform vec4 uLeft;
uniform vec4 uRight;
varying vec2 vUv;

vec2 toUv(vec2 p) {
  return vec2(p.x / uSize.x, 1.0 - p.y / uSize.y);
}

vec2 earDisp(vec2 s, vec4 prm, float w) {
  vec2 v = s - prm.xy;
  float a = prm.z * w;
  float ca = cos(a);
  float sa = sin(a);
  return vec2(ca * v.x - sa * v.y - v.x, sa * v.x + ca * v.y - v.y + prm.w * w);
}

void main() {
  vec2 q = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
  vec2 s = q;
  for (int i = 0; i < 4; i++) {
    vec2 w = texture2D(uW, toUv(s)).rg;
    s = q - earDisp(s, uLeft, w.r) - earDisp(s, uRight, w.g);
  }
  gl_FragColor = texture2D(uTex, toUv(s));
}
`;

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Gagal memuat ${src}`));
    image.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

type EarSpring = { ang: number; vAng: number; lift: number; vLift: number };

/**
 * WebGL ear rig. The flat portrait is sampled through a per-mood weight map
 * (two soft influence fields around the ear roots). A fragment-shader warp
 * bends each ear independently around its pivot with a damped-spring twitch and
 * pointer swivel, so the flat artwork stays seamless at rest and in motion.
 */
function LisaPortrait({
  mood,
  rig,
  motionScale,
  swivel,
  lift,
}: {
  mood: EmotionState;
  rig: PortraitRig;
  motionScale: number;
  swivel: MotionValue<number>;
  lift: MotionValue<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      setFailed(true);
      return;
    }

    let disposed = false;
    let raf = 0;
    let timer = 0;
    let echoTimer = 0;

    const pose = EAR_POSE[mood];
    const twitch = EAR_TWITCH[mood];
    const omega = 6.2 / twitch.duration;
    const zeta = twitch.damping;
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    // Normalised peak of the impulse response: max_t e^(-zeta*omega*t) * sin(omegaD*t) / sqrt(1-zeta^2).
    let peakFactor = 0;
    for (let i = 1; i <= 240; i++) {
      const t = (i / 240) * (Math.PI / omegaD);
      peakFactor = Math.max(peakFactor, (Math.exp(-zeta * omega * t) * Math.sin(omegaD * t)) / Math.sqrt(1 - zeta * zeta));
    }
    const DEG = Math.PI / 180;
    const left: EarSpring = { ang: 0, vAng: 0, lift: 0, vLift: 0 };
    const right: EarSpring = { ang: 0, vAng: 0, lift: 0, vLift: 0 };
    const dirLeft = twitch.outward ? -1 : 1;
    const dirRight = -dirLeft;

    const kick = (side: "left" | "right" | "both", strength = 1) => {
      const k = twitch.kick * strength * motionScale * DEG;
      const l = twitch.lift * strength * motionScale;
      const vAng = (k * omega) / peakFactor;
      const vLift = (l * omega) / peakFactor;
      if (side !== "right") {
        left.vAng += vAng * dirLeft;
        left.vLift += vLift;
      }
      if (side !== "left") {
        right.vAng += vAng * dirRight;
        right.vLift += vLift;
      }
    };

    const schedule = () => {
      const delay = twitch.min + Math.random() * (twitch.max - twitch.min);
      timer = window.setTimeout(() => {
        if (disposed) return;
        const roll = Math.random();
        const side = roll < 0.22 ? "both" : roll < 0.6 ? "left" : "right";
        kick(side);
        if (twitch.echo && Math.random() < 0.42) {
          echoTimer = window.setTimeout(() => {
            if (!disposed) kick(side, 0.62);
          }, 205);
        }
        schedule();
      }, delay);
    };
    schedule();

    const step = (dt: number) => {
      if (dt <= 0) return;
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / steps;
      const c1 = omega * omega;
      const c2 = zeta * omega;
      for (let i = 0; i < steps; i++) {
        for (const ear of [left, right]) {
          ear.vAng += (-c1 * ear.ang - c2 * ear.vAng) * h;
          ear.ang += ear.vAng * h;
          ear.vLift += (-c1 * ear.lift - c2 * ear.vLift) * h;
          ear.lift += ear.vLift * h;
        }
      }
    };

    Promise.all([loadImage(rig.portrait), loadImage(rig.weights)])
      .then(([portrait, weights]) => {
        if (disposed) return;
        const compile = (type: number, source: string) => {
          const shader = gl.createShader(type);
          if (!shader) throw new Error("shader");
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader) ?? "shader compile");
          }
          return shader;
        };
        const program = gl.createProgram();
        if (!program) throw new Error("program");
        gl.attachShader(program, compile(gl.VERTEX_SHADER, EAR_WARP_VERT));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, EAR_WARP_FRAG));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) ?? "program link");
        }
        gl.useProgram(program);

        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(program, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        const makeTexture = (image: HTMLImageElement, unit: number) => {
          const texture = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          return texture;
        };
        makeTexture(portrait, 0);
        makeTexture(weights, 1);
        gl.uniform1i(gl.getUniformLocation(program, "uTex"), 0);
        gl.uniform1i(gl.getUniformLocation(program, "uW"), 1);
        gl.uniform2f(gl.getUniformLocation(program, "uSize"), 768, 768);
        const uLeft = gl.getUniformLocation(program, "uLeft");
        const uRight = gl.getUniformLocation(program, "uRight");
        gl.viewport(0, 0, 768, 768);

        let lastTime = 0;
        let lastKey = "";
        const frame = (now: number) => {
          if (disposed) return;
          raf = window.requestAnimationFrame(frame);
          if (!lastTime || now - lastTime > 120) lastTime = now;
          step((now - lastTime) / 1000);
          lastTime = now;

          // Spring angles are stored in radians; pose and pointer swivel are degrees.
          // Keep every term in radians before handing the uniform to the shader.
          const seconds = now / 1000;
          const swayFreq = (Math.PI * 2) / twitch.swayPeriod;
          const swayRad = twitch.sway * motionScale * DEG;
          const swayL = Math.sin(seconds * swayFreq) * swayRad;
          const swayR = Math.sin(seconds * swayFreq + 1.9) * swayRad * 0.85 + Math.sin(seconds * swayFreq * 0.5 + 0.4) * swayRad * 0.25;
          const swivelRad = swivel.get() * DEG;
          const liftArt = lift.get();
          const angleL = pose.left * DEG + left.ang + swivelRad + swayL;
          const angleR = pose.right * DEG + right.ang + swivelRad + swayR;
          const liftL = pose.lift + left.lift + liftArt;
          const liftR = pose.lift + right.lift + liftArt;
          const key = `${angleL.toFixed(4)},${angleR.toFixed(4)},${liftL.toFixed(3)},${liftR.toFixed(3)}`;
          if (key === lastKey) return;
          lastKey = key;
          gl.uniform4f(uLeft, rig.pivotL[0], rig.pivotL[1], angleL, liftL);
          gl.uniform4f(uRight, rig.pivotR[0], rig.pivotR[1], angleR, liftR);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        raf = window.requestAnimationFrame(frame);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(echoTimer);
    };
  }, [mood, rig, motionScale, swivel, lift]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={768}
        height={768}
        aria-hidden="true"
        data-lisa-ears="warp"
        className={cn("pointer-events-none absolute inset-0 h-full w-full select-none", failed ? "hidden" : "block")}
      />
      {failed ? (
        <img
          src={rig.portrait}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain object-bottom"
        />
      ) : null}
    </>
  );
}

/** Autonomous eyelid layer: randomized blinks (with occasional double-blinks). */
function useAutoBlink(active: boolean, mood: EmotionState) {
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    setBlink(false);
  }, [mood]);

  useEffect(() => {
    if (!active) {
      setBlink(false);
      return;
    }
    let cancelled = false;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setBlink(true);
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setBlink(false);
          if (Math.random() < 0.2) {
            timer = window.setTimeout(() => {
              if (cancelled) return;
              setBlink(true);
              timer = window.setTimeout(() => {
                if (cancelled) return;
                setBlink(false);
                schedule();
              }, 95);
            }, 135);
          } else {
            schedule();
          }
        }, 115);
      }, 1900 + Math.random() * 3200);
    };
    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active]);

  return blink;
}

function ThinkingDots() {
  return (
    <span className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-1.5 backdrop-blur">
      {[0, 1, 2].map((index) => (
        <motion.span
          key={index}
          className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
          animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
          transition={{ repeat: Infinity, duration: 0.9, delay: index * 0.14 }}
        />
      ))}
    </span>
  );
}

function Sparkle({ className, delay = 0, size = 14 }: { className?: string; delay?: number; size?: number }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      initial={{ opacity: 0, scale: 0.35, rotate: 0 }}
      animate={{ opacity: [0, 1, 0], scale: [0.35, 1, 0.35], rotate: [0, 35, 70] }}
      transition={{ duration: 2.1, repeat: Infinity, delay, ease: "easeInOut" }}
      aria-hidden="true"
    >
      <path
        d="M12 0c.8 7.2 4 10.4 12 12-8 1.6-11.2 4.8-12 12-.8-7.2-4-10.4-12-12 8-1.6 11.2-4.8 12-12Z"
        fill="currentColor"
      />
    </motion.svg>
  );
}

function Heart({ className, delay = 0, size = 14 }: { className?: string; delay?: number; size?: number }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      initial={{ opacity: 0, y: 7, scale: 0.6 }}
      animate={{ opacity: [0, 1, 0], y: [7, -9, -22], scale: [0.6, 1, 0.85] }}
      transition={{ duration: 2.6, repeat: Infinity, delay, ease: "easeOut" }}
      aria-hidden="true"
    >
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill="currentColor"
      />
    </motion.svg>
  );
}

function Tear({ className, delay = 0 }: { className?: string; delay?: number }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={11}
      height={14}
      className={className}
      initial={{ opacity: 0, y: 0 }}
      animate={{ opacity: [0, 0.9, 0], y: [0, 16, 32], scaleY: [0.8, 1, 1.1] }}
      transition={{ duration: 2.8, repeat: Infinity, delay, ease: "easeIn" }}
      aria-hidden="true"
    >
      <path d="M12 2s7 8.2 7 13a7 7 0 1 1-14 0c0-4.8 7-13 7-13Z" fill="currentColor" />
    </motion.svg>
  );
}

function AngerMark({ className }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={17}
      height={17}
      className={className}
      animate={{ scale: [0.82, 1.16, 0.82], rotate: [0, -7, 7, 0], opacity: [0.65, 1, 0.65] }}
      transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden="true"
    >
      <path
        d="M9.5 3.5c1.2 2.1 1.2 4.4 0 6.5M14.5 3.5c-1.2 2.1-1.2 4.4 0 6.5M9.5 20.5c1.2-2.1 1.2-4.4 0-6.5M14.5 20.5c-1.2-2.1-1.2-4.4 0-6.5M3.5 9.5c2.1 1.2 4.4 1.2 6.5 0M3.5 14.5c2.1-1.2 4.4-1.2 6.5 0M20.5 9.5c-2.1 1.2-4.4 1.2-6.5 0M20.5 14.5c-2.1-1.2-4.4-1.2-6.5 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </motion.svg>
  );
}

function MoodEffects({ mood }: { mood: EmotionState }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
      {mood === "happy" ? (
        <>
          <Sparkle className="absolute right-4 top-9 text-amber-300 drop-shadow-[0_0_6px_rgba(252,211,77,0.8)]" size={16} />
          <Sparkle className="absolute right-10 top-6 text-emerald-200" delay={0.7} size={10} />
          <Sparkle className="absolute left-4 top-[36%] text-pink-300" delay={1.2} size={11} />
        </>
      ) : null}
      {mood === "thinking" ? (
        <motion.span
          className="absolute right-4 top-6 rounded-full border border-sky-300/30 bg-sky-400/15 px-2 py-0.5 text-[10px] font-black text-sky-200 backdrop-blur"
          animate={{ opacity: [0.45, 1, 0.45], y: [0, -2, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          ?
        </motion.span>
      ) : null}
      {mood === "sad" ? (
        <>
          <Tear className="absolute left-[33%] top-[53%] text-sky-300/90" />
          <Tear className="absolute left-[59%] top-[51%] text-sky-300/80" delay={1.2} />
        </>
      ) : null}
      {mood === "alert" ? (
        <>
          <motion.span
            className="absolute left-[21%] top-[58%] h-2.5 w-7 -rotate-6 rounded-full bg-pink-400/45 blur-[5px]"
            animate={{ opacity: [0.35, 0.85, 0.35] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            className="absolute right-[20%] top-[56%] h-2.5 w-7 rotate-6 rounded-full bg-pink-400/45 blur-[5px]"
            animate={{ opacity: [0.35, 0.85, 0.35] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut", delay: 0.25 }}
          />
          <Heart className="absolute right-5 top-10 text-pink-400" size={14} />
          <Heart className="absolute right-9 top-7 text-rose-300" size={9} delay={1.1} />
        </>
      ) : null}
      {mood === "sarcastic" ? (
        <>
          <AngerMark className="absolute right-4 top-8 text-red-400 drop-shadow-[0_0_8px_rgba(248,113,113,0.7)]" />
          <motion.span
            className="absolute right-10 top-6 h-1 w-1 rounded-full bg-orange-300"
            animate={{ opacity: [0, 1, 0], y: [2, -5, -9], x: [0, 3, 6] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
          />
        </>
      ) : null}
    </div>
  );
}

export function LisaFace({ emotion = "neutral", size = 36, className }: { emotion?: EmotionState; size?: number; className?: string }) {
  const mood = safeEmotion(emotion);
  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-emerald-300/70 bg-emerald-50 shadow-sm", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img src={FACES[mood]} alt="" draggable={false} className="h-full w-full scale-105 object-cover" />
    </span>
  );
}

/** Read-only indicator for LISA's automatic expression engine (no manual picker). */
export function LisaMoodStatus({
  emotion = "neutral",
  tone = "light",
  className,
}: {
  emotion?: EmotionState;
  tone?: "light" | "dark";
  className?: string;
}) {
  const mood = safeEmotion(emotion);
  const meta = LISA_MOOD_META[mood];
  return (
    <div className={cn("flex items-center justify-between gap-2", className)} title={meta.hint}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[.16em]",
          tone === "dark" ? "text-emerald-200/70" : "text-slate-400",
        )}
      >
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </span>
        Ekspresi otomatis
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={mood}
          initial={{ opacity: 0, y: 3, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -3, scale: 0.92 }}
          transition={{ duration: 0.16 }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-bold",
            tone === "dark"
              ? "border-emerald-300/25 bg-emerald-400/15 text-emerald-100"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          <LisaFace emotion={mood} size={16} />
          {meta.label}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

export function LisaAvatar({
  emotion = "neutral",
  speech,
  compact = false,
  tone = "light",
  speaking = false,
  className,
}: {
  emotion?: EmotionState;
  speech?: string;
  compact?: boolean;
  tone?: "light" | "dark";
  speaking?: boolean;
  className?: string;
}) {
  const mood = safeEmotion(emotion);
  const meta = LISA_MOOD_META[mood];
  const prefersReduced = useReducedMotion() ?? false;
  // Stay alive even when the OS asks for reduced motion: shrink the rig's travel
  // instead of freezing it. Blinks and expression swaps always run.
  const motionScale = prefersReduced ? 0.65 : 1;
  const blink = useAutoBlink(Boolean(BLINKS[mood]), mood);
  const { targetRef, rotateX, rotateY, x, y, earSwivel, earLift } = usePointerRig(motionScale);
  const idle = IDLE[mood];
  const idleY = useMemo(() => idle.y.map((value) => value * motionScale), [idle, motionScale]);
  const idleRotate = useMemo(() => idle.rotate.map((value) => value * motionScale), [idle, motionScale]);
  const rig = PORTRAIT_RIG[mood];
  const speechText = speech ?? "Halo, saya LISA. Siap bantu catat transaksi, cek stok, pesanan, kuota, prediksi, dan anomali.";

  // Warm the cache so first blink / expression swap / ear warp never flashes.
  useEffect(() => {
    Object.values(PORTRAIT_RIG).forEach((entry) => {
      [entry.portrait, entry.weights].forEach((src) => {
        void loadImage(src).catch(() => undefined);
      });
    });
    Object.values(BLINKS).forEach((src) => {
      if (!src) return;
      const image = new Image();
      image.src = src;
    });
  }, []);

  const blinkSrc = BLINKS[mood];

  return (
    <div className={cn("flex items-end gap-3", compact ? "" : "w-full", className)}>
      <motion.div
        className="relative shrink-0"
        animate={{ y: idleY, rotate: idleRotate }}
        transition={{ repeat: Infinity, duration: idle.duration, ease: "easeInOut" }}
      >
        <div
          className={cn(
            "absolute inset-x-6 bottom-1 rounded-full blur-2xl transition-colors duration-700",
            compact ? "h-5" : "h-7",
            tone === "dark"
              ? mood === "alert"
                ? "bg-pink-400/35"
                : mood === "happy"
                  ? "bg-amber-300/35"
                  : mood === "sad"
                    ? "bg-sky-400/35"
                    : mood === "sarcastic"
                      ? "bg-orange-400/35"
                      : "bg-emerald-400/35"
              : "bg-emerald-400/25",
          )}
        />
        <motion.div
          animate={prefersReduced || mood !== "sarcastic" ? { x: 0 } : { x: [0, -2.4, 2.2, -1.4, 0] }}
          transition={
            prefersReduced || mood !== "sarcastic"
              ? { duration: 0.3 }
              : { duration: 0.45, repeat: Infinity, repeatDelay: 2.3, ease: "easeInOut" }
          }
        >
          <motion.div
            ref={targetRef}
            style={{ rotateX, rotateY, x, y, transformPerspective: 900 }}
            className="relative"
          >
            <div
              role="img"
              aria-label={`LISA dengan ekspresi ${meta.label}`}
              className={cn(
                "relative overflow-hidden rounded-[2rem] border shadow-lift transition-colors duration-700",
                compact ? "h-36 w-36" : "h-48 w-48",
                tone === "dark"
                  ? "border-emerald-300/30 bg-gradient-to-b from-emerald-400/10 via-slate-950/40 to-slate-950/80"
                  : "border-white bg-gradient-to-b from-emerald-50 via-white to-sky-50",
              )}
            >
              <AnimatePresence initial={false}>
                <motion.div
                  key={`aura-${mood}`}
                  className={cn("pointer-events-none absolute inset-0 bg-gradient-to-br", AURA[mood])}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                />
              </AnimatePresence>

              <AnimatePresence initial={false}>
                <motion.div
                  key={mood}
                  className="absolute inset-0"
                  initial={{ opacity: 0, scale: 0.94, y: 8, filter: "blur(5px)" }}
                  animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 1.05, y: -4, filter: "blur(4px)" }}
                  transition={{ duration: 0.28, ease: "easeOut" }}
                >
                  <LisaPortrait mood={mood} rig={rig} motionScale={motionScale} swivel={earSwivel} lift={earLift} />
                  {blinkSrc ? (
                    <img
                      src={blinkSrc}
                      alt=""
                      aria-hidden="true"
                      data-lisa-blink="true"
                      data-blink-visible={blink ? "true" : "false"}
                      draggable={false}
                      className={cn(
                        "pointer-events-none absolute inset-0 h-full w-full select-none object-contain object-bottom transition-opacity duration-75",
                        blink ? "opacity-100" : "opacity-0",
                      )}
                    />
                  ) : null}
                </motion.div>
              </AnimatePresence>

              <MoodEffects mood={mood} />

              <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(circle_at_50%_18%,transparent_38%,rgba(15,23,42,0.14)_100%)]" />
              {mood === "thinking" ? <ThinkingDots /> : null}
              <span
                className={cn(
                  "absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[8px] font-bold uppercase tracking-[.14em] backdrop-blur transition-colors duration-500",
                  tone === "dark" ? "bg-slate-950/60 text-emerald-200" : "bg-white/85 text-emerald-700",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    mood === "happy"
                      ? "bg-amber-300"
                      : mood === "sad"
                        ? "bg-sky-400"
                        : mood === "alert"
                          ? "bg-pink-400"
                          : mood === "sarcastic"
                            ? "bg-orange-400"
                            : "animate-pulse bg-emerald-400",
                  )}
                />
                LISA · {meta.label}
              </span>
            </div>
            {speaking ? (
              <span className="pointer-events-none absolute -inset-0.5 z-30 animate-pulse rounded-[2.1rem] ring-2 ring-emerald-300/45" />
            ) : null}
          </motion.div>
        </motion.div>
      </motion.div>
      {!compact ? (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${mood}-${speechText}`}
            className={cn(
              "relative mb-5 min-w-0 max-w-[260px] flex-1 rounded-2xl rounded-bl-sm border px-3.5 py-2.5 text-xs leading-relaxed shadow-glass",
              tone === "dark" ? "border-emerald-300/25 bg-white/10 text-emerald-50 backdrop-blur" : "border-slate-200 bg-white text-slate-700",
            )}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
          >
            {speechText}
            <span
              className={cn(
                "absolute -left-1 bottom-2 h-2 w-2 rotate-45 border-b border-l",
                tone === "dark" ? "border-emerald-300/25 bg-[#122c2a]" : "border-slate-200 bg-white",
              )}
            />
          </motion.div>
        </AnimatePresence>
      ) : null}
    </div>
  );
}
