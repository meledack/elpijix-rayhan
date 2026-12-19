$ErrorActionPreference = "Stop"

$serviceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $serviceDir ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    Write-Host "Virtual environment belum ada. Jalankan:" -ForegroundColor Yellow
    Write-Host "  python -m venv .venv"
    Write-Host "  .\.venv\Scripts\python.exe -m pip install -r requirements.txt"
    exit 1
}

Set-Location $serviceDir
Write-Host "Menjalankan ML service di http://127.0.0.1:8100" -ForegroundColor Green
Write-Host "Tekan Ctrl+C untuk berhenti."

& $python -m uvicorn app.main:app --host 127.0.0.1 --port 8100
