#!/usr/bin/env node
/**
 * One-command full-stack dev runner for E-LPG Rayhan AI.
 *
 * Starts FastAPI on 0.0.0.0:8100 and Vite on 0.0.0.0:5173, then prints the
 * machine's LAN IPv4 address so a physical Android device can point its API
 * base URL at the backend during a live demo.
 *
 * Usage:
 *   npm run dev                 (from ai-platform/)
 *   PYTHON=/path/to/python npm run dev
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = join(root, "backend");
const frontendDir = join(root, "frontend");

function lanAddress() {
  const interfaces = networkInterfaces();
  const candidates = [];
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        const isVirtual = /virtual|vmware|vbox|loopback|wsl|docker/i.test(name);
        candidates.push({ address: address.address, isVirtual });
      }
    }
  }
  const physical = candidates.find((entry) => !entry.isVirtual);
  return (physical ?? candidates[0])?.address ?? "127.0.0.1";
}

function resolvePython() {
  const explicit = process.env.PYTHON;
  if (explicit) return explicit;
  const localVenv = process.platform === "win32"
    ? join(backendDir, ".venv", "Scripts", "python.exe")
    : join(backendDir, ".venv", "bin", "python");
  if (existsSync(localVenv)) return localVenv;
  if (process.platform === "win32") {
    const shared = join(
      process.env.LOCALAPPDATA ?? "",
      "Python",
      "elpg-venv",
      "Scripts",
      "python.exe",
    );
    if (existsSync(shared)) return shared;
  }
  return process.platform === "win32" ? "python" : "python3";
}

const children = [];
let shuttingDown = false;

function run(label, command, args, cwd, color) {
  const child = spawn(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, FORCE_COLOR: "1" },
  });
  child.on("exit", (code) => {
    if (shuttingDown) return;
    console.log(`${color}[${label}] exited with code ${code ?? "?"}\x1b[0m`);
    shutdown(code ?? 0);
  });
  children.push(child);
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    if (process.platform === "win32" && child.pid) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const ip = lanAddress();
const python = resolvePython();
const cyan = "\x1b[36m";
const green = "\x1b[32m";
const dim = "\x1b[2m";

console.log(`\n${cyan}E-LPG Rayhan AI — full-stack dev runner\x1b[0m`);
console.log(`${dim}Backend python: ${python}\x1b[0m`);
console.log(`${dim}Web:      http://localhost:5173\x1b[0m`);
console.log(`${dim}API:      http://localhost:8100/docs\x1b[0m`);
console.log(`${green}Android:  http://${ip}:8100   ← isi di Settings → API base URL\x1b[0m\n`);

run(
  "backend",
  python,
  ["-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8100", "--reload"],
  backendDir,
  "\x1b[35m",
);
run("frontend", "npm", ["run", "dev"], frontendDir, "\x1b[36m");
