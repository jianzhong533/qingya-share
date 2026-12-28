#!/usr/bin/env node
/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 本地静态服务器
 * 用法：node serve.js        → http://127.0.0.1:8902/
 * 环境变量：PORT（默认 8902）、HOST（默认 127.0.0.1；局域网测试可设 0.0.0.0）
 * 仅提供本目录静态文件；所有响应 Cache-Control: no-store；无任何外部依赖。
 * ============================================================ */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname);

const PORT = Number(process.env.PORT) || 8902;
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json'
};

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed\n', 'text/plain; charset=utf-8', { Allow: 'GET, HEAD' });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (_) {
    send(res, 400, 'Bad Request\n');
    return;
  }
  if (pathname === '/healthz') {
    send(res, 200, JSON.stringify({ ok: true, app: 'qingya3d', port: PORT }), 'application/json; charset=utf-8');
    return;
  }
  if (pathname === '/favicon.ico') {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  let decoded;
  try {
    decoded = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  } catch (_) {
    send(res, 400, 'Bad Request\n');
    return;
  }
  const filePath = path.resolve(ROOT, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    send(res, 403, 'Forbidden\n');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat) {
      send(res, 404, 'Not Found: ' + pathname + '\n');
      return;
    }
    if (stat.isDirectory()) {
      const idx = path.join(filePath, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(302, { Location: pathname.replace(/\/?$/, '/'), 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      send(res, 403, 'Forbidden\n');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    };
    if (method === 'HEAD') {
      res.writeHead(200, headers);
      res.end();
      return;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      try { res.destroy(); } catch (_) { /* ignore */ }
    });
    stream.pipe(res);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[qingya3d] 端口 ${PORT} 已被占用。可先停掉旧进程，或用 PORT=8903 node serve.js 启动。`);
  } else {
    console.error('[qingya3d] server error:', err);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`[qingya3d] 青崖问道 3D 原型已启动`);
  console.log(`[qingya3d] 本机浏览器打开: http://127.0.0.1:${PORT}/`);
  if (HOST === '0.0.0.0') console.log(`[qingya3d] 局域网监听已开启（HOST=0.0.0.0）`);
  console.log(`[qingya3d] 静态根目录: ${ROOT} · Cache-Control: no-store`);
});

function shutdown() {
  console.log('\n[qingya3d] 正在关闭服务器…');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 600).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
