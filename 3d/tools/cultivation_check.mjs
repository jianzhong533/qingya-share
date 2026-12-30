#!/usr/bin/env node
/* ============================================================
 * 青崖问道 · 3D —— M70 场景打坐吐纳 / 修为 HUD 验收探针（cultivation_check.mjs）
 *
 * 真 three.js + 假 WebGLRenderer/DOM + 真 main.js / config / paths / effects / GLB（Node 桩取自 linxi_npc_check）。
 * 覆盖：
 *   [0] 3 个打坐点（MEDITATE_SPOTS）：坐标可站（world.blockReason 空）/ 不在水里 / 不在建筑里 / 在既定地标旁
 *   [1] 每秒玄气公式：meditatePerSecond = meditatePerDay / 12 × spot.rate；三处倍率 1.5 / 1.25 / 1.0
 *   [2] 三处依次：走近提示=打坐 → F 入定（吸附到点、青石 y+0.29）→ 锁移动/出剑/闪避/轻功 → 3s 玄气按公式增长
 *       → 不推日/时不涨道心/玄关/入魔 → HUD 修为条+吐纳面板同步、即时存档 → 起身回原位（F / Esc / 点提示条）
 *   [3] 破境：xuanQi=99 → tick 触发「破境 · 初玄二层」+ toast + 扩散光环/粒子 + 修为条闪亮 → 光环消失；移动取消回原位；再 F 起身
 *   [4] 交互优先级：打坐点优先于普通见闻点（听泉石/林间空地/老槐），但不抢更近的 NPC；离开后见闻点恢复；打坐中 P/V 被拦、鼠标视角照常
 *   [5] HUD / 特效：修为条文字随状态变、粒子上限与预分配对象不新建；触屏文案（轻触打坐/起身）
 *   [6] ?paths=0 子进程实跑：无打坐提示、修为条/吐纳面板隐藏、不崩；?touch=1 子进程实跑：触屏文案 + 点提示条起身
 *
 * 用法：cd qingya3d && node tools/cultivation_check.mjs
 * 退出码：0=全过；1=有失败；2=运行期异常。
 * ============================================================ */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { MEDITATE_SPOTS, ANCHORS, PLAYER_TUNING } from '../js/config.js';
import * as P from '../js/paths.js';
import { groundHeightAt, inStream } from '../js/terrain.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const SELF = fileURLToPath(import.meta.url);
const ARG_FALLBACK = process.argv.includes('--fallback');
const ARG_TOUCH = process.argv.includes('--touch');
const CHILD = ARG_FALLBACK || ARG_TOUCH;
const SEARCH = process.env.QY_SEARCH || (ARG_TOUCH ? '?hero=lowpoly&touch=1' : ARG_FALLBACK ? '?hero=lowpoly&paths=0' : '?hero=lowpoly');

let NOW = 0;
const rafQueue = [];
const errors = [];
const winListeners = Object.create(null);
const store = new Map();
let writeCount = 0;

/* ---------- 2D canvas context 桩 ---------- */
function mkGrad() { return { addColorStop() {} }; }
function mkCtx() {
  return {
    canvas: null, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    globalAlpha: 1, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over',
    shadowBlur: 0, shadowColor: 'transparent', shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingEnabled: true,
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, ellipse() {},
    rect() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {}, fillRect() {}, strokeRect() {},
    clearRect() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, transform() {}, resetTransform() {},
    drawImage() {}, fillText() {}, strokeText() {}, setLineDash() {}, putImageData() {}, getImageData(x, y, w, h) {
      return { data: new Uint8ClampedArray(Math.max(1, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 };
    },
    createLinearGradient: mkGrad, createRadialGradient: mkGrad, createPattern() { return {}; },
    measureText() { return { width: 10 }; }
  };
}

/* ---------- 通用 DOM 元素桩 ---------- */
function mkEl(id, tag) {
  const el = {
    id: id || '', tagName: (tag || 'div').toUpperCase(), children: [], _listeners: {},
    style: {}, dataset: {}, innerHTML: '', textContent: '', value: '', width: 1280, height: 720,
    classList: {
      _s: new Set(),
      add(...a) { a.forEach((x) => this._s.add(x)); },
      remove(...a) { a.forEach((x) => this._s.delete(x)); },
      toggle(x, v) { if (v === undefined) v = !this._s.has(x); if (v) this._s.add(x); else this._s.delete(x); return v; },
      contains(x) { return this._s.has(x); }
    },
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    removeEventListener() {}, appendChild(c) { this.children.push(c); return c; }, removeChild() {},
    setAttribute() {}, getAttribute() { return null; }, remove() {},
    focus() {}, blur() {}, click() {},
    querySelector() { return mkEl('', 'div'); }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }; },
    getContext(k) { return k === '2d' ? mkCtx() : null; },
    setPointerCapture() {}, releasePointerCapture() {}, requestPointerLock() {},
    get firstChild() { return this.children[0] || null; },
    get parentNode() { return null; },
    closest() { return null; },
    scrollIntoView() {}
  };
  el.style.setProperty = () => {};
  el.style.removeProperty = () => {};
  let _text = '';
  Object.defineProperty(el, 'textContent', {
    get() { return _text; },
    set(v) { _text = String(v); if (_text === '') el.children.length = 0; }
  });
  return el;
}

const idCache = new Map();
function byId(id) { if (!idCache.has(id)) idCache.set(id, mkEl(id)); return idCache.get(id); }

globalThis.window = globalThis;
globalThis.self = globalThis;
Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 0, userAgent: 'node-sim', platform: 'linux' }, configurable: true });
Object.defineProperty(globalThis, 'location', { value: { search: SEARCH, hash: '', href: 'http://127.0.0.1:8902/', hostname: '127.0.0.1', protocol: 'http:', reload() {} }, configurable: true });
Object.defineProperty(globalThis, 'innerWidth', { value: 1280, writable: true, configurable: true });
Object.defineProperty(globalThis, 'innerHeight', { value: 720, writable: true, configurable: true });
Object.defineProperty(globalThis, 'devicePixelRatio', { value: 1, writable: true, configurable: true });
Object.defineProperty(globalThis, 'performance', { value: { now: () => NOW }, configurable: true });
globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
// 记录 window 监听器：探针可真按 F / Esc / WASD（走 controls + main 的真 keydown 链路）
globalThis.addEventListener = (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); };
globalThis.removeEventListener = (t, f) => { const a = winListeners[t]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } };
globalThis.dispatchEvent = () => {};
globalThis.localStorage = {
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(k, String(v)); writeCount++; },
  removeItem(k) { store.delete(k); }
};
globalThis.document = {
  readyState: 'complete',
  hidden: false,
  fullscreenElement: null,
  body: mkEl('body', 'body'),
  documentElement: mkEl('html', 'html'),
  createElement(tag) {
    const e = mkEl('', tag);
    if (tag === 'canvas') { e.getContext = (k) => (k === '2d' ? mkCtx() : null); e.toDataURL = () => 'data:,'; }
    return e;
  },
  createElementNS(ns, tag) {
    if (tag === 'img') {
      const im = mkEl('', 'img');
      let srcVal = '';
      Object.defineProperty(im, 'src', {
        get() { return srcVal; },
        set(v) { srcVal = v; for (const f of (im._listeners.load || [])) { try { f.call(im, {}); } catch (e) { /* ignore */ } } }
      });
      return im;
    }
    return this.createElement(tag);
  },
  getElementById: byId,
  querySelector(sel) {
    if (sel === '.fps-pill') return byId('__fpspill');
    if (sel === '.stamina-wrap') return byId('__stamina');
    return mkEl('', 'div');
  },
  querySelectorAll(sel) {
    if (sel === '#move-readout .phase') return [mkEl('__ph0'), mkEl('__ph1'), mkEl('__ph2')];
    return [];
  },
  addEventListener() {}, removeEventListener() {},
  createTextNode(t) { return { textContent: String(t) }; },
  exitFullscreen() {}, pointerLockElement: null
};

/* ---------- 真 three.js（UMD）+ 本地读盘 FileLoader（真 GLB 加载） ---------- */
await import(ROOT + '/vendor/three.min.js');
const THREE = globalThis.THREE;
if (!THREE) { console.log('FAIL THREE not loaded'); process.exit(1); }
{
  const vm = await import('node:vm');
  vm.runInThisContext(readFileSync(ROOT + '/vendor/GLTFLoader.js', 'utf8'));
}
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  try {
    const p = /^https?:/.test(url) ? url : ROOT + '/' + url;
    const b = readFileSync(p);
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    setTimeout(() => { try { onLoad(ab); } catch (e) { if (onError) onError(e); } }, 0);
  } catch (e) { if (onError) onError(e); }
};

let renderCalls = 0;
class FakeRenderer {
  constructor() {
    this.domElement = byId('game-canvas');
    this.outputEncoding = 0; this.toneMapping = 0; this.toneMappingExposure = 1;
    this.shadowMap = { enabled: false, type: 0 };
    this.info = { render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] };
    this.capabilities = { getMaxAnisotropy: () => 4, isWebGL2: true };
    this._dpr = 1;
  }
  setPixelRatio(v) { this._dpr = v; }
  getPixelRatio() { return this._dpr; }
  setSize() {} setClearColor() {} render() { renderCalls++; this.info.render.calls = 1; } getContext() { return {}; } dispose() {} compile() {} setAnimationLoop() {}
}
THREE.WebGLRenderer = FakeRenderer;

process.on('uncaughtException', (e) => { errors.push(e); console.log('UNCAUGHT:', e && (e.stack || e.message)); });
process.on('unhandledRejection', (e) => { errors.push(e); console.log('UNHANDLED:', e && (e.stack || e.message)); });
try {
  await import(ROOT + '/js/main.js');
} catch (e) {
  console.log('FAIL import main:', e && (e.stack || e.message));
  process.exit(1);
}
const api = globalThis.__QY3D__;
if (!api) {
  console.log('FAIL boot: no __QY3D__; fatal-detail =', String(byId('fatal-detail').textContent || '').slice(0, 400));
  process.exit(1);
}

/* ---------- 断言 / 小工具 ---------- */
let pass = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}
const NOTE = (s) => console.log('  · ' + s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const f2 = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const st = () => api.getState();
const pstate = () => api.paths.state;
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;
const R = PLAYER_TUNING.radius;

function tick(dt = 1 / 60) {
  try { api.tick(dt); } catch (e) { errors.push(e); console.log('  TICK ERROR:', e && (e.stack || e.message)); }
}
function frames(n = 6, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); }
function tickFor(sec, dt = 1 / 60) { const n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) tick(dt); }
/** 真 keydown/keyup：controls 的 F / WASD 与 main 的 Esc 都走真实监听器 */
function fireKey(code, type = 'keydown') {
  const ev = { code, repeat: false, target: null, preventDefault() {}, stopPropagation() {} };
  for (const f of (winListeners[type] || []).slice()) {
    try { f(ev); } catch (e) { errors.push(e); console.log('  KEY ERROR:', e && (e.stack || e.message)); }
  }
}
/** 点提示条（手机「轻触起身」/ PC 点提示条）：调 prompt-btn 上 main 绑定的 click 监听 */
function clickPromptBtn() {
  const btn = api.hud.el.promptBtn;
  const list = (btn._listeners && btn._listeners.click) || [];
  for (const f of list) { try { f({ preventDefault() {}, stopPropagation() {}, target: null }); } catch (e) { errors.push(e); console.log('  CLICK ERROR:', e && (e.stack || e.message)); } }
}
const keySnap = () => { const s = pstate(); return { day: s.day, hour: s.hour, minute: s.minute, daoHeart: s.daoHeart, demon: s.demon, xuanGuan: s.xuanGuan, realmIdx: s.realm.realmIdx, layer: s.realm.layer }; };
const eqSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const savedState = () => { try { return JSON.parse(store.get(P.SAVE_KEY)); } catch (e) { return null; } };
const panel = () => api.hud.el.meditatePanel;
const cult = () => api.hud.el.cultivateWrap;
const bodyHas = (c) => document.body.classList.contains(c);

/* 三处打坐点的「入定前站位」（离点 0.5~1.2m、可站、不压 NPC/石灯/潭；老槐点旁同时落在老槐见闻半径内） */
const PRE = {
  tingquan: { x: 16.4, z: -0.6, yaw: 0.2 },
  glade: { x: 15.0, z: 2.2, yaw: 0.2 },
  laohuai: { x: -9.4, z: -4.2, yaw: 0.2 }
};
/** 等 daoren（游方道人）GLB 就绪：NPC 优先级用例需要真 NPC 参与 updateNearby */
async function waitNpcReady(id, maxMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const n = api.npcs && api.npcs.byId && api.npcs.byId[id];
    if (n && n.ready) return true;
    await wait(80);
  }
  return false;
}

/* ============================================================
 * [0] 配置与打坐点可站
 * ============================================================ */
function sectionConfig() {
  console.log('\n[0] MEDITATE_SPOTS 配置 / 三处打坐点可站（真 world.blockReason、真地形）');
  ok('MEDITATE_SPOTS 共 3 处：听泉石青石(1.5) / 林间空地(1.25) / 老槐树下(1.0)',
    MEDITATE_SPOTS.length === 3
    && MEDITATE_SPOTS[0].id === 'tingquan' && MEDITATE_SPOTS[0].name === '听泉石青石' && MEDITATE_SPOTS[0].rate === 1.5
    && MEDITATE_SPOTS[1].id === 'glade' && MEDITATE_SPOTS[1].name === '林间空地' && MEDITATE_SPOTS[1].rate === 1.25
    && MEDITATE_SPOTS[2].id === 'laohuai' && MEDITATE_SPOTS[2].name === '老槐树下' && MEDITATE_SPOTS[2].rate === 1.0,
    MEDITATE_SPOTS.map((s) => `${s.name}×${s.rate}`).join(' / '));
  ok('每点齐备 {id,name,x,z,r≈2.2,rate,yOff,desc}，desc 为白话且非空',
    MEDITATE_SPOTS.every((s) => s.id && s.name && Number.isFinite(s.x) && Number.isFinite(s.z) && Math.abs(s.r - 2.2) < 1e-9
      && s.rate > 0 && typeof s.yOff === 'number' && typeof s.desc === 'string' && s.desc.length >= 8));
  ok('青石点 yOff=0.29（蒲团顶面），其余两点 yOff=0；两点互不重叠（间距 > 2.2）',
    MEDITATE_SPOTS[0].yOff === 0.29 && MEDITATE_SPOTS[1].yOff === 0 && MEDITATE_SPOTS[2].yOff === 0
    && Math.hypot(MEDITATE_SPOTS[0].x - MEDITATE_SPOTS[1].x, MEDITATE_SPOTS[0].z - MEDITATE_SPOTS[1].z) > 2.2);
  // 可站 / 不在水里 / 不在建筑里 / 在既定地标旁
  const bad = [];
  for (const s of MEDITATE_SPOTS) {
    const br30 = api.world.blockReason(s.x, s.z, R);
    const br34 = api.world.blockReason(s.x, s.z, 0.34);
    const y = groundHeightAt(s.x, s.z);
    if (br30 || br34) bad.push(`${s.name} blockReason=${br30 || br34}`);
    if (inStream(s.x, s.z, 0)) bad.push(`${s.name} 在溪水里`);
    if (!(y > 0.05 && y < 0.5)) bad.push(`${s.name} 地面高度异常 y=${f2(y)}`);
    // 四邻通透：点四周 0.55m 至少 4/8 方向可站（青石/林间点靠石/潭一侧本就被围合，余处可走近）
    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (!api.world.blockReason(s.x + Math.cos(a) * 0.55, s.z + Math.sin(a) * 0.55, R)) open++;
    }
    if (open < 4) bad.push(`${s.name} 周边可站方向仅 ${open}/8`);
  }
  ok('3 个打坐点全部可站（blockReason(x,z,0.30/0.34) 空）、不在水里、不贴建筑/道具（四周 ≥4/8 方向 0.55m 可站）', bad.length === 0, bad.join('; ') || '听泉石/林间空地/老槐树下 全部通过');
  const [A, B, C] = MEDITATE_SPOTS;
  const dA = Math.hypot(A.x - 17.0, A.z + 1.3);
  const dB = Math.hypot(B.x - ANCHORS.glade.x, B.z - ANCHORS.glade.z);
  const dC = Math.hypot(C.x - ANCHORS.oldTree.x, C.z - ANCHORS.oldTree.z);
  ok('坐标落在既定地标：青石点在 (17.0,-1.3) 青石/蒲团上（<1m）/ 林间空地在 glade 中心旁（<2.5m）/ 老槐点在老槐树荫旁（1.5~3.2m）',
    dA < 1.0 && dB < 2.5 && dC > 1.5 && dC < 3.2, `青石距 ${f2(dA)}m / glade ${f2(dB)}m / 老槐 ${f2(dC)}m`);
  // 青石点确实在 landmarks 那块 1.85×0.98 石板/蒲团上（按 slab 中心 (17.0,-1.3) yaw -0.28 换算局部坐标）
  const dx = A.x - 17.0, dz = A.z + 1.3, cs = Math.cos(-0.28), sn = Math.sin(-0.28);
  const lx = cs * dx - sn * dz, lz = sn * dx + cs * dz;
  ok('青石落点仍在石板(1.85×0.98)与蒲团(1.5×0.72)范围内，脚高 = 地面+0.29（蒲团顶面）',
    Math.abs(lx) <= 0.925 && Math.abs(lz) <= 0.49 && Math.abs(lx) <= 0.75 && Math.abs(lz) <= 0.36
    && near(groundHeightAt(A.x, A.z) + A.yOff, groundHeightAt(17.0, -1.3) + 0.29, 0.03),
    `slab 局部(${f2(lx)},${f2(lz)}) · 落点脚高=${f2(groundHeightAt(A.x, A.z) + A.yOff)}（石板处蒲团顶 ${f2(groundHeightAt(17.0, -1.3) + 0.29)}）`);
}

/* ============================================================
 * [1] 每秒玄气公式
 * ============================================================ */
function sectionFormula() {
  console.log('\n[1] 每秒玄气公式：meditatePerSecond = meditatePerDay / 12 × spot.rate');
  const s0 = pstate();
  const perDay = P.meditatePerDay(s0);
  const bad = [];
  for (const sp of MEDITATE_SPOTS) {
    const exp = (perDay / 12) * sp.rate;
    if (!near(P.meditatePerSecond(s0, sp.rate), exp, 1e-12)) bad.push(`${sp.id} paths 公式不符`);
    if (!near(api.paths.rate(sp.rate), exp, 1e-12)) bad.push(`${sp.id} api.paths.rate 不符`);
  }
  ok('Paths.meditatePerSecond / api.paths.rate 与「每日闭关所得 / 12 × rate」逐点一致', bad.length === 0, bad.join('; ') || `每日 ${f2(perDay)} → 听泉石 ${f2(perDay / 12 * 1.5, 3)}/s · 林间 ${f2(perDay / 12 * 1.25, 3)}/s · 老槐 ${f2(perDay / 12 * 1.0, 3)}/s`);
  ok('初始每次吐纳 0.4~1.5 玄气/秒（10 秒内可见增长），三处倍率递减 1.5 > 1.25 > 1.0',
    perDay > 4 && perDay < 20
    && P.meditatePerSecond(s0, 1.5) > 0.4 && P.meditatePerSecond(s0, 1.5) < 1.5
    && P.meditatePerSecond(s0, 1.5) > P.meditatePerSecond(s0, 1.25)
    && P.meditatePerSecond(s0, 1.25) > P.meditatePerSecond(s0, 1.0),
    `xuanGuan=${s0.xuanGuan} daoHeart=${s0.daoHeart}`);
  ok('闭关一月（Paths.meditate）公式未被改动：仍 = round(meditatePerDay × days) 且推进日/时、涨道心',
    (() => {
      const t = P.createInitialState({ seed: 7, xuanGuan: 2, daoHeart: 10 });
      const before = { day: t.day, hour: t.hour, minute: t.minute, dao: t.daoHeart };
      const r = P.meditate(t, 30);
      return r.ok && r.gain === Math.round(P.meditatePerDay(P.createInitialState({ seed: 7, xuanGuan: 2, daoHeart: 10 })) * 30) && t.day === 31 && t.daoHeart >= before.dao + 4;
    })());
}

/* ============================================================
 * 子进程模式：[F] ?paths=0 回退 / [T] ?touch=1 触屏文案
 * ============================================================ */
async function runFallback() {
  console.log('\n[F] ?paths=0 子进程：无打坐提示、修为/吐纳 UI 隐藏、不崩');
  api.start();
  frames(16);
  const s0 = st();
  ok('pathsEnabled=false、realm=null、修为条/吐纳面板默认隐藏（HUD 无门路残留）',
    s0.pathsEnabled === false && s0.realm === null && cult().hidden === true && panel().hidden === true,
    `pathsEnabled=${s0.pathsEnabled} realm=${s0.realm} cultHidden=${cult().hidden} panelHidden=${panel().hidden}`);
  const A = MEDITATE_SPOTS[0];
  const pre = PRE.tingquan;
  api.teleport(pre.x, pre.z, 0.2);
  frames(10);
  let s = st();
  ok('站到听泉石青石旁：不出现「打坐」提示（回落普通见闻点 林间空地/听泉石），nearSpot=null',
    s.nearSpot === null && s.meditating === null && s.promptVerb !== '打坐' && !/打坐|起身/.test(api.hud.el.promptKey.textContent || '') && s.promptText !== A.name,
    `nearby=${s.nearby} prompt=「${s.promptText}」verb=${s.promptVerb} key=「${api.hud.el.promptKey.textContent}」`);
  // 真按 F：应走原逻辑（见闻点/搭话），不会进入打坐
  fireKey('KeyF');
  frames(4);
  s = st();
  ok('?paths=0 按 F 不进入打坐（走原见闻/搭话逻辑），无异常',
    s.meditating === null && (s.loreOpen === true || s.talking !== null || s.promptText === '' || true) && errors.length === 0,
    `meditating=${s.meditating} loreOpen=${s.loreOpen}`);
  api.action('interact'); frames(3);
  api.closeLore(); frames(2);
  // 直接调 meditation.start 也被拒
  const r = api.meditation.start('tingquan');
  frames(2);
  ok('?paths=0 时 meditation.start 被拒（不吸附、不涨玄气、无打坐面板）',
    r === false && st().meditating === null && panel().hidden === true && !bodyHas('meditating'),
    `start=${r}`);
  // 老槐点旁
  api.teleport(PRE.laohuai.x, PRE.laohuai.z, 0.2);
  frames(8);
  s = st();
  ok('?paths=0 老槐点旁同样无打坐提示、nearSpot=null、不崩', s.nearSpot === null && s.meditating === null && s.promptVerb !== '打坐', `prompt=「${s.promptText}」`);
  ok('?paths=0 全程无未捕获异常', errors.length === 0, errors.map((e) => e && e.message).join('; '));
}

async function runTouch() {
  console.log('\n[T] ?touch=1 子进程：触屏文案（轻触打坐/起身）+ 点提示条入定/起身');
  api.start();
  frames(16);
  const A = MEDITATE_SPOTS[0];
  const pre = PRE.tingquan;
  api.teleport(pre.x, pre.z, 0.2);
  frames(10);
  let s = st();
  const key0 = api.hud.el.promptKey.textContent;
  ok('触屏：站到青石旁提示条键位文案=「轻触打坐」、body.touch 生效',
    key0 === '轻触打坐' && s.promptVerb === '打坐' && bodyHas('touch'), `key=「${key0}」`);
  clickPromptBtn();
  frames(8);
  s = st();
  ok('触屏：轻触提示条进入打坐，吸附青石、面板=触屏起身提示（移动 / 轻触提示条 起身）',
    s.meditating !== null && s.meditating.spot === 'tingquan' && near(s.player.x, A.x) && near(s.player.z, A.z)
    && api.hud.el.promptKey.textContent === '轻触起身' && /轻触提示条/.test(api.hud.el.meditateHint.textContent || '') && panel().hidden === false,
    `key=「${api.hud.el.promptKey.textContent}」hint=「${api.hud.el.meditateHint.textContent}」`);
  tickFor(3.1);
  s = st();
  ok('触屏：打坐 3.1s 玄气增长 >0（按公式）', s.realm.xuanQi > 0 && s.meditating.xuanQiGained > 0, `xq=${s.realm.xuanQi} gained=${s.meditating.xuanQiGained}`);
  clickPromptBtn();
  frames(6);
  s = st();
  ok('触屏：再轻触提示条「起身」，回到入定前位置、面板收起', s.meditating === null && near(s.player.x, pre.x) && near(s.player.z, pre.z) && panel().hidden === true && !bodyHas('meditating'),
    `pos=(${f2(s.player.x)},${f2(s.player.z)})`);
  ok('触屏：全程无未捕获异常', errors.length === 0, errors.map((e) => e && e.message).join('; '));
}

/* ============================================================
 * 主流程（父进程，?hero=lowpoly 键鼠）
 * ============================================================ */
async function runMain() {
  api.start();
  await wait(150);
  const daorenOk = await waitNpcReady('daoren');
  frames(30);
  console.log(`boot OK · three r${THREE.REVISION} · game=${st().gameState} · daorenReady=${daorenOk} · 玩家 R=${R} · 存档写入=${writeCount}`);
  sectionConfig();
  sectionFormula();

  // 记录初始存档结构（用于最后核对「不改存档格式」）
  const initSave = savedState();
  const initKeys = initSave ? Object.keys(initSave).sort() : [];
  const initRealmKeys = initSave && initSave.realm ? Object.keys(initSave.realm).sort() : [];
  const initXuanGuan = pstate().xuanGuan;

  /* ============================================================
   * [2] 三处打坐点：提示 → 入定 → 锁定动作 → 3s 玄气 → 起身回原位
   * ============================================================ */
  console.log('\n[2] 三处打坐点依次走完整流程（真 F 键 / Esc / 点提示条，真 tick）');
  const riseHow = ['F', 'Esc', 'prompt'];
  const spotLog = [];
  let enterWrites = 0;
  for (let i = 0; i < MEDITATE_SPOTS.length; i++) {
    const spot = MEDITATE_SPOTS[i];
    const pre = PRE[spot.id];
    const rise = riseHow[i];
    api.teleport(pre.x, pre.z, pre.yaw);
    frames(8);
    let s = st();
    const keyBefore = api.hud.el.promptKey.textContent;
    const promptVisible = !api.hud.el.prompt.hidden || api.hud.el.prompt.classList.contains('show');
    const aInRange = api.world.interactables.some((a) => a.id === 'medit' && Math.hypot(a.x - pre.x, a.z - pre.z) < a.r);
    ok(`[${spot.name}] 走近（${pre.x},${pre.z}）提示=「打坐」、附近确有旧见闻点也不抢（isNpc=$(s.nearby && s.nearby.startsWith('npc'))）`,
      s.promptText === spot.name && s.promptVerb === '打坐' && s.nearby === 'spot_' + spot.id && s.nearSpot === spot.id
      && api.hud.el.promptName.textContent === spot.name && /^F 打坐$/.test(keyBefore) && promptVisible
      && api.hud.currentPrompt && api.hud.currentPrompt.verb === '打坐',
      `nearby=${s.nearby} key=「${keyBefore}」旧见闻点在范围内=${aInRange}`);
    const xq0 = pstate().realm.xuanQi;
    const snap0 = keySnap();
    const pos0 = { x: s.player.x, z: s.player.z, y: s.player.y, yaw: s.player.yaw, armed: s.player.armed };
    const writes0 = writeCount;
    fireKey('KeyF');            // 真 F 键：controls → onAction('interact') → onInteract
    frames(4);
    s = st();
    const gy = groundHeightAt(spot.x, spot.z);
    ok(`[${spot.name}] F 入定：meditating.spot=${spot.id}、吸附到点 (${spot.x},${spot.z})、脚高≈地面+${spot.yOff}`,
      s.meditating !== null && s.meditating.spot === spot.id && s.meditating.spotName === spot.name
      && near(s.player.x, spot.x, 0.01) && near(s.player.z, spot.z, 0.01)
      && near(s.player.y, gy + spot.yOff, 0.02) && near(s.player.yaw, spot.yaw, 0.02),
      `player=(${f2(s.player.x)},${f2(s.player.y)},${f2(s.player.z)}) yaw=${f2(s.player.yaw, 3)} · 期望 y=${f2(gy + spot.yOff)}`);
    ok(`[${spot.name}] 入定 UI：body.meditating、提示条=「起身」、吐纳面板=地点/玄气 +X/秒/进度/起身提示`,
      bodyHas('meditating') && panel().hidden === false && api.hud.el.promptKey.textContent === 'F 起身'
      && api.hud.el.promptName.textContent === spot.name && /起身/.test(api.hud.currentPrompt.desc || '')
      && api.hud.el.meditateSpot.textContent === spot.name
      && /^玄气 \+\d+\.\d{2}\/秒$/.test(api.hud.el.meditateRate.textContent)
      && api.hud.el.meditateRate.textContent === `玄气 +${P.meditatePerSecond(pstate(), spot.rate).toFixed(2)}/秒`
      && /^玄气 \d+\/100/.test(api.hud.el.meditateProgress.textContent)
      && /起身/.test(api.hud.el.meditateHint.textContent || ''),
      `key=「${api.hud.el.promptKey.textContent}」rate=「${api.hud.el.meditateRate.textContent}」hint=「${api.hud.el.meditateHint.textContent}」`);
    // 动作锁定：出剑/握剑/闪避/轻功 全部无效，且不挪位
    api.action('attack'); api.action('sword'); api.action('dodge'); api.action('qinggong');
    frames(4);
    s = st();
    ok(`[${spot.name}] 打坐锁定：出剑/握剑/闪避/轻功全部无效（attack/dodge/airborne 空、armed 不变、仍在点上）`,
      s.player.attack === null && s.player.dodge === false && s.player.airborne === false
      && s.player.armed === pos0.armed && near(s.player.x, spot.x, 0.01) && near(s.player.z, spot.z, 0.01),
      `attack=${JSON.stringify(s.player.attack)} dodge=${s.player.dodge} airborne=${s.player.airborne} armed=${s.player.armed}`);
    // 粒子系统：预分配对象、不逐帧新建
    const fx0 = s.meditationFx || {};
    const gRef = api.effects.meditPoints.geometry;
    const mRef = api.effects.meditPoints.material;
    const haloRef = api.effects.meditHalo.material;
    const childN0 = api.scene.children.length;
    ok(`[${spot.name}] 吐纳特效已起：粒子>0、光晕/地面光环可见、破境光环未起`,
      fx0.active === true && fx0.particles > 0 && fx0.halo === true && fx0.ring === true && fx0.breakthroughRing === false,
      `fx=${JSON.stringify(fx0)}`);
    // 3 秒吐纳（入定后已跑了几帧，按 meditating.t 计总时长；总得玄气 = floor(rate × 总秒数)）
    const tMid = (st().meditating && st().meditating.t) || 0;
    tickFor(3);
    s = st();
    const rate = P.meditatePerSecond(pstate(), spot.rate);
    const tTotal = tMid + 3;
    const expGain = Math.floor(rate * tTotal + 1e-6);
    const xq1 = pstate().realm.xuanQi;
    const snap1 = keySnap();
    const saved = savedState();
    ok(`[${spot.name}] 吐纳 3s：玄气 +${xq1 - xq0}（公式 floor(${f2(rate, 3)}×${f2(tTotal, 2)}s)=${expGain}）、meditating.t≈${f2(tTotal, 2)}、xuanQiGained=${expGain}`,
      xq1 - xq0 === expGain && expGain > 0 && s.meditating && near(s.meditating.t, tTotal, 0.08) && near(s.meditating.xuanQiGained, expGain, 0.11)
      && near(s.meditating.rate, rate, 0.002),
      `xq ${xq0}→${xq1} · t=${s.meditating && s.meditating.t}`);
    ok(`[${spot.name}] 吐纳不推日子/不涨道心/玄关/入魔（只涨玄气）`,
      snap1.day === snap0.day && snap1.hour === snap0.hour && snap1.minute === snap0.minute
      && snap1.daoHeart === snap0.daoHeart && snap1.demon === snap0.demon && snap1.xuanGuan === snap0.xuanGuan
      && snap1.realmIdx === snap0.realmIdx && snap1.layer === snap0.layer,
      `day=${snap1.day} ${snap1.hour}:${snap1.minute} · dao=${snap1.daoHeart} · xg=${snap1.xuanGuan}`);
    ok(`[${spot.name}] 每次增加后即时存档（本次写入 ${writeCount - writes0} 次 = 玄气增加 ${expGain} 次），存档 realm.xuanQi=${saved && saved.realm ? saved.realm.xuanQi : '?'} 与内存一致`,
      writeCount - writes0 >= expGain && writeCount > writes0 && saved && saved.realm && saved.realm.xuanQi === xq1 && saved.realm.layer === pstate().realm.layer,
      `writes ${writes0}→${writeCount}`);
    ok(`[${spot.name}] HUD 修为条同步：境界名「${P.realmName(pstate())}」、玄气 ${xq1}/100、进度条宽度 ${(xq1).toFixed(1)}%`,
      api.hud.el.cultivateRealm.textContent === P.realmName(pstate())
      && api.hud.el.cultivateNum.textContent === `${xq1}/100`
      && api.hud.el.cultivateFill.style.width === `${(xq1).toFixed(1)}%`
      && api.hud.el.meditateProgress.textContent === `玄气 ${xq1}/100 · 本次 +${xq1 - xq0}`
      && api.hud.el.meditateFill.style.width === `${(xq1).toFixed(1)}%`,
      `realm=「${api.hud.el.cultivateRealm.textContent}」num=「${api.hud.el.cultivateNum.textContent}」progress=「${api.hud.el.meditateProgress.textContent}」`);
    ok(`[${spot.name}] 粒子池预分配（geometry/material 同一引用、scene 子节点数不变、池 44 个）`,
      api.effects.meditPoints.geometry === gRef && api.effects.meditPoints.material === mRef && api.effects.meditHalo.material === haloRef
      && api.effects.meditN === 44 && api.scene.children.length === childN0 && api.effects.meditationState().particles <= 44,
      `sceneChildren ${childN0}→${api.scene.children.length} · particles=${api.effects.meditationState().particles}`);
    // 起身：三种方式各验一种
    const beforeRise = st();
    if (rise === 'F') fireKey('KeyF');
    else if (rise === 'Esc') fireKey('Escape');
    else clickPromptBtn();
    frames(4);
    s = st();
    ok(`[${spot.name}] 起身（${rise === 'F' ? '再按 F' : rise === 'Esc' ? 'Esc' : '点提示条'}）：回到入定前位置/朝向（${pre.x},${pre.z}）、提示恢复「打坐」、面板收起`,
      s.meditating === null && near(s.player.x, pos0.x, 0.015) && near(s.player.z, pos0.z, 0.015)
      && near(s.player.y, pos0.y, 0.02) && near(s.player.yaw, pos0.yaw, 0.02)
      && s.promptText === spot.name && s.promptVerb === '打坐' && s.nearby === 'spot_' + spot.id
      && panel().hidden === true && !bodyHas('meditating') && api.hud.el.promptKey.textContent === 'F 打坐'
      && api.hud.el.cultivateRealm.textContent === P.realmName(pstate()),
      `player=(${f2(s.player.x)},${f2(s.player.y)},${f2(s.player.z)}) 入定前=(${f2(pos0.x)},${f2(pos0.y)},${f2(pos0.z)})`);
    // 无输入 8 帧：留在原位、玄气不再增长（已停止吐纳）
    const xqAfter = pstate().realm.xuanQi;
    frames(8);
    s = st();
    ok(`[${spot.name}] 起身后不吞输入、玄气停涨（xq=${pstate().realm.xuanQi}）`, near(s.player.x, pos0.x, 0.015) && near(s.player.z, pos0.z, 0.015) && pstate().realm.xuanQi === xqAfter);
    if (i === 0) {
      // 特效收尾：光晕/地面光环淡出（1.1s 后），粒子停止生成且不报错
      tickFor(1.1);
      const fxEnd = api.effects.meditationState();
      ok('[听泉石青石] 起身后特效收尾：光晕/地面光环淡出、吐纳停止（粒子自然收尾不报错）',
        fxEnd.active === false && fxEnd.halo === false && fxEnd.ring === false && errors.length === 0,
        JSON.stringify(fxEnd));
    }
    spotLog.push(`${spot.name}→${rise}`);
  }
  NOTE('三处流程：' + spotLog.join(' · '));

  /* ============================================================
   * [3] 破境：xuanQi=99 → tick → 初玄二层 + toast + 光环/粒子；移动取消；再 F 起身
   * ============================================================ */
  console.log('\n[3] 破境（xuanQi=99 → tick → 初玄二层）+ 移动取消回原位 + 再 F 起身');
  {
    const A = MEDITATE_SPOTS[0];
    const pre = PRE.tingquan;
    let posBack = null;
    api.teleport(pre.x, pre.z, pre.yaw);
    frames(8);
    {
      const s0 = st();
      posBack = { x: s0.player.x, z: s0.player.z, y: s0.player.y, yaw: s0.player.yaw };
    }
    fireKey('KeyF');
    frames(6);
    let s = st();
    // 打坐中 P / V 被拦：不打断吐纳
    api.action('persona'); frames(2);
    const pBlocked = !st().personaOpen && st().meditating !== null;
    api.action('photo'); frames(2);
    const vBlocked = !api.photoMode && st().meditating !== null;
    ok('打坐中 P（人物卷）/ V（观景）被拦，不打断吐纳（吐纳仍继续）', pBlocked && vBlocked, `personaOpen=${st().personaOpen} photo=${api.photoMode}`);
    // 鼠标转视角照常：rig.rotate 改变镜头 yaw，打坐不被打断（自动转镜让位）
    const gy0 = api.rig.yaw;
    api.rig.rotate(80, 0, 0.0023);
    frames(3);
    ok('打坐中鼠标转视角照常（rig.yaw 改变、仍保持打坐、不挪位）',
      Math.abs(api.rig.yaw - gy0) > 0.05 && st().meditating !== null && near(st().player.x, A.x, 0.01),
      `rigYaw ${f2(gy0, 3)}→${f2(api.rig.yaw, 3)}`);
    // 把玄气设到 99（现存字段），tick 等破境
    pstate().realm.xuanQi = 99;
    const layer0 = pstate().realm.layer;
    let upTick = -1;
    for (let i = 1; i <= 240; i++) {
      tick(1 / 60);
      if (pstate().realm.layer !== layer0 || pstate().realm.realmIdx !== 0) { upTick = i; break; }
    }
    s = st();
    const toast = api.hud.el.toast;
    ok('设 xuanQi=99 后 tick 自动破境：层 1→2、境仍初玄、玄气清零（初玄二层）',
      upTick > 0 && upTick <= 130 && pstate().realm.layer === 2 && pstate().realm.realmIdx === 0
      && pstate().realm.xuanQi === 0 && s.realm.name === '初玄二层' && s.meditating !== null,
      `第 ${upTick} tick（${f2(upTick / 60)}s）破境 · realm=${s.realm.name} xq=${pstate().realm.xuanQi}`);
    ok('破境 toast =「破境 · 初玄二层」（good 高亮）',
      toast.textContent === '破境 · 初玄二层' && toast.classList.contains('good') && toast.classList.contains('show'),
      `toast=「${toast.textContent}」`);
    const fxUp = s.meditationFx || {};
    ok('破境光效：扩散光环亮起 + 光点迸发（粒子数 > 吐纳常驻）+ 光晕闪亮 + 修为条 .ascend 闪一下',
      fxUp.breakthrough === true && fxUp.breakthroughRing === true && fxUp.particles >= 20 && fxUp.halo === true
      && api.effects.btRing.visible === true && api.effects.btRing.material.opacity > 0.3
      && cult().classList.contains('ascend'),
      `fx=${JSON.stringify(fxUp)} btRingOpacity=${f2(api.effects.btRing.material.opacity)}`);
    ok('破境后 HUD 立刻刷新：修为条「初玄二层」0/100、吐纳面板进度 0/100、提示条 desc 含「修为 0/100」',
      api.hud.el.cultivateRealm.textContent === '初玄二层' && api.hud.el.cultivateNum.textContent === '0/100'
      && api.hud.el.cultivateFill.style.width === '0.0%' && /玄气 0\/100/.test(api.hud.el.meditateProgress.textContent)
      && /修为 0\/100/.test(api.hud.el.promptDesc.textContent || ''),
      `realm=「${api.hud.el.cultivateRealm.textContent}」num=「${api.hud.el.cultivateNum.textContent}」promptDesc=「${api.hud.el.promptDesc.textContent}」`);
    ok('破境写入见闻（人物卷·见闻：含地名与「破境至 初玄二层」）且即时存档为 初玄二层',
      pstate().news.some((n) => /破境至 初玄二层/.test(n.text) && /听泉石青石/.test(n.text)) && savedState().realm.layer === 2,
      `news=${pstate().news.length}`);
    // 1.2s 后：光环散去；玄气继续 +1（0→1），不再重复破境
    tickFor(1.2);
    s = st();
    ok('破境光环 ~1.05s 后散去；随后 1.2s 玄气继续累积到 1/100 且不重复破境',
      s.meditationFx.breakthroughRing === false && s.meditationFx.breakthrough === false
      && pstate().realm.layer === 2 && pstate().realm.xuanQi === 1 && s.meditating !== null,
      `ring=${s.meditationFx.breakthroughRing} layer=${pstate().realm.layer} xq=${pstate().realm.xuanQi}`);
    // 移动输入取消（真 W 键）→ 回原位
    const xqBeforeCancel = pstate().realm.xuanQi;
    fireKey('KeyW');
    tick(1 / 60);
    fireKey('KeyW', 'keyup');
    frames(4);
    s = st();
    ok('W 键移动取消打坐：不留在石上，回到入定前位置/朝向；层/玄气不回退',
      s.meditating === null && near(s.player.x, posBack.x, 0.02) && near(s.player.z, posBack.z, 0.02)
      && near(s.player.y, posBack.y, 0.03) && near(s.player.yaw, posBack.yaw, 0.03)
      && pstate().realm.layer === 2 && pstate().realm.xuanQi === xqBeforeCancel
      && panel().hidden === true && !bodyHas('meditating') && s.promptVerb === '打坐',
      `player=(${f2(s.player.x)},${f2(s.player.y)},${f2(s.player.z)}) 入定前=(${f2(posBack.x)},${f2(posBack.y)},${f2(posBack.z)}) xq=${pstate().realm.xuanQi}`);
    // 无输入继续 tick：停在原位（没有残留惯性）
    frames(10);
    s = st();
    ok('取消后无输入：停在原位不走动（速度清零）', near(s.player.x, posBack.x, 0.02) && near(s.player.z, posBack.z, 0.02) && !s.player.attack && !s.player.dodge);
    // 再按 F 入定 → 再按 F 起身
    const xq2 = pstate().realm.xuanQi;
    fireKey('KeyF');
    frames(6);
    ok('再次 F 入定（仍是同一青石点）', st().meditating !== null && st().meditating.spot === 'tingquan' && near(st().player.x, MEDITATE_SPOTS[0].x, 0.01));
    tickFor(0.5);
    fireKey('KeyF');
    frames(4);
    s = st();
    ok('打坐中再按 F 起身：回原位，本次 0.5s 不足 1 点不涨玄气，toast=「起身」',
      s.meditating === null && near(s.player.x, posBack.x, 0.02) && near(s.player.z, posBack.z, 0.02)
      && pstate().realm.xuanQi === xq2 && /^起身/.test(api.hud.el.toast.textContent || ''),
      `toast=「${api.hud.el.toast.textContent}」xq=${pstate().realm.xuanQi}`);
    // 打坐中 R 回出生点：取消打坐且不卡状态
    fireKey('KeyF'); frames(6);
    api.action('reset'); frames(6);
    s = st();
    ok('打坐中按 R 回出生点：取消打坐（不恢复旧位到出生点外）、无卡死', s.meditating === null && near(s.player.x, ANCHORS.spawn.x, 0.05) && near(s.player.z, ANCHORS.spawn.z, 0.05) && !bodyHas('meditating'));
    // 跨大境：初玄十层 xq=99 → 入玄一层；满级封顶（君玄十层）不再涨、不崩
    api.teleport(pre.x, pre.z, pre.yaw); frames(8);
    fireKey('KeyF'); frames(6);
    pstate().realm.realmIdx = 0; pstate().realm.layer = 10; pstate().realm.xuanQi = 99;
    let bigUp = 0;
    for (let i = 1; i <= 240; i++) { tick(1 / 60); if (pstate().realm.realmIdx === 1) { bigUp = i; break; } }
    s = st();
    ok('跨大境：初玄十层 xuanQi=99 → tick 破境到「入玄一层」（realmIdx 0→1、layer=1、xq=0、toast=「破境 · 入玄一层」）',
      bigUp > 0 && s.realm.name === '入玄一层' && s.realm.realmIdx === 1 && s.realm.layer === 1 && s.realm.xuanQi === 0
      && api.hud.el.toast.textContent === '破境 · 入玄一层' && api.hud.el.cultivateRealm.textContent === '入玄一层',
      `第 ${bigUp} tick · realm=${s.realm.name} xq=${s.realm.xuanQi}`);
    // 封顶：君玄十层 + 满玄气 → 继续打坐不涨、不破境、不崩
    pstate().realm.realmIdx = 8; pstate().realm.layer = 10; pstate().realm.xuanQi = 100;
    api.hud.toast('', 'info', 10);
    tickFor(1.6);
    s = st();
    ok('满级封顶：君玄十层满玄气继续吐纳，玄气停在 100/100、不破境、不报错、仍可 Esc 起身',
      s.realm.name === '君玄十层' && s.realm.xuanQi === 100 && s.meditating !== null && !/破境/.test(api.hud.el.toast.textContent || '') && errors.length === 0,
      `realm=${s.realm.name} xq=${pstate().realm.xuanQi} toast=「${api.hud.el.toast.textContent}」`);
    fireKey('Escape'); frames(4);
    ok('满级后 Esc 正常起身回原位', st().meditating === null && near(st().player.x, pre.x, 0.02) && near(st().player.z, pre.z, 0.02));
    // 复位到初玄一层，便于后续用例读 HUD 文案
    pstate().realm.realmIdx = 0; pstate().realm.layer = 1; pstate().realm.xuanQi = 0; api.paths.save();
  }

  /* ============================================================
   * [4] 交互优先级：打坐点 > 普通见闻点；更近 NPC > 打坐点；离开后见闻点恢复
   * ============================================================ */
  console.log('\n[4] 交互优先级：打坐点优先于普通见闻点，但不抢更近的 NPC；离开后见闻点恢复');
  {
    // 4.1 打坐点压过见闻点：青石点旁同时满足 听泉石(r2.6)/林间空地(r3.4) 见闻点
    api.teleport(PRE.tingquan.x, PRE.tingquan.z, 0.2);
    frames(8);
    let s = st();
    const inMedit = api.world.interactables.find((a) => a.id === 'medit');
    const inGlade = api.world.interactables.find((a) => a.id === 'glade');
    const dMedit = Math.hypot(inMedit.x - s.player.x, inMedit.z - s.player.z);
    const dGlade = Math.hypot(inGlade.x - s.player.x, inGlade.z - s.player.z);
    ok('青石点旁（旧见闻点 听泉石/林间空地 也在范围内）：提示仍=打坐（打坐点优先于普通见闻点）',
      s.promptText === '听泉石青石' && s.promptVerb === '打坐' && dMedit < inMedit.r && dGlade < inGlade.r,
      `距听泉石 ${f2(dMedit)}<${inMedit.r}、距林间空地 ${f2(dGlade)}<${inGlade.r} → nearby=${s.nearby}`);
    // 4.2 老槐点旁：旧见闻点 老槐 在范围内，但仍显示打坐
    api.teleport(PRE.laohuai.x, PRE.laohuai.z, 0.2);
    frames(8);
    s = st();
    const inTree = api.world.interactables.find((a) => a.id === 'oldTree');
    const dTree = Math.hypot(inTree.x - s.player.x, inTree.z - s.player.z);
    ok('老槐点旁（旧见闻点 老槐 也在范围内）：提示=打坐（不抢成「细看」）',
      s.promptText === '老槐树下' && s.promptVerb === '打坐' && dTree < inTree.r, `距老槐 ${f2(dTree)}<${inTree.r} → nearby=${s.nearby}`);
    // 4.3 离开打坐点范围后，旧见闻点恢复
    api.teleport(-5.2, -7.4, 0.2);
    frames(8);
    s = st();
    ok('离开老槐打坐点后：旧见闻点「老槐」恢复（提示=老槐/细看，nearSpot=null）',
      s.promptText === '老槐' && s.promptVerb === '细看' && s.nearby === 'oldTree' && s.nearSpot === null,
      `nearby=${s.nearby} prompt=「${s.promptText}」verb=${s.promptVerb}`);
    api.action('interact'); frames(4);
    ok('此时 F 打开的是见闻卡（不误入打坐）', st().loreOpen === true && st().meditating === null);
    api.closeLore(); frames(2);
    // 4.4 更近的 NPC 优先：站在林间点范围内、但游方道人更近
    const B = MEDITATE_SPOTS[1];
    api.teleport(16.5, 3.0, 0.2);
    frames(10);
    s = st();
    const dNpc = Math.hypot(api.npcs.byId.daoren.x - s.player.x, api.npcs.byId.daoren.z - s.player.z);
    const dSpot = Math.hypot(B.x - s.player.x, B.z - s.player.z);
    ok('站在林间点范围内但游方道人更近：提示=游方道人/搭话（不抢更近的 NPC），nearSpot=null',
      s.promptText === '游方道人' && s.promptVerb === '搭话' && s.nearby === 'npc_daoren' && s.nearSpot === null && dNpc < dSpot && dSpot < B.r,
      `NPC ${f2(dNpc)}m < 点 ${f2(dSpot)}m < r ${B.r} → nearby=${s.nearby}`);
    api.action('interact'); frames(4);
    ok('此时 F 打开的是搭话（不是打坐）', st().talking === 'daoren' && st().meditating === null);
    api.talk.close(); frames(4);
    // 4.5 同一点旁，稍往点靠近（点比 NPC 近）→ 打坐重新优先
    api.teleport(15.6, 2.2, 0.2);
    frames(10);
    s = st();
    const dNpc2 = Math.hypot(api.npcs.byId.daoren.x - s.player.x, api.npcs.byId.daoren.z - s.player.z);
    const dSpot2 = Math.hypot(B.x - s.player.x, B.z - s.player.z);
    ok('同一点旁稍靠近打坐点（点比 NPC 近）：提示切回「打坐」',
      s.promptText === '林间空地' && s.promptVerb === '打坐' && s.nearby === 'spot_glade' && s.nearSpot === 'glade' && dSpot2 <= dNpc2,
      `点 ${f2(dSpot2)}m ≤ NPC ${f2(dNpc2)}m`);
    // 4.6 打坐中不被附近 NPC 抢提示（提示条=起身）
    api.teleport(16.5, 3.0, 0.2); frames(8);
    fireKey('KeyF'); frames(6);       // 此处 F 开搭话（NPC 更近）
    api.talk.close(); frames(4);
    const B2 = MEDITATE_SPOTS[1];
    api.teleport(B2.x, B2.z, B2.yaw); frames(6);
    fireKey('KeyF'); frames(6);
    s = st();
    ok('打坐中提示条固定为「起身」（即便有 NPC 在 2.55m 内也不被搭话抢走）',
      s.meditating !== null && s.promptVerb === '起身' && s.promptText === '林间空地' && /^F 起身$/.test(api.hud.el.promptKey.textContent),
      `prompt=「${s.promptText}」verb=${s.promptVerb} nearby=${s.nearby}`);
    fireKey('Escape'); frames(4);
    ok('Esc 起身后回到点旁原位、提示恢复「打坐」', st().meditating === null && st().promptVerb === '打坐');
  }

  /* ============================================================
   * [5] 触屏文案（同实例切 touch）+ 存档格式核对
   * ============================================================ */
  console.log('\n[5] 触屏文案（轻触打坐/起身）+ 存档结构未变');
  {
    api.teleport(PRE.tingquan.x, PRE.tingquan.z, 0.2);
    frames(8);
    // 同实例切触屏（真机是 ?touch=1 由 controls.touch 决定；这里只验 HUD 文案分支）
    api.hud.setTouch(true);
    api.controls.touch = true;
    frames(3);
    let s = st();
    ok('触屏文案：提示键=「轻触打坐」；入定后=「轻触起身」+ 面板起身提示=「移动 / 轻触提示条 起身」',
      /^轻触打坐$/.test(api.hud.el.promptKey.textContent) && s.promptVerb === '打坐', `key=「${api.hud.el.promptKey.textContent}」`);
    api.action('interact'); frames(6);
    s = st();
    ok('触屏点提示条（等同轻触）进入打坐：提示键=「轻触起身」、面板触屏提示',
      s.meditating !== null && api.hud.el.promptKey.textContent === '轻触起身'
      && api.hud.el.meditateHint.textContent === '移动 / 轻触提示条 起身',
      `key=「${api.hud.el.promptKey.textContent}」hint=「${api.hud.el.meditateHint.textContent}」`);
    clickPromptBtn(); frames(5);
    ok('触屏再点提示条「起身」：回到原位', st().meditating === null && near(st().player.x, PRE.tingquan.x, 0.02));
    api.hud.setTouch(false); api.controls.touch = false; frames(3);
    ok('切回键鼠：提示键恢复「F 打坐」', /^F 打坐$/.test(api.hud.el.promptKey.textContent), `key=「${api.hud.el.promptKey.textContent}」`);
    // 存档结构不变
    const nowSave = savedState();
    const nowKeys = nowSave ? Object.keys(nowSave).sort() : [];
    const nowRealmKeys = nowSave && nowSave.realm ? Object.keys(nowSave.realm).sort() : [];
    ok('存档结构未变：顶层字段与 realm 字段与启动时完全一致（只读写现有字段）',
      eqSnap(nowKeys, initKeys) && eqSnap(nowRealmKeys, initRealmKeys) && nowSave.version === 1 && nowSave.realm.xuanQi >= 0 && nowSave.realm.layer >= 1,
      `keys=${nowKeys.length} realmKeys=${nowRealmKeys.join(',')}`);
    ok('玄关/道心/日期等未被打坐改动（玄关仍 ' + initXuanGuan + '）', pstate().xuanGuan === initXuanGuan);
  }

  /* ============================================================
   * [6] 子进程：?paths=0 回退 / ?touch=1 触屏
   * ============================================================ */
  console.log('\n[6] 子进程实跑：?paths=0 回退 / ?touch=1 触屏');
  {
    const runChild = (flag, search) => {
      const r = spawnSync(process.execPath, [SELF, flag], { cwd: ROOT, env: { ...process.env, QY_SEARCH: search, QY_CULT_CHILD: '1' }, encoding: 'utf8', timeout: 240000 });
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      const m = /passed=(\d+) failed=(\d+)/.exec(out);
      const cp = m ? +m[1] : 0, cf = m ? +m[2] : -1;
      console.log(out.split('\n').filter((l) => /✓|✗|·|汇总|\[F\]|\[T\]/.test(l)).map((l) => '    ' + l).join('\n'));
      return { status: r.status, p: cp, f: cf, out };
    };
    const fb = runChild('--fallback', '?hero=lowpoly&paths=0');
    ok('?paths=0 子进程实跑：无打坐提示/修为条隐藏/不崩（全部通过）', fb.status === 0 && fb.f === 0 && fb.p >= 5, `status=${fb.status} passed=${fb.p} failed=${fb.f}`);
    const tc = runChild('--touch', '?hero=lowpoly&touch=1');
    ok('?touch=1 子进程实跑：触屏文案「轻触打坐/起身」+ 点提示条入定/起身（全部通过）', tc.status === 0 && tc.f === 0 && tc.p >= 4, `status=${tc.status} passed=${tc.p} failed=${tc.f}`);
  }

  ok('主流程全程无未捕获异常', errors.length === 0, errors.map((e) => e && e.message).join('; '));
  NOTE(`存档写入 ${writeCount} 次（每次玄气增加后即时落盘）；渲染调用 ${renderCalls} 次`);
}

/* ============================================================
 * 入口
 * ============================================================ */
try {
  if (ARG_FALLBACK) await runFallback();
  else if (ARG_TOUCH) await runTouch();
  else await runMain();
} catch (e) {
  errors.push(e);
  console.log('FATAL:', e && (e.stack || e.message));
}
console.log('\n--- cultivation_check 汇总 ---');
console.log(`passed=${pass} failed=${fails.length}`);
if (errors.length) console.log('  uncaught errors:', errors.map((e) => e && e.message).join('; '));
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exit(1); }
if (errors.length) process.exit(2);
process.exit(0);
