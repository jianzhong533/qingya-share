# 青崖 PC 端引导（网吧电脑）

## 一键（推荐）
在 Windows PowerShell 里粘贴：
```
irm https://raw.githubusercontent.com/jianzhong533/qingya-share/main/pc/bootstrap.ps1 | iex
```
脚本自动：下载便携 Node（无则装）→ 下载桥接脚本 `pc_bridge.mjs` → 下载 `cloudflared.exe` → 下载公开游戏包（`qingya-share` 仓库 zip 解压到 `C:\qingya\game\qingya-share-main\3d`）→ 启动本机桥接（127.0.0.1:8787，随机 token）→ 启动 Cloudflare 快速隧道 → 打印 **URL** 和 **TOKEN**。
把这两行发给青崖助手即可。

## 手动（若脚本失败）
1. 下载本目录 `pc_bridge.mjs`、`cloudflared.exe`（GitHub releases: cloudflare/cloudflared `cloudflared-windows-amd64.exe`）
2. 下载游戏包：`https://github.com/jianzhong533/qingya-share/archive/refs/heads/main.zip`，解压到 `C:\qingya\game\`
3. 启动桥接（若系统无 node，下载 `https://nodejs.org/dist/v20.18.0/node-v20.18.0-win-x64.zip` 解压）：
   `node pc_bridge.mjs --root C:\qingya --game C:\qingya\game\qingya-share-main\3d --port 8787 --token 你的令牌`
4. 启动隧道：`cloudflared.exe tunnel --url http://127.0.0.1:8787 --no-autoupdate --protocol http2` → 得到 `https://xxx.trycloudflare.com`
5. 本机验证：浏览器开 `http://127.0.0.1:8787/?look=guoman`

## 桥接接口（助手用，需带 `X-Token`）
- `GET /ping`
- `POST /exec` `{"cmd":"PowerShell 命令","timeout":120000}` → `{exit,stdout,stderr}`
- `PUT /file?path=相对C:\qingya` 上传；`GET /file?path=...` 下载
- 静态：`/` = 游戏目录；`/shots/<file>` = `C:\qingya\shots`；`/root/<rel>` = `C:\qingya`

## 注意
- 网吧电脑可能重启还原：所有东西在 `C:\qingya`；重启后重跑一键脚本即可（会重新下载）。
- 不要保存个人账号/密码；用后退出。令牌仅本次会话有效（随机生成，重启即换）。
