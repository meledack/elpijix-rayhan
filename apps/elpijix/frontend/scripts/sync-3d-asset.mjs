// Sync the LPG 3D model into frontend/public/models.
// Sumber utama ada di assets/3d agar repository tetap mandiri.
// Folder lama C:\bentuk rehan sekarang hanya dipakai sebagai fallback mesin pengembang.
// Usage: node scripts/sync-3d-asset.mjs [--check]
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const SOURCE_DIRS = [
  resolve("assets/3d"),
  resolve("C:\\bentuk rehan sekarang"),
];
const TARGET = resolve("public/models/tabung_lpg.glb");

const EXTENSIONS = [".glb", ".gltf", ".obj"];

function findGltf(dir) {
  if (!existsSync(dir)) return null;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const ext of EXTENSIONS) {
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isFile() && path.toLowerCase().endsWith(ext)) return path;
    }
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = findGltf(join(dir, entry.name));
      if (found) return found;
    }
  }
  return null;
}

const source = SOURCE_DIRS.map(findGltf).find(Boolean);

if (!source) {
  console.error("No .glb/.gltf/.obj source found in: " + SOURCE_DIRS.join(", "));
  console.error("Letakkan model di assets/3d/ agar build tetap mandiri.");
  process.exit(1);
}

if (resolve(source) === TARGET) {
  console.log("3D asset already in place: " + TARGET);
  process.exit(0);
}

mkdirSync(dirname(TARGET), { recursive: true });
copyFileSync(source, TARGET);
console.log("Synced 3D asset: " + source + " -> " + TARGET);
