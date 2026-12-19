import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { EmotionState } from "@/lib/types";
import type { ShapeId } from "@/lib/constants";

const PARTICLE_COUNT = 5000;

const EMOTION_PALETTE: Record<EmotionState, [string, string, number]> = {
  neutral: ["#00F5D4", "#38BDF8", 0.55],
  happy: ["#10B981", "#00F5D4", 0.7],
  thinking: ["#8B5CF6", "#38BDF8", 0.6],
  alert: ["#FF3B6B", "#F59E0B", 0.8],
  sarcastic: ["#F59E0B", "#EC4899", 0.65],
};

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

type PointList = number[];

function push(list: PointList, x: number, y: number, z: number) {
  list.push(x, y, z);
}

function sphere(list: PointList, cx: number, cy: number, cz: number, radius: number, count: number, rand: () => number, shell = false) {
  for (let index = 0; index < count; index += 1) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = shell ? radius * (0.9 + rand() * 0.1) : radius * Math.cbrt(rand());
    push(
      list,
      cx + Math.sin(phi) * Math.cos(theta) * r,
      cy + Math.cos(phi) * r,
      cz + Math.sin(phi) * Math.sin(theta) * r,
    );
  }
}

function ellipsoid(
  list: PointList,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  count: number,
  rand: () => number,
  shell = false,
) {
  for (let index = 0; index < count; index += 1) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const scale = shell ? 0.9 + rand() * 0.1 : Math.cbrt(rand());
    push(
      list,
      cx + Math.sin(phi) * Math.cos(theta) * rx * scale,
      cy + Math.cos(phi) * ry * scale,
      cz + Math.sin(phi) * Math.sin(theta) * rz * scale,
    );
  }
}

function ring(
  list: PointList,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  count: number,
  rand: () => number,
  thickness = 0.04,
  axis: "x" | "y" | "z" = "z",
) {
  for (let index = 0; index < count; index += 1) {
    const angle = rand() * Math.PI * 2;
    const r = radius + (rand() - 0.5) * thickness;
    const a = Math.cos(angle) * r;
    const b = Math.sin(angle) * r;
    if (axis === "z") push(list, cx + a, cy + b, cz + (rand() - 0.5) * thickness);
    else if (axis === "y") push(list, cx + a, cy + (rand() - 0.5) * thickness, cz + b);
    else push(list, cx + (rand() - 0.5) * thickness, cy + a, cz + b);
  }
}

function line(list: PointList, from: [number, number, number], to: [number, number, number], count: number, rand: () => number, jitter = 0.02) {
  for (let index = 0; index < count; index += 1) {
    const t = rand();
    push(
      list,
      from[0] + (to[0] - from[0]) * t + (rand() - 0.5) * jitter,
      from[1] + (to[1] - from[1]) * t + (rand() - 0.5) * jitter,
      from[2] + (to[2] - from[2]) * t + (rand() - 0.5) * jitter,
    );
  }
}

function curve(
  list: PointList,
  points: [number, number, number][],
  count: number,
  rand: () => number,
  jitter = 0.03,
) {
  const curve3 = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  for (let index = 0; index < count; index += 1) {
    const point = curve3.getPoint(rand());
    push(list, point.x + (rand() - 0.5) * jitter, point.y + (rand() - 0.5) * jitter, point.z + (rand() - 0.5) * jitter);
  }
}

function triangle(
  list: PointList,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  count: number,
  rand: () => number,
) {
  for (let index = 0; index < count; index += 1) {
    let u = rand();
    let v = rand();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    push(
      list,
      a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
      a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
      a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
    );
  }
}

function mountainRange(list: PointList, rand: () => number, baseY: number, height: number, width: number, peaks: number, count: number) {
  const points: [number, number, number][] = [[-width, baseY, 0]];
  for (let index = 0; index <= peaks; index += 1) {
    const x = -width + ((index + 0.5) / peaks) * width * 2;
    const y = baseY + (0.4 + rand() * 0.6) * height;
    points.push([x, y, 0]);
    if (index < peaks) {
      points.push([-width + ((index + 1) / peaks) * width * 2, baseY + 0.08 * height, 0]);
    }
  }
  points.push([width, baseY, 0]);
  for (let index = 0; index < count; index += 1) {
    const x = (rand() * 2 - 1) * width;
    let roof = baseY;
    for (let p = 0; p < points.length - 1; p += 1) {
      const [x1, y1] = points[p];
      const [x2, y2] = points[p + 1];
      if (x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && x2 !== x1) {
        const t = (x - x1) / (x2 - x1);
        roof = Math.max(roof, y1 + (y2 - y1) * t);
      }
    }
    const y = baseY + rand() * Math.max(0.02, roof - baseY);
    push(list, x, y, (rand() - 0.5) * 0.18);
  }
}

function buildShape(id: ShapeId): Float32Array {
  const rand = seededRandom(id.length * 9176 + id.charCodeAt(0) * 131);
  const list: PointList = [];

  switch (id) {
    case "sage": {
      ellipsoid(list, 0, -0.8, 0, 0.5, 0.72, 0.42, 700, rand);
      sphere(list, 0, 0.22, 0, 0.34, 460, rand, true);
      curve(list, [[0, -0.1, 0], [0.3, -0.4, 0.05], [0.55, -0.25, 0.1]], 340, rand);
      curve(list, [[0, -0.1, 0], [-0.3, -0.4, 0.02], [-0.5, -0.3, 0.1]], 340, rand);
      curve(list, [[-0.1, -1.4, 0.15], [0.15, -1.55, 0.1], [0.35, -1.72, 0]], 280, rand);
      curve(list, [[0.1, -1.4, 0.15], [-0.15, -1.55, 0.1], [-0.35, -1.72, 0]], 280, rand);
      for (let index = 0; index < 260; index += 1) {
        const angle = rand() * Math.PI * 2;
        const radius = 0.8 + rand() * 0.35;
        push(list, Math.cos(angle) * radius, 0.15 + Math.sin(angle) * 0.22, Math.sin(angle) * radius * 0.3);
      }
      ring(list, 0, -1.82, 0, 0.65, 420, rand, 0.05, "y");
      break;
    }
    case "owl": {
      ellipsoid(list, 0, -0.2, 0, 0.95, 1.2, 0.5, 1200, rand, true);
      sphere(list, -0.42, 0.48, 0.36, 0.34, 420, rand);
      sphere(list, 0.42, 0.48, 0.36, 0.34, 420, rand);
      ring(list, -0.42, 0.48, 0.65, 0.3, 280, rand, 0.03);
      ring(list, 0.42, 0.48, 0.65, 0.3, 280, rand, 0.03);
      sphere(list, -0.42, 0.48, 0.68, 0.11, 120, rand);
      sphere(list, 0.42, 0.48, 0.68, 0.11, 120, rand);
      triangle(list, [-0.42, 0.12, 0.62], [0, -0.08, 0.8], [0.42, 0.12, 0.62], 220, rand);
      curve(list, [[-0.85, -1.2, 0], [-0.5, -1.55, 0.1], [-0.15, -1.6, 0]], 260, rand);
      curve(list, [[0.85, -1.2, 0], [0.5, -1.55, 0.1], [0.15, -1.6, 0]], 260, rand);
      for (let index = 0; index < 300; index += 1) {
        const x = (rand() - 0.5) * 1.3;
        const y = -1.3 - rand() * 0.5;
        push(list, x, y, (rand() - 0.5) * 0.2);
      }
      break;
    }
    case "mountain": {
      mountainRange(list, rand, -1.3, 2.5, 1.9, 5, 2600);
      mountainRange(list, rand, -1.3, 1.6, 2.2, 4, 1100);
      for (let index = 0; index < 380; index += 1) {
        const angle = rand() * Math.PI;
        const radius = 1.2 + rand() * 0.6;
        push(list, Math.cos(angle) * 1.8, 0.9 + rand() * 0.5, Math.sin(angle) * radius * 0.4);
      }
      ring(list, 0.55, 1.15, -0.1, 0.34, 260, rand, 0.04);
      sphere(list, 0.55, 1.15, -0.1, 0.3, 220, rand, true);
      break;
    }
    case "whale": {
      ellipsoid(list, 0, 0.05, 0, 1.55, 0.7, 0.65, 1900, rand);
      ellipsoid(list, -1.35, 0.22, 0, 0.5, 0.38, 0.36, 430, rand);
      triangle(list, [1.35, 0.25, 0], [1.9, 0.85, 0.1], [1.62, 0.32, -0.1], 350, rand);
      triangle(list, [1.35, 0.05, 0], [1.95, -0.5, 0.1], [1.6, -0.12, 0.1], 300, rand);
      triangle(list, [-0.1, -0.1, 0.5], [0.35, -0.75, 0.65], [0.6, -0.05, 0.45], 260, rand);
      sphere(list, -1.55, 0.4, 0.25, 0.07, 50, rand);
      curve(list, [[-1.6, 0.75, 0], [-1.7, 1.2, 0.1], [-1.55, 1.55, 0]], 260, rand);
      for (let index = 0; index < 500; index += 1) {
        const t = rand();
        push(list, -1.45 + t * 3.1, 1.0 + Math.sin(t * 8) * 0.12 + rand() * 0.2, (rand() - 0.5) * 0.3);
      }
      for (let index = 0; index < 300; index += 1) {
        push(list, (rand() - 0.5) * 4.5, -1.4 + rand() * 0.5, (rand() - 0.5) * 0.6);
      }
      break;
    }
    case "lighthouse": {
      for (let index = 0; index < 1200; index += 1) {
        const t = rand();
        const radius = 0.62 - t * 0.28;
        const angle = rand() * Math.PI * 2;
        push(list, Math.cos(angle) * radius, -1.6 + t * 2.7, Math.sin(angle) * radius);
      }
      for (let index = 0; index < 8; index += 1) {
        ring(list, 0, -1.2 + index * 0.36, 0, 0.6 - index * 0.035, 110, rand, 0.03, "y");
      }
      ring(list, 0, 1.22, 0, 0.48, 520, rand, 0.05, "y");
      sphere(list, 0, 1.22, 0, 0.28, 380, rand, true);
      for (let index = 0; index < 640; index += 1) {
        const direction = rand() > 0.5 ? 1 : -1;
        const distance = rand();
        push(list, direction * (0.3 + distance * 1.8), 1.2 + (rand() - 0.5) * distance * 0.7, (rand() - 0.5) * distance * 0.6);
      }
      for (let index = 0; index < 500; index += 1) {
        const angle = rand() * Math.PI * 2;
        push(list, Math.cos(angle) * (1.6 + rand() * 0.8), -1.75 + (rand() - 0.5) * 0.08, Math.sin(angle) * (0.6 + rand() * 0.4));
      }
      break;
    }
    case "fox": {
      triangle(list, [0, 0.95, 0.15], [-1.05, 1.9, 0], [-0.4, 0.5, 0.05], 620, rand);
      triangle(list, [0, 0.95, 0.15], [1.05, 1.9, 0], [0.4, 0.5, 0.05], 620, rand);
      triangle(list, [-1.05, 1.9, 0], [-0.15, 1.45, 0], [-0.4, 0.5, 0.05], 300, rand);
      triangle(list, [1.05, 1.9, 0], [0.15, 1.45, 0], [0.4, 0.5, 0.05], 300, rand);
      ellipsoid(list, 0, -0.35, 0, 0.82, 0.9, 0.48, 1400, rand, true);
      triangle(list, [0, 0.15, 0.5], [-0.42, -0.25, 0.7], [0.42, -0.25, 0.7], 300, rand);
      sphere(list, 0, -0.32, 0.66, 0.11, 70, rand);
      sphere(list, -0.32, 0.15, 0.55, 0.07, 55, rand);
      sphere(list, 0.32, 0.15, 0.55, 0.07, 55, rand);
      curve(list, [[0.2, -1.1, 0], [0.8, -1.35, 0.15], [1.35, -0.85, 0.05]], 700, rand, 0.06);
      ring(list, 1.35, -0.85, 0.05, 0.32, 240, rand, 0.05);
      break;
    }
    case "stag": {
      ellipsoid(list, 0, -0.5, 0, 0.65, 0.9, 0.45, 1200, rand, true);
      triangle(list, [0, 0.2, 0.1], [-0.35, 0.55, 0], [0.35, 0.55, 0], 300, rand);
      curve(list, [[-0.2, 0.55, 0], [-0.5, 1.0, 0], [-0.75, 1.25, 0], [-0.9, 1.7, 0]], 450, rand);
      curve(list, [[0.2, 0.55, 0], [0.5, 1.0, 0], [0.75, 1.25, 0], [0.9, 1.7, 0]], 450, rand);
      curve(list, [[-0.55, 1.08, 0], [-1.05, 1.25, 0], [-1.25, 1.55, 0]], 280, rand);
      curve(list, [[0.55, 1.08, 0], [1.05, 1.25, 0], [1.25, 1.55, 0]], 280, rand);
      curve(list, [[-0.72, 1.28, 0], [-0.95, 1.55, 0], [-0.92, 1.85, 0]], 240, rand);
      curve(list, [[0.72, 1.28, 0], [0.95, 1.55, 0], [0.92, 1.85, 0]], 240, rand);
      sphere(list, -0.24, 0.32, 0.32, 0.06, 40, rand);
      sphere(list, 0.24, 0.32, 0.32, 0.06, 40, rand);
      for (let index = 0; index < 6; index += 1) {
        ring(list, (rand() - 0.5) * 1.2, 1.4 + rand() * 0.5, 0, 0.1, 50, rand, 0.03);
      }
      ring(list, 0, -1.55, 0, 0.62, 320, rand, 0.04, "y");
      break;
    }
    case "bonsai": {
      curve(list, [[0, -1.35, 0], [0.12, -0.8, 0], [-0.15, -0.25, 0], [0.2, 0.4, 0], [0.05, 0.85, 0]], 900, rand, 0.07);
      curve(list, [[0.1, -0.35, 0], [0.55, -0.05, 0], [1.0, 0.15, 0]], 420, rand);
      curve(list, [[-0.1, 0.1, 0], [-0.55, 0.35, 0.05], [-1.0, 0.55, 0]], 380, rand);
      ellipsoid(list, 0.35, 1.0, 0, 0.72, 0.38, 0.42, 560, rand);
      ellipsoid(list, -0.65, 0.65, 0.1, 0.55, 0.28, 0.36, 420, rand);
      ellipsoid(list, 1.05, 0.25, 0, 0.42, 0.24, 0.3, 320, rand);
      ellipsoid(list, -0.05, 0.65, -0.1, 0.45, 0.28, 0.28, 260, rand);
      for (let index = 0; index < 5; index += 1) {
        ring(list, 0, -1.55 + index * 0.16, 0, 0.75 - index * 0.04, 150, rand, 0.03, "y");
      }
      for (let index = 0; index < 380; index += 1) {
        const angle = rand() * Math.PI * 2;
        push(list, Math.cos(angle) * (0.2 + rand() * 0.6), -1.9 + rand() * 0.08, Math.sin(angle) * (0.2 + rand() * 0.4));
      }
      break;
    }
    case "astronaut": {
      sphere(list, 0, 0.45, 0.1, 0.75, 1500, rand, true);
      curve(list, [[-0.45, 0.75, 0.72], [0, 1.02, 0.8], [0.45, 0.75, 0.72]], 420, rand);
      ellipsoid(list, 0, -0.65, 0, 0.6, 0.66, 0.42, 900, rand, true);
      ellipsoid(list, 0, -0.7, -0.35, 0.5, 0.5, 0.28, 320, rand);
      curve(list, [[-0.5, -0.4, 0], [-0.95, -0.6, 0.15], [-1.05, -1.0, 0.1]], 300, rand);
      curve(list, [[0.5, -0.4, 0], [0.95, -0.6, 0.15], [1.05, -1.0, 0.1]], 300, rand);
      curve(list, [[-0.25, -1.2, 0], [-0.35, -1.55, 0], [-0.55, -1.7, 0]], 280, rand);
      curve(list, [[0.25, -1.2, 0], [0.35, -1.55, 0], [0.55, -1.7, 0]], 280, rand);
      for (let index = 0; index < 8; index += 1) {
        sphere(list, (rand() - 0.5) * 3.4, (rand() - 0.5) * 2.6, -0.6 + rand() * 0.4, 0.025, 28, rand);
      }
      ring(list, 0, -0.1, 0, 1.7, 520, rand, 0.04, "x");
      break;
    }
    case "bird":
    default: {
      ellipsoid(list, 0, 0.05, 0, 0.55, 0.42, 0.4, 900, rand);
      sphere(list, 0.48, 0.28, 0.12, 0.26, 320, rand, true);
      triangle(list, [0.7, 0.28, 0.2], [0.98, 0.2, 0.15], [0.66, 0.1, 0.2], 160, rand);
      curve(list, [[-0.1, 0.2, 0.1], [-0.8, 0.95, 0.25], [-1.45, 1.15, 0.15], [-1.9, 0.65, 0]], 850, rand, 0.05);
      curve(list, [[-0.1, -0.15, 0.1], [-0.8, -0.35, 0.3], [-1.45, -0.45, 0.15], [-1.9, -0.2, 0]], 850, rand, 0.05);
      curve(list, [[0.2, 0.15, 0.15], [0.6, 0.9, 0.3], [1.15, 1.15, 0.2], [1.6, 0.7, 0]], 500, rand, 0.04);
      triangle(list, [-0.45, 0.08, 0], [-1.3, 0.2, 0], [-0.55, -0.25, 0], 300, rand);
      sphere(list, 0.55, 0.34, 0.34, 0.05, 40, rand);
      ring(list, -0.55, -0.35, 0, 1.45, 380, rand, 0.04, "x");
      break;
    }
  }

  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const available = list.length / 3;
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    if (available === 0) {
      positions[index * 3] = 0;
      positions[index * 3 + 1] = 0;
      positions[index * 3 + 2] = 0;
      continue;
    }
    const source = Math.floor(rand() * available) * 3;
    positions[index * 3] = list[source] + (rand() - 0.5) * 0.012;
    positions[index * 3 + 1] = list[source + 1] + (rand() - 0.5) * 0.012;
    positions[index * 3 + 2] = list[source + 2] + (rand() - 0.5) * 0.012;
  }
  return positions;
}

const vertexShader = /* glsl */ `
  attribute float aRandom;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  varying float vAlpha;
  varying float vRandom;

  void main() {
    vRandom = aRandom;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.62 + 0.38 * sin(uTime * 1.6 + aRandom * 6.283);
    vAlpha = twinkle;
    gl_PointSize = uSize * uPixelRatio * (1.0 + aRandom * 0.8) * (14.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vRandom;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float dist = length(uv);
    if (dist > 0.5) discard;
    float core = smoothstep(0.5, 0.0, dist);
    vec3 color = mix(uColorA, uColorB, vRandom * 0.85 + 0.08);
    gl_FragColor = vec4(color, core * vAlpha * uOpacity);
  }
`;

function ParticleShape({ shape, emotion }: { shape: ShapeId; emotion: EmotionState }) {
  const pointsRef = useRef<THREE.Points>(null);
  const geometryRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { camera, size } = useThree();
  const pointer = useRef({ x: 0, y: 0 });
  const target = useRef<Float32Array>(buildShape(shape));
  const current = useRef<Float32Array>(buildShape(shape));
  const [paletteA, paletteB, brightness] = EMOTION_PALETTE[emotion];

  const attributes = useMemo(() => {
    const rand = seededRandom(7331);
    const random = new Float32Array(PARTICLE_COUNT);
    for (let index = 0; index < PARTICLE_COUNT; index += 1) random[index] = rand();
    return random;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1 },
      uSize: { value: 3.0 },
      uColorA: { value: new THREE.Color(paletteA) },
      uColorB: { value: new THREE.Color(paletteB) },
      uOpacity: { value: brightness },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  target.current = useMemo(() => buildShape(shape), [shape]);

  const colorA = useMemo(() => new THREE.Color(paletteA), [paletteA]);
  const colorB = useMemo(() => new THREE.Color(paletteB), [paletteB]);

  useFrame((state, delta) => {
    if (!geometryRef.current) return;
    const positionAttribute = geometryRef.current.getAttribute("position") as THREE.BufferAttribute;
    const array = positionAttribute.array as Float32Array;
    const targetArray = target.current;
    const speed = Math.min(1, delta * 3.2);
    const time = state.clock.elapsedTime;
    const pointerX = pointer.current.x;
    const pointerY = pointer.current.y;

    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const offset = index * 3;
      const x = array[offset];
      const y = array[offset + 1];
      const z = array[offset + 2];
      let tx = targetArray[offset];
      let ty = targetArray[offset + 1];
      let tz = targetArray[offset + 2];

      const swirl = Math.sin(time * 0.7 + attributes[index] * 6.283) * 0.012;
      tx += swirl;
      ty += Math.cos(time * 0.6 + attributes[index] * 5.1) * 0.012;
      tz += Math.sin(time * 0.5 + attributes[index] * 4.7) * 0.014;

      const dx = x - pointerX * 2.4;
      const dy = y - pointerY * 1.8;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < 0.45) {
        const force = (0.45 - distanceSq) * 0.9;
        tx += (dx / (Math.sqrt(distanceSq) + 0.001)) * force;
        ty += (dy / (Math.sqrt(distanceSq) + 0.001)) * force;
      }

      array[offset] += (tx - x) * speed;
      array[offset + 1] += (ty - y) * speed;
      array[offset + 2] += (tz - z) * speed;
    }
    positionAttribute.needsUpdate = true;

    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value += delta;
      materialRef.current.uniforms.uColorA.value.lerp(colorA, Math.min(1, delta * 4));
      materialRef.current.uniforms.uColorB.value.lerp(colorB, Math.min(1, delta * 4));
      materialRef.current.uniforms.uOpacity.value +=
        (brightness - materialRef.current.uniforms.uOpacity.value) * Math.min(1, delta * 4);
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y = THREE.MathUtils.lerp(pointsRef.current.rotation.y, pointerX * 0.35, 0.02);
      pointsRef.current.rotation.x = THREE.MathUtils.lerp(pointsRef.current.rotation.x, -pointerY * 0.18, 0.02);
    }
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointerX * 0.25, 0.02);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, -pointerY * 0.15, 0.02);
    camera.lookAt(0, 0, 0);
  });

  const handlePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    pointer.current = {
      x: ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
      y: ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1,
    };
  };

  return (
    <div className="absolute inset-0" onPointerMove={handlePointer} onPointerLeave={() => (pointer.current = { x: 0, y: 0 })}>
      <Canvas
        dpr={[1, Math.min(window.devicePixelRatio || 1, 2)]}
        camera={{ position: [0, 0, 6.2], fov: 45 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <points ref={pointsRef}>
          <bufferGeometry ref={geometryRef}>
            <bufferAttribute attach="attributes-position" args={[current.current, 3]} />
            <bufferAttribute attach="attributes-aRandom" args={[attributes, 1]} />
          </bufferGeometry>
          <shaderMaterial
            ref={materialRef}
            uniforms={uniforms}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-24 w-24 rounded-full bg-teal/[0.045] blur-3xl" />
      </div>
    </div>
  );
}

export function ParticleMorphEngine({
  shape,
  emotion,
  onShapeChange,
  className,
}: {
  shape: ShapeId;
  emotion: EmotionState;
  onShapeChange?: (shape: ShapeId) => void;
  className?: string;
}) {
  const [supported, setSupported] = useState(true);

  useMemo(() => {
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      if (!context) setSupported(false);
    } catch {
      setSupported(false);
    }
  }, []);

  if (!supported) {
    return (
      <div className={className}>
        <div className="flex h-full items-center justify-center">
          <div className="relative h-52 w-52">
            <div className="absolute inset-0 animate-[spinSlow_22s_linear_infinite] rounded-full border border-teal/20" />
            <div className="absolute inset-6 animate-[spinSlow_16s_linear_infinite_reverse] rounded-full border border-violet/20" />
            <div className="absolute inset-12 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(0,245,212,0.7),rgba(59,130,246,0.35)_45%,transparent_72%)] blur-md" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <ParticleShape shape={shape} emotion={emotion} />
      {onShapeChange ? (
        <div className="absolute bottom-0 left-0 right-0 z-10 flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-void/70 p-2 backdrop-blur-xl">
          <button
            type="button"
            className="chip"
            onClick={() => {
              const event = new CustomEvent("lisa:shape-prev");
              window.dispatchEvent(event);
            }}
          >
            ← morph
          </button>
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-teal/70">{shape}</span>
          <button
            type="button"
            className="chip"
            onClick={() => {
              const event = new CustomEvent("lisa:shape-next");
              window.dispatchEvent(event);
            }}
          >
            morph →
          </button>
        </div>
      ) : null}
    </div>
  );
}

export { PARTICLE_COUNT };
