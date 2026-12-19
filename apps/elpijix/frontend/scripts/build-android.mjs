#!/usr/bin/env node
/** Cross-platform `npx cap sync android` + Gradle debug APK + output copy. */
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = resolve(frontendRoot, "..");
const androidRoot = join(frontendRoot, "android");
const output = join(projectRoot, "elpijix-debug.apk");
const windows = process.platform === "win32";

function run(command, args, cwd = frontendRoot) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: windows, env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function findFile(directory, name, matches = []) {
  if (!existsSync(directory)) return matches;
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) findFile(full, name, matches);
    else if (entry === name) matches.push(full);
  }
  return matches;
}

if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT) {
  const candidate = windows
    ? join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk")
    : join(process.env.HOME ?? "", "Android", "Sdk");
  if (existsSync(candidate)) { process.env.ANDROID_HOME = candidate; process.env.ANDROID_SDK_ROOT = candidate; }
}
if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT) {
  console.error("Android SDK belum terpasang. Set ANDROID_HOME atau ANDROID_SDK_ROOT.");
  process.exit(1);
}

run("npm", ["run", "build"]);
run("npx", ["cap", "sync", "android"]);
const gradle = windows ? "gradlew.bat" : "gradlew";
run(gradle, ["assembleDebug"], androidRoot);
const apk = findFile(join(androidRoot, "app", "build", "outputs", "apk"), "app-debug.apk")[0];
if (!apk) { console.error("app-debug.apk tidak ditemukan."); process.exit(1); }
copyFileSync(apk, output);
console.log(`APK ready: ${output}`);
