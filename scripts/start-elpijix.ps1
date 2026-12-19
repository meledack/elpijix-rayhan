#!/usr/bin/env pwsh
# Menjalankan mesin Dasbor Pintar E-LPG Rayhan: FastAPI + Vite (mode pengembangan).
$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$App = Join-Path $Root "apps\elpijix"
$Backend = Join-Path $App "backend"
$Frontend = Join-Path $App "frontend"

function Test-Port([int]$Port) {
    try {
        $client = [System.Net.Sockets.TcpClient]::new()
        $client.Connect("127.0.0.1", $Port)
        $client.Close()
        return $true
    } catch { return $false }
}

function Resolve-Python {
    if ($env:ELPIJI_PYTHON -and (Test-Path $env:ELPIJI_PYTHON)) { return $env:ELPIJI_PYTHON }
    $local = Join-Path $Backend ".venv\Scripts\python.exe"
    if (Test-Path $local) { return $local }
    $shared = "C:\Users\user\AppData\Local\Python\elpg-venv\Scripts\python.exe"
    if (Test-Path $shared) { return $shared }
    return "python"
}

$Python = Resolve-Python
$ApiPort = if (Test-Port 8000) { 8010 } else { 8000 }
$WebPort = if (Test-Port 5180) { 5181 } else { 5180 }
$ApiUrl = "http://127.0.0.1:$ApiPort"

"VITE_API_URL=$ApiUrl" | Set-Content (Join-Path $Frontend ".env.local") -Encoding UTF8

Write-Host ""
Write-Host "Mesin Dasbor E-LPG Rayhan" -ForegroundColor Green
Write-Host "  Dasbor dev : http://localhost:$WebPort" -ForegroundColor Cyan
Write-Host "  API Docs   : $ApiUrl/docs" -ForegroundColor Cyan
Write-Host "  Python   : $Python" -ForegroundColor DarkGray
Write-Host ""

$backendProcess = Start-Process -FilePath $Python `
    -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$ApiPort") `
    -WorkingDirectory $Backend -PassThru

$frontendProcess = Start-Process -FilePath "npm.cmd" `
    -ArgumentList @("run", "dev", "--", "--host", "0.0.0.0", "--port", "$WebPort") `
    -WorkingDirectory $Frontend -PassThru

try {
    Wait-Process -Id $backendProcess.Id, $frontendProcess.Id
} finally {
    if (-not $backendProcess.HasExited) { Stop-Process -Id $backendProcess.Id -Force }
    if (-not $frontendProcess.HasExited) { Stop-Process -Id $frontendProcess.Id -Force }
}
