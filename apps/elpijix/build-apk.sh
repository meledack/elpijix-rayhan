#!/usr/bin/env bash
# Builds the ELPIJI-X Android debug APK. Requires Android SDK + Gradle.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$ROOT/scripts/build-apk.sh"
