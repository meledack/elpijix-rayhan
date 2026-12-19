#!/usr/bin/env pwsh
# Pintasan root: menjalankan semua layanan utama.
& (Join-Path $PSScriptRoot "scripts\start-all.ps1") @args
