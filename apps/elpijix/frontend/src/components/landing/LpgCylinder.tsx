import { ContactShadows, Environment, Html, Lightformer, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { motion, useScroll, useTransform } from "framer-motion";
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { OdometerDigits } from "../motion/Motion";
import { sfx } from "../../lib/audio";
import { hapticCylinder } from "../../lib/native";

function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }

export function RealPertaminaCylinder({ x = 0, active = false, rotationY = 0, xRay = false, stockPercent = 88 }: { x?: number; active?: boolean; rotationY?: number; xRay?: boolean; stockPercent?: number }) {
  const { scene } = useGLTF(`${import.meta.env.BASE_URL}models/lpg-3kg-pertamina-metalrough.glb`);
  const object = useMemo(() => scene.clone(true), [scene]);
  const originalMaterials = useRef(new Map<THREE.Mesh, THREE.Material | THREE.Material[]>());
  const label = "Tabung Gas Elpiji 3 kg LPG Pertamina";

  useLayoutEffect(() => {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) originalMaterials.current.set(child, child.material);
    });
    return () => { originalMaterials.current.clear(); };
  }, [object]);

  useLayoutEffect(() => {
    if (xRay) {
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = new THREE.MeshPhysicalMaterial({ color: "#E2E8F0", transmission: .85, ior: 1.4, thickness: .4, transparent: true, opacity: .78, roughness: .15, metalness: .08 });
        }
      });
    } else {
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const original = originalMaterials.current.get(child);
          if (original) child.material = original;
        }
      });
    }
  }, [object, xRay]);

  return <group position={[x, 0, 0]}>
    <primitive object={object} scale={active ? 4.15 : 3.9} position={[0, .12, 0]} rotation={[0, rotationY + x * .04, 0]} castShadow receiveShadow />
    <Html position={[0, -.1, 0]} center transform={false}>
      <div className="min-w-32 rounded-2xl border border-slate-200 bg-white/95 p-2 text-center shadow-glass"><div className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-slate-900">{label}</div><div className="mt-1.5 grid grid-cols-2 gap-1 text-[8px] text-slate-500"><span>Model asli <b className="block text-slate-800">CC-BY-4.0</b></span><span>Stok Tersedia <b className="block text-slate-800">{Math.round(stockPercent)}%</b></span></div><button type="button" className="pointer-events-auto mt-1.5 w-full rounded-lg bg-gradient-to-r from-melon to-flame px-2 py-1 text-[8px] font-bold text-white" onClick={(event) => { event.stopPropagation(); window.location.assign(`${import.meta.env.BASE_URL}app/transactions?tab=stock`); }}>Kelola / Pesanan</button></div>
    </Html>
  </group>;
}

export function LpgCylinder({ color, label, weight, stockPercent, variant, x = 0, active = false, rotationY = 0, xRay = false }: { color: string; label: string; weight: number; stockPercent: number; variant: string; x?: number; active?: boolean; rotationY?: number; xRay?: boolean }) {
  const slosh = useRef<THREE.Mesh | null>(null);
  const bubble = useRef<THREE.Mesh | null>(null);
  const profile = useMemo(() => [new THREE.Vector2(0, 0), new THREE.Vector2(.34, 0), new THREE.Vector2(.39, .05), new THREE.Vector2(.41, .12), new THREE.Vector2(.41, 1.43), new THREE.Vector2(.39, 1.54), new THREE.Vector2(.32, 1.62), new THREE.Vector2(0, 1.63)], []);
  const fill = clamp(stockPercent, 4, 96) / 100;
  const liquidHeight = .12 + fill * 1.08;
  const liquidY = .14 + liquidHeight / 2;
  useFrame((state) => { if (slosh.current) { const time = state.clock.elapsedTime; slosh.current.position.x = Math.sin(time * 1.7 + x) * .018; slosh.current.position.z = Math.cos(time * 1.4 + x) * .015; slosh.current.rotation.z = Math.sin(time * 1.3 + x) * .018; slosh.current.scale.x = 1 + Math.sin(time * 1.8 + x) * .018; } if (bubble.current) bubble.current.position.y = Math.sin(state.clock.elapsedTime * 2 + x) * .02; });
  const shellMaterial = xRay ? <meshPhysicalMaterial color={color} transparent transmission={.85} ior={1.4} thickness={.55} roughness={.15} metalness={.12} clearcoat={.65} clearcoatRoughness={.18} opacity={.78} /> : <meshPhysicalMaterial color={color} metalness={.34} roughness={.25} clearcoat={.65} clearcoatRoughness={.18} />;
  return (
    <group position={[x, 0, 0]} rotation={[0, rotationY + (x * .04), 0]} scale={active ? 1.06 : 1}>
      <mesh position={[0, .81, 0]} castShadow receiveShadow><latheGeometry args={[profile, 72]} />{shellMaterial}</mesh>
      <mesh position={[0, 1.56, 0]} castShadow><torusGeometry args={[.32, .038, 24, 72]} /><meshPhysicalMaterial color="#CBD5E1" metalness={.9} roughness={.2} /></mesh>
      <mesh position={[0, 1.58, 0]} castShadow><cylinderGeometry args={[.255, .255, .11, 48]} /><meshPhysicalMaterial color="#CBD5E1" metalness={.9} roughness={.2} /></mesh>
      <mesh position={[0, .37, 0]}><torusGeometry args={[.415, .012, 12, 64]} /><meshBasicMaterial color={color} transparent opacity={.5} /></mesh>
      <mesh position={[0, .75, 0]}><torusGeometry args={[.414, .008, 12, 64]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={.25} /></mesh>
      <mesh position={[.23, 1.72, 0]} rotation={[0, 0, -.2]} castShadow><cylinderGeometry args={[.035, .035, .3, 24]} /><meshPhysicalMaterial color="#D4A44A" metalness={.9} roughness={.2} /></mesh>
      <mesh position={[.35, 1.75, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[.045, .045, .18, 24]} /><meshPhysicalMaterial color="#D4A44A" metalness={.9} roughness={.2} /></mesh>
      <mesh position={[.31, 1.69, 0]} castShadow><sphereGeometry args={[.055, 24, 24]} /><meshPhysicalMaterial color="#D4A44A" metalness={.9} roughness={.2} /></mesh>
      <mesh position={[0, liquidY, 0]} ref={slosh}><cylinderGeometry args={[.30, .30, liquidHeight, 48, 1, true]} /><meshPhysicalMaterial color={color} transparent opacity={xRay ? .72 : .35} roughness={.08} transmission={xRay ? .25 : 0} emissive={color} emissiveIntensity={xRay ? .12 : .03} /></mesh>
      <mesh ref={bubble} position={[0, .12 + liquidHeight + .02, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[.26, .01, 8, 48]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={.45} /></mesh>
      <mesh position={[0, .12 + liquidHeight, 0]} rotation={[Math.PI / 2, 0, 0]}><circleGeometry args={[.28, 48]} /><meshPhysicalMaterial color={color} transparent opacity={.4} roughness={.1} /></mesh>
      {xRay ? <Html position={[0, .75, .46]} center><div className="pointer-events-none rounded-full border border-slate-200 bg-white/95 px-2 py-1 text-[9px] font-bold text-slate-800 shadow">{Math.round(stockPercent)}% isi</div></Html> : null}
      <Html position={[0, -.1, 0]} center transform={false}>
        <div className="min-w-32 rounded-2xl border border-slate-200 bg-white/95 p-2 text-center shadow-glass">
          <div className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-slate-900">{label}</div>
          <div className="mt-1.5 grid grid-cols-2 gap-1 text-[8px] text-slate-500"><span>HET <b className="block text-slate-800">Rp {(variant === "Bright Gas 5.5 kg" ? 95_000 : variant === "Elpiji 12 kg" ? 195_000 : 20_000).toLocaleString("id-ID")}</b></span><span>Stok Tersedia <b className="block text-slate-800">{Math.round(stockPercent)}%</b></span></div>
          <button type="button" className="pointer-events-auto mt-1.5 w-full rounded-lg bg-gradient-to-r from-melon to-flame px-2 py-1 text-[8px] font-bold text-white" onClick={(event) => { event.stopPropagation(); window.location.assign(`${import.meta.env.BASE_URL}app/transactions?tab=stock`); }}>Kelola / Pesanan</button>
        </div>
      </Html>
    </group>
  );
}

export function BlueFlame({ position = [0, 0, 0] as [number, number, number] }) {
  const shader = useRef<THREE.ShaderMaterial | null>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 }, colorA: { value: new THREE.Color("#0284C7") }, colorB: { value: new THREE.Color("#38BDF8") } }), []);
  useFrame((state) => {
    if (!shader.current) return;
    const timeUniform = shader.current.uniforms.time;
    if (timeUniform) timeUniform.value = state.clock.elapsedTime;
  });
  return <group position={position}>
    <mesh position={[0, .015, 0]} rotation={[Math.PI, 0, 0]}><torusGeometry args={[.09, .015, 12, 48]} /><meshPhysicalMaterial color="#D4A44A" metalness={.9} roughness={.2} /></mesh>
    <mesh position={[0, .16, 0]} renderOrder={2}><coneGeometry args={[.1, .34, 32, 1, true]} /><shaderMaterial ref={shader} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} vertexShader={`varying vec2 vUv; uniform float time; void main(){ vUv=uv; vec3 p=position; p.x += sin(time*8.0 + p.y*12.0)*.008; p.z += cos(time*7.0 + p.y*10.0)*.008; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`} fragmentShader={`varying vec2 vUv; uniform float time; uniform vec3 colorA; uniform vec3 colorB; void main(){ float flicker=.82+.18*sin(time*13.0+vUv.y*8.0); float core=smoothstep(.58,1.0,vUv.y); float edge=smoothstep(.0,.16,vUv.y)*(1.0-smoothstep(.84,1.0,vUv.x)); vec3 color=mix(colorA,colorB,vUv.y); color=mix(color,vec3(1.0),core*.75); float alpha=(1.0-vUv.y*.28)*flicker*(.72+.28*sin(vUv.x*14.0+time*4.0)); gl_FragColor=vec4(color,alpha); }`} /></mesh>
    <mesh position={[0, .15, 0]}><coneGeometry args={[.045, .23, 24, 1, true]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={.72} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
    {Array.from({ length: 60 }, (_, index) => <Spark key={index} index={index} />)}
  </group>;
}

function Spark({ index }: { index: number }) { const ref = useRef<THREE.Mesh | null>(null); const phase = (index * .618) % 1; const speed = .35 + (index % 7) * .04; const radius = .025 + (index % 5) * .008; useFrame((state) => { if (!ref.current) return; const time = state.clock.elapsedTime; const progress = (time * speed + phase) % 1; const angle = index * 2.399 + time * (index % 3 + 1); ref.current.position.set(Math.cos(angle) * radius * (1 - progress), .12 + progress * .55, Math.sin(angle) * radius * (1 - progress)); const scale = .012 * (1 - progress); ref.current.scale.setScalar(Math.max(.001, scale)); }); return <mesh ref={ref}><sphereGeometry args={[1, 6, 6]} /><meshBasicMaterial color={index % 3 ? "#38BDF8" : "#FFFFFF"} transparent opacity={.8} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>; }

export function WeighingDock({ weight, label }: { weight: number; label: string }) {
  return <group position={[0, -.14, 0]}>
    <mesh receiveShadow position={[0, -.04, 0]}><cylinderGeometry args={[2.25, 2.4, .12, 96]} /><meshPhysicalMaterial color="#E2E8F0" metalness={.35} roughness={.34} clearcoat={.35} /></mesh>
    <mesh position={[0, .035, 0]}><torusGeometry args={[2.12, .018, 16, 96]} /><meshBasicMaterial color="#22C55E" transparent opacity={.7} /></mesh>
    <mesh position={[0, .038, .68]}><torusGeometry args={[.22, .012, 12, 48]} /><meshBasicMaterial color="#38BDF8" transparent opacity={.7} /></mesh>
    <mesh position={[0, .038, -.68]}><torusGeometry args={[.22, .012, 12, 48]} /><meshBasicMaterial color="#22C55E" transparent opacity={.7} /></mesh>
    <mesh position={[.68, .038, 0]}><torusGeometry args={[.22, .012, 12, 48]} /><meshBasicMaterial color="#DB2777" transparent opacity={.6} /></mesh>
    <BlueFlame position={[0, .08, 1.62]} />
    <mesh position={[0, .055, 1.72]} rotation={[-.18, 0, 0]}><boxGeometry args={[.9, .008, .25]} /><meshBasicMaterial color="#22C55E" transparent opacity={.4} /></mesh>
    <Html position={[0, .12, -1.42]} center><div className="w-52 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-glass"><div className="mb-1 text-center text-[8px] font-bold uppercase tracking-[.15em] text-slate-500">{label}</div><OdometerDigits value={weight} decimals={2} suffix=" kg" className="justify-center text-sm font-black text-slate-950" /></div></Html>
  </group>;
}

export function LandingShowcase() {
  const [xRay, setXRay] = useState(false); const [active, setActive] = useState<"melon" | "bright" | "heavy">("melon"); const [rotationY, setRotationY] = useState(0); const drag = useRef<{ startX: number; startRotation: number } | null>(null); const sectionRef = useRef<HTMLElement | null>(null); const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start end", "end start"] }); const stageScale = useTransform(scrollYProgress, [0, .35, 1], [.92, 1.02, .96]); const stageY = useTransform(scrollYProgress, [0, .5, 1], [30, 0, -18]);
  const weight = active === "melon" ? 3 : active === "bright" ? 5.5 : 12; const activeLabel = active === "melon" ? "Tabung Gas Melon 3 kg" : active === "bright" ? "Bright Gas 5.5 kg" : "Elpiji 12 kg";
  const pointerDown = (event: PointerEvent<HTMLDivElement>): void => { drag.current = { startX: event.clientX, startRotation: rotationY }; event.currentTarget.setPointerCapture(event.pointerId); }; const pointerMove = (event: PointerEvent<HTMLDivElement>): void => { if (!drag.current) return; setRotationY(drag.current.startRotation + (event.clientX - drag.current.startX) * .012); }; const pointerUp = (): void => { if (drag.current) sfx.playCylinderClink(); void hapticCylinder(); drag.current = null; };
  return <motion.section id="showcase" ref={sectionRef} className="card mt-14 overflow-hidden p-4 sm:p-6" style={{ scale: stageScale, y: stageY }}>
    <div className="mb-4 flex flex-wrap items-center gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-melon-dark">Studio 3D</p><h2 className="text-2xl font-black tracking-[-.03em] text-slate-950">Tiga tabung. Stok jelas. Kendali mudah.</h2><p className="mt-1 text-sm text-slate-500">Seret untuk memutar · pilih varian · buka X-Ray Stok</p></div><button type="button" onClick={() => { setXRay((value) => !value); sfx.playCylinderClink(); }} className={`ml-auto rounded-full border px-4 py-2 text-xs font-bold ${xRay ? "border-melon bg-melon/10 text-melon-dark" : "border-slate-200 bg-white text-slate-600"}`} aria-pressed={xRay}>X-Ray Stok Mode</button></div>
    <div className="mb-3 flex flex-wrap justify-center gap-2">{(["melon", "bright", "heavy"] as const).map((key, index) => <button key={key} type="button" onClick={() => { setActive(key); sfx.playCylinderClink(); }} className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${active === key ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-600"}`}>{index === 0 ? "LPG 3 kg Melon" : index === 1 ? "Bright Gas 5.5 kg" : "Elpiji 12 kg"}</button>)}</div>
    <div className="relative h-[430px] w-full touch-none overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-b from-white to-slate-100" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} aria-label="Area 3D rotasi tabung LPG" role="application">
      <Canvas shadows dpr={[1, 1.8]} camera={{ position: [0, 1.25, 4.4], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} fallback={<div className="p-8 text-center text-sm">Tampilan 3D siap di perangkat dengan dukungan grafis.</div>}>
        <ambientLight intensity={1.15} /><directionalLight position={[3, 5, 4]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} /><directionalLight position={[-4, 3, -3]} intensity={.55} color="#38BDF8" /><pointLight position={[0, .3, 0]} intensity={.35} color="#22C55E" />
        <Environment preset="city"><Lightformer form="rect" intensity={2.2} position={[3, 4, 3]} scale={[3, 2, 1]} /><Lightformer form="circle" intensity={1.4} position={[-3, 3, -2]} scale={[2, 2, 1]} color="#38BDF8" /><Lightformer form="rect" intensity={1} position={[0, 5, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[4, 4, 1]} /></Environment>
        <RealPertaminaCylinder x={-1.38} active={active === "melon"} rotationY={rotationY} xRay={xRay} stockPercent={88} />
        <LpgCylinder color="#DB2777" label="Bright Gas 5.5 kg" weight={5.5} stockPercent={64} variant="Bright Gas 5.5 kg" x={0} active={active === "bright"} rotationY={rotationY} xRay={xRay} />
        <LpgCylinder color="#0284C7" label="Elpiji 12 kg" weight={12} stockPercent={92} variant="Elpiji 12 kg" x={1.38} active={active === "heavy"} rotationY={rotationY} xRay={xRay} />
        <WeighingDock weight={weight} label={activeLabel} /><ContactShadows position={[0, -.06, 0]} opacity={.32} scale={5.5} blur={2.2} far={4} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full border border-slate-200 bg-white/90 px-3 py-1.5 text-[9px] font-semibold text-slate-500 shadow-glass">Smart Pangkalan Digital Weighing Platform</div>
    </div>
  </motion.section>;
}
