@echo off
rem Windows: scripts\release-mobile.cmd [--ota] [--skip-build] [--install]
cd /d "%~dp0.."
node scripts\release-mobile.mjs %*
