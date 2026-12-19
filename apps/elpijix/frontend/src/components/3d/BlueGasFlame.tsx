import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

function Spark({ index }: { index: number }) {
  const ref = useRef<THREE.Mesh | null>(null);
  const phase = (index * 0.618) % 1;
  const speed = 0.35 + (index % 7) * 0.04;
  const radius = 0.025 + (index % 5) * 0.008;
  useFrame((state) => {
    if (!ref.current) return;
    const time = state.clock.elapsedTime;
    const progress = (time * speed + phase) % 1;
    const angle = index * 2.399 + time * (index % 3 + 1);
    ref.current.position.set(Math.cos(angle) * radius * (1 - progress), 0.15 + progress * 0.48, Math.sin(angle) * radius * (1 - progress));
    const scale = 0.012 * (1 - progress);
    ref.current.scale.setScalar(Math.max(0.001, scale));
  });
  return <mesh ref={ref}><sphereGeometry args={[1, 6, 6]} /><meshBasicMaterial color={index % 3 ? "#38BDF8" : "#FFFFFF"} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>;
}

export function BlueGasFlame({ position = [0, 0, 0] as [number, number, number] }: { position?: [number, number, number] }) {
  const shader = useRef<THREE.ShaderMaterial | null>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 }, colorA: { value: new THREE.Color("#0047AB") }, colorB: { value: new THREE.Color("#38BDF8") } }), []);
  useFrame((state) => {
    if (!shader.current) return;
    const timeUniform = shader.current.uniforms.time;
    if (timeUniform) timeUniform.value = state.clock.elapsedTime;
  });
  return <group position={position}>
    <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.17, 0.2, 0.12, 48]} />
      <meshPhysicalMaterial color="#1E293B" metalness={0.9} roughness={0.32} clearcoat={0.35} clearcoatRoughness={0.4} envMapIntensity={1.15} />
    </mesh>
    <mesh position={[0, 0.125, 0]} castShadow>
      <cylinderGeometry args={[0.12, 0.145, 0.025, 40]} />
      <meshPhysicalMaterial color="#334155" metalness={0.82} roughness={0.38} />
    </mesh>
    <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
      <torusGeometry args={[0.16, 0.014, 16, 64]} />
      <meshPhysicalMaterial color="#D4A44A" metalness={0.9} roughness={0.2} envMapIntensity={1.1} />
    </mesh>
    <mesh position={[0, 0.15 + 0.48 / 2, 0]} renderOrder={2}><coneGeometry args={[0.112, 0.48, 32, 1, true]} /><shaderMaterial ref={shader} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} vertexShader={`varying vec2 vUv; uniform float time; void main(){ vUv=uv; vec3 p=position; p.x += sin(time*8.0 + p.y*12.0)*.008; p.z += cos(time*7.0 + p.y*10.0)*.008; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`} fragmentShader={`varying vec2 vUv; uniform float time; uniform vec3 colorA; uniform vec3 colorB; void main(){ float flicker=.82+.18*sin(time*13.0+vUv.y*8.0); float turb=.5*sin(vUv.x*9.0+time*5.0)+.3*sin(vUv.y*11.0-time*4.0)+.2*sin((vUv.x+vUv.y)*7.0+time*6.0); float core=smoothstep(.58,1.0,vUv.y); float edge=smoothstep(.0,.16,vUv.y)*(1.0-smoothstep(.84,1.0,vUv.x)); vec3 color=mix(colorA,colorB,vUv.y); color=mix(color,vec3(0.88,0.96,1.0),core*.75); float alpha=(1.0-vUv.y*.28)*flicker*(.72+.28*sin(vUv.x*14.0+time*4.0))*(.85+.15*turb); gl_FragColor=vec4(color,alpha); }`} /></mesh>
    <mesh position={[0, 0.15 + 0.3 / 2, 0]}><coneGeometry args={[0.05, 0.3, 24, 1, true]} /><meshBasicMaterial color="#E0F2FE" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
    {Array.from({ length: 60 }, (_, index) => <Spark key={index} index={index} />)}
  </group>;
}
