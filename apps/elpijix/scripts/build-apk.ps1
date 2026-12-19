#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"
$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$Frontend = Join-Path $ProjectRoot "frontend"
$Output = Join-Path $ProjectRoot "elpijix-debug.apk"
Push-Location $Frontend
try {
    npm run typecheck
    npm run build
    npx cap sync android
    if (-not $env:ANDROID_HOME -and -not $env:ANDROID_SDK_ROOT) {
        $candidate = Join-Path $env:LOCALAPPDATA "Android\Sdk"
        if (Test-Path $candidate) { $env:ANDROID_HOME = $candidate; $env:ANDROID_SDK_ROOT = $candidate }
    }
    if (-not $env:ANDROID_HOME -and -not $env:ANDROID_SDK_ROOT) { throw "Android SDK belum terpasang. Set ANDROID_HOME atau ANDROID_SDK_ROOT lalu jalankan skrip ini." }
    Push-Location (Join-Path $Frontend "android")
    try {
        if ($IsWindows -or $env:OS -match "Windows") { .\gradlew.bat assembleDebug } else { ./gradlew assembleDebug }
        $apk = Get-ChildItem -Recurse -Filter app-debug.apk | Select-Object -First 1
        if (-not $apk) { throw "app-debug.apk tidak ditemukan setelah Gradle." }
        Copy-Item $apk.FullName $Output -Force
        Write-Host "APK ready: $Output" -ForegroundColor Green
    } finally { Pop-Location }
} finally { Pop-Location }
