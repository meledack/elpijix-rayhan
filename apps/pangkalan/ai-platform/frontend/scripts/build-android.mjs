#!/usr/bin/env node
/**
 * E-LPG Rayhan — Android build orchestrator.
 *
 * Steps:
 *   1. Build the Vite production bundle.
 *   2. Ensure the Capacitor Android project exists and sync web assets.
 *   3. Build a debug APK with the Gradle wrapper when an Android SDK is available.
 *
 * Windows Application Control may block unsigned native binaries. The script
 * reports a precise remediation message instead of failing silently.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const androidDir = join(root, "android");

function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed (${result.status ?? "unknown"}): ${command} ${args.join(" ")}`);
  }
}

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Android", "Sdk") : null,
    process.env.USERPROFILE ? join(process.env.USERPROFILE, "AppData", "Local", "Android", "Sdk") : null,
    process.env.HOME ? join(process.env.HOME, "Android", "Sdk") : null,
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

function patchNetworkSecurity() {
  const manifestPath = join(androidDir, "app", "src", "main", "AndroidManifest.xml");
  if (!existsSync(manifestPath)) return;
  let manifest = readFileSync(manifestPath, "utf8");
  let changed = false;
  if (!manifest.includes("android.permission.INTERNET")) {
    manifest = manifest.replace(
      /<application/,
      '  <uses-permission android:name="android.permission.INTERNET" />\n  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n\n  <application',
    );
    changed = true;
  }
  if (!manifest.includes("android:networkSecurityConfig")) {
    manifest = manifest.replace(
      /<application([\s\S]*?)android:allowBackup="[^"]*"/,
      '<application$1android:allowBackup="true"\n        android:networkSecurityConfig="@xml/network_security_config"\n        android:usesCleartextTraffic="true"',
    );
    changed = true;
  }
  if (!manifest.includes('android:usesCleartextTraffic="true"')) {
    manifest = manifest.replace(
      /<application/,
      '<application\n        android:usesCleartextTraffic="true"',
    );
    changed = true;
  }
  if (changed) {
    writeFileSync(manifestPath, manifest, "utf8");
    console.log("Patched AndroidManifest.xml for cleartext LAN development.");
  }

  const xmlDir = join(androidDir, "app", "src", "main", "res", "xml");
  const configPath = join(xmlDir, "network_security_config.xml");
  if (existsSync(xmlDir)) {
    writeFileSync(
      configPath,
      `<?xml version="1.0" encoding="utf-8"?>\n<network-security-config>\n  <base-config cleartextTrafficPermitted="true">\n    <trust-anchors>\n      <certificates src="system" />\n      <certificates src="user" />\n    </trust-anchors>\n  </base-config>\n</network-security-config>\n`,
      "utf8",
    );
    console.log("Wrote res/xml/network_security_config.xml (cleartext + user CA for dev).");
  }
}

function findApk() {
  const outputs = join(androidDir, "app", "build", "outputs", "apk");
  if (!existsSync(outputs)) return null;
  const stack = [outputs];
  const found = [];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name.endsWith(".apk")) found.push(full);
    }
  }
  return found[0] ?? null;
}

console.log("=== E-LPG Rayhan Android build ===");
console.log("Brand: E-LPG Rayhan · appId: com.elpgrayhan.finance.ai");

run("npm", ["run", "build"]);

if (!existsSync(androidDir)) {
  console.log("\nAndroid platform not found. Generating with Capacitor CLI...");
  run("npx", ["cap", "add", "android"]);
}

run("npx", ["cap", "sync", "android"]);
patchNetworkSecurity();

const sdk = findAndroidSdk();
console.log(`\nAndroid SDK: ${sdk ?? "NOT FOUND"}`);
if (!sdk) {
  console.error(
    [
      "",
      "APK build skipped: Android SDK is not installed on this machine.",
      "Install Android Studio (SDK Platform 34+, Build Tools 34+, platform-tools),",
      "then set ANDROID_HOME and re-run: npm run android:build",
      "",
      "The Capacitor project and web assets are already synced and compile-ready.",
    ].join("\n"),
  );
  process.exit(2);
}

const gradle = process.platform === "win32" ? join(androidDir, "gradlew.bat") : join(androidDir, "gradlew");
if (!existsSync(gradle)) {
  console.error("Gradle wrapper missing from android/. Run `npx cap sync android` again.");
  process.exit(2);
}

run(gradle, ["assembleDebug"], { cwd: androidDir, env: { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk } });
const apk = findApk();
if (apk) {
  const outputDir = join(root, "dist");
  mkdirSync(outputDir, { recursive: true });
  const releaseCopy = join(outputDir, "elpg-rayhan-debug.apk");
  copyFileSync(apk, releaseCopy);
  console.log(`\nAPK ready: ${apk}`);
  console.log(`APK copy:  ${releaseCopy}`);
} else {
  console.warn("\nGradle finished but no APK was found under android/app/build/outputs/apk.");
}
