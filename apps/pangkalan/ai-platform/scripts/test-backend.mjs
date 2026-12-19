#!/usr/bin/env node
/** Run the isolated pytest suite with the best available Python interpreter. */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = join(root, "backend");

function resolvePython() {
  if (process.env.PYTHON) return process.env.PYTHON;
  const candidates = process.platform === "win32"
    ? [
        join(backendDir, ".venv", "Scripts", "python.exe"),
        join(process.env.LOCALAPPDATA ?? "", "Python", "elpg-venv", "Scripts", "python.exe"),
      ]
    : [join(backendDir, ".venv", "bin", "python"), "python3"];
  for (const candidate of candidates) {
    if (candidate === "python3" || existsSync(candidate)) return candidate;
  }
  return process.platform === "win32" ? "python" : "python3";
}

const python = resolvePython();
console.log(`[test:backend] ${python} -m pytest`);
const result = spawnSync(python, ["-m", "pytest", ...process.argv.slice(2)], {
  cwd: backendDir,
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
