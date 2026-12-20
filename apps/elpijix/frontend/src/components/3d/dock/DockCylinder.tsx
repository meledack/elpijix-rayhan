import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { DockVariantConfig } from "../dockConfig";
import { gaugeTexture, stockBadgeTexture } from "./dockTextures";
import { labelTexture } from "./labelTexture";
import { DECK_TOP, cartWorld, regulatorX, type SimState } from "./sim";

const BRASS = "#C8A44D";

function XRayBubbles({ bottom, height, radius }: { bottom: number; height: number; radius: number }) {
  const refs = useRef<Array<THREE.Mesh | null>>([]);
  const seeds = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: Math.cos(i * 2.4) * radius * (0.25 + ((i * 37) % 55) / 100),
        z: Math.sin(i * 2.4) * radius * (0.25 + ((i * 53) % 55) / 100),
        phase: (i * 0.618) % 1,
        speed: 0.24 + (i % 5) * 0.06,
        size: 0.018 + (i % 4) * 0.01,
        color: i % 3 === 0 ? "#ECFDF5" : "#86EFAC",
      })),
    [radius],
  );
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    seeds.forEach((seed, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      const p = (t * seed.speed + seed.phase) % 1;
      mesh.position.set(seed.x * (1 - p * 0.4), bottom + p * Math.max(0.08, height), seed.z * (1 - p * 0.4));
      mesh.scale.setScalar(seed.size * (0.7 + 0.55 * Math.sin(p * Math.PI)));
    });
  });
  return (
    <>
      {seeds.map((seed, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          renderOrder={4}
        >
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial color={seed.color} transparent opacity={0.55} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

function XRayInner({ variant }: { variant: DockVariantConfig }) {
  const h = variant.height;
  const r = variant.radius;
  const bottom = 0.17;
  const top = h * 0.83;
  const span = top - bottom;
  const fill = Math.max(0.06, Math.min(0.98, variant.stockPercent / 100));
  const liquidHeight = Math.max(0.05, span * fill);
  const liquidRadius = r * 0.84;
  const ticks = [0.2, 0.4, 0.6, 0.8, 1];
  const badge = useMemo(() => stockBadgeTexture(variant), [variant]);
  return (
    <group>
      <mesh position={[0, bottom + liquidHeight / 2, 0]} renderOrder={1}>
        <cylinderGeometry args={[liquidRadius, liquidRadius, liquidHeight, 48, 1, true]} />
        <meshPhysicalMaterial
          color="#22C55E"
          emissive="#16A34A"
          emissiveIntensity={0.55}
          transparent
          opacity={0.5}
          roughness={0.12}
          metalness={0}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, bottom + liquidHeight + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[liquidRadius, 48]} />
        <meshBasicMaterial color="#86EFAC" transparent opacity={0.7} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, bottom - 0.003, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={1}>
        <circleGeometry args={[liquidRadius, 48]} />
        <meshBasicMaterial color="#15803D" transparent opacity={0.5} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {ticks.map((tick, index) => (
        <mesh key={tick} position={[0, bottom + span * tick, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={3}>
          <torusGeometry args={[r * 0.86, 0.006, 8, 64]} />
          <meshBasicMaterial
            color={index === ticks.length - 1 ? "#FDE047" : "#BBF7D0"}
            transparent
            opacity={index === ticks.length - 1 ? 0.55 : 0.34}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      <XRayBubbles bottom={bottom} height={liquidHeight} radius={liquidRadius} />
      <sprite
        position={[r * 0.2, Math.min(top - 0.06, bottom + liquidHeight + 0.17), r * 0.62]}
        scale={[0.68, 0.22, 1]}
        renderOrder={6}
      >
        <spriteMaterial map={badge} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

export function DetailedCylinder({
  variant,
  xRay = false,
  withRegulator = true,
}: {
  variant: DockVariantConfig;
  xRay?: boolean;
  withRegulator?: boolean;
}) {
  const h = variant.height;
  const r = variant.radius;
  const collarR = r * 0.52;
  const collarH = 0.3;
  const collarY = h + 0.105;
  const labelH = variant.labelHeight;
  const labelTheta = (4 * labelH) / r;
  const labelCenterY = 0.25 + labelH / 2;
  const regX = regulatorX(variant);
  const gauge = useMemo(() => gaugeTexture(), []);
  const labelTex = useMemo(() => labelTexture(variant), [variant]);

  const profile = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0, 0.1),
      new THREE.Vector2(r * 0.55, 0.105),
      new THREE.Vector2(r * 0.86, 0.15),
      new THREE.Vector2(r * 0.985, 0.23),
      new THREE.Vector2(r, 0.32),
      new THREE.Vector2(r, h * 0.8),
      new THREE.Vector2(r * 0.985, h * 0.855),
      new THREE.Vector2(r * 0.91, h * 0.9),
      new THREE.Vector2(r * 0.78, h * 0.94),
      new THREE.Vector2(r * 0.58, h * 0.975),
      new THREE.Vector2(r * 0.42, h * 0.995),
      new THREE.Vector2(0, h),
    ];
    return pts;
  }, [h, r]);

  const collarArc = (Math.PI * 2) / 3 - 0.46;
  const secondaryProps = {
    color: variant.bodyDeep,
    metalness: 0.58,
    roughness: 0.32,
    clearcoat: 0.4,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.1,
  } as const;

  return (
    <group>
      {/* Cincin kaki tabung */}
      <mesh position={[0, 0.065, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r * 0.86, r * 0.9, 0.13, 64, 1, true]} />
        <meshPhysicalMaterial {...secondaryProps} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[r * 0.9, 0.02, 12, 64]} />
        <meshPhysicalMaterial color="#64748B" metalness={0.86} roughness={0.32} envMapIntensity={1.1} />
      </mesh>
      <mesh position={[0, 0.132, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r * 0.86, 0.014, 10, 64]} />
        <meshPhysicalMaterial color={variant.bodyDeep} metalness={0.6} roughness={0.34} />
      </mesh>

      {/* Badan tabung */}
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profile, 96]} />
        {xRay ? (
          <meshPhysicalMaterial
            key="body-xray"
            color={variant.rimColor}
            metalness={0.1}
            roughness={0.1}
            transparent
            opacity={0.16}
            clearcoat={1}
            clearcoatRoughness={0.06}
            envMapIntensity={1.35}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        ) : (
          <meshPhysicalMaterial
            key="body-solid"
            color={variant.bodyColor}
            metalness={0.36}
            roughness={0.3}
            clearcoat={0.66}
            clearcoatRoughness={0.2}
            envMapIntensity={1.15}
          />
        )}
      </mesh>

      {/* Sambungan las & label */}
      <mesh position={[0, h * 0.795, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r + 0.002, 0.007, 8, 96]} />
        <meshPhysicalMaterial color={variant.bodyDeep} metalness={0.65} roughness={0.32} transparent={xRay} opacity={xRay ? 0.25 : 1} depthWrite={!xRay} />
      </mesh>
      <mesh position={[0, labelCenterY, 0]} renderOrder={xRay ? 2 : 0}>
        <cylinderGeometry args={[r + 0.006, r + 0.006, labelH, 72, 1, true, -labelTheta / 2, labelTheta]} />
        {xRay ? (
          <meshBasicMaterial key="label-xray" map={labelTex} transparent opacity={0.24} depthWrite={false} toneMapped={false} />
        ) : (
          <meshStandardMaterial key="label-solid" map={labelTex} roughness={0.46} metalness={0.06} envMapIntensity={0.85} />
        )}
      </mesh>
      <mesh position={[0, h * 0.855, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r * 0.972, 0.007, 8, 96]} />
        <meshPhysicalMaterial color={variant.bodyDeep} metalness={0.6} roughness={0.32} transparent={xRay} opacity={xRay ? 0.25 : 1} depthWrite={!xRay} />
      </mesh>

      {/* Kerah pelindung tiga bilah */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, collarY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[collarR, collarR, collarH, 20, 1, true, i * ((Math.PI * 2) / 3) + 0.23, collarArc]} />
          <meshPhysicalMaterial {...secondaryProps} side={THREE.DoubleSide} transparent={xRay} opacity={xRay ? 0.22 : 1} depthWrite={!xRay} />
        </mesh>
      ))}
      <mesh position={[0, collarY + collarH / 2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[collarR, 0.022, 12, 64]} />
        <meshPhysicalMaterial
          color="#94A3B8"
          metalness={0.88}
          roughness={0.26}
          envMapIntensity={1.15}
          transparent={xRay}
          opacity={xRay ? 0.3 : 1}
          depthWrite={!xRay}
        />
      </mesh>

      {/* Katup & roda tangan */}
      <mesh position={[0, h + 0.025, 0]} castShadow>
        <cylinderGeometry args={[r * 0.165, r * 0.185, 0.07, 6]} />
        <meshPhysicalMaterial color="#B08D3F" metalness={0.92} roughness={0.26} envMapIntensity={1.15} />
      </mesh>
      <mesh position={[0, h + 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.062, 0.17, 24]} />
        <meshPhysicalMaterial color={BRASS} metalness={0.94} roughness={0.22} envMapIntensity={1.2} />
      </mesh>
      <mesh position={[0, h + 0.19, 0]} castShadow>
        <cylinderGeometry args={[0.078, 0.07, 0.055, 24]} />
        <meshPhysicalMaterial color="#9A7A35" metalness={0.92} roughness={0.3} />
      </mesh>
      <group position={[0, h + 0.245, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.102, 0.022, 14, 40]} />
          <meshPhysicalMaterial color="#111827" metalness={0.35} roughness={0.36} clearcoat={0.4} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.19, 0.022, 0.03]} />
          <meshPhysicalMaterial color="#111827" metalness={0.35} roughness={0.36} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[0.19, 0.022, 0.03]} />
          <meshPhysicalMaterial color="#111827" metalness={0.35} roughness={0.36} />
        </mesh>
        <mesh castShadow>
          <cylinderGeometry args={[0.036, 0.04, 0.04, 20]} />
          <meshPhysicalMaterial color="#374151" metalness={0.6} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.022, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.008, 16]} />
          <meshBasicMaterial color={variant.rimColor} toneMapped={false} />
        </mesh>
      </group>

      {/* Regulator + manometer */}
      {withRegulator ? (
        <>
          <mesh position={[(collarR + regX) / 2 + 0.01, h + 0.12, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.046, 0.05, Math.max(0.08, regX - collarR + 0.02), 20]} />
            <meshPhysicalMaterial color={BRASS} metalness={0.93} roughness={0.24} envMapIntensity={1.2} />
          </mesh>
          <mesh position={[regX, h + 0.12, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.105, 0.105, 0.2, 36]} />
            <meshPhysicalMaterial color="#C9D2DC" metalness={0.88} roughness={0.28} clearcoat={0.3} envMapIntensity={1.2} />
          </mesh>
          <mesh position={[regX + 0.115, h + 0.12, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.045, 32]} />
            <meshPhysicalMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[regX, h + 0.135, 0.103]}>
            <circleGeometry args={[0.088, 40]} />
            <meshBasicMaterial map={gauge} toneMapped={false} />
          </mesh>
          <mesh position={[regX, h + 0.135, 0.104]}>
            <torusGeometry args={[0.09, 0.014, 12, 40]} />
            <meshPhysicalMaterial color="#94A3B8" metalness={0.9} roughness={0.24} />
          </mesh>
          <mesh position={[regX, h + 0.135, 0.108]}>
            <circleGeometry args={[0.078, 32]} />
            <meshPhysicalMaterial color="#E0F2FE" transparent opacity={0.22} roughness={0.04} metalness={0} clearcoat={1} depthWrite={false} />
          </mesh>
          <mesh position={[regX, h + 0.005, 0]} castShadow>
            <cylinderGeometry args={[0.052, 0.058, 0.07, 24]} />
            <meshPhysicalMaterial color="#B91C1C" metalness={0.35} roughness={0.32} clearcoat={0.4} />
          </mesh>
          <mesh position={[regX, h + 0.043, 0]}>
            <cylinderGeometry args={[0.028, 0.034, 0.03, 16]} />
            <meshPhysicalMaterial color="#7F1D1D" metalness={0.4} roughness={0.34} />
          </mesh>
          <mesh position={[regX, h + 0.025, 0.06]} castShadow>
            <cylinderGeometry args={[0.032, 0.034, 0.09, 18]} />
            <meshPhysicalMaterial color="#64748B" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[regX, h - 0.028, 0.06]}>
            <sphereGeometry args={[0.042, 16, 16]} />
            <meshPhysicalMaterial color={BRASS} metalness={0.9} roughness={0.26} />
          </mesh>
        </>
      ) : null}

      {xRay ? <XRayInner variant={variant} /> : null}
    </group>
  );
}

/** Slot tabung di atas dek: animasi pop saat varian berganti + ikut tertekan oleh beban. */
export function CylinderSlot({
  variant,
  xRay,
}: {
  variant: DockVariantConfig;
  xRay: boolean;
}) {
  const group = useRef<THREE.Group | null>(null);
  const age = useRef(0);
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    age.current = Math.min(1, age.current + delta / 0.46);
    const p = age.current;
    const eased = 1 - Math.pow(1 - p, 3);
    g.scale.setScalar(0.92 + 0.08 * eased + Math.sin(p * Math.PI) * 0.014);
  });
  return (
    <group ref={group} position={[0, DECK_TOP, 0]}>
      <DetailedCylinder variant={variant} xRay={xRay} withRegulator />
    </group>
  );
}

/** Selang regulator ke kompor. */
export function Hose({ variant }: { variant: DockVariantConfig }) {
  const geometry = useMemo(() => {
    const h = variant.height;
    const startX = regulatorX(variant);
    const start = new THREE.Vector3(startX, DECK_TOP + h - 0.03, 0.06);
    const end = cartWorld(-0.5, 0.7, -0.02);
    const points = [
      start,
      new THREE.Vector3(start.x + 0.26, start.y - 0.16, start.z + 0.26),
      new THREE.Vector3(1.02, DECK_TOP + 0.036, 0.66),
      new THREE.Vector3(1.48, 0.56, 0.98),
      new THREE.Vector3(1.84, 0.13, 1.03),
      new THREE.Vector3(2.04, 0.1, 0.82),
      new THREE.Vector3(end.x - 0.14, end.y - 0.2, end.z + 0.08),
      end,
    ];
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.5);
    return new THREE.TubeGeometry(curve, 140, 0.028, 12, false);
  }, [variant]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshPhysicalMaterial color="#0C131C" roughness={0.58} metalness={0.06} clearcoat={0.22} clearcoatRoughness={0.5} envMapIntensity={0.7} />
    </mesh>
  );
}
