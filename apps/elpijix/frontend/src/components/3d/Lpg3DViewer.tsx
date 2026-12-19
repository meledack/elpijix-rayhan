import { Canvas } from "@react-three/fiber";
import { AnimatePresence, motion } from "framer-motion";
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import * as THREE from "three";
import { BlueGasFlame } from "./BlueGasFlame";
import { XRayStockOverlay } from "./XRayStockOverlay";
import { sfx } from "../../lib/audio";
import { hapticCylinder } from "../../lib/native";

const VARIANT_RIM: Record<string, string> = {
  "LPG 3 kg (Melon)": "#16A34A",
  "Bright Gas 5.5 kg": "#DB2777",
  "Elpiji 12 kg": "#0284C7",
};
const VARIANT_STOCK: Record<string, number> = {
  "LPG 3 kg (Melon)": 88,
  "Bright Gas 5.5 kg": 64,
  "Elpiji 12 kg": 92,
};

class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  componentDidCatch(error: unknown): void { console.warn("Model 3D tidak dapat dimuat, memakai tabung prosedural.", error); }
  render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children; }
}

function GltfCylinder({ variant, onModel }: { variant: string; onModel: (object: THREE.Object3D) => void }) {
  const { scene } = useGLTF(`${import.meta.env.BASE_URL}models/tabung_lpg.glb`);
  const [object, setObject] = useState<THREE.Object3D | null>(null);
  useLayoutEffect(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const scale = 2.2 / Math.max(0.001, size.y);
      clone.scale.setScalar(scale);
      clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    }
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
            material.envMapIntensity = 1.25;
            material.emissive = new THREE.Color(VARIANT_RIM[variant] ?? "#16A34A");
            material.emissiveIntensity = 0.3;
          }
        }
      }
    });
    setObject(clone);
    onModel(clone);
  }, [scene, variant, onModel]);
  return object ? <primitive object={object} castShadow receiveShadow /> : null;
}

function ProceduralCylinder({ variant, onModel }: { variant: string; onModel?: (object: THREE.Object3D) => void }) {
  const group = useRef<THREE.Group | null>(null);
  const color = VARIANT_RIM[variant] ?? "#16A34A";
  const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.34, 0), new THREE.Vector2(0.39, 0.05), new THREE.Vector2(0.41, 0.12), new THREE.Vector2(0.41, 1.43), new THREE.Vector2(0.39, 1.54), new THREE.Vector2(0.32, 1.62), new THREE.Vector2(0, 1.63)];
  useLayoutEffect(() => { if (group.current && onModel) onModel(group.current); }, [onModel]);
  return <group ref={group}>
    <mesh position={[0, 0.81, 0]} castShadow receiveShadow><latheGeometry args={[profile, 72]} /><meshPhysicalMaterial color="#DBE4EA" metalness={0.55} roughness={0.24} clearcoat={0.65} clearcoatRoughness={0.18} envMapIntensity={1.25} /></mesh>
    <mesh position={[0, 0.04, 0]} castShadow receiveShadow><torusGeometry args={[0.36, 0.035, 16, 72]} /><meshPhysicalMaterial color="#94A3B8" metalness={0.85} roughness={0.3} /></mesh>
    <mesh position={[0, 1.56, 0]} castShadow><torusGeometry args={[0.32, 0.04, 24, 72]} /><meshPhysicalMaterial color="#CBD5E1" metalness={0.9} roughness={0.2} /></mesh>
    <mesh position={[0, 1.62, 0]} castShadow><cylinderGeometry args={[0.255, 0.255, 0.12, 48]} /><meshPhysicalMaterial color="#B45309" metalness={0.85} roughness={0.25} envMapIntensity={1.25} /></mesh>
    {[0, 1, 2].map((index) => <mesh key={index} position={[Math.cos(index * 2.094) * 0.27, 1.42, Math.sin(index * 2.094) * 0.27]} castShadow><cylinderGeometry args={[0.016, 0.016, 0.38, 12]} /><meshPhysicalMaterial color="#CBD5E1" metalness={0.9} roughness={0.2} /></mesh>)}
    <mesh position={[0, 0.37, 0]}><torusGeometry args={[0.415, 0.012, 12, 64]} /><meshBasicMaterial color={color} transparent opacity={0.55} /></mesh>
    <mesh position={[0, 0.75, 0]}><torusGeometry args={[0.414, 0.008, 12, 64]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={0.28} /></mesh>
  </group>;
}

export function Lpg3DViewer({
  variant = "LPG 3 kg (Melon)",
  stockPercent,
  xRayMode = false,
  showFlame = true,
  interactive = true,
  spinBoost = 0,
}: {
  variant?: string;
  stockPercent?: number;
  xRayMode?: boolean;
  showFlame?: boolean;
  interactive?: boolean;
  spinBoost?: number;
}) {
  const [rotationY, setRotationY] = useState(0);
  const [internalXRay, setInternalXRay] = useState(false);
  const [modelObject, setModelObject] = useState<THREE.Object3D | null>(null);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    const onPulse = (): void => { setPulse(true); window.setTimeout(() => setPulse(false), 700); };
    window.addEventListener("elpijix:pulse", onPulse);
    return () => window.removeEventListener("elpijix:pulse", onPulse);
  }, []);
  const drag = useRef<{ startX: number; startRotation: number } | null>(null);
  const rim = VARIANT_RIM[variant] ?? "#16A34A";
  const effectiveXRay = xRayMode || internalXRay;
  const effectiveStock = stockPercent ?? VARIANT_STOCK[variant] ?? 88;
  const cylinderTopY = 2.2;
  // Restock/tap "kick": every non-zero spinBoost nudges the cylinder a little further.
  useEffect(() => {
    if (!spinBoost) return;
    setRotationY((value) => value + spinBoost);
  }, [spinBoost]);
  const pointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    drag.current = { startX: event.clientX, startRotation: rotationY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return;
    setRotationY(drag.current.startRotation + (event.clientX - drag.current.startX) * 0.012);
  };
  const pointerUp = (): void => {
    if (drag.current) {
      sfx.playCylinderClink();
      void hapticCylinder();
      drag.current = null;
    }
  };
  return <div
    className="relative h-full w-full touch-none overflow-hidden rounded-2xl"
    onPointerDown={interactive ? pointerDown : undefined}
    onPointerMove={interactive ? pointerMove : undefined}
    onPointerUp={interactive ? pointerUp : undefined}
    onPointerCancel={pointerUp}
    onContextMenu={(event) => event.preventDefault()}
    aria-label="Area 3D rotasi tabung LPG"
    role="application"
  >
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071318] via-[#0A1E22] to-[#0D2824]" />
    <AnimatePresence>{pulse ? <motion.div className="pointer-events-none absolute inset-3 z-10 rounded-full border-2 border-emerald-400/70" initial={{ opacity: .85, scale: .3 }} animate={{ opacity: 0, scale: 1.55 }} exit={{ opacity: 0 }} transition={{ duration: .7, ease: "easeOut" }} /> : null}</AnimatePresence>
    <button
      type="button"
      className={cnXray(effectiveXRay)}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => { sfx.playNavTick(); setInternalXRay((value) => !value); }}
      aria-pressed={effectiveXRay}
    >Mode X-Ray Stok</button>
    <Canvas shadows dpr={[1, 1.8]} camera={{ position: [0, 1.15, 4.35], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} fallback={<div className="p-8 text-center text-sm text-slate-200">Tampilan 3D siap di perangkat dengan dukungan grafis.</div>}>
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 5, 4]} intensity={1.9} color="#F8FAFC" castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-4, 3, -3]} intensity={0.9} color={rim} />
      <directionalLight position={[0, 2, -4]} intensity={0.5} color="#38BDF8" />
      <Environment preset="city">
        <Lightformer form="rect" intensity={2.4} position={[3, 4, 3]} scale={[3, 2, 1]} />
        <Lightformer form="circle" intensity={1.6} position={[-3, 3, -2]} scale={[2, 2, 1]} color={rim} />
        <Lightformer form="rect" intensity={1} position={[0, 5, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[4, 4, 1]} />
      </Environment>
      <group position={[0, -0.38, 0]}>
        <group rotation={[0, rotationY, 0]}>
          <ModelBoundary fallback={<ProceduralCylinder variant={variant} onModel={setModelObject} />}>
            <Suspense fallback={<ProceduralCylinder variant={variant} onModel={setModelObject} />}>
              <GltfCylinder variant={variant} onModel={setModelObject} />
            </Suspense>
          </ModelBoundary>
          {effectiveXRay && modelObject ? <XRayStockOverlay object={modelObject} stockPercent={effectiveStock} /> : null}
        </group>
        {showFlame ? <BlueGasFlame position={[0, cylinderTopY - 0.04, 0]} /> : null}
      </group>
      <ContactShadows position={[0, -0.44, 0]} opacity={0.4} scale={5.5} blur={2.2} far={4} />
      <OrbitControls enableZoom={false} enablePan={false} target={[0, 0.85, 0]} />
    </Canvas>
  </div>;
}

function cnXray(active: boolean): string {
  return `absolute right-2 top-2 z-10 rounded-full border px-2.5 py-1 text-[9px] font-bold backdrop-blur ${active ? "border-emerald-300/60 bg-emerald-400/20 text-white" : "border-white/20 bg-black/30 text-slate-200 hover:border-white/40"}`;
}
