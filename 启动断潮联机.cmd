@echo off
setlocal
chcp 65001 >nul
title 断潮 - 局域网
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=%~dp0dist\断潮-Windows\runtime\node.exe"
if not exist "%NODE%" (
    echo 未找到运行时，请先完整解压 Windows 发行包。
    pause
    exit /b 1
)
"%NODE%" "%~dp0survival\launcher\start.cjs" %*
if errorlevel 1 (
    pause
    exit /b 1
)
