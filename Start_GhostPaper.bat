
@echo off
title GhostPaper - Team NoName
cd /d "%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start_GhostPaper.ps1"

pause
