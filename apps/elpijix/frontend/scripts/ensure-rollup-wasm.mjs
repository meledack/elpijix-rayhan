#!/usr/bin/env node
/** Swap native Rollup for its byte-compatible WASM build on blocked Windows machines. */
import { cpSync, existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rollupDir = join(root, "node_modules", "rollup");
const wasmDir = join(root, "node_modules", "@rollup", "wasm-node");
const backupDir = join(root, "node_modules", "rollup.native-blocked");

function packageName(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).name;
  } catch {
    return null;
  }
}

if (!existsSync(wasmDir)) {
  console.warn("[ensure-rollup-wasm] @rollup/wasm-node not installed; leaving rollup untouched.");
} else if (packageName(rollupDir) === "@rollup/wasm-node") {
  // Already using the WASM build.
} else {
  console.log("[ensure-rollup-wasm] Replacing native rollup with @rollup/wasm-node.");
  if (existsSync(rollupDir)) {
    rmSync(backupDir, { recursive: true, force: true });
    renameSync(rollupDir, backupDir);
  }
  cpSync(wasmDir, rollupDir, { recursive: true });
  console.log("[ensure-rollup-wasm] rollup is now the WASM build.");
}
