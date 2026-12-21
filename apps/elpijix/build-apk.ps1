#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot "scripts\build-apk.ps1")
