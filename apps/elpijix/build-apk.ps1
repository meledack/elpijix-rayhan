#!/usr/bin/env pwsh
# Builds the ELPIJI-X Android debug APK. Requires Android SDK + Gradle.
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot "scripts\build-apk.ps1")
