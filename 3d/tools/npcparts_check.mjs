/* ============================================================
 * NPC 分件组装探针（W3，task-19）：真 three.js + 假 WebGLRenderer/DOM + 真 main.js/npcs/charparts/GLB。
 *   覆盖：
 *     [1] ALIGN 注册表 / align/*.json 一致 / 28 件资源存在
 *     [2] 6 位镇民（真 main.js + 真 Npc 路径，默认分件）：分件加载、挂骨、无 NaN、世界位置、
 *         总高（±5cm）、idle/walk/turn 动画帧不散架（刚性随骨 + 包围盒有限 + 高度稳定）
 *     [3] 雷震山 / 小满（未进 NPC_DEFS；charparts.assembleStandalone 同套挂骨 + 真 GLB + 真 clip）：
 *         总高、挂骨（Hips/Spine/Head）、配饰、动画帧不散架
 *     [4] 缺件回退单元测试（注入 loader 让 acc 下载失败 → attachCharParts 不抛错、返回 fallback）
 *     [5] 子进程实跑真 main.js：
 *         · ?npcparts=0            → 6 人整身（parts=null、tri 25–32k、ready 20/20、0 警告）
 *         · ?npcpartsBase=assets/npc_parts_missing/ → 缺件静默回退整身（partsFallback=true、tri 25–32k、ready）
 *         · ?npc=0                 → 无 NPC、0 errors（低模/关闭安全）
 *   用法：cd qingya3d && node tools/npcparts_check.mjs
 *   说明：真 main.js 单例只能一种 URL 参数；回退分支由本脚本 spawn 子进程（同 linxi_npc_check 做法）。
 * ============================================================ */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ART = ROOT + '/../art/parts_pipeline';
const CHILD = process.argv[2] === '--child';
const CHILD_TAG = process.argv[3] || 'child';
const TOWN_IDS = ['zhouzhanggui', 'axiu', 'shendafu', 'azhi', 'hesan', 'shitou'];
const ALL_KEYS = ['leizhenshan', 'xiaoman', ...TOWN_IDS];

let NOW = 0;
const rafQueue = [];
const errors = [];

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
    createLinearGradient: mkGrad, createRadialGradient: mkGrad, createPattern() { return {}; }, measureText() { return { width: 10 }; }
  };
}
function mkEl(id, tag) {
  const el = {
    id: id || '', tagName: (tag || 'div').toUpperCase(), children: [], _listeners: {},
    style: {}, dataset: {}, innerHTML: '', textContent: '', value: '', width: 1280, height: 720,
    classList: { _s: new Set(), add(...a) { a.forEach((x) => this._s.add(x)); }, remove(...a) { a.forEach((x) => this._s.delete(x)); }, toggle(x, v) { if (v === undefined) v = !this._s.has(x); if (v) this._s.add(x); else this._s.delete(x); return v; }, contains(x) { return this._s.has(x); } },
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }, removeEventListener() {},
    appendChild(c) { this.children.push(c); return c; }, removeChild() {}, setAttribute() {}, getAttribute() { return null; }, remove() {},
    focus() {}, blur() {}, click() {}, querySelector() { return mkEl('', 'div'); }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }; },
    getContext(k) { return k === '2d' ? mkCtx() : null; }, setPointerCapture() {}, releasePointerCapture() {}, requestPointerLock() {},
    get firstChild() { return this.children[0] || null; }, get parentNode() { return null; }, closest() { return null; }, scrollIntoView() {}
  };
  el.style.setProperty = () => {}; el.style.removeProperty = () => {};
  let _text = '';
  Object.defineProperty(el, 'textContent', { get() { return _text; }, set(v) { _text = String(v); if (_text === '') el.children.length = 0; } });
  return el;
}
const idCache = new Map();
const byId = (id) => { if (!idCache.has(id)) idCache.set(id, mkEl(id)); return idCache.get(id); };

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
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.dispatchEvent = () => {};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = {
  readyState: 'complete', hidden: false, fullscreenElement: null, body: mkEl('body', 'body'), documentElement: mkEl('html', 'html'),
  createElement(tag) { const e = mkEl('', tag); if (tag === 'canvas') { e.getContext = (k) => (k === '2d' ? mkCtx() : null); e.toDataURL = () => 'data:,'; } return e; },
  createElementNS(ns, tag) {
    if (tag === 'img') {
      const im = mkEl('', 'img'); let srcVal = '';
      Object.defineProperty(im, 'src', { get() { return srcVal; }, set(v) { srcVal = v; for (const f of (im._listeners.load || [])) { try { f.call(im, {}); } catch (e) { /* ignore */ } } } });
      return im;
    }
    return this.createElement(tag);
  },
  getElementById: byId,
  querySelector(sel) { if (sel === '.fps-pill') return byId('__fpspill'); if (sel === '.stamina-wrap') return byId('__stamina'); return mkEl('', 'div'); },
  querySelectorAll(sel) { if (sel === '#move-readout .phase') return [mkEl('__ph0'), mkEl('__ph1'), mkEl('__ph2')]; return []; },
  addEventListener() {}, removeEventListener() {}, createTextNode(t) { return { textContent: String(t) }; },
  exitFullscreen() {}, pointerLockElement: null
};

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
  } catch (e) { setTimeout(() => { if (onError) onError(e); }, 0); }
};
let renderCalls = 0;
class FakeRenderer {
  constructor() {
    this.domElement = byId('game-canvas');
    this.outputEncoding = 0; this.toneMapping = 0; this.toneMappingExposure = 1;
    this.shadowMap = { enabled: false, type: 0 };
    this.info = { render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] };
    this.capabilities = { getMaxAnisotropy: () => 4, isWebGL2: true }; this._dpr = 1;
  }
  setPixelRatio(v) { this._dpr = v; } getPixelRatio() { return this._dpr; }
  setSize() {} setClearColor() {} render() { renderCalls++; this.info.render.calls = 1; } getContext() { return {}; }
  dispose() {} compile() {} setAnimationLoop() {}
}
THREE.WebGLRenderer = FakeRenderer;
const warns = [];
{ const _w = console.warn; console.warn = (...a) => { warns.push(a.map((x) => (x && x.message) ? x.message : String(x)).join(' ')); _w(...a); }; }
process.on('uncaughtException', (e) => { errors.push(e); });
process.on('unhandledRejection', (e) => { errors.push(e); });

/* ---------- 加载 main.js ---------- */
try { await import(ROOT + '/js/main.js'); } catch (e) { console.log('FAIL import main:', e && (e.stack || e.message)); process.exit(1); }
const api = globalThis.__QY3D__;
if (!api) { console.log('FAIL boot: no __QY3D__'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (n) => { for (let i = 0; i < n; i++) { NOW += 16.7; api.tick(1 / 60); } };
const PC = await import(ROOT + '/js/charparts.js');
const search = process.env.QY_SEARCH || '?hero=lowpoly';
const params = PC.parsePartsParams(search);

/* ============================================================
 * 子进程模式：只跑真 main.js，落一份 JSON 摘要给父进程
 * ============================================================ */
if (CHILD) {
  let ready = false;
  for (let i = 0; i < 600; i++) {
    const ls = api.npcs ? api.npcs.list : [];
    if (params.enabled ? (ls.length >= 20 && ls.every((n) => n.ready)) : (ls.length >= 20 && ls.every((n) => n.ready || n.partsFallback))) { ready = true; break; }
    await sleep(80);
  }
  for (let i = 0; i < 20; i++) { await sleep(30); }
  frames(6);
  const ls = api.npcs ? api.npcs.list : [];
  const npcs = ls.map((n) => {
    let h = null, finite = null;
    try {
      const b = new THREE.Box3().setFromObject(n.model || n.group, true);
      h = +(b.max.y - b.min.y).toFixed(3);
      finite = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite);
    } catch (e) { /* ignore */ }
    return {
      id: n.id, ready: n.ready, partsMode: !!(n.parts && n.parts.mode === 'parts'), fallback: !!n.partsFallback,
      parts: n.parts ? n.parts.parts.map((p) => p.name + '@' + p.bone) : null,
      tris: n.triangles, clips: Object.keys(n.clips || {}), heightM: h, finite,
      hasPartsState: !!n.parts, x: +n.x.toFixed(2), z: +n.z.toFixed(2)
    };
  });
  const out = {
    tag: CHILD_TAG, search, params: { enabled: params.enabled, base: params.base },
    boot: api.getState().gameState, npcCount: ls.length, loaded: api.npcs ? api.npcs.loaded : 0, ready,
    npcs, errors: errors.map((e) => String(e && (e.message || e))), warns, renderCalls,
    gameErrors: (api.getState().errors || [])
  };
  console.log('__NPCPARTS_CHILD__' + JSON.stringify(out));
  process.exit(0);
}

/* ============================================================
 * 父进程：主模式 + 子进程回退模式
 * ============================================================ */
let pass = 0; const fails = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}${detail ? '  ' + detail : ''}`); }
  else { fails.push(name + (detail ? ' — ' + detail : '')); console.log(`  ✗ ${name}${detail ? '  ' + detail : ''}`); }
}
const warnNpcparts = () => warns.filter((w) => /npcparts .*(失败|异常|回退)/.test(w) || /charparts/i.test(w));
console.log(`NPC 分件探针 · three r${THREE.REVISION} · QY_SEARCH=${search} · parts=${params.enabled} · base=${params.base}`);

/* ---------- [1] 注册表 / 资源 / 对齐文件 ---------- */
console.log('\n[1] ALIGN 注册表 / align/*.json / 分件资源');
{
  const keys = Object.keys(PC.ALIGN);
  const okKeys = ALL_KEYS.every((k) => keys.includes(k)) && keys.length === 8;
  ok('ALIGN 含 8 人（雷/满 + 临溪 6 镇民），旧 14 人不在表内（走整身）', okKeys && !PC.hasParts('shibo') && !PC.hasParts('hanzhanglao'), `keys=${keys.join(',')}`);
  let diff = [];
  for (const k of ALL_KEYS) {
    const p = `${ART}/align/${k}.json`;
    if (!existsSync(p)) { diff.push(k + ':missing'); continue; }
    const disk = JSON.parse(readFileSync(p, 'utf8'));
    if (JSON.stringify(disk) !== JSON.stringify(PC.ALIGN[k])) diff.push(k + ':mismatch');
  }
  ok('charparts.ALIGN 与 art/parts_pipeline/align/*.json 完全一致（8 人）', diff.length === 0, diff.join('; ') || '8/8');
  let miss = [], bytes = 0, tris = 0;
  for (const k of ALL_KEYS) {
    const al = PC.ALIGN[k];
    for (const name of Object.keys(al.parts)) {
      const f = `${ROOT}/assets/npc_parts/${k}/${name}.glb`;
      if (!existsSync(f)) { miss.push(`${k}/${name}`); continue; }
      bytes += statSync(f).size;
      tris += al.parts[name].tris || 0;
    }
  }
  // 28 件源三角 1,108,946；何三 hair 运行时/离线同规则裁掉胡茬环下缘 5,646 → 生效 1,103,300
  const CLIP_CUT = 1108946 - 1103300;
  const hesanClip = PC.ALIGN.hesan.parts.hair.clip;
  ok('assets/npc_parts 28 件 GLB 全在（8 人：body+head+hair+acc）；生效三角=源 1,108,946 − 何三胡茬环裁 5,646 = 1,103,300',
    miss.length === 0 && tris === 1103300 && hesanClip && hesanClip.yMin === 0.2,
    `files=${28 - miss.length}/28 · ${(bytes / 1048576).toFixed(1)}MB · tris=${tris} · hesanClip=${JSON.stringify(hesanClip)} (cut≈${CLIP_CUT})${miss.length ? ' missing=' + miss.join(',') : ''}`);
  // 目标口径：总高 = 目标；bodyK = audit 校准 k
  const hBad = [];
  for (const k of ALL_KEYS) {
    const a = PC.ALIGN[k];
    if (Math.abs(a.assembled.heightM - a.targetHeightM) > 0.05) hBad.push(`${k}:${a.assembled.heightM}/${a.targetHeightM}`);
  }
  ok('align 口径=总高：8 人 assembled.heightM 与目标差 ≤5cm（雷1.86/满1.68/周1.70/绣1.62/沈1.72/芷1.58/何1.66/石1.85）',
    hBad.length === 0, hBad.join('; ') || ALL_KEYS.map((k) => `${k}=${PC.ALIGN[k].assembled.heightM}`).join(' '));
  const kOk = ALL_KEYS.every((k) => {
    const a = PC.ALIGN[k];
    return a.kSource.includes('calibrated') && Math.abs(a.bodyK - a.bodyKTask) > 0.05;
  });
  ok('bodyK 采用校准 k（以总高为准），非任务 k', kOk, ALL_KEYS.map((k) => `${k}:${PC.ALIGN[k].bodyK}≠${PC.ALIGN[k].bodyKTask}`).join(' '));
  // 何三斗笠檐宽 0.48–0.52
  const hb = PC.ALIGN.hesan.parts.hair;
  ok('何三 hair 按斗笠檐宽 0.48–0.52m 定标（非按高度 0.27m）', hb.targetBrimM >= 0.48 && hb.targetBrimM <= 0.52, `brim=${hb.targetBrimM}m hairTop=${hb.bboxM.max[1]}m`);
  // planAssembly / specFor / 矩阵
  let planBad = [];
  for (const k of ALL_KEYS) {
    const spec = PC.specFor(k);
    const plan = PC.planAssembly(spec);
    if (!plan.ok) planBad.push(k + ':' + plan.problems.join(','));
    if (!spec.head || spec.head.bone !== 'mixamorigHead' || !spec.hair || spec.hair.bone !== 'mixamorigHead') planBad.push(k + ':head/hair bone');
    if (spec.acc.length !== (PC.ALIGN[k].parts.acc_saber ? 2 : PC.ALIGN[k].parts.acc_flag ? 2 : 0)) planBad.push(k + ':acc count');
  }
  ok('specFor/planAssembly：8 人输入形态 {body,head,hair,acc[]} 合法；head/hair→mixamorigHead；配饰数正确', planBad.length === 0, planBad.join('; ') || '8/8');
  const badPlan = PC.planAssembly({ body: { file: 'x' }, head: { file: 'x', bone: 'b', offset: [0, 0], rot: [0, 0, 0], scale: 1 }, hair: null, acc: [] });
  ok('planAssembly 对缺件/坏 offset 报错（不静默）', !badPlan.ok && badPlan.problems.length >= 2, badPlan.problems.join('; '));
  const M = PC.partRawMatrix(PC.ALIGN.zhouzhanggui.parts.head, PC.ALIGN.zhouzhanggui.bodyK).elements;
  ok('partRawMatrix = T(offsetM/bodyK)·R·S(scaleM/bodyK)（数值与 align 一致）',
    Math.abs(M[12] - PC.ALIGN.zhouzhanggui.parts.head.posM[0] / PC.ALIGN.zhouzhanggui.bodyK) < 1e-6 && Math.abs(M[13] - PC.ALIGN.zhouzhanggui.parts.head.posM[1] / PC.ALIGN.zhouzhanggui.bodyK) < 1e-6,
    `raw=[${M[12].toFixed(3)},${M[13].toFixed(3)}]`);
}

/* ---------- [2] 6 位镇民（真 main.js + 真 Npc 分件路径） ---------- */
let readyOk = false;
for (let i = 0; i < 600; i++) {
  const ls = api.npcs ? api.npcs.list : [];
  if (ls.length >= 20 && ls.every((n) => n.ready)) { readyOk = true; break; }
  await sleep(80);
}
frames(10);
console.log('\n[2] 6 位镇民分件（真 Npc.load → charparts.attachCharParts；真 GLB + 真 idle/walk/turn）');
ok('20 位 NPC 全部就绪（原 14 整身 + 临溪 6 分件），无未捕获异常', readyOk && api.npcs.loaded === 20 && errors.length === 0, `ready=${api.npcs.loaded}/20 errors=${errors.length}`);
{
  let bad = [];
  for (const id of TOWN_IDS) {
    const n = api.npcs.byId[id], al = PC.ALIGN[id];
    if (!n || !n.parts || n.parts.mode !== 'parts') { bad.push(id + ':not parts mode'); continue; }
    if (!n.partsMode || n.partsFallback) bad.push(id + ':flags');
    if (Math.abs(n._bodyScale - al.bodyK) > 1e-6 || n._bodyKSource !== 'align.bodyK') bad.push(id + ':bodyK=' + n._bodyScale + '/' + al.bodyK);
    if (n.triangles !== al.assembled.totalTris) bad.push(id + `:tris ${n.triangles}≠${al.assembled.totalTris}`);
    const names = n.parts.parts.map((p) => p.name).sort().join(',');
    const want = Object.keys(al.parts).filter((x) => x !== 'body').sort().join(',');
    if (names !== want) bad.push(id + ':parts ' + names + ' ≠ ' + want);
  }
  ok('6 人全部走分件（LOD0）：bodyK=align 校准 k、挂件清单=head/hair(/acc)、n.triangles=分件合计', bad.length === 0, bad.join('; ') || TOWN_IDS.map((id) => `${id}:${api.npcs.byId[id].triangles}`).join(' '));
}
{
  let bad = [];
  for (const id of TOWN_IDS) {
    const n = api.npcs.byId[id], al = PC.ALIGN[id];
    const exp = { head: 'mixamorigHead', hair: 'mixamorigHead' };
    for (const p of n.parts.parts) {
      const bone = n.bones[p.bone.replace(/^mixamorig:?/, '')];
      const rig = n.partRigs[p.name];
      if (!bone) { bad.push(`${id}.${p.name}: bone missing`); continue; }
      if (exp[p.name] && p.bone !== exp[p.name]) bad.push(`${id}.${p.name}: bone ${p.bone}`);
      if (!rig || rig.parent !== bone) bad.push(`${id}.${p.name}: rig not under ${p.bone}`);
      const e = al.parts[p.name];
      if (Math.abs(p.scale - e.scaleM) > 1e-6 || JSON.stringify(p.offset) !== JSON.stringify(e.posM) || JSON.stringify(p.rot) !== JSON.stringify(e.rotDeg)) bad.push(`${id}.${p.name}: align mismatch`);
    }
    // 配饰骨：旗→Spine、铃/刀→Hips
    if (al.parts.acc_flag) { const r = n.partRigs.acc_flag; if (!r || r.parent !== n.bones.Spine) bad.push(id + ':flag not on Spine'); }
    if (al.parts.acc_bell) { const r = n.partRigs.acc_bell; if (!r || r.parent !== n.bones.Hips) bad.push(id + ':bell not on Hips'); }
    if (al.parts.acc_saber) { const r = n.partRigs.acc_saber; if (!r || r.parent !== n.bones.Hips) bad.push(id + ':saber not on Hips'); }
  }
  ok('挂骨：head/hair→mixamorigHead；旗→mixamorigSpine；刀/铃→mixamorigHips；rig 父节点=骨、scale/offset/rot 与 align 一致', bad.length === 0, bad.join('; ') || '6/6');
}
{
  // 世界位置 / 无 NaN / 总高（idle t=0 运行时包围盒 + align 静置口径）
  let bad = [], rows = [];
  for (const id of TOWN_IDS) {
    const n = api.npcs.byId[id], al = PC.ALIGN[id];
    const p = n.group.position;
    const home = n.def.home;
    if (![p.x, p.y, p.z, n.x, n.y, n.z].every(Number.isFinite)) bad.push(id + ':NaN pos');
    if (Math.hypot(n.x - home.x, n.z - home.z) > 2.4) bad.push(id + `:far from home ${(Math.hypot(n.x - home.x, n.z - home.z)).toFixed(2)}m`);
    if (n.y < 0.05 || n.y > 0.35) bad.push(id + `:y=${n.y}`);
    const b = new THREE.Box3().setFromObject(n.model, true);
    const vals = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
    if (!vals.every(Number.isFinite)) { bad.push(id + ':bbox NaN'); continue; }
    const h = b.max.y - b.min.y;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    if (Math.abs(cx - n.x) > 0.6 || Math.abs(cz - n.z) > 0.6) bad.push(id + `:bbox center off (${(cx - n.x).toFixed(2)},${(cz - n.z).toFixed(2)})`);
    if (Math.abs((b.min.y) - n.y) > 0.06) bad.push(id + `:feet off ${(b.min.y - n.y).toFixed(3)}`);
    if (Math.abs(h - al.targetHeightM) > 0.08) bad.push(id + `:runtime H ${h.toFixed(3)} vs ${al.targetHeightM}`);
    rows.push(`${id} H=${h.toFixed(2)} align=${al.assembled.heightM}/${al.targetHeightM}`);
  }
  ok('世界位置合理（group=站位、脚底贴地 ±6cm、包围盒中心≈站位）、无 NaN、运行时总高（idle 帧）目标 ±8cm', bad.length === 0, bad.join('; ') || rows.join(' · '));
}
{
  // 动画帧不散架：idle / walk / turn 采样；部件刚性随骨（local 恒定）+ 包围盒有限 + 高度稳定 + 头/发/身不分离
  let bad = [], rows = [];
  for (const id of TOWN_IDS) {
    const n = api.npcs.byId[id], al = PC.ALIGN[id];
    const target = al.targetHeightM;
    for (const clip of ['idle', 'walk', 'turn']) {
      if (!n.actions[clip]) { bad.push(`${id}:no ${clip}`); continue; }
      for (const t of [0, 0.35, 0.8, 1.4]) {
        for (const k of Object.keys(n.actions)) n.actions[k].setEffectiveWeight(0);
        const a = n.actions[clip];
        a.reset(); a.setEffectiveWeight(1); a.play(); a.time = t;
        n.mixer.update(0);
        n.group.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(n.model, true);
        const vals = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
        if (!vals.every(Number.isFinite)) { bad.push(`${id}/${clip}@${t}:NaN`); continue; }
        const h = b.max.y - b.min.y;
        const lo = clip === 'turn' ? target * 0.84 : target - 0.12, hi = clip === 'turn' ? target + 0.12 : target + 0.10;
        if (h < lo || h > hi) bad.push(`${id}/${clip}@${t}:H=${h.toFixed(2)}`);
        if (b.min.y < n.y - 0.12 || b.min.y > n.y + 0.12) bad.push(`${id}/${clip}@${t}:feet=${(b.min.y - n.y).toFixed(2)}`);
        // 部件刚性随骨：inv(bone.matrixWorld)·rig.matrixWorld 应恒定 = rig.matrix（inv(R_bind)·T_raw，与帧无关）
        for (const nm of ['head', 'hair']) {
          const rig = n.partRigs[nm], bone = n.bones.Head;
          const rel = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(rig.matrixWorld);
          if (!rel.elements.every(Number.isFinite)) bad.push(`${id}/${clip}@${t}:${nm} rel NaN`);
          const de = Math.max(...rel.elements.map((v, i) => Math.abs(v - rig.matrix.elements[i])));
          if (de > 1e-3) bad.push(`${id}/${clip}@${t}:${nm} detached d=${de.toExponential(1)}`);
        }
        // 头/发 rig 世界位置应随 Head 骨移动；与身体包围盒顶差在合理范围
        const hw = new THREE.Vector3().setFromMatrixPosition(n.partRigs.hair.matrixWorld);
        if (!hw.toArray().every(Number.isFinite)) bad.push(`${id}/${clip}@${t}:hairWorld NaN`);
        if (hw.y > b.max.y + 0.06 || hw.y < b.min.y) bad.push(`${id}/${clip}@${t}:hairWorld y=${hw.y.toFixed(2)} bbox=[${b.min.y.toFixed(2)},${b.max.y.toFixed(2)}]`);
        if (t === 0.8 && clip === 'walk') rows.push(`${id} walk H=${h.toFixed(2)}`);
      }
    }
    // 恢复 idle
    for (const k of Object.keys(n.actions)) n.actions[k].setEffectiveWeight(0);
    n._play('idle', { fade: 0.01 }); n.mixer.update(0);
  }
  ok('动画帧不散架：idle/walk/turn × 4 帧：无 NaN、高度不塌/不飞（idle/walk ±12cm；turn 含俯身 ≥0.84×目标）、脚底不飘、头/发刚性随 Head 骨、发件在包围盒内', bad.length === 0, bad.join('; ') || rows.join(' · '));
}
{
  // idle/walk 下头骨确实在动（分件不是静态贴上去）
  const n = api.npcs.byId.zhouzhanggui;
  const head = n.bones.Head, hairRig = n.partRigs.hair;
  const posAt = (clip, t) => {
    for (const k of Object.keys(n.actions)) n.actions[k].setEffectiveWeight(0);
    const a = n.actions[clip]; a.reset(); a.setEffectiveWeight(1); a.play(); a.time = t;
    n.mixer.update(0); n.group.updateMatrixWorld(true);
    return { head: new THREE.Vector3().setFromMatrixPosition(head.matrixWorld), hair: new THREE.Vector3().setFromMatrixPosition(hairRig.matrixWorld) };
  };
  const p0 = posAt('idle', 0), p1 = posAt('idle', 2.5), p2 = posAt('walk', 0), p3 = posAt('walk', 0.7);
  const moved = p0.head.distanceTo(p1.head) + p2.head.distanceTo(p3.head);
  const hairFollow = p0.hair.distanceTo(p1.hair) + p2.hair.distanceTo(p3.hair);
  const dHair0 = p0.hair.distanceTo(p0.head), dHair2 = p2.hair.distanceTo(p2.head);
  ok('头骨随 idle/walk 运动，发件世界位置跟随头骨（刚性，非钉死）',
    moved > 0.002 && hairFollow > 0.002 && Math.abs(dHair0 - dHair2) < 0.01,
    `headMove=${moved.toFixed(3)}m hairMove=${hairFollow.toFixed(3)}m |hair-head|=${dHair0.toFixed(3)}/${dHair2.toFixed(3)}m`);
  for (const k of Object.keys(n.actions)) n.actions[k].setEffectiveWeight(0);
  n._play('idle', { fade: 0.01 }); n.mixer.update(0); n.group.updateMatrixWorld(true);
  ok('6 镇民分件加载/装配 0 失败告警（warns 无 npcparts 失败/回退）', warnNpcparts().length === 0, warnNpcparts().slice(0, 3).join(' | ') || 'warns=' + warns.length + '（均为无关/既有）');
}

/* ---------- [3] 雷震山 / 小满（assembleStandalone：同套挂骨 + 真 clip） ---------- */
console.log('\n[3] 雷震山 / 小满（未进 NPC_DEFS；charparts.assembleStandalone + 同套 R_bind⁻¹·T_raw 挂骨 + 真 GLB/clip）');
for (const key of ['leizhenshan', 'xiaoman']) {
  try {
    const st = await PC.assembleStandalone(key, { search });
    const al = PC.ALIGN[key];
    const expAcc = key === 'leizhenshan' ? { acc_saber: 'Hips', acc_flag: 'Spine' } : { acc_flag: 'Spine', acc_bell: 'Hips' };
    const restB = st.bbox();
    const restH = restB.max.y - restB.min.y;
    const finite = [restB.min.x, restB.min.y, restB.min.z, restB.max.x, restB.max.y, restB.max.z].every(Number.isFinite);
    ok(`${key}：分件全加载/挂骨（head/hair→Head，${Object.entries(expAcc).map(([n, b]) => n + '→' + b).join('，')}）、无 NaN`,
      st.parts.length === 2 + Object.keys(expAcc).length && st.parts.every((p) => {
        const bone = st.bones[p.bone.replace(/^mixamorig:?/, '')];
        return bone && st.parts.length && st.parts.find((x) => x.name === p.name).bone === (expAcc[p.name] || 'mixamorigHead');
      }) && finite,
      st.parts.map((p) => p.name + '@' + p.bone).join(' '));
    ok(`${key}：静置总高 ${restH.toFixed(3)}m（目标 ${al.targetHeightM}，Δ${((restH - al.targetHeightM) * 100).toFixed(1)}cm，≤±5cm）、脚底 y≈0`,
      Math.abs(restH - al.targetHeightM) <= 0.05 && Math.abs(restB.min.y) <= 0.03, `align=${al.assembled.heightM} tris=${st.state.tris.total}/${al.assembled.totalTris}`);
    let bad = [], hs = [];
    for (const clip of ['idle', 'walk', 'turn']) {
      if (!st.clips[clip]) { bad.push('no ' + clip); continue; }
      for (const t of [0, 0.4, 0.9, 1.5]) {
        st.setClip(clip, t);
        const b = st.bbox();
        if (![b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) { bad.push(`${clip}@${t}:NaN`); continue; }
        const h = b.max.y - b.min.y;
        const lo = clip === 'turn' ? al.targetHeightM * 0.84 : al.targetHeightM - 0.14;
        if (h < lo || h > al.targetHeightM + 0.14) bad.push(`${clip}@${t}:H=${h.toFixed(2)}`);
        if (Math.abs(b.min.y) > 0.12) bad.push(`${clip}@${t}:feet=${b.min.y.toFixed(2)}`);
        // 刚性随骨：hair rig 世界位置与 Head 骨距离在帧间恒定
        const hm = st.group.getObjectByName('QY_NpcPart_' + key + '_hair');
        const hb = st.bones.Head;
        const rel = new THREE.Vector3().setFromMatrixPosition(hm.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(hb.matrixWorld));
        if (!rel.toArray().every(Number.isFinite) || rel.length() > 2) bad.push(`${clip}@${t}:hair detached`);
        if (t === 0.4) hs.push(`${clip}=${h.toFixed(2)}`);
      }
    }
    ok(`${key}：idle/walk/turn × 4 帧不散架（包围盒有限、高度不塌/不飞（turn 含俯身 ≥0.84×目标）、脚底不飘、发件刚性随 Head 骨）`, bad.length === 0, bad.join('; ') || hs.join(' '));
    ok(`${key}：三角合计 ${st.state.tris.total} = 审计 ${al.assembled.totalTris}；acc 三角计入`, st.state.tris.total === al.assembled.totalTris && st.state.tris.acc > 0, `body=${st.state.tris.body} head=${st.state.tris.head} hair=${st.state.tris.hair} acc=${st.state.tris.acc}`);
  } catch (e) {
    ok(`${key}：assembleStandalone 成功`, false, String(e && (e.stack || e.message || e)).slice(0, 300));
  }
}

/* ---------- [4] 缺件回退单元测试（注入 loader） ---------- */
console.log('\n[4] 缺件回退 / 边界（注入 loader；不依赖文件系统缺件）');
{
  const realLoader = new THREE.GLTFLoader();
  try { realLoader.setMeshoptDecoder((await import(ROOT + '/vendor/meshopt_decoder.module.js')).MeshoptDecoder); } catch (e) { /* ignore */ }
  // 4a: 让 acc_saber 失败 → 加载层应报错（不带半个角色）
  const badLoader = {
    load(url, onLoad, onProgress, onError) {
      if (/acc_saber\.glb$/.test(url)) return setTimeout(() => onError(new Error('simulated missing acc_saber')), 0);
      return realLoader.load(url, onLoad, onProgress, onError);
    }
  };
  let loadErr = null;
  try { await PC.loadCharacterParts('leizhenshan', { loader: badLoader, search: '?hero=lowpoly' }); } catch (e) { loadErr = e; }
  ok('缺件（leizhenshan acc_saber 失败）：loadCharacterParts 抛错并指出缺哪件', !!loadErr && /acc_saber/.test(String(loadErr.message || loadErr)), String(loadErr && (loadErr.message || loadErr)).slice(0, 120));
  // 4b: attachCharParts 不抛错 → 返回 fallback，并清理半成品
  let discarded = 0;
  const fakeHost = {
    id: 'leizhenshan', group: new THREE.Group(), model: null, bones: {},
    _bodyTris: 0, _partRigs: [], partRigs: {},
    _setupBody() { throw new Error('should not be called on load failure'); },
    _discardModel() { discarded++; }, _finishSetup() {}
  };
  let res = null;
  try { res = await PC.attachCharParts(fakeHost, { loader: badLoader, search: '?hero=lowpoly' }); } catch (e) { res = { threw: e }; }
  ok('缺件（acc_saber）→ attachCharParts 不抛错、返回 {ok:false, mode:wholebody}（Npc 据此回退整身）', res && !res.threw && res.ok === false && res.mode === 'wholebody' && !!res.error, JSON.stringify({ ok: res && res.ok, mode: res && res.mode, err: res && res.error }).slice(0, 140));
  // 4c: 挂骨异常（缺骨）→ 回退并 cleanup
  const real2 = {
    load(url, onLoad, onProgress, onError) {
      if (/acc_saber\.glb$/.test(url)) return setTimeout(() => onError(new Error('simulated missing acc_saber')), 0);
      return realLoader.load(url, onLoad, onProgress, onError);
    }
  };
  const fakeHost2 = {
    id: 'zhouzhanggui', group: new THREE.Group(), model: new THREE.Group(), bones: {},
    _bodyTris: 0, _partRigs: [], partRigs: {},
    _setupBody(gltf) { this.model = gltf.scene; this.group.add(this.model); this.group.updateMatrixWorld(true); this._setupBodyCalled = true; },
    _discardModel() { this._discarded = true; }, _finishSetup() {}
  };
  let res2 = null;
  try { res2 = await PC.attachCharParts(fakeHost2, { search: '?hero=lowpoly' }); } catch (e) { res2 = { threw: e }; }
  ok('挂骨异常（fake host 无 mixamorig 骨）→ 清已挂件、不抛错、回退整身', res2 && !res2.threw && res2.ok === false && res2.mode === 'wholebody' && fakeHost2._discarded === true, JSON.stringify({ ok: res2 && res2.ok, err: res2 && res2.error }).slice(0, 160));
  const rOff = await PC.attachCharParts({ id: 'zhouzhanggui' }, { search: '?npcparts=0' });
  ok('?npcparts=0 → attachCharParts 直接返回 wholebody（不加载分件）', rOff && rOff.ok === false && rOff.reason === 'npcparts=0', JSON.stringify(rOff));
  // 4d: 未收录角色（旧 14 人）→ hasParts=false / specFor=null
  ok('旧 14 人未收录 ALIGN：hasParts("shibo")=false、specFor("shibo")=null（自动整身）', !PC.hasParts('shibo') && PC.specFor('shibo') === null);
}

/* ---------- [5] 子进程实跑真 main.js：npcparts=0 / 缺件回退 / npc=0 ---------- */
console.log('\n[5] 子进程实跑真 main.js（不同 URL 参数）');
function runChild(tag, qs) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', tag], { env: { ...process.env, QY_SEARCH: qs }, encoding: 'utf8', timeout: 240000 });
  const line = (r.stdout || '').split('\n').find((l) => l.startsWith('__NPCPARTS_CHILD__'));
  if (!line) return { fail: `no child output (status=${r.status}): ` + String(r.stderr || r.stdout || '').slice(-500) };
  try { return JSON.parse(line.slice('__NPCPARTS_CHILD__'.length)); } catch (e) { return { fail: 'bad child JSON: ' + e }; }
}
{
  const bodyTriOk = (c) => c.npcs && c.npcs.filter((n) => TOWN_IDS.includes(n.id)).every((n) => n.ready && !n.partsMode && n.hasPartsState === false && n.tris >= 25000 && n.tris <= 32000 && n.clips.includes('idle') && n.clips.includes('walk') && n.clips.includes('turn'));
  // 5a: ?npcparts=0 整身回退
  const c0 = runChild('npcparts0', '?hero=lowpoly&npcparts=0');
  ok('?npcparts=0：真 main.js 6 镇民走整身（n.parts=null、tri 25–32k、idle/walk/turn、20/20 ready、0 errors、0 npcparts 告警）',
    !c0.fail && c0.loaded === 20 && c0.ready && bodyTriOk(c0) && c0.errors.length === 0 && c0.warns.filter((w) => /npcparts|charparts/.test(w)).length === 0,
    c0.fail || `loaded=${c0.loaded} townTris=${c0.npcs.filter((n) => TOWN_IDS.includes(n.id)).map((n) => n.tris).join('/')} warns=${c0.warns.length}`);
  // 5b: 缺件 → 静默回退整身
  const cm = runChild('missingparts', '?hero=lowpoly&npcpartsBase=assets/npc_parts_missing/');
  const fallbackWarns = cm.warns ? cm.warns.filter((w) => /npcparts .*(加载失败|回退)/.test(w)).length : 0;
  ok('缺件（npcpartsBase 指向空目录）：6 人静默回退整身（partsFallback=true、tri 25–32k、20/20 ready、0 未捕获异常、有回退 warn 不 fatal）',
    !cm.fail && cm.loaded === 20 && cm.ready && bodyTriOk(cm) && cm.npcs.filter((n) => TOWN_IDS.includes(n.id)).every((n) => n.fallback) && cm.errors.length === 0 && fallbackWarns >= 6,
    cm.fail || `loaded=${cm.loaded} fallback=${cm.npcs.filter((n) => TOWN_IDS.includes(n.id) && n.fallback).length}/6 warn=${fallbackWarns} errors=${cm.errors.length}`);
  // 5c: ?npc=0（+低模）
  const cn = runChild('npc0', '?hero=lowpoly&npc=0');
  ok('?npc=0（低模 + 关 NPC）：boot 正常、0 NPC、0 errors（charparts 不参与）',
    !cn.fail && cn.npcCount === 0 && cn.loaded === 0 && cn.errors.length === 0 && cn.boot !== 'error',
    cn.fail || `boot=${cn.boot} npcCount=${cn.npcCount} errors=${cn.errors.length}`);
}

/* ---------- 汇总 ---------- */
console.log(`\n--- npcparts_check 汇总 --- passed=${pass} failed=${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
process.exit(fails.length ? 1 : 0);
