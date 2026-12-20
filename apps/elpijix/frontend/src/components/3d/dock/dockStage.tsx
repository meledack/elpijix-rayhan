import { ContactShadows, Environment, Lightformer, RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { DockVariantConfig } from "../dockConfig";
import { brandStripTexture, deckTexture, floorTexture, hazardTexture, wallTexture } from "./dockTextures";
import { drawScaleScreen, SCREEN_H, SCREEN_W } from "./scaleScreen";
import { deckCompression, type SimState } from "./sim";

const CAMERA_TARGET = new THREE.Vector3(0.1, 1.18, 0);
const CAMERA_DIR = new THREE.Vector3(0.18, 0.34, 1).normalize();

export function CameraRig({ controlsRef }: { controlsRef: MutableRefObject<OrbitControlsImpl | null> }) {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
    const distance = Math.max(7.3, 10.1 / aspect);
    camera.position.copy(CAMERA_TARGET).addScaledVector(CAMERA_DIR, distance);
    camera.lookAt(CAMERA_TARGET);
    const controls = controlsRef.current;
    if (controls) controls.update();
  }, [camera, size.width, size.height, controlsRef]);
  return null;
}

export function StageLights() {
  return (
    <>
      <ambientLight intensity={0.34} />
      <hemisphereLight args={["#CFF3FF", "#07161A", 0.42]} />
      <directionalLight
        castShadow
        position={[4.6, 8.4, 5.6]}
        intensity={2.05}
        color="#FFF7ED"
        shadow-mapSize={[1536, 1536]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-near={0.5}
        shadow-camera-far={26}
        shadow-camera-left={-5.4}
        shadow-camera-right={5.4}
        shadow-camera-top={5.4}
        shadow-camera-bottom={-5.4}
      />
      <directionalLight position={[-5.6, 4.2, 2.6]} intensity={0.75} color="#7DD3FC" />
      <directionalLight position={[1.4, 3.8, -5]} intensity={1.05} color="#A7F3D0" />
      <spotLight position={[0.4, 6.6, 2.8]} angle={0.66} penumbra={0.92} intensity={26} distance={16} decay={2} color="#F0FDFA" />
      <Suspense fallback={null}>
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={3.2} position={[0, 7, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[11, 11, 1]} color="#F8FAFC" />
          <Lightformer form="rect" intensity={2.6} position={[5.5, 4, 5]} rotation={[0, -Math.PI / 4, 0]} scale={[6, 5, 1]} color="#FFF7ED" />
          <Lightformer form="rect" intensity={1.9} position={[-6, 3.5, 3]} rotation={[0, Math.PI / 3, 0]} scale={[5, 5, 1]} color="#BAE6FD" />
          <Lightformer form="rect" intensity={2.2} position={[0, 4, -7]} rotation={[0, 0, 0]} scale={[11, 4, 1]} color="#A7F3D0" />
          <Lightformer form="ring" intensity={2.4} position={[3.5, 5.5, 2]} scale={2.2} color="#FDE68A" />
          <Lightformer form="rect" intensity={0.9} position={[0, -2, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[12, 12, 1]} color="#0B2A2F" />
        </Environment>
      </Suspense>
      <ContactShadows position={[0, 0.014, 0]} opacity={0.56} scale={13} blur={2.3} far={4.4} resolution={512} color="#01080B" />
    </>
  );
}

export function Showroom() {
  const floor = useMemo(() => floorTexture(), []);
  const wall = useMemo(() => wallTexture(), []);
  return (
    <group>
      {/* Bidang gelap luas agar tepi panggung tidak terlihat kosong */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[19, 64]} />
        <meshStandardMaterial color="#041017" roughness={0.96} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.045, 0]} receiveShadow>
        <cylinderGeometry args={[5.85, 5.95, 0.09, 96]} />
        <meshStandardMaterial color="#091820" roughness={0.9} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.85, 96]} />
        <meshStandardMaterial map={floor} roughness={0.74} metalness={0.22} envMapIntensity={0.55} />
      </mesh>
      <mesh position={[0, 2.6, -3.62]}>
        <planeGeometry args={[44, 9.4]} />
        <meshStandardMaterial color="#05131A" roughness={0.95} metalness={0.05} />
      </mesh>
      <mesh position={[0, 1.9, -3.39]}>
        <boxGeometry args={[9.56, 3.8, 0.12]} />
        <meshStandardMaterial color="#081A20" roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.9, -3.325]} receiveShadow>
        <planeGeometry args={[9.5, 3.76]} />
        <meshStandardMaterial map={wall} roughness={0.82} metalness={0.08} emissive="#ffffff" emissiveMap={wall} emissiveIntensity={0.32} />
      </mesh>
    </group>
  );
}

export function PlatformBase() {
  const hazard = useMemo(() => hazardTexture(7), []);
  const strip = useMemo(() => brandStripTexture(), []);
  const feet: Array<[number, number]> = [
    [1.1, 1.1],
    [-1.1, 1.1],
    [-1.1, -1.1],
    [1.1, -1.1],
  ];
  const bolts = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [Math.cos(angle) * 1.49, Math.sin(angle) * 1.49] as const;
  });
  const cells = Array.from({ length: 4 }, (_, i) => {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    return { x: Math.cos(angle) * 1.33, z: Math.sin(angle) * 1.33, rot: -angle };
  });
  return (
    <group>
      {feet.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.14, 0.16, 0.07, 24]} />
            <meshStandardMaterial color="#0B1220" roughness={0.82} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.076, 0]}>
            <cylinderGeometry args={[0.095, 0.11, 0.022, 20]} />
            <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.3} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 0.21, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.58, 1.72, 0.3, 96]} />
        <meshPhysicalMaterial color="#1B2836" metalness={0.72} roughness={0.36} clearcoat={0.25} clearcoatRoughness={0.4} envMapIntensity={1.0} />
      </mesh>
      <mesh position={[0, 0.2075, 0]}>
        <cylinderGeometry args={[1.648, 1.693, 0.105, 96, 1, true]} />
        <meshStandardMaterial map={hazard} roughness={0.56} metalness={0.2} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.58, 0.024, 12, 96]} />
        <meshPhysicalMaterial color="#94A3B8" metalness={0.88} roughness={0.26} envMapIntensity={1.15} />
      </mesh>
      <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.72, 0.02, 10, 96]} />
        <meshPhysicalMaterial color="#334155" metalness={0.7} roughness={0.34} />
      </mesh>
      {bolts.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.367, z]} castShadow>
          <cylinderGeometry args={[0.026, 0.026, 0.024, 6]} />
          <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}

      {cells.map((cell, i) => (
        <group key={i} position={[cell.x, 0.372, cell.z]} rotation={[0, cell.rot, 0]}>
          <RoundedBox args={[0.24, 0.062, 0.16]} radius={0.02} smoothness={2}>
            <meshStandardMaterial color="#3B4A5A" metalness={0.75} roughness={0.36} />
          </RoundedBox>
        </group>
      ))}

      <mesh position={[0, 0.318, 0]}>
        <cylinderGeometry args={[1.607, 1.614, 0.088, 48, 1, true, -0.3, 0.6]} />
        <meshBasicMaterial map={strip} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function DeflectingDeck({ simRef, children }: { simRef: MutableRefObject<SimState>; children: ReactNode }) {
  const group = useRef<THREE.Group | null>(null);
  const ledMat = useRef<THREE.MeshStandardMaterial | null>(null);
  const deckMap = useMemo(() => deckTexture(), []);
  const profile = useMemo(
    () =>
      [
        [0, 0.4],
        [1.6, 0.4],
        [1.665, 0.418],
        [1.7, 0.452],
        [1.715, 0.488],
        [1.7, 0.508],
        [1.668, 0.52],
        [1.52, 0.523],
        [0, 0.523],
      ].map(([x, y]) => new THREE.Vector2(x ?? 0, y ?? 0)),
    [],
  );
  const flangeBolts = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    return [Math.cos(angle) * 1.585, Math.sin(angle) * 1.585] as const;
  });

  useFrame((state) => {
    const compression = deckCompression(simRef.current);
    if (group.current) group.current.position.y = compression;
    if (ledMat.current) {
      const t = state.clock.elapsedTime;
      ledMat.current.emissiveIntensity = 1.2 + 0.5 * Math.sin(t * 2.2) + Math.min(1.1, Math.abs(compression) * 70);
    }
  });

  return (
    <group ref={group}>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profile, 96]} />
        <meshPhysicalMaterial color="#C9D3DE" metalness={0.94} roughness={0.2} clearcoat={0.35} clearcoatRoughness={0.2} envMapIntensity={1.3} />
      </mesh>

      {/* Karet anti-selip + peta zona timbang */}
      <mesh position={[0, 0.531, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.47, 1.48, 0.016, 96]} />
        <meshStandardMaterial color="#16232D" roughness={0.88} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.5405, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.47, 96]} />
        <meshStandardMaterial map={deckMap} roughness={0.82} metalness={0.08} envMapIntensity={0.45} />
      </mesh>

      {/* Cincin LED indikator & aksen krom */}
      <mesh position={[0, 0.535, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.525, 0.013, 12, 96]} />
        <meshStandardMaterial ref={ledMat} color="#22C55E" emissive="#22C55E" emissiveIntensity={1.6} roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.524, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.6, 0.008, 10, 96]} />
        <meshPhysicalMaterial color="#E2E8F0" metalness={0.95} roughness={0.14} envMapIntensity={1.35} />
      </mesh>
      {flangeBolts.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.524, z]} castShadow>
          <cylinderGeometry args={[0.021, 0.021, 0.012, 6]} />
          <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      {children}
    </group>
  );
}

const COLUMN_POS: [number, number, number] = [-2.2, 0, -1.02];
const HEAD_SCREWS: Array<[number, number]> = [
  [-0.55, -0.33],
  [0.55, -0.33],
  [-0.55, 0.33],
  [0.55, 0.33],
];
const HEAD_LEDS: Array<[string, number]> = [
  ["#34D399", -0.44],
  ["#38BDF8", -0.34],
  ["#F59E0B", -0.24],
];
const BASE_BOLTS: Array<[number, number]> = [
  [-0.27, -0.2],
  [0.27, -0.2],
  [-0.27, 0.2],
  [0.27, 0.2],
];

export function IndicatorColumn({
  variant,
  simRef,
  weighing,
  xRay,
}: {
  variant: DockVariantConfig;
  simRef: MutableRefObject<SimState>;
  weighing: boolean;
  xRay: boolean;
}) {
  const { canvas, texture } = useMemo(() => {
    const element = document.createElement("canvas");
    element.width = SCREEN_W;
    element.height = SCREEN_H;
    const map = new THREE.CanvasTexture(element);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { canvas: element, texture: map };
  }, []);
  const hazard = useMemo(() => hazardTexture(2), []);
  useEffect(() => () => texture.dispose(), [texture]);

  const last = useRef<{ key: string; weight: number; weighing: boolean; xray: boolean } | null>(null);
  useEffect(() => {
    last.current = null;
  }, [variant.key, variant.weight, weighing, xRay]);

  useFrame(() => {
    const weight = Math.round(simRef.current.weight * 100) / 100;
    const prev = last.current;
    if (prev && prev.key === variant.key && prev.weight === weight && prev.weighing === weighing && prev.xray === xRay) return;
    const ctx = canvas.getContext("2d");
    if (ctx) drawScaleScreen(ctx, { weight, target: variant.weight, variant, weighing, xRay });
    texture.needsUpdate = true;
    last.current = { key: variant.key, weight, weighing, xray: xRay };
  });

  return (
    <group position={COLUMN_POS} rotation={[0, 0.46, 0]}>
      <RoundedBox args={[0.7, 0.08, 0.56]} radius={0.03} smoothness={3} position={[0, 0.04, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.4} />
      </RoundedBox>
      {BASE_BOLTS.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.088, z]}>
          <cylinderGeometry args={[0.026, 0.026, 0.024, 6]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}

      <mesh position={[0, 1.06, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.06, 1.98, 28]} />
        <meshPhysicalMaterial color="#C7D2DE" metalness={0.92} roughness={0.24} envMapIntensity={1.25} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.085, 0.095, 0.08, 24]} />
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.061, 0.061, 0.11, 28, 1, true]} />
        <meshStandardMaterial map={hazard} roughness={0.55} metalness={0.2} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.062, 0.062, 0.03, 24]} />
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.38} />
      </mesh>

      <group position={[0, 2.3, 0.05]} rotation={[-0.14, 0, 0]}>
        <RoundedBox args={[1.26, 0.76, 0.2]} radius={0.075} smoothness={4} castShadow receiveShadow>
          <meshPhysicalMaterial color="#0B1420" metalness={0.55} roughness={0.32} clearcoat={0.35} clearcoatRoughness={0.3} envMapIntensity={1.05} />
        </RoundedBox>
        <mesh position={[0, 0, 0.102]}>
          <planeGeometry args={[1.06, 0.62]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.4, 0.1]} rotation={[0.36, 0, 0]} castShadow>
          <boxGeometry args={[1.3, 0.035, 0.2]} />
          <meshStandardMaterial color="#111C2A" metalness={0.6} roughness={0.35} />
        </mesh>
        {HEAD_SCREWS.map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0.102]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.012, 12]} />
            <meshStandardMaterial color="#64748B" metalness={0.85} roughness={0.3} />
          </mesh>
        ))}
        {HEAD_LEDS.map(([color, x], i) => (
          <mesh key={i} position={[x, -0.4, 0.075]}>
            <sphereGeometry args={[0.016, 12, 12]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
          </mesh>
        ))}
        <RoundedBox args={[0.26, 0.24, 0.24]} radius={0.04} smoothness={3} position={[0, -0.02, -0.18]}>
          <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.4} />
        </RoundedBox>
        <mesh position={[0.5, 0.52, -0.06]} rotation={[0, 0, -0.12]}>
          <cylinderGeometry args={[0.013, 0.016, 0.34, 12]} />
          <meshStandardMaterial color="#0F172A" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0.478, 0.7, -0.06]}>
          <sphereGeometry args={[0.03, 16, 16]} />
          <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.2} />
        </mesh>
      </group>
    </group>
  );
}
