import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Points, PointMaterial } from "@react-three/drei";
import { Suspense, useMemo, useRef, useState, useEffect } from "react";
import * as THREE from "three";

const orbVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPointer;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorld;
  varying float vNoise;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
          mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
          mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.02;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec3 displaced = position;
    float turbulence = fbm(position * 1.65 + vec3(uTime * 0.22, uTime * 0.16, -uTime * 0.19));
    float ripple = sin(position.y * 6.5 + uTime * 1.35) * 0.035;
    float amplitude = 0.16 + uPointer * 0.05;
    displaced += normal * ((turbulence - 0.5) * amplitude + ripple);
    vNoise = turbulence;
    vec4 world = modelMatrix * vec4(displaced, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const orbFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorld;
  varying float vNoise;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 2.4);
    float bands = smoothstep(0.2, 0.9, sin(vWorld.y * 4.0 + vNoise * 6.283 + uTime * 0.6) * 0.5 + 0.5);
    vec3 gradient = mix(uColorA, uColorB, clamp(vWorld.y * 0.5 + 0.5, 0.0, 1.0));
    gradient = mix(gradient, uColorC, bands * 0.35);
    float innerGlow = smoothstep(0.0, 0.8, vNoise);
    vec3 color = gradient * (0.55 + innerGlow * 0.55);
    color += uColorA * fresnel * 1.25;
    color += vec3(0.9, 1.0, 0.98) * pow(fresnel, 4.0) * 0.45;
    float alpha = 0.88 + fresnel * 0.12;
    gl_FragColor = vec4(color, alpha);
  }
`;

const particleVertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vPhase = aPhase;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.45 + 0.55 * sin(uTime * 1.6 + aPhase * 6.283);
    vAlpha = twinkle;
    gl_PointSize = aSize * uPixelRatio * (160.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const particleFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float distanceToCenter = length(uv);
    float core = smoothstep(0.5, 0.0, distanceToCenter);
    vec3 color = mix(uColor, vec3(0.85, 0.95, 1.0), vPhase * 0.55);
    gl_FragColor = vec4(color, core * vAlpha * 0.75);
  }
`;

function LiquidOrb({ pointer }: { pointer: React.MutableRefObject<{ x: number; y: number }> }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: 0 },
      uColorA: { value: new THREE.Color("#00F5D4") },
      uColorB: { value: new THREE.Color("#1D4ED8") },
      uColorC: { value: new THREE.Color("#8B5CF6") },
    }),
    [],
  );

  useFrame((state, delta) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value += delta;
      const target = Math.min(1, Math.hypot(pointer.current.x, pointer.current.y) * 0.8);
      materialRef.current.uniforms.uPointer.value +=
        (target - materialRef.current.uniforms.uPointer.value) * 0.05;
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.12;
      meshRef.current.rotation.x = THREE.MathUtils.lerp(
        meshRef.current.rotation.x,
        pointer.current.y * 0.18,
        0.04,
      );
      meshRef.current.rotation.z = THREE.MathUtils.lerp(
        meshRef.current.rotation.z,
        -pointer.current.x * 0.12,
        0.04,
      );
      const scale = 1 + Math.sin(state.clock.elapsedTime * 0.7) * 0.015;
      meshRef.current.scale.setScalar(scale);
    }
  });

  return (
    <Float speed={1.2} rotationIntensity={0.18} floatIntensity={0.35}>
      <mesh ref={meshRef}>
        <icosahedronGeometry args={[1.42, 28]} />
        <shaderMaterial
          ref={materialRef}
          uniforms={uniforms}
          vertexShader={orbVertex}
          fragmentShader={orbFragment}
          transparent
          side={THREE.DoubleSide}
        />
      </mesh>
    </Float>
  );
}

function OrbitalRing({
  radius,
  tilt,
  speed,
  color,
  opacity = 0.35,
}: {
  radius: number;
  tilt: [number, number, number];
  speed: number;
  color: string;
  opacity?: number;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.z += delta * speed;
  });
  const points = useMemo(() => {
    const segments = 220;
    const positions = new Float32Array(segments * 3);
    for (let index = 0; index < segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2;
      positions[index * 3] = Math.cos(angle) * radius;
      positions[index * 3 + 1] = Math.sin(angle) * radius;
      positions[index * 3 + 2] = 0;
    }
    return positions;
  }, [radius]);

  return (
    <group rotation={tilt}>
      <group ref={group}>
        <line>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[points, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} />
        </line>
      </group>
    </group>
  );
}

function ParticleField({ count = 1400 }: { count?: number }) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const random = () => Math.random();
    for (let index = 0; index < count; index += 1) {
      const radius = 1.9 + random() * 3.4;
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      positions[index * 3] = Math.sin(phi) * Math.cos(theta) * radius;
      positions[index * 3 + 1] = Math.cos(phi) * radius * 0.75;
      positions[index * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
      sizes[index] = 0.6 + random() * 2.2;
      phases[index] = random();
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    buffer.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    buffer.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    return buffer;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1 },
      uColor: { value: new THREE.Color("#38BDF8") },
    }),
    [],
  );

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
  });

  return (
    <points geometry={geometry}>
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={particleVertex}
        fragmentShader={particleFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function Shard({
  position,
  rotation,
  scale,
  color,
  speed,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  speed: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.rotation.y = rotation[1] + state.clock.elapsedTime * speed;
    ref.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 0.6 + position[0]) * 0.12;
  });
  return (
    <mesh ref={ref} position={position} rotation={rotation} scale={scale}>
      <icosahedronGeometry args={[0.42, 1]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.35}
        metalness={0.85}
        roughness={0.15}
        transparent
        opacity={0.72}
        flatShading
      />
    </mesh>
  );
}

function SceneContents({ pointer, quality }: { pointer: React.MutableRefObject<{ x: number; y: number }>; quality: number }) {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();

  useFrame(() => {
    if (group.current) {
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, pointer.current.x * 0.35, 0.03);
      group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, pointer.current.y * 0.22, 0.03);
    }
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointer.current.x * 0.32, 0.035);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.1 - pointer.current.y * 0.22, 0.035);
    camera.lookAt(0, 0, 0);
  });

  return (
    <group ref={group}>
      <ambientLight intensity={0.55} />
      <pointLight position={[4, 4, 6]} intensity={26} color="#00F5D4" distance={20} />
      <pointLight position={[-5, -2, 3]} intensity={22} color="#8B5CF6" distance={20} />
      <pointLight position={[0, 5, -4]} intensity={14} color="#38BDF8" distance={18} />

      <LiquidOrb pointer={pointer} />
      <OrbitalRing radius={2.15} tilt={[1.2, 0.25, 0]} speed={0.08} color="#00F5D4" opacity={0.4} />
      <OrbitalRing radius={2.55} tilt={[1.05, -0.6, 0.35]} speed={-0.05} color="#8B5CF6" opacity={0.32} />
      <OrbitalRing radius={2.95} tilt={[1.45, 0.9, -0.2]} speed={0.03} color="#38BDF8" opacity={0.22} />

      <ParticleField count={quality > 0.6 ? 1600 : 800} />

      <Shard position={[2.35, 0.85, 0.4]} rotation={[0.4, 0.9, 0.2]} scale={[1, 1, 1]} color="#00F5D4" speed={0.2} />
      <Shard position={[-2.5, -0.6, 0.2]} rotation={[0.8, -0.2, 0.4]} scale={[0.7, 0.7, 0.7]} color="#8B5CF6" speed={-0.16} />
      <Shard position={[1.6, -1.75, -0.4]} rotation={[1.2, 0.4, 0.8]} scale={[0.55, 0.55, 0.55]} color="#38BDF8" speed={0.24} />
      <Shard position={[-1.35, 1.95, -0.8]} rotation={[0.2, 1.4, 0.1]} scale={[0.45, 0.45, 0.45]} color="#FF3B6B" speed={0.14} />
    </group>
  );
}

export function LandingScene({ quality = 1 }: { quality?: number }) {
  const pointer = useRef({ x: 0, y: 0 });
  const [supported, setSupported] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      setSupported(Boolean(context));
    } catch {
      setSupported(false);
    }
    const onPointer = (event: PointerEvent) => {
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => window.removeEventListener("pointermove", onPointer);
  }, []);

  if (!supported) {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative h-[min(62vw,420px)] w-[min(62vw,420px)]">
          <div className="absolute inset-0 animate-[spinSlow_22s_linear_infinite] rounded-full border border-teal/20" />
          <div className="absolute inset-6 animate-[spinSlow_16s_linear_infinite_reverse] rounded-full border border-violet/20" />
          <div className="absolute inset-12 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(0,245,212,0.7),rgba(59,130,246,0.35)_45%,rgba(139,92,246,0.15)_65%,transparent_75%)] blur-md" />
          <div className="absolute inset-0 animate-pulse rounded-full bg-teal/5 blur-3xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <Canvas
        dpr={[1, quality > 0.6 ? 1.85 : 1.4]}
        camera={{ position: [0, 0.1, 6.2], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={() => setReady(true)}
        style={{ opacity: ready ? 1 : 0, transition: "opacity 1.2s ease" }}
      >
        <Suspense fallback={null}>
          <SceneContents pointer={pointer} quality={quality} />
        </Suspense>
      </Canvas>
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[46vmin] w-[46vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal/10 blur-[90px]" />
    </div>
  );
}
