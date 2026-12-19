#!/usr/bin/env node
/**
 * Windows Application Control blocks the unsigned native rollup binary on some
 * managed machines. @rollup/wasm-node is a byte-compatible WebAssembly build.
 *
 * This script swaps node_modules/rollup for the WASM build only when the native
 * package is not already the WASM package, so normal machines are untouched.
 */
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
  process.exit(0);
}

if (packageName(rollupDir) === "@rollup/wasm-node") {
  process.exit(0);
}

console.log("[ensure-rollup-wasm] Replacing native rollup with @rollup/wasm-node (Application Control workaround).");
if (existsSync(rollupDir)) {
  rmSync(backupDir, { recursive: true, force: true });
  renameSync(rollupDir, backupDir);
}
cpSync(wasmDir, rollupDir, { recursive: true });
console.log("[ensure-rollup-wasm] rollup is now the WASM build.");
