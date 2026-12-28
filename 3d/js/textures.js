/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 程序化 Canvas 贴图
 * 全部贴图在运行时用 Canvas 2D 现画，不下载任何图片/字体/模型。
 * 尺寸均为 2 的幂（<=1024），可安全开启 mipmap 与 Repeat。
 * ============================================================ */

import { makeRng, clamp, lerp } from './utils.js';
import { SUN_DIR, LOOKS } from './config.js';

const TEX = {};

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function mkTex(canvas, { repeat = false, clampEdge = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.encoding = THREE.sRGBEncoding;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  if (clampEdge) {
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
  }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function hexA(hex, a) {
  const c = new THREE.Color(hex);
  const s = c.getHexString();
  const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/* ---------- 天空：渐变 + 夕照 + 水墨云 ----------
 * preset 可传 LOOKS.guoman.sky（青蓝渐变/暖云/更淡远山）；不传 = 默认写实武侠天空。
 * 云的位置/数量由固定种子决定，两套天空除配色外完全同构，便于对比观感。 */
function makeSky(preset = null) {
  const P = preset || null;
  const W = 1024, H = 512;
  const { canvas, ctx } = mkCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const stops = (P && P.gradient) || [
    [0.0, '#5c8ba3'],
    [0.18, '#7ca9b7'],
    [0.33, '#adc8c7'],
    [0.43, '#d8d9c6'],
    [0.49, '#f1e1c3'],
    [0.52, '#efd9b6'],
    [0.7, '#dcc6a4'],
    [1.0, '#c9b48f']
  ];
  for (const [at, col] of stops) g.addColorStop(at, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 太阳位置与着色器约定一致：u = phi / 2pi, canvasY = acos(y)/pi * H
  const hlen = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  const phi = Math.atan2(SUN_DIR.z, -SUN_DIR.x);
  const sunU = ((phi / (Math.PI * 2)) % 1 + 1) % 1;
  const sunX = sunU * W;
  const sunY = (Math.acos(clamp(SUN_DIR.y, -1, 1)) / Math.PI) * H;

  const wrapX = (fn, x) => { fn(x - W); fn(x); fn(x + W); };

  // 大范围暖色天光（preset.glow 可调日晕强度，1 = 现状）
  const glowK = P && typeof P.glow === 'number' ? P.glow : 1;
  wrapX((x) => {
    const halo = ctx.createRadialGradient(x, sunY, 4, x, sunY, 300);
    halo.addColorStop(0, `rgba(255,246,214,${0.98 * glowK})`);
    halo.addColorStop(0.07, `rgba(255,239,196,${0.85 * glowK})`);
    halo.addColorStop(0.24, `rgba(252,223,170,${0.36 * glowK})`);
    halo.addColorStop(0.6, `rgba(246,214,170,${0.11 * glowK})`);
    halo.addColorStop(1, 'rgba(246,214,170,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 320, sunY - 320, 640, 640);
  }, sunX);

  // 日轮
  wrapX((x) => {
    const disc = ctx.createRadialGradient(x, sunY, 0, x, sunY, 34);
    disc.addColorStop(0, 'rgba(255,251,232,0.98)');
    disc.addColorStop(0.55, 'rgba(255,246,210,0.95)');
    disc.addColorStop(0.8, 'rgba(255,232,172,0.45)');
    disc.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(x, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
  }, sunX);

  // 水墨云：横向铺展的柔和云带（跨接缝重复绘制）
  const cloudWarm = (P && P.cloudWarm) || [255, 236, 208];
  const cloudCool = (P && P.cloudCool) || [244, 241, 231];
  const cloudK = P && typeof P.cloudAlpha === 'number' ? P.cloudAlpha : 1;
  const rng = makeRng('sky-clouds');
  const cloudBands = [
    { y: 94, n: 7, rx: 110, ry: 22, a: 0.2, warm: 0.25 },
    { y: 140, n: 8, rx: 140, ry: 28, a: 0.24, warm: 0.45 },
    { y: 186, n: 9, rx: 160, ry: 28, a: 0.3, warm: 0.7 },
    { y: 222, n: 8, rx: 150, ry: 20, a: 0.28, warm: 0.9 },
    { y: 244, n: 7, rx: 130, ry: 14, a: 0.22, warm: 1.0 }
  ];
  for (const band of cloudBands) {
    for (let i = 0; i < band.n; i++) {
      const cx = rng.range(0, W);
      const cy = band.y + rng.range(-12, 12);
      const rx = band.rx * rng.range(0.65, 1.4);
      const ry = band.ry * rng.range(0.6, 1.35);
      const alpha = band.a * rng.range(0.65, 1.2) * cloudK;
      wrapX((x) => {
        const cg = ctx.createRadialGradient(x, cy, 0, x, cy, rx);
        const c = band.warm > 0.6 ? cloudWarm : cloudCool;
        cg.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
        cg.addColorStop(0.5, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.55})`);
        cg.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
        ctx.save();
        ctx.translate(x, cy);
        ctx.scale(1, ry / rx);
        ctx.translate(-x, -cy);
        ctx.fillStyle = cg;
        ctx.fillRect(x - rx, cy - rx, rx * 2, rx * 2);
        ctx.restore();
      }, cx);
    }
  }
  // 远处淡墨山影（贴在天际线上，给天空一点层次）
  const hillAlpha = P && typeof P.hillAlpha === 'number' ? P.hillAlpha : 0.26;
  const hillNear = (P && P.hillNear) || '#8fb0ad';
  const hillFar = (P && P.hillFar) || '#a9c0b8';
  ctx.save();
  ctx.globalAlpha = hillAlpha;
  for (let layer = 0; layer < 2; layer++) {
    const baseY = 254 + layer * 8;
    ctx.fillStyle = layer === 0 ? hillNear : hillFar;
    ctx.beginPath();
    ctx.moveTo(0, baseY + 24);
    for (let x = 0; x <= W; x += 16) {
      const y = baseY - layer * 4 - 9 * Math.pow(Math.abs(Math.sin(x * 0.008 + layer * 1.7)), 2.2) - 5 * Math.sin(x * 0.021 + layer) - 3 * Math.sin(x * 0.043);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, baseY + 30);
    ctx.lineTo(0, baseY + 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 细微纸纹颗粒
  const grit = ctx.getImageData(0, 0, W, H);
  const grainK = P && typeof P.grain === 'number' ? P.grain : 9;
  const rg = makeRng('sky-grain');
  for (let i = 0; i < grit.data.length; i += 4) {
    const n = (rg() - 0.5) * grainK;
    grit.data[i] += n; grit.data[i + 1] += n; grit.data[i + 2] += n;
  }
  ctx.putImageData(grit, 0, 0);
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

/* ---------- 云朵 Sprite ---------- */
function makeCloudTexture() {
  const W = 512, H = 256;
  const { canvas, ctx } = mkCanvas(W, H);
  const rng = makeRng('cloud-sprite');
  for (let i = 0; i < 26; i++) {
    const cx = 90 + rng() * 330;
    const cy = 120 + rng() * 60 - Math.abs(cx - 256) * 0.18;
    const rx = 40 + rng() * 80;
    const ry = 22 + rng() * 34;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    g.addColorStop(0, 'rgba(255,248,234,0.46)');
    g.addColorStop(0.55, 'rgba(250,238,216,0.2)');
    g.addColorStop(1, 'rgba(245,235,215,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = g;
    ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
    ctx.restore();
  }
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

/* ---------- 地表细节（乘法叠加） ---------- */
function makeTerrainDetail() {
  const S = 256;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#e4e0d0';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('terrain-detail');
  for (let i = 0; i < 900; i++) {
    const x = rng() * S, y = rng() * S;
    const light = rng() > 0.48;
    ctx.strokeStyle = light ? 'rgba(255,252,238,0.30)' : 'rgba(62,76,52,0.20)';
    ctx.lineWidth = rng.range(0.6, 1.8);
    ctx.beginPath();
    const len = rng.range(2, 9), a = rng.range(-0.6, 0.6) + Math.PI / 2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    const x = rng() * S, y = rng() * S;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,235,0.22)' : 'rgba(54,68,46,0.18)';
    ctx.beginPath();
    ctx.arc(x, y, rng.range(1, 4), 0, Math.PI * 2);
    ctx.fill();
  }
  const t = mkTex(canvas, { repeat: true, aniso: 4 });
  return t;
}

/* ---------- 土路飘带（RGBA，横向渐隐） ---------- */
function makeDirtTexture() {
  const W = 256, H = 512;
  const { canvas, ctx } = mkCanvas(W, H);
  const rng = makeRng('dirt-path');
  ctx.clearRect(0, 0, W, H);
  // 先铺满暖土，再按横向不规则边缘做 alpha 遮罩
  const gy = ctx.createLinearGradient(0, 0, W, 0);
  gy.addColorStop(0, '#9a7c52');
  gy.addColorStop(0.35, '#b89868');
  gy.addColorStop(0.62, '#c2a473');
  gy.addColorStop(1, '#9b7e55');
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, W, H);

  // 纵向车辙/踩踏色带
  for (let i = 0; i < 22; i++) {
    const x = rng.range(50, 206);
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(245,225,184,0.20)' : 'rgba(92,72,44,0.18)';
    ctx.lineWidth = rng.range(3, 16);
    ctx.beginPath();
    ctx.moveTo(x, -10);
    for (let y = 0; y <= H + 20; y += 28) {
      ctx.lineTo(x + Math.sin(y * 0.03 + i) * 7, y);
    }
    ctx.stroke();
  }
  // 碎石与土粒
  for (let i = 0; i < 420; i++) {
    const x = rng.range(40, 216), y = rng() * H;
    const r = rng.range(0.8, 3.4);
    ctx.fillStyle = rng() > 0.42 ? 'rgba(232,215,180,0.55)' : 'rgba(83,66,42,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * rng.range(0.8, 1.8), r * 0.7, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 边缘草屑
  for (let i = 0; i < 90; i++) {
    const side = rng() > 0.5;
    const x = side ? rng.range(190, 240) : rng.range(16, 66);
    const y = rng() * H;
    ctx.strokeStyle = 'rgba(92,110,66,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-8, 8), y - rng.range(4, 14));
    ctx.stroke();
  }
  // 横向渐隐遮罩，配合飘带 UV（u=横跨路面）
  ctx.globalCompositeOperation = 'destination-in';
  const gx = ctx.createLinearGradient(0, 0, W, 0);
  gx.addColorStop(0.0, 'rgba(0,0,0,0)');
  gx.addColorStop(0.12, 'rgba(0,0,0,0.35)');
  gx.addColorStop(0.24, 'rgba(0,0,0,0.94)');
  gx.addColorStop(0.5, 'rgba(0,0,0,1)');
  gx.addColorStop(0.76, 'rgba(0,0,0,0.94)');
  gx.addColorStop(0.88, 'rgba(0,0,0,0.35)');
  gx.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 溪水（流动波纹） ---------- */
function makeWaterTexture() {
  const S = 512;
  const { canvas, ctx } = mkCanvas(S, S);
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#3f7073');
  g.addColorStop(0.45, '#578b88');
  g.addColorStop(0.7, '#68a09a');
  g.addColorStop(1, '#44797b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('water');
  // 深色水纹
  for (let i = 0; i < 70; i++) {
    const y = rng() * S, x = rng() * S;
    ctx.strokeStyle = 'rgba(20,54,58,0.26)';
    ctx.lineWidth = rng.range(1.5, 5);
    ctx.beginPath();
    for (let k = 0; k <= 80; k += 8) {
      const px = x + k, py = y + Math.sin(k * 0.1 + i) * 5;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // 浅色波光（横向拉长，配合流动方向）
  for (let i = 0; i < 115; i++) {
    const x = rng() * S, y = rng() * S;
    const len = rng.range(16, 85);
    const g2 = ctx.createLinearGradient(x - len / 2, y, x + len / 2, y + rng.range(-4, 4));
    g2.addColorStop(0, 'rgba(222,244,232,0)');
    g2.addColorStop(0.5, 'rgba(228,246,236,0.5)');
    g2.addColorStop(1, 'rgba(222,244,232,0)');
    ctx.strokeStyle = g2;
    ctx.lineWidth = rng.range(1, 4.5);
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.bezierCurveTo(x - len / 6, y - 6, x + len / 6, y + 6, x + len / 2, y + rng.range(-3, 3));
    ctx.stroke();
  }
  // 泡沫点
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = `rgba(240,250,240,${rng.range(0.12, 0.42)})`;
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, rng.range(1, 5), rng.range(0.6, 1.8), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 石墙 / 石台侧面 ---------- */
function makeStoneTexture() {
  const S = 512;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#777b70';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('stone-wall');
  const rows = 8;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rng.range(0, 60);
    while (x < S) {
      const w = rng.range(48, 108);
      const pad = 2;
      const shade = rng.range(-16, 20);
      const base = [150 + shade, 148 + shade, 133 + shade * 0.9];
      ctx.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
      const y = r * rh + pad;
      ctx.beginPath();
      const rr = 5;
      const x0 = x + pad, w0 = w - pad * 2, y0 = y, h0 = rh - pad * 2;
      ctx.moveTo(x0 + rr, y0);
      ctx.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, rr);
      ctx.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, rr);
      ctx.arcTo(x0, y0 + h0, x0, y0, rr);
      ctx.arcTo(x0, y0, x0 + w0, y0, rr);
      ctx.closePath();
      ctx.fill();
      // 石面高光/暗纹
      ctx.fillStyle = 'rgba(255,250,230,0.12)';
      ctx.fillRect(x0 + 4, y0 + 3, w0 - 8, 4);
      ctx.fillStyle = 'rgba(24,30,26,0.16)';
      ctx.fillRect(x0 + 4, y0 + h0 - 7, w0 - 8, 5);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(40,48,40,0.18)' : 'rgba(238,234,214,0.16)';
        ctx.beginPath();
        ctx.ellipse(x0 + rng() * w0, y0 + rng() * h0, rng.range(2, 12), rng.range(1, 4), rng() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      x += w;
    }
  }
  // 青苔
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(92,116,82,${rng.range(0.12, 0.35)})`;
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, rng.range(5, 26), rng.range(2, 7), rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 问剑台台面：环形石板 + 剑纹 ---------- */
function makeArenaTexture() {
  const S = 1024;
  const { canvas, ctx } = mkCanvas(S, S);
  const cx = S / 2, cy = S / 2, R = S / 2;
  const rng = makeRng('arena-floor');
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#8b8d80';
  ctx.fillRect(0, 0, S, S);
  // 同心石板环
  const rings = [0.16, 0.32, 0.5, 0.68, 0.84, 0.985];
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const r0 = rings[ri] * R, r1 = rings[ri + 1] * R;
    const count = 8 + ri * 5;
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2 + ri * 0.31;
      const a1 = ((i + 1) / count) * Math.PI * 2 + ri * 0.31;
      const shade = rng.range(-14, 18);
      const warm = rng.range(-4, 8);
      ctx.fillStyle = `rgb(${(155 + shade + warm) | 0},${(153 + shade) | 0},${(138 + shade - warm) | 0})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r1 - 3, a0 + 0.012, a1 - 0.012);
      ctx.arc(cx, cy, r0 + 3, a1 - 0.012, a0 + 0.012, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(48,52,46,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 石面斑驳
      for (let k = 0; k < 4; k++) {
        const a = lerp(a0, a1, rng()), rr = lerp(r0, r1, rng());
        ctx.fillStyle = rng() > 0.5 ? 'rgba(238,234,216,0.18)' : 'rgba(48,54,46,0.16)';
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, rng.range(6, 24), rng.range(2, 7), a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // 中心圆盘
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.17);
  cg.addColorStop(0, '#c7c2aa');
  cg.addColorStop(0.7, '#b0ad98');
  cg.addColorStop(1, '#8f9184');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(46,50,44,0.6)';
  ctx.lineWidth = 8;
  ctx.stroke();
  // 外圈墨线 + 回纹
  ctx.strokeStyle = 'rgba(40,46,42,0.52)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.91, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(226,220,200,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.885, 0, Math.PI * 2);
  ctx.stroke();
  // 中央剑纹：两柄交叉的剑 + 八卦刻度
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(44,52,48,0.68)';
  ctx.fillStyle = 'rgba(44,52,48,0.68)';
  for (const ang of [-0.68, 0.68]) {
    ctx.save();
    ctx.rotate(ang + Math.PI / 2);
    // 剑身
    ctx.beginPath();
    ctx.moveTo(-9, 128);
    ctx.lineTo(-12, 32);
    ctx.lineTo(-7, -150);
    ctx.lineTo(0, -176);
    ctx.lineTo(7, -150);
    ctx.lineTo(12, 32);
    ctx.lineTo(9, 128);
    ctx.closePath();
    ctx.globalAlpha = 0.5;
    ctx.fill();
    ctx.globalAlpha = 1;
    // 剑格与柄
    ctx.fillRect(-30, 124, 60, 12);
    ctx.fillRect(-7, 136, 14, 52);
    ctx.beginPath();
    ctx.arc(0, 196, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // 环上的篆意刻度
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * R * 0.795, cy + Math.sin(a) * R * 0.795);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42,48,44,0.55)' : 'rgba(42,48,44,0.34)';
    ctx.fillRect(-3, i % 3 === 0 ? -18 : -10, 6, i % 3 === 0 ? 36 : 20);
    ctx.restore();
  }
  // 裂缝与苔痕
  for (let i = 0; i < 36; i++) {
    const a = rng() * Math.PI * 2, rr = rng.range(0.2, 0.95) * R;
    ctx.strokeStyle = 'rgba(40,46,40,0.28)';
    ctx.lineWidth = rng.range(1, 3);
    ctx.beginPath();
    let x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += rng.range(-24, 24); y += rng.range(-24, 24);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2, rr = rng.range(0.55, 0.98) * R;
    ctx.fillStyle = `rgba(86,108,78,${rng.range(0.12, 0.32)})`;
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, rng.range(14, 48), rng.range(5, 16), a, 0, Math.PI * 2);
    ctx.fill();
  }
  // 边缘压暗
  const vg = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
  vg.addColorStop(0, 'rgba(20,26,22,0)');
  vg.addColorStop(1, 'rgba(20,26,22,0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  return mkTex(canvas, { clampEdge: true, aniso: 4 });
}

/* ---------- 粉墙（斑驳白灰） ---------- */
function makePlasterTexture() {
  const S = 256;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#eae3d1';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('plaster');
  for (let i = 0; i < 130; i++) {
    const x = rng() * S, y = rng() * S, r = rng.range(8, 52);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rng() > 0.45;
    g.addColorStop(0, dark ? 'rgba(132,122,100,0.11)' : 'rgba(255,252,240,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 22; i++) {
    const x = rng() * S, y = rng() * S;
    ctx.strokeStyle = 'rgba(96,88,70,0.13)';
    ctx.lineWidth = rng.range(0.8, 2.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + rng.range(-14, 14), y + rng.range(4, 18), x + rng.range(-18, 18), y + rng.range(16, 36), x + rng.range(-10, 10), y + rng.range(30, 60));
    ctx.stroke();
  }
  // 近地处苔痕
  const gg = ctx.createLinearGradient(0, S * 0.72, 0, S);
  gg.addColorStop(0, 'rgba(94,108,78,0)');
  gg.addColorStop(1, 'rgba(94,108,78,0.24)');
  ctx.fillStyle = gg;
  ctx.fillRect(0, S * 0.72, S, S * 0.28);
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 青瓦屋面（瓦垄 + 瓦片层叠） ---------- */
function makeRoofTexture() {
  const S = 256;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#354347';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('roof');
  const cols = 8;
  const cw = S / cols;
  for (let c = 0; c < cols; c++) {
    const x = c * cw;
    const g = ctx.createLinearGradient(x, 0, x + cw, 0);
    g.addColorStop(0, '#2a3639');
    g.addColorStop(0.35, '#4a5a5e');
    g.addColorStop(0.62, '#3d4c50');
    g.addColorStop(1, '#263236');
    ctx.fillStyle = g;
    ctx.fillRect(x + 1, 0, cw - 2, S);
    ctx.fillStyle = 'rgba(190,205,200,0.22)';
    ctx.fillRect(x + cw * 0.35, 0, 3, S);
    ctx.fillStyle = 'rgba(8,12,12,0.35)';
    ctx.fillRect(x + cw - 3, 0, 3, S);
  }
  const rows = 7;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    // 瓦片搭接阴影
    ctx.fillStyle = 'rgba(10,16,16,0.46)';
    ctx.fillRect(0, y + rh - 7, S, 7);
    ctx.fillStyle = 'rgba(203,216,206,0.22)';
    ctx.fillRect(0, y + rh - 10, S, 3);
    // 每列瓦头小弧
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = 'rgba(14,20,20,0.32)';
      ctx.beginPath();
      ctx.ellipse(c * cw + cw / 2, y + rh - 6, cw * 0.38, 5, 0, 0, Math.PI);
      ctx.fill();
    }
  }
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(104,126,102,${rng.range(0.08, 0.25)})`;
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, rng.range(4, 16), rng.range(2, 6), rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 茅草屋面 ---------- */
function makeThatchTexture() {
  const S = 256;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#9a7d4b';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('thatch');
  for (let i = 0; i < 1900; i++) {
    const x = rng() * S, y = rng() * S;
    const len = rng.range(8, 32);
    const shade = rng();
    ctx.strokeStyle = shade > 0.6 ? 'rgba(226,205,154,0.5)' : shade > 0.3 ? 'rgba(132,104,58,0.55)' : 'rgba(70,54,30,0.5)';
    ctx.lineWidth = rng.range(0.8, 2.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-4, 4), y + len);
    ctx.stroke();
  }
  for (let r = 0; r < 5; r++) {
    const y = (r + 0.6) * (S / 5);
    ctx.fillStyle = 'rgba(48,36,20,0.35)';
    ctx.fillRect(0, y, S, 5);
    ctx.fillStyle = 'rgba(232,212,164,0.22)';
    ctx.fillRect(0, y - 4, S, 3);
  }
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 木纹 ---------- */
function makeWoodTexture() {
  const S = 256;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.fillStyle = '#6a4e35';
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng('wood');
  for (let i = 0; i < 90; i++) {
    const y = rng() * S;
    ctx.strokeStyle = rng() > 0.5 ? `rgba(36,24,14,${rng.range(0.1, 0.35)})` : `rgba(160,124,82,${rng.range(0.08, 0.28)})`;
    ctx.lineWidth = rng.range(0.8, 4);
    ctx.beginPath();
    ctx.moveTo(-10, y);
    for (let x = 0; x <= S + 20; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * 0.035 + i) * rng.range(1, 5));
    }
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = 'rgba(40,26,15,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, rng.range(6, 15), rng.range(3, 7), rng() * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  return mkTex(canvas, { repeat: true, aniso: 4 });
}

/* ---------- 暖光窗纸 + 木格 ---------- */
function makeWindowTexture() {
  const S = 128;
  const { canvas, ctx } = mkCanvas(S, S);
  const g = ctx.createRadialGradient(S * 0.5, S * 0.52, 4, S * 0.5, S * 0.52, S * 0.72);
  g.addColorStop(0, '#fff0bc');
  g.addColorStop(0.55, '#eccf8e');
  g.addColorStop(1, '#b58a52');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // 窗纸纤维
  const rng = makeRng('window');
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = 'rgba(140,100,55,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rng() * S, rng() * S);
    ctx.lineTo(rng() * S, rng() * S);
    ctx.stroke();
  }
  // 木格：外框 + 井字/回纹
  ctx.strokeStyle = '#402d1e';
  ctx.lineWidth = 9;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, S - 36, S - 36);
  ctx.lineWidth = 4;
  for (const t of [0.38, 0.62]) {
    ctx.beginPath(); ctx.moveTo(S * t, 18); ctx.lineTo(S * t, S - 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, S * t); ctx.lineTo(S - 18, S * t); ctx.stroke();
  }
  // 小回纹
  ctx.lineWidth = 3;
  for (const [x, y] of [[36, 36], [S - 36, 36], [36, S - 36], [S - 36, S - 36]]) {
    ctx.strokeRect(x - 9, y - 9, 18, 18);
  }
  ctx.fillStyle = 'rgba(255,248,214,0.28)';
  ctx.fillRect(24, 24, S - 48, 10);
  return mkTex(canvas, { clampEdge: true, aniso: 4 });
}

/* ---------- 木门（双扇、门钉、铜环） ---------- */
function makeDoorTexture() {
  const W = 128, H = 256;
  const { canvas, ctx } = mkCanvas(W, H);
  ctx.fillStyle = '#4a3322';
  ctx.fillRect(0, 0, W, H);
  const rng = makeRng('door');
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(28,18,10,0.35)' : 'rgba(150,110,68,0.24)';
    ctx.lineWidth = rng.range(1, 3);
    const x = rng() * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + rng.range(-3, 3), H); ctx.stroke();
  }
  // 门缝 & 边框
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(W / 2 - 3, 0, 6, H);
  ctx.strokeStyle = '#2a1c12';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.strokeStyle = '#8f6d42';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  // 门钉
  for (const side of [0, 1]) {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const x = (side ? W * 0.5 : 0) + 24 + col * 20;
        const y = 54 + row * 44;
        const g = ctx.createRadialGradient(x - 2, y - 2, 0, x, y, 7);
        g.addColorStop(0, '#e3c078');
        g.addColorStop(0.6, '#9d783d');
        g.addColorStop(1, '#4d381d');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // 铜环
  for (const x of [W * 0.5 - 22, W * 0.5 + 22]) {
    ctx.strokeStyle = '#c7a35d';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, H * 0.57, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#4a3a20';
    ctx.beginPath(); ctx.arc(x, H * 0.57 - 14, 5, 0, Math.PI * 2); ctx.fill();
  }
  // 褪色朱漆
  ctx.fillStyle = 'rgba(156,54,38,0.26)';
  ctx.fillRect(24, 24, W - 48, 22);
  return mkTex(canvas, { clampEdge: true, aniso: 4 });
}

/* ---------- 匾额 ---------- */
const signCache = new Map();
export function makeSignTexture(text) {
  if (signCache.has(text)) return signCache.get(text);
  const W = 256, H = 128;
  const { canvas, ctx } = mkCanvas(W, H);
  const rng = makeRng('sign-' + text);
  // 深色木匾
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3d3023');
  g.addColorStop(0.5, '#2b2118');
  g.addColorStop(1, '#1f1811');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(180,140,88,0.12)' : 'rgba(10,8,5,0.25)';
    ctx.lineWidth = rng.range(0.8, 2.2);
    ctx.beginPath();
    ctx.moveTo(0, rng() * H);
    ctx.bezierCurveTo(W * 0.3, rng() * H, W * 0.7, rng() * H, W, rng() * H);
    ctx.stroke();
  }
  // 金边
  ctx.strokeStyle = '#b79354';
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, W - 14, H - 14);
  ctx.strokeStyle = 'rgba(246,224,170,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(15, 15, W - 30, H - 30);
  // 四角云纹小点
  ctx.fillStyle = '#c9a35e';
  for (const [x, y] of [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]]) {
    ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // 题字
  const chars = Array.from(text);
  const maxW = W - 54;
  let fontSize = chars.length <= 2 ? 68 : chars.length === 3 ? 58 : chars.length === 4 ? 50 : 42;
  ctx.font = `600 ${fontSize}px "STKaiti","KaiTi","Kaiti SC","Songti SC","Noto Serif CJK SC","Source Han Serif SC",serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const totalW = Math.min(maxW, chars.length * fontSize * 1.04);
  const spacing = chars.length > 1 ? totalW / (chars.length - 1) : 0;
  const startX = chars.length > 1 ? W / 2 - totalW / 2 : W / 2;
  chars.forEach((ch, i) => {
    const x = startX + spacing * i;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#e8cd8b';
    ctx.fillText(ch, x, H * 0.53);
    ctx.restore();
    ctx.strokeStyle = 'rgba(70,44,20,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeText(ch, x, H * 0.53);
  });
  const t = mkTex(canvas, { clampEdge: true, aniso: 4 });
  signCache.set(text, t);
  return t;
}

/* ---------- 布幡（竖排大字） ---------- */
const bannerCache = new Map();
export function makeBannerTexture(char, tone = 'cream') {
  const key = char + ':' + tone;
  if (bannerCache.has(key)) return bannerCache.get(key);
  const W = 128, H = 256;
  const { canvas, ctx } = mkCanvas(W, H);
  const rng = makeRng('banner-' + key);
  const bg = tone === 'red' ? '#8f3428' : tone === 'jade' ? '#31575a' : '#e8dfc7';
  const fg = tone === 'cream' ? '#26201a' : '#f1e5c9';
  const border = tone === 'cream' ? '#9c3a2c' : '#d9b56d';
  ctx.clearRect(0, 0, W, H);
  // 布面（底部不规则缺口）
  ctx.beginPath();
  ctx.moveTo(8, 6);
  ctx.lineTo(W - 8, 6);
  ctx.lineTo(W - 8, H - 24);
  ctx.lineTo(W - 26, H - 8);
  ctx.lineTo(W - 48, H - 20);
  ctx.lineTo(W - 68, H - 4);
  ctx.lineTo(W - 92, H - 18);
  ctx.lineTo(8, H - 6);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 20; i++) {
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,250,235,0.13)' : 'rgba(50,38,26,0.13)';
    ctx.lineWidth = rng.range(1, 3);
    ctx.beginPath();
    ctx.moveTo(0, rng() * H);
    ctx.lineTo(W, rng() * H);
    ctx.stroke();
  }
  // 边饰
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, W - 24, H - 36);
  ctx.strokeStyle = hexA(border, 0.55);
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 56);
  // 竖排大字
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = Array.from(char);
  const fs = chars.length > 1 ? 62 : 86;
  ctx.font = `700 ${fs}px "STKaiti","KaiTi","Kaiti SC","Songti SC","Noto Serif CJK SC","Source Han Serif SC",serif`;
  const gap = fs * 1.08;
  const startY = H * 0.47 - (chars.length - 1) * gap * 0.5;
  chars.forEach((ch, i) => ctx.fillText(ch, W / 2, startY + i * gap));
  // 朱印
  ctx.fillStyle = tone === 'cream' ? '#a63c2d' : '#e8d6ae';
  const sy = H - 66, sx = W - 44;
  ctx.fillRect(sx - 12, sy - 12, 24, 24);
  ctx.fillStyle = bg;
  ctx.font = '700 15px "STKaiti","KaiTi",serif';
  ctx.fillText('青', sx, sy + 1);
  ctx.restore();
  // 上下木轴
  ctx.fillStyle = '#3d2b1c';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = 'rgba(214,178,112,0.6)';
  ctx.fillRect(0, 0, W, 3);
  const t = mkTex(canvas, { clampEdge: true, aniso: 4 });
  bannerCache.set(key, t);
  return t;
}

/* ---------- 光晕 / 粒子 / 花瓣 ---------- */
function makeGlowTexture() {
  const S = 128;
  const { canvas, ctx } = mkCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

function makePetalTexture() {
  const S = 64;
  const { canvas, ctx } = mkCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-0.5);
  const g = ctx.createLinearGradient(-27, 0, 27, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.bezierCurveTo(-14, -18, 15, -16, 28, 0);
  ctx.bezierCurveTo(14, 14, -14, 16, -28, 0);
  ctx.fill();
  ctx.restore();
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

function makeSoftDot() {
  const S = 64;
  const { canvas, ctx } = mkCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

/* ---------- 招式拖尾贴图（弧光/枪芒） ---------- */
function makeTrailTexture(kind = 'chop') {
  const W = 256, H = 64;
  const { canvas, ctx } = mkCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  if (kind === 'chop') {
    // u 方向 = 挥砍方向，v 方向 = 内外缘；中间亮、边缘淡
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(190,240,255,0)');
    g.addColorStop(0.16, 'rgba(200,246,255,0.38)');
    g.addColorStop(0.5, 'rgba(255,255,248,0.95)');
    g.addColorStop(0.82, 'rgba(176,238,255,0.55)');
    g.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const gv = ctx.createLinearGradient(0, 0, 0, H);
    gv.addColorStop(0, 'rgba(0,0,0,1)');
    gv.addColorStop(0.18, 'rgba(0,0,0,0.55)');
    gv.addColorStop(0.52, 'rgba(0,0,0,0)');
    gv.addColorStop(0.86, 'rgba(0,0,0,0.5)');
    gv.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = gv;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    // 细碎剑芒
    const rng = makeRng('trail-chop');
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(235,252,255,${rng.range(0.2, 0.65)})`;
      ctx.lineWidth = rng.range(0.8, 2.4);
      const y = rng.range(H * 0.2, H * 0.8);
      ctx.beginPath();
      ctx.moveTo(rng.range(10, W * 0.5), y);
      ctx.lineTo(rng.range(W * 0.5, W - 10), y + rng.range(-8, 8));
      ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(190,240,255,0)');
    g.addColorStop(0.1, 'rgba(210,248,255,0.6)');
    g.addColorStop(0.55, 'rgba(255,255,250,0.98)');
    g.addColorStop(0.82, 'rgba(190,242,255,0.7)');
    g.addColorStop(1, 'rgba(170,235,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const gv = ctx.createLinearGradient(0, 0, 0, H);
    gv.addColorStop(0, 'rgba(0,0,0,1)');
    gv.addColorStop(0.38, 'rgba(0,0,0,0.1)');
    gv.addColorStop(0.5, 'rgba(0,0,0,0)');
    gv.addColorStop(0.62, 'rgba(0,0,0,0.1)');
    gv.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = gv;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(W * 0.08, H * 0.47, W * 0.84, 2);
  }
  return mkTex(canvas, { clampEdge: true, aniso: 2 });
}

/* ---------- 圆形渐变假阴影 ---------- */
function makeShadowTexture() {
  const S = 128;
  const { canvas, ctx } = mkCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(18,24,20,0.62)');
  g.addColorStop(0.5, 'rgba(18,24,20,0.36)');
  g.addColorStop(1, 'rgba(18,24,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return mkTex(canvas, { clampEdge: true, aniso: 1 });
}

/* ---------- 外部入口：懒加载全部贴图 ---------- */
export function getTextures() {
  if (TEX.ready) return TEX;
  TEX.sky = makeSky();
  TEX.cloud = makeCloudTexture();
  TEX.terrainDetail = makeTerrainDetail();
  TEX.dirt = makeDirtTexture();
  TEX.water = makeWaterTexture();
  TEX.stone = makeStoneTexture();
  TEX.arena = makeArenaTexture();
  TEX.plaster = makePlasterTexture();
  TEX.roof = makeRoofTexture();
  TEX.thatch = makeThatchTexture();
  TEX.wood = makeWoodTexture();
  TEX.window = makeWindowTexture();
  TEX.door = makeDoorTexture();
  TEX.glow = makeGlowTexture();
  TEX.petal = makePetalTexture();
  TEX.softDot = makeSoftDot();
  TEX.trailChop = makeTrailTexture('chop');
  TEX.trailThrust = makeTrailTexture('thrust');
  TEX.shadow = makeShadowTexture();
  TEX.sign = (text) => makeSignTexture(text);
  TEX.banner = (ch, tone) => makeBannerTexture(ch, tone);
  // 观感天空：仅 guoman 才懒烘焙第二张（青蓝渐变 + 暖云）；wuxia 用默认 TEX.sky，不增加开销
  TEX.skyFor = (lookName) => {
    if (lookName === 'guoman') {
      if (!TEX.skyGuoman) TEX.skyGuoman = makeSky(LOOKS.guoman.sky);
      return TEX.skyGuoman;
    }
    return TEX.sky;
  };
  TEX.ready = true;
  return TEX;
}
