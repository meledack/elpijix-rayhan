import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, "..", "dist");
const target = resolve(here, "..", "..", "..", "pangkalan", "storage", "app", "dasbor");

if (!existsSync(resolve(dist, "index.html"))) {
  console.error("Build dist belum tersedia. Jalankan npm run build terlebih dahulu.");
  process.exit(1);
}

const html = readFileSync(resolve(dist, "index.html"), "utf8");
if (!html.includes("/dasbor/assets/")) {
  console.warn("Peringatan: build tidak memakai base /dasbor/. Jalankan npm run build:laravel.");
}

rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true });
console.log(`Dasbor pintar disalin ke ${target}`);
