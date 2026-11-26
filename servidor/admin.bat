@echo off
rem Administra los puntajes de Criollo Play (ver ranking, borrar, vaciar)
cd /d "%~dp0"
chcp 65001 >nul
title Criollo Play - administracion
node admin.js
pause
