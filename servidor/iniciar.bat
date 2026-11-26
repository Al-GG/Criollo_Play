@echo off
rem Inicia el servidor de puntajes de Criollo Play (necesita Node.js 22.13 o mas nuevo)
cd /d "%~dp0"
chcp 65001 >nul
title Criollo Play - servidor
node servidor.js
pause
