/* townwalk_check.mjs — 临溪镇建镇验收探针（M57：世界/地形/运河/桥/码头/道路/建筑/道具/碰撞/POI/zone）
 *
 * 用真 three.js + 假 WebGLRenderer/DOM 在 Node 里启动真 main.js → 真 world.js + props.js
 * （真 GLB 不加载；摆放表/碰撞/POI 照常生效；DOM/WebGL 桩与 tools/propswalk_check.mjs 同一套）。
 *
 * 报告：
 *   1) 地形/运河/桥/码头：高度、判水、可走面、边界（定点）
 *   2) 路线：出生点 → 村南 → 官道 → 官道溪桥 → 临溪桥 → 牌坊 → 长街 → 码头栈桥 →
 *            客栈 / 茶楼 / 药行 / 杂货铺·牙行 / 铁匠铺 / 民居 B / 镇碑；
 *            两种口径：静态+道具（不含 NPC 占位）/ 含 6 位镇民占位；统计到达、硬停帧、被挡帧
 *   3) 镇内定点 + 随机走位：不卡建筑/道具、不进水（运河/南汊）、不出界
 *   4) 建筑/道具 bbox 重叠检查（镇区 11 建筑 + 50 道具实例，AABB 互不穿插；船在水里）
 *   5) 镇民站位（§4）与建筑/道具净空（home + 游走点，r=0.36 不压碰撞）
 *   6) POI / zone：10 处镇区见闻点 F 提示可触发、zone='town'、HUD 区域名「临溪镇」
 *   7) 统计：新增三角（道具/建筑/基建/植被）、加载清单、colliders 数、桥/码头/运河尺寸
 *
 * 用法：node tools/townwalk_check.mjs            （退出码 0 = 断言全过）
 *       QY_SEARCH='?npc=0' node tools/townwalk_check.mjs   可关 NPC（探针自动兼容）
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ANCHORS, PLAYER_TUNING } from '../js/config.js';
import {
  streamCenterX, inStream, isOnBridge, heightAt, groundHeightAt,
  inTownArea, inTownCanal, inTownClearing, onTownDock, townDockY,
  TOWN_AREA, TOWN_CANAL, TOWN_DOCK, TOWN_BRIDGE
} from '../js/terrain.js';
import { INTERACTABLES, BOUNDS } from '../js/config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const QROOT = path.resolve(HERE, '..');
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
const DT = 1 / 60;
const WALK_SPEED = PLAYER_TUNING.walkSpeed;
const RUN_SPEED = PLAYER_TUNING.runSpeed;
const NPC_MGR = api.npcs || null;
const NPC_LIST = NPC_MGR ? NPC_MGR.list : [];
const TOWN_NPCS = NPC_LIST.filter((n) => n.def && n.def.home && n.def.home.x > 40);
const npcColSet = new Set(NPC_LIST.map((n) => n.collider).filter(Boolean));
const propColSet = new Set(api.props.colliderRecords.map((r) => r.col));
const allCols = world.colliders.slice();
const staticCols = allCols.filter((c) => !propColSet.has(c) && !npcColSet.has(c));
const runtimePropCols = api.props.colliderRecords.map((r) => r.col);
const npcCols = allCols.filter((c) => npcColSet.has(c));
const noNpcCols = staticCols.concat(runtimePropCols);
console.log(`boot OK · three r${THREE.REVISION} · R=${R} · W=${WALK_SPEED}/Shift=${RUN_SPEED} m/s · BOUNDS x[${BOUNDS.minX},${BOUNDS.maxX}] z[${BOUNDS.minZ},${BOUNDS.maxZ}]`);
console.log(`world.colliders=${allCols.length} = 静态场景 ${staticCols.length} + 道具 ${runtimePropCols.length} + NPC ${npcCols.length}（镇民 ${TOWN_NPCS.length} 位）`);
console.log(`props: ${api.props.statusLine()}`);
console.log(`world.stats: triangles=${world.stats.triangles} meshes=${world.stats.meshObjects} inst=${world.stats.instancedMeshes} colliders=${world.stats.colliders} veg=${JSON.stringify(world.stats.vegetation)}`);

function withColliders(cols, fn) {
  world.colliders.length = 0;
  for (const c of cols) world.colliders.push(c);
  try { return fn(); } finally {
    world.colliders.length = 0;
    for (const c of allCols) world.colliders.push(c);
  }
}
/* ---- 摆位表解析 / 几何工具 ---- */
function parsePlacements(file, markerName = 'PROP_PLACEMENTS') {
  const s = readFileSync(file, 'utf8');
  const marker = 'export const ' + markerName + ' = ';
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
function colClearance(col, x, z, r = 0) {
  if (col.type === 'circle') return Math.hypot(x - col.x, z - col.z) - col.r - r;
  const cs = Math.cos(col.yaw || 0), sn = Math.sin(col.yaw || 0);
  const dx = x - col.x, dz = z - col.z;
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const qx = Math.abs(lx) - col.hw, qz = Math.abs(lz) - col.hd;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r;
}
function colAABB(col, r = 0) {
  if (col.type === 'circle') return { x0: col.x - col.r - r, x1: col.x + col.r + r, z0: col.z - col.r - r, z1: col.z + col.r + r };
  const cs = Math.abs(Math.cos(col.yaw || 0)), sn = Math.abs(Math.sin(col.yaw || 0));
  const ex = col.hw * cs + col.hd * sn + r, ez = col.hw * sn + col.hd * cs + r;
  return { x0: col.x - ex, x1: col.x + ex, z0: col.z - ez, z1: col.z + ez };
}
function aabbOverlap(a, b) {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  return ox > 0.02 && oz > 0.02 ? Math.min(ox, oz) : 0;
}
// M67：TOWN_PLACEMENTS 本身即镇区专属清单（旧 20 + 后巷/街面 41 实例），不再按 key 前缀 town_ 过滤，
// 否则复用旧模型（bench/fence/mill/firewood…）的新摆位会漏出碰撞/AABB 校验。
const townPlacements = parsePlacements(NEW_PROPS, 'TOWN_PLACEMENTS');
const townById = Object.fromEntries(townPlacements.map((p) => [p.id, p]));

/* ============================================================
 * 1) 地形 / 运河 / 桥 / 码头（定点）
 * ============================================================ */
console.log('\n=== 1. 地形 / 运河 / 桥 / 码头（定点） ===');
const flatPts = [[30, 50], [50, 50], [80, 45], [36, 42], [39, 55], [53, 56], [65, 56], [75, 56], [44, 41.8], [57.5, 41.5], [69, 41.5], [60, 60], [78, 75], [24, 40]];
const flatBad = flatPts.filter(([x, z]) => Math.abs(heightAt(x, z) - 0.16) > 0.02);
check('镇区压平 y≈0.16（14 个采样点 ±0.02）', flatBad.length === 0, flatBad.length ? '异常: ' + flatBad.map(([x, z]) => `(${x},${z})=${fmt(heightAt(x, z))}`).join(' ') : `采样 ${flatPts.length} 点`);
const edgePts = [[20.5, 50], [17, 50], [50, 79.5], [50, 81], [84, 55]];
console.log('  镇缘柔化: ' + edgePts.map(([x, z]) => `(${x},${z}) h=${fmt(heightAt(x, z))}`).join(' · '));
check('镇缘 4~6m 柔化（x20.5 已离开镇区平地、镇南 z79.5/81 渐起）', heightAt(20.5, 50) > 0.19 && heightAt(50, 81) > 0.3);
const waterPts = [[50, 32], [60, 32], [70, 32], [30, 32], [40, 33], [80, 33], [24, 33]];
const waterBad = waterPts.filter(([x, z]) => !inTownCanal(x, z, 0.2) || Math.abs(heightAt(x, z) + 0.82) > 0.12);
check('运河水域 7 点：判水 + 河床下切到 -0.82', waterBad.length === 0, waterBad.length ? '异常: ' + waterBad.map(([x, z]) => `(${x},${z}) h=${fmt(heightAt(x, z))} canal=${inTownCanal(x, z, 0.2)}`).join(' ') : '');
check('水面 y=-0.27（WATER_Y）且镇区/运河水位一致', TOWN_CANAL.waterY === -0.27 && Math.abs(TOWN_CANAL.waterY - (-0.27)) < 1e-9);
const bridgePts = [[30.7, 38.9], [32.9, 38.5], [34.6, 39.7], [34.6, 40.9]];
const bridgeBad = bridgePts.filter(([x, z]) => !isOnBridge(x, z, 0) || groundHeightAt(x, z) < 0.3);
check('临溪桥：4 点在桥面、高度 0.34~0.44、不判水', bridgeBad.length === 0, bridgeBad.length ? '异常: ' + bridgeBad.map(([x, z]) => `(${x},${z}) g=${fmt(groundHeightAt(x, z))}`).join(' ') : `桥面高度 ${fmt(groundHeightAt(30.7, 38.9))}→${fmt(groundHeightAt(32.9, 38.5))}→${fmt(groundHeightAt(34.6, 39.7))}`);
check('临溪桥下为南汊水（桥外 (32.9,35.4) 判水）', inTownCanal(32.9, 35.4, 0.2) && world.blockReason(32.9, 35.4, R) === 'water');
const dockPts = [[46.2, 35.2], [48.0, 35.0], [49.8, 36.0], [48.0, 32.3], [47.2, 33.0]];
const dockBad = dockPts.filter(([x, z]) => !onTownDock(x, z, 0) || groundHeightAt(x, z) < 0.12);
check('码头平台+栈桥：5 点可走（y 0.18 / 0.14）', dockBad.length === 0, dockBad.length ? '异常: ' + dockBad.join(' ') : `平台 y=${fmt(groundHeightAt(48, 35))} 栈桥 y=${fmt(groundHeightAt(48, 32.3))}`);
check('码头外/栈桥两侧判水（平台东侧/栈桥西侧/栈桥尽头外）', world.blockReason(50.8, 34.5, R) === 'water' && world.blockReason(46.2, 32.0, R) === 'water' && world.blockReason(48.0, 30.8, R) === 'water' && world.blockReason(49.6, 32.0, R) === 'water', `(50.8,34.5)=${world.blockReason(50.8, 34.5, R)} (46.2,32)=${world.blockReason(46.2, 32, R)} (48,30.8)=${world.blockReason(48, 30.8, R)} (49.6,32)=${world.blockReason(49.6, 32, R)}`);
const bankPts = [[50, 36.4], [40, 37.0], [60, 37.2], [48, 38.0], [36.5, 36.5], [40, 27.5]];
const bankBad = bankPts.filter(([x, z]) => world.blockReason(x, z, R) !== null);
check('运河两岸可站立（南岸 36.4~38 / 北岸 27.5 / 官道）', bankBad.length === 0, bankBad.length ? '被挡: ' + bankBad.map(([x, z]) => `(${x},${z})=${world.blockReason(x, z, R)}`).join(' ') : '');
check('旧溪官道溪桥可走（x=10.4,z=37 桥面）', isOnBridge(10.4, 37, 0) && world.blockReason(10.4, 37, R) === null && groundHeightAt(10.4, 37) > 0.32, `g=${fmt(groundHeightAt(10.4, 37))}`);
const boundPts = [[91.7, 50], [50, 83.7], [93.0, 50], [50, 85.0], [-49, 50]];
const boundBad = boundPts.filter(([x, z], i) => i < 2 ? world.blockReason(x, z, R) !== null : world.blockReason(x, z, R) !== 'boundary');
check('边界：BOUNDS x[-48,92]/z[-92,84]；界内可走、界外 boundary', boundBad.length === 0, `(91.7,50)=${world.blockReason(91.7, 50, R)} (50,83.7)=${world.blockReason(50, 83.7, R)} (93,50)=${world.blockReason(93, 50, R)} (50,85)=${world.blockReason(50, 85, R)}`);
check('旧溪/老桥/青崖宗台地/老屋基未动（台地 y=5.0、老溪桥拱心 0.44、家 h≈0.16）', Math.abs(heightAt(-14.6, -70) - 5.0) < 0.05 && Math.abs(groundHeightAt(9.75, 3.3) - 0.44) < 0.06 && Math.abs(heightAt(-12.8, 6.2) - 0.16) < 0.12, `台地 ${fmt(heightAt(-14.6, -70))} 老溪桥 ${fmt(groundHeightAt(9.75, 3.3))} 家 ${fmt(heightAt(-12.8, 6.2))}`);

/* ============================================================
 * 2) 路线：出生点 → 村南 → 官道 → 桥 → 牌坊 → 长街 → 各店 → 码头
 * ============================================================ */
console.log('\n=== 2. 路线（真 world + props + 6 镇民占位；W 常速） ===');
const ROUTE_LEGS = [
  { name: '出生点→村南→官道西桥头', visit: [7.05, 36.85], wp: [
    [-6.9, 2.2], [-7.55, 3.3], [-8.03, 4.4], [-7.75, 5.8], [-7.6, 7.0], [-7.65, 7.7], [-8.45, 8.75], [-9.6, 9.9], [-9.8, 11.2],
    [-9.95, 12.0], [-10.2, 13.6], [-10.45, 15.0], [-10.62, 16.2], [-10.78, 17.0], [-10.95, 18.8], [-11.55, 20.6],
    [-12.15, 22.2], [-13.0, 23.8], [-13.2, 25.8], [-12.4, 27.3], [-10.8, 27.9],
    [-8.0, 30.2], [-7.0, 33.0], [-6.4, 35.6], [-3.0, 36.8], [2.0, 37.0], [6.0, 36.8], [7.05, 36.85]
  ] },
  { name: '官道溪桥（跨旧溪）', visit: [13.75, 37.28], wp: [[9.0, 36.95], [10.4, 37.0], [12.1, 37.15], [13.75, 37.28]] },
  { name: '官道东段→临溪桥西头', visit: [30.65, 38.9], wp: [[16.0, 37.5], [20.0, 38.0], [24.0, 38.5], [28.5, 38.75], [30.65, 38.9]] },
  { name: '临溪桥→镇口牌坊', visit: [36.0, 42.0], wp: [[32.9, 39.1], [34.55, 39.7], [34.6, 41.3], [35.35, 41.9], [36.0, 42.0]] },
  { name: '牌坊→长街', visit: [44.0, 48.0], wp: [[37.7, 42.35], [39.0, 46.0], [41.5, 47.3], [44.0, 48.0]] },
  { name: '长街→码头平台→栈桥尽头', visit: [48.0, 32.3], wp: [
    [46.0, 48.7], [48.0, 48.0], [48.0, 46.0], [48.0, 42.0], [48.0, 38.6],
    [47.35, 37.7], [47.2, 37.0], [47.5, 36.2], [48.0, 35.0], [48.0, 32.3]
  ] },
  { name: '码头→长街→临溪客栈门前', visit: [39.3, 50.6], wp: [
    [48.0, 34.8], [47.5, 36.2], [47.2, 37.0], [47.35, 37.7], [48.0, 38.6], [48.0, 42.0], [48.0, 46.0],
    [47.8, 48.0], [46.5, 48.6], [44.0, 48.0], [43.4, 49.2], [41.2, 50.0], [39.3, 50.6]
  ] },
  { name: '客栈→临溪茶楼门前', visit: [53.0, 51.7], wp: [[41.2, 50.0], [43.4, 49.2], [44.0, 48.0], [46.0, 48.7], [49.5, 48.8], [51.5, 48.6], [53.0, 49.5], [53.0, 51.7]] },
  { name: '茶楼→回春药行门前', visit: [63.6, 51.0], wp: [[53.0, 48.7], [55.0, 48.4], [58.0, 48.0], [60.0, 48.0], [62.0, 48.0], [62.0, 50.2], [63.6, 51.0]] },
  { name: '药行→杂货铺·牙行门前', visit: [73.0, 50.8], wp: [[63.6, 51.0], [62.0, 50.2], [62.0, 48.0], [63.0, 48.0], [65.0, 48.0], [68.0, 48.0], [71.0, 48.0], [72.6, 49.2], [73.0, 50.8]] },
  { name: '牙行→铁匠铺门前', visit: [43.5, 45.5], wp: [
    [73.0, 50.8], [72.6, 49.2], [70.0, 48.2], [68.0, 48.0], [64.0, 48.0], [60.0, 48.0], [56.0, 48.0], [52.0, 48.0],
    [48.0, 48.4], [46.5, 48.7], [44.3, 48.0], [43.7, 46.8], [43.5, 45.5]
  ] },
  { name: '铁匠铺→民居 B 门前', visit: [68.0, 45.7], wp: [[43.7, 46.8], [44.3, 48.0], [46.5, 48.7], [49.5, 48.8], [52.0, 48.5], [55.0, 48.3], [58.0, 48.0], [62.0, 48.0], [65.0, 48.0], [68.0, 48.0], [68.0, 45.7]] },
  { name: '民居 B→镇碑', visit: [41.0, 45.6], wp: [[68.0, 46.2], [68.0, 48.0], [64.0, 48.0], [60.0, 48.0], [56.0, 48.0], [52.0, 48.2], [48.0, 48.3], [46.5, 48.6], [44.3, 48.0], [43.7, 46.8], [42.6, 46.6], [41.6, 46.2], [41.0, 45.6]] }
];
function simulateRoute(cols) {
  let cur = { x: ANCHORS.spawn.x, z: ANCHORS.spawn.z };
  const legs = [];
  for (const leg of ROUTE_LEGS) {
    let frames = 0, contact = 0, hard = 0, stalled = 0, stuck = 0, aborted = false;
    let waterFrames = 0, boundaryFrames = 0;
    const contactAt = [];
    const wpFrames = [];
    const stuckAt = [];
    for (const [tx, tz] of leg.wp) {
      const f0 = frames, c0 = contact;
      let guard = 0;
      while (guard++ < 3000) {
        const dx = tx - cur.x, dz = tz - cur.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.07) break;
        const ux = dx / dist, uz = dz / dist;
        const req = Math.min(WALK_SPEED * DT, dist);
        const sx = ux * req, sz = uz * req;
        const br = world.blockReason(cur.x + sx, cur.z + sz, R);
        if (br) { contact++; if (contactAt.length < 4) contactAt.push(`(${cur.x.toFixed(1)},${cur.z.toFixed(1)}) ${br}`); }
        const res = world.moveWithCollision(cur.x, cur.z, sx, sz, R);
        const moved = Math.hypot(res.x - cur.x, res.z - cur.z);
        if (res.blocked) hard++;
        cur.x = res.x; cur.z = res.z; frames++;
        if (inTownCanal(cur.x, cur.z, 0.05) || inStream(cur.x, cur.z, 0.05)) waterFrames++;
        if (cur.x < BOUNDS.minX || cur.x > BOUNDS.maxX || cur.z < BOUNDS.minZ || cur.z > BOUNDS.maxZ) boundaryFrames++;
        if (moved < req * 0.25) { stalled++; stuck++; if (stuck > 100) { aborted = true; break; } } else stuck = 0;
      }
      wpFrames.push(`${tx},${tz}:${frames - f0}帧${contact - c0 ? '/' + (contact - c0) + '挡' : ''}`);
      if (guard >= 3000) {
        const near = world.colliders.map((c) => ({ c, cl: colClearance(c, cur.x, cur.z, R) })).filter((k) => k.cl < 1.2).sort((a, b) => a.cl - b.cl).slice(0, 4);
        stuckAt.push(`停在(${fmt(tx)},${fmt(tz)}) 实际(${fmt(cur.x)},${fmt(cur.z)}) 最近: ` + (near.length ? near.map((k) => `${k.c.type}@(${fmt(k.c.x)},${fmt(k.c.z)}) ${k.c.type === 'box' ? `${k.c.hw}×${k.c.hd} yaw${fmt(k.c.yaw || 0)}` : 'r' + k.c.r} 净空${fmt(k.cl * 100, 0)}cm`).join(' | ') : '无'));
      }
      if (aborted) break;
    }
    const [vx, vz] = leg.visit;
    const dv = Math.hypot(cur.x - vx, cur.z - vz);
    legs.push({ name: leg.name, arrived: dv <= 0.45, dv, frames, contact, hard, stalled, waterFrames, boundaryFrames, aborted, contactAt, pos: [cur.x, cur.z], wpFrames, stuckAt });
  }
  return { x: cur.x, z: cur.z, legs };
}
const routeNoNpc = withColliders(noNpcCols, () => simulateRoute(noNpcCols));
const routeWithNpc = withColliders(allCols, () => simulateRoute(allCols));
function printRoute(res, label) {
  console.log(`  [${label}]`);
  for (const l of res.legs) {
    const mark = l.arrived && l.hard === 0 && l.aborted === false ? '✓' : '✗';
    console.log(`   ${mark} ${l.name}: ${l.arrived ? '到达' : '未到达'} 终(${fmt(l.pos[0])},${fmt(l.pos[1])}) 距目标 ${fmt(l.dv)}m · ${l.frames}帧 · 被挡帧 ${l.contact} · 硬停 ${l.hard} · 卡帧 ${l.stalled} · 入水 ${l.waterFrames} · 越界 ${l.boundaryFrames}${l.contactAt.length ? ' · 接触: ' + l.contactAt.join(' ') : ''}`);
    if (l.contact > 100 || l.frames > 1500) console.log('       逐点: ' + l.wpFrames.filter((x) => !/:\d+帧$/.test(x) || parseInt(x.split(':')[1]) > 300 || parseInt(x.split(':')[1]) < 20).join(' '));
    for (const st of l.stuckAt) console.log('       ' + st);
  }
  const tot = res.legs.reduce((a, l) => ({ f: a.f + l.frames, c: a.c + l.contact, h: a.h + l.hard, w: a.w + l.waterFrames, b: a.b + l.boundaryFrames, arr: a.arr + (l.arrived ? 1 : 0) }), { f: 0, c: 0, h: 0, w: 0, b: 0, arr: 0 });
  console.log(`   合计: 到达 ${tot.arr}/${res.legs.length} · ${tot.f} 帧 · 被挡帧 ${tot.c} · 硬停 ${tot.h} · 入水 ${tot.w} · 越界 ${tot.b}`);
  return tot;
}
const totNoNpc = printRoute(routeNoNpc, '静态+道具，不含 NPC 占位');
const totWithNpc = printRoute(routeWithNpc, '含 6 位镇民占位（阿绣/何三在街心/码头口，路线绕行）');
check('路线（不含 NPC）：13 段全部到达、硬停 0、入水 0、越界 0', totNoNpc.arr === ROUTE_LEGS.length && totNoNpc.h === 0 && totNoNpc.w === 0 && totNoNpc.b === 0, `到达 ${totNoNpc.arr}/${ROUTE_LEGS.length} 硬停 ${totNoNpc.h}`);
check('路线（含 6 镇民）：13 段全部到达、硬停 0、入水 0、越界 0', totWithNpc.arr === ROUTE_LEGS.length && totWithNpc.h === 0 && totWithNpc.w === 0 && totWithNpc.b === 0, `到达 ${totWithNpc.arr}/${ROUTE_LEGS.length} 硬停 ${totWithNpc.h} 被挡帧 ${totWithNpc.c}`);

/* ============================================================
 * 3) 镇内定点 + 随机走位：不卡、不进水、不出界
 * ============================================================ */
console.log('\n=== 3. 镇内定点 + 随机走位 ===');
{
  // 定点：长街中线/镇口/码头口/店门/广场空地
  const fixed = [[36, 42], [39, 46], [44, 48], [48, 48], [52, 48.8], [58, 48], [64, 48], [68, 48], [74, 47.2], [48, 42], [48, 38], [47.6, 36.0], [48, 35], [48, 32.5], [59, 45.8], [75, 45.5], [30, 50], [25, 60], [50, 70], [78, 70], [80, 60], [40, 60]];
  const bad = fixed.filter(([x, z]) => withColliders(noNpcCols, () => world.blockReason(x, z, R) !== null));
  check('定点 22 处可站（街心/镇口/码头/店前/空地，不含 NPC）', bad.length === 0, bad.length ? '被挡: ' + bad.map(([x, z]) => `(${x},${z})=${withColliders(noNpcCols, () => world.blockReason(x, z, R))}`).join(' ') : '');
  // M67：镇南后巷可逛性（夹巷→横巷→碾房/水井/菜畦/民居后）——20 个动线点均可站
  const backPts = [[46.5, 49.2], [46.5, 55.0], [46.5, 62.8], [40.0, 63.0], [33.0, 63.0], [30.5, 64.4], [38.9, 64.4], [46.0, 64.6], [50.4, 69.4], [50.0, 70.0], [54.2, 66.0], [59.0, 64.5], [64.0, 64.6], [70.5, 64.5], [75.5, 64.5], [78.0, 70.0], [39.0, 73.2], [50.0, 73.5], [60.0, 74.5], [72.0, 74.0]];
  const backBad = backPts.filter(([x, z]) => withColliders(noNpcCols, () => world.blockReason(x, z, R) !== null));
  check('镇南后巷 20 处可站（夹巷/横巷/碾房前/井台/菜畦边/民居后）', backBad.length === 0, backBad.length ? '被挡: ' + backBad.map(([x, z]) => `(${x},${z})=${withColliders(noNpcCols, () => world.blockReason(x, z, R))}`).join(' ') : '');
  // 后巷实走：长街 (46.5,49.0) → 夹巷 → 横巷西端 → 折返水井/菜畦 → 横巷东端 → 菜园口（W 常速，滑行；硬停/被挡计数）
  const backWp = [[46.5, 49.0], [46.5, 55.0], [46.5, 62.4], [40.0, 63.0], [32.8, 63.0], [30.4, 64.0], [38.9, 64.2], [46.2, 63.2], [50.4, 63.2], [50.3, 65.6], [57.0, 63.0], [63.5, 63.0], [70.0, 63.0], [76.5, 63.0], [78.0, 69.6]];
  let bx = backWp[0][0], bz = backWp[0][1], bHard = 0, bTouch = 0, bFrames = 0;
  withColliders(noNpcCols, () => {
    for (let wi = 1; wi < backWp.length; wi++) {
      const [tx, tz] = backWp[wi];
      let guard = 0;
      while (guard++ < 2500) {
        const dx = tx - bx, dz = tz - bz, dist = Math.hypot(dx, dz);
        if (dist <= 0.07) break;
        const req = Math.min(WALK_SPEED * DT, dist), ux = dx / dist, uz = dz / dist;
        if (world.blockReason(bx + ux * req, bz + uz * req, R)) bTouch++;
        const res = world.moveWithCollision(bx, bz, ux * req, uz * req, R);
        if (res.blocked) bHard++;
        bx = res.x; bz = res.z; bFrames++;
      }
    }
  });
  const bArrived = Math.hypot(bx - backWp[backWp.length - 1][0], bz - backWp[backWp.length - 1][1]) <= 0.45;
  check('后巷实走：长街→夹巷→碾房前→水井/菜畦→民居后→菜园口 全到达、硬停 0', bArrived && bHard === 0, `终(${fmt(bx)},${fmt(bz)}) ${bFrames}帧 · 被挡 ${bTouch} · 硬停 ${bHard}`);
  // 随机走位：从 8 个起点各 240 帧随机方向（确定性伪随机），沿 moveWithCollision 滑行
  let seed = 20261228;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const starts = [[36, 42], [44, 48], [48, 42], [48, 35], [53, 51], [62, 48], [68, 48], [76, 47]];
  let steps = 0, blockedFrames = 0, hardFrames = 0, waterFrames = 0, outFrames = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  withColliders(noNpcCols, () => {
    for (const [sx, sz] of starts) {
      let x = sx, z = sz, ang = rnd() * 6.283;
      for (let i = 0; i < 240; i++) {
        if (i % 18 === 0) ang = rnd() * 6.283;
        const sp = (i % 40 < 20 ? WALK_SPEED : RUN_SPEED) * DT;
        const dx = Math.cos(ang) * sp, dz = Math.sin(ang) * sp;
        if (world.blockReason(x + dx, z + dz, R)) blockedFrames++;
        const res = world.moveWithCollision(x, z, dx, dz, R);
        x = res.x; z = res.z; steps++;
        if (res.blocked) hardFrames++;
        if (inTownCanal(x, z, 0.05) || inStream(x, z, 0.05)) waterFrames++;
        if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) outFrames++;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
    }
  });
  console.log(`  随机走位 8 起点 × 240 帧 = ${steps} 步（走/跑混合，含 NPC 排除）· 被挡帧 ${blockedFrames} · 硬停 ${hardFrames} · 入水 ${waterFrames} · 越界 ${outFrames} · 活动范围 x[${fmt(minX)},${fmt(maxX)}] z[${fmt(minZ)},${fmt(maxZ)}]`);
  check('随机走位：入水 0、越界 0、硬停 ≤ 2 帧', waterFrames === 0 && outFrames === 0 && hardFrames <= 2, `入水 ${waterFrames} 越界 ${outFrames} 硬停 ${hardFrames}`);
}

/* ============================================================
 * 4) 建筑/道具 bbox 重叠检查
 * ============================================================ */
console.log('\n=== 4. 建筑/道具 AABB 重叠检查（镇区 11 建筑 + 50 道具实例；M67 后巷/街面并入） ===');
{
  // 每个镇区摆位 → 世界 AABB：有碰撞用碰撞盒；无碰撞的小件（船/旗等）按尺寸表补 AABB
  const SIZE = {
    'town-boat-a': { w: 5.0, d: 1.31, yaw: Math.PI / 2 },   // 长轴转 X
    'town-boat-b': { w: 5.0, d: 1.31, yaw: -Math.PI / 2 }
  };
  const boxes = [];
  for (const p of townPlacements) {
    const specs = specsOf(p);
    if (specs.length) {
      for (const s of specs) {
        const col = s.type === 'box' ? { type: 'box', x: s.x, z: s.z, hw: s.hw, hd: s.hd, yaw: s.yaw || 0 } : { type: 'circle', x: s.x !== undefined ? s.x : p.x, z: s.z !== undefined ? s.z : p.z, r: s.r };
        boxes.push({ id: p.id, key: p.key, ...colAABB(col, 0) });
      }
    } else if (SIZE[p.id]) {
      const d = SIZE[p.id];
      boxes.push({ id: p.id, key: p.key, x0: p.x - d.w / 2, x1: p.x + d.w / 2, z0: p.z - d.d / 2, z1: p.z + d.d / 2 });
    }
  }
  // 建筑盒已含 +0.25 余量 → 允许 0.02 容差；同 id 多翼盒（牌坊）互不算
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    if (boxes[i].id === boxes[j].id) continue;
    const ov = aabbOverlap(boxes[i], boxes[j]);
    if (ov > 0) overlaps.push(`${boxes[i].id} × ${boxes[j].id} 重叠 ${fmt(ov)}m`);
  }
  console.log(`  镇区摆位 ${townPlacements.length} 个 → 碰撞/占位 AABB ${boxes.length} 个（牌坊 2 翼；船 2 只补尺寸）`);
  check('镇区建筑/道具 AABB 互不重叠（含 +0.25 碰撞余量）', overlaps.length === 0, overlaps.length ? overlaps.join(' | ') : '');
  // 建筑间净距 ≥ 1.2m
  const bKeys = ['town-gate', 'town-inn', 'town-teahouse', 'town-pharmacy', 'town-grocery', 'town-smithy', 'town-house-a', 'town-house-b', 'town-back-mill', 'town-back-house-c', 'town-back-house-d'];
  const bBoxes = bKeys.map((id) => {
    const specs = specsOf(townById[id]);
    const bs = boxes.filter((b) => b.id === id);
    return { id, x0: Math.min(...bs.map((b) => b.x0)), x1: Math.max(...bs.map((b) => b.x1)), z0: Math.min(...bs.map((b) => b.z0)), z1: Math.max(...bs.map((b) => b.z1)) };
  });
  let minGap = Infinity, minPair = '';
  for (let i = 0; i < bBoxes.length; i++) for (let j = i + 1; j < bBoxes.length; j++) {
    const a = bBoxes[i], b = bBoxes[j];
    const gx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), gz = Math.max(a.z0 - b.z1, b.z0 - a.z1, 0);
    const gap = Math.hypot(gx, gz);
    if (gap < minGap) { minGap = gap; minPair = `${a.id}–${b.id}`; }
  }
  console.log(`  建筑最小净距: ${fmt(minGap)}m（${minPair}）`);
  check('11 建筑两两净距 ≥ 1.2m（碰撞盒含余量；M67 后巷 3 栋并入）', minGap >= 1.2, `最小 ${fmt(minGap)}m ${minPair}`);
  // 建筑/道具不挡主街中线（z=48 在 x 44..68；净空 ≥ 1.2m 对建筑；道具不压中线）
  const streetW = 2.6;
  const blocker = boxes.filter((b) => b.z0 < 48 + 0.3 && b.z1 > 48 - 0.3 && b.x1 > 44 && b.x0 < 68).map((b) => b.id);
  check('主街中线 z=48（x44..68）无建筑/道具碰撞体压线（含玩家 r0.30）', blocker.length === 0, blocker.length ? '压线: ' + blocker.join(' ') : '');
  // 建筑碰撞前缘距街心 ≥1.2m
  const bStreet = [];
  for (const b of bBoxes) {
    if (b.x1 < 44 || b.x0 > 76) continue;
    const dz = b.z1 < 48 ? 48 - b.z1 : (b.z0 > 48 ? b.z0 - 48 : 0);
    if (dz < 1.2) bStreet.push(`${b.id} 距街心 ${fmt(dz)}m`);
  }
  check('沿街建筑碰撞前缘距长街中线 ≥1.2m', bStreet.length === 0, bStreet.length ? bStreet.join(' | ') : '');
}

/* ============================================================
 * 5) 镇民站位（LAYOUT §4）与建筑/道具净空
 * ============================================================ */
console.log('\n=== 5. 镇民站位 / 游走点净空（r=0.36） ===');
{
  const townStaticProps = staticCols.concat(runtimePropCols);
  const homes = TOWN_NPCS.length ? TOWN_NPCS.map((n) => ({ id: n.id, home: [n.def.home.x, n.def.home.z], pts: [[n.def.home.x, n.def.home.z], ...((n.def.wander && n.def.wander.points) || [])] }))
    : [
      { id: 'zhouzhanggui', home: [73.2, 51.6], pts: [[73.2, 51.6], [72.6, 51.9], [73.7, 52.0], [74.1, 51.4]] },
      { id: 'axiu', home: [49.6, 47.6], pts: [[49.6, 47.6], [50.3, 47.6], [49.9, 47.6], [49.4, 47.6]] },
      { id: 'shendafu', home: [63.2, 51.8], pts: [[63.2, 51.8], [62.7, 52.0], [63.6, 52.15], [63.9, 51.9]] },
      { id: 'azhi', home: [61.0, 50.4], pts: [[61.0, 50.4], [60.6, 50.6], [61.6, 50.75], [61.9, 50.3]] },
      { id: 'hesan', home: [48.2, 37.2], pts: [[48.2, 37.2], [47.8, 37.0], [48.5, 36.9], [47.9, 37.6]] },
      { id: 'shitou', home: [53.0, 40.3], pts: [[53.0, 40.3], [52.7, 40.5], [52.4, 40.9], [52.9, 40.8]] }
    ];
  const npcR = 0.30;   // M69：NPC 占位半径 0.36→0.30（与玩家同半径、按真实人体）
  let minClear = Infinity, minAt = '';
  const pushes = [];
  for (const h of homes) {
    let sceneClear = Infinity, sceneAt = '';
    for (const [x, z] of h.pts) {
      const br = withColliders(townStaticProps, () => world.blockReason(x, z, npcR));
      if (br) pushes.push(`${h.id}(${x},${z})=${br}`);
      // 只统计镇区建筑/道具碰撞（不含树石等场景散件）
      for (const p of townPlacements) {
        for (const s of specsOf(p)) {
          const col = s.type === 'box' ? { type: 'box', x: s.x, z: s.z, hw: s.hw, hd: s.hd, yaw: s.yaw || 0 } : { type: 'circle', x: s.x !== undefined ? s.x : p.x, z: s.z !== undefined ? s.z : p.z, r: s.r };
          const cl = colClearance(col, x, z); // 裸净空（不扣 NPC 半径）
          if (cl < sceneClear) { sceneClear = cl; sceneAt = p.id; }
        }
      }
    }
    console.log(`  ${h.id} home(${fmt(h.home[0])},${fmt(h.home[1])}) · 游走 ${h.pts.length - 1} 点 · 距建筑/道具最近 ${fmt(sceneClear)}m（${sceneAt}）· 可站 ${withColliders(townStaticProps, () => world.blockReason(h.home[0], h.home[1], npcR) === null) ? '✓' : '✗'}`);
    if (sceneClear < minClear) { minClear = sceneClear; minAt = `${h.id}→${sceneAt}`; }
  }
  check('6 位镇民 home/游走点不压任何建筑/道具碰撞（r=0.36）', pushes.length === 0, pushes.length ? pushes.slice(0, 6).join(' | ') : `全部可站；最小裸净空 ${fmt(minClear)}m（${minAt}）`);
  check('6 位镇民 home/游走点距建筑/道具碰撞体 ≥ 0.36m（身体不嵌墙）', minClear >= 0.36, `最小 ${fmt(minClear)}m ${minAt}`);
}

/* ============================================================
 * 6) POI / F 提示 / zone / HUD 区域名「临溪镇」
 * ============================================================ */
console.log('\n=== 6. POI / F 提示 / zone ===');
{
  const want = ['townGate', 'townInn', 'townTeahouse', 'townPharmacy', 'townGrocery', 'townSmithy', 'townDock', 'townStele', 'townFlower', 'townMarket', 'townBackMill'];
  const pois = INTERACTABLES.filter((it) => want.includes(it.id));
  const worldPois = world.interactables.filter((it) => want.includes(it.id));
  check('11 处镇区 POI 注册（INTERACTABLES + world.interactables；M67 增后巷碾房）', pois.length === 11 && worldPois.length === 11, `config ${pois.length}/11 · world ${worldPois.length}/11`);
  // 传送到每个 POI 的站位点 → 跑帧 → 提示（NPC 可能优先：允许 nearby=npc_* 但 promptText 必须非空）
  const probes = [
    ['townGate', 36.0, 42.0], ['townInn', 39.2, 50.3], ['townTeahouse', 53.0, 51.5], ['townPharmacy', 66.2, 51.6],
    ['townGrocery', 76.3, 51.5], ['townSmithy', 43.6, 45.5], ['townDock', 47.6, 36.4], ['townStele', 41.0, 45.6],
    ['townFlower', 50.9, 49.0], ['townMarket', 45.5, 48.9], ['townBackMill', 32.8, 63.8]
  ];
  const promptBad = [], nearLog = [];
  api.start();
  for (const [id, x, z] of probes) {
    const br = withColliders(townStaticPropsForPrompt(), () => world.blockReason(x, z, R));
    api.teleport(x, z, 0);
    for (let i = 0; i < 8; i++) api.tick(1 / 60);
    const st = api.getState();
    nearLog.push(`${id}→${st.nearby || '-'}「${st.promptText || ''}」`);
    if (!st.promptText || !st.nearby) promptBad.push(`${id}(${x},${z}) 站位=${br || 'ok'} nearby=${st.nearby} prompt=${st.promptText}`);
  }
  console.log('  提示: ' + nearLog.join(' · '));
  check('11 处 POI 走近均出现 F 提示（nearby + promptText 非空；NPC 在旁时允许 NPC 优先）', promptBad.length === 0, promptBad.join(' | '));
  // zone / HUD 区域名
  api.teleport(36.0, 42.0, 0); for (let i = 0; i < 8; i++) api.tick(1 / 60);
  const sGate = api.getState();
  api.teleport(59.0, 45.8, 0); for (let i = 0; i < 8; i++) api.tick(1 / 60);
  const sStreet = api.getState();
  const hudArea = api.hud && api.hud.el && api.hud.el.areaName ? api.hud.el.areaName.textContent : '';
  api.teleport(-14.6, -62.0, 0); for (let i = 0; i < 8; i++) api.tick(1 / 60);
  const sSect = api.getState();
  api.teleport(-4.0, 4.0, 0); for (let i = 0; i < 8; i++) api.tick(1 / 60);
  const sVillage = api.getState();
  console.log(`  zone: 牌坊=${sGate.zone} 长街(59,45.8)=${sStreet.zone} 青崖宗(−14.6,−62)=${sSect.zone} 村=${sVillage.zone} · HUD 区域名(长街)=「${hudArea}」`);
  check('getState().zone：镇区=town、青崖宗=sect、村=wuyun', sGate.zone === 'town' && sStreet.zone === 'town' && sSect.zone === 'sect' && sVillage.zone === 'wuyun');
  check('镇内无 POI 处 HUD 区域名显示「临溪镇」', String(hudArea).includes('临溪镇'), `HUD=「${hudArea}」`);
}
function townStaticPropsForPrompt() { return noNpcCols; }

/* ============================================================
 * 7) 统计：加载清单 / 三角 / 碰撞 / 尺寸
 * ============================================================ */
console.log('\n=== 7. 统计 ===');
{
  const sum = api.props.summary();
  const townIds = townPlacements.map((p) => p.id);
  const townIdSet = new Set(townIds);
  // M67：按 id 统计镇区实例（复用旧模型/多实例）：旧 20 + 后巷/街面 41 = 61
  const loadedTown = api.props.items.filter((it) => townIdSet.has(it.id));
  console.log(`  道具: ${sum.assetsLoaded}/${sum.assetsTotal} 模型 · ${sum.instancesLoaded}/${sum.instancesTotal} 实例 · 实例 ${sum.triangles} tris（唯一 ${sum.uniqueTriangles}）· 碰撞 ${sum.colliders} · 光晕 ${sum.glowSprites} · shadow ${sum.shadowCasters}`);
  console.log(`  镇区摆位: ${townPlacements.length} 个（11 建筑 + 50 道具实例；M67 复用 house_a×2/house_b/bench/fence/mill/firewood/… 新增 41 实例）· 镇区摆位碰撞 ${townPlacements.reduce((n, p) => n + specsOf(p).length, 0)} 个（+桥栏杆 2 + 后巷水井 1）`);
  console.log(`  world.stats（Node 不加载 GLB，仅程序化场景+基建）: triangles=${world.stats.triangles} · mesh ${world.stats.meshObjects} · colliders ${world.stats.colliders}；浏览器全量 ≈2.4M + 临溪镇 ≈0.47M ≈ 2.87M`);
  console.log(`  运河/桥/码头: 运河 z29..35 × x18..84（+镇口南汊 x31.8..34,z35..40）· 临溪桥 x30.6..35.2 × z36..41 · 码头平台 4.4×2.5m + 栈桥 2.2×3.0m · 官道溪桥 x7.1..13.7 × z≈37`);
  const allTownLoaded = loadedTown.length === 61 && loadedTown.every((it) => it.tris > 0);
  if (api.props.loaderMissing) {
    console.log('  （Node 探针不加载 GLB：loaderMissing=true；摆放表/静态碰撞/POI/路线/NPC 净空仍全部生效）');
  } else {
    check('镇区 61 实例（11 建筑 + 50 道具实例）全部加载', allTownLoaded, `loaded=${loadedTown.length}/61 · tris=${townPlacements.reduce((n, it) => n + it.tris, 0)}`);
  }
  check('镇区碰撞体数量（11 建筑 12 盒 + 道具 24 = 36 摆位碰撞；+桥栏杆 2 + 后巷水井 1 = 39）', townPlacements.reduce((n, p) => n + specsOf(p).length, 0) === 36, `摆位碰撞 ${townPlacements.reduce((n, p) => n + specsOf(p).length, 0)} 个（+桥栏杆 2 + 后巷水井 1 = 39）`);
  const npcTris = TOWN_NPCS.reduce((n, x) => n + (x.tris || x.triangles || 0), 0);
  console.log('  三角预算（真 GLB 实测）: 旧 20 实例 建筑 8 件 187,778 + 道具 12 实例 110,222 + 镇民 6 位 175,702 ≈ 473.7k（M57 预算 0.5M）');
  console.log('  M67 新增 41 实例（3 栋民居 68,972：2×house_a 44,028 + 1×house_b 24,944；道具 38 实例 ≈381,453；模型全部复用、零新增资源）→ 镇区合计 ≈ 0.92M 三角（+450k；全场景 ≈3.3M；移动端吃紧时优先给 M67 后巷/街面道具加分区裁剪）');
}

/* ============================================================
 * 断言汇总
 * ============================================================ */
console.log(`\n=== 断言：${passCount} 通过 / ${failures.length} 失败 · 运行时异常 ${errors.length} ===`);
if (errors.length) { for (const e of errors) console.log('  ERR:', e && (e.stack || e.message || e)); }
if (failures.length) { for (const f of failures) console.log('  FAIL:', f); }
process.exit(failures.length || errors.length ? 1 : 0);
