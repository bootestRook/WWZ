@echo off
setlocal
chcp 65001 >nul
title 断潮 - 单人游戏
"%~dp0runtime\node.exe" "%~dp0survival\launcher\start.cjs" --solo
if errorlevel 1 (
    pause
    exit /b 1
)
