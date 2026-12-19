@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-dasbor.ps1" %*
