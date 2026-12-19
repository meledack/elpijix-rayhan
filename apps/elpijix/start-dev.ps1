#!/usr/bin/env pwsh
# Turnkey ELPIJI-X launcher: syncs the .glb model, starts FastAPI on 0.0.0.0:8000,
# prints the active Wi-Fi IPv4 address, and starts the Vite frontend.
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot "scripts\dev.ps1")
