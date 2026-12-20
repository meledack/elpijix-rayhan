import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, type MutableRefObject } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { DOCK_VARIANTS, type DockVariantConfig, type DockVariantKey } from "./dockConfig";
import { CylinderSlot, DetailedCylinder, Hose } from "./dock/DockCylinder";
import { CameraRig, DeflectingDeck, IndicatorColumn, PlatformBase, Showroom, StageLights } from "./dock/dockStage";
import { advanceSimulation, type SimState } from "./dock/sim";
import { StoveCart } from "./dock/StoveCart";

export { DOCK_VARIANT_ORDER, DOCK_VARIANTS, formatHET } from "./dockConfig";
export type { DockVariantConfig, DockVariantKey } from "./dockConfig";

const SPARE_SPOTS: Array<{ x: number; z: number; rot: number }> = [
  { x: -3.55, z: -2.0, rot: 0.5 },
  { x: -2.82, z: -2.56, rot: 1.4 },
  { x: -4.2, z: -1.3, rot: 2.2 },
  { x: -3.05, z: -1.72, rot: -0.6 },
  { x: 3.35, z: -2.35, rot: -0.4 },
  { x: 4.06, z: -1.7, rot: 1.1 },
  { x: 2.74, z: -2.78, rot: 2.4 },
];

/** Tabung cadangan berjajar di latar belakang pangkalan. */
function SpareStock({ variant }: { variant: DockVariantConfig }) {
  return (
    <group>
      {SPARE_SPOTS.map((spot, index) => (
        <group key={index} position={[spot.x, 0.03, spot.z]} rotation={[0, spot.rot, 0]}>
          <mesh position={[0, 0.012, 0]} receiveShadow>
            <cylinderGeometry args={[variant.radius * 1.02, variant.radius * 1.08, 0.032, 32]} />
            <meshStandardMaterial color="#0F1C26" roughness={0.9} metalness={0.1} />
          </mesh>
          <DetailedCylinder variant={variant} withRegulator={false} />
        </group>
      ))}
    </group>
  );
}

/** Menjalankan simulasi pegas timbangan: mulai ulang saat varian berganti atau fase menimbang dimulai. */
function SimDriver({
  variant,
  weighing,
  token,
  simRef,
}: {
  variant: DockVariantConfig;
  weighing: boolean;
  token: number;
  simRef: MutableRefObject<SimState>;
}) {
  const prev = useRef({ key: "", weighing: false, token: -1 });
  useFrame((_, delta) => {
    const sim = simRef.current;
    const wasWeighing = prev.current.weighing;
    if (prev.current.key !== variant.key || (weighing && !wasWeighing) || token !== prev.current.token) {
      sim.u = 0;
      sim.weight = 0;
      sim.active = true;
    }
    sim.target = variant.weight;
    if (weighing) {
      sim.active = true;
    } else {
      sim.active = false;
      sim.weight = sim.target;
      sim.u = 1;
    }
    prev.current = { key: variant.key, weighing, token };
    advanceSimulation(sim, Math.min(delta, 0.05));
  });
  return null;
}

function DockScene({
  variant,
  xRay,
  flameOn,
  weighing,
  token,
  autoRotate,
  simRef,
  controlsRef,
}: {
  variant: DockVariantConfig;
  xRay: boolean;
  flameOn: boolean;
  weighing: boolean;
  token: number;
  autoRotate: boolean;
  simRef: MutableRefObject<SimState>;
  controlsRef: MutableRefObject<OrbitControlsImpl | null>;
}) {
  return (
    <>
      <color attach="background" args={["#04121A"]} />
      <fog attach="fog" args={["#04121A", 17, 46]} />
      <SimDriver variant={variant} weighing={weighing} token={token} simRef={simRef} />
      <CameraRig controlsRef={controlsRef} />
      <StageLights />
      <Showroom />
      <SpareStock variant={variant} />
      <PlatformBase />
      <DeflectingDeck simRef={simRef}>
        <CylinderSlot key={variant.key} variant={variant} xRay={xRay} />
        <Hose variant={variant} />
      </DeflectingDeck>
      <IndicatorColumn variant={variant} simRef={simRef} weighing={weighing} xRay={xRay} />
      <StoveCart flameOn={flameOn} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0.1, 1.18, 0]}
        enablePan={false}
        enableZoom={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.62}
        minDistance={6}
        maxDistance={14}
        minPolarAngle={0.9}
        maxPolarAngle={1.36}
        minAzimuthAngle={-0.55}
        maxAzimuthAngle={0.5}
        autoRotate={autoRotate}
        autoRotateSpeed={0.8}
      />
    </>
  );
}

export interface SmartWeighingDockViewerProps {
  variantKey?: DockVariantKey;
  xRay?: boolean;
  flameOn?: boolean;
  /** Fase menimbang (spring ±1,45 dtk). Saat false, timbangan langsung stabil di nilai target. */
  weighing?: boolean;
  /** Naikkan nilai ini untuk memicu ulang animasi timbang tanpa mengubah fase. */
  simulateToken?: number;
  autoRotate?: boolean;
  className?: string;
}

/**
 * Diorama 3D "Smart Digital Weighing Platform": platform timbang stainless, tabung LPG berlabel,
 * regulator + selang ke kompor dengan api biru, kolom indikator 7-segmen, dan stok cadangan.
 */
export function SmartWeighingDockViewer({
  variantKey = "melon",
  xRay = false,
  flameOn = true,
  weighing = false,
  simulateToken = 0,
  autoRotate = false,
  className,
}: SmartWeighingDockViewerProps) {
  const variant = DOCK_VARIANTS[variantKey];
  const simRef = useRef<SimState>({
    weight: weighing ? 0 : variant.weight,
    target: variant.weight,
    u: weighing ? 0 : 1,
    active: weighing,
  });
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  return (
    <div className={className ?? "h-full w-full"}>
      <Canvas
        shadows
        dpr={[1, 1.8]}
        camera={{ fov: 38, near: 0.1, far: 90, position: [1.3, 3.6, 7.2] }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        style={{ touchAction: "none" }}
        fallback={
          <div className="flex h-full items-center justify-center p-8 text-center text-sm text-slate-300">
            Tampilan 3D siap di perangkat dengan dukungan grafis.
          </div>
        }
      >
        <DockScene
          variant={variant}
          xRay={xRay}
          flameOn={flameOn}
          weighing={weighing}
          token={simulateToken}
          autoRotate={autoRotate}
          simRef={simRef}
          controlsRef={controlsRef}
        />
      </Canvas>
    </div>
  );
}
