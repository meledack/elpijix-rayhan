#!/usr/bin/env pwsh
# Menyajikan portal integrasi statis di http://localhost:5500.
$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Portal = Join-Path $Root "portal"
$Python = if (Get-Command python -ErrorAction SilentlyContinue) { "python" } elseif (Get-Command py -ErrorAction SilentlyContinue) { "py" } else { $null }

if (-not $Python) {
    Write-Warning "Python tidak ditemukan. Membuka portal langsung dari file."
    Start-Process (Join-Path $Portal "index.html")
    exit 0
}

Write-Host ""
Write-Host "Portal integrasi: http://localhost:5500" -ForegroundColor Cyan
Write-Host "Tekan Ctrl+C untuk berhenti." -ForegroundColor DarkGray
Write-Host ""

$server = Start-Process -FilePath $Python `
    -ArgumentList @("-m", "http.server", "5500", "--directory", $Portal) `
    -WorkingDirectory $Root -PassThru

try {
    Wait-Process -Id $server.Id
} finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
