#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"
$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$Backend = Join-Path $ProjectRoot "backend"
$Frontend = Join-Path $ProjectRoot "frontend"
$Python = if ($env:ELPIJI_PYTHON) { $env:ELPIJI_PYTHON } elseif (Test-Path (Join-Path $Backend ".venv\Scripts\python.exe")) { Join-Path $Backend ".venv\Scripts\python.exe" } else { "python" }

function Test-Port([int]$Port) { try { $client = [System.Net.Sockets.TcpClient]::new(); $client.Connect("127.0.0.1", $Port); $client.Close(); return $true } catch { return $false } }
function Get-LanIp { try { return (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1 -ExpandProperty IPAddress) } catch { return "127.0.0.1" } }

$Port = if (Test-Port 8000) { 8010 } else { 8000 }
$ApiUrl = "http://127.0.0.1:$Port"
$LanIp = Get-LanIp
if (-not $LanIp) { $LanIp = "127.0.0.1" }
"VITE_API_URL=$ApiUrl" | Set-Content (Join-Path $Frontend ".env.local") -Encoding UTF8

Write-Host "ELPIJI-X starting..." -ForegroundColor Green
Write-Host "Desktop frontend: http://localhost:5173"
Write-Host "Backend API:      $ApiUrl/docs"
Write-Host "Android emulator: http://10.0.2.2:$Port"
Write-Host "Android LAN:      http://${LanIp}:$Port"
Write-Host "Set Koneksi Server LAN to http://${LanIp}:$Port"

$backendProcess = Start-Process -FilePath $Python -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$Port") -WorkingDirectory $Backend -PassThru
$frontendProcess = Start-Process -FilePath "npm" -ArgumentList @("run", "dev", "--", "--host", "0.0.0.0", "--port", "5173") -WorkingDirectory $Frontend -PassThru
try { Wait-Process -Id $backendProcess.Id, $frontendProcess.Id } finally { if (-not $backendProcess.HasExited) { Stop-Process -Id $backendProcess.Id -Force }; if (-not $frontendProcess.HasExited) { Stop-Process -Id $frontendProcess.Id -Force } }
