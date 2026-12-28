/* 临溪镇 6 位镇民（M57）接入探针：真 three.js + 假 WebGLRenderer/DOM + 真 main.js/npcs/paths/GLB。
   Node 桩取自 cache/tmp/wave_g/boot_base.mjs；FileLoader 替换为本地读盘，NPC GLB 走真加载/Meshopt 解码。
   用法：cd qingya3d && node tools/linxi_npc_check.mjs */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

let NOW = 0;
const rafQueue = [];
const errors = [];

// ---------- 2D canvas context 桩 ----------
function mkGrad() { return { addColorStop() {} }; }
function mkCtx() {
  const c = {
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
  return c;
}

// ---------- 通用 DOM 元素桩 ----------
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
Object.defineProperty(globalThis, 'location', { value: { search: (process.env.QY_SEARCH || '?hero=lowpoly'), hash: '', href: 'http://127.0.0.1:8902/', hostname: '127.0.0.1', protocol: 'http:', reload() {} }, configurable: true });
Object.defineProperty(globalThis, 'innerWidth', { value: 1280, writable: true, configurable: true });
Object.defineProperty(globalThis, 'innerHeight', { value: 720, writable: true, configurable: true });
Object.defineProperty(globalThis, 'devicePixelRatio', { value: 1, writable: true, configurable: true });
Object.defineProperty(globalThis, 'performance', { value: { now: () => NOW }, configurable: true });
globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
globalThis.cancelAnimationFrame = () => {};
// real timers kept for async GLB load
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
        set(v) {
          srcVal = v;
          // 同步触发 load，让 GLTFLoader 的纹理加载在 Node 里也能完成
          const fs = im._listeners.load || [];
          for (const f of fs) { try { f.call(im, {}); } catch (e) { /* ignore */ } }
        }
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

// ---------- 加载 three.js（UMD 挂到 globalThis.THREE） ----------
await import(ROOT + '/vendor/three.min.js');
const THREE = globalThis.THREE;
if (!THREE) { console.log('FAIL THREE not loaded'); process.exit(1); }
console.log('three r' + THREE.REVISION);
// 用本地文件读盘替换 FileLoader（无浏览器 XHR/fetch），让 main 的 GLB 加载能真正跑起来
{
  const vm = await import('node:vm');
  vm.runInThisContext(readFileSync(ROOT + '/vendor/GLTFLoader.js', 'utf8'));
  console.log('GLTFLoader attached:', !!THREE.GLTFLoader);
}
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  if (process.env.LOAD_DEBUG) console.log('[FileLoader]', url);
  try {
    const p = /^https?:/.test(url) ? url : ROOT + '/' + url;
    const b = readFileSync(p);
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    setTimeout(() => { try { onLoad(ab); } catch (e) { if (onError) onError(e); } }, 0);
  } catch (e) { if (onError) onError(e); }
};

// 假 WebGLRenderer：只记录调用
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
  setSize() {}
  setClearColor() {}
  render() { renderCalls++; this.info.render.calls = 1; }
  getContext() { return {}; }
  dispose() {}
  compile() {}
  setAnimationLoop() {}
}
THREE.WebGLRenderer = FakeRenderer;

const warns = [];
{ const _w = console.warn; console.warn = (...a) => { warns.push(a.map((x) => (x && x.message) ? x.message : String(x)).join(' ')); _w(...a); }; }

// ---------- 加载原型 ----------
process.on('uncaughtException', (e) => { errors.push(e); });
try {
  await import(ROOT + '/js/main.js');
} catch (e) {
  console.log('FAIL import main:', e && (e.stack || e.message));
  process.exit(1);
}
const api = globalThis.__QY3D__;
if (!api) {
  const fatal = byId('fatal-detail');
  console.log('FAIL boot: no __QY3D__; fatal-detail =', String(fatal.textContent || '').slice(0, 400));
  const fatalMsg = byId('fatal-msg'); console.log('fatal-msg =', String(fatalMsg.textContent || '').slice(0, 200));
  console.log('errors:', errors.map((e) => e && e.message));
  process.exit(1);
}
console.log('boot OK: state=' + api.getState().gameState + ' tri=' + JSON.stringify(api.getState().stats));

/* ============================================================
 * 临溪镇 6 位镇民探针（M57 · linxi-npcs）
 *   真 main.js + 真 npcs/paths + 真 GLB（FileLoader 走本地读盘 + Meshopt）
 *   覆盖：6 人定义/模型/动画/站位/面向/游走 + 可搭话 + 动态话头(≥2/人) + 人物卷渲染
 *         + 无任务/无奖励 + 出去再回来不丢 + ?paths=0 静态 3 话头回退（子进程实跑）
 *   用法：cd qingya3d && node tools/linxi_npc_check.mjs
 *   说明：真实 main.js 单例只能一种 URL 参数；回退模式由本脚本自动 spawn 子进程
 *         （QY_SEARCH='?hero=lowpoly&paths=0' + --fallback）实跑，父进程汇总。
 *   容错：若 linxi-world 的镇区（BOUNDS/town 碰撞）尚未落盘，world.blockReason 站位
 *         检查自动跳过并打印 [容错] 注明；其余坐标/镇区/净距/主街规则仍校验。
 * ============================================================ */
const ARG_FALLBACK = process.argv.includes('--fallback');
const FALLBACK_SEARCH = '?hero=lowpoly&paths=0';
const P = await import(ROOT + '/js/paths.js');
const CONFIG = await import(ROOT + '/js/config.js');
const { BOUNDS, PLAYER_TUNING, ANCHORS } = CONFIG;
const R = PLAYER_TUNING.radius;

const LINXI = [
  { id: 'zhouzhanggui', name: '周掌柜', role: '临溪镇 · 杂货铺·牙行掌柜', height: 1.70, home: { x: 73.2, z: 51.6 }, face: { x: 0, z: -1 }, faceLabel: '朝长街(-Z)', where: '杂货铺·牙行门口', speed: 0.7 },
  { id: 'axiu', name: '阿绣', role: '临溪镇 · 花摊卖花女', height: 1.62, home: { x: 49.6, z: 47.6 }, face: { x: 0, z: 1 }, faceLabel: '朝街(+Z)', where: '花摊后', speed: 0.72 },
  { id: 'shendafu', name: '沈大夫', role: '临溪镇 · 回春药行坐堂大夫', height: 1.72, home: { x: 63.2, z: 51.8 }, face: { x: 0, z: -1 }, faceLabel: '朝街(-Z)', where: '回春药行门口', speed: 0.66 },
  { id: 'azhi', name: '阿芷', role: '临溪镇 · 回春药行药童', height: 1.58, home: { x: 61.0, z: 50.4 }, face: { x: 0, z: -1 }, faceLabel: '朝街(-Z)', where: '药行/晒药匾旁', speed: 0.82 },
  { id: 'hesan', name: '何三', role: '临溪镇 · 码头老艄公', height: 1.66, home: { x: 48.2, z: 37.2 }, face: { x: 0, z: -1 }, faceLabel: '朝溪(-Z)', where: '码头/栈桥口', speed: 0.68 },
  { id: 'shitou', name: '石头', role: '临溪镇 · 码头力夫', height: 1.85, home: { x: 53.0, z: 40.3 }, face: { x: 0, z: 1 }, faceLabel: '朝街(+Z)', where: '码头货担旁', speed: 0.75 }
];
const LINXI_IDS = LINXI.map((x) => x.id);
const OLD14 = ['shibo', 'aheng', 'wenren', 'luo', 'shenpo', 'xuxiansheng', 'ahe', 'liu', 'gu', 'daoren', 'dizi', 'hanzhanglao', 'shoushan', 'jiaoxi'];
// 镇区 x22..82 / z38..78（LAYOUT §1）；何三按 §4 站 (48.2,37.2) 在码头岸线（平台 z34..36.5 以南），故 NPC 落位判定下沿放到 z=36.6
const TOWN = { minX: 22, maxX: 82, minZ: 36.6, maxZ: 78 };
const STREET_W = 2.6;

let pass = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}
const NOTE = (s) => console.log('  · ' + s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => api.getState();
const pstate = () => api.paths.state;
const frames = (n = 3) => { for (let i = 0; i < n; i++) api.tick(1 / 60); };
const labels = () => ((api.hud.lastTalkState && api.hud.lastTalkState.topics) || []).map((t) => t.label);
const cloneState = (s) => P.deserializeState(P.serializeState(s));

/** 长街中线 z（(44,48)→(58,48)→(68,48)→(76,47)）；临溪镇内只用到 x≥48 */
function streetZ(x) {
  if (x <= 48) return 48;
  if (x <= 68) return 48;
  if (x <= 76) return 48 - (x - 68) / 8;
  return 47;
}
const VALID_ACTS = new Set(['nod', 'shakeHead', 'laugh', 'bowHands', 'bow', 'shrug', 'sigh', 'think', 'strokeBeard', 'sip', 'beckon', 'wave', 'hop', 'stepBack', 'stepForward', 'guardStance', 'drawHalf', 'slashDemo']);
function actOk(act) {
  if (!act) return true;
  if (VALID_ACTS.has(act)) return true;
  if (/^(lookAt|present):(player|desk)$/.test(act)) return true;
  const m = /^(lookAt|present):(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(act);
  return !!m;
}
function allLines(d) {
  const out = [];
  const push = (x) => { if (x && typeof x.t === 'string') out.push(x); };
  push(d.first); (d.greet || []).forEach(push);
  (d.topics || []).forEach((t) => (t.lines || []).forEach(push));
  (d.smalltalk || []).forEach(push);
  return out;
}

/* ---------- 启动后等待 20 位 NPC 全部就绪（真 GLB 异步加载） ---------- */
api.start();
await wait(200);
let readyOk = false;
for (let i = 0; i < 500; i++) {
  const ls = api.npcs ? api.npcs.list : [];
  if (ls.length >= 20 && ls.every((n) => n.ready)) { readyOk = true; break; }
  await wait(100);
}
// 让开场帧把角色/NPC 状态落稳
for (let i = 0; i < 20; i++) { api.tick(1 / 60); }

const worldReady = BOUNDS.maxX >= 82 && BOUNDS.maxZ >= 80;
// 镇区地面是否已压平（terrain.js 由 linxi-world 负责；未合入时 6 人脚下仍是旧地形高度 → 容错跳过高度断言）
const townYs = LINXI.map((exp) => api.npcs.byId[exp.id].y);
const flatReady = townYs.every((y) => y >= 0.05 && y <= 0.32);
// 镇区建筑/道具碰撞体是否已合入（world.js/props.js 由 linxi-world 负责；未合入时 blockReason 只挡边界+NPC，不挡镇内建筑）
const npcColliderSet = new Set(api.npcs.list.map((n) => n.collider).filter(Boolean));
const townStaticColliders = (api.world.colliders || []).filter((c) => c && !npcColliderSet.has(c) && c.x >= 22 && c.x <= 82 && c.z >= 36 && c.z <= 78);
const townColliderCount = townStaticColliders.length;
const collidersReady = townColliderCount >= 8; // 8 建筑 + 摊位/镇碑/灯笼/货担等

/** 走到某位镇民旁（优先真 teleport；镇区未合入时退回直接置位，仍跑真 main 对话/渲染） */
function goNear(n) {
  const offs = [[0, 0.95], [0, -0.95], [0.95, 0], [-0.95, 0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9], [0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0], [1.9, 0], [-1.9, 0], [0, 1.9], [0, -1.9]];
  for (const [ox, oz] of offs) {
    const cx = n.x + ox, cz = n.z + oz;
    if (Math.hypot(ox, oz) < 0.36 + R + 0.08) continue;
    if (worldReady && api.world.blockReason(cx, cz, R)) continue;
    let via = 'teleport';
    let moved = false;
    if (worldReady) moved = api.teleport(cx, cz, Math.PI);
    if (!moved) {
      via = 'direct';
      api.player.x = cx; api.player.z = cz; api.player.y = 0.16;
      api.character.group.position.set(cx, 0.16, cz);
    }
    frames(8);
    if (st().nearby === 'npc_' + n.id) return { x: +cx.toFixed(2), z: +cz.toFixed(2), via };
  }
  return null;
}

/** 真实对话：选第 i 个话头 → 收集台词直至回到话头 → 校验与 resolveTopic 一致 */
function talkTopic(n, i, expected) {
  api.talk.pick(i); frames(2);
  const shown = [];
  let guard = 0;
  while (st().talkMode === 'line' && guard++ < 20) {
    shown.push(api.hud.el.talkLine.textContent);
    api.talk.next(); frames(1);
  }
  const back = st().talkMode === 'topics';
  return { shown, back, expected };
}

/* ============================================================
 * [FALLBACK] ?paths=0：3 个静态话头回退（子进程实跑）
 * ============================================================ */
if (ARG_FALLBACK) {
  console.log('\n[F] ?paths=0 静态回退模式（QY_SEARCH=' + (process.env.QY_SEARCH || '') + '）');
  const s0 = st();
  ok('paths=0：pathsEnabled=false、persona 关、无 paths state', s0.pathsEnabled === false && api.paths.enabled === false && api.paths.state === null, 'pathsEnabled=' + s0.pathsEnabled);
  ok('GLB/人物仍全就位（20 位 ready）', readyOk && api.npcs.list.length === 20 && api.npcs.loaded === 20, `ready=${api.npcs.loaded}/${api.npcs.list.length}`);
  let fbBad = [];
  for (const exp of LINXI) {
    const n = api.npcs.byId[exp.id];
    const d = n && n.def.dialogue;
    if (!n || !n.ready || !d) { fbBad.push(exp.id + ' 未就绪/无台词'); continue; }
    const near = goNear(n);
    if (!near) { fbBad.push(exp.id + ' 走不到旁边'); continue; }
    api.action('interact'); frames(4);
    if (st().talking !== exp.id) { fbBad.push(exp.id + ' 未打开对话'); continue; }
    const staticLabels = d.topics.map((t) => t.label);
    const got = labels();
    if (st().talkTopics !== 4 || JSON.stringify(got) !== JSON.stringify([...staticLabels, '告辞'])) {
      fbBad.push(exp.id + ' 话头非静态3+告辞: ' + got.join('|')); api.talk.close(); frames(2); continue;
    }
    for (let ti = 0; ti < 3; ti++) {
      const expLines = d.topics[ti].lines.map((l) => l.t);
      const r = talkTopic(n, ti, expLines);
      if (!r.back) fbBad.push(exp.id + ' 话题' + ti + ' 未回到话头');
      if (JSON.stringify(r.shown) !== JSON.stringify(expLines)) fbBad.push(exp.id + ' 话题' + ti + ' 台词不符静态回退');
      if (r.shown.length < 2 || r.shown.some((x) => !x || x === '……')) fbBad.push(exp.id + ' 话题' + ti + ' 台词空');
      if (st().talkMode !== 'topics') { api.talk.close(); frames(2); break; }
    }
    api.talk.close(); frames(3);
    if (st().talking !== null) fbBad.push(exp.id + ' 未关对话');
    if (pstate() !== null) fbBad.push(exp.id + ' paths=0 下竟有 state');
  }
  ok('6 人各 3 个静态话头 + 告辞，逐句与 npcs.js dialogue.topics 一致（不调 planTopics/resolveTopic）', fbBad.length === 0, fbBad.join('; '));
  const pr = api.persona.open();
  frames(2);
  ok('paths=0：P 人物卷不打开、只提示未启用', pr === false && st().personaOpen === false && api.hud.el.persona.hidden === true && api.hud.el.toast.textContent.includes('未启用'), api.hud.el.toast.textContent);
  // 回退模式也确认无未捕获异常
  ok('paths=0：运行期 0 未捕获异常', errors.length === 0, errors.map((e) => e && e.message).join('; '));
  const total = pass + fails.length;
  console.log(`\n--- linxi_npc_check fallback 汇总 --- passed=${pass} failed=${fails.length}`);
  if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
  process.exit(fails.length ? 1 : 0);
}

/* ============================================================
 * 主模式：paths 默认开启
 * ============================================================ */
console.log(`\n临溪镇 6 位镇民探针 · three r${THREE.REVISION} · hero=lowpoly · paths=${api.paths.enabled} · BOUNDS x[${BOUNDS.minX},${BOUNDS.maxX}] z[${BOUNDS.minZ},${BOUNDS.maxZ}] · R=${R}`);
console.log(`NPC 加载：${api.npcs.loaded}/${api.npcs.list.length}（原 14 + 临溪 6）`);

console.log('\n[1] 6 位镇民定义 / GLB / 动画 / 站位 / 面向（LAYOUT §4）');
ok('NPC 总数 20 = 原 14 + 临溪 6，且 20 位 GLB 全部就绪', readyOk && api.npcs.list.length === 20 && OLD14.every((id) => !!api.npcs.byId[id]) && LINXI_IDS.every((id) => !!api.npcs.byId[id]), `ready=${api.npcs.loaded}/${api.npcs.list.length}`);
ok('20 位 NPC 运行期 0 未捕获异常、无 npc 加载/装配失败告警', errors.length === 0 && warns.filter((w) => /npc .*(load|setup) failed|npc load failed/.test(w)).length === 0, 'errors=' + errors.length + ' warns=' + warns.length);
for (const exp of LINXI) {
  const n = api.npcs.byId[exp.id];
  const asset = n && n.def.asset;
  const assetOk = asset === 'assets/npc_' + exp.id + '.glb' && existsSync(ROOT + '/' + asset);
  const clipsOk = n && ['idle', 'walk', 'turn'].every((c) => !!n.actions[c]);
  const hOk = n && Math.abs(n.def.height - exp.height) < 1e-6;
  const homeOk = n && Math.abs(n.def.home.x - exp.home.x) < 1e-6 && Math.abs(n.def.home.z - exp.home.z) < 1e-6;
  const dir = n ? (-Math.sin(n.homeYaw)) * exp.face.x + (-Math.cos(n.homeYaw)) * exp.face.z : 0;
  // W3（NPC 分件组装）：默认分件（n.parts.mode==='parts'）时 n.triangles = 分件合计（6 人 123k–136k）；
  // 整身回退（?npcparts=0 / 缺件）仍为整身 25k–32k。整身 asset 存在检查（assetOk）保持不变。
  const partsMode = !!(n && n.parts && n.parts.mode === 'parts');
  const trisOk = n && (partsMode ? (n.triangles >= 120000 && n.triangles <= 145000) : (n.triangles >= 25000 && n.triangles <= 32000));
  ok(`${exp.name}（${exp.id}）：GLB+身高×${exp.height}+站位(${exp.home.x},${exp.home.z})+${exp.faceLabel}+idle/walk/turn`,
    !!(n && n.ready && assetOk && clipsOk && hOk && homeOk && dir > 0.9 && trisOk),
    `h=${n && n.def.height} tris=${n && n.triangles}${partsMode ? '(分件)' : '(整身)'} yaw=${n && n.homeYaw.toFixed(2)} 点积=${dir.toFixed(2)} clips=${n ? Object.keys(n.clips).join(',') : '?'}`);
}
{
  let dBad = [];
  for (const exp of LINXI) {
    const n = api.npcs.byId[exp.id];
    const d = n && n.def.dialogue;
    if (!d) { dBad.push(exp.id + ' 无 dialogue'); continue; }
    const lines = allLines(d);
    if (!d.first || !d.first.t) dBad.push(exp.id + ' 无 first');
    if (!(d.greet || []).length || d.greet.length < 2) dBad.push(exp.id + ' greet<2');
    if ((d.topics || []).length !== 3) dBad.push(exp.id + ' 静态 topics≠3');
    if (!(d.smalltalk || []).length || d.smalltalk.length < 3) dBad.push(exp.id + ' smalltalk<3');
    for (const t of d.topics || []) { if (!t.label || (t.lines || []).length < 2) dBad.push(exp.id + ' 话题「' + t.label + '」台词<2'); }
    if (!lines.length || lines.some((l) => !l.t || l.t.length < 6)) dBad.push(exp.id + ' 空台词');
    if (lines.some((l) => /[（()）*]|^\s*[\[【]/.test(l.t))) dBad.push(exp.id + ' 台词含括号/星号/舞台说明');
    if (lines.some((l) => /任务|接取|奖励|打勾|领取/.test(l.t))) dBad.push(exp.id + ' 台词含任务/奖励字样');
    if (lines.some((l) => !actOk(l.act))) dBad.push(exp.id + ' 有非法 act: ' + lines.find((l) => !actOk(l.act)).act);
  }
  ok('6 人台词结构：first+greet≥2+静态 topics=3（各≥2 句）+smalltalk≥3；纯口语无动作旁白/任务字样', dBad.length === 0, dBad.join('; '));
  let aBad = [];
  for (const exp of LINXI) {
    const n = api.npcs.byId[exp.id];
    const d = n.def.dialogue;
    for (const l of allLines(d)) {
      if (!l.act) continue;
      if (/^lookAt:|-?\d/.test(l.act) && !/^lookAt:/.test(l.act)) { /* 仅 lookAt/present 带坐标 */ }
    }
    for (const l of allLines(d)) {
      if ((l.act || '').startsWith('lookAt:') || (l.act || '').startsWith('present:')) {
        const tgt = l.act.split(':')[1];
        const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(tgt);
        if (!m) continue;
        const tx = +m[1], tz = +m[2];
        if (tx < 22 || tx > 82 || tz < 29 || tz > 78) aBad.push(exp.id + ' 目标不在临溪镇: ' + l.act);
      }
    }
  }
  ok('临溪镇内 lookAt/present 坐标目标都在镇区范围（不误指青崖宗/栖云坞）', aBad.length === 0, aBad.join('; '));
}

console.log('\n[2] 站位/游走：可站立、镇内、不压主街中线/桥/码头口（LAYOUT §4 + world.blockReason）');
if (!worldReady) {
  NOTE(`[容错] linxi-world 镇区尚未合入（BOUNDS x[${BOUNDS.minX},${BOUNDS.maxX}] z[${BOUNDS.minZ},${BOUNDS.maxZ}]；目标 maxX≥82,maxZ≥80）→ 本次跳过 world.blockReason 站位检查，仅做坐标/镇区/净距/主街规则检查；linxi-world 落盘后重跑本探针即可补齐。`);
} else {
  NOTE(`world 已扩镇区；blockReason 用玩家半径 R=${R} 检查 6 人 home + 游走点；主街 z≈48 宽 ${STREET_W}`);
  if (!collidersReady) NOTE(`[容错] 镇区建筑/道具碰撞体尚未合入（world.colliders 中镇区静态碰撞仅 ${townColliderCount} 个；world.js/props.js 仍待 linxi-world 落盘）→ 本段 blockReason 断言当前只覆盖边界/NPC/坐标/线段，镇内建筑净空待其合入后重跑本探针确认。`);
}
{
  // 坐标/镇区/游走幅度/净距
  let posBad = [];
  for (const exp of LINXI) {
    const n = api.npcs.byId[exp.id];
    const def = n.def, w = def.wander;
    if (!w || !w.points || w.points.length < 2) { posBad.push(exp.id + ' 无游走点'); continue; }
    if (Math.abs(w.points[0][0] - exp.home.x) > 1e-6 || Math.abs(w.points[0][1] - exp.home.z) > 1e-6) posBad.push(exp.id + ' 游走首点≠home');
    for (const [x, z] of w.points) {
      if (x < TOWN.minX || x > TOWN.maxX || z < TOWN.minZ || z > TOWN.maxZ) posBad.push(exp.id + ' 游走出镇: ' + x + ',' + z);
      if (Math.hypot(x - exp.home.x, z - exp.home.z) > 2.2) posBad.push(exp.id + ' 游走离 home >2.2m');
      if (z < 36.6) posBad.push(exp.id + ' 游走进溪/码头平台: ' + x + ',' + z);
      if (x > 32 && x < 36 && z > 34 && z < 42) posBad.push(exp.id + ' 游走压桥: ' + x + ',' + z);
      if (exp.id === 'axiu' ? z > 47.7 : Math.abs(z - streetZ(x)) < 2.0) posBad.push(exp.id + ' 游走压主街中线: ' + x + ',' + z);
    }
  }
  ok('6 人 home+游走点均在临溪镇内（x22..82/z38..78）、离 home ≤2.2m、不涉溪/不压桥', posBad.length === 0, posBad.join('; '));
  let nearBad = [];
  for (let i = 0; i < LINXI.length; i++) for (let j = i + 1; j < LINXI.length; j++) {
    const a = api.npcs.byId[LINXI[i].id], b = api.npcs.byId[LINXI[j].id];
    const pa = [[a.def.home.x, a.def.home.z], ...a.def.wander.points];
    const pb = [[b.def.home.x, b.def.home.z], ...b.def.wander.points];
    let minD = 99;
    for (const [ax, az] of pa) for (const [bx, bz] of pb) minD = Math.min(minD, Math.hypot(ax - bx, az - bz));
    if (minD < 1.2) nearBad.push(LINXI[i].id + '↔' + LINXI[j].id + ' 最近=' + minD.toFixed(2));
  }
  ok('6 人彼此站位/游走净距 ≥1.2m（不互相碰撞/叠站）', nearBad.length === 0, nearBad.join('; '));
  // 主街中线：严格不压的 5 人 + 阿绣按 LAYOUT 的已知说明 + 绕过净空
  let streetBad = [];
  for (const exp of LINXI) {
    if (exp.id === 'axiu') continue;
    const n = api.npcs.byId[exp.id];
    for (const [x, z] of [[n.def.home.x, n.def.home.z], ...n.def.wander.points]) {
      if (Math.abs(z - streetZ(x)) < 2.0) streetBad.push(exp.id + ' @' + x + ',' + z);
    }
  }
  ok('其余 5 人站位/游走离主街中线 ≥2.0m（阿芷最近 2.4m）', streetBad.length === 0, streetBad.join('; '));
  NOTE('阿绣按 LAYOUT §4 定点 (49.6,47.6)，距街心 z=48 仅 0.4m：玩家 R=' + R + ' 时 x≈49.1..50.1 的 z=48 中线被占（已知，非数据错误）；游走保持 z≤47.6 不进一步压街心，街面南侧 z≈48.4..49.3 可绕行（≥0.9m）');
  const ax = api.npcs.byId.axiu;
  ok('阿绣游走不进一步压主街中线（所有游走点 z≤47.6）', ax.def.wander.points.every(([x, z]) => z <= 47.6));
  // worldReady：blockReason 站位（移开自身占位）
  if (worldReady) {
    let blk = [];
    for (const exp of LINXI) {
      const n = api.npcs.byId[exp.id];
      const c = n.collider;
      if (!c) { blk.push(exp.id + ' 无 collider'); continue; }
      const self = { x: c.x, z: c.z };
      c.x = 9999; c.z = 9999; // 移开自己，测该点本身是否可站（玩家 R）
      for (const [x, z, tag] of [[n.def.home.x, n.def.home.z, 'home'], ...n.def.wander.points.map(([px, pz], i) => [px, pz, 'w' + i])]) {
        const r = api.world.blockReason(x, z, R);
        if (r) blk.push(exp.id + '.' + tag + '(' + x + ',' + z + ')=' + r);
      }
      c.x = self.x; c.z = self.z;
    }
    ok('6 人 home + 全部游走点 world.blockReason 为空（玩家 R=' + R + ' 可站，不压建筑/水/边界）' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入，仅边界/坐标]'), blk.length === 0, blk.join('; '));
    // 游走线段（任意两点之间都可能被随机选中）：沿线 1/4、1/2、3/4 处也要可站/不压碰撞
    let segBad = [];
    for (const exp of LINXI) {
      const n = api.npcs.byId[exp.id];
      const c = n.collider; const self = { x: c.x, z: c.z };
      c.x = 9999; c.z = 9999;
      const pts = n.def.wander.points;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        for (const t of [0.25, 0.5, 0.75]) {
          const x = pts[i][0] + (pts[j][0] - pts[i][0]) * t, z = pts[i][1] + (pts[j][1] - pts[i][1]) * t;
          const r = api.world.blockReason(x, z, R);
          if (r) { segBad.push(exp.id + ' 线段' + i + '→' + j + ' @' + x.toFixed(2) + ',' + z.toFixed(2) + '=' + r); break; }
          if (exp.id === 'axiu' ? z > 47.7 : Math.abs(z - streetZ(x)) < 2.0) { segBad.push(exp.id + ' 线段压街心 @' + x.toFixed(2) + ',' + z.toFixed(2)); break; }
        }
      }
      c.x = self.x; c.z = self.z;
    }
    ok('6 人任意游走点之间的线段（1/4·1/2·3/4 采样）均不压碰撞/水/建筑，且不压主街中线' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入]'), segBad.length === 0, segBad.join('; '));
    // 搭话站位可达：NPC 旁边至少有 1 个可站且在 2.55m 内的点
    let standBad = [];
    for (const exp of LINXI) {
      const n = api.npcs.byId[exp.id];
      const c = n.collider; const self = { x: c.x, z: c.z };
      c.x = 9999; c.z = 9999;
      let found = 0;
      for (const [ox, oz] of [[0, 0.95], [0, -0.95], [0.95, 0], [-0.95, 0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9], [0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0]]) {
        if (Math.hypot(ox, oz) < 0.36 + R + 0.08) continue;
        if (!api.world.blockReason(n.def.home.x + ox, n.def.home.z + oz, R)) found++;
      }
      c.x = self.x; c.z = self.z;
      if (found < 1) standBad.push(exp.id + ' 四周无可站搭话位');
    }
    ok('6 人四周均有可站搭话位（2.55m 内、R 净空）' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入]'), standBad.length === 0, standBad.join('; '));
    // 主街绕行净空：z=48.9 通过阿绣/花摊正南
    const bypass = api.world.blockReason(49.6, 48.9, R);
    ok('主街绕行：z=48.9 经阿绣/花摊正南可通过（不堵死主街）' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入]'), bypass === null, bypass ? 'blocked=' + bypass : 'z=48.9 x=49.6 ok');
    // 码头入口绕行：何三在支路 x 47.1..48.9 上，两侧 (46.6,37.2)/(49.7,37.2) 至少一侧可站
    const dl = api.world.blockReason(46.6, 37.2, R), dr = api.world.blockReason(49.7, 37.2, R);
    ok('码头入口可绕行：何三两侧 (46.6,37.2)/(49.7,37.2) 至少一侧可站（不堵死码头口）' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入]'), !dl || !dr, `左=${dl || 'ok'} 右=${dr || 'ok'}`);
    // 地面高度：镇区压平 y≈0.16（terrain.js 未合入时容错）
    if (flatReady) {
      ok('6 人脚下地面高度 ≈0.16（镇区压平，0.08..0.30）', townYs.every((y) => y >= 0.08 && y <= 0.30), townYs.map((y) => y.toFixed(2)).join(','));
    } else {
      NOTE(`[容错] 镇区地面尚未压平（terrain.js 未合入？当前 6 人脚下 y=${townYs.map((y) => y.toFixed(2)).join(',')}）→ 跳过地面高度断言；linxi-world 合入 terrain 后重跑即可。`);
    }
    // 河/边界：何三/石头不在溪水内（z>36.5），且码头口可站（移开自身占位测）
    const hc = api.npcs.byId.hesan.collider, sc = api.npcs.byId.shitou.collider;
    const hsave = { x: hc.x, z: hc.z }, ssave = { x: sc.x, z: sc.z };
    hc.x = 9999; hc.z = 9999; sc.x = 9999; sc.z = 9999;
    const dockHomeOk = !api.world.blockReason(48.2, 37.2, R) && !api.world.blockReason(53.0, 40.3, R);
    // 备注：何三站 (48.2,37.2) 在码头岸线；栈桥 (48.2,33.5) 是可走面；溪心取远离码头/栈桥的 (60,32)
    const jettyOk = !api.world.blockReason(48.2, 33.5, R); // 木栈桥可走
    const waterR = api.world.blockReason(60, 32, R);
    hc.x = hsave.x; hc.z = hsave.z; sc.x = ssave.x; sc.z = ssave.z;
    ok('何三/石头站位在码头岸线（z>36.5）、不压溪水，码头口可站可搭话' + (collidersReady ? '' : ' [容错：镇区碰撞体未合入]'), dockHomeOk, `何三(48.2,37.2)、石头(53.0,40.3)（水面 z29..35、平台 z34..36.5）`);
    if (waterR) ok('临溪运河已判水：溪心 (60,32) blockReason=' + waterR + '（不可站）；栈桥 (48.2,33.5) 可走=' + jettyOk, waterR === 'water' && jettyOk);
    else NOTE('[容错] 临溪运河水面/判水尚未合入（blockReason(60,32)=null）→ 跳过「溪心不可站/栈桥可走」断言；linxi-world 合入 world 后重跑即可。');
  } else {
    NOTE('[容错] 跳过 world.blockReason 的 6 人站位/搭话位/主街绕行/地面高度 4 项断言（等 linxi-world 合入后重跑）；下面搭话测试用直接置位仍走真 main 对话流程。');
  }
}

console.log('\n[3] 6 人实机搭话：动态话头（≥2/人）、台词与 resolveTopic 一致、动作触发、无任务/无奖励');
{
  const before = cloneState(pstate());
  let talkBad = [];
  let talkLog = [];
  for (const exp of LINXI) {
    const n = api.npcs.byId[exp.id];
    const near = goNear(n);
    if (!near) { talkBad.push(exp.id + ' 找不到可站搭话位'); continue; }
    const prompt = st().promptText;
    api.action('interact'); frames(4);
    const s1 = st();
    if (s1.talking !== exp.id || s1.talkTopics !== 4) { talkBad.push(exp.id + ' 对话未开/话头≠4: ' + s1.talking + '/' + s1.talkTopics); api.talk.close(); frames(2); continue; }
    if (s1.nearby !== 'npc_' + exp.id || prompt !== exp.name) talkBad.push(exp.id + ' 提示=' + prompt + '/' + s1.nearby);
    if (pstate().met[exp.id] !== true) talkBad.push(exp.id + ' 未记见过');
    const plan = api.paths.topics(exp.id);
    const got = labels();
    const expLabels = [...plan.map((x) => x.label), '告辞'];
    const dynN = plan.filter((x) => x.key).length;
    if (dynN < 2) talkBad.push(exp.id + ' 动态话头<2: ' + dynN);
    if (JSON.stringify(got) !== JSON.stringify(expLabels)) talkBad.push(exp.id + ' 话头标签不符: ' + got.join('|'));
    // 逐话题（3 个，全部动态）走完真对话；与 resolveTopic 期望台词逐句比对
    for (let ti = 0; ti < plan.length; ti++) {
      if (!plan[ti].key) continue;
      const expState = cloneState(pstate());
      const expLines = P.resolveTopic(expState, exp.id, plan[ti].key).lines.map((l) => l.t);
      const r = talkTopic(n, ti, expLines);
      if (!r.back) talkBad.push(exp.id + ':' + plan[ti].key + ' 未回到话头');
      if (JSON.stringify(r.shown) !== JSON.stringify(expLines)) talkBad.push(exp.id + ':' + plan[ti].key + ' 台词与规则不一致');
      if (r.shown.length < 2 || r.shown.some((x) => !x || x === '……')) talkBad.push(exp.id + ':' + plan[ti].key + ' 台词空');
      if (r.shown.some((x) => /任务|接取|奖励|打勾|领取/.test(x))) talkBad.push(exp.id + ':' + plan[ti].key + ' 含任务/奖励字样');
      if (r.shown.length) talkLog.push(r.shown[0]);
      if (ti === 0 && !(n.act && n.act.name)) talkBad.push(exp.id + ' 首话题未触发动作演出');
      if (st().talkMode !== 'topics') { talkBad.push(exp.id + ':' + plan[ti].key + ' 未停在话头模式'); api.talk.close(); frames(2); break; }
    }
    // 关对话 + 检查状态只增见闻/门路
    api.talk.close(); frames(3);
    if (st().talking !== null) talkBad.push(exp.id + ' 关对话失败');
    talkLog.push(exp.id + '@' + near.x + ',' + near.z + '(' + near.via + ')');
  }
  ok('6 人全部可走近搭话（提示=名字/身份，F 打开 4 话头，搭话即记「见过」）', talkBad.filter((x) => /找不到|提示|对话未开|未记见过/.test(x)).length === 0, talkBad.filter((x) => /找不到|提示|对话未开|未记见过/.test(x)).join('; '));
  ok('6 人话头来自 planTopics：3 动态（≥2/人）+ 告辞，标签一致', talkBad.filter((x) => /动态话头|话头标签/.test(x)).length === 0, talkBad.filter((x) => /动态话头|话头标签/.test(x)).join('; '));
  ok('6 人 18 个动态话题逐句与 resolveTopic 一致、台词非空≥2 句、无任务/接取/奖励字样，首话题触发 NPC 动作', talkBad.filter((x) => /台词|任务|动作|话头模式/.test(x)).length === 0, talkBad.filter((x) => /台词|任务|动作|话头模式/.test(x)).join('; '));
  ok('6 人对话全流程无未捕获异常', errors.length === 0, errors.map((e) => e && e.message).join('; '));
  const after = cloneState(pstate());
  const inv = (s) => JSON.stringify({ silver: s.silver, contribution: s.contribution, daoHeart: s.daoHeart, demon: s.demon, day: s.day, hour: s.hour, minute: s.minute, sect: s.identity.sect, items: s.items, chores: s.choreLog.length, flags: s.flags, seats: s.seats, stipendDue: s.stipendDue });
  ok('6 人对话不改银两/贡献/道心/入魔/日期/身份/差事/物品（无奖励、无接取、无任务推进）', inv(before) === inv(after), inv(before) === inv(after) ? '' : '状态被改');
  ok('6 人对话把临溪镇门路记进 knownPaths（town.merchant/medicine/ferry 全牵出）', ['town.merchant', 'town.medicine', 'town.ferry'].every((id) => after.knownPaths.includes(id)), after.knownPaths.join(','));
  ok('6 人对话新增临溪见闻（含临溪/码头/药行/花摊/牙行字样）', after.news.length > before.news.length && after.news.some((n) => /临溪|码头|药行|花摊|牙行|码头|镇口/.test(n.text)), `news ${before.news.length}→${after.news.length}`);
  NOTE('搭话站位：' + talkLog.filter((x) => x.includes('@')).join(' · '));
  ok('6 人均已记 met（人物卷 met=6）', LINXI.every((exp) => pstate().met[exp.id] === true));
}

console.log('\n[4] 6 人游走仿真（13s，真 npcs.update/walk）：只在镇内小圈、不压街心/溪/桥、碰撞占位跟随');
{
  const spawn = ANCHORS.spawn;
  api.teleport(spawn.x, spawn.z, spawn.yaw); frames(6);
  const stat = {};
  for (const exp of LINXI) stat[exp.id] = { minX: 99, maxX: -99, minZ: 99, maxZ: -99, maxMove: 0, walk: false, bad: [] };
  for (let i = 0; i < 780; i++) {
    api.tick(1 / 60);
    for (const exp of LINXI) {
      const n = api.npcs.byId[exp.id]; const s = stat[exp.id];
      s.minX = Math.min(s.minX, n.x); s.maxX = Math.max(s.maxX, n.x);
      s.minZ = Math.min(s.minZ, n.z); s.maxZ = Math.max(s.maxZ, n.z);
      s.maxMove = Math.max(s.maxMove, Math.hypot(n.x - exp.home.x, n.z - exp.home.z));
      if (n._mode === 'walk') s.walk = true;
      if (n.x < TOWN.minX || n.x > TOWN.maxX || n.z < TOWN.minZ || n.z > TOWN.maxZ) s.bad.push('出镇');
      if (n.z < 36.6) s.bad.push('进溪/平台');
      if (n.x > 32 && n.x < 36 && n.z > 34 && n.z < 42) s.bad.push('上桥');
      if (exp.id === 'axiu' ? n.z > 47.7 : Math.abs(n.z - streetZ(n.x)) < 2.0) s.bad.push('压街心');
      if (Math.abs(n.collider.x - n.x) > 0.02 || Math.abs(n.collider.z - n.z) > 0.02) s.bad.push('占位未跟随');
      if (!Number.isFinite(n.y) || (flatReady && (n.y < 0.05 || n.y > 0.35))) s.bad.push('y异常');
    }
  }
  const bad = [];
  for (const exp of LINXI) {
    const s = stat[exp.id];
    if (s.bad.length) bad.push(exp.id + ':' + [...new Set(s.bad)].join('/'));
    if (!s.walk) bad.push(exp.id + ' 13s 内未走动');
    if (s.maxMove > 2.4) bad.push(exp.id + ' 离 home ' + s.maxMove.toFixed(2) + 'm');
  }
  ok('6 人 13s 内均在游走（idle→walk）、离 home ≤2.4m、不出镇/不涉溪/不压街心/占位跟随', bad.length === 0, bad.join('; '));
  NOTE('游走实测范围：' + LINXI.map((exp) => { const s = stat[exp.id]; return `${exp.name} x[${s.minX.toFixed(1)},${s.maxX.toFixed(1)}] z[${s.minZ.toFixed(1)},${s.maxZ.toFixed(1)}] Δ${s.maxMove.toFixed(2)}m`; }).join(' · '));
  // 复位：回出生点，避免影响后面人物卷/状态
  api.teleport(spawn.x, spawn.z, spawn.yaw); frames(4);
}

console.log('\n[5] 人物卷（P）渲染 / 见闻 / 门路 / 无主线任务');
{
  const okP = api.persona.open();
  frames(3);
  const html = api.hud.el.personaBody.innerHTML;
  const view = api.paths.getView();
  const s = pstate();
  ok('P 打开人物卷（personaOpen/hidden 状态正确）', okP === true && st().personaOpen === true && api.hud.el.persona.hidden === false);
  const metN = view.people.filter((p) => p.met).length;
  const missingRole = LINXI.filter((exp) => !html.includes(exp.name) || !html.includes(exp.role)).map((e) => e.id);
  ok('人物卷「认识的人」=20 位（见过 6 / 20），6 位镇民全渲染', view.people.length === 20 && metN === 6 && html.includes('见过 6 / 20') && missingRole.length === 0, `people=${view.people.length} met=${metN} htmlMet=${html.includes('见过 6 / 20')} 人卡=${(html.match(/class="pperson-name"/g) || []).length} missingRole=${missingRole.join(',')}`);
  ok('人物卷显示 6 人身份/立场/门路：角色含临溪镇、备注含「利害秤」与知道/缺/何时在/能牵', LINXI.every((exp) => { const p = view.people.find((x) => x.id === exp.id); return p && p.role.includes('临溪镇') && p.met && p.note.includes('利害秤') && p.stance && p.knows && p.needs && p.when && p.links && p.paths.length >= 1; }) && (html.match(/利害秤/g) || []).length >= 6 && html.includes('他称你：客官') && html.includes('他称你：兄弟'), '利害秤×' + (html.match(/利害秤/g) || []).length);
  ok('人物卷「门路」：临溪 3 条占位门路已记入并渲染（经商/学医/撑船，状态=可去打听）', ['town.merchant', 'town.medicine', 'town.ferry'].every((id) => view.paths.some((p) => p.id === id) && html.includes(p_title(id))) && html.includes('临溪镇 · 可去打听'), view.paths.map((p) => p.title).join(' / '));
  ok('人物卷「见闻」：临溪镇/码头/药行/花摊/牙行见闻已渲染', view.news.length >= 2 && /临溪|码头|药行|花摊|牙行/.test(html) && s.news.length > 2, `news=${s.news.length}`);
  ok('人物卷：临溪地名 12 条进数据（view.places），含临溪镇/镇口牌坊/回春药行/临溪码头', view.places.length === 12 && ['临溪镇', '镇口牌坊', '回春药行', '临溪码头'].every((nm) => view.places.some((p) => p.name === nm)));
  ok('无主线/无任务：6 人不在差事清单与 CHORES，人物卷无任务列表/接取/打勾/奖励', P.CHORES.every((c) => !LINXI_IDS.includes(c.npc)) && view.chores.ask.every((a) => !LINXI_IDS.includes(a.npcId)) && !/接取|打勾|领取奖励|任务列表/.test(html), 'chores.ask=' + view.chores.ask.length);
  ok('旧 14 人门路/人物卷未回归：14 位仍在、差事仍在、原门路系统正常', OLD14.every((id) => view.people.some((p) => p.id === id)) && view.chores.ask.length >= 4 && view.paths.some((p) => p.id === 'sect.enter'));
  api.persona.close(); frames(3);
  ok('合上人物卷后恢复', st().personaOpen === false);
}

console.log('\n[6] ?paths=0 回退（子进程实跑真 main.js + 真 GLB）');
{
  const self = fileURLToPath(import.meta.url);
  const r = spawnSync(process.execPath, [self, '--fallback'], { env: { ...process.env, QY_SEARCH: FALLBACK_SEARCH }, encoding: 'utf8', timeout: 180000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const m = /passed=(\d+) failed=(\d+)/.exec(out);
  const fpass = m ? +m[1] : 0, ffail = m ? +m[2] : -1;
  if (process.env.QY_LINXI_VERBOSE) console.log(out); else console.log(out.split('\n').filter((l) => /✓|✗|·|汇总|\[F\]/.test(l)).map((l) => '    ' + l).join('\n'));
  ok('?paths=0 子进程实跑：6 人静态 3 话头回退、无人物卷、无异常', r.status === 0 && ffail === 0 && fpass >= 5, `status=${r.status} passed=${fpass} failed=${ffail}`);
}

NOTE('环境就绪：BOUNDS 镇区=' + (worldReady ? '是' : '否') + ' · 镇区碰撞体=' + (collidersReady ? '是' : '否（' + townColliderCount + '个）') + ' · 地面压平=' + (flatReady ? '是' : '否') + ' · 运河判水=' + (api.world.blockReason(60, 32, R) ? '是' : '否'));
console.log('\n--- linxi_npc_check 汇总 ---');
console.log(`passed=${pass} failed=${fails.length}`);
if (errors.length) console.log('  uncaught errors:', errors.map((e) => e && e.message).join('; '));
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
process.exit(fails.length ? 1 : 0);

function p_title(id) {
  const m = { 'town.merchant': '临溪镇 · 经商', 'town.medicine': '回春药行 · 学医', 'town.ferry': '码头船帮 · 撑船' };
  return m[id] || id;
}
