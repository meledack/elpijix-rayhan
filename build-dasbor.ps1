#!/usr/bin/env pwsh
# Membangun Dasbor Pintar E-LPG Rayhan dan menyalinnya ke Laravel.
$ErrorActionPreference = "Stop"

$Root = Resolve-Path $PSScriptRoot
$Frontend = Join-Path $Root "apps\elpijix\frontend"
$Target = Join-Path $Root "apps\pangkalan\storage\app\dasbor\index.html"

Write-Host "Membangun Dasbor Pintar E-LPG Rayhan..." -ForegroundColor Cyan
Push-Location $Frontend
try {
    npm run build:laravel
    if ($LASTEXITCODE -ne 0) { throw "Build Dasbor Pintar gagal." }
} finally {
    Pop-Location
}

if (-not (Test-Path $Target)) {
    throw "Index Dasbor Pintar tidak ditemukan di $Target"
}

Write-Host ""
Write-Host "Dasbor Pintar siap." -ForegroundColor Green
Write-Host "  Buka: http://localhost:8080/dasbor" -ForegroundColor Cyan
Write-Host "  Login pangkalan diperlukan; sesi admin/petugas diteruskan otomatis." -ForegroundColor DarkGray
Write-Host ""
