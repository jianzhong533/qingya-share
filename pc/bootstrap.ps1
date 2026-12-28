# 青崖 PC 一键引导：便携 Node + 桥接服务 + Cloudflare 隧道 + 公开游戏包（无需管理员/无需安装）
# 用法（PowerShell）：irm https://raw.githubusercontent.com/jianzhong533/qingya-share/main/pc/bootstrap.ps1 | iex
$ErrorActionPreference = 'Continue'
$Root = 'C:\qingya'
$Port = 8787
$Token = -join ((1..16) | ForEach-Object { '{0:x2}' -f (Get-Random -Minimum 0 -Maximum 256) })
New-Item -ItemType Directory -Force -Path $Root, "$Root\shots", "$Root\logs" | Out-Null
$log = "$Root\logs\bootstrap.log"
function Say($m) { $t = (Get-Date).ToString('HH:mm:ss'); Write-Host "[$t] $m"; Add-Content -Path $log -Value "[$t] $m" -Encoding UTF8 }
Say "青崖 PC 引导开始，目录 $Root"
# 0) 清理旧进程（同一目录）
Get-Process node, cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Root*" } | ForEach-Object { try { $_.Kill() } catch {} }
# 1) Node（优先系统 node；否则下载便携版）
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  $nodeDir = "$Root\node"
  $nodeExe = "$nodeDir\node-v20.18.0-win-x64\node.exe"
  if (-not (Test-Path $nodeExe)) {
    Say "下载便携 Node (约 30MB)..."
    try { Invoke-WebRequest -Uri 'https://nodejs.org/dist/v20.18.0/node-v20.18.0-win-x64.zip' -OutFile "$Root\node.zip" -UseBasicParsing } catch { Say "nodejs.org 失败: $($_.Exception.Message)；试镜像"; Invoke-WebRequest -Uri 'https://npmmirror.com/mirrors/node/v20.18.0/node-v20.18.0-win-x64.zip' -OutFile "$Root\node.zip" -UseBasicParsing }
    Expand-Archive -Path "$Root\node.zip" -DestinationPath $nodeDir -Force
  }
  $node = $nodeExe
}
if (-not (Test-Path $node)) { Say "Node 不可用，退出"; Read-Host '按回车退出'; exit 1 }
Say "Node: $node"
# 2) 桥接脚本 + cloudflared
Say "下载桥接脚本..."
Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/jianzhong533/qingya-share/main/pc/pc_bridge.mjs' -OutFile "$Root\pc_bridge.mjs" -UseBasicParsing
if (-not (Test-Path "$Root\cloudflared.exe")) {
  Say "下载 cloudflared (约 60MB)..."
  try { Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile "$Root\cloudflared.exe" -UseBasicParsing } catch { Say "cloudflared 下载失败: $($_.Exception.Message)" }
}
# 3) 公开游戏包（含 3d 游戏 + 素材；约 100MB zip）
$gameDir = "$Root\game\qingya-share-main\3d"
if (-not (Test-Path "$gameDir\index.html")) {
  Say "下载游戏包 (约 100MB，请稍候)..."
  try {
    Invoke-WebRequest -Uri 'https://github.com/jianzhong533/qingya-share/archive/refs/heads/main.zip' -OutFile "$Root\game.zip" -UseBasicParsing
    Expand-Archive -Path "$Root\game.zip" -DestinationPath "$Root\game" -Force
  } catch { Say "游戏包下载失败: $($_.Exception.Message)" }
}
Say ("游戏包: " + (Test-Path "$gameDir\index.html"))
# 4) 启动桥接
Say "启动桥接服务 127.0.0.1:$Port ..."
Start-Process -FilePath $node -ArgumentList @("$Root\pc_bridge.mjs", '--root', $Root, '--game', $gameDir, '--port', "$Port", '--token', $Token) -WindowStyle Hidden -RedirectStandardOutput "$Root\logs\bridge.out" -RedirectStandardError "$Root\logs\bridge.err"
Start-Sleep -Seconds 2
try { $p = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/ping" -Headers @{ 'X-Token' = $Token } -TimeoutSec 5; Say "桥接 OK: $($p.host) gameOk=$($p.gameOk)" } catch { Say "桥接未响应: $($_.Exception.Message)" }
# 5) 启动 Cloudflare 快速隧道（http2，兼容差网络）
Say "启动 Cloudflare 隧道..."
if (Test-Path "$Root\cloudflared.exe") {
  Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Root*" } | ForEach-Object { try { $_.Kill() } catch {} }
  Start-Process -FilePath "$Root\cloudflared.exe" -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$Port", '--no-autoupdate', '--protocol', 'http2') -WindowStyle Hidden -RedirectStandardOutput "$Root\logs\tunnel.out" -RedirectStandardError "$Root\logs\tunnel.err"
  $url = $null
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    $txt = (Get-Content "$Root\logs\tunnel.err" -ErrorAction SilentlyContinue) -join "`n"
    if ($txt -match 'https://[a-z0-9-]+\.trycloudflare\.com') { $url = $Matches[0]; break }
  }
  if ($url) { Say "隧道: $url" } else { Say "隧道未就绪：请查看 $Root\logs\tunnel.err；可稍后重跑本脚本或重试" }
} else { Say "无 cloudflared：仅本机/局域网可用 http://127.0.0.1:$Port" }
# 6) 汇总
Write-Host ''
Write-Host '================ 请把下面两行发给我（青崖助手） ================'
if ($url) { Write-Host "URL:   $url" } else { Write-Host 'URL:   (未拿到，看 logs\tunnel.err)' }
Write-Host "TOKEN: $Token"
Write-Host '================================================================'
Write-Host "本机自测：浏览器打开 http://127.0.0.1:$Port/?look=guoman"
Write-Host "日志目录：$Root\logs ；游戏目录：$gameDir"
