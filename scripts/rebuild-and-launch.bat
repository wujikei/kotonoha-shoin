@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo [言の葉・書院] 正在重新构建优化生产版本...
call npm run build
if %errorlevel% neq 0 (
  echo 构建失败，请检查日志。
  pause
  exit /b 1
)
echo [言の葉・書院] 构建完成，正在极速启动...
start /min "" node "%~dp0launch-atelier.mjs"
