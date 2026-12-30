/* M66 游戏优化探针：加载行为 + 精简档 + 加载兜底/进度 + HUD 文案。
 *
 * 用法（必须从 qingya3d 目录或任意目录执行，脚本会自行 chdir 到 qingya3d）：
 *   node tools/game_opt_check.mjs            # 全部变体 + 文案静态检查
 *   node tools/game_opt_check.mjs --json     # 只输出机器可读结果
 *   QY_LOADER_MODE=hang|fail node tools/game_opt_check.mjs --one '?lite=1&touch=1'
 *
 * 每个变体在独立子进程里跑：真 three.js + 假 renderer/DOM（同 simcheck），
 * 但把 THREE.GLTFLoader 换成「只记录、不真解析」的探针，虚拟时钟可推进：
 *   - 记录首屏请求了哪些 URL、总字节数（按磁盘真实大小）、最大并发数
 *   - 模拟卡死/失败，验证超时兜底与加载进度文案
 * 检查项见 CHECKS；退出码 0=全过，2=有失败。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
process.chdir(ROOT);

// 探针关心的资源（大小写/前缀按磁盘真实文件算）
function assetPathOf(url) {
  if (!url || /^(data:|blob:|https?:)/.test(url)) return null;
  return path.resolve(ROOT, String(url).replace(/^\//, ''));
}
function bytesOf(url) {
  const p = assetPathOf(url);
  try { return p && existsSync(p) ? statSync(p).size : 0; } catch (e) { return 0; }
}
const NPCPART_RE = /^assets\/npc_parts\//;

/* ============================== 子进程：跑一个变体 ============================== */
async function runOne() {
  const SEARCH = process.env.QY_SEARCH || '';
  const LOADER_MODE = process.env.QY_LOADER_MODE || 'hang'; // hang=永不回调（测超时）；fail=80ms 后报错（测并发/失败兜底）
  const REQUESTS = [];   // {url, at}
  let IN_FLIGHT = 0, MAX_IN_FLIGHT = 0;
  let NOW = 0;
  const errors = [];

  // ---- 虚拟时钟 ----
  const timers = [];
  let timerSeq = 0;
  function vSetTimeout(fn, ms) {
    const id = ++timerSeq;
    timers.push({ id, at: NOW + Math.max(0, ms || 0), fn, seq: id });
    return id;
  }
  function vClearTimeout(id) {
    const i = timers.findIndex((t) => t.id === id);
    if (i >= 0) timers.splice(i, 1);
  }
  function advance(ms) {
    const end = NOW + ms;
    for (;;) {
      const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
      if (!due) break;
      timers.splice(timers.indexOf(due), 1);
      NOW = Math.max(NOW, due.at);
      try { due.fn(); } catch (e) { errors.push(e); }
    }
    NOW = end;
  }

  // ---- DOM 桩（与 simcheck 同构，够 main.js/hud.js 跑起来） ----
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
      closest() { return null; }, scrollIntoView() {}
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
  Object.defineProperty(globalThis, 'devicePixelRatio', { value: 2, writable: true, configurable: true });
  Object.defineProperty(globalThis, 'performance', { value: { now: () => NOW }, configurable: true });
  const rafQueue = [];
  globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.setTimeout = vSetTimeout;
  globalThis.clearTimeout = vClearTimeout;
  globalThis.setInterval = () => 0;
  globalThis.clearInterval = () => {};
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.dispatchEvent = () => {};
  globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  globalThis.document = {
    readyState: 'complete', hidden: false, body: mkEl('body', 'body'), documentElement: mkEl('html', 'html'),
    createElement(tag) {
      const e = mkEl('', tag);
      if (tag === 'canvas') { e.getContext = (k) => (k === '2d' ? mkCtx() : null); e.toDataURL = () => 'data:,'; }
      return e;
    },
    createElementNS(ns, tag) { return this.createElement(tag); },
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
    addEventListener() {}, removeEventListener() {}, createTextNode(t) { return { textContent: String(t) }; },
    exitFullscreen() {}, pointerLockElement: null
  };

  // ---- 真 three.js ----
  await import('../vendor/three.min.js');
  const THREE = globalThis.THREE;
  if (!THREE) { console.log(JSON.stringify({ fatal: 'THREE not loaded' })); process.exit(1); }

  // ---- 假 renderer + 记录型 GLTFLoader ----
  class FakeRenderer {
    constructor() {
      this.domElement = byId('game-canvas');
      this.outputEncoding = 0; this.toneMapping = 0; this.toneMappingExposure = 1;
      this.shadowMap = { enabled: false, type: 0 };
      this.info = { render: { calls: 0, triangles: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] };
      this.capabilities = { getMaxAnisotropy: () => 4, isWebGL2: true };
      this._dpr = 1;
    }
    setPixelRatio(v) { this._dpr = v; } getPixelRatio() { return this._dpr; }
    setSize() {} setClearColor() {} render() { this.info.render.calls = 1; }
    getContext() { return {}; } dispose() {} compile() {} setAnimationLoop() {}
  }
  THREE.WebGLRenderer = FakeRenderer;

  const realLoader = {
    setMeshoptDecoder() {},
    load(url, onLoad, onProgress, onError) {
      const rec = { url: String(url), at: NOW };
      REQUESTS.push(rec);
      IN_FLIGHT++;
      MAX_IN_FLIGHT = Math.max(MAX_IN_FLIGHT, IN_FLIGHT);
      const end = () => { IN_FLIGHT = Math.max(0, IN_FLIGHT - 1); };
      if (LOADER_MODE === 'fail') {
        vSetTimeout(() => { end(); try { onError && onError(new Error('simulated failure: ' + url)); } catch (e) { errors.push(e); } }, 80);
      } else if (LOADER_MODE === 'ok') {
        vSetTimeout(() => { end(); }, 80);
      }
      // hang：永不回调，交给超时兜底
    }
  };
  THREE.GLTFLoader = class { constructor() { return realLoader; } };

  // ---- 加载 main.js ----
  try { await import('../js/main.js'); } catch (e) {
    console.log(JSON.stringify({ fatal: 'import main: ' + (e && e.stack || e) }));
    process.exit(1);
  }
  const api = globalThis.__QY3D__;
  if (!api) {
    console.log(JSON.stringify({ fatal: 'boot failed: ' + String(byId('fatal-detail').textContent || '').slice(0, 300) }));
    process.exit(1);
  }

  function frame(ms) {
    NOW = Math.max(NOW, ms);
    const n = rafQueue.length;
    for (let i = 0; i < n; i++) {
      const cb = rafQueue.shift();
      try { cb(NOW); } catch (e) { errors.push(e); }
    }
  }
  const progressText = () => String(byId('load-progress').textContent || '').trim();
  const snapshot = (label) => {
    const st = api.getState();
    return {
      label,
      reqCount: REQUESTS.length,
      reqMB: +(REQUESTS.reduce((s, r) => s + bytesOf(r.url), 0) / 1048576).toFixed(2),
      urls: REQUESTS.map((r) => r.url),
      progressText: progressText(),
      loading: st.loading || null,
      heroTris: st.characterTriangles,
      npcReady: st.npcs ? st.npcs.filter((n) => n.ready).length : 0,
      maxInFlight: MAX_IN_FLIGHT,
      errors: errors.length
    };
  };

  // 让 Promise 链（props/npcs 的 .then）跑完再取快照
  const flushMicro = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

  // 首帧 + 1.2s 观察（此时还远没到超时）
  frame(16);
  advance(1200);
  frame(1216);
  for (let i = 0; i < 10; i++) frame(NOW + 16);
  await flushMicro();
  const early = snapshot('early');

  // 推进 90s：主角超时(20s)+兜底超时(8s)、调度 2 波超时(25s/50s)熔断、熔断后最后 1 件(75s)都落地
  for (let i = 0; i < 90; i++) { advance(1000); frame(NOW); }
  await flushMicro();
  // 再跑一帧，让 paintLoadProgress（250ms 节流）把最终文案写进 DOM
  advance(400); frame(NOW + 400); await flushMicro();
  const late = snapshot('late');

  console.log(JSON.stringify({ fatal: null, search: SEARCH, loaderMode: LOADER_MODE, early, late, errors: errors.map((e) => String(e && e.message || e)).slice(0, 5) }));
  process.exit(0);
}

/* ============================== 父进程：编排 + 断言 ============================== */
const VARIANTS = [
  { name: 'lite+touch（手机自动）', search: '?lite=1&touch=1', mode: 'hang' },
  { name: 'lite+touch 强制分件', search: '?lite=1&touch=1&npcparts=1', mode: 'hang' },
  { name: '默认桌面（写实武侠）', search: '', mode: 'hang' },
  { name: '默认桌面 · 失败兜底', search: '', mode: 'fail' },
  { name: '低模主角', search: '?hero=lowpoly', mode: 'hang' },
  { name: '关 NPC/道具', search: '?npc=0&props=0&lite=1&touch=1', mode: 'hang' }
];

function runChild(search, mode) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--one'], {
    env: { ...process.env, QY_SEARCH: search, QY_LOADER_MODE: mode },
    cwd: ROOT, encoding: 'utf8', timeout: 180000
  });
  const lines = String(r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{'));
  for (let i = lines.length - 1; i >= 0; i--) {
    try { return JSON.parse(lines[i]); } catch (e) { /* next */ }
  }
  return { fatal: 'child failed: ' + String(r.stderr || r.stdout || '').slice(-500) };
}

function staticChecks() {
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const main = readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const npcs = readFileSync(path.join(ROOT, 'js/npcs.js'), 'utf8');
  const out = [];
  const add = (ok, name, detail) => out.push({ ok: !!ok, name, detail: detail || '' });
  add(/id="load-progress"/.test(html), 'index.html 有首屏加载进度节点 #load-progress');
  add(/精简档/.test(html) && !/默认是 PC 键鼠；网址后加/.test(html), 'index.html 触屏/精简档说明与实际自动跳转一致（无「须加 ?touch=1」过期文案）');
  add(/默认是 PC 键鼠；网址后加/.test(html) === false, 'index.html 不再声称触屏必须手加 ?touch=1');
  add(/setLoadProgress|load-progress/.test(readFileSync(path.join(ROOT, 'js/hud.js'), 'utf8')), 'hud.js 提供加载进度绘制');
  add(/timeoutMs|withTimeout|makeLoadScheduler/.test(main), 'main.js 有 GLB 加载超时/兜底机制');
  add(/load\(\s*loader\s*\)/.test(npcs), 'npcs.js NpcManager.load 可注入调度 loader');
  add(/assets\/hero\.glb/.test(main) && !/if \(THREE\.GLTFLoader\) \{\s*makeLoader\(\)\.load\('assets\/hero\.glb'/.test(main), 'main.js 不再无条件预载将被替换的 hero.glb');
  return out;
}

function evaluate(results) {
  const PARTS_MOD = globalThis.PARTS_MOD;
  const checks = [];
  const add = (variant, ok, name, detail) => checks.push({ variant, ok: !!ok, name, detail: detail || '' });
  const get = (search, mode) => results.find((r) => r.search === search && r.loaderMode === (mode || 'hang'));
  const has = (r, re) => r.early.urls.concat(r.late.urls).some((u) => re.test(u));
  const earlyHas = (r, re) => r.early.urls.some((u) => re.test(u));

  // 1) 手机精简档：不碰 4K 分件；主角走分件衣身；不预载 hero.glb
  const lite = get('?lite=1&touch=1', 'hang');
  if (lite && !lite.fatal) {
    add('lite+touch', !has(lite, NPCPART_RE), '精简档不请求 assets/npc_parts/**（141MB 4K 分件）', 'reqMB=' + lite.early.reqMB);
    add('lite+touch', earlyHas(lite, /assets\/hero_parts\/hero_body\.glb/), '主角走 hero_parts/hero_body.glb', lite.early.urls.slice(0, 6).join(', '));
    add('lite+touch', !earlyHas(lite, /assets\/hero\.glb/), '精简档首屏不预载 hero.glb（省 0.77MB）', 'early urls=' + JSON.stringify(lite.early.urls));
    add('lite+touch', lite.early.maxInFlight <= 3, '精简档总并发 ≤3（主角 1 + 调度 2）', 'maxInFlight=' + lite.early.maxInFlight + '（首屏请求 ' + lite.early.reqCount + ' 个）');
    add('lite+touch', has(lite, /assets\/hero\.glb/), '主角超时后补载 hero.glb 兜底');
    add('lite+touch', /(回退|就绪|失败)/.test(lite.late.progressText), '超时后进度文案有结论', lite.late.progressText);
    add('lite+touch', lite.late.loading && /fallback|failed/.test(lite.late.loading.hero || ''), 'hero 加载态落到 fallback/failed', JSON.stringify(lite.late.loading));
    add('lite+touch', lite.errors.length === 0, '全程 0 异常', 'errors=' + JSON.stringify(lite.errors));
  } else { add('lite+touch', false, 'lite 变体可跑', lite && lite.fatal); }

  // 2) 强制分件仍可达
  const parts = get('?lite=1&touch=1&npcparts=1', 'hang');
  if (parts && !parts.fatal) {
    add('强制分件', parts.errors.length === 0, '强制分件变体 0 异常', 'errors=' + JSON.stringify(parts.errors));
    if (PARTS_MOD) {
      const auto = PARTS_MOD.parsePartsParams('?lite=1&touch=1');
      const forced = PARTS_MOD.parsePartsParams('?lite=1&touch=1&npcparts=1');
      add('强制分件', auto.mode === 'wholebody' && auto.enabled === false, '?lite=1&touch=1 自动回退整身（不载 141MB 分件）', 'mode=' + auto.mode);
      add('强制分件', forced.mode === 'parts' && forced.enabled === true, '?npcparts=1 仍可强制分件（功能可达）', 'mode=' + forced.mode);
    } else { add('强制分件', false, 'charparts.parsePartsParams 可导入', ''); }
  } else { add('强制分件', false, '强制分件变体可跑', parts && parts.fatal); }

  // 3) 默认桌面：不预载 hero.glb，超时后兜底
  const desk = get('', 'hang');
  if (desk && !desk.fatal) {
    add('默认桌面', !earlyHas(desk, /assets\/hero\.glb/), '桌面也不预载 hero.glb（改超时兜底）', 'early urls=' + JSON.stringify(desk.early.urls.slice(0, 8)));
    add('默认桌面', has(desk, /assets\/hero\.glb/), '桌面超时后补载 hero.glb');
    add('默认桌面', desk.early.maxInFlight <= 4, '桌面总并发 ≤4（主角 1 + 调度 3）', 'maxInFlight=' + desk.early.maxInFlight + '（首屏请求 ' + desk.early.reqCount + ' 个 / ' + desk.early.reqMB + 'MB）');
    add('默认桌面', /村人|道具|主角/.test(desk.early.progressText), '首屏有加载进度文案', desk.early.progressText);
  } else { add('默认桌面', false, '默认变体可跑', desk && desk.fatal); }

  // 4) 失败兜底：全部报错也不崩，进度有结论
  const deskFail = get('', 'fail');
  if (deskFail && !deskFail.fatal) {
    add('默认·失败', deskFail.errors.length === 0, '全部模型失败仍 0 异常', 'errors=' + JSON.stringify(deskFail.errors));
    add('默认·失败', /(失败|回退|就绪)/.test(deskFail.late.progressText), '失败后进度文案有结论', deskFail.late.progressText);
    add('默认·失败', deskFail.late.loading && deskFail.late.loading.hero === 'failed', 'hero 兜底也失败时标记 failed', JSON.stringify(deskFail.late.loading));
  } else { add('默认·失败', false, '失败变体可跑', deskFail && deskFail.fatal); }

  // 5) 低模主角：hero.glb 立即可用（回退路径不退化）
  const low = get('?hero=lowpoly', 'hang');
  if (low && !low.fatal) {
    add('低模主角', earlyHas(low, /assets\/hero\.glb/), '?hero=lowpoly 仍首屏加载 hero.glb（回退路径保留）');
  } else { add('低模主角', false, '低模变体可跑', low && low.fatal); }

  // 6) 关闭 NPC/道具：不请求
  const off = get('?npc=0&props=0&lite=1&touch=1', 'hang');
  if (off && !off.fatal) {
    add('关 NPC/道具', !has(off, /^assets\/npc_/) && !has(off, /^assets\/prop_/) && !has(off, /^assets\/town\//), '?npc=0&props=0 不请求 NPC/道具模型');
  } else { add('关 NPC/道具', false, '关闭变体可跑', off && off.fatal); }

  return checks;
}

async function main() {
  if (process.argv.includes('--one')) return runOne();
  // 直接验分件开关判定（假 loader 无法真解析 gltf，这条比走 loader 更准）
  try { globalThis.PARTS_MOD = await import('../js/charparts.js'); } catch (e) { globalThis.PARTS_MOD = null; }

  const onlyJson = process.argv.includes('--json');
  const results = [];
  for (const v of VARIANTS) {
    if (!onlyJson) console.log('→ 变体:', v.name, v.search, '(' + v.mode + ')');
    results.push({ ...v, ...runChild(v.search, v.mode) });
  }
  const checks = evaluate(results);
  const statics = staticChecks();
  const fails = checks.filter((c) => !c.ok).concat(statics.filter((c) => !c.ok));

  if (onlyJson) {
    console.log(JSON.stringify({ results, checks, statics, fails: fails.length }, null, 2));
    process.exit(fails.length ? 2 : 0);
  }
  // 汇总表：请求量/并发（这是「前后差异」的直接证据）
  console.log('\n=== 首屏请求汇总（假 loader：hang=永不回调，fail=80ms 后失败） ===');
  for (const r of results) {
    if (r.fatal) { console.log('  FAIL', r.name, r.fatal); continue; }
    console.log(`  ${r.name.padEnd(24)} 请求 ${String(r.early.reqCount).padStart(2)} 个 / ${String(r.early.reqMB).padStart(5)} MB  最大并发 ${r.early.maxInFlight}  首屏含hero.glb=${r.early.urls.includes('assets/hero.glb')}  进度=「${r.early.progressText}」`);
  }
  console.log('\n=== 断言 ===');
  for (const c of checks) console.log((c.ok ? '  PASS ' : '  FAIL ') + '[' + c.variant + '] ' + c.name + (c.ok ? '' : '  << ' + c.detail));
  console.log('\n=== 静态检查 ===');
  for (const c of statics) console.log((c.ok ? '  PASS ' : '  FAIL ') + c.name + (c.ok ? '' : '  << ' + c.detail));
  console.log('\n--- 失败:', fails.length, '/ 断言', checks.length, '+ 静态', statics.length);
  for (const e of results) if (e.errors && e.errors.length) console.log('  child errors[' + e.search + ']:', e.errors.join(' | ').slice(0, 300));
  process.exit(fails.length ? 2 : 0);
}

await main();
