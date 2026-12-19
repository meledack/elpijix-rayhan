import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";

/** Liquid column occupies the barrel band between the base ring and the shoulder. */
const LIQUID_BOTTOM_Y = 0.36;
const LIQUID_TOP_Y = 1.46;
const LIQUID_SPAN_Y = LIQUID_TOP_Y - LIQUID_BOTTOM_Y;

interface MaterialSnapshot {
  material: THREE.Material;
  transparent: boolean;
  opacity: number;
  roughness: number;
}

export function XRayStockOverlay({ object, stockPercent }: { object: THREE.Object3D | null; stockPercent: number }) {
  useLayoutEffect(() => {
    if (!object) return undefined;
    const snapshots: MaterialSnapshot[] = [];
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
          snapshots.push({
            material,
            transparent: material.transparent,
            opacity: material.opacity,
            roughness: material.roughness,
          });
          material.transparent = true;
          material.opacity = 0.26;
          material.roughness = 0.15;
          material.needsUpdate = true;
        }
      }
    });
    return () => {
      for (const snapshot of snapshots) {
        const material = snapshot.material as THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
        material.transparent = snapshot.transparent;
        material.opacity = snapshot.opacity;
        material.roughness = snapshot.roughness;
        material.needsUpdate = true;
      }
    };
  }, [object]);

  // Body radius of the (normalised) cylinder, so the liquid hugs the barrel wall.
  const normRadius = useMemo(() => {
    if (!object) return 0.41;
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return 0.41;
    return Math.max(0.05, (box.max.x - box.min.x) / 2);
  }, [object]);

  const fill = Math.max(0.08, Math.min(1, stockPercent / 100));
  const liquidHeight = Math.max(0.01, LIQUID_SPAN_Y * fill);
  const liquidRadius = normRadius * 0.68;
  const liquidCenterY = LIQUID_BOTTOM_Y + liquidHeight / 2;

  return (
    <mesh position={[0, liquidCenterY, 0]} raycast={() => null}>
      <cylinderGeometry args={[liquidRadius, liquidRadius, liquidHeight, 32, 1, true]} />
      <meshPhysicalMaterial
        color="#16A34A"
        transparent
        opacity={0.75}
        roughness={0.1}
        emissive="#16A34A"
        emissiveIntensity={0.25}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}
