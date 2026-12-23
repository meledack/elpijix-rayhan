#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$App = Join-Path $Root "apps\pangkalan"

function Test-Port([int]$Port) {
    try {
        $client = [System.Net.Sockets.TcpClient]::new()
        $client.Connect("127.0.0.1", $Port)
        $client.Close()
        return $true
    } catch { return $false }
}

# Pakai PHP XAMPP hanya bila versinya cukup (dependensi butuh 8.4.1+).
$Php = "php"
if (Test-Path "C:\xampp\php\php.exe") {
    $versi = & "C:\xampp\php\php.exe" -r "echo PHP_VERSION_ID;"
    if ([int]$versi -ge 80401) { $Php = "C:\xampp\php\php.exe" }
}
$Mysqld = "C:\xampp\mysql\bin\mysqld.exe"
$MyIni = "C:\xampp\mysql\bin\my.ini"

if (-not (Test-Port 3306)) {
    if ((Test-Path $Mysqld) -and (Test-Path $MyIni)) {
        Write-Host "Menyalakan MySQL XAMPP..." -ForegroundColor Yellow
        Start-Process -FilePath $Mysqld `
            -ArgumentList @("--defaults-file=$MyIni", "--standalone") `
            -WindowStyle Hidden
        Start-Sleep -Seconds 5
    }
}

if (-not (Test-Port 3306)) {
    Write-Warning "MySQL belum berjalan di port 3306. Jalankan XAMPP MySQL terlebih dahulu."
}

if (-not (Test-Path (Join-Path $App ".env"))) {
    Write-Warning "File .env belum ada. Salin dari .env.example lalu jalankan php artisan key:generate."
}

$DasborIndex = Join-Path $App "storage\app\dasbor\index.html"
if (-not (Test-Path $DasborIndex)) {
    Write-Warning "Dasbor Pintar belum dibangun. Jalankan: npm run build:laravel dari apps\elpijix\frontend (atau .\build-dasbor.ps1 di root)."
}

$Port = if (Test-Port 8080) { 8081 } else { 8080 }
$env:APP_URL = "http://localhost:$Port"

Write-Host ""
Write-Host "E-LPG Rayhan" -ForegroundColor Green
Write-Host "  Web      : http://localhost:$Port" -ForegroundColor Cyan
Write-Host "  Dasbor   : http://localhost:$Port/dasbor" -ForegroundColor Cyan
Write-Host "  REST API : http://localhost:$Port/api/v1" -ForegroundColor Cyan
Write-Host "  Health   : http://localhost:$Port/api/v1/health" -ForegroundColor Cyan
Write-Host "  PHP      : $Php" -ForegroundColor DarkGray
Write-Host ""

$server = Start-Process -FilePath $Php `
    -ArgumentList @("artisan", "serve", "--host=0.0.0.0", "--port=$Port") `
    -WorkingDirectory $App -PassThru

try {
    Wait-Process -Id $server.Id
} finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
