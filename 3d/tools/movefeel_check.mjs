/* ============================================================
 * 青崖问道 · 3D —— 移动手感 / 根位移 / 相机跟随 / W=走·Shift=跑 可复跑测量
 *
 * 用法：
 *   node tools/movefeel_check.mjs              # 全量测量 + 断言
 *   node tools/movefeel_check.mjs --no-assert  # 只打印数字
 *
 * 测什么（全部用真资产/真代码，不是渲染截图）：
 *   1. 真 hero_tripo.glb 的 idle/walk/run/jump/slash Hips.position 轨道：
 *      首尾位移、原生步速、旧「均值扣根位移」残余 vs 新「逐帧去根位移」残余。
 *   2. 真 TripoHero（真 GLB + 真 mixer/骨骼）+ 镜像 main.js 地面移动公式：
 *      W=walk(2.0m/s) / Shift=run(5.8m/s) 的选 clip、loopScale、循环内 Hips 相对 root 偏移、
 *      逐帧 Hips 世界位移（有无负向回退/回跳）、支撑脚水平滑移、起步到速、停步距离。
 *   3. 真 CameraRig（js/camera.js）+ 真地形：玩家-相机相对滞后、起步/停步相机追距、回弹。
 *   4. 方向切换延迟（速度方向 / 身体 yaw）。
 *   5. 动作过渡/回归（idle→W→Shift→停、W↔Shift 往返换 clip、跳/轻功、闪避、挥砍）+
 *      低模 character.js 的 walk/run blend 与步频同步（task-7：W=walk clip / Shift=run clip）。
 *
 * before = 旧参数/旧算法复现（task-5 前）：
 *   - 根位移：旧 _computeClipShifts 均值扣常量（raw - (clipMean - idleMeanX/0)）
 *   - 移动：PLAYER_TUNING 旧值 walkSpeed 3.5 / runSpeed 6.25 / accel 26 / decel 22 / turnRate 13
 *   - 选 clip/步频：旧 walk=speed/3.5(0.7..1.35)、run=speed/6.25(0.85..1.35)、run 阈值 3.8m/s
 *   - 相机：CAMERA_TUNING 旧值 followLambda 14 / targetLambda 16
 * after = 当前磁盘代码（config.js / tripohero.js / character.js / camera.js）。
 *
 * 说明：鼠标视角、触屏、真实碰撞、实际渲染观感不在本脚本范围（无浏览器）；数值只证明根位移/步频/
 * 移动曲线/相机跟随/动作映射的数学性质。实机观感仍需用户 8902 截图校准。
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const NO_ASSERT = process.argv.includes('--no-assert');

/* ---------------- Node 桩（参考 heroparts_check.mjs / hero_boot.mjs） ---------------- */
globalThis.window = globalThis;
globalThis.self = globalThis;
const mkEl = () => ({ style: {}, addEventListener() {}, removeEventListener() {}, appendChild() {}, setAttribute() {}, getContext() { return null; } });
globalThis.document = {
  createElement: () => mkEl(),
  createElementNS(ns, tag) {
    const im = mkEl(); im.tagName = tag; let s = '';
    Object.defineProperty(im, 'src', {
      get() { return s; },
      set(v) { s = v; for (const f of (im._l || []).slice()) { try { f.call(im, {}); } catch (e) { /* ignore */ } } },
      configurable: true
    });
    im.addEventListener = (t, f) => { (im._l = im._l || []).push(f); };
    return im;
  }
};
globalThis.location = { search: '?parts=0', hash: '', href: 'http://127.0.0.1:8902/' };
globalThis.performance = globalThis.performance || { now: () => Date.now() };
const origWarn = console.warn.bind(console);
console.warn = (...a) => { if (/Couldn't load texture|GLTFLoader/i.test(String(a[0] || ''))) return; origWarn(...a); };

await import(ROOT + '/vendor/three.min.js');
const THREE = globalThis.THREE;
vm.runInThisContext(fs.readFileSync(ROOT + '/vendor/GLTFLoader.js', 'utf8'));
const { MeshoptDecoder } = await import(ROOT + '/vendor/meshopt_decoder.module.js');
const { TripoHero } = await import(ROOT + '/js/tripohero.js');
const { Character } = await import(ROOT + '/js/character.js');
const { CameraRig } = await import(ROOT + '/js/camera.js');
const { heightAt } = await import(ROOT + '/js/terrain.js');
const { PLAYER_TUNING, CAMERA_TUNING, HERO_ANIM, COMBAT } = await import(ROOT + '/js/config.js');
const { approach, dampAngle, clamp } = await import(ROOT + '/js/utils.js');

const DT = 1 / 60;
const NEW_BODY = process.env.QY_BODY !== '0';
const S = NEW_BODY ? 1.62 : 1.88; // 模型缩放：raw → 米（新衣身按总高校准 1.62；旧 hero3 1.88）
const wrapAngle = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const f3 = (v) => (Math.abs(v) < 0.0005 ? '0.000' : v.toFixed(3));
const pct = (v) => (v * 100).toFixed(1) + '%';

/* ---------------- 真 GLB 加载 ---------------- */
// 2026-12-28 W0：默认测新衣身 `assets/hero_parts/hero_body.glb`（model.scale=1.62）；QY_BODY=0 时测旧 hero_tripo.glb（1.88）
const GLB = ROOT + (NEW_BODY ? '/assets/hero_parts/hero_body.glb' : '/assets/hero_tripo.glb');
const loader = new THREE.GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const buf = fs.readFileSync(GLB);
const gltf = await new Promise((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ROOT + '/assets/', res, rej));
const ANIMS = gltf.animations.slice();
const clipByName = {};
for (const c of ANIMS) clipByName[c.name] = c;

/** 读 Hips.position 轨道 → {times,xs,zs,n,dur} */
function getTrack(clip) {
  const tr = clip && clip.tracks ? clip.tracks.find((t) => /Hips\.position$/.test(t.name || '')) : null;
  if (!tr) return null;
  const n = Math.floor(tr.values.length / 3);
  const times = new Float32Array(n), xs = new Float32Array(n), zs = new Float32Array(n);
  for (let i = 0; i < n; i++) { times[i] = tr.times[i]; xs[i] = tr.values[i * 3]; zs[i] = tr.values[i * 3 + 2]; }
  return { times, xs, zs, n, dur: clip.duration || times[n - 1] || 1 };
}
const TRACK = {};
for (const c of ANIMS) TRACK[c.name] = getTrack(c);
function sampleTrack(tr, t) {
  const n = tr.n, dur = tr.dur || 0;
  let u = t;
  if (dur > 0) u = ((t % dur) + dur) % dur;
  if (u <= tr.times[0]) return { x: tr.xs[0], z: tr.zs[0] };
  if (u >= tr.times[n - 1]) return { x: tr.xs[n - 1], z: tr.zs[n - 1] };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.times[m] <= u) lo = m; else hi = m; }
  const k = (u - tr.times[lo]) / Math.max(1e-6, tr.times[hi] - tr.times[lo]);
  return { x: tr.xs[lo] + (tr.xs[hi] - tr.xs[lo]) * k, z: tr.zs[lo] + (tr.zs[hi] - tr.zs[lo]) * k };
}

/* ---------------- 旧算法复现（before） ---------------- */
const trackMean = (tr) => { let x = 0, z = 0; for (let i = 0; i < tr.n; i++) { x += tr.xs[i]; z += tr.zs[i]; } return { x: x / tr.n, z: z / tr.n }; };
const idleMean = trackMean(TRACK.idle);
const OLD_SHIFT = {};
for (const name of Object.keys(TRACK)) {
  const m = trackMean(TRACK[name]);
  OLD_SHIFT[name] = { x: m.x - idleMean.x, z: m.z - 0 }; // 旧代码：targetX=idle 均值、targetZ=0
}
const OLD_LOOP = {
  walk: (speed) => clamp(speed / 3.5, 0.7, 1.35),
  run: (speed) => clamp(speed / 6.25, 0.85, 1.35)
};
const OLD_MODE = (speed) => (speed > 3.8 ? 'run' : speed > 0.15 ? 'walk' : 'idle');
const NEW_LOCO = HERO_ANIM.locomotion;
const W_SPEED = PLAYER_TUNING.walkSpeed; // W 常速：应走 walk clip（task-7）
const R_SPEED = PLAYER_TUNING.runSpeed;  // Shift 疾跑：应走 run clip
const STRIDE = { walk: NEW_LOCO.walkStrideSpeed, run: NEW_LOCO.runStrideSpeed }; // 步幅匹配参考（支撑相）
// 由原始 clip 支撑脚实测的「支撑相根速」（脚离最低点 1.2cm 的支撑帧 Hips 前向速度中位，新衣身 @1.62；旧 hero3 @1.88）
const STANCE = NEW_BODY ? { walk: 1.13, run: 3.98 } : { walk: 1.15, run: 3.8 };

const T_LEGACY = { walkSpeed: 3.5, runSpeed: 6.25, accel: 26, decel: 22, turnRate: 13 };
const T_NEW = { walkSpeed: PLAYER_TUNING.walkSpeed, runSpeed: PLAYER_TUNING.runSpeed, accel: PLAYER_TUNING.accel, decel: PLAYER_TUNING.decel, turnRate: PLAYER_TUNING.turnRate };
const CAM_LEGACY = { followLambda: 14, targetLambda: 16 };

/* ---------------- 地面移动镜像（与 main.js simulate 地面分支逐行一致，仅去掉碰撞/气力） ---------------- */
// main.js: runWanted = inp.run && inp.mag>0.12 && stamina>1.5; targetSpeed=(run?runSpeed:walkSpeed)*mag;
//          tvx=inp.x*targetSpeed…; acc = inp.mag>0.02?accel:decel; vx=approach(vx,tvx,acc*dt);
//          moveWithCollision(x+vx*dt…); yaw=dampAngle(yaw, atan2(-inp.x,-inp.z), turnRate, dt)
function makePlayer(x, z, yaw = 0) { return { x, z, y: heightAt(x, z), yaw, vx: 0, vz: 0, animSpeed: 0 }; }
function stepGround(p, inp, dt, T) {
  const px = p.x, pz = p.z;
  const targetSpeed = (inp.run && inp.mag > 0.12 ? T.runSpeed : T.walkSpeed) * inp.mag;
  const tvx = inp.x * targetSpeed, tvz = inp.z * targetSpeed;
  const acc = inp.mag > 0.02 ? T.accel : T.decel;
  p.vx = approach(p.vx, tvx, acc * dt);
  p.vz = approach(p.vz, tvz, acc * dt);
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  if (inp.mag > 0.05) p.yaw = dampAngle(p.yaw, Math.atan2(-inp.x, -inp.z), T.turnRate, dt);
  p.y = heightAt(p.x, p.z);
  p.animSpeed = Math.hypot(p.x - px, p.z - pz) / dt;
  return Math.hypot(p.vx, p.vz);
}
const INP = {
  idle: { x: 0, z: 0, mag: 0, run: false },
  fwdWalk: { x: 0, z: -1, mag: 1, run: false },
  fwdRun: { x: 0, z: -1, mag: 1, run: true },
  rightRun: { x: 1, z: 0, mag: 1, run: true },
  rightWalk: { x: 1, z: 0, mag: 1, run: false },
  backRun: { x: 0, z: 1, mag: 1, run: true },
  backWalk: { x: 0, z: 1, mag: 1, run: false }
};

/* ---------------- 1. 原始 Hips 轨道表 ---------------- */
console.log(`\n================ 1. ${NEW_BODY ? 'hero_parts/hero_body.glb（新衣身）' : 'hero_tripo.glb（旧身回退）'} · Hips.position 轨道（raw 模型单位 ×${S}=m） ================`);
console.log('clip    dur(s)  keys  x首→x尾(raw)       前移(m)  原生步速(m/s)  mean(x,z)       旧残余max-min(m)');
const RAW = {};
for (const name of ['idle', 'walk', 'run', 'jump', 'slash']) {
  const tr = TRACK[name];
  if (!tr) continue;
  const m = trackMean(tr);
  const travel = Math.hypot(tr.xs[tr.n - 1] - tr.xs[0], tr.zs[tr.n - 1] - tr.zs[0]) * S;
  const nat = name === 'walk' || name === 'run' ? travel / tr.dur : 0;
  const sh = OLD_SHIFT[name];
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let i = 0; i < tr.n; i++) {
    const nx = (tr.xs[i] - sh.x) * S, nz = (tr.zs[i] - sh.z) * S;
    mnx = Math.min(mnx, nx); mxx = Math.max(mxx, nx); mnz = Math.min(mnz, nz); mxz = Math.max(mxz, nz);
  }
  RAW[name] = { travel, nat, mean: m, x0: tr.xs[0], x1: tr.xs[tr.n - 1], oldRange: Math.hypot(mxx - mnx, mxz - mnz) };
  console.log(
    name.padEnd(6),
    tr.dur.toFixed(3).padStart(6),
    String(tr.n).padStart(5),
    `${tr.xs[0].toFixed(3)}→${tr.xs[tr.n - 1].toFixed(3)}`.padEnd(17),
    (name === 'walk' || name === 'run' ? travel.toFixed(2) : '—').padStart(7),
    (nat ? nat.toFixed(2) : '—').padStart(12),
    `(${m.x.toFixed(3)},${m.z.toFixed(3)})`.padEnd(15),
    (name === 'walk' || name === 'run' || name === 'idle' ? RAW[name].oldRange.toFixed(2) : '—').padStart(14)
  );
}
console.log('说明：walk/run 的 Hips x 单调前移（真根位移，不是原地循环）；旧归一化扣「整段均值」→ 循环内来回扫。');
console.log('      idle 的 z 在 7~12s 漂到 0.158 raw（0.30m 横移，首尾回 -0.002），旧均值扣法让 idle 整体偏 -0.12m。');

/* ---------------- 2. 循环内 Hips 水平偏移（before 旧均值 vs after 逐帧去根位移） ---------------- */
console.log('\n================ 2. 循环内 Hips 相对 root 水平偏移（max-min）与进 clip 首帧偏移 ================');
const stat2 = {};
for (const [name, speed] of [['walk', W_SPEED], ['run', R_SPEED]]) {
  const tr = TRACK[name];
  const sh = OLD_SHIFT[name];
  const loop = OLD_LOOP[name](speed);
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let i = 0; i < tr.n; i++) {
    const nx = (tr.xs[i] - sh.x) * S, nz = (tr.zs[i] - sh.z) * S;
    mnx = Math.min(mnx, nx); mxx = Math.max(mxx, nx); mnz = Math.min(mnz, nz); mxz = Math.max(mxz, nz);
  }
  stat2[name] = {
    beforeRange: Math.hypot(mxx - mnx, mxz - mnz),
    beforeEntry: { x: (tr.xs[0] - sh.x) * S, z: (tr.zs[0] - sh.z) * S },
    beforeLoopScale: loop,
    beforeNatMismatch: Math.abs(speed - loop * RAW[name].nat)
  };
}
// after：真 TripoHero 跑稳态，量 Hips 水平相对 root 的偏移（减去 rest）
const scene = new THREE.Scene();
const hero = new TripoHero(scene, null, gltf);
const REST = hero._root.rest;
const REST_FWD_M = REST.x * S, REST_RIGHT_M = REST.z * S;
const ACT_NAT = { walk: hero._root.natural.walk || NEW_LOCO.walkRootSpeed, run: hero._root.natural.run || NEW_LOCO.runRootSpeed };
console.log(`TripoHero 实测 Hips 平均根速：walk ${ACT_NAT.walk.toFixed(3)} m/s，run ${ACT_NAT.run.toFixed(3)} m/s；步幅匹配参考（支撑相）walk ${STRIDE.walk} / run ${STRIDE.run} m/s（config.locomotion.*StrideSpeed）`);
console.log(`rest Hips = (${REST.x.toFixed(4)}, ${REST.z.toFixed(4)}) raw = 前 ${REST_FWD_M.toFixed(3)}m / 右 ${REST_RIGHT_M.toFixed(3)}m`);
console.log('clip  速度   旧: 循环偏移max-min / 进clip首帧偏移 / loopScale / 步幅失配   →  新: 循环偏移max-min / 进clip首帧偏移 / loopScale / 步幅失配');
const { vec } = {};
function sampleHero(p, heroState = null) {
  hero.group.position.set(p.x, p.y, p.z);
  hero.group.rotation.y = p.yaw;
  const st = Object.assign({ speed: p.animSpeed, airborne: false, vy: 0, attack: null, dodge: null, landT: 0, groundY: p.y, airHeight: 0 }, heroState || {});
  hero.update(DT, st);
  hero.group.updateMatrixWorld(true);
  const hw = new THREE.Vector3().setFromMatrixPosition(hero.bones.Hips.matrixWorld);
  const lf = new THREE.Vector3().setFromMatrixPosition(hero.bones.LeftFoot.matrixWorld);
  const rf = new THREE.Vector3().setFromMatrixPosition(hero.bones.RightFoot.matrixWorld);
  return { hw, lf, rf, mode: hero._mode, clip: hero.current ? hero.current.getClip().name : null, speed: hero.current ? hero.current.getEffectiveTimeScale() : 1, hips: hero.bones.Hips.position };
}
// 稳态采样：从 idle 起步到目标速度，取速度稳定段 2.4s（W=walk clip / Shift=run clip）
const NS = 2.4;
const STATIC = {};
for (const [name, speed, inp] of [['walk', W_SPEED, INP.fwdWalk], ['run', R_SPEED, INP.fwdRun]]) {
  // 先进 idle 0.4s
  const p = makePlayer(-10, 10, 0);
  for (let i = 0; i < 24; i++) { stepGround(p, INP.idle, DT, T_NEW); sampleHero(p); }
  // 起步：逐帧量 Hips 相对 root 偏移（进 clip 首帧不回跳）与模式/clip
  const startOff = [];
  for (let i = 0; i < 30; i++) {
    stepGround(p, inp, DT, T_NEW);
    const s = sampleHero(p);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const offF = ((s.hw.x - p.x) * fx + (s.hw.z - p.z) * fz) - REST_FWD_M;
    const offR = ((s.hw.x - p.x) * rx + (s.hw.z - p.z) * rz) - REST_RIGHT_M;
    startOff.push({ off: Math.hypot(offF, offR), mode: s.mode, clip: s.clip, sp: p.animSpeed });
  }
  // 稳态：记录 Hips 相对 root 偏移（前/右）与世界前向位移
  let mnF = 1e9, mxF = -1e9, mnR = 1e9, mxR = -1e9;
  let prevHipF = null, minD = 1e9, maxD = -1e9, neg = 0;
  const footRows = [];
  const clip = hero.current.getClip().name;
  const loopScale = hero.current.getEffectiveTimeScale();
  for (let i = 0; i < Math.round(NS / DT); i++) {
    stepGround(p, inp, DT, T_NEW);
    const s = sampleHero(p);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const offF = ((s.hw.x - p.x) * fx + (s.hw.z - p.z) * fz) - REST_FWD_M;
    const offR = ((s.hw.x - p.x) * rx + (s.hw.z - p.z) * rz) - REST_RIGHT_M;
    mnF = Math.min(mnF, offF); mxF = Math.max(mxF, offF);
    mnR = Math.min(mnR, offR); mxR = Math.max(mxR, offR);
    const hipF = -(s.hw.z);
    if (prevHipF != null) {
      const d = hipF - prevHipF;
      minD = Math.min(minD, d); maxD = Math.max(maxD, d);
      if (d < -0.002) neg++;
    }
    prevHipF = hipF;
    footRows.push({ lx: s.lf.x, ly: s.lf.y - p.y, lz: s.lf.z, rx_: s.rf.x, ry_: s.rf.y - p.y, rz_: s.rf.z });
  }
  // 脚步滑移：取脚最低点附近（离地 <1.5cm）为支撑相，量支撑脚水平世界速度
  const slipVals = [];
  for (const [kx, ky, kz] of [['lx', 'ly', 'lz'], ['rx_', 'ry_', 'rz_']]) {
    const ys = footRows.map((r) => r[ky]); const minY = Math.min(...ys);
    for (let i = 1; i < footRows.length; i++) {
      // 支撑相：脚离最低点 <8mm（世界）；量该帧支撑脚水平世界速度（越接近 0 越钉地）
      if (footRows[i][ky] < minY + 0.008 && footRows[i - 1][ky] < minY + 0.008) {
        slipVals.push(Math.hypot(footRows[i][kx] - footRows[i - 1][kx], footRows[i][kz] - footRows[i - 1][kz]) / DT);
      }
    }
  }
  slipVals.sort((a, b) => a - b);
  const slipN = slipVals.length;
  const slipMean = slipN ? slipVals.reduce((a, b) => a + b, 0) / slipN : NaN;
  const slipMedian = slipN ? slipVals[Math.floor(slipN / 2)] : NaN;
  const slipP25 = slipN ? slipVals[Math.floor(slipN * 0.25)] : NaN;
  const slipMax = slipN ? slipVals[slipN - 1] : NaN;
  // 起步段：进 clip 首帧/全程 Hips 相对 root 最大偏移（in-place 应≈0）
  const entryOff = startOff.length ? Math.max(...startOff.map((o) => o.off)) : 0;
  const startClips = startOff.slice(0, 6).map((o) => `${o.clip}@${o.sp.toFixed(1)}`).join('→');
  STATIC[name] = {
    beforeRange: stat2[name].beforeRange,
    beforeEntry: Math.hypot(stat2[name].beforeEntry.x, stat2[name].beforeEntry.z),
    beforeLoopScale: stat2[name].beforeLoopScale,
    beforeSlip: Math.abs(speed - stat2[name].beforeLoopScale * STANCE[name]),
    beforeMinD: null,
    afterRange: Math.hypot(mxF - mnF, mxR - mnR),
    afterRangeF: mxF - mnF, afterRangeR: mxR - mnR,
    afterEntry: entryOff,
    afterLoopScale: loopScale,
    afterStrideSpeed: loopScale * STRIDE[clip],
    afterSlip: Math.abs(speed - loopScale * STRIDE[clip]),
    afterFootSlipMean: slipMean,
    afterFootSlipMedian: slipMedian,
    afterFootSlipP25: slipP25,
    afterFootSlipMax: slipMax,
    footSlipN: slipN,
    afterMinD: minD, afterMaxD: maxD, afterNeg: neg,
    mode: hero._mode, clip, startClips,
    speed
  };
  const tag = name === 'walk' ? `W(${W_SPEED})` : `Shift(${R_SPEED})`;
  console.log(
    tag.padEnd(11), speed.toFixed(2).padStart(5),
    `旧 ${stat2[name].beforeRange.toFixed(2)}m / 进clip ${stat2[name].beforeEntry.x.toFixed(2)}m / ${stat2[name].beforeLoopScale.toFixed(2)}x(${name} clip) / 失配${stat2[name].beforeNatMismatch.toFixed(2)}`,
    '→',
    `新 ${STATIC[name].afterRange.toFixed(3)}m / 进clip ${STATIC[name].afterEntry.toFixed(3)}m / ${STATIC[name].afterLoopScale.toFixed(2)}x(${STATIC[name].clip} clip) / 失配${STATIC[name].afterSlip.toFixed(2)}`,
    `· 起步前几帧 clip: ${startClips}`
  );
}
console.log(`实测支撑脚滑移（新；脚离最低点<8mm 的支撑帧水平世界速度，中位/均值/峰，m/s）：`);
console.log(`  W(${W_SPEED})：中位 ${STATIC.walk.afterFootSlipMedian.toFixed(2)} / 均值 ${STATIC.walk.afterFootSlipMean.toFixed(2)} / 峰 ${STATIC.walk.afterFootSlipMax.toFixed(2)}（n=${STATIC.walk.footSlipN}）`);
console.log(`  Shift(${R_SPEED})：中位 ${STATIC.run.afterFootSlipMedian.toFixed(2)} / 均值 ${STATIC.run.afterFootSlipMean.toFixed(2)} / 峰 ${STATIC.run.afterFootSlipMax.toFixed(2)}（n=${STATIC.run.footSlipN}）`);
console.log(`旧算法支撑脚滑移（按支撑相速度估算，旧 loopScale=W ${stat2.walk.beforeLoopScale.toFixed(2)}x / Shift ${stat2.run.beforeLoopScale.toFixed(2)}x）：W |${W_SPEED}-${(stat2.walk.beforeLoopScale * STANCE.walk).toFixed(2)}|=${STATIC.walk.beforeSlip.toFixed(2)} m/s；Shift |${R_SPEED}-${(stat2.run.beforeLoopScale * STANCE.run).toFixed(2)}|=${STATIC.run.beforeSlip.toFixed(2)} m/s`);

/* ---------------- 逐帧世界位移/速度平滑（before 解析旧算法 vs after 真 TripoHero） ---------------- */
console.log('\n================ 3. 逐帧 Hips 世界位移 / 速度平滑（稳态，60Hz） ================');
console.log('case          旧: Δ前向 min/max(m)      负向帧  最大回跳(m)  速度抖动std(m/s)   │ 新: Δ前向 min/max(m)      负向帧  最大回跳(m)  速度抖动std(m/s)');
function legacySteadyWorld(name, speed, seconds = 2.4) {
  const tr = TRACK[name];
  const loop = OLD_LOOP[name](speed);
  const sh = OLD_SHIFT[name];
  const n = Math.round(seconds / DT);
  let prev = null; const deltas = [];
  for (let i = 0; i < n; i++) {
    const t = i * DT;
    const raw = sampleTrack(tr, t * loop);
    const fwd = speed * t + (raw.x - sh.x) * S;
    if (prev != null) deltas.push(fwd - prev);
    prev = fwd;
  }
  return summarizeDeltas(deltas);
}
function summarizeDeltas(deltas) {
  if (!deltas.length) return { min: 0, max: 0, neg: 0, back: 0, std: 0 };
  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const std = Math.sqrt(deltas.reduce((a, b) => a + (b - mean) ** 2, 0) / deltas.length);
  let min = 1e9, max = -1e9, neg = 0;
  for (const d of deltas) { min = Math.min(min, d); max = Math.max(max, d); if (d < -0.002) neg++; }
  return { min, max, neg, back: neg ? -min : 0, std, mean };
}
const SMOOTH = {};
for (const [name, speed, inp] of [['walk', W_SPEED, INP.fwdWalk], ['run', R_SPEED, INP.fwdRun]]) {
  // 旧算法在新速度下的循环周期 = clip.dur / 旧 loopScale；窗口至少覆盖一次旧回跳时刻
  const oldPeriod = TRACK[name].dur / OLD_LOOP[name](speed);
  const span = Math.max(2.4, oldPeriod * 1.08);
  const before = legacySteadyWorld(name, speed, span);
  // after：直接取上一节稳态帧的逐帧 Δ（重新跑一遍，保存 deltas）
  const p = makePlayer(-10, 10, 0);
  for (let i = 0; i < 24; i++) { stepGround(p, INP.idle, DT, T_NEW); sampleHero(p); }
  for (let i = 0; i < 30; i++) { stepGround(p, inp, DT, T_NEW); sampleHero(p); }
  let prev = null; const deltas = [];
  for (let i = 0; i < Math.round(span / DT); i++) {
    stepGround(p, inp, DT, T_NEW);
    const s = sampleHero(p);
    const hipF = -(s.hw.z);
    if (prev != null) deltas.push(hipF - prev);
    prev = hipF;
  }
  const after = summarizeDeltas(deltas);
  SMOOTH[name] = { before, after, span, oldPeriod };
  console.log(
    (name === 'walk' ? `W(${W_SPEED})` : `Shift(${R_SPEED})`).padEnd(12),
    `${before.min.toFixed(3)} / ${before.max.toFixed(3)}`.padEnd(23),
    String(before.neg).padStart(6),
    before.back.toFixed(3).padStart(11),
    before.std.toFixed(3).padStart(16),
    '  │',
    `${after.min.toFixed(3)} / ${after.max.toFixed(3)}`.padEnd(23),
    String(after.neg).padStart(6),
    after.back.toFixed(3).padStart(11),
    after.std.toFixed(3).padStart(16)
  );
}
console.log(`旧：稳态循环走到 clip 末尾时归一化瞬间回跳（W 旧 0.70x walk：每 ${SMOOTH.walk.oldPeriod.toFixed(2)}s 一次 ≈${SMOOTH.walk.before.min.toFixed(2)}m；Shift 旧 0.93x run：每 ${SMOOTH.run.oldPeriod.toFixed(2)}s 一次 ≈${SMOOTH.run.before.min.toFixed(2)}m，含该帧世界前进；相对 root 的回跳为 -2.89/-5.65m）→ 画面「前冲→回弹」。`);
console.log(`新：Hips 随 root 匀速前进，无负向帧、速度抖动 0；W 的 min Δ=${SMOOTH.walk.after.min.toFixed(3)}m=${W_SPEED.toFixed(1)}×dt，Shift 的 min Δ=${SMOOTH.run.after.min.toFixed(3)}m=${R_SPEED.toFixed(1)}×dt。`);

/* ---------------- 4. 移动物理：起步/停步/转向（before 旧参数 vs after 新参数） ---------------- */
console.log('\n================ 4. 地面移动：起步到速 / 停步 / 方向切换（60Hz，镜像 main.js 地面公式） ================');
function physicsProfile(T, label) {
  const out = {};
  // 起步（W 常速=walkSpeed；Shift=runSpeed；旧参数对照用 T_LEGACY 的 3.5/6.25）
  for (const [k, inp, target] of [['walk', INP.fwdWalk, T.walkSpeed], ['run', INP.fwdRun, T.runSpeed]]) {
    const p = makePlayer(-10, 10, 0);
    let f90 = -1, f98 = -1, t90 = -1, t98 = -1;
    for (let i = 0; i < 90; i++) {
      const s = stepGround(p, inp, DT, T);
      if (f90 < 0 && s >= 0.9 * target) { f90 = i + 1; t90 = f90 * DT; }
      if (f98 < 0 && s >= 0.98 * target) { f98 = i + 1; t98 = f98 * DT; if (f98 > 0) break; }
    }
    out['start_' + k] = { f90, f98, t90, t98, firstFrameDisp: 0 };
  }
  // 停步：先到稳态，松键；量松键后到 |v|≤0.05 的时间/位移
  for (const [k, inp, target] of [['walk', INP.fwdWalk, T.walkSpeed], ['run', INP.fwdRun, T.runSpeed]]) {
    const p = makePlayer(-10, 10, 0);
    for (let i = 0; i < 90; i++) stepGround(p, inp, DT, T);
    const x0 = p.x, z0 = p.z;
    let tStop = -1, fStop = -1;
    for (let i = 0; i < 120; i++) {
      const s = stepGround(p, INP.idle, DT, T);
      if (s <= 0.05) { fStop = i + 1; tStop = fStop * DT; break; }
    }
    out['stop_' + k] = { fStop, tStop, dist: Math.hypot(p.x - x0, p.z - z0) };
  }
  // 方向切换：稳态后 90° / 180°，量速度方向、身体 yaw 到目标 ±10° 的时间
  for (const [k, inp, target, targetHeading] of [['turn90', INP.rightRun, T.runSpeed, -Math.PI / 2], ['turn180', INP.backRun, T.runSpeed, Math.PI]]) {
    const p = makePlayer(-10, 10, 0);
    for (let i = 0; i < 90; i++) stepGround(p, INP.fwdRun, DT, T);
    const yaw0 = p.yaw;
    let fHead = -1, fYaw = -1, peakYawErr = 0, fStopV = -1;
    for (let i = 0; i < 90; i++) {
      const s = stepGround(p, inp, DT, T);
      const heading = Math.atan2(-p.vx, -p.vz);
      const eH = Math.abs(wrapAngle(heading - targetHeading));
      const eY = Math.abs(wrapAngle(p.yaw - targetHeading));
      if (fHead < 0 && eH <= 0.1745) fHead = i + 1;
      if (fYaw < 0 && eY <= 0.1745) fYaw = i + 1;
      if (fStopV < 0 && s <= 0.5) fStopV = i + 1;
      peakYawErr = Math.max(peakYawErr, Math.abs(wrapAngle(p.yaw - heading)));
      if (fHead > 0 && fYaw > 0) break;
    }
    out[k] = { fHead, tHead: fHead * DT, fYaw, tYaw: fYaw * DT, fZeroV: fStopV, peakYawErr };
  }
  return out;
}
const PHYS_BEFORE = physicsProfile(T_LEGACY);
const PHYS_AFTER = physicsProfile(T_NEW);
console.log(`旧参数 accel=${T_LEGACY.accel} decel=${T_LEGACY.decel} turnRate=${T_LEGACY.turnRate}（W ${T_LEGACY.walkSpeed}/Shift ${T_LEGACY.runSpeed}）   新参数 accel=${T_NEW.accel} decel=${T_NEW.decel} turnRate=${T_NEW.turnRate}（W ${T_NEW.walkSpeed}/Shift ${T_NEW.runSpeed}）`);
const rowPhys = (label, key, fmt) => console.log(label.padEnd(28) + fmt(PHYS_BEFORE[key]).padEnd(38) + '│ ' + fmt(PHYS_AFTER[key]));
rowPhys(`起步 W(旧${T_LEGACY.walkSpeed}/新${T_NEW.walkSpeed}) 90%/98%`, 'start_walk', (o) => `${o.f90}帧/${o.t90.toFixed(3)}s · ${o.f98}帧/${o.t98.toFixed(3)}s`);
rowPhys(`起步 Shift(旧${T_LEGACY.runSpeed}/新${T_NEW.runSpeed}) 90%/98%`, 'start_run', (o) => `${o.f90}帧/${o.t90.toFixed(3)}s · ${o.f98}帧/${o.t98.toFixed(3)}s`);
rowPhys('停步 W: 时间 / 滑行', 'stop_walk', (o) => `${o.fStop}帧/${o.tStop.toFixed(3)}s · ${o.dist.toFixed(2)}m`);
rowPhys('停步 Shift: 时间 / 滑行', 'stop_run', (o) => `${o.fStop}帧/${o.tStop.toFixed(3)}s · ${o.dist.toFixed(2)}m`);
rowPhys('90° 转向: 速度/yaw', 'turn90', (o) => `${o.fHead}帧/${o.tHead.toFixed(3)}s · ${o.fYaw}帧/${o.tYaw.toFixed(3)}s · 峰值错位${(o.peakYawErr * 57.3).toFixed(0)}°`);
rowPhys('180° 掉头: 速度/yaw', 'turn180', (o) => `${o.fHead}帧/${o.tHead.toFixed(3)}s · ${o.fYaw}帧/${o.tYaw.toFixed(3)}s · 速度过零${o.fZeroV}帧`);

/* ---------------- 5. 相机跟随（真 CameraRig，before 旧 λ vs after 新 λ） ---------------- */
console.log('\n================ 5. 相机相对玩家：稳态滞后 / 起步追距 / 停步回弹（真 CameraRig + 真地形） ================');
function cameraProfile(T, camCfg, label) {
  // 临时写入 CAMERA_TUNING（CameraRig 构造时读取；未构造前改）
  CAMERA_TUNING.followLambda = camCfg.followLambda;
  CAMERA_TUNING.targetLambda = camCfg.targetLambda;
  const cam = new THREE.PerspectiveCamera(CAMERA_TUNING.fov, 16 / 9, 0.1, 270);
  const rig = new CameraRig(cam, { cameraBlocked: () => false });
  const p = makePlayer(-10, 10, 0);
  rig.mode = 'follow';
  rig.yaw = 0;
  rig.pitch = CAMERA_TUNING.pitch;
  rig.dist = CAMERA_TUNING.dist;
  rig.snapBehind(p, 0);
  rig.update(DT, 0, p);
  let time = 0;
  const rec = [];
  function frame(inp) {
    stepGround(p, inp, DT, T);
    time += DT;
    rig.update(DT, time, p);
    rec.push({
      t: time, px: p.x, pz: p.z, py: p.y, speed: Math.hypot(p.vx, p.vz),
      camx: rig.camPos.x, camz: rig.camPos.z, camy: rig.camPos.y,
      desx: rig._followPos.x, desz: rig._followPos.z, desy: rig._followPos.y,
      lookz: rig.lookPos.z, lookdz: rig._followLook.z
    });
  }
  for (let i = 0; i < 30; i++) frame(INP.idle); // 0.5s 静止
  const tPress = time;
  for (let i = 0; i < 150; i++) frame(INP.fwdRun); // 2.5s 疾跑
  const tRelease = time;
  let fPlayerStop = -1, tPlayerStop = -1;
  for (let i = 0; i < 96; i++) {
    frame(INP.idle);
    if (fPlayerStop < 0 && rec[rec.length - 1].speed <= 0.05) { fPlayerStop = i + 1; tPlayerStop = time; }
  }
  // 稳态：松键前 0.5s
  const steady = rec.filter((r) => r.t >= tRelease - 0.5 && r.t <= tRelease);
  const avg = (arr, f) => arr.reduce((a, r) => a + f(r), 0) / Math.max(1, arr.length);
  const lagSteady = avg(steady, (r) => r.camz - r.desz); // 正 = 相机在理想位之后（落后）
  const lookLagSteady = avg(steady, (r) => r.lookz - r.lookdz);
  const latSteady = avg(steady, (r) => r.camx - r.desx);
  // 起步峰值滞后
  const startRec = rec.filter((r) => r.t >= tPress && r.t <= tRelease);
  const lagPeak = Math.max(...startRec.map((r) => r.camz - r.desz));
  // 起步后相机滞后达到稳态滞后 90% 的时间（越小越跟手）
  let fSettle = -1;
  for (let i = 0; i < rec.length; i++) {
    const r = rec[i];
    if (r.t < tPress) continue;
    if (r.camz - r.desz >= 0.9 * lagSteady) { fSettle = Math.round((r.t - tPress) / DT); break; }
  }
  // 停步：玩家停后相机继续前追的距离（回弹/贴背恢复），以及相机-玩家前向距离变化
  const finalRec = rec[rec.length - 1];
  const camAtPlayerStop = rec.find((r) => r.t >= tPlayerStop) || finalRec;
  const camExtraAfterStop = camAtPlayerStop.camz - finalRec.camz; // 相机在玩家停后继续前追（-z）的距离
  const camLeadZ = rec.find((r) => r.t >= tRelease).camz; // 松键瞬间相机位置
  const distBeforeStop = rec.filter((r) => r.t >= tRelease - 0.5 && r.t <= tRelease);
  const relDistSteady = avg(distBeforeStop, (r) => r.camz - r.pz);
  const relDistFinal = finalRec.camz - finalRec.pz;
  // 停步时相机相对理想位的过冲（应≈0，一阶指数无过冲）
  const overshoot = Math.max(0, ...rec.filter((r) => r.t >= tRelease).map((r) => r.desz - r.camz));
  // 相机速度/抖动：稳态逐帧位移标准差
  const cdelta = [];
  for (let i = 1; i < rec.length; i++) cdelta.push(Math.hypot(rec[i].camx - rec[i - 1].camx, rec[i].camz - rec[i - 1].camz));
  const steadyDeltas = cdelta.slice(Math.round((tRelease - 0.5) / DT), Math.round(tRelease / DT));
  const meanD = steadyDeltas.reduce((a, b) => a + b, 0) / Math.max(1, steadyDeltas.length);
  const camStd = Math.sqrt(steadyDeltas.reduce((a, b) => a + (b - meanD) ** 2, 0) / Math.max(1, steadyDeltas.length));
  // 转向 90°：相机水平滞后向量峰值、玩家 yaw 跟随
  const p2 = makePlayer(-10, 10, 0);
  const cam2 = new THREE.PerspectiveCamera(CAMERA_TUNING.fov, 16 / 9, 0.1, 270);
  const rig2 = new CameraRig(cam2, { cameraBlocked: () => false });
  rig2.mode = 'follow'; rig2.yaw = 0; rig2.pitch = CAMERA_TUNING.pitch; rig2.dist = CAMERA_TUNING.dist;
  rig2.snapBehind(p2, 0);
  let t2 = 0;
  for (let i = 0; i < 90; i++) { stepGround(p2, INP.fwdRun, DT, T); t2 += DT; rig2.update(DT, t2, p2); }
  let turnPeak = 0, turnSettleF = -1, yawSettleF = -1; const turnLags = [];
  for (let i = 0; i < 90; i++) {
    stepGround(p2, INP.rightRun, DT, T); t2 += DT; rig2.update(DT, t2, p2);
    const lag = Math.hypot(rig2.camPos.x - rig2._followPos.x, rig2.camPos.z - rig2._followPos.z);
    turnLags.push(lag);
    turnPeak = Math.max(turnPeak, lag);
    if (yawSettleF < 0 && Math.abs(wrapAngle(p2.yaw - (-Math.PI / 2))) <= 0.1745) yawSettleF = i + 1;
  }
  const turnFinalLag = turnLags.slice(-8).reduce((a, b) => a + b, 0) / 8;
  for (let i = 0; i < turnLags.length; i++) {
    if (turnLags[i] <= turnFinalLag * 1.1 + 0.02 && i > 6) { turnSettleF = i + 1; break; }
  }
  return {
    camCfg: { ...camCfg }, lagSteady, lookLagSteady, latSteady, lagPeak, fSettle, tSettle: fSettle * DT,
    camExtraAfterStop, relDistSteady, relDistFinal, distClose: relDistSteady - relDistFinal,
    overshoot, camStd, turnPeak, turnFinalLag, turnSettleF, turnSettleT: turnSettleF * DT, yawSettleF
  };
}
const CAM_NEW = { followLambda: CAMERA_TUNING.followLambda, targetLambda: CAMERA_TUNING.targetLambda };
const CAM_BEFORE = cameraProfile(T_LEGACY, CAM_LEGACY, 'before');
const CAM_AFTER = cameraProfile(T_NEW, CAM_NEW, 'after');
console.log(`旧 λ follow=${CAM_BEFORE.camCfg.followLambda} target=${CAM_BEFORE.camCfg.targetLambda}    新 λ follow=${CAM_AFTER.camCfg.followLambda} target=${CAM_AFTER.camCfg.targetLambda}`);
const cmpCam = (label, fn) => console.log(label.padEnd(30) + fn(CAM_BEFORE).padEnd(26) + '│ ' + fn(CAM_AFTER));
cmpCam('疾跑稳态相机滞后(沿前向)', (o) => `${o.lagSteady.toFixed(3)}m`);
cmpCam('疾跑稳态瞄准点滞后', (o) => `${o.lookLagSteady.toFixed(3)}m`);
cmpCam('起步峰值滞后', (o) => `${o.lagPeak.toFixed(3)}m`);
cmpCam('起步滞后达稳态90%', (o) => `${o.tSettle.toFixed(3)}s（${o.fSettle}帧）`);
cmpCam('松键后相机继续前追(回弹)', (o) => `${o.camExtraAfterStop.toFixed(3)}m`);
cmpCam('相机-玩家前向距离 跑→停', (o) => `${o.relDistSteady.toFixed(2)}→${o.relDistFinal.toFixed(2)}m（收 ${o.distClose.toFixed(2)}m）`);
cmpCam('停步过冲', (o) => `${o.overshoot.toFixed(3)}m`);
cmpCam('稳态相机帧位移抖动(std)', (o) => `${o.camStd.toFixed(4)}m/frame`);
cmpCam('90° 转向：峰值/稳态/收敛', (o) => `${o.turnPeak.toFixed(2)}m / ${o.turnFinalLag.toFixed(2)}m / ${o.turnSettleT.toFixed(2)}s（yaw ${o.yawSettleF}帧）`);

/* ---------------- 6. 过渡连续性 + 动作回归（真 TripoHero；idle→W→Shift→停→跳/轻功→落地→闪避→挥砍） ---------------- */
console.log('\n================ 6. 动作过渡/回归（真 TripoHero）：全程根偏移、回退帧、模式序列 ================');
function actionTour() {
  const p = makePlayer(-10, 10, 0);
  const recs = [];
  let time = 0;
  const log = (tag) => recs.push({ tag, ...cur, ...lastS });
  let cur = null, lastS = null;
  function frame(inp, st = null) {
    stepGround(p, inp, DT, T_NEW);
    time += DT;
    cur = { t: time, x: p.x, z: p.z, y: p.y, yaw: p.yaw, sp: p.animSpeed };
    lastS = sampleHero(p, st);
    lastS = { hw: lastS.hw, lf: lastS.lf, rf: lastS.rf, mode: lastS.mode, clip: lastS.clip };
    log('ground');
  }
  // idle 0.3s
  for (let i = 0; i < 18; i++) frame(INP.idle);
  // W 0.9s → Shift 0.9s → 松键 0.7s
  for (let i = 0; i < 54; i++) frame(INP.fwdWalk);
  for (let i = 0; i < 54; i++) frame(INP.fwdRun);
  for (let i = 0; i < 42; i++) frame(INP.idle);
  // 助跑 0.4s → 轻功（空中 0.9s，前向 6.7m/s, vy 5.6, g 11）→ 落地 0.4s
  for (let i = 0; i < 24; i++) frame(INP.fwdRun);
  {
    const qg = PLAYER_TUNING.qinggong;
    let vy = qg.v0, airT = 0, air = true;
    while (air) {
      // 与 main.js 空中分支同构：vy -= g*dt; y += vy*dt; 水平 airVx=dir*forward；落地 → landT=0.26
      vy -= qg.gravity * DT; p.y += vy * DT; airT += DT;
      const px = p.x, pz = p.z;
      p.x += 0 * DT; p.z += -qg.forward * DT;
      p.animSpeed = Math.hypot(p.x - px, p.z - pz) / DT;
      const gy = heightAt(p.x, p.z);
      const airH = Math.max(0, p.y - gy);
      if (p.y <= gy && vy <= 0) {
        p.y = gy; air = false; p.landT = 0.26; p.animSpeed = 0;
        frame(INP.idle, { airborne: false, vy: 0, airHeight: 0, landT: p.landT });
        break;
      }
      time += 0; // frame 内部会推进时间；这里直接复制 frame 的采样逻辑
      cur = { t: (time += DT), x: p.x, z: p.z, y: p.y, yaw: p.yaw, sp: p.animSpeed };
      const s = sampleHero(p, { airborne: true, vy, airHeight: airH, landT: 0 });
      lastS = { hw: s.hw, lf: s.lf, rf: s.rf, mode: s.mode, clip: s.clip };
      log('air');
      if (airT > 2.0) break;
    }
  }
  for (let i = 0; i < 26; i++) { p.landT = Math.max(0, 0.26 - i * DT); frame(INP.idle, { landT: p.landT }); }
  p.landT = 0;
  // 闪避（前闪，main 的 dodge 分支：speed=(dist/dur)*(1.3-0.6u)，yaw 不变，hero 用 run 片段）
  {
    const dur = PLAYER_TUNING.dodge.duration, dist = PLAYER_TUNING.dodge.distance;
    let dtAcc = 0;
    for (let i = 0; i < Math.ceil(dur / DT); i++) {
      dtAcc += DT;
      const u = clamp(dtAcc / dur);
      const sp = (dist / dur) * (1.3 - 0.6 * u);
      const px = p.x, pz = p.z;
      p.z -= sp * DT; // 前闪：沿当前朝向（yaw=0 → -z）
      p.y = heightAt(p.x, p.z);
      p.animSpeed = Math.hypot(p.x - px, p.z - pz) / DT;
      time += DT;
      cur = { t: time, x: p.x, z: p.z, y: p.y, yaw: p.yaw, sp: p.animSpeed };
      const s = sampleHero(p, { speed: 0, dodge: { t: Math.min(dtAcc, dur), dur } });
      lastS = { hw: s.hw, lf: s.lf, rf: s.rf, mode: s.mode, clip: s.clip };
      log('dodge');
    }
  }
  for (let i = 0; i < 24; i++) frame(INP.idle);
  // 挥砍（main 的 attack 分支：前摇→出招 lunge 曲线，位移沿 yaw；hero 用 slash）
  {
    const spec = COMBAT.moves.chop;
    const lungeStart = spec.windup * 0.55, lungeEnd = spec.activeEnd, lungeDur = Math.max(0.05, lungeEnd - lungeStart);
    let atk = 0, prevT = 0;
    for (let i = 0; i < Math.ceil(spec.duration / DT); i++) {
      prevT = atk; atk += DT;
      const p0 = clamp((prevT - lungeStart) / lungeDur), p1 = clamp((atk - lungeStart) / lungeDur);
      const moveDist = (p1 - p0) * spec.lunge;
      const px = p.x, pz = p.z;
      p.z -= moveDist;
      p.y = heightAt(p.x, p.z);
      p.animSpeed = Math.hypot(p.x - px, p.z - pz) / DT;
      time += DT;
      cur = { t: time, x: p.x, z: p.z, y: p.y, yaw: p.yaw, sp: p.animSpeed };
      const s = sampleHero(p, { speed: 0, attack: { move: 'chop', t: Math.min(atk, spec.duration) } });
      lastS = { hw: s.hw, lf: s.lf, rf: s.rf, mode: s.mode, clip: s.clip };
      log('chop');
    }
  }
  for (let i = 0; i < 24; i++) frame(INP.idle);
  // 统计
  let minF = 1e9, maxF = -1e9, minR = 1e9, maxR = -1e9;
  let neg = 0, minD = 1e9, backAt = null, prevF = null;
  let negChop = 0, minDChop = 1e9, backChop = null;
  const modes = [];
  for (const r of recs) {
    const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw), rx = Math.cos(r.yaw), rz = -Math.sin(r.yaw);
    const offF = ((r.hw.x - r.x) * fx + (r.hw.z - r.z) * fz) - REST_FWD_M;
    const offR = ((r.hw.x - r.x) * rx + (r.hw.z - r.z) * rz) - REST_RIGHT_M;
    minF = Math.min(minF, offF); maxF = Math.max(maxF, offF);
    minR = Math.min(minR, offR); maxR = Math.max(maxR, offR);
    const hipF = -(r.hw.z); // 全程 yaw≈0、沿 -z 前进
    if (prevF != null) {
      const d = hipF - prevF;
      if (r.tag === 'chop') {
        // 挥砍：slash clip 自身重心后收（旧/新一致保留），单独统计
        if (d < minDChop) { minDChop = d; backChop = r; }
        if (d < -0.02) negChop++;
      } else {
        if (d < minD) { minD = d; backAt = r; }
        if (d < -0.02) neg++;
      }
    }
    prevF = hipF;
    if (!modes.length || modes[modes.length - 1].mode !== r.mode) modes.push({ mode: r.mode, tag: r.tag, at: +r.t.toFixed(2), clip: r.clip });
  }
  return { minF, maxF, minR, maxR, neg, minD, backAt, negChop, minDChop, backChop, modes, recs };
}
const TOUR = actionTour();
console.log('模式序列：' + TOUR.modes.map((m) => `${m.mode}@${m.at}s(${m.clip})`).join(' → '));
console.log(`全程 Hips 相对 root 偏移：前向 ${f3(TOUR.minF)}..${f3(TOUR.maxF)}m（峰峰 ${(TOUR.maxF - TOUR.minF).toFixed(3)}m）  右向 ${f3(TOUR.minR)}..${f3(TOUR.maxR)}m`);
console.log(`移动/腾空/闪避 逐帧 Hips 世界前向位移最小 ${TOUR.minD.toFixed(3)}m（负向>2cm 帧 ${TOUR.neg}）`);
console.log(`挥砍段（slash clip 自身收势，保留旧行为）逐帧 Hips 前向最小 ${TOUR.minDChop.toFixed(3)}m（负向>2cm 帧 ${TOUR.negChop}，@${TOUR.backChop ? TOUR.backChop.t.toFixed(2) : '-'}s）`);

/* ---------------- 6b. W↔Shift 换 clip（walk↔run）与低模同步 ---------------- */
console.log('\n================ 6b. W↔Shift 往返换 clip（walk↔run）：延迟 / 逐帧回退 / 横跳；低模同步 ================');
function switchProfile() {
  const p = makePlayer(-10, 10, 0);
  const recs = [];
  let time = 0;
  const step = (inp, tag) => {
    stepGround(p, inp, DT, T_NEW);
    time += DT;
    const s = sampleHero(p);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const offF = ((s.hw.x - p.x) * fx + (s.hw.z - p.z) * fz) - REST_FWD_M;
    const offR = ((s.hw.x - p.x) * rx + (s.hw.z - p.z) * rz) - REST_RIGHT_M;
    recs.push({ tag, t: time, mode: s.mode, clip: s.clip, scale: s.speed, offF, offR, hipF: -(s.hw.z), sp: p.animSpeed });
  };
  for (let i = 0; i < 24; i++) step(INP.idle, 'idle');           // idle 0.4s
  const w0 = recs.length;
  for (let i = 0; i < 72; i++) step(INP.fwdWalk, 'W');            // W 1.2s（walk clip）
  const shiftAt = recs.length;
  for (let i = 0; i < 72; i++) step(INP.fwdRun, 'W→Shift');       // Shift 1.2s（run clip）
  const relAt = recs.length;
  for (let i = 0; i < 72; i++) step(INP.fwdWalk, 'Shift→W');      // 松 Shift（仍按 W）1.2s → 回 walk clip
  const wSteady = recs.slice(w0 + 12, shiftAt);
  const rSteady = recs.slice(shiftAt + 12, relAt);
  const w2Steady = recs.slice(relAt + 20);
  let neg = 0, minD = 1e9, prev = null;
  let maxOffJump = 0, minOff = 1e9, maxOff = -1e9, prevOff = null;
  for (const r of recs.slice(w0)) {
    if (prev != null) { const d = r.hipF - prev.hipF; minD = Math.min(minD, d); if (d < -0.02) neg++; }
    prev = r;
    const off = Math.hypot(r.offF, r.offR);
    minOff = Math.min(minOff, off); maxOff = Math.max(maxOff, off);
    if (prevOff != null) maxOffJump = Math.max(maxOffJump, Math.abs(off - prevOff));
    prevOff = off;
  }
  // 切 clip 延迟：Shift 按下后首帧 clip=run；松开 Shift 后首帧 clip=walk
  let fRun = -1, fWalk = -1;
  for (let i = shiftAt; i < relAt; i++) if (recs[i].clip === 'run') { fRun = i - shiftAt + 1; break; }
  for (let i = relAt; i < recs.length; i++) if (recs[i].clip === 'walk') { fWalk = i - relAt + 1; break; }
  const steadyClip = (arr) => arr.every((r) => r.clip === 'walk') ? 'walk' : arr.every((r) => r.clip === 'run') ? 'run' : 'mixed';
  const wLast = wSteady[wSteady.length - 1], rLast = rSteady[rSteady.length - 1];
  return {
    wClip: steadyClip(wSteady), rClip: steadyClip(rSteady), w2Clip: steadyClip(w2Steady),
    wModes: [...new Set(wSteady.map((r) => r.mode))], rModes: [...new Set(rSteady.map((r) => r.mode))],
    wLoopScale: wLast.scale, rLoopScale: rLast.scale, wSpeed: wLast.sp, rSpeed: rLast.sp,
    fRun, fWalk, tRun: fRun * DT, tWalk: fWalk * DT,
    neg, minD, maxOffJump, offRange: maxOff - minOff
  };
}
const SWITCH = switchProfile();
console.log(`W 稳态：clip=${SWITCH.wClip} mode=${SWITCH.wModes.join(',')} speed=${SWITCH.wSpeed.toFixed(2)}m/s loopScale=${SWITCH.wLoopScale.toFixed(2)}x`);
console.log(`Shift 稳态：clip=${SWITCH.rClip} mode=${SWITCH.rModes.join(',')} speed=${SWITCH.rSpeed.toFixed(2)}m/s loopScale=${SWITCH.rLoopScale.toFixed(2)}x；松 Shift 后回 clip=${SWITCH.w2Clip}`);
console.log(`换 clip 延迟：W→Shift ${SWITCH.fRun} 帧/${SWITCH.tRun.toFixed(3)}s；Shift→W ${SWITCH.fWalk} 帧/${SWITCH.tWalk.toFixed(3)}s（fade 配置 ${NEW_LOCO.fadeWalkRun}s/${NEW_LOCO.fadeRunWalk}s）`);
console.log(`切换全程：逐帧 Hips 前向位移最小 ${SWITCH.minD.toFixed(3)}m、>2cm 回退帧 ${SWITCH.neg}；Hips 相对 root 偏移峰峰 ${SWITCH.offRange.toFixed(3)}m、单帧最大跳变 ${SWITCH.maxOffJump.toFixed(3)}m`);

// 低模 character.js：W=走姿 / Shift=跑姿、步频贴 Tripo loopScale
const LOWPOLY = (() => {
  const ch = new Character(new THREE.Scene(), { shadow: null });
  const w = ch._baseTargets({ speed: W_SPEED });
  const r = ch._baseTargets({ speed: R_SPEED });
  ch.walkPhase = 0; ch.update(DT, { speed: W_SPEED }); const rateW = ch.walkPhase / DT;
  ch.walkPhase = 0; ch.update(DT, { speed: R_SPEED }); const rateR = ch.walkPhase / DT;
  return { wMove: w.moveAmt, wRun: w.runBlend, rMove: r.moveAmt, rRun: r.runBlend, stepsW: rateW / Math.PI, stepsR: rateR / Math.PI, rateW, rateR };
})();
// Tripo 步频：walk/run 都是 4 步/循环（见 README §1.1），乘当前 loopScale
const TRIPO_STEPS = {
  walk: (4 / TRACK.walk.dur) * STATIC.walk.afterLoopScale,
  run: (4 / TRACK.run.dur) * STATIC.run.afterLoopScale
};
console.log(`低模 character.js：W moveAmt=${LOWPOLY.wMove.toFixed(2)} runBlend=${LOWPOLY.wRun.toFixed(2)} 步频=${LOWPOLY.stepsW.toFixed(2)} 步/s（Tripo ${TRIPO_STEPS.walk.toFixed(2)}）；Shift moveAmt=${LOWPOLY.rMove.toFixed(2)} runBlend=${LOWPOLY.rRun.toFixed(2)} 步频=${LOWPOLY.stepsR.toFixed(2)} 步/s（Tripo ${TRIPO_STEPS.run.toFixed(2)}）`);

/* ---------------- 7. 断言 ---------------- */
let pass = 0; const fails = [];
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); } else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); } };
console.log('\n================ 7. 断言（阈值见 art/movefeel/README.md） ================');
ok('根位移：W(walk clip) 循环偏移 ≤0.02m', STATIC.walk.afterRange <= 0.02, `新 ${STATIC.walk.afterRange.toFixed(3)}m / 旧 ${STATIC.walk.beforeRange.toFixed(2)}m`);
ok('根位移：Shift(run clip) 循环偏移 ≤0.02m', STATIC.run.afterRange <= 0.02, `新 ${STATIC.run.afterRange.toFixed(3)}m / 旧 ${STATIC.run.beforeRange.toFixed(2)}m`);
ok('根位移：进 walk/run clip 首帧无回跳（≤0.02m）', STATIC.walk.afterEntry <= 0.02 && STATIC.run.afterEntry <= 0.02, `旧首帧 -${STATIC.walk.beforeEntry.toFixed(2)}m / -${STATIC.run.beforeEntry.toFixed(2)}m，新 ${STATIC.walk.afterEntry.toFixed(3)}m / ${STATIC.run.afterEntry.toFixed(3)}m`);
ok('世界位移：W 无负向帧', SMOOTH.walk.after.neg === 0, `min Δ=${SMOOTH.walk.after.min.toFixed(3)}m（旧 min=${SMOOTH.walk.before.min.toFixed(2)}m）`);
ok('世界位移：Shift 无负向帧', SMOOTH.run.after.neg === 0, `min Δ=${SMOOTH.run.after.min.toFixed(3)}m（旧 min=${SMOOTH.run.before.min.toFixed(2)}m）`);
ok('世界位移：Shift 最大回跳 ≤0.05m', SMOOTH.run.after.back <= 0.05, `新 ${SMOOTH.run.after.back.toFixed(3)}m / 旧 ${SMOOTH.run.before.back.toFixed(2)}m`);
ok(`W 常速(${W_SPEED}) mode=walk & clip=walk`, STATIC.walk.mode === 'walk' && STATIC.walk.clip === 'walk', `mode=${STATIC.walk.mode} clip=${STATIC.walk.clip} scale=${STATIC.walk.afterLoopScale.toFixed(2)}x`);
ok(`Shift(${R_SPEED}) mode=run & clip=run`, STATIC.run.mode === 'run' && STATIC.run.clip === 'run', `mode=${STATIC.run.mode} clip=${STATIC.run.clip} scale=${STATIC.run.afterLoopScale.toFixed(2)}x`);
ok('W=walk/Shift=run 是两套不同 clip', STATIC.walk.clip === 'walk' && STATIC.run.clip === 'run' && STATIC.walk.clip !== STATIC.run.clip, `W=${STATIC.walk.clip} / Shift=${STATIC.run.clip}`);
ok('loopScale：W∈[1.5,1.8]（walk 自然步速区间）', STATIC.walk.afterLoopScale >= 1.5 && STATIC.walk.afterLoopScale <= 1.8, `${STATIC.walk.afterLoopScale.toFixed(3)}x（walk ${STATIC.walk.afterStrideSpeed.toFixed(2)}m/s）`);
ok('loopScale：Shift∈[1.3,1.46]（run 自然步速区间）', STATIC.run.afterLoopScale >= 1.3 && STATIC.run.afterLoopScale <= 1.46, `${STATIC.run.afterLoopScale.toFixed(3)}x（run ${STATIC.run.afterStrideSpeed.toFixed(2)}m/s）`);
ok('步幅匹配：稳态失配 ≤0.10m/s', STATIC.walk.afterSlip <= 0.10 && STATIC.run.afterSlip <= 0.10, `W ${STATIC.walk.afterSlip.toFixed(2)} / Shift ${STATIC.run.afterSlip.toFixed(2)} m/s（旧 ${STATIC.walk.beforeSlip.toFixed(2)} / ${STATIC.run.beforeSlip.toFixed(2)}）`);
ok('支撑脚滑移中位 ≤1.0m/s（旧 ~1.2/2.3）', STATIC.walk.afterFootSlipMedian <= 1.0 && STATIC.run.afterFootSlipMedian <= 1.0, `W ${STATIC.walk.afterFootSlipMedian.toFixed(2)} / Shift ${STATIC.run.afterFootSlipMedian.toFixed(2)} m/s`);
ok('支撑脚滑移均值 ≤1.0m/s', STATIC.walk.afterFootSlipMean <= 1.0 && STATIC.run.afterFootSlipMean <= 1.0, `W ${STATIC.walk.afterFootSlipMean.toFixed(2)} / Shift ${STATIC.run.afterFootSlipMean.toFixed(2)} m/s`);
ok('起步 W/Shift 到 98% ≤0.13s', PHYS_AFTER.start_walk.t98 <= 0.13 && PHYS_AFTER.start_run.t98 <= 0.13, `W ${PHYS_AFTER.start_walk.f98}帧/${PHYS_AFTER.start_walk.t98.toFixed(3)}s、Shift ${PHYS_AFTER.start_run.f98}帧/${PHYS_AFTER.start_run.t98.toFixed(3)}s（旧 ${PHYS_BEFORE.start_walk.t98.toFixed(3)}s/${PHYS_BEFORE.start_run.t98.toFixed(3)}s）`);
ok('停步 W 滑行 ≤0.20m', PHYS_AFTER.stop_walk.dist <= 0.20, `${PHYS_AFTER.stop_walk.dist.toFixed(2)}m（旧 ${PHYS_BEFORE.stop_walk.dist.toFixed(2)}m）`);
ok('停步 Shift 滑行 ≤0.40m', PHYS_AFTER.stop_run.dist <= 0.40, `${PHYS_AFTER.stop_run.dist.toFixed(2)}m（旧 ${PHYS_BEFORE.stop_run.dist.toFixed(2)}m）`);
ok('90° 转向 ≤0.12s（速度&yaw）', PHYS_AFTER.turn90.tHead <= 0.12 && PHYS_AFTER.turn90.tYaw <= 0.12, `${PHYS_AFTER.turn90.tHead.toFixed(3)}s/${PHYS_AFTER.turn90.tYaw.toFixed(3)}s（旧 ${PHYS_BEFORE.turn90.tHead.toFixed(3)}s/${PHYS_BEFORE.turn90.tYaw.toFixed(3)}s）`);
ok('相机稳态滞后 ≤0.30m', CAM_AFTER.lagSteady <= 0.30, `${CAM_AFTER.lagSteady.toFixed(3)}m（旧 ${CAM_BEFORE.lagSteady.toFixed(3)}m）`);
ok('停步相机贴背恢复（距离收拢）≤0.28m', CAM_AFTER.distClose <= 0.28, `${CAM_AFTER.distClose.toFixed(3)}m（旧 ${CAM_BEFORE.distClose.toFixed(3)}m）`);
ok('相机无过冲', CAM_AFTER.overshoot <= 0.01, `${CAM_AFTER.overshoot.toFixed(3)}m`);
ok('相机跟踪不抖（std ≤0.005m/frame）', CAM_AFTER.camStd <= 0.005, `${CAM_AFTER.camStd.toFixed(4)}`);
ok('动作回归：全程根偏移峰峰 ≤0.35m', Math.max(TOUR.maxF - TOUR.minF, TOUR.maxR - TOUR.minR) <= 0.35, `前向峰峰 ${(TOUR.maxF - TOUR.minF).toFixed(3)}m / 右向 ${(TOUR.maxR - TOUR.minR).toFixed(3)}m`);
ok('动作回归：移动/腾空/闪避无 >2cm 逐帧回退', TOUR.neg === 0, `负向帧 ${TOUR.neg}，min Δ=${TOUR.minD.toFixed(3)}m`);
const wantModes = ['walk', 'run', 'jump', 'land', 'dodge', 'slash'];
const modesSeen = TOUR.modes.map((m) => m.mode);
ok('动作回归：走/跑/跳/落地/闪避/挥砍模式齐全', wantModes.every((m) => modesSeen.includes(m)), modesSeen.join('→'));
ok('W↔Shift：W 稳态全程 walk clip 且 mode=walk', SWITCH.wClip === 'walk' && SWITCH.wModes.length === 1 && SWITCH.wModes[0] === 'walk', `clip=${SWITCH.wClip} mode=${SWITCH.wModes.join(',')} scale=${SWITCH.wLoopScale.toFixed(2)}x`);
ok('W↔Shift：Shift 稳态全程 run clip、松 Shift 回 walk clip', SWITCH.rClip === 'run' && SWITCH.rModes.length === 1 && SWITCH.rModes[0] === 'run' && SWITCH.w2Clip === 'walk', `Shift clip=${SWITCH.rClip} mode=${SWITCH.rModes.join(',')} scale=${SWITCH.rLoopScale.toFixed(2)}x → 松 Shift ${SWITCH.w2Clip}`);
ok('W↔Shift：fade ≤0.14s 且切 clip 快（W→Shift ≤0.05s、Shift→W ≤0.10s）', NEW_LOCO.fadeWalkRun <= 0.14 && NEW_LOCO.fadeRunWalk <= 0.14 && SWITCH.tRun <= 0.05 && SWITCH.tWalk <= 0.10, `fade ${NEW_LOCO.fadeWalkRun}/${NEW_LOCO.fadeRunWalk}s；切 clip ${SWITCH.fRun}帧/${SWITCH.tRun.toFixed(3)}s、${SWITCH.fWalk}帧/${SWITCH.tWalk.toFixed(3)}s`);
ok('W↔Shift：切换无 >2cm 逐帧回退', SWITCH.neg === 0 && SWITCH.minD > -0.02, `负向>2cm 帧 ${SWITCH.neg}，min Δ=${SWITCH.minD.toFixed(3)}m`);
ok('W↔Shift：切换不闪（Hips 相对 root 偏移峰峰/单帧跳变 ≤0.02m）', SWITCH.offRange <= 0.02 && SWITCH.maxOffJump <= 0.02, `峰峰 ${SWITCH.offRange.toFixed(3)}m / 单帧跳变 ${SWITCH.maxOffJump.toFixed(3)}m`);
ok('低模：W=走姿(runBlend=0, moveAmt=1)、Shift=跑姿(runBlend=1)', LOWPOLY.wRun <= 0.01 && LOWPOLY.rRun >= 0.99 && LOWPOLY.wMove >= 0.99 && LOWPOLY.rMove >= 0.99, `W runBlend=${LOWPOLY.wRun.toFixed(2)} moveAmt=${LOWPOLY.wMove.toFixed(2)} / Shift runBlend=${LOWPOLY.rRun.toFixed(2)}`);
ok('低模：步频贴 Tripo loopScale（误差 ≤0.15 步/s）', Math.abs(LOWPOLY.stepsW - TRIPO_STEPS.walk) <= 0.15 && Math.abs(LOWPOLY.stepsR - TRIPO_STEPS.run) <= 0.15, `W ${LOWPOLY.stepsW.toFixed(2)} vs ${TRIPO_STEPS.walk.toFixed(2)}；Shift ${LOWPOLY.stepsR.toFixed(2)} vs ${TRIPO_STEPS.run.toFixed(2)} 步/s`);
console.log(`\n结果：${pass} passed, ${fails.length} failed`);
if (fails.length) { console.log('失败项：'); for (const f of fails) console.log('  ✗ ' + f); }
if (!NO_ASSERT) process.exit(fails.length ? 1 : 0);
