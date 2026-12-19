#!/usr/bin/env pwsh
# Membuka portal + mesin dasbor + aplikasi E-LPG Rayhan di jendela terpisah.
param(
    [switch]$WithAi
)

$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Scripts = Join-Path $Root "scripts"

function Start-Window([string]$Title, [string]$Script) {
    $command = "`$Host.UI.RawUI.WindowTitle = '$Title'; & '$Script'"
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList @("-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", $command) `
        -WorkingDirectory $Root
}

Start-Window "Mesin Dasbor" (Join-Path $Scripts "start-elpijix.ps1")
Start-Window "E-LPG Rayhan" (Join-Path $Scripts "start-pangkalan.ps1")
Start-Window "Neko Assistant" (Join-Path $Scripts "start-neko.ps1")
Start-Window "Portal" (Join-Path $Scripts "start-portal.ps1")

if ($WithAi) {
    Start-Window "AI / ML" (Join-Path $Scripts "start-ai.ps1")
}

Start-Sleep -Seconds 3
Start-Process "http://localhost:5500"

Write-Host ""
Write-Host "Semua jendela sudah dibuka." -ForegroundColor Green
Write-Host "  Portal        : http://localhost:5500"
Write-Host "  Dasbor Pintar : http://localhost:8080/dasbor"
Write-Host "  Pangkalan     : http://localhost:8080"
Write-Host "  Neko Assistant: http://localhost:3000"
Write-Host "  Dasbor dev    : http://localhost:5180"
if ($WithAi) { Write-Host "  AI/ML    : http://localhost:5174 / http://127.0.0.1:8020/docs" }
Write-Host ""
