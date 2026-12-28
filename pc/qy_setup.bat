@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title QINGYA PC SETUP
set "ROOT=C:\qingya"
set "GAME=%ROOT%\game\qingya-share-main\3d"
set "NODE=%ROOT%\node\node-v20.18.0-win-x64\node.exe"
set "BRIDGE_URL=https://raw.githubusercontent.com/jianzhong533/qingya-share/main/pc"
if not exist "%ROOT%\logs" mkdir "%ROOT%\logs"
cd /d "%ROOT%"
echo ============================================================
echo   QINGYA PC SETUP  (no admin / no install needed)
echo   root: %ROOT%
echo ============================================================

echo [1/6] download portable node ...
if not exist "%NODE%" (
  if not exist "%ROOT%\node.zip" curl.exe -fL --retry 3 --retry-delay 2 -o "%ROOT%\node.zip" "https://nodejs.org/dist/v20.18.0/node-v20.18.0-win-x64.zip" || del /q "%ROOT%\node.zip" 2>nul
  if not exist "%ROOT%\node.zip" curl.exe -fL --retry 3 --retry-delay 2 -o "%ROOT%\node.zip" "https://npmmirror.com/mirrors/node/v20.18.0/node-v20.18.0-win-x64.zip" || del /q "%ROOT%\node.zip" 2>nul
  if not exist "%ROOT%\node" mkdir "%ROOT%\node"
  if exist "%ROOT%\node.zip" tar -xf "%ROOT%\node.zip" -C "%ROOT%\node" 2>nul
  if not exist "%NODE%" if exist "%ROOT%\node.zip" powershell -NoProfile -Command "Expand-Archive -Path '%ROOT%\node.zip' -DestinationPath '%ROOT%\node' -Force"
)
if not exist "%NODE%" ( echo [ERROR] node download failed & goto fail )
echo      node OK

echo [2/6] download bridge ...
curl.exe -fL --retry 3 -o "%ROOT%\pc_bridge.mjs" "%BRIDGE_URL%/pc_bridge.mjs"
if not exist "%ROOT%\pc_bridge.mjs" ( echo [ERROR] bridge download failed & goto fail )

echo [3/6] download cloudflared ...
if not exist "%ROOT%\cloudflared.exe" curl.exe -fL --retry 3 --retry-delay 2 -o "%ROOT%\cloudflared.exe" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
if not exist "%ROOT%\cloudflared.exe" ( echo [WARN] cloudflared download failed, LAN only )

echo [4/6] download game bundle (~100MB, 2-5 min) ...
if not exist "%GAME%\index.html" (
  if not exist "%ROOT%\game.zip" curl.exe -fL --retry 3 --retry-delay 2 -o "%ROOT%\game.zip" "https://github.com/jianzhong533/qingya-share/archive/refs/heads/main.zip"
  if not exist "%ROOT%\game" mkdir "%ROOT%\game"
  if exist "%ROOT%\game.zip" tar -xf "%ROOT%\game.zip" -C "%ROOT%\game" 2>nul
  if not exist "%GAME%\index.html" if exist "%ROOT%\game.zip" powershell -NoProfile -Command "Expand-Archive -Path '%ROOT%\game.zip' -DestinationPath '%ROOT%\game' -Force"
)
if exist "%GAME%\index.html" ( echo      game OK ) else ( echo      [WARN] game missing, bridge still starts )

echo [5/6] start bridge + tunnel ...
set "TOKEN=qy%RANDOM%%RANDOM%%RANDOM%%RANDOM%"
start "" /min cmd /c ""%NODE%" "%ROOT%\pc_bridge.mjs" --root "%ROOT%" --game "%GAME%" --port 8787 --token %TOKEN% > "%ROOT%\logs\bridge.log" 2>&1"
timeout /t 3 /nobreak >nul
curl.exe -s -m 5 -H "X-Token: %TOKEN%" http://127.0.0.1:8787/ping > "%ROOT%\logs\ping.txt" 2>nul
if exist "%ROOT%\logs\ping.txt" type "%ROOT%\logs\ping.txt"
echo.

if exist "%ROOT%\cloudflared.exe" (
  start "" /min cmd /c ""%ROOT%\cloudflared.exe" tunnel --url http://127.0.0.1:8787 --no-autoupdate --protocol http2 > "%ROOT%\logs\tunnel.log" 2>&1"
  echo      waiting for tunnel (15s) ...
  powershell -NoProfile -Command "Start-Sleep -Seconds 15; $t = Get-Content '%ROOT%\logs\tunnel.log' -Raw -ErrorAction SilentlyContinue; if ($t -match 'https://[a-z0-9-]+\.trycloudflare\.com') { $Matches[0] | Set-Content -Path '%ROOT%\logs\url.txt' -Encoding ASCII }"
)
set "URL="
if exist "%ROOT%\logs\url.txt" set /p URL=<"%ROOT%\logs\url.txt"
echo.
echo ============================================================
echo   SEND THESE TWO LINES TO THE QINGYA ASSISTANT:
echo     URL:   %URL%
echo     TOKEN: %TOKEN%
echo ============================================================
echo.
echo Local test: open http://127.0.0.1:8787/?look=guoman in Chrome
echo Logs: %ROOT%\logs  (tunnel.log / bridge.log / ping.txt)
echo.
( echo URL=%URL% & echo TOKEN=%TOKEN% ) > "%ROOT%\logs\summary.txt"
pause
exit /b 0
:fail
echo.
echo [FAILED] see messages above. You can retry by running this file again.
pause
exit /b 1
