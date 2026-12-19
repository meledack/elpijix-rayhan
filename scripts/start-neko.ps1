#!/usr/bin/env pwsh
# Menjalankan server Neko Assistant (chatbot mengambang + API streaming AI) di port 3000.
$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$App = Join-Path $Root "apps\neko-assistant\server"

function Test-Port([int]$Port) {
    try {
        $client = [System.Net.Sockets.TcpClient]::new()
        $client.Connect("127.0.0.1", $Port)
        $client.Close()
        return $true
    } catch { return $false }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Warning "Node.js belum terpasang. Pasang Node.js >= 18 terlebih dahulu."
    exit 1
}

if (-not (Test-Path (Join-Path $App "node_modules"))) {
    Write-Host "Memasang dependensi Neko Assistant..." -ForegroundColor Yellow
    Push-Location $App
    try { npm install } finally { Pop-Location }
}

if (-not (Test-Path (Join-Path $App ".env"))) {
    Copy-Item (Join-Path $App ".env.example") (Join-Path $App ".env")
    Write-Warning "File apps\neko-assistant\server\.env dibuat dari .env.example. Isi GEMINI_API_KEY agar balasan AI aktif."
}

$Port = if (Test-Port 3000) { 3001 } else { 3000 }
if ($Port -ne 3000) {
    Write-Warning "Port 3000 sudah dipakai. Server Neko berjalan di port $Port; samakan NEKO_CHAT_URL (Laravel) dan VITE_NEKO_CHAT_URL (Dasbor) bila perlu."
}

Write-Host ""
Write-Host "Neko Assistant" -ForegroundColor Green
Write-Host "  Widget    : http://localhost:$Port" -ForegroundColor Cyan
Write-Host "  Health    : http://localhost:$Port/api/health" -ForegroundColor Cyan
Write-Host "  Chat SSE  : POST http://localhost:$Port/api/chat" -ForegroundColor Cyan
Write-Host "  Aksi      : POST http://localhost:$Port/api/admin/action" -ForegroundColor Cyan
Write-Host "  Catatan   : Widget tampil otomatis di E-LPG Rayhan & Dasbor Pintar bila NEKO_CHAT_URL mengarah ke port ini." -ForegroundColor DarkGray
Write-Host ""

$env:PORT = "$Port"
$server = Start-Process -FilePath "node" -ArgumentList @("index.js") -WorkingDirectory $App -PassThru

try {
    Wait-Process -Id $server.Id
} finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
