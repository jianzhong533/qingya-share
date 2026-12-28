// 青崖 PC bridge（Node 内置模块，无依赖）：静态服务游戏 + /exec 执行 PowerShell + /file 传文件
// 用法：node pc_bridge.mjs --root C:\qingya --game C:\qingya\game\qingya-share-main\3d --port 8787 --token <hex>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const PORT = +arg('port', 8787), TOKEN = arg('token', 'qingya'), ROOT = path.resolve(arg('root', '.'));
const GAME = path.resolve(arg('game', path.join(ROOT, 'game', 'qingya-share-main', '3d')));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const send = (res, code, body, headers = {}) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(body); };
const auth = (req, url) => req.headers['x-token'] === TOKEN || url.searchParams.get('token') === TOKEN;
const safe = (base, rel) => { const fp = path.resolve(base, rel.replace(/^\/+/, '')); return fp === base || fp.startsWith(base + path.sep) ? fp : null; };
function runExec(cmd, cwd, timeout, done) {
  const t0 = Date.now();
  const ps = 'powershell.exe';
  const pre = '$OutputEncoding=[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $ErrorActionPreference="Continue"; ';
  execFile(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', pre + cmd],
    { cwd, timeout, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
    (err, so, se) => done({ exit: err ? (typeof err.code === 'number' ? err.code : 1) : 0, ms: Date.now() - t0, stdout: String(so || ''), stderr: String(se || '') }));
}
const srv = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  if (p === '/ping') return send(res, 200, JSON.stringify({ ok: true, host: os.hostname(), user: os.userInfo().username, root: ROOT, game: GAME, gameOk: fs.existsSync(path.join(GAME, 'index.html')), time: new Date().toISOString() }));
  if (!auth(req, url)) return send(res, 401, 'unauthorized');
  if (p === '/exec' && req.method === 'POST') {
    let b = ''; req.on('data', (c) => b += c); req.on('end', () => {
      let d; try { d = JSON.parse(b || '{}'); } catch (e) { return send(res, 400, 'bad json'); }
      const cmd = String(d.cmd || ''); if (!cmd) return send(res, 400, 'no cmd');
      const cwd = d.cwd ? path.resolve(ROOT, d.cwd) : ROOT;
      const timeout = Math.min(Math.max(+d.timeout || 120000, 1000), 900000);
      runExec(cmd, cwd, timeout, (r) => send(res, 200, JSON.stringify(r), { 'Content-Type': 'application/json; charset=utf-8' }));
    });
    return;
  }
  if (p === '/file') {
    const rel = url.searchParams.get('path') || '';
    const fp = safe(ROOT, rel);
    if (!fp) return send(res, 400, 'bad path');
    if (req.method === 'PUT' || req.method === 'POST') {
      const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
        try { fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, Buffer.concat(chunks)); send(res, 200, JSON.stringify({ ok: true, path: fp, bytes: fs.statSync(fp).size })); }
        catch (e) { send(res, 500, 'write fail: ' + e.message); }
      });
      return;
    }
    if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) return send(res, 404, 'not found');
    const data = fs.readFileSync(fp);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
    res.end(data); return;
  }
  // 静态：/ -> GAME；/root/<rel> -> ROOT；/shots/<file> -> ROOT/shots
  let base = GAME, rel = p;
  if (p.startsWith('/root/')) { base = ROOT; rel = '/' + p.slice(6); }
  else if (p.startsWith('/shots/')) { base = path.join(ROOT, 'shots'); rel = p.slice(6); }
  const fp = safe(base, rel === '/' ? 'index.html' : rel);
  if (!fp) return send(res, 400, 'bad path');
  if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) return send(res, 404, 'not found: ' + p);
  const data = fs.readFileSync(fp);
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
  res.end(data);
});
srv.listen(PORT, '127.0.0.1', () => { console.log('[pc_bridge] listening http://127.0.0.1:' + PORT + ' root=' + ROOT + ' game=' + GAME); });
