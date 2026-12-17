@echo off
rem Dev auto-reload launcher: keeps the client boot sync in step with the
rem sources and asks the Electron shell to reload the window on every change.
cd /d "%~dp0.."
node "%~dp0dev-watch.mjs"
