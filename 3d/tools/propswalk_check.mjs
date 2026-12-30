/* propswalk_check.mjs — 道具碰撞瘦身 / 贴边滑行收尾探针（M52）
 *
 * 用真 three.js + 假 WebGLRenderer/DOM 在 Node 里启动真 main.js → 真 world.js + props.js
 * （DOM/WebGL 桩与 tools/simcheck.mjs 同一套思路；不加载 GLB，摆放表/碰撞照常生效）。
 *
 * 报告：
 *   1) 碰撞清单：旧版(gonggyoux) / 现行 的实例数、带碰撞实例、碰撞体数、去除/收小/保留清单、
 *      碰撞投影面积（障碍+玩家半径）、旧卡脚点直穿（旧版被挡 → 新版可走）；
 *   2) 主路路线：出生点 → 古井 → 药圃 → 茶坊 → 宗祠 → 山门 → 正殿 → 演武场 → 试剑石，
 *      三种口径对比：之前(旧碰撞+旧滑行+R0.34) / 仅瘦身(新碰撞+旧滑行+R0.30) / 现在(新碰撞+新滑行+R0.30)；
 *      统计每段 接触帧、硬停帧、最小步进、是否到达；
 *   3) 滑行专项：45° 顶正殿墙、正撞/擦碰石灯、45° 贴推车、绕青铜香炉、45° 顶边界/溪岸；
 *      指标：切向速度保留比、硬停帧、法向抖动(mm)、是否穿入；
 *   4) 不穿大件：奔跑冲撞大件/超大单步；起点重叠（盒心/圆心/溪心/界外）能否推出。
 *
 * 用法：node tools/propswalk_check.mjs
 *       （QY_SEARCH 可传 '?look=guoman' 等，本探针不依赖观感；退出码 0 = 断言全过）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ANCHORS, PLAYER_TUNING } from '../js/config.js';
import { streamCenterX, inStream, isOnBridge } from '../js/terrain.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const QROOT = path.resolve(HERE, '..');
const OLD_PROPS = path.resolve(QROOT, '../art/props_collision/props_before_m56.js');
const NEW_PROPS = path.resolve(QROOT, 'js/props.js');
const SEARCH = process.env.QY_SEARCH || '';
process.chdir(QROOT);

let NOW = 0;
const rafQueue = [];
const errors = [];
const failures = [];
let passCount = 0;
function check(name, cond, detail = '') {
  if (cond) { passCount++; console.log(`  ✓ ${name}${detail ? '  ' + detail : ''}`); }
  else { failures.push(name + (detail ? '  ' + detail : '')); console.log(`  ✗ ${name}${detail ? '  ' + detail : ''}`); }
}
const fmt = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v));

/* ============================================================
 * DOM / WebGL 桩（同 tools/simcheck.mjs）
 * ============================================================ */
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
globalThis.setTimeout = () => 0;
globalThis.clearTimeout = () => {};
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = () => {};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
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

await import('../vendor/three.min.js');
const THREE = globalThis.THREE;
if (!THREE) { console.log('FAIL THREE not loaded'); process.exit(1); }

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
  setSize() {} setClearColor() {} render() {} getContext() { return {}; } dispose() {} compile() {} setAnimationLoop() {}
}
THREE.WebGLRenderer = FakeRenderer;

process.on('uncaughtException', (e) => { errors.push(e); console.log('UNCAUGHT:', e && (e.stack || e.message)); });
process.on('unhandledRejection', (e) => { errors.push(e); console.log('UNHANDLED:', e && (e.stack || e.message)); });
try {
  await import('../js/main.js');
} catch (e) {
  console.log('FAIL import main:', e && (e.stack || e.message));
  process.exit(1);
}
const api = globalThis.__QY3D__;
if (!api || !api.world || !api.props) {
  console.log('FAIL boot: no __QY3D__/world/props');
  process.exit(1);
}
const world = api.world;
const R = PLAYER_TUNING.radius;
const R_OLD = 0.34;           // 瘦身前 PLAYER_TUNING.radius（旧 config 值）
const DT = 1 / 60;
const WALK_SPEED = PLAYER_TUNING.walkSpeed;
const RUN_SPEED = PLAYER_TUNING.runSpeed;
console.log(`boot OK · three r${THREE.REVISION} · 玩家半径 R=${R}（旧 R=${R_OLD}）· W=${WALK_SPEED} / Shift=${RUN_SPEED} m/s · world.colliders=${world.colliders.length} · props=${api.props.colliderCount()}`);

/* ============================================================
 * 0) 工具：解析摆位表、构建碰撞体、净空
 * ============================================================ */
function parsePlacements(file) {
  const s = readFileSync(file, 'utf8');
  const marker = 'export const PROP_PLACEMENTS = ';
  const start = s.indexOf(marker);
  if (start < 0) throw new Error('PROP_PLACEMENTS not found: ' + file);
  let i = start + marker.length, depth = 0, end = -1, quote = null, esc = false;
  for (; i < s.length; i++) {
    const ch = s[i];
    if (quote) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '[' || ch === '{' || ch === '(') depth++;
    else if (ch === ']' || ch === '}' || ch === ')') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  if (end < 0) throw new Error('unterminated PROP_PLACEMENTS: ' + file);
  return new Function('return ' + s.slice(start + marker.length, end))();
}
function specsOf(p) { return p.colliders || (p.collider ? [p.collider] : []); }
function buildCols(list) {
  const out = [];
  for (const p of list) for (const s of specsOf(p)) {
    out.push(s.type === 'box'
      ? { type: 'box', x: s.x, z: s.z, hw: s.hw, hd: s.hd, yaw: s.yaw || 0 }
      : { type: 'circle', x: s.x !== undefined ? s.x : p.x, z: s.z !== undefined ? s.z : p.z, r: s.r });
  }
  return out;
}
function colSig(c) { return c.type === 'box' ? `盒 ${c.hw}×${c.hd}` : `r${c.r}`; }
function playerSweptArea(cols, r) {
  let a = 0;
  for (const c of cols) {
    if (c.type === 'circle') a += Math.PI * (c.r + r) ** 2;
    else a += (2 * c.hw + 2 * r) * (2 * c.hd + 2 * r) - (4 - Math.PI) * r * r;
  }
  return a;
}
function clearanceTo(col, x, z, r) {
  if (col.type === 'circle') return Math.hypot(x - col.x, z - col.z) - col.r - r;
  const cs = Math.cos(col.yaw || 0), sn = Math.sin(col.yaw || 0);
  const dx = x - col.x, dz = z - col.z;
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const ex = Math.max(Math.abs(lx) - col.hw, 0), ez = Math.max(Math.abs(lz) - col.hd, 0);
  return Math.hypot(ex, ez) - r;
}
function minClearanceTo(col, trail, r) {
  let m = Infinity, at = -1;
  for (let i = 0; i < trail.length; i++) {
    const c = clearanceTo(col, trail[i].x, trail[i].z, r);
    if (c < m) { m = c; at = i; }
  }
  return { min: m, at };
}
function findCol(x, z, type) {
  const c = world.colliders.find((k) => (type ? k.type === type : true) && Math.abs(k.x - x) < 0.02 && Math.abs(k.z - z) < 0.02);
  if (!c) throw new Error(`collider not found at (${x},${z})`);
  return c;
}
function debugNear(label, x, z, cols, r) {
  const near = cols.map((c) => ({ c, cl: clearanceTo(c, x, z, r) })).filter((k) => k.cl < 0.25).sort((a, b) => a.cl - b.cl);
  console.log(`  [debug ${label}] (${x},${z},R=${r}) → ${near.length ? near.slice(0, 5).map((k) => `${k.c.type === 'box' ? 'box' : 'circle'}@(${fmt(k.c.x)},${fmt(k.c.z)}) ${k.c.type === 'box' ? `${k.c.hw}×${k.c.hd} yaw${fmt(k.c.yaw || 0)}` : 'r' + k.c.r} 净空 ${fmt(k.cl * 1000, 0)}mm`).join(' | ') : '无（可走）'}`);
}

const oldPlacements = parsePlacements(OLD_PROPS);
const afterPlacements = parsePlacements(NEW_PROPS);
const oldCols = buildCols(oldPlacements);
const afterCols = buildCols(afterPlacements);
const savedCols = world.colliders.slice();
const propColSet = new Set(api.props.colliderRecords.map((r) => r.col));
const runtimePropCols = api.props.colliderRecords.map((r) => r.col);
const npcColSet = new Set((api.npcs ? api.npcs.list : []).map((n) => n.collider).filter(Boolean));
const npcCols = savedCols.filter((c) => npcColSet.has(c));
// 静态场景碰撞（建筑/树/石/水岸摆件等，非道具、非 NPC）+ 运行时道具碰撞（87）
const staticCols = savedCols.filter((c) => !propColSet.has(c) && !npcColSet.has(c));
const currentCols = staticCols.concat(runtimePropCols);
const beforeCols = staticCols.concat(oldCols);
const npcNote = `NPC 占位 ${npcCols.length} 个（r0.36，动态；路线/滑行测试按静态场景排除，实际行走时 NPC 会移动）`;
console.log(`world.colliders=${savedCols.length} = 静态场景 ${staticCols.length} + 道具 ${runtimePropCols.length} + NPC ${npcCols.length}；${npcNote}`);

function withColliders(cols, fn) {
  world.colliders.length = 0;
  for (const c of cols) world.colliders.push(c);
  try { return fn(); } finally {
    world.colliders.length = 0;
    for (const c of savedCols) world.colliders.push(c);
  }
}

/* 旧版 moveWithCollision（gonggyoux/3d/js/world.js）：整步 → 单独 X → 单独 Z，步长 0.16 */
function oldMove(x, z, dx, dz, r = R) {
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / 0.16));
  const sx = dx / steps, sz = dz / steps;
  let px = x, pz = z, blocked = null;
  for (let i = 0; i < steps; i++) {
    let moved = false;
    if (!world.blockReason(px + sx, pz + sz, r)) { px += sx; pz += sz; moved = true; }
    else {
      if (sx !== 0 && !world.blockReason(px + sx, pz, r)) { px += sx; moved = true; }
      if (sz !== 0 && !world.blockReason(px, pz + sz, r)) { pz += sz; moved = true; }
    }
    if (!moved) { blocked = world.blockReason(px + sx, pz + sz, r) || 'solid'; break; }
  }
  return { x: px, z: pz, blocked };
}
const newMove = (x, z, dx, dz, r = R) => world.moveWithCollision(x, z, dx, dz, r);

/* ============================================================
 * 1) 碰撞清单 before / after
 * ============================================================ */
console.log('\n=== 1. 碰撞清单 before / after ===');
const oldMap = new Map(oldPlacements.map((p) => [p.id, p]));
const newMap = new Map(afterPlacements.map((p) => [p.id, p]));
const removed = [], shrunk = [], same = [], added = [];
const shrinkGroups = new Map();
for (const p of afterPlacements) {
  const o = oldMap.get(p.id);
  if (!o) { added.push(p.id); continue; }
  const os = specsOf(o), ns = specsOf(p);
  if (!os.length && !ns.length) continue;
  if (os.length && !ns.length) { removed.push({ id: p.id, key: p.key, old: os, x: o.x, z: o.z }); continue; }
  if (!os.length && ns.length) { added.push(p.id); continue; }
  if (JSON.stringify(os) !== JSON.stringify(ns)) {
    shrunk.push({ id: p.id, key: p.key, old: os, now: ns });
    const gk = `${p.key} | ${os.map(colSig).join('+')} → ${ns.map(colSig).join('+')}`;
    if (!shrinkGroups.has(gk)) shrinkGroups.set(gk, []);
    shrinkGroups.get(gk).push(p.id);
  } else same.push(p.id);
}
const nOldInst = oldPlacements.length, nNewInst = afterPlacements.length;
const nOldWith = oldPlacements.filter((p) => specsOf(p).length).length;
const nNewWith = afterPlacements.filter((p) => specsOf(p).length).length;
console.log(`实例 ${nOldInst} → ${nNewInst}；带碰撞实例 ${nOldWith} → ${nNewWith}；道具碰撞体 ${oldCols.length} → ${afterCols.length}`);
console.log(`world.colliders 总数（静态场景 ${staticCols.length} + NPC ${npcCols.length} + 道具）: ${staticCols.length + npcCols.length + oldCols.length} → ${savedCols.length}（道具 ${oldCols.length} → ${afterCols.length}）`);
console.log(`运行时 props.colliderCount()=${api.props.colliderCount()}（应与 after=${afterCols.length} 一致）`);
check('实例数 129→128（M68b 删掉与山门重复的 paifang 牌楼）、其余坐标/模型未动', nOldInst === 129 && nNewInst === 128 && added.length === 0);
check('道具碰撞体 115 → 85（带碰撞实例 113 → 84；M68b 删 paifang 2 盒）', oldCols.length === 115 && afterCols.length === 85 && nOldWith === 113 && nNewWith === 84);
check('运行时 props 碰撞数与摆位表一致（85）', api.props.colliderCount() === afterCols.length);

console.log(`\n[去除碰撞] ${removed.length} 件（仅去掉碰撞字段，保留摆位/模型）:`);
const remGroups = new Map();
for (const r of removed) {
  const k = `${r.key}（${r.old.map(colSig).join('+')}）`;
  if (!remGroups.has(k)) remGroups.set(k, []);
  remGroups.get(k).push(r.id);
}
for (const [k, ids] of remGroups) console.log(`  - ${k} ×${ids.length}: ${ids.join(', ')}`);

console.log(`\n[收小碰撞] ${shrunk.length} 件（按 模型 | 旧 → 新 ×数量）:`);
for (const [k, ids] of shrinkGroups) console.log(`  ~ ${k} ×${ids.length}${ids.length <= 4 ? ': ' + ids.join(', ') : ''}`);

console.log(`\n[保留不变] ${same.length} 件（大件/围栏/建筑）: ${same.join(', ')}`);

const areaBefore = playerSweptArea(oldCols, R_OLD);
const areaAfter = playerSweptArea(afterCols, R);
console.log(`\n道具碰撞投影面积（障碍 + 玩家半径；旧 R=${R_OLD} / 新 R=${R}）: ${fmt(areaBefore, 1)} m² → ${fmt(areaAfter, 1)} m²（${fmt((1 - areaAfter / areaBefore) * 100, 1)}% ↓）`);

/* 旧卡脚点直穿：旧碰撞下被挡的小件中心，新碰撞下应可走（用真实 blockReason） */
const oldBlockedAtCenter = removed.filter((r) => withColliders(beforeCols, () => world.blockReason(r.x, r.z, R_OLD) !== null)).length;
const newWalkAtCenter = removed.filter((r) => world.blockReason(r.x, r.z, R) === null).length;
const sampleBlocked = removed.filter((r) => world.blockReason(r.x, r.z, R) !== null).map((r) => `${r.id}(${r.x},${r.z})=${world.blockReason(r.x, r.z, R)}`);
console.log(`旧卡脚点直穿（${removed.length} 个被去碰撞的小件中心）: 旧碰撞下被挡 ${oldBlockedAtCenter}/${removed.length} → 新碰撞下可走 ${newWalkAtCenter}/${removed.length}`);
if (sampleBlocked.length) console.log('  新版中心仍被别的障碍挡住:', sampleBlocked.join(' '));
check('去碰撞小件中心：旧版全被挡、新版可直穿', oldBlockedAtCenter === removed.length && newWalkAtCenter === removed.length);

/* ============================================================
 * 2) 主路路线
 * ============================================================ */
console.log('\n=== 2. 主路路线（真 world + props；沿 PATHS 土路/石阶折线，W 常速） ===');
const SOUTH_VILLAGE_TO_ANCESTRAL = [
  [-4.66, -0.75], [-4.64, 0.35], [-6.2, 1.0], [-6.85, 2.2], [-8.03, 4.4], [-7.75, 5.8], [-7.6, 7.0], [-7.65, 7.7], [-8.45, 8.75], [-9.6, 9.9],
  [-9.8, 11.2], [-9.95, 12.0], [-10.2, 13.6], [-10.45, 15.0], [-10.62, 16.2], [-10.78, 17.0], [-10.95, 18.8], [-11.55, 20.6],
  [-12.15, 22.2], [-13.0, 23.8], [-13.2, 25.8], [-12.4, 27.3], [-10.8, 27.9], [-8.8, 27.9], [-6.9, 27.1], [-5.8, 26.0],
  [-4.8, 25.0], [-3.2, 24.6], [-1.6, 24.4], [-0.5, 24.3]
];
const SOUTH_ANCESTRAL_TO_VILLAGE = [
  [-1.6, 24.4], [-3.2, 24.6], [-4.8, 25.0], [-5.8, 26.0], [-6.9, 27.1], [-8.8, 27.9], [-10.8, 27.9], [-12.4, 27.3],
  [-13.2, 25.8], [-13.0, 23.8], [-12.15, 22.2], [-11.55, 20.6], [-10.95, 18.8], [-10.78, 17.0], [-10.62, 16.2],
  [-10.45, 15.0], [-10.2, 13.6], [-9.95, 12.0], [-9.8, 11.2]
];
const SOUTH_GATE_TO_VILLAGE = [
  [-9.6, 9.9], [-8.45, 8.75], [-7.65, 7.7], [-7.6, 7.0], [-7.75, 5.8], [-8.03, 4.4], [-6.85, 2.2], [-6.2, 1.0],
  [-4.64, 0.35], [-4.66, -0.75], [-4.84, -1.54]
];
const NORTH_PATH = [
  [-11.1, -5.2], [-11.2, -7.6], [-11.0, -9.8], [-10.9, -11.8], [-11.1, -14.0], [-10.6, -16.4], [-9.8, -18.8],
  [-8.0, -21.4], [-6.4, -23.2], [-6.3, -24.6], [-4.0, -25.0]
];
const TO_SECT = [
  [-4.0, -26.0], [-6.6, -26.0], [-9.8, -27.2], [-12.2, -28.2], [-13.9, -30.2], [-14.6, -32.8], [-14.6, -35.0], [-14.6, -35.8],
  [-14.6, -38.9], [-14.6, -42.9], [-14.6, -44.0], [-14.6, -48.5], [-14.6, -49.6], [-14.6, -54.1], [-14.6, -55.5], [-14.6, -58.0],
  [-10.8, -59.4], [-9.9, -64.5], [-10.8, -69.6], [-14.6, -71.0], [-14.6, -74.8], [-14.6, -77.5], [-14.6, -80.2]
];
const ROUTE_LEGS = [
  { name: '古井', visit: [-3.6, -1.95], waypoints: [[-6.85, 2.2], [-6.2, 1.0], [-4.64, 0.35], [-4.66, -0.75], [-4.84, -1.54], [-3.85, -1.85], [-3.6, -1.95]] },
  { name: '药圃', visit: [-15.6, -2.0], waypoints: [[-4.84, -1.54], [-7.8, -3.2], [-11.0, -3.0], [-14.2, -2.3], [-15.35, -2.0], [-15.6, -2.0]] },
  { name: '茶坊', visit: [2.15, 4.9], waypoints: [[-15.35, -2.0], [-14.2, -2.3], [-11.0, -3.0], [-7.8, -3.2], [-4.84, -1.54], [-2.5, 0.0], [0.2, 1.8], [1.5, 2.1], [1.8, 3.5], [2.15, 4.9]] },
  { name: '宗祠', visit: [-0.5, 24.3], waypoints: [[1.8, 3.5], [1.5, 2.1], [0.2, 1.8], [-2.5, 0.0], [-4.84, -1.54], ...SOUTH_VILLAGE_TO_ANCESTRAL] },
  { name: '山门', visit: [-9.8, 11.2], waypoints: [...SOUTH_ANCESTRAL_TO_VILLAGE] },
  { name: '正殿', visit: [-14.6, -80.2], waypoints: [...SOUTH_GATE_TO_VILLAGE, [-7.8, -3.2], [-11.0, -3.0], ...NORTH_PATH, ...TO_SECT] },
  { name: '演武场', visit: [1.0, -68.0], waypoints: [[-14.6, -77.5], [-14.6, -74.8], [-14.6, -71.0], [-10.8, -69.6], [-4.9, -68.0], [-2.2, -68.0], [1.0, -68.0]] },
  { name: '试剑石', visit: [-2.5, -58.9], waypoints: [[-2.2, -68.0], [-4.9, -68.0], [-3.2, -62.5], [-2.5, -60.4], [-2.5, -58.9]] }
];
const allWaypoints = [];
for (const leg of ROUTE_LEGS) for (const wp of leg.waypoints) allWaypoints.push([leg.name, wp[0], wp[1]]);
const blockedWps = withColliders(currentCols, () => allWaypoints.filter(([, x, z]) => world.blockReason(x, z, R) !== null));
console.log(`路线折线点 ${allWaypoints.length} 个（不含 NPC 占位）：静态被挡 ${blockedWps.length} 个${blockedWps.length ? ' → ' + blockedWps.map(([n, x, z]) => `${n}(${x},${z}):${withColliders(currentCols, () => world.blockReason(x, z, R))}`).join(' ') : ''}`);
const seenWp = new Set();
for (const [, x, z] of blockedWps) {
  const key = `${x},${z}`;
  if (seenWp.has(key)) continue;
  seenWp.add(key);
  const near = withColliders(currentCols, () => world.colliders.map((c) => ({ c, cl: clearanceTo(c, x, z, R) })).filter((k) => k.cl < 1.2).sort((a, b) => a.cl - b.cl));
  console.log(`    (${x},${z}) 附近碰撞体: ${near.slice(0, 8).map((k) => `${k.c.type === 'box' ? 'box' : 'circle'}@(${fmt(k.c.x)},${fmt(k.c.z)}) ${k.c.type === 'box' ? `${k.c.hw}×${k.c.hd} yaw${fmt(k.c.yaw || 0)}` : 'r' + k.c.r} 净空${fmt(k.cl * 1000, 0)}mm`).join(' | ')}`);
}
check('主路折线点全部可走（R=0.30，不含 NPC 占位）', blockedWps.length === 0);

function simulateRoute(moveFn, radius) {
  let cur = { x: ANCHORS.spawn.x, z: ANCHORS.spawn.z };
  const legs = [];
  for (const leg of ROUTE_LEGS) {
    let frames = 0, contact = 0, hard = 0, stalled = 0, minRatio = 1, aborted = false, stuck = 0;
    const contactAt = [];
    const contactCells = new Map();
    for (const [tx, tz] of leg.waypoints) {
      let guard = 0;
      while (guard++ < 2400) {
        const dx = tx - cur.x, dz = tz - cur.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.08) break;
        const ux = dx / dist, uz = dz / dist;
        const req = Math.min(WALK_SPEED * DT, dist);
        const sx = ux * req, sz = uz * req;
        if (world.blockReason(cur.x + sx, cur.z + sz, radius)) {
          contact++;
          if (contactAt.length < 3) contactAt.push(`(${cur.x.toFixed(1)},${cur.z.toFixed(1)})`);
          const ck = `${Math.round(cur.x * 2) / 2},${Math.round(cur.z * 2) / 2}`;
          contactCells.set(ck, (contactCells.get(ck) || 0) + 1);
        }
        const res = moveFn(cur.x, cur.z, sx, sz, radius);
        const moved = Math.hypot(res.x - cur.x, res.z - cur.z);
        if (res.blocked) hard++;
        if (req >= WALK_SPEED * DT * 0.95) minRatio = Math.min(minRatio, moved / req);
        cur.x = res.x; cur.z = res.z; frames++;
        if (moved < req * 0.25) {
          stalled++; stuck++;
          if (stuck > 90) { aborted = true; break; }
        } else stuck = 0;
      }
      if (aborted) break;
    }
    const [vx, vz] = leg.visit;
    const distToVisit = Math.hypot(cur.x - vx, cur.z - vz);
    const hot = [...contactCells.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k}×${n}`).join(' ');
    legs.push({ name: leg.name, arrived: distToVisit <= 0.35, distToVisit, frames, contact, hard, stalled, minRatio, aborted, contactAt, hot, pos: [cur.x, cur.z] });
  }
  return { x: cur.x, z: cur.z, legs };
}

const MODES = [
  { id: 'before', name: '之前（旧碰撞+旧滑行+R0.34）', cols: staticCols.concat(oldCols), r: R_OLD, move: oldMove },
  { id: 'lean', name: '仅瘦身（新碰撞+旧滑行+R0.30）', cols: currentCols, r: R, move: oldMove },
  { id: 'now', name: '现在（新碰撞+新滑行+R0.30）', cols: currentCols, r: R, move: newMove }
];
const routeResults = {};
for (const m of MODES) {
  const res = withColliders(m.cols, () => simulateRoute(m.move, m.r));
  routeResults[m.id] = res;
  const arrived = res.legs.filter((l) => l.arrived).length;
  const totalContact = res.legs.reduce((n, l) => n + l.contact, 0);
  const totalHard = res.legs.reduce((n, l) => n + l.hard, 0);
  const totalStalled = res.legs.reduce((n, l) => n + l.stalled, 0);
  const totalFrames = res.legs.reduce((n, l) => n + l.frames, 0);
  const minRatio = Math.min(...res.legs.map((l) => l.minRatio));
  console.log(`\n[${m.name}] 到达 ${arrived}/${res.legs.length} 段 · 总帧 ${totalFrames}（${fmt(totalFrames * DT, 1)}s）· 接触帧 ${totalContact} · 硬停帧 ${totalHard} · 减速帧(<50%) ${totalStalled} · 最小步进比 ${fmt(minRatio, 2)}`);
  for (const l of res.legs) {
    console.log(`  ${l.arrived ? '✓' : '✗'} ${l.name.padEnd(4, '　')} pos=(${l.pos[0].toFixed(2)},${l.pos[1].toFixed(2)}) 距目标 ${fmt(l.distToVisit)}m · ${l.frames}帧 · 接触 ${l.contact}${l.hot ? '〔' + l.hot + '〕' : ''} · 硬停 ${l.hard} · 最小步进比 ${fmt(l.minRatio, 2)}${l.aborted ? ' · 卡死中止' : ''}`);
  }
}
const nowRoute = routeResults.now;
check('现在：主路 8 个目标全部到达', nowRoute.legs.every((l) => l.arrived));
check('现在：主路无硬停（blocked=0）', nowRoute.legs.every((l) => l.hard === 0), `hard=${nowRoute.legs.reduce((n, l) => n + l.hard, 0)}`);
check('现在：主路最小步进比 ≥ 0.95（不被减速卡住）', Math.min(...nowRoute.legs.map((l) => l.minRatio)) >= 0.95);

/* ============================================================
 * 3) 滑行专项
 * ============================================================ */
console.log('\n=== 3. 滑行专项（之前 / 仅瘦身 / 现在） ===');
function runMotion(mode, x0, z0, ux, uz, speed, frames) {
  return withColliders(mode.cols, () => {
    let x = x0, z = z0;
    const trail = [{ x, z }];
    let hard = 0, firstHard = -1, obstructed = 0, firstContact = -1, lastContact = -1;
    for (let i = 0; i < frames; i++) {
      const step = speed * DT;
      if (world.blockReason(x + ux * step, z + uz * step, mode.r)) { if (firstContact < 0) firstContact = i; lastContact = i; }
      const res = mode.move(x, z, ux * step, uz * step, mode.r);
      if (res.blocked) { hard++; if (firstHard < 0) firstHard = i; }
      x = res.x; z = res.z;
      if (world.blockReason(x, z, mode.r)) obstructed++;
      trail.push({ x, z });
    }
    return { trail, hard, firstHard, obstructed, firstContact, lastContact };
  });
}
function fit(target) { return target.find((m) => m.id === 'now'); }

/* --- 3a) 45° 顶正殿前墙（大盒；法线 +Z、切向 -X） --- */
const hallCol = findCol(-14.6, -84.98, 'box');
const HALL_FRONT = -84.98 + 3.75;
function wallTest(mode, name, opts) {
  const { x0, z0, ux, uz, speed, frames, n, t, col, refIdx } = opts;
  const run = runMotion(mode, x0, z0, ux, uz, speed, frames);
  // 只统计「贴边滑行窗口」：首次接触后 → 最后一次直线候选仍被挡的帧（离开障碍后恢复输入方向，不算抖动）
  const i0 = Math.max((run.firstContact < 0 ? 0 : run.firstContact) + 2, 1);
  const endIdx = run.lastContact >= 0 ? Math.min(run.lastContact + 1, run.trail.length - 1) : run.trail.length - 1;
  let tanSum = 0, latMin = Infinity, latMax = -Infinity, rev = 0, prevDt = 0, latPrev = null, latStepMax = 0;
  for (let i = i0 + 1; i <= endIdx; i++) {
    const a = run.trail[i - 1], b = run.trail[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const dt = dx * t.x + dz * t.z;
    const lat = (b.x - col.x) * n.x + (b.z - col.z) * n.z;
    latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    if (latPrev !== null) latStepMax = Math.max(latStepMax, Math.abs(lat - latPrev));
    latPrev = lat;
    tanSum += dt;
    if (dt * prevDt < -1e-9) rev++;
    if (Math.abs(dt) > 1e-6) prevDt = dt;
  }
  const nFrames = Math.max(1, endIdx - i0);
  const tanSpeed = Math.abs(tanSum) / (nFrames * DT);
  const cl = minClearanceTo(col, run.trail, mode.r);
  return {
    run, tanSpeed, retention: tanSpeed / speed, latJitter: latMax - latMin, latStepMax, rev,
    clearance: cl.min, obstructed: run.obstructed, hard: run.hard,
    contactWindow: [run.firstContact, endIdx],
    final: run.trail[run.trail.length - 1]
  };
}
const wallOpts = {
  x0: -13.0, z0: -79.0, ux: -Math.SQRT1_2, uz: -Math.SQRT1_2, speed: 2.0, frames: 120,
  n: { x: 0, z: 1 }, t: { x: -1, z: 0 }, col: hallCol
};
const wallRes = {};
for (const m of MODES) wallRes[m.id] = wallTest(m, m.name, wallOpts);
console.log('\n[45° 顶正殿前墙] 输入 (-0.707,-0.707)*2.0m/s ×2.0s；墙 z=-80.93 接触，切向 -X');
for (const m of MODES) {
  const r = wallRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact} · 切向速度 ${fmt(r.tanSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 法向抖动 ${fmt(r.latJitter * 1000, 2)}mm · 反向 ${r.rev} 次 · 硬停 ${r.hard} 帧 · 穿入 ${r.obstructed} 帧 · 最小净空 ${fmt(r.clearance * 1000, 1)}mm`);
}
{
  const r = wallRes.now;
  check('45° 顶墙：切向速度保留 ≥ 0.5×输入', r.retention >= 0.5);
  check('45° 顶墙：硬停 0 帧、不穿墙（穿入 0、净空 ≥ -2mm）', r.hard === 0 && r.obstructed === 0 && r.clearance >= -0.002);
  check('45° 顶墙：贴墙不抖（法向波动 ≤ 3mm、无反向）', r.latJitter <= 0.003 && r.rev === 0, `jitter=${fmt(r.latJitter * 1000, 2)}mm rev=${r.rev}`);
  check('45° 顶墙：确实沿 -X 滑行（x 前进 > 1.0m）', (-r.final.x) - 13.0 > 1.0, `x=${fmt(r.final.x)}`);
}

/* --- 3b) 45° 贴推车滑行（斜盒 yaw=1.10，真实木板车 handcart @ (-5,12)） --- */
const cartCol = findCol(-5.0, 12.0, 'box');
const CART_YAW = 1.10;
const cartN = { x: Math.sin(CART_YAW), z: Math.cos(CART_YAW) };        // 外法线（+Z 局部 → 世界）
const cartT = { x: Math.cos(CART_YAW), z: -Math.sin(CART_YAW) };       // 切向（+X 局部 → 世界）
// 从 +n 侧（东北）45° 斜撞长边中段，再沿 -t（西北）滑行；起点避开西侧石狮/稻草人
const cartUx = (-cartN.x - cartT.x) / Math.SQRT2, cartUz = (-cartN.z - cartT.z) / Math.SQRT2;
const cartLx0 = 0.9, cartGap = cartCol.hd + R + 0.9;
const cartStart = {
  x: -5.0 + cartLx0 * cartT.x + cartGap * cartN.x,
  z: 12.0 + cartLx0 * cartT.z + cartGap * cartN.z
};
if (process.env.PW_DEBUG === '1') {
  for (const m of MODES) debugNear('贴推车起点·' + m.id, cartStart.x, cartStart.z, m.cols, m.r);
  debugNear('正撞石灯起点·now', 14.95, 0.9, currentCols, R);
  debugNear('正撞石灯起点·before', 14.95, 0.9, staticCols.concat(oldCols), R_OLD);
  debugNear('擦碰石灯起点·now', 14.95, 0.55, currentCols, R);
  debugNear('擦碰石灯起点·before', 14.95, 0.55, staticCols.concat(oldCols), R_OLD);
  debugNear('home 角停点·before', -7.69, 7.73, staticCols.concat(oldCols), R_OLD);
  debugNear('home 角停点·lean', -7.73, 7.73, currentCols, R);
  debugNear('home 角候选·lean', -7.70, 7.72, currentCols, R);
  debugNear('home 角·now', -7.69, 7.73, currentCols, R);
}
const cartOpts = {
  x0: cartStart.x, z0: cartStart.z, ux: cartUx, uz: cartUz, speed: 2.0, frames: 100,
  n: cartN, t: cartT, col: cartCol
};
const cartRes = {};
for (const m of MODES) cartRes[m.id] = wallTest(m, m.name, cartOpts);
console.log(`\n[贴推车滑行] 木板车 (-5,12) yaw=1.10 · 45° 撞长边（n=(${fmt(cartN.x)},${fmt(cartN.z)})，切向 t=(${fmt(cartT.x)},${fmt(cartT.z)})）· 起点 (${fmt(cartStart.x)},${fmt(cartStart.z)})`);
for (const m of MODES) {
  const r = cartRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact}~${r.run.lastContact} · 切向速度 ${fmt(r.tanSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 法向帧间跳变 ${fmt(r.latStepMax * 1000, 2)}mm（总变化 ${fmt(r.latJitter * 1000, 0)}mm，含绕盒角）· 反向 ${r.rev} 次 · 硬停 ${r.hard} 帧 · 穿入 ${r.obstructed} 帧 · 最小净空 ${fmt(r.clearance * 1000, 1)}mm · 终 (${fmt(r.final.x)},${fmt(r.final.z)})`);
}
// 只取「仍压在车板长边投影内」的贴边帧：此时法向应恒定；离开长边后绕盒角，法向自然变化（非抖动）
function cartFaceMetrics(run, mode) {
  const cs = Math.cos(cartCol.yaw || 0), sn = Math.sin(cartCol.yaw || 0);
  const steps = [];
  for (let i = run.firstContact; i <= run.lastContact && i + 1 < run.trail.length; i++) {
    const a = run.trail[i], b = run.trail[i + 1];
    const lxa = (a.x - cartCol.x) * cs - (a.z - cartCol.z) * sn;
    const lxb = (b.x - cartCol.x) * cs - (b.z - cartCol.z) * sn;
    if (Math.abs(lxa) <= cartCol.hw + 0.03 && Math.abs(lxb) <= cartCol.hw + 0.03) steps.push([a, b]);
  }
  let latMin = Infinity, latMax = -Infinity, tanSum = 0, rev = 0, prevDt = 0;
  for (const [a, b] of steps) {
    const lat = (b.x - cartCol.x) * cartN.x + (b.z - cartCol.z) * cartN.z;
    latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    const dt = (b.x - a.x) * cartT.x + (b.z - a.z) * cartT.z;
    tanSum += dt;
    if (dt * prevDt < -1e-9) rev++;
    if (Math.abs(dt) > 1e-6) prevDt = dt;
  }
  const nFrames = Math.max(1, steps.length);
  const tanSpeed = Math.abs(tanSum) / (nFrames * DT);
  return { frames: steps.length, tanSpeed, retention: tanSpeed / 2.0, latRange: latMax - latMin, rev };
}
{
  const r = cartRes.now;
  const face = cartFaceMetrics(r.run, R);
  console.log(`  [贴推车·长边窗口] 贴边帧 ${face.frames} · 切向速度 ${fmt(face.tanSpeed)} m/s（保留 ${fmt(face.retention * 100, 0)}%）· 法向波动 ${fmt(face.latRange * 1000, 2)}mm · 反向 ${face.rev} 次；离开长边后绕盒角：接触窗口法向总变化 ${fmt(r.latJitter * 1000, 0)}mm（平滑绕角），反向 ${r.rev}`);
  check('贴推车：长边窗口切向速度保留 ≥ 0.5×输入', face.retention >= 0.5, `保留=${fmt(face.retention * 100, 0)}%`);
  check('贴推车：长边窗口不抖（法向波动 ≤ 2mm、无反向）', face.latRange <= 0.002 && face.rev === 0, `波动=${fmt(face.latRange * 1000, 2)}mm rev=${face.rev}`);
  check('贴推车：不穿入（硬停 0、穿入 0、净空 ≥ -2mm）', r.hard === 0 && r.obstructed === 0 && r.clearance >= -0.002);
  check('贴推车：绕盒角平滑（接触窗口法向总变化 ≤ 60mm、无反向）', r.latJitter <= 0.06 && r.rev === 0, `总变化=${fmt(r.latJitter * 1000, 0)}mm rev=${r.rev}`);
}

/* --- 3c) 正撞石灯 + 45° 擦碰石灯（真石灯 @ 山门东 (-8.25,12.70)） --- */
const lanternCol = findCol(13.6, 0.9, 'circle');   // 溪桥东桥头石灯（周围开阔，避免石狮/手推车干扰）
function circleGlideMetrics(run, mode, col, speed) {
  const i0 = Math.max((run.firstContact < 0 ? 0 : run.firstContact) + 2, 1);
  const nFrames = Math.max(1, run.trail.length - 1 - i0);
  let moved = 0, minStep = Infinity, maxStep = 0, maxLatStep = 0, prevAngle = null, maxTurn = 0;
  for (let i = i0 + 1; i < run.trail.length; i++) {
    const a = run.trail[i - 1], b = run.trail[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    moved += d;
    if (i > i0 + 1) { minStep = Math.min(minStep, d); maxStep = Math.max(maxStep, d); }
    if (d > 1e-6) {
      const ang = Math.atan2(dz, dx);
      if (prevAngle !== null) {
        let da = Math.abs(ang - prevAngle);
        if (da > Math.PI) da = 2 * Math.PI - da;
        maxTurn = Math.max(maxTurn, da);
      }
      prevAngle = ang;
    }
  }
  const cl = minClearanceTo(col, run.trail, mode.r);
  const avgSpeed = moved / (nFrames * DT);
  return { avgSpeed, retention: avgSpeed / speed, minStepRatio: minStep / (speed * DT), maxStepRatio: maxStep / (speed * DT), maxTurnDeg: maxTurn * 180 / Math.PI, clearance: cl.min, obstructed: run.obstructed, hard: run.hard, final: run.trail[run.trail.length - 1] };
}
const headStart = { x: 14.95, z: 0.9 };
const headRes = {};
for (const m of MODES) {
  headRes[m.id] = withColliders(m.cols, () => {
    const run = runMotion(m, headStart.x, headStart.z, -1, 0, 2.0, 90);
    const last = run.trail[run.trail.length - 1];
    const cl = minClearanceTo(lanternCol, run.trail, m.r);
    let tailDrift = 0;
    const tail0 = run.trail[Math.max(0, run.trail.length - 21)];
    for (let i = run.trail.length - 20; i < run.trail.length; i++) tailDrift = Math.max(tailDrift, Math.hypot(run.trail[i].x - tail0.x, run.trail[i].z - tail0.z));
    return { run, final: last, clearance: cl.min, obstructed: run.obstructed, hard: run.hard, tailDrift, gap: clearanceTo(lanternCol, last.x, last.z, m.r) };
  });
}
console.log(`\n[正撞石灯] 石灯 (13.60,0.90) r=${lanternCol.r} · 从东 (14.95,0.90) 正撞 -X · 2.0m/s ×1.5s`);
for (const m of MODES) {
  const r = headRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 停在 x=${fmt(r.final.x)} · 距灯面净空 ${fmt(r.gap * 1000, 0)}mm · 硬停 ${r.hard} 帧 · 穿入 ${r.obstructed} 帧 · 停后漂移 ${fmt(r.tailDrift * 1000, 1)}mm · 最小净空 ${fmt(r.clearance * 1000, 1)}mm`);
}
{
  const r = headRes.now;
  check('正撞石灯：停住不穿（净空 ≥ -2mm、穿入 0、硬停 > 0）', r.clearance >= -0.002 && r.obstructed === 0 && r.hard > 0);
  check('正撞石灯：停在灯面附近且停后不抖（净空 0~60mm、漂移 ≤ 1mm）', r.gap >= -0.002 && r.gap <= 0.06 && r.tailDrift <= 0.001, `gap=${fmt(r.gap * 1000, 1)}mm drift=${fmt(r.tailDrift * 1000, 2)}mm`);
}
const glanceStart = { x: 14.95, z: 0.55 };
const glanceRes = {};
for (const m of MODES) {
  glanceRes[m.id] = withColliders(m.cols, () => {
    const run = runMotion(m, glanceStart.x, glanceStart.z, -1, 0, 2.0, 78);
    return { run, ...circleGlideMetrics(run, m, lanternCol, 2.0) };
  });
}
console.log(`[45° 擦碰石灯] 从 (14.95,0.55) 沿 -X 擦碰（偏移 0.35m）· 2.0m/s ×1.3s`);
for (const m of MODES) {
  const r = glanceRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact} · 平均速度 ${fmt(r.avgSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 最小步进比 ${fmt(r.minStepRatio, 2)} · 最大转向 ${fmt(r.maxTurnDeg, 1)}°/帧 · 硬停 ${r.hard} 帧 · 穿入 ${r.obstructed} 帧 · 最小净空 ${fmt(r.clearance * 1000, 1)}mm · 终 x=${fmt(r.final.x)}`);
}
{
  const r = glanceRes.now;
  check('擦碰石灯：绕行不卡（硬停 0、穿入 0、净空 ≥ -2mm）', r.hard === 0 && r.obstructed === 0 && r.clearance >= -0.002, `hard=${r.hard} 穿入=${r.obstructed}`);
  check('擦碰石灯：切向速度保留 ≥ 0.5×输入、不顿挫（最小步进比 ≥ 0.7）', r.retention >= 0.5 && r.minStepRatio >= 0.7, `保留=${fmt(r.retention * 100, 0)}% minStep=${fmt(r.minStepRatio, 2)}`);
  check('擦碰石灯：绕过灯继续前进（终 x 比接触点再前进 > 0.6m）', r.final.x < 13.3, `终 x=${fmt(r.final.x)}`);
}

/* --- 3d) 绕青铜大香炉（大圆 @ (-14.6,-64.5)） --- */
const cauldronCol = findCol(-14.6, -64.5, 'circle');
const cauldronRes = {};
for (const m of MODES) {
  cauldronRes[m.id] = withColliders(m.cols, () => {
    const run = runMotion(m, -17.5, -65.1, 1, 0, 2.0, 90);
    return { run, ...circleGlideMetrics(run, m, cauldronCol, 2.0) };
  });
}
console.log(`\n[绕青铜香炉] 大圆 (-14.6,-64.5) r=${cauldronCol.r} · 从 (-17.5,-65.1) 沿 +X 擦碰（偏移 0.6m）· 2.0m/s ×1.5s`);
for (const m of MODES) {
  const r = cauldronRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact} · 平均速度 ${fmt(r.avgSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 最小步进比 ${fmt(r.minStepRatio, 2)} · 硬停 ${r.hard} 帧 · 穿入 ${r.obstructed} 帧 · 最小净空 ${fmt(r.clearance * 1000, 1)}mm · 终 (${fmt(r.final.x)},${fmt(r.final.z)})`);
}
{
  const r = cauldronRes.now;
  check('绕香炉：硬停 0、不穿入', r.hard === 0 && r.obstructed === 0 && r.clearance >= -0.002);
  check('绕香炉：切向速度保留 ≥ 0.5×输入、不顿挫（最小步进比 ≥ 0.7）', r.retention >= 0.5 && r.minStepRatio >= 0.7, `保留=${fmt(r.retention * 100, 0)}% minStep=${fmt(r.minStepRatio, 2)}`);
}

/* --- 3e) 45° 顶边界 / 溪岸（边界法线与溪岸法线） --- */
function pickBoundaryZ(cols) {
  for (let z = -86; z <= 32; z += 0.25) {
    let ok = true;
    for (let s = 0; s <= 4; s += 0.2) {
      for (const c of cols) {
        if (clearanceTo(c, -47.72, z + s, R + 0.12) < 0 || clearanceTo(c, -47.35, z + s, R + 0.15) < 0 || clearanceTo(c, -46.8, z + s, R + 0.15) < 0) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (ok) return z;
  }
  return null;
}
const boundaryZ = pickBoundaryZ(currentCols);
if (boundaryZ === null) throw new Error('no clear boundary slide segment');
const boundaryRes = {};
for (const m of MODES) {
  // 边界在 x=-48+r；从 x=-46.9 以 45° 顶向西+南
  boundaryRes[m.id] = withColliders(m.cols, () => {
    const startX = -48 + m.r + 0.9;
    const run = runMotion(m, startX, boundaryZ, -Math.SQRT1_2, Math.SQRT1_2, 2.0, 100);
    const i0 = Math.max(run.firstContact + 2, 1);
    let tanSum = 0, xMin = Infinity, xMax = -Infinity, rev = 0, prev = 0;
    for (let i = i0 + 1; i < run.trail.length; i++) {
      const a = run.trail[i - 1], b = run.trail[i];
      const dz = b.z - a.z;
      tanSum += dz;
      xMin = Math.min(xMin, b.x); xMax = Math.max(xMax, b.x);
      if (dz * prev < -1e-9) rev++;
      if (Math.abs(dz) > 1e-6) prev = dz;
    }
    const nFrames = Math.max(1, run.trail.length - 1 - i0);
    const tanSpeed = tanSum / (nFrames * DT);
    return { run, tanSpeed, retention: tanSpeed / 2.0, xJitter: xMax - xMin, rev, obstructed: run.obstructed, hard: run.hard, final: run.trail[run.trail.length - 1], limit: -48 + m.r };
  });
}
console.log(`\n[45° 顶西边界] z=${boundaryZ} · 从 x=-48+R+0.9 以 (-0.707,+0.707) 顶边界（边界 x=-48+R）`);
for (const m of MODES) {
  const r = boundaryRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact} · 切向速度 ${fmt(r.tanSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 贴边 x 波动 ${fmt(r.xJitter * 1000, 2)}mm · 反向 ${r.rev} 次 · 硬停 ${r.hard} 帧 · 终 (${fmt(r.final.x)},${fmt(r.final.z)})`);
}
{
  const r = boundaryRes.now;
  check('45° 顶边界：沿边滑行（保留 ≥ 0.5×输入、硬停 0、不越界）', r.retention >= 0.5 && r.hard === 0 && r.obstructed === 0 && r.final.x >= r.limit - 0.002, `保留=${fmt(r.retention * 100, 0)}% x=${fmt(r.final.x)} limit=${fmt(r.limit)}`);
  check('45° 顶边界：不抖（贴边 x 波动 ≤ 3mm、无反向）', r.xJitter <= 0.003 && r.rev === 0, `jitter=${fmt(r.xJitter * 1000, 2)}mm rev=${r.rev}`);
}

function pickWaterZ(cols) {
  for (let z = 9; z <= 33; z += 0.25) {
    let ok = true;
    for (let s = 0; s <= 4; s += 0.2) {
      const zz = z + s;
      const cx = streamCenterX(zz);
      const bankX = cx + 2.05;
      if (isOnBridge(bankX, zz, 1.2) || isOnBridge(bankX + 1.0, zz, 1.2)) { ok = false; break; }
      if (inStream(bankX + 0.05, zz, 0.05)) { ok = false; break; }
      for (const c of cols) {
        if (clearanceTo(c, bankX + 0.45, zz, R + 0.15) < 0 || clearanceTo(c, bankX + 0.9, zz, R + 0.15) < 0 || clearanceTo(c, bankX + 1.4, zz, R + 0.15) < 0) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (ok) return z;
  }
  return null;
}
const waterZ = pickWaterZ(currentCols);
if (waterZ === null) throw new Error('no clear water-bank slide segment');
const waterRes = {};
for (const m of MODES) {
  waterRes[m.id] = withColliders(m.cols, () => {
    const margin = Math.min(0.2, m.r * 0.5);
    const contactX = streamCenterX(waterZ) + 2.05 + margin;   // 东岸可站最西处
    const startX = contactX + 0.9;
    // 45° 顶向溪心：-X +Z；切向 +Z 沿岸
    const run = runMotion(m, startX, waterZ, -Math.SQRT1_2, Math.SQRT1_2, 2.0, 100);
    const i0 = Math.max(run.firstContact + 2, 1);
    let tanSum = 0, marginMin = Infinity, marginMax = -Infinity, rev = 0, prev = 0, inWaterSteps = 0;
    for (let i = i0 + 1; i < run.trail.length; i++) {
      const a = run.trail[i - 1], b = run.trail[i];
      const dz = b.z - a.z;
      tanSum += dz;
      const mg = Math.abs(b.x - streamCenterX(b.z)) - (2.05 + margin);
      marginMin = Math.min(marginMin, mg); marginMax = Math.max(marginMax, mg);
      if (dz * prev < -1e-9) rev++;
      if (Math.abs(dz) > 1e-6) prev = dz;
    }
    for (const p of run.trail) if (inStream(p.x, p.z, margin)) inWaterSteps++;
    const nFrames = Math.max(1, run.trail.length - 1 - i0);
    const tanSpeed = tanSum / (nFrames * DT);
    return { run, tanSpeed, retention: tanSpeed / 2.0, marginMin, marginMax, rev, obstructed: run.obstructed, hard: run.hard, inWaterSteps, final: run.trail[run.trail.length - 1] };
  });
}
console.log(`\n[45° 顶溪岸] z=${waterZ} · 从东岸 (${fmt(streamCenterX(waterZ) + 2.05 + Math.min(0.2, R * 0.5) + 0.9)},${waterZ}) 以 (-0.707,+0.707) 顶向溪心 · 贴岸滑行`);
for (const m of MODES) {
  const r = waterRes[m.id];
  console.log(`  ${m.id === 'now' ? '现在' : m.id === 'before' ? '之前' : '仅瘦身'}: 接触帧 ${r.run.firstContact} · 切向速度 ${fmt(r.tanSpeed)} m/s（保留 ${fmt(r.retention * 100, 0)}%）· 贴岸余量 ${fmt(r.marginMin * 1000, 0)}~${fmt(r.marginMax * 1000, 0)}mm · 反向 ${r.rev} 次 · 硬停 ${r.hard} 帧 · 入水帧 ${r.inWaterSteps} · 终 (${fmt(r.final.x)},${fmt(r.final.z)})`);
}
{
  const r = waterRes.now;
  check('45° 顶溪岸：贴岸滑行（保留 ≥ 0.5×输入、硬停 0、入水 0）', r.retention >= 0.5 && r.hard === 0 && r.obstructed === 0 && r.inWaterSteps === 0, `保留=${fmt(r.retention * 100, 0)}% 入水=${r.inWaterSteps}`);
  check('45° 顶溪岸：不越入溪水（贴岸余量 ≥ -2mm）', r.marginMin >= -0.002, `marginMin=${fmt(r.marginMin * 1000, 1)}mm`);
}

/* ============================================================
 * 4) 不穿大件 / 超大单步 / 起点重叠推出
 * ============================================================ */
console.log('\n=== 4. 不穿大件 / 超大单步 / 起点重叠推出（现行） ===');
const charges = [
  { name: '正殿(大盒)', col: hallCol, from: [-14.6, -77.0], dir: [0, -1], headOn: true },
  { name: '山门牌坊西柱(盒)', col: findCol(-17.59, -55.5, 'box'), from: [-17.59, -52.4], dir: [0, -1], headOn: true },
  { name: '茶摊(斜盒)', col: findCol(-0.7, 5.9, 'box'), from: [1.8, 4.4], dir: [-2.5, 1.5], headOn: false },
  { name: '青铜香炉(大圆)', col: cauldronCol, from: [-14.6, -60.5], dir: [0, -1], headOn: true }
];
let chargeFail = 0;
for (const t of charges) {
  const dl = Math.hypot(t.dir[0], t.dir[1]);
  const ux = t.dir[0] / dl, uz = t.dir[1] / dl;
  const run = withColliders(currentCols, () => {
    const startClear = world.blockReason(t.from[0], t.from[1], R);
    let x = t.from[0], z = t.from[1];
    const trail = [{ x, z }];
    let hard = 0, obstructed = 0;
    for (let i = 0; i < 96; i++) {
      const res = world.moveWithCollision(x, z, ux * RUN_SPEED * DT, uz * RUN_SPEED * DT, R);
      if (res.blocked) hard++;
      x = res.x; z = res.z;
      if (world.blockReason(x, z, R)) obstructed++;
      trail.push({ x, z });
    }
    return { trail, hard, obstructed, startClear };
  });
  const cl = minClearanceTo(t.col, run.trail, R);
  const endCl = clearanceTo(t.col, run.trail[run.trail.length - 1].x, run.trail[run.trail.length - 1].z, R);
  const last = run.trail[run.trail.length - 1];
  const ok = !run.startClear && cl.min >= -0.003 && run.obstructed === 0 && (!t.headOn || endCl <= 0.12);
  if (!ok) chargeFail++;
  console.log(`  ${ok ? '✓' : '✗'} 冲撞 ${t.name}: 起点${run.startClear ? '被挡(' + run.startClear + ')' : '可走'} · Shift ${RUN_SPEED}m/s ×1.6s · 最小净空 ${fmt(cl.min * 1000, 1)}mm · 终点 (${fmt(last.x)},${fmt(last.z)}) 净空 ${fmt(endCl * 1000, 1)}mm · 硬停 ${run.hard} 帧 · 穿入 ${run.obstructed} 帧`);
}
check('冲撞大件：起点均有效、全程不穿入（净空 ≥ -3mm）、正撞停在表面', chargeFail === 0);

const hugeRes = [];
withColliders(currentCols, () => {
  // 超大单步（> 碰撞体尺寸）：靠 0.14m 分段防穿
  const c1 = findCol(-14.6, -64.5, 'circle');
  const r1 = world.moveWithCollision(-14.6, -60.5, 0, -6.0, R);
  const cl1 = clearanceTo(c1, r1.x, r1.z, R);
  const ok1 = cl1 >= -0.003 && world.blockReason(r1.x, r1.z, R) === null && r1.z >= -63.48 - 0.003;
  hugeRes.push(ok1);
  console.log(`  ${ok1 ? '✓' : '✗'} 超大单步 6.0m 撞香炉: 终 (${fmt(r1.x)},${fmt(r1.z)}) 净空 ${fmt(cl1 * 1000, 1)}mm blocked=${r1.blocked}`);
  const c2 = hallCol;
  const r2 = world.moveWithCollision(-14.6, -77.0, 0, -8.0, R);
  const cl2 = clearanceTo(c2, r2.x, r2.z, R);
  const ok2 = cl2 >= -0.003 && world.blockReason(r2.x, r2.z, R) === null && r2.z >= -80.93 - 0.003;
  hugeRes.push(ok2);
  console.log(`  ${ok2 ? '✓' : '✗'} 超大单步 8.0m 撞正殿墙: 终 (${fmt(r2.x)},${fmt(r2.z)}) 净空 ${fmt(cl2 * 1000, 1)}mm blocked=${r2.blocked}`);
  const r3 = world.moveWithCollision(-17.5, -65.1, 5.0, 0, R);
  const cl3 = clearanceTo(c1, r3.x, r3.z, R);
  const ok3 = cl3 >= -0.003 && world.blockReason(r3.x, r3.z, R) === null;
  hugeRes.push(ok3);
  console.log(`  ${ok3 ? '✓' : '✗'} 超大单步 5.0m 斜擦香炉: 终 (${fmt(r3.x)},${fmt(r3.z)}) 净空 ${fmt(cl3 * 1000, 1)}mm blocked=${r3.blocked}`);
  const r4 = world.moveWithCollision(-13.0, -79.0, -2.0, -2.0, R);
  const cl4 = clearanceTo(c2, r4.x, r4.z, R);
  const ok4 = cl4 >= -0.003 && world.blockReason(r4.x, r4.z, R) === null && r4.z >= -80.93 - 0.003;
  hugeRes.push(ok4);
  console.log(`  ${ok4 ? '✓' : '✗'} 超大单步 2.83m 45° 顶正殿墙: 终 (${fmt(r4.x)},${fmt(r4.z)}) 净空 ${fmt(cl4 * 1000, 1)}mm blocked=${r4.blocked}`);
});
check('超大单步不穿大件（香炉/正殿/斜擦）', hugeRes.every(Boolean));

const overlapCases = [
  { name: '茶摊盒心', x: -0.7, z: 5.9, col: findCol(-0.7, 5.9, 'box'), kind: 'solid' },
  { name: '香炉圆心', x: -14.6, z: -64.5, col: cauldronCol, kind: 'solid' },
  { name: '土地庙圆心', x: -8.1, z: -7.6, col: findCol(-8.1, -7.6, 'circle'), kind: 'solid' },
  { name: '山门西石狮圆心', x: -12.75, z: 11.25, col: findCol(-12.75, 11.25, 'circle'), kind: 'solid' },
  { name: '正殿盒心', x: -14.6, z: -84.98, col: hallCol, kind: 'solid' },
  { name: '溪心', x: streamCenterX(6.0), z: 6.0, col: null, kind: 'water' },
  { name: '西边界外 1m', x: -49.0, z: 0.0, col: null, kind: 'boundary' }
];
let overlapFail = 0;
withColliders(currentCols, () => {
  for (const o of overlapCases) {
    const before = world.blockReason(o.x, o.z, R);
    const res = world.moveWithCollision(o.x, o.z, 0.05, 0, R);
    const after = world.blockReason(res.x, res.z, R);
    const moved = Math.hypot(res.x - o.x, res.z - o.z);
    const ok = before !== null && after === null;
    if (!ok) overlapFail++;
    let extra = '';
    if (o.kind === 'water') extra = ` · 终距溪心 ${fmt(Math.abs(res.x - streamCenterX(res.z)))}m（可站阈值 2.2m）`;
    if (o.kind === 'solid') extra = ` · 终净空 ${fmt(clearanceTo(o.col, res.x, res.z, R) * 1000, 0)}mm`;
    if (o.kind === 'boundary') extra = ` · 终 x=${fmt(res.x)}（合法 ≥ ${fmt(-48 + R)}）`;
    console.log(`  ${ok ? '✓' : '✗'} 起点重叠·${o.name}: 推前 ${before || '可走'} → 推出 ${fmt(moved)}m 到 (${fmt(res.x)},${fmt(res.z)}) → ${after || '可走'}${extra}`);
  }
});
check('起点重叠（盒心/圆心/溪心/界外）一次 move 即推出到可走位', overlapFail === 0);

/* ============================================================ */
withColliders(savedCols, () => {});
console.log(`\n=== 断言：${passCount} 通过 / ${failures.length} 失败 · 运行时异常 ${errors.length} ===`);
for (const f of failures) console.log('  FAIL:', f);
for (const e of errors.slice(0, 6)) console.log('  ERR:', e && (e.stack || e.message).split('\n').slice(0, 3).join('\n'));
process.exit(failures.length || errors.length ? 1 : 0);
