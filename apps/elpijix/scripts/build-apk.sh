#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND="$ROOT/frontend"
OUTPUT="$ROOT/elpijix-debug.apk"
cd "$FRONTEND"
npm run typecheck
npm run build
npx cap sync android
if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" ]]; then
  if [[ -d "$HOME/Android/Sdk" ]]; then export ANDROID_HOME="$HOME/Android/Sdk" ANDROID_SDK_ROOT="$HOME/Android/Sdk"; fi
fi
if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" ]]; then echo "Android SDK belum terpasang. Set ANDROID_HOME atau ANDROID_SDK_ROOT." >&2; exit 1; fi
cd "$FRONTEND/android"
./gradlew assembleDebug
APK="$(find app/build/outputs/apk -name app-debug.apk -print -quit)"
if [[ -z "$APK" ]]; then echo "app-debug.apk tidak ditemukan." >&2; exit 1; fi
cp "$APK" "$OUTPUT"
echo "APK ready: $OUTPUT"
