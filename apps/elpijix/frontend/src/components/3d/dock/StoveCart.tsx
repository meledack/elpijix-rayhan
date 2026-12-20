import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { CART_POS, CART_ROT } from "./sim";

const FLAME_VERTEX = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float h = clamp(uv.y, 0.0, 1.0);
    p.x += sin(uTime * 19.0 + p.y * 46.0 + uv.x * 6.2831) * 0.0075 * h;
    p.z += cos(uTime * 17.0 + p.y * 40.0 + uv.x * 6.2831) * 0.0075 * h;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FLAME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  varying vec2 vUv;
  void main() {
    float h = vUv.y;
    float flicker = 0.86 + 0.14 * sin(uTime * 27.0 + vUv.x * 21.0 + h * 9.0);
    float body = smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.58, 1.0, h));
    vec3 deep = vec3(0.03, 0.20, 0.86);
    vec3 cyan = vec3(0.16, 0.72, 1.0);
    vec3 core = vec3(0.84, 0.97, 1.0);
    vec3 col = mix(deep, cyan, smoothstep(0.0, 0.6, h));
    float ridge = 1.0 - abs(vUv.x - 0.5) * 2.0;
    col = mix(col, core, smoothstep(0.4, 0.95, h) * 0.62 + ridge * 0.2);
    float alpha = body * flicker * (0.7 + 0.3 * sin(vUv.x * 6.2831)) * uLevel;
    gl_FragColor = vec4(col * 1.85, alpha);
  }
`;

function glowTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    grad.addColorStop(0, "rgba(125,211,252,0.95)");
    grad.addColorStop(0.32, "rgba(56,189,248,0.55)");
    grad.addColorStop(0.62, "rgba(37,99,235,0.2)");
    grad.addColorStop(1, "rgba(29,78,216,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const OUTER_JETS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  return {
    angle,
    radius: 0.142,
    height: i % 3 === 0 ? 0.15 : 0.118,
    girth: i % 2 === 0 ? 0.034 : 0.029,
    lean: 0.46,
  };
});
const INNER_JETS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 + 0.3;
  return { angle, radius: 0.072, height: 0.092, girth: 0.026, lean: 0.24 };
});

export function StoveCart({ flameOn }: { flameOn: boolean }) {
  const level = useRef(0);
  const flameGroup = useRef<THREE.Group | null>(null);
  const glowMat = useRef<THREE.MeshBasicMaterial | null>(null);
  const light = useRef<THREE.PointLight | null>(null);
  const glowMap = useMemo(() => glowTexture(), []);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uLevel: { value: 0 } }),
    [],
  );
  const flameMaterials = useMemo(
    () =>
      [0, 1].map(
        () =>
          new THREE.ShaderMaterial({
            uniforms,
            vertexShader: FLAME_VERTEX,
            fragmentShader: FLAME_FRAGMENT,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false,
          }),
      ),
    [uniforms],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = flameOn ? 1 : 0;
    level.current += (target - level.current) * Math.min(1, dt * 7.5);
    if (Math.abs(target - level.current) < 0.004) level.current = target;
    const lv = level.current;
    const t = state.clock.elapsedTime;
    const flicker = 0.9 + 0.1 * Math.sin(t * 23.0) + 0.06 * Math.sin(t * 41.0);
    uniforms.uTime.value = t;
    uniforms.uLevel.value = Math.min(1, lv * 1.12);
    if (flameGroup.current) {
      flameGroup.current.visible = lv > 0.01;
      flameGroup.current.scale.set(0.72 + 0.28 * lv, Math.max(0.001, lv * flicker), 0.72 + 0.28 * lv);
    }
    if (glowMat.current) glowMat.current.opacity = lv * (0.62 + 0.12 * Math.sin(t * 17.0));
    if (light.current) light.current.intensity = lv * (5.4 + 1.8 * Math.sin(t * 23.0));
  });

  const wheels: Array<[number, number]> = [
    [0.42, 0.27],
    [-0.42, 0.27],
    [0.42, -0.27],
    [-0.42, -0.27],
  ];
  const legs: Array<[number, number]> = [
    [0.45, 0.29],
    [-0.45, 0.29],
    [0.45, -0.29],
    [-0.45, -0.29],
  ];
  const arms = [0, 1, 2, 3].map((i) => {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    return { angle, x: Math.cos(angle) * 0.32, z: Math.sin(angle) * 0.32, tx: Math.cos(angle) * 0.5, tz: Math.sin(angle) * 0.5 };
  });
  const burnerPorts = Array.from({ length: 20 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2;
    return { x: Math.cos(angle) * 0.178, z: Math.sin(angle) * 0.178, rot: -angle };
  });

  return (
    <group position={CART_POS} rotation={[0, CART_ROT, 0]}>
      {/* Roda kastor */}
      {wheels.map(([x, z], i) => (
        <group key={i} position={[x, 0.07, z]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.046, 24]} />
            <meshStandardMaterial color="#0B1220" roughness={0.9} metalness={0.1} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.032, 0.052, 18]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.062, 0]}>
            <boxGeometry args={[0.034, 0.05, 0.09]} />
            <meshStandardMaterial color="#64748B" metalness={0.8} roughness={0.34} />
          </mesh>
        </group>
      ))}

      {/* Rangka & rak bawah */}
      <RoundedBox args={[0.98, 0.045, 0.68]} radius={0.025} smoothness={2} position={[0, 0.158, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#16222E" metalness={0.72} roughness={0.38} />
      </RoundedBox>
      {legs.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.36, z]} castShadow>
          <cylinderGeometry args={[0.026, 0.03, 0.44, 18]} />
          <meshPhysicalMaterial color="#9FB0C2" metalness={0.9} roughness={0.28} envMapIntensity={1.2} />
        </mesh>
      ))}
      <RoundedBox args={[0.94, 0.03, 0.62]} radius={0.018} smoothness={2} position={[0, 0.265, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1B2836" metalness={0.68} roughness={0.42} />
      </RoundedBox>

      {/* Kotak peralatan di rak bawah */}
      <group position={[-0.2, 0.28, 0.02]}>
        <RoundedBox args={[0.46, 0.19, 0.26]} radius={0.028} smoothness={3} position={[0, 0.095, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#B91C1C" metalness={0.4} roughness={0.34} clearcoat={0.5} clearcoatRoughness={0.25} />
        </RoundedBox>
        <RoundedBox args={[0.47, 0.035, 0.27]} radius={0.014} smoothness={2} position={[0, 0.175, 0]}>
          <meshPhysicalMaterial color="#991B1B" metalness={0.45} roughness={0.32} clearcoat={0.5} />
        </RoundedBox>
        <mesh position={[0, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.075, 0.014, 10, 24, Math.PI]} />
          <meshPhysicalMaterial color="#CBD5E1" metalness={0.92} roughness={0.22} />
        </mesh>
        {[-0.12, 0.12].map((x) => (
          <mesh key={x} position={[x, 0.13, 0.132]}>
            <boxGeometry args={[0.04, 0.045, 0.012]} />
            <meshStandardMaterial color="#FACC15" metalness={0.5} roughness={0.3} emissive="#FACC15" emissiveIntensity={0.25} />
          </mesh>
        ))}
      </group>

      {/* Gulungan selang cadangan di rak bawah */}
      <group position={[0.28, 0.3, 0.03]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, i * 0.034, 0]} rotation={[Math.PI / 2, 0, i * 0.7]}>
            <torusGeometry args={[0.125 - i * 0.008, 0.027, 10, 32]} />
            <meshPhysicalMaterial color="#0C131C" roughness={0.56} metalness={0.08} clearcoat={0.24} clearcoatRoughness={0.45} />
          </mesh>
        ))}
        <mesh position={[0.1, 0.065, -0.07]} rotation={[0.4, 0.3, 0.2]}>
          <cylinderGeometry args={[0.024, 0.026, 0.08, 14]} />
          <meshPhysicalMaterial color="#C8A44D" metalness={0.92} roughness={0.24} />
        </mesh>
      </group>

      {/* Meja troli stainless */}
      <RoundedBox args={[1.0, 0.05, 0.7]} radius={0.02} smoothness={2} position={[0, 0.53, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.4} />
      </RoundedBox>
      <RoundedBox args={[1.12, 0.06, 0.8]} radius={0.028} smoothness={3} position={[0, 0.575, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#C7D2DE" metalness={0.92} roughness={0.26} clearcoat={0.35} clearcoatRoughness={0.22} envMapIntensity={1.25} />
      </RoundedBox>
      <mesh position={[0, 0.6055, 0.398]}>
        <boxGeometry args={[1.06, 0.014, 0.014]} />
        <meshPhysicalMaterial color="#F1F5F9" metalness={0.95} roughness={0.12} envMapIntensity={1.3} />
      </mesh>
      <RoundedBox args={[1.02, 0.014, 0.7]} radius={0.006} smoothness={2} position={[0, 0.612, 0]} receiveShadow>
        <meshStandardMaterial color="#15222C" roughness={0.86} metalness={0.06} />
      </RoundedBox>

      {/* Kompor gas satu tungku */}
      <group position={[0.05, 0.619, 0]}>
        {/* Badan kompor */}
        <RoundedBox args={[0.84, 0.105, 0.6]} radius={0.03} smoothness={3} position={[0, 0.0525, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#101B28" metalness={0.5} roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.24} envMapIntensity={1.05} />
        </RoundedBox>
        <RoundedBox args={[0.8, 0.03, 0.02]} radius={0.009} smoothness={2} position={[0, 0.052, 0.298]} castShadow>
          <meshPhysicalMaterial color="#CBD5E1" metalness={0.93} roughness={0.18} envMapIntensity={1.3} />
        </RoundedBox>
        <RoundedBox args={[0.2, 0.024, 0.01]} radius={0.006} smoothness={2} position={[0, 0.082, 0.302]}>
          <meshPhysicalMaterial color="#D4A44A" metalness={0.9} roughness={0.24} />
        </RoundedBox>

        {/* Kenop kontrol */}
        {[-0.2, 0.2].map((x, i) => (
          <group key={x} position={[x, 0.052, 0.3]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.008]}>
              <cylinderGeometry args={[0.054, 0.056, 0.018, 28]} />
              <meshPhysicalMaterial color="#94A3B8" metalness={0.92} roughness={0.2} envMapIntensity={1.25} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, i * 0.6 - 0.4]} position={[0, 0, 0.036]} castShadow>
              <cylinderGeometry args={[0.04, 0.044, 0.048, 24]} />
              <meshPhysicalMaterial color="#0B1220" metalness={0.4} roughness={0.34} clearcoat={0.55} clearcoatRoughness={0.22} />
            </mesh>
            <mesh position={[-Math.sin(i * 0.6 - 0.4) * 0.02, Math.cos(i * 0.6 - 0.4) * 0.02, 0.062]}>
              <boxGeometry args={[0.008, 0.024, 0.008]} />
              <meshBasicMaterial color="#FDE047" toneMapped={false} />
            </mesh>
          </group>
        ))}

        {/* Piring tetes & pembakar */}
        <mesh position={[0, 0.114, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.335, 0.35, 0.018, 56]} />
          <meshPhysicalMaterial color="#C7D2DE" metalness={0.95} roughness={0.18} clearcoat={0.3} envMapIntensity={1.35} />
        </mesh>
        <mesh position={[0, 0.128, 0]}>
          <torusGeometry args={[0.332, 0.008, 10, 56]} />
          <meshPhysicalMaterial color="#E2E8F0" metalness={0.96} roughness={0.12} envMapIntensity={1.4} />
        </mesh>
        <mesh position={[0, 0.144, 0]} castShadow>
          <cylinderGeometry args={[0.19, 0.215, 0.044, 48]} />
          <meshStandardMaterial color="#1F2937" metalness={0.72} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.178, 0]} castShadow>
          <cylinderGeometry args={[0.155, 0.18, 0.03, 44]} />
          <meshStandardMaterial color="#0B1220" metalness={0.6} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.194, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.105, 0.01, 10, 48]} />
          <meshPhysicalMaterial color="#C8A44D" metalness={0.93} roughness={0.24} envMapIntensity={1.25} />
        </mesh>
        {burnerPorts.map((port, i) => (
          <mesh key={i} position={[port.x, 0.164, port.z]} rotation={[0, port.rot, 0]}>
            <boxGeometry args={[0.012, 0.014, 0.02]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
          </mesh>
        ))}

        {/* Rangka panci besi tuang */}
        <mesh position={[0, 0.216, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.262, 0.021, 12, 64]} />
          <meshStandardMaterial color="#111827" metalness={0.62} roughness={0.48} />
        </mesh>
        {arms.map((arm, i) => (
          <group key={i}>
            <mesh position={[arm.x, 0.22, arm.z]} rotation={[0, -arm.angle, 0]} castShadow>
              <boxGeometry args={[0.4, 0.026, 0.05]} />
              <meshStandardMaterial color="#111827" metalness={0.62} roughness={0.46} />
            </mesh>
            <mesh position={[arm.tx, 0.238, arm.tz]} rotation={[0, -arm.angle, 0]} castShadow>
              <boxGeometry args={[0.052, 0.044, 0.044]} />
              <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.44} />
            </mesh>
          </group>
        ))}

        {/* Katup masuk selang di sisi kiri */}
        <mesh position={[-0.45, 0.052, -0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.036, 0.04, 0.07, 20]} />
          <meshPhysicalMaterial color="#C8A44D" metalness={0.93} roughness={0.24} envMapIntensity={1.25} />
        </mesh>

        {/* Api biru */}
        <group position={[0, 0.189, 0]}>
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.82, 0.82]} />
            <meshBasicMaterial
              ref={glowMat}
              map={glowMap}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <group ref={flameGroup} visible={false}>
            {OUTER_JETS.map((jet, i) => (
              <group key={`o-${i}`} position={[Math.cos(jet.angle) * jet.radius, 0, Math.sin(jet.angle) * jet.radius]} rotation={[0, -jet.angle, 0]}>
                <mesh position={[0, jet.height / 2, 0]} rotation={[0, 0, -jet.lean]} material={flameMaterials[0]}>
                  <coneGeometry args={[jet.girth, jet.height, 10, 4, true]} />
                </mesh>
              </group>
            ))}
            {INNER_JETS.map((jet, i) => (
              <mesh
                key={`i-${i}`}
                position={[Math.cos(jet.angle) * jet.radius, jet.height / 2, Math.sin(jet.angle) * jet.radius]}
                rotation={[0, -jet.angle, -jet.lean]}
                material={flameMaterials[1]}
              >
                <coneGeometry args={[jet.girth, jet.height, 10, 4, true]} />
              </mesh>
            ))}
          </group>
          <pointLight ref={light} position={[0, 0.16, 0]} color="#38BDF8" intensity={0} distance={4.2} decay={2} />
        </group>
      </group>
    </group>
  );
}
