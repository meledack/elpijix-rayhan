#!/usr/bin/env pwsh
# Menjalankan layanan AI/ML opsional milik E-LPG Rayhan.
# Backend AI : 8020, Frontend AI : 5174, ML Service : 8100.
$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Pangkalan = Join-Path $Root "apps\pangkalan"
$AiBackend = Join-Path $Pangkalan "ai-platform\backend"
$AiFrontend = Join-Path $Pangkalan "ai-platform\frontend"
$MlService = Join-Path $Pangkalan "ml-service"

$processes = @()

function Resolve-Python([string]$base) {
    $local = Join-Path $base ".venv\Scripts\python.exe"
    if (Test-Path $local) { return $local }
    return "python"
}

if (Test-Path (Join-Path $AiBackend "app\main.py")) {
    $python = Resolve-Python $AiBackend
    Write-Host "AI Platform backend: http://127.0.0.1:8020/docs" -ForegroundColor Cyan
    $processes += Start-Process -FilePath $python `
        -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8020") `
        -WorkingDirectory $AiBackend -PassThru
} else {
    Write-Warning "ai-platform/backend tidak ditemukan."
}

if ((Test-Path (Join-Path $AiFrontend "package.json")) -and (Test-Path (Join-Path $AiFrontend "node_modules"))) {
    Write-Host "AI Platform frontend: http://localhost:5174" -ForegroundColor Cyan
    $processes += Start-Process -FilePath "npm.cmd" `
        -ArgumentList @("run", "dev", "--", "--host", "0.0.0.0", "--port", "5174") `
        -WorkingDirectory $AiFrontend -PassThru
} else {
    Write-Warning "node_modules ai-platform/frontend belum ada. Jalankan: cd `"$AiFrontend`"; npm install"
}

$mlPython = Join-Path $MlService ".venv\Scripts\python.exe"
if (Test-Path $mlPython) {
    Write-Host "ML Service: http://127.0.0.1:8100/docs" -ForegroundColor Cyan
    $processes += Start-Process -FilePath $mlPython `
        -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8100") `
        -WorkingDirectory $MlService -PassThru
} else {
    Write-Warning "Virtualenv ml-service belum ada. Jalankan: cd `"$MlService`"; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt"
}

if ($processes.Count -eq 0) {
    Write-Host "Tidak ada layanan AI/ML yang dijalankan." -ForegroundColor Yellow
    exit 1
}

try {
    Wait-Process -Id ($processes | ForEach-Object { $_.Id })
} finally {
    foreach ($process in $processes) {
        if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
    }
}
