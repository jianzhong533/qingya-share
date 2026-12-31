#!/usr/bin/env node
/* collision_check.mjs — M69 真形碰撞验收探针（替代已归档的 M52 propswalk_check）
 *
 * 用真 three.js + 假 WebGLRenderer/DOM 在 Node 里启动真 main.js → 真 world.js/props.js/landmarks.js。
 * 验证：① prop_colliders.js 与 GLB/摆位同步（调 footprints.mjs --check）；② 运行时碰撞体与表一一对应；
 *       ③ 真形契约：房屋正面停最低台阶外沿、侧面停台基外沿；石灯/告示牌/竹篱/井/树/田块按真实占地挡；
 *       ④ 旧空气墙消失（房屋侧/井/树能贴近真实轮廓）；⑤ 门洞可走（山门/镇口牌坊/宗门牌坊）；
 *       ⑥ 低矮可跨物不挡（竹匾/茶具）；⑦ 新挡物件（花盆/水桶/柴垛/晒药架/告示牌）；⑧ 相机只被高物体挡。
 * 口径：玩家 R=0.30、身高≈1.88m；碰撞=实体离地 0.08–1.90m 的真实水平占地。
 * 用法：node tools/collision_check.mjs（退出码 0=全过）
 */
import { spawnSync } from 'node:child_process';
import { PROP_COLLIDERS, PROP_COLLIDER_META } from '../js/prop_colliders.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ANCHORS, PLAYER_TUNING } from '../js/config.js';
import { streamCenterX, inStream, isOnBridge, groundHeightAt } from '../js/terrain.js';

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
 * 1) 真形碰撞表 & 运行时一致性
 * ============================================================ */
const META = PROP_COLLIDER_META;
const tableIds = Object.keys(PROP_COLLIDERS);
const tableShapes = tableIds.reduce((n, id) => n + PROP_COLLIDERS[id].length, 0);
check('碰撞表：189 摆位 → 166 有碰撞 / 172 个碰撞体（自动生成）',
  META.placements === 189 && META.withColliders === 166 && META.shapes === 172 && tableIds.length === 166 && tableShapes === 172,
  JSON.stringify({ placements: META.placements, withColliders: META.withColliders, shapes: META.shapes }));

const gen = spawnSync(process.execPath, [path.resolve(QROOT, '../art/props_collision/footprints.mjs'), '--check'], { cwd: QROOT, encoding: 'utf8' });
check('prop_colliders.js 与当前 GLB/摆位一致（footprints.mjs --check）', gen.status === 0, ((gen.stdout || '') + (gen.stderr || '')).trim().split('\n').pop());

const colKey = (c) => c.type === 'box'
  ? `box|${c.x.toFixed(2)}|${c.z.toFixed(2)}|${c.hw.toFixed(2)}|${c.hd.toFixed(2)}|${(c.yaw || 0).toFixed(3)}`
  : `circle|${c.x.toFixed(2)}|${c.z.toFixed(2)}|${c.r.toFixed(2)}`;
const runtimeKeys = new Map();
for (const c of world.colliders) runtimeKeys.set(colKey(c), (runtimeKeys.get(colKey(c)) || 0) + 1);
let miss = 0;
for (const id of tableIds) for (const s of PROP_COLLIDERS[id]) {
  const c = s.type === 'box' ? { ...s, yaw: s.yaw || 0 } : s;
  if (!runtimeKeys.get(colKey(c))) miss++;
}
check('碰撞表 172 个碰撞体全部进入 world.colliders（无漏登/错位）', miss === 0, `缺 ${miss}`);
const propRecs = api.props.colliderRecords.filter((r) => r.active);
const propShapeCount = tableIds.filter((id) => propRecs.some((r) => r.id === id)).reduce((n, id) => n + PROP_COLLIDERS[id].length, 0);
check('道具运行时碰撞记录数 = PROP 摆位在表中的形状数', propRecs.length === propShapeCount, `${propRecs.length} / ${propShapeCount}`);
check('NPC 占位半径已按真实人体 0.30（旧 0.36）', api.npcs.list.every((n) => n.collider && Math.abs(n.collider.r - 0.30) < 1e-6), api.npcs.list.length + ' 人');

/* ============================================================
 * 2) 工具：定点 / 逼近 / 冲撞
 * ============================================================ */
const blocked = (x, z) => !!world.blockReason(x, z, R);
const free = (x, z) => !world.blockReason(x, z, R);
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : String(v));
function firstBlocked(ox, oz, dx, dz, from, to = 0) {
  for (let d = from; d >= to; d -= 0.02) if (blocked(ox + dx * d, oz + dz * d)) return d;
  return null;
}
function charge(x, z, dx, dz, steps = 90, sp = 0.12) {
  for (let i = 0; i < steps; i++) {
    const r = world.moveWithCollision(x, z, dx * sp, dz * sp, R);
    x = r.x; z = r.z;
    if (r.blocked) break;
  }
  return { x, z };
}

/* ---------- 2.1 栖云坞·家（M70）：台阶/廊台可走上去，墙前停；侧面同理 ---------- */
{
  const H = ANCHORS.home, yaw = H.yaw;
  const f = { x: Math.sin(yaw), z: Math.cos(yaw) };      // 局部 +Z（正面/门廊）
  const s = { x: -Math.cos(yaw), z: Math.sin(yaw) };    // 局部 -X（屋侧）
  const at = (lx, lz) => ({ x: H.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: H.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) });
  const wallFront = H.d / 2 + R;                          // 墙前 + R
  const p3 = at(0, 4.40), p2 = at(0, 4.00), p1 = at(0, 3.50), pPorch = at(0, 3.14), pOut = at(0, 4.90);
  const y3 = groundHeightAt(p3.x, p3.z), y2 = groundHeightAt(p2.x, p2.z), y1 = groundHeightAt(p1.x, p1.z), yP = groundHeightAt(pPorch.x, pPorch.z), yO = groundHeightAt(pOut.x, pOut.z);
  check('台阶/廊台可站：最低步/中步/步1/廊台四点在碰撞里都不挡', free(p3.x, p3.z) && free(p2.x, p2.z) && free(p1.x, p1.z) && free(pPorch.x, pPorch.z));
  check('台面高度：最低步 0.315 / 中步 0.42 / 廊台 0.46（外部地面 <0.25）',
    Math.abs(y3 - 0.315) <= 0.02 && Math.abs(y2 - 0.42) <= 0.02 && Math.abs(y1 - 0.46) <= 0.02 && Math.abs(yP - 0.46) <= 0.02 && yO < 0.25,
    `y=${f2(y3)}/${f2(y2)}/${f2(y1)}/${f2(yP)}，外 ${f2(yO)}`);
  const front = firstBlocked(H.x, H.z, f.x, f.z, 8);
  check('房屋正面：可一路走上台阶/廊台，停在墙前（不再被台阶或整块盒提前挡）', front !== null && Math.abs(front - wallFront) <= 0.05, `停 ${f2(front)} / 应 ${f2(wallFront)}（旧 0.74 空气墙 3.79；M69 台阶 4.84）`);
  // 侧面：在 10 栋房屋里自动找干净侧面，验「可上到台基、停在墙侧 0.30m」
  {
    let found = null;
    for (const k of ['ancestral', 'farmA', 'farmB', 'farmC', 'westHut', 'eastHut', 'herbHut', 'home', 'teaHouse', 'school']) {
      const Hh = ANCHORS[k], y = Hh.yaw;
      const dirs = [
        { x: Math.cos(y), z: -Math.sin(y), n: '+X' }, { x: -Math.cos(y), z: Math.sin(y), n: '-X' },
        { x: Math.sin(y), z: Math.cos(y), n: '+Z' }, { x: -Math.sin(y), z: -Math.cos(y), n: '-Z' }
      ];
      for (const d of dirs) {
        const exp = (d.n.endsWith('X') ? Hh.w / 2 : Hh.d / 2) + R;
        let clear = true;
        for (let t = 8; t >= exp + 0.35; t -= 0.05) if (blocked(Hh.x + d.x * t, Hh.z + d.z * t)) { clear = false; break; }
        if (!clear) continue;
        const stop = firstBlocked(Hh.x, Hh.z, d.x, d.z, exp + 0.6);
        if (stop !== null && Math.abs(stop - exp) <= 0.05) { found = { k, d, exp, stop }; break; }
      }
      if (found) break;
    }
    check('房屋侧面：可走上台基边，停在墙侧 0.30m', !!found, found ? `${found.k} ${found.d.n} 停 ${f2(found.stop)} / 应 ${f2(found.exp)}` : '未找到干净侧面');
  }
  const end = charge(H.x + f.x * 7, H.z + f.z * 7, -f.x, -f.z, 160, 0.12);
  const dEnd = Math.hypot(end.x - H.x, end.z - H.z);
  const yEnd = groundHeightAt(end.x, end.z);
  check('冲撞房屋：走上台阶停在墙前（不穿墙、不卡在台阶）', dEnd >= H.d / 2 - 0.02 && dEnd <= wallFront + 0.30 && Math.abs(yEnd - 0.46) <= 0.03, `停在 ${f2(dEnd)}m（墙 ${f2(H.d / 2)}），脚下台面 ${f2(yEnd)}`);
  // 玩家实际 y：落到台阶/廊台时脚高跟台面（teleport+tick 验真 simulate 前的高度赋值）
  api.teleport(p2.x, p2.z); api.tick(0.05);
  const yPlayer2 = api.getState().player.y;
  api.teleport(pPorch.x, pPorch.z); api.tick(0.05);
  const yPlayerP = api.getState().player.y;
  api.teleport(pOut.x, pOut.z); api.tick(0.05);
  const yPlayerO = api.getState().player.y;
  check('玩家脚高：中步 0.42 / 廊台 0.46 / 场外 0.15（走上台阶不陷地）', Math.abs(yPlayer2 - 0.42) <= 0.03 && Math.abs(yPlayerP - 0.46) <= 0.03 && yPlayerO < 0.25, `中步 ${f2(yPlayer2)} / 廊台 ${f2(yPlayerP)} / 场外 ${f2(yPlayerO)}`);
  const sp = api.npcs.byId.shenpo;
  check('沈婆婆站在廊台（脚踩台面 0.46，不陷台基）', sp && Math.abs(sp.y - 0.46) < 0.04, sp ? `y=${f2(sp.y)}` : '无');
  // 村塾廊下书案（台上物）：可上廊台，但书案按真实 1.0×0.48 挡
  {
    const S = ANCHORS.school, y2 = S.yaw;
    const desk = { x: S.x + (S.w * 0.2) * Math.cos(y2) + (S.d / 2 + 0.42) * Math.sin(y2), z: S.z - (S.w * 0.2) * Math.sin(y2) + (S.d / 2 + 0.42) * Math.cos(y2) };
    check('村塾廊下书案：玩家能上廊台，书案处被挡（台上物有碰撞）', blocked(desk.x, desk.z) && Math.abs(groundHeightAt(desk.x, desk.z) - 0.46) <= 0.02, `(${f2(desk.x)},${f2(desk.z)})`);
  }
}

/* ---------- 2.13 山石（M70）：大石按真实大小挡路；小石不挡、走过/跑过可踢飞 ---------- */
{
  const RF = world.rockField;
  const bigCols = world.colliders.filter((c) => c.rock);
  const kick = RF ? RF.kick : [];
  const radii = bigCols.map((c) => c.r).sort((a, b) => a - b);
  check('山石分档：大石有碰撞（按真实大小 0.92×s，最小 0.58m）；小石进可踢清单', !!RF && bigCols.length > 0 && kick.length > 20,
    `大石 ${bigCols.length} 个（r ${f2(radii[0])}–${f2(radii[radii.length - 1])}）· 可踢小石 ${kick.length} 颗`);
  check('大石挡路：大石圆心不可站（玩家/相机都不穿）', bigCols.length > 0 && bigCols.every((c) => blocked(c.x, c.z) && c.cam === false), `${bigCols.length} 个`);
  // 找一颗四周没有别的碰撞的小石，验证「不挡 + 可踢飞 + 会落地停住」
  const clear = kick.find((k) => {
    if (!free(k.x, k.z)) return false;
    for (const c of world.colliders) {
      if (c.keepoutOnly) continue;
      if (c.type === 'circle') { if (Math.hypot(k.x - c.x, k.z - c.z) < c.r + 0.55) return false; }
      else { const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0), dx = k.x - c.x, dz = k.z - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; if (Math.abs(lx) < c.hw + 0.55 && Math.abs(lz) < c.hd + 0.55) return false; }
    }
    return true;
  });
  check('小石不挡路：可踢小石中心可直接走过（旧 collide 小石会卡脚）', !!clear, clear ? `小石 (${f2(clear.x)},${f2(clear.z)}) r=${f2(clear.r)}` : '未找到四周空旷的小石');
  if (clear) {
    const x0 = clear.x, z0 = clear.z;
    world._rockFocus = { x: x0 - 0.62, z: z0 };
    world._updateRocks(0.016, { x: x0 - 0.52, z: z0 });   // 以 6.25m/s 走过小石
    const kicked = RF.active.includes(clear);
    for (let i = 0; i < 180; i++) world._updateRocks(1 / 60, null);   // 3 秒模拟：飞起→落地→滚停
    const moved = Math.hypot(clear.x - x0, clear.z - z0);
    const settled = !clear.active && RF.active.length === 0;
    check('小石可被踢飞：走过即起飞、飞出 >0.3m、3 秒内落地停住', kicked && moved > 0.3 && settled, `踢中=${kicked} 位移 ${f2(moved)}m 停住=${settled}`);
    // 踢飞只是视觉/位置变化，不产生新碰撞（小石仍不挡）
    check('踢飞后仍是小石：不生成碰撞体（不会被自己踢出的石头卡住）', bigCols.length === world.colliders.filter((c) => c.rock).length);
  }
}

/* ---------- 2.2 指路牌：低牌挡 / 高牌下可走 ---------- */
{
  const sp = { x: -13.2, z: 12.2 };
  const low = { x: sp.x + 0.84 * Math.cos(-1.15), z: sp.z - 0.84 * Math.sin(-1.15) };   // 药庐牌 y=1.46（最低）
  const high = { x: sp.x + 0.84 * Math.cos(-0.35), z: sp.z - 0.84 * Math.sin(-0.35) };  // 问剑台牌 y=2.50（最高，底 2.30m）
  check('指路牌：下层木牌挡住（旧 r0.28 只挡杆、可穿牌）', blocked(low.x, low.z), `牌心(${f2(low.x)},${f2(low.z)})`);
  check('指路牌：最高一块（底 2.30m）可从下面走过', free(high.x, high.z), `高牌心(${f2(high.x)},${f2(high.z)})`);
}

/* ---------- 2.3 石灯：按真实底座（旧 r0.15 可穿） ---------- */
{
  const L = { x: -8.25, z: 12.7 };
  const d = firstBlocked(L.x, L.z, 1, 0, 3.2);
  check('石灯：按真实 0.70×0.64 底座挡（旧 r0.15 可穿）', d !== null && Math.abs(d - (0.35 + R)) <= 0.04, `从东侧停 ${f2(d)} / 应 0.65`);
  check('石灯：灯心不可站', blocked(L.x, L.z));
}

/* ---------- 2.4 告示牌：旧无碰撞 → 现按牌面挡 ---------- */
{
  check('告示牌：牌心挡住（旧无碰撞可穿）', blocked(-7.3, 9.7));
  check('告示牌前 1.2m 可站', free(-7.3, 10.9));
}

/* ---------- 2.5 竹篱：按真实篱线挡 ---------- */
{
  const d = firstBlocked(-18.5, 1.35, 0, 1, 3);
  check('竹篱：停在篱线外 0.30m（真实 0.10m 厚）', d !== null && Math.abs(d - (0.05 + R)) <= 0.04, `从南侧停 ${f2(d)} / 应 0.35`);
}

/* ---------- 2.6 古井：井栏真实外沿，旧 1.38m 圈太大 ---------- */
{
  const d = firstBlocked(-2.4, -3.4, -1, 0, 3);
  const exp = Math.hypot(0.92 + 0.15, 0.28) + 0.005 + R;
  check('古井：停在井栏真实外沿（旧 r1.38 空气圈）', d !== null && Math.abs(d - exp) <= 0.05, `从西侧停 ${f2(d)} / 应 ${f2(exp)}（旧 1.68）`);
  check('古井：井栏外 0.15m 可站（旧被空气圈挡）', free(-2.4 - (exp - R + 0.15 + 0.3), -3.4));
}

/* ---------- 2.7 门洞：山门 / 镇口牌坊 / 宗门牌坊可通行 ---------- */
{
  check('栖云坞山门：门洞中央可通行', free(-9.8, 11.2));
  check('临溪镇牌坊：中央门洞可通行（z 41.3–42.6）', free(36, 42) && free(36, 42.35));
  check('临溪镇牌坊：两翼与四柱按真实构件挡', blocked(36, 44.99) && blocked(36, 43.39) && blocked(36, 40.60) && blocked(36, 39.04));
  check('青崖宗牌坊：中央门洞可通行', free(-14.7, -55.5));
  check('青崖宗牌坊：内柱/翼墙按真实构件挡', blocked(-13.1, -55.5) && blocked(-16.34, -55.5) && blocked(-18.4, -55.5));
}

/* ---------- 2.8 临溪镇 GLB 民居：真形（旧=外框+0.25） ---------- */
{
  const hx = 57.5, hz = 41.57;                 // 真形盒中心（town-house-a 7.38×5.42）
  const d = firstBlocked(hx, hz, 0, 1, 8);
  const exp = 5.42 / 2 + R;                    // 2.71 + 0.30 = 3.01
  check('临溪民居：正面停在墙/台基真实外沿（旧外框+0.25 → 44.98）', d !== null && Math.abs(d - exp) <= 0.05, `从南侧停 ${f2(d)} / 应 ${f2(exp)}（旧 3.48）`);
  check('临溪民居：前 0.4m 空处可站（旧空气边）', free(57.5, 44.80));
  const end = charge(57.5, 48.0, 0, -1, 120, 0.12);
  check('冲撞临溪民居：不穿墙', end.z >= 41.57 + 5.42 / 2 - 0.05, `停在 z=${f2(end.z)}（前缘 44.28）`);
}

/* ---------- 2.9 树 / 老槐 / 田块 ---------- */
{
  const T = { x: -15.8, z: 8.8 };              // 家门口桃树 sc=0.92 → r=0.204
  const d = firstBlocked(T.x, T.z, 0, 1, 3.5);
  const exp = 0.20 * 0.92 + 0.02 + R;
  check('桃树：按真实树干半径挡（旧 0.53 空气圈）', d !== null && Math.abs(d - exp) <= 0.05, `从南侧停 ${f2(d)} / 应 ${f2(exp)}（旧 0.83）`);
  const dOld = firstBlocked(-6.9, -5.4, 0, 1, 4.5);
  check('老槐：树根石龛前挡住（按真实 1.5×0.86 石龛）', dOld !== null && Math.abs(dOld - (0.62 + 0.43 + R)) <= 0.06, `从南侧停 ${f2(dOld)} / 应 1.35`);
  const F = { x: -3.8, z: 19.4, w: 4.8, d: 3.2 };
  const df = firstBlocked(F.x + 1.4, F.z, 0, 1, 4.2);
  const expF = F.d / 2 + 0.14 + R;             // 田土+田埂外沿
  check('菜畦：按田土+田埂真实外沿挡（旧内缩 0.12）', df !== null && Math.abs(df - expF) <= 0.05, `从南侧停 ${f2(df)} / 应 ${f2(expF)}（旧 1.78）`);
}

/* ---------- 2.10 新挡的小件 & 低矮可跨物 ---------- */
{
  // M71：花盆/酒坛/石桌/竹匾/酒旗随茶坊搬到东岸小院（新址见 config ANCHORS.teaHouse）
  const newly = [['花盆', 13.9, 13.3], ['水桶', -2.0, -7.0], ['柴垛', -12.35, -10.3], ['晒药架', -13.0, -4.8], ['酒坛', 13.9, 11.2], ['石桌石凳', 21.0, 11.3]];
  const bad = newly.filter(([n, x, z]) => !blocked(x, z)).map(([n]) => n);
  check('旧无碰撞/偏小的大件现已按真实占地挡：' + newly.map(([n]) => n).join('、'), bad.length === 0, bad.join('、') || '全部挡住');
  const low = [['竹匾', -12.5, -6.25], ['竹匾', -9.15, 22.0], ['竹匾', 14.5, 10.4]];
  const badLow = low.filter(([n, x, z]) => blocked(x, z)).map(([n]) => n);
  check('低矮可跨物不挡（<0.28m）：竹匾 ×3（药架旁 / 打谷场 / 茶坊新院）', badLow.length === 0, badLow.join('、') || '可走过');
  check('布幡只挡杆、不挡布面：酒旗杆挡 / 0.6m 外可站', blocked(13.6, 12.2) && free(14.2, 12.2));
}

/* ---------- 2.10b M71：茶坊搬东岸 / 问剑台拆门楼 / 桥西头敞开 ---------- */
{
  // 茶坊新址：台阶可上、墙前停、前院可站
  const T = ANCHORS.teaHouse;
  check('茶坊新址：台基在 (17.8,17.6)、正面朝北（对东岸土路）', Math.abs(T.x - 17.8) < 1e-6 && Math.abs(T.z - 17.6) < 1e-6 && Math.abs(T.yaw - Math.PI) < 1e-6);
  const f3 = free(17.8, 13.2) && free(17.8, 13.6) && free(17.8, 14.2) && free(17.8, 14.5);
  check('茶坊台阶/廊台可站（最低步 13.2 → 墙前 14.5 一路不挡）', f3);
  const yStep = groundHeightAt(17.8, 13.4), yPorch = groundHeightAt(17.8, 14.5), yOut = groundHeightAt(17.8, 12.4);
  check('茶坊台面高度：最低步 0.315 / 廊台 0.46 / 院外 0.16', Math.abs(yStep - 0.315) <= 0.02 && Math.abs(yPorch - 0.46) <= 0.02 && yOut < 0.25, `y=${f2(yStep)}/${f2(yPorch)}/${f2(yOut)}`);
  check('茶坊：停在墙前 0.30m（不穿墙）', blocked(17.8, 14.8) && !blocked(17.8, 14.6));
  // 新前院：茶摊/石桌/长凳/石灯按真形挡；走道（支路 18.0 一线 + 院心）可站
  check('茶坊新院：茶摊/石桌/长凳/石灯按真形挡', blocked(16.1, 11.0) && blocked(21.0, 11.3) && blocked(20.9, 12.85) && blocked(14.6, 9.7));
  check('茶坊新院：门前走道可站（支路 18.0 / 院心 17.8,12.5 / 摊前 17.0,11.4）', free(18.0, 10.5) && free(17.8, 12.5) && free(17.0, 11.4));
  // 旧茶坊旧址与桥西头：完全敞开（房角不再贴桥头）
  check('桥西头敞开：旧茶坊址 (4.8,7.7) 与桥头 (6.15,3.42) 周围可站', free(4.8, 7.7) && free(5.6, 5.0) && free(6.15, 3.42) && free(4.5, 5.5) && free(3.0, 4.5));
  // 骆货郎新位：离路 1.9m、不在路上
  const luo = api.npcs.byId.luo;
  check('骆货郎迁东岸路侧 (15.2,8.6)（离土路 1.9m；旁 0.9m 可站可搭话）',
    !!luo && Math.abs(luo.def.home.x - 15.2) < 1e-6 && Math.abs(luo.def.home.z - 8.6) < 1e-6
    && luo.collider && Math.abs(luo.collider.x - 15.2) < 0.02 && Math.abs(luo.collider.z - 8.6) < 0.02 && free(16.0, 9.0) && free(14.7, 8.0));
  // 问剑台：门楼已拆（旧门柱位置不挡）、门口 7m 直线全通、两端石灯与石碑按真形挡
  check('问剑台门口：台前 7m 走到台心直线无阻（旧门楼位置已空）', [-7.5, -8.0, -8.4, -8.8, -9.2, -10.0, -11.0, -12.0, -13.0, -14.0].every((z) => free(-2.86, z)));
  check('问剑台：旧门柱 (0.0,-8.8)/(-5.7,-8.8) 不再挡（门楼已拆）', free(-5.7, -8.8) && free(0.0, -8.8));
  check('问剑台：石碑 (-6.16,-7.62) 与两盏石灯 (1.44,-8.22)/(-7.16,-8.22) 按真形挡', blocked(-6.16, -7.62) && blocked(1.44, -8.22) && blocked(-7.16, -8.22));
  check('问剑台：门口净宽 ≥3.2m（x -5.2..-0.5、z -8.6 一线可站）', free(-4.8, -8.6) && free(-3.5, -8.6) && free(-2.2, -8.6) && free(-1.0, -8.6));
}

/* ---------- 2.11 相机：只被高大物挡，不被台阶/矮物拉起 ---------- */
{
  check('相机：房屋墙体挡相机（不穿屋）', world.cameraBlocked(ANCHORS.home.x, ANCHORS.home.z));
  check('相机：竹篱/告示牌/石灯等矮物不挡相机', !world.cameraBlocked(-18.5, 1.35) && !world.cameraBlocked(-7.3, 9.7) && !world.cameraBlocked(-8.25, 12.7));
  check('相机：临溪民居/镇口牌坊挡相机', world.cameraBlocked(57.5, 41.57) && world.cameraBlocked(36, 44.99));
  const fy = ANCHORS.home.yaw;
  const stepCam = world.cameraBlocked(ANCHORS.home.x + Math.sin(fy) * 4.2, ANCHORS.home.z + Math.cos(fy) * 4.2);
  const porchCam = world.cameraBlocked(ANCHORS.home.x + Math.sin(fy) * 3.3, ANCHORS.home.z + Math.cos(fy) * 3.3);
  check('相机：台阶/廊台上方不拉镜头（旧整块盒会挡）', !stepCam && !porchCam);
}

/* ---------- 2.12 主路可走（出生点 → 山门 → 茶坊 / 村塾 / 家） ---------- */
{
  const pts = [[-6.9, 2.2], [-9.8, 11.2], [-1.7, -2.0], [-20.7, 10.7], [-6.0, -2.0], [16.8, 7.6], [18.6, 8.9], [18.0, 10.5], [17.8, 13.2]];
  const badP = pts.filter(([x, z]) => blocked(x, z));
  check('村心/东岸主路关键点均可站（山门洞、家门、茶坊前、村塾前、老槐/井旁）', badP.length === 0, badP.map((p) => p.join(',')).join(' ') || '全部可站');
}

console.log(`\n--- collision_check 汇总：passed=${passCount} failed=${failures.length} ---`);
if (failures.length) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
if (errors.length) { console.log('运行期异常：' + errors.map((e) => e && e.message).join('; ')); process.exit(1); }
process.exit(0);
