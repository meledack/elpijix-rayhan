import * as THREE from "three";
import type { DockVariantConfig } from "../dockConfig";

/** Ketinggian permukaan karet tempat tabung ditimbang (satuan scene). */
export const DECK_TOP = 0.54;
export const CART_POS: [number, number, number] = [2.22, 0, 0.62];
export const CART_ROT = -0.35;

export interface SimState {
  weight: number;
  target: number;
  u: number;
  active: boolean;
}

export const SIM_DURATION = 1.45;

/** Simulasi pegas timbangan: sedikit overshoot lalu stabil. */
export function advanceSimulation(sim: SimState, delta: number): void {
  if (!sim.active) return;
  sim.u = Math.min(1, sim.u + delta / SIM_DURATION);
  if (sim.u >= 1) {
    sim.weight = sim.target;
    sim.active = false;
    return;
  }
  const p = sim.u;
  sim.weight = Math.max(0, sim.target * (1 - Math.exp(-5.4 * p) * Math.cos(7.2 * p)));
}

export function deckCompression(sim: SimState): number {
  const ratio = Math.min(1.25, sim.weight / Math.max(0.001, sim.target));
  return -0.012 * ratio;
}

export function regulatorX(variant: DockVariantConfig): number {
  return variant.radius * 0.52 + 0.22;
}

/** Konversi koordinat lokal kereta kompor ke koordinat dunia. */
export function cartWorld(x: number, y: number, z: number): THREE.Vector3 {
  const cos = Math.cos(CART_ROT);
  const sin = Math.sin(CART_ROT);
  return new THREE.Vector3(CART_POS[0] + x * cos + z * sin, CART_POS[1] + y, CART_POS[2] - x * sin + z * cos);
}
