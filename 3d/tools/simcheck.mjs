/* 3D 运行时冒烟检查：真 three.js + 假 WebGLRenderer/DOM。
   目的：在无浏览器环境下抓 addShake 这类「调错对象」的运行期异常，并跑若干帧模拟。
   观感对比可加环境变量：QY_SEARCH='?look=guoman' node tools/simcheck.mjs（默认空 = 写实武侠）。 */
import { readFileSync } from 'node:fs';

const SEARCH = process.env.QY_SEARCH || '';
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
Object.defineProperty(globalThis, 'location', { value: { search: SEARCH, hash: '', href: 'http://127.0.0.1:8902/', hostname: '127.0.0.1', protocol: 'http:', reload() {} }, configurable: true });
Object.defineProperty(globalThis, 'innerWidth', { value: 1280, writable: true, configurable: true });
Object.defineProperty(globalThis, 'innerHeight', { value: 720, writable: true, configurable: true });
Object.defineProperty(globalThis, 'devicePixelRatio', { value: 1, writable: true, configurable: true });
Object.defineProperty(globalThis, 'performance', { value: { now: () => NOW }, configurable: true });
globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.setTimeout = (fn, ms) => 0;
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
await import('../vendor/three.min.js');
const THREE = globalThis.THREE;
if (!THREE) { console.log('FAIL THREE not loaded'); process.exit(1); }
console.log('three r' + THREE.REVISION);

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

// ---------- 加载原型 ----------
process.on('uncaughtException', (e) => { errors.push(e); });
try {
  await import('../js/main.js');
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

// 跑帧：使用 rAF 队列函数（step）推进，模拟真实循环
function frame(ms) {
  NOW = ms;
  // step() 会再排一个 rAF：只取本轮已有的回调，避免无限循环
  const n = rafQueue.length;
  for (let i = 0; i < n; i++) {
    const cb = rafQueue.shift();
    try { cb(ms); } catch (e) { errors.push(e); console.log('  frame err:', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }
  }
}
// 可选：NPC 站位/巡走点碰撞探针（NPC_PROBE=1 node tools/simcheck.mjs）
if (process.env.NPC_PROBE === '1' && api.npcs) {
  console.log('--- NPC probe ---');
  for (const n of api.npcs.list) {
    const c = n.collider;
    const self = c ? { x: c.x, z: c.z } : null;
    if (c) { c.x = 999; c.z = 999; }
    const pts = [[n.def.home.x, n.def.home.z, 'home']];
    if (n.def.wander) for (const [x, z] of n.def.wander.points) pts.push([x, z, 'wander']);
    for (const [x, z, tag] of pts) {
      const reason = api.world.blockReason(x, z, 0.34);
      const near = api.npcs.list.filter((m) => m !== n && m.collider && Math.hypot(m.x - x, m.z - z) < 1.3).map((m) => m.id);
      console.log(' ', n.id, tag, '(' + x + ',' + z + ')', reason ? 'BLOCKED:' + reason : 'ok', near.length ? 'nearNpc=' + near.join(',') : '');
    }
    if (c && self) { c.x = self.x; c.z = self.z; }
  }
  const scan = {
    aheng: [[-17.6, -2.5], [-17.8, -2.6], [-16.9, -2.6], [-18.1, -2.4]],
    luo: [[2.2, 3.2], [2.6, 4.2], [2.0, 4.6], [1.4, 3.6], [3.2, 4.6], [2.8, 5.0], [1.0, 4.6], [2.5, 2.8], [1.8, 2.2], [3.4, 3.2]],
    shenpo: [[-15.2, -7.0], [-15.0, -7.6], [-14.8, -8.2], [-15.4, -6.6], [-16.0, -6.8], [-14.5, -7.2], [-14.2, -7.8], [-14.0, -8.6]],
    xuxiansheng: [[-0.2, -3.0], [-0.6, -3.4], [0.0, -3.6], [-0.8, -2.8], [0.4, -2.6], [1.0, -2.4], [-0.3, -4.0]],
    ahe: [[-4.6, -4.0], [-5.0, -4.2], [-4.2, -3.4], [-3.6, -3.2], [-4.4, -2.8], [-5.2, -3.4]]
  };
  for (const [id, pts] of Object.entries(scan)) {
    const n = api.npcs.byId[id];
    if (!n || !n.collider) continue;
    const c = n.collider; c.x = 999; c.z = 999;
    const out = pts.map(([x, z]) => {
      const r = api.world.blockReason(x, z, 0.34);
      const near = api.npcs.list.filter((m) => m !== n && m.collider && Math.hypot(m.x - x, m.z - z) < 1.35).map((m) => m.id);
      return '(' + x + ',' + z + ')=' + (r ? 'X' : 'ok') + (near.length ? '[' + near.join(',') + ']' : '');
    });
    console.log('  scan', id, out.join(' '));
    c.x = n.x; c.z = n.z;
  }
  console.log('--- end NPC probe ---');
}
frame(16);
console.log('intro frame OK, renderCalls=' + renderCalls);

// 进入游戏
try { api.start(); } catch (e) { console.log('FAIL start:', e && e.stack); process.exit(1); }
let t = 100;
for (let i = 0; i < 10; i++) { t += 16; frame(t); }
console.log('playing frames OK:', JSON.stringify({ gs: api.getState().gameState, mode: api.getState().camera.mode, pos: api.getState().player }));

// 各种动作
const acts = ['attack', 'attack', 'attack', 'sword', 'attack', 'attack', 'dodge', 'qinggong'];
let idx = 0;
for (const a of acts) {
  try { api.action(a); } catch (e) { errors.push(e); console.log('  action err', a, e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }
  for (let i = 0; i < 20; i++) { t += 16; frame(t); }
}
console.log('after actions:', JSON.stringify({ armed: api.getState().player.armed, stamina: api.getState().player.stamina, hits: api.getCounters().hitCount }));

// 移动
try { api.setInput(0, -1, true); } catch (e) { errors.push(e); }
for (let i = 0; i < 120; i++) { t += 16; frame(t); }
try { api.setInput(0, 0, false); } catch (e) {}
console.log('after move:', JSON.stringify({ pos: api.getState().player, hits: api.getCounters().hitCount }));

// 传送到各个地标附近，检查交互/提示不崩
for (const [name, x, z] of [['老槐', -6.9, -5.4], ['井', -2.4, -3.4], ['听泉石', 18.4, -2.2], ['问剑台', -2.86, -14.52], ['木人桩', 0.8, -12.6]]) {
  try { api.teleport(x, z); } catch (e) { errors.push(e); console.log('  tp err', name, e && e.message); }
  for (let i = 0; i < 10; i++) { t += 16; frame(t); }
  console.log('tp', name, 'nearby=' + api.getState().nearby, 'prompt=' + api.getState().promptText);
  if (name === '木人桩') {
    try { api.action('sword'); } catch (e) { errors.push(e); }
    for (let i = 0; i < 10; i++) { t += 16; frame(t); }
    try { api.action('attack'); } catch (e) { errors.push(e); }
    for (let i = 0; i < 40; i++) { t += 16; frame(t); }
    console.log('  木人桩挥剑后 hits=' + api.getCounters().hitCount);
    try { api.action('interact'); } catch (e) { errors.push(e); console.log('  interact err', e && (e.stack || e.message).split('\n').slice(0, 3).join('\n')); }
    for (let i = 0; i < 5; i++) { t += 16; frame(t); }
    console.log('  interact 后 loreOpen=' + api.getState().loreOpen);
  }
}

// ---- 起跳 / 轻功 / 疾跑闪避（方向性）----
try {
  api.teleport(-6.0, 4.0);
  api.setInput(null);
  for (let i = 0; i < 30; i++) { t += 16; frame(t); }
  const p0 = api.getState().player;
  api.action('qinggong');
  let peak = 0, moved = 0, air0 = false;
  for (let i = 0; i < 48; i++) {
    t += 16; frame(t);
    const p = api.getState().player;
    if (i === 0) air0 = p.airborne;
    peak = Math.max(peak, p.y - p0.y);
    moved = Math.max(moved, Math.hypot(p.x - p0.x, p.z - p0.z));
  }
  console.log('jump(no dir): air=' + air0 + ' peak=' + peak.toFixed(2) + ' moved=' + moved.toFixed(2));
  for (let i = 0; i < 30; i++) { t += 16; frame(t); }
  api.setInput(0, -1, false);
  for (let i = 0; i < 12; i++) { t += 16; frame(t); }
  const q0 = api.getState().player;
  api.action('qinggong');
  let moved2 = 0, air2 = false;
  for (let i = 0; i < 48; i++) {
    t += 16; frame(t);
    const p = api.getState().player;
    if (i === 0) air2 = p.airborne;
    moved2 = Math.max(moved2, Math.hypot(p.x - q0.x, p.z - q0.z));
  }
  api.setInput(null);
  console.log('qinggong(with dir): air=' + air2 + ' moved=' + moved2.toFixed(2));
  for (let i = 0; i < 40; i++) { t += 16; frame(t); }
  const c = api.controls;
  if (c) {
    c.setEnabled(true);
    NOW = t; c._onKeyDown({ code: 'ShiftLeft', repeat: false, preventDefault() {} });
    const runHold = c.getMove().run;
    for (let i = 0; i < 20; i++) { t += 16; frame(t); }
    NOW = t; c._onKeyUp({ code: 'ShiftLeft', preventDefault() {} });
    const dodgeAfterHold = !!api.getState().player.dodge;
    for (let i = 0; i < 45; i++) { t += 16; frame(t); }
    NOW = t; c._onKeyDown({ code: 'ShiftLeft', repeat: false, preventDefault() {} });
    NOW = t + 60; c._onKeyUp({ code: 'ShiftLeft', preventDefault() {} });
    const dodgeAfterTap = !!api.getState().player.dodge;
    console.log('shift: runHold=' + runHold + ' dodgeAfterHold=' + dodgeAfterHold + ' dodgeAfterTap=' + dodgeAfterTap);
    if (runHold !== true) errors.push(new Error('Shift hold should sprint'));
    if (dodgeAfterHold) errors.push(new Error('Shift hold release should not dodge'));
    if (!dodgeAfterTap) errors.push(new Error('Shift tap should dodge'));
    if (!air0 || moved > 0.35) errors.push(new Error('no-direction jump should be vertical (moved=' + moved.toFixed(2) + ')'));
    if (!air2 || moved2 < 1.5) errors.push(new Error('directional qinggong should travel (moved=' + moved2.toFixed(2) + ')'));
  }
} catch (e) { errors.push(e); console.log('  control test err', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }

// 各种视角/相机操作
try {
  api.rig.rotate(60, 20, 1); api.rig.adjustDistance(1.2); api.rig.adjustFov(4); api.rig.addShake(0.1); api.rig.pulseFov(1.5); api.rig.setDistance(5); api.rig.setFov(68);
} catch (e) { errors.push(e); console.log('  rig err', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }
for (let i = 0; i < 5; i++) { t += 16; frame(t); }

// ---- 主角 GLB 接入：用真 GLTFLoader 解析 hero.glb，挂到角色并跑若干帧 ----
try {
  const fs2 = await import('node:fs');
  const vm2 = await import('node:vm');
  if (!THREE.GLTFLoader) vm2.runInThisContext(fs2.readFileSync('vendor/GLTFLoader.js', 'utf8'));
  const buf2 = fs2.readFileSync('assets/hero.glb');
  const ab2 = buf2.buffer.slice(buf2.byteOffset, buf2.byteOffset + buf2.byteLength);
  await new Promise((res, rej) => {
    new THREE.GLTFLoader().parse(ab2, '', (g) => {
      try {
        const ok = api.character.attachHeroModel(g);
        console.log('hero attach ok=' + ok + ' tris=' + api.character.triangles + ' holder=' + (api.character.group && api.character.group.name) + ' head=' + (api.character.head && api.character.head.name));
        // 摆一个持剑姿势 + 跑几帧，检查动画在 GLB 节点上不报错
        api.character.setArmed(true, true);
        api.setInput(0, 1, true);
        for (let i = 0; i < 40; i++) { t += 16; frame(t); }
        api.setInput(0, 0, true);
        api.action('attack');
        for (let i = 0; i < 40; i++) { t += 16; frame(t); }
        console.log('hero frames OK armed=' + api.getState().player.armed + ' tris=' + api.character.triangles);
      } catch (e) { errors.push(e); console.log('  hero attach err', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }
      res();
    }, (e) => { errors.push(e); console.log('  hero parse err', e && e.message); res(); });
  });
} catch (e) { errors.push(e); console.log('  hero sim err', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }


// ---- NPC（Tripo Studio MCP）：真 GLTFLoader + Meshopt 解码，逐个加载并试搭话 ----
try {
  const fs3 = await import('node:fs');
  const vm3 = await import('node:vm');
  if (!THREE.GLTFLoader) vm3.runInThisContext(fs3.readFileSync('vendor/GLTFLoader.js', 'utf8'));
  const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.module.js');
  const npcs = api.npcs;
  if (!npcs) { console.log('NPC: manager off (npc=0)'); }
  else {
    for (const n of npcs.list) {
      if (!fs3.existsSync(n.def.asset)) { console.log('NPC skip (missing asset):', n.id); continue; }
      const buf = fs3.readFileSync(n.def.asset);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const loader = new THREE.GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      await new Promise((res) => {
        loader.parse(ab, '', (gltf) => {
          try {
            n._setup(gltf);
            console.log('npc setup:', n.id, 'tris=' + n.triangles, 'h=' + n.def.height, 'clips=' + Object.keys(n.clips).join(','));
            if (n.id === 'wenren' && !n.actions.slash) errors.push(new Error('wenren should have slash clip'));
            const offs = [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [1.1, 0.9], [-1.1, 0.9], [1.1, -0.9], [-1.1, -0.9], [2.0, 0], [-2.0, 0]];
            let tp = false;
            for (const [ox, oz] of offs) {
              const cx = n.x + ox, cz = n.z + oz;
              if (api.world.blockReason(cx, cz, 0.34)) continue;
              api.teleport(cx, cz, Math.PI);
              for (let i = 0; i < 6; i++) { t += 16; frame(t); }
              if (api.getState().nearby === 'npc_' + n.id) { tp = true; break; }
            }
            if (!tp) { errors.push(new Error('cannot get prompt for ' + n.id)); return; }
            const st0 = api.getState();
            api.action('interact');
            for (let i = 0; i < 4; i++) { t += 16; frame(t); }
            const st1 = api.getState();
            if (st1.talking !== n.id) errors.push(new Error('talk should open with ' + n.id + ', got ' + st1.talking));
            if (st1.talkTopics !== 4) errors.push(new Error('talk topics expected 4 for ' + n.id + ', got ' + st1.talkTopics));
            api.talk.pick(0);
            for (let i = 0; i < 3; i++) { t += 16; frame(t); }
            const l1 = api.hud.el.talkLine.textContent;
            api.talk.next();
            for (let i = 0; i < 3; i++) { t += 16; frame(t); }
            const l2 = api.hud.el.talkLine.textContent;
            if (!l1 || l1 === l2) errors.push(new Error('topic line should advance for ' + n.id));
            api.talk.close();
            for (let i = 0; i < 4; i++) { t += 16; frame(t); }
            if (api.getState().talking) errors.push(new Error('talk should close for ' + n.id));
            console.log('  talk ok:', n.id, 'prompt=' + st0.promptText, 'line=' + l1.slice(0, 18));
          } catch (e) { errors.push(e); console.log('  npc err', n.id, e && (e.stack || e.message).split('\n').slice(0, 3).join('\n')); }
          res();
        }, (e) => { errors.push(e); console.log('  npc parse err', n.id, e && e.message); res(); });
      });
    }
    api.teleport(-6.9, 2.2, -0.32);
    for (let i = 0; i < 6; i++) { t += 16; frame(t); }
    console.log('after leave: nearby=' + api.getState().nearby);
  }
} catch (e) { errors.push(e); console.log('  npc sim err', e && (e.stack || e.message).split('\n').slice(0, 4).join('\n')); }

console.log('--- errors:', errors.length);
for (const e of errors.slice(0, 8)) console.log('  ', e && (e.stack || e.message).split('\n').slice(0, 3).join('\n'));
process.exit(errors.length ? 2 : 0);
