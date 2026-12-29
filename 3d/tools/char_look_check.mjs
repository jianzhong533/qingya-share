/* 眼神/char_look 自检（Node 探针；无需浏览器 / WebGL）
 * 用法：node tools/char_look_check.mjs
 * 覆盖：
 *   [1] URL 参数解析（开关 / 校准参数）
 *   [2] 眨眼时间线（0.065 闭 + 0.035 停 + 0.085 睁；压扁/眼睑片/高光/泪线联动；3~6s 随机 + 连眨）
 *   [3] 锚点（新头 QY_HeroHead / 旧头 hero.model / 低模 character.head）与眼位世界坐标
 *   [4] 视线（相机在前 → 瞳孔向相机；在侧 → 符号；在后 → 仅微漂；上/下；不超过上限）
 *   [5] 开关与安全降级（?eyes=0 / ?blink=0 / ?gaze=0 / ?charLook=0 / 无场景 / 无头 / 低模 / 无 WebGL）
 *   [6] 跟随头骨运动（行走/转头时眼位锚点不脱离头）+ 数值有限性
 *   [7] 角色补光（?lights / LOOKS[look].char 系数；?lights=0 / ?charLight=0 关闭；?post=0 只关后处理）
 * 说明：不是实机渲染！只验证结构/数值/时间线/开关；观感（覆盖位置、肤色融合、高光亮度）需实机 8902 截图校准。
 */
import fs from 'node:fs';
import vm from 'node:vm';
const ROOT = '/data/user/0/com.deepseek.harness/files/DeepSeek/qingya3d';

let pass = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}
const near = (a, b, eps) => Math.abs(a - b) <= eps;

// ---------- 严格 2D canvas 桩：缺方法直接抛错，能抓纹理绘制 API 写错 ----------
function mkGrad() { return { addColorStop() {} }; }
function mkCtx(canvas) {
  const known = {
    canvas, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    globalAlpha: 1, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic',
    globalCompositeOperation: 'source-over', shadowBlur: 0, shadowColor: 'transparent',
    shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingEnabled: true,
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, ellipse() {},
    rect() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {}, fillRect() {}, strokeRect() {},
    clearRect() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, transform() {}, resetTransform() {},
    drawImage() {}, fillText() {}, strokeText() {}, setLineDash() {}, putImageData() {},
    getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(1, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }; },
    createLinearGradient: mkGrad, createRadialGradient: mkGrad, createPattern() { return {}; },
    measureText() { return { width: 10 }; }
  };
  return new Proxy(known, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'string' && k.startsWith('_')) return undefined;
      throw new Error('canvas 2d stub 缺少方法/属性: ' + String(k));
    }
  });
}
let canvasCount = 0;
const canvases = [];
function mkCanvasEl(tag) {
  const el = {
    tagName: String(tag || 'canvas').toUpperCase(), width: 300, height: 150,
    _ctx: null,
    getContext(k) {
      if (k !== '2d') return null;
      if (!this._ctx) this._ctx = mkCtx(this);
      return this._ctx;
    }
  };
  return el;
}
globalThis.window = globalThis; globalThis.self = globalThis;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node-char-look-check' }, configurable: true });
globalThis.document = {
  createElement(tag) {
    if (String(tag).toLowerCase() === 'canvas') { canvasCount++; const c = mkCanvasEl('canvas'); canvases.push(c); return c; }
    return { style: {}, addEventListener() {}, removeEventListener() {}, appendChild() {}, setAttribute() {} };
  },
  createElementNS(ns, tag) { return this.createElement(tag); }
};
globalThis.location = { search: '', hash: '', href: 'http://127.0.0.1:8902/' };
globalThis.performance = globalThis.performance || { now: () => Date.now() };

await import(ROOT + '/vendor/three.min.js');
const THREE = globalThis.THREE;
const CL = await import(ROOT + '/js/char_look.js');
const { CharLook, EYE_ANCHORS, parseLookParams, blinkAmountAt, blinkDuration } = CL;
const { CHAR_LOOK, LOOKS } = await import(ROOT + '/js/config.js');

const mk = (search) => { let s = search || ''; if (!/[?&]eyes=/.test(s) && !/[?&]charLook=/.test(s)) s += (s ? '&' : '?') + 'eyes=1'; return new CharLook({ scene: new THREE.Scene(), search: s, THREE }); };
/** 造一个与实机同姿态的假新头锚点：hero 在 (-6, 1.5, 4)、模型绕 Y 转 π/2（面朝 -Z）、头模型单位=0.297m */
function makeRig(cl, pos = [-6, 1.5, 4], scale = 0.297) {
  const rig = new THREE.Object3D(); rig.name = 'QY_HeroHead'; rig.matrixAutoUpdate = false;
  rig.matrix.makeTranslation(pos[0], pos[1], pos[2])
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  rig.matrixWorld.copy(rig.matrix);
  cl.scene.add(rig);
  return rig;
}
const tick = (cl, frames, dt, ctx) => { for (let i = 0; i < frames; i++) cl.update(dt, ctx); };

console.log('\n[1] URL 参数解析（默认 = 全开；可用 ?eyes/?blink/?gaze/... 关）');
{
  const d = parseLookParams('');
  ok('M63 默认：3D 眼层叠片关（原画眼睛保留）；补光/后处理开', d.master && !d.enabled && d.lights);
  ok('?eyes=1 → 显式开启 3D 眼层（眨眼/视线/泪线参数仍在）', (() => { const e1 = parseLookParams('?eyes=1'); return e1.enabled && e1.blink && e1.gaze && e1.tearOn; })());
  ok('默认眼部参数来自 config.CHAR_LOOK.eyes', near(d.irisOpacity, CHAR_LOOK.eyes.irisOpacity, 1e-9) && near(d.gazeShift, CHAR_LOOK.eyes.gazeShift, 1e-9) && near(d.highlight, CHAR_LOOK.eyes.highlight, 1e-9));
  const off = parseLookParams('?eyes=0');
  ok('?eyes=0 → 眼层关，但补光仍开', !off.enabled && off.lights);
  const b0 = parseLookParams('?eyes=1&blink=0&gaze=0&tear=0');
  ok('?blink=0 / ?gaze=0 / ?tear=0 → 各自关闭', !b0.blink && !b0.gaze && !b0.tearOn && b0.tear === 0 && b0.enabled);
  const c0 = parseLookParams('?charLook=0');
  ok('?charLook=0 → 全部关闭（含补光）', !c0.master && !c0.enabled && !c0.lights);
  const l0 = parseLookParams('?eyes=1&lights=0');
  ok('?lights=0 / ?charLight=0 → 补光关闭、眼层保留；?post=0 不关灯', !l0.lights && l0.enabled && parseLookParams('?post=0').lights === true && !parseLookParams('?charLight=0').lights);
  const c = parseLookParams('?eyeScale=1.2&eyeX=0.5&eyeY=-0.3&eyeZ=0.4&eyeSep=0.6&highlight=1.5&gazeShift=0.3&blinkMin=2&blinkMax=4');
  ok('校准参数透传（eyeScale/eyeX/Y/Z/eyeSep/highlight/gazeShift/blinkMin/Max）',
    near(c.eyeScale, 1.2, 1e-9) && near(c.eyeX, 0.5, 1e-9) && near(c.eyeY, -0.3, 1e-9) && near(c.eyeZ, 0.4, 1e-9) &&
    near(c.eyeSep, 0.6, 1e-9) && near(c.highlight, 1.5, 1e-9) && near(c.gazeShift, 0.3, 1e-9) && near(c.intervalMin, 2, 1e-9) && near(c.intervalMax, 4, 1e-9));
  const bad = parseLookParams('?eyeScale=abc&highlight=-5&eyeX=999');
  ok('非法值回落默认 / 夹紧', near(bad.eyeScale, 1, 1e-9) && bad.highlight === 0 && bad.eyeX === 20);
}

console.log('\n[2] 眨眼时间线（纯函数 + 状态机）');
{
  const C = CHAR_LOOK.eyes;
  ok('config 默认时间：闭 0.065s / 停 0.035s / 睁 0.085s', near(C.close, 0.065, 1e-9) && near(C.hold, 0.035, 1e-9) && near(C.open, 0.085, 1e-9));
  ok('t=0 → 0；t=close 中点 → (0,1)；t=close+hold 中 → 1；t=总时长 → 0',
    blinkAmountAt(0, 0.065, 0.035, 0.085) === 0 &&
    (() => { const v = blinkAmountAt(0.0325, 0.065, 0.035, 0.085); return v > 0.3 && v < 0.7; })() &&
    blinkAmountAt(0.08, 0.065, 0.035, 0.085) === 1 &&
    blinkAmountAt(blinkDuration(0.065, 0.035, 0.085), 0.065, 0.035, 0.085) === 0);
  ok('总时长 = 0.185s（≈0.12s 闭合 + 停留 + 缓睁）', near(blinkDuration(0.065, 0.035, 0.085), 0.185, 1e-9));

  const cl = mk('');
  const rig = makeRig(cl);
  const hero = { parts: { headRig: rig } };
  cl.update(0, { hero, camera: null });
  cl.forceBlink();
  const amts = []; const lidVis = []; const catchOp = []; const irisSy = [];
  for (let i = 0; i < 16; i++) {
    cl.update(1 / 60, { hero, camera: null });
    const s = cl.getState();
    amts.push(s.blink.amount);
    lidVis.push(cl.eyes[0].lid.visible);
    catchOp.push(cl.eyes[0].catch.material.opacity);
    irisSy.push(cl.eyes[0].iris.scale.y);
  }
  const peak = Math.max(...amts);
  const firstZeroAfter = amts.findIndex((a, i) => i > 6 && a === 0);
  ok('forceBlink：闭合量升到 1（峰值=1）', near(peak, 1, 0.02), '峰值 ' + peak.toFixed(3));
  ok('0.185s 内回到 0（10 帧 ≈0.167s 后 close，13 帧内完全睁开）', firstZeroAfter > 8 && firstZeroAfter <= 14, '在第 ' + (firstZeroAfter + 1) + ' 帧归零');
  ok('闭合时上眼睑片出现、睁眼时隐藏', lidVis.some(Boolean) && lidVis[amts.length - 1] === false);
  ok('闭合时高光衰减、虹膜纵向压扁（不破相/不露黑边）', catchOp[3] < catchOp[0] && irisSy[3] < irisSy[0] * 0.5 && irisSy[amts.length - 1] > irisSy[0] * 0.95, `catch ${catchOp[0].toFixed(2)}→${catchOp[3].toFixed(2)} irisSy ${irisSy[0].toFixed(4)}→${irisSy[3].toFixed(4)}→${irisSy[amts.length - 1].toFixed(4)}`);
  ok('闭合量曲线先升后降（单峰）', amts[0] < amts[2] && amts[2] <= 1 && amts[8] > amts[12]);

  // 自动眨眼：3~6s 随机；模拟 40s，统计间隔
  const cl2 = mk('');
  cl2.update(0, { hero, camera: null });
  let prev = 0, starts = [], lastAmt = 0, t = 0;
  for (let i = 0; i < 40 * 60; i++) {
    t += 1 / 60;
    cl2.update(1 / 60, { hero, camera: null });
    const a = cl2.getState().blink.amount;
    if (a > 0.05 && lastAmt <= 0.05) starts.push(+t.toFixed(2));
    lastAmt = a;
  }
  const gaps = starts.slice(1).map((v, i) => +(v - starts[i]).toFixed(2));
  ok('40s 内自动眨眼次数合理（约 6~14 次）', starts.length >= 6 && starts.length <= 14, '次数 ' + starts.length + ' 起点 ' + starts.slice(0, 6).join(','));
  ok('自动眨眼间隔落在 3~6s（连眨 gap 除外）+ 首眨 3~6s', starts[0] >= 3 && starts[0] <= 6.1 && gaps.every((g) => (g >= 3 && g <= 6.1) || Math.abs(g - (0.185 + CHAR_LOOK.eyes.doubleGap)) < 0.14), '间隔 ' + gaps.join(','));

  // ?blink=0
  const cl3 = mk('?blink=0');
  cl3.update(0, { hero, camera: null });
  cl3.forceBlink();
  tick(cl3, 20, 1 / 60, { hero, camera: null });
  ok('?blink=0：forceBlink 也不眨眼（amount=0、眼睑片隐藏）', cl3.getState().blink.amount === 0 && cl3.eyes[0].lid.visible === false);
}

console.log('\n[3] 锚点选择与眼位（新头 / 旧头 / 低模）');
{
  // 新头：rig 世界矩阵 = 平移 * 缩放 0.297（对应头模型单位）
  const cl = mk('');
  const rig = makeRig(cl);
  const hero = { parts: { headRig: rig } };
  cl.update(1 / 60, { hero, camera: null });
  let s = cl.getState();
  ok('新头：mode=newHead', s.mode === 'newHead');
  const A = EYE_ANCHORS.newHead;
  // 实机姿态：头模型 +X（前）→ 世界 -Z，+Y → 世界 +Y，+Z（角色右/观察者左）→ 世界 +X；单位 0.297m
  const expY = 1.5 + A.y * 0.297, expZ = 4 - A.x * 0.297;
  const expX0 = -6 + A.z * 0.297, expX1 = -6 - A.z * 0.297;
  ok('新头眼位 = QY_HeroHead 世界矩阵 × 头模型眼位（y/z 正确）', near(s.eyes[0].y, expY, 0.002) && near(s.eyes[0].z, expZ, 0.002), `y=${s.eyes[0].y} z=${s.eyes[0].z}`);
  // M62 回归：锚点必须落在原画虹膜中心（离线 z-buffer：y≈0.5205 / 脸表 x≈0.255），
  // 防止再次漂到上眼睑（M61 的 y=0.5285 即「第二只眼」根因）。
  ok('M62 锚点对齐原画虹膜：y≈0.5205（±0.0015）、x≈0.2555（±0.002）、|z|≈0.085（±0.002）',
    near(A.y, 0.5205, 0.0015) && near(A.x, 0.2555, 0.002) && near(Math.abs(A.z), 0.085, 0.002), `A=(${A.x},${A.y},${A.z})`);
  ok('M62 锚点已随 config.js 同步（EYE_ANCHORS.newHead ↔ CHAR_LOOK.eyes.anchors.newHead）', (() => {
    const C = (CHAR_LOOK.eyes && CHAR_LOOK.eyes.anchors && CHAR_LOOK.eyes.anchors.newHead) || {};
    return near(C.x, A.x, 1e-9) && near(C.y, A.y, 1e-9) && near(C.z, A.z, 1e-9) && near(C.radius, A.irisR, 1e-9);
  })());
  ok('新头双眼左右对称（±z → ±世界 X）', near(s.eyes[0].x, expX0, 0.003) && near(s.eyes[1].x, expX1, 0.003), `x=${s.eyes[0].x}/${s.eyes[1].x}`);
  ok('新头虹膜世界半径 ≈ irisR×0.297 ≈ 5.8mm（当前 hero 缩放 1.62 时 ≈5.0mm）', near(s.gaze.irisRWorld, A.irisR * 0.297, 0.0002), (s.gaze.irisRWorld * 1000).toFixed(2) + 'mm');
  ok('眼层可见：虹膜/高光/泪线可见（新头 slim：不再叠大眼白平面，避免斜看浮出第二只眼）', s.visible === true && cl.eyes[0].sclera.visible === false && cl.eyes[0].iris.visible && cl.eyes[0].catch.visible && cl.eyes[0].tear.visible);

  // 眼位参数：?eyeZ=1（向前 1cm）→ 世界向前移动 ~1cm；?eyeY=-0.5 → 下移 5mm；?eyeSep→间距增大
  const clA = mk('?eyeZ=1&eyeY=-0.5&eyeSep=1');
  clA.update(1 / 60, { hero, camera: null });
  const sA = clA.getState();
  ok('?eyeZ=1cm 向前（世界 -Z 约 1cm）', near(sA.eyes[0].z, s.eyes[0].z - 0.01, 0.0015), `${(sA.eyes[0].z - s.eyes[0].z).toFixed(4)}m`);
  ok('?eyeY=-0.5cm 下移（世界 -Y 约 5mm）', near(sA.eyes[0].y, s.eyes[0].y - 0.005, 0.0015), `${(sA.eyes[0].y - s.eyes[0].y).toFixed(4)}m`);
  ok('?eyeSep=1cm 双眼间距 +≈1cm', near(Math.abs(sA.eyes[1].x - sA.eyes[0].x), Math.abs(s.eyes[1].x - s.eyes[0].x) + 0.01, 0.003), `${(Math.abs(sA.eyes[1].x - sA.eyes[0].x)).toFixed(4)}m`);
  const clS = mk('?eyeScale=1.3');
  clS.update(1 / 60, { hero, camera: null });
  ok('?eyeScale=1.3 → 虹膜世界半径 ×1.3', near(clS.getState().gaze.irisRWorld, s.gaze.irisRWorld * 1.3, 0.0002));

  // 跟随头骨：给 rig 加旋转/平移（模拟转头/行走），眼位应随锚点矩阵变化
  const rot = new THREE.Matrix4().makeRotationY(0.5).setPosition(-5.5, 1.62, 3.8);
  // 注意：旋转 + 平移复合（setPosition 覆盖平移）
  rig.matrix.copy(rot).multiply(new THREE.Matrix4().makeScale(0.297, 0.297, 0.297));
  rig.matrixWorld.copy(rig.matrix);
  cl.update(1 / 60, { hero, camera: null });
  const s2 = cl.getState();
  const expW = new THREE.Vector3(A.x, A.y, A.z).applyMatrix4(rig.matrixWorld);
  ok('跟头骨旋转/移动：眼位随 QY_HeroHead 矩阵更新', near(s2.eyes[0].x, expW.x, 0.002) && near(s2.eyes[0].y, expW.y, 0.002) && near(s2.eyes[0].z, expW.z, 0.002));

  // 旧头：hero.model（raw 空间，scale 1.88 + y 旋转 π/2）
  const clOld = mk('?parts=0');
  const model = new THREE.Object3D(); model.matrixAutoUpdate = false;
  model.matrix.makeScale(1.88, 1.88, 1.88).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).setPosition(-6, 0.16, 4);
  model.matrixWorld.copy(model.matrix);
  const heroOld = { model, bones: { Head: {} }, parts: { status: 'disabled' } };
  clOld.update(1 / 60, { hero: heroOld, camera: null });
  const so = clOld.getState();
  const OA = EYE_ANCHORS.oldHead;
  const expO = new THREE.Vector3(OA.x, OA.y, OA.z).applyMatrix4(model.matrix);
  ok('旧头（?parts=0 / 新头回退）：mode=oldHead，锚点=hero.model raw 空间', so.mode === 'oldHead' && near(so.eyes[0].x, expO.x, 0.003) && near(so.eyes[0].y, expO.y, 0.003) && near(so.eyes[0].z, expO.z, 0.003), `eye=(${so.eyes[0].x},${so.eyes[0].y},${so.eyes[0].z})`);
  ok('旧头眼高 ≈ 1.70m（raw y=0.905×1.88）', near(so.eyes[0].y, 0.16 + OA.y * 1.88, 0.02), so.eyes[0].y.toFixed(3));

  // 低模：character.head
  const clLow = mk('?hero=lowpoly');
  const head = new THREE.Object3D(); head.matrixAutoUpdate = false;
  head.matrix.makeTranslation(-6, 0.8, 4); head.matrixWorld.copy(head.matrix);
  const heroLow = { head };
  clLow.update(1 / 60, { hero: heroLow, camera: null });
  const sl = clLow.getState();
  ok('低模：mode=lowpoly，眼位=character.head 局部（±0.05, 0.085, -0.1505）',
    sl.mode === 'lowpoly' && near(sl.eyes[0].x, -6 + 0.05, 0.002) && near(sl.eyes[0].y, 0.885, 0.002) && near(sl.eyes[0].z, 4 - 0.1505, 0.002));
  ok('低模：眼层可见、无异常', sl.visible === true && sl.errorCount === 0);
}

console.log('\n[4] 视线（相机位置 → 瞳孔/高光偏移；有界、平滑、可关）');
{
  const cl = mk('');
  const rig = makeRig(cl);
  const hero = { parts: { headRig: rig } };
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 100);
  cl.update(0, { hero, camera: cam });
  const e0 = cl.getState().eyes[0];
  const eyeW = new THREE.Vector3(e0.x, e0.y, e0.z);
  const irisR = cl.getState().gaze.irisRWorld;
  const maxW = cl.getState().gaze.maxWorld;

  // 相机在正前方（角色面朝 -Z，观察者在 z 更小处，看向角色）→ 瞳孔居中（仅微漂）
  cam.position.set(eyeW.x, eyeW.y, eyeW.z - 1.2); cam.updateMatrixWorld(true);
  tick(cl, 60, 1 / 60, { hero, camera: cam });
  let g = cl.getState().gaze;
  ok('相机在正前方：偏置收敛到 0（居中注视，仅微漂 ≤0.2R）', Math.hypot(g.x, g.y) < 0.22 * irisR, `|g|=${(Math.hypot(g.x, g.y) * 1000).toFixed(2)}mm / ${(irisR * 1000).toFixed(2)}mm`);

  // 角色面向 -Z；观察者在 -Z 看向 +Z，其右 = -X。相机在 +X = 观察者左侧 → 瞳孔向观察者左（世界 +X）偏移。
  // 贴片局部 +X = 观察者右（世界 -X），所以相机在 +X 侧时 gx 应为负。
  cam.position.set(eyeW.x + 1.2, eyeW.y, eyeW.z - 0.8); cam.updateMatrixWorld(true);
  tick(cl, 90, 1 / 60, { hero, camera: cam });
  g = cl.getState().gaze;
  const gPosX = g.x;
  ok('相机在 +X 侧（观察者左）：瞳孔向 +X 偏移（局部 -X，gx<0）且不越界', gPosX < -0.15 * irisR && Math.hypot(g.x, g.y) <= maxW * 1.25 + 1e-6, `gx=${(gPosX * 1000).toFixed(2)}mm`);
  cam.position.set(eyeW.x - 1.2, eyeW.y, eyeW.z - 0.8); cam.updateMatrixWorld(true);
  tick(cl, 120, 1 / 60, { hero, camera: cam });
  g = cl.getState().gaze;
  ok('相机在 -X 侧（观察者右）：偏移反向（gx>0，符号相反）', g.x > 0.15 * irisR && Math.sign(g.x) === -Math.sign(gPosX), `gx=${(g.x * 1000).toFixed(2)}mm`);
  ok('视线偏移不超过上限（0.30R≈1.5mm，含微漂 ≤1.25×）', Math.hypot(g.x, g.y) <= maxW * 1.25 + 1e-6, `|g|=${(Math.hypot(g.x, g.y) * 1000).toFixed(2)}mm ≤ ${(maxW * 1.25 * 1000).toFixed(2)}mm`);

  // 相机在上方 → 瞳孔向上 (+y)
  cam.position.set(eyeW.x, eyeW.y + 1.2, eyeW.z - 0.7); cam.updateMatrixWorld(true);
  tick(cl, 120, 1 / 60, { hero, camera: cam });
  g = cl.getState().gaze;
  ok('相机在上方：瞳孔向上偏移 (+y)', g.y > 0.1 * irisR, `gy=${(g.y * 1000).toFixed(2)}mm`);

  // 相机在背后 → 不做跟随（仅微漂 ≤0.2R）
  cam.position.set(eyeW.x, eyeW.y, eyeW.z + 1.5); cam.updateMatrixWorld(true);
  tick(cl, 120, 1 / 60, { hero, camera: cam });
  g = cl.getState().gaze;
  ok('相机在背后：不追视线（仅微漂 ≤0.2R）', Math.hypot(g.x, g.y) <= 0.2 * irisR + 1e-6, `|g|=${(Math.hypot(g.x, g.y) * 1000).toFixed(2)}mm`);

  // 平滑：一帧不会瞬移到位
  const cl2 = mk('');
  cl2.update(0, { hero, camera: cam }); // 背后
  cam.position.set(eyeW.x + 1.2, eyeW.y, eyeW.z - 0.8);
  cl2.update(1 / 60, { hero, camera: cam });
  const g1 = cl2.getState().gaze;
  ok('视线平滑（单帧位移 < 上限 35%）', Math.hypot(g1.x, g1.y) < maxW * 0.35, `1 帧后 |g|=${(Math.hypot(g1.x, g1.y) * 1000).toFixed(2)}mm`);

  // 高光随视线微动
  const cl3 = mk('');
  cl3.update(0, { hero, camera: cam }); tick(cl3, 90, 1 / 60, { hero, camera: cam });
  const catchPosA = cl3.eyes[0].catch.position.clone(); const eyeA = cl3.eyes[0]._pos.clone();
  ok('高光位置相对眼球有偏移（落在观察者左上）', (() => { const d = catchPosA.clone().sub(eyeA); return d.length() > 0.002 && d.length() < 0.012; })(), `|Δ|=${catchPosA.clone().sub(eyeA).length().toFixed(4)}m`);

  // ?gaze=0
  const cl4 = mk('?gaze=0');
  cl4.update(0, { hero, camera: cam }); tick(cl4, 60, 1 / 60, { hero, camera: cam });
  const g4 = cl4.getState().gaze;
  ok('?gaze=0：视线偏置恒为 0', g4.x === 0 && g4.y === 0);
}

console.log('\n[5] 开关 / 安全降级');
{
  // ?eyes=0：不建眼层 mesh，但补光可用
  const cl = mk('?eyes=0');
  ok('?eyes=0：不创建眼层 root / 不新增眼层 draw call', cl.root === null && cl.enabled === false);
  ok('?eyes=0：补光仍创建（?lights 默认开）', !!cl.lights && cl.lights.group.parent === cl.scene);
  cl.update(1 / 60, { hero: { parts: { headRig: null } }, camera: null });
  ok('?eyes=0：update 不报错', cl.getState().errorCount === 0);

  // ?charLook=0：全关
  const cl0 = mk('?charLook=0');
  ok('?charLook=0：眼层 / 补光都不创建', cl0.root === null && cl0.lights === null && cl0.getState().errorCount === 0);

  // 无 scene / 无 THREE：安全降级
  let threw = false; let clNo = null;
  try { clNo = new CharLook({ scene: null, search: '' }); clNo.update(1 / 60, { hero: null }); } catch (e) { threw = true; }
  ok('无 scene（无 WebGL 降级）：构造/update 不抛错', !threw && clNo && clNo.enabled === false);

  // 无头（hero=null / 只有 group）：不抛错、眼层隐藏
  const clH = mk('');
  const heroNoHead = { group: new THREE.Group() };
  let threw2 = false;
  try { tick(clH, 10, 1 / 60, { hero: heroNoHead, camera: null }); } catch (e) { threw2 = true; }
  ok('无头（hero 无 head/model/bones）：不抛错、眼层隐藏', !threw2 && clH.eyes.every((e) => !e.sclera.visible) && clH.getState().mode === null);

  // 无头但带灯光 → 灯光退回相机前方（不抛错）
  const clH2 = mk('');
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 50); cam.position.set(0, 1.7, 3);
  let threw3 = false;
  try { tick(clH2, 5, 1 / 60, { hero: heroNoHead, camera: cam }); } catch (e) { threw3 = true; console.log(e.message); }
  ok('无头 + 相机：补光退回相机前方、不抛错', !threw3 && clH2.lights.group.visible === true);

  // 关闭眼层后隐藏（切到 ?eyes 等价：直接改 enabled 模拟热关）
  clH.enabled = false; // 无 head 已在隐藏
  ok('低模缺 head 字段也不抛错', (() => { try { tick(clH, 3, 1 / 60, { hero: {}, camera: null }); return true; } catch (e) { return false; } })());
}

console.log('\n[6] 数值健壮性（长跑 600 帧 / 极端 dt / 贴图数量）');
{
  const cl = mk('');
  const rig = makeRig(cl, [0, 0, 0]);
  const hero = { parts: { headRig: rig } };
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 50); cam.position.set(0, 1.6, -1.5);
  let bad = false;
  for (let i = 0; i < 600; i++) {
    cl.update(i % 37 === 0 ? 0.1 : 1 / 60, { hero, camera: cam });
    const s = cl.getState();
    for (const e of s.eyes) if (![e.x, e.y, e.z].every(Number.isFinite)) bad = true;
    if (![s.gaze.x, s.gaze.y, s.blink.amount].every(Number.isFinite)) bad = true;
    if (cl.eyes.some((e) => e.lid.visible && !Number.isFinite(e.lid.position.y))) bad = true;
  }
  ok('600 帧（含 dt=0.1 大步长）：眼位/视线/眨眼/眼睑全部有限、无 NaN', !bad);
  const cBefore = canvasCount; const clT = mk('');
  const cDelta = canvasCount - cBefore;
  ok('单实例创建 5 张程序化贴图（sclera/iris/catch/tear/lid）', cDelta === 5 && clT.textures.texSclera && clT.textures.texIris && clT.textures.texCatch && clT.textures.texTear && clT.textures.texLid, 'canvas Δ=' + cDelta);
  ok('无运行期异常', cl.getState().errorCount === 0);
  ok('每帧只更新 2 眼 × 5 层（无额外对象泄漏）', cl.eyes.length === 2 && cl.root.children.length === 10);
}

console.log('\n[7] 角色补光（key/fill/rim；读取 LOOKS[look].char；?lights=0/?charLight=0 可关；?post=0 只关后处理）');
{
  const clW = mk('');
  const rig = makeRig(clW);
  const hero = { parts: { headRig: rig } };
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 50); cam.position.set(-6, 1.7, 2.0); cam.lookAt(-6, 1.5, 4); cam.updateMatrixWorld(true);
  clW.update(1 / 60, { hero, camera: cam, look: 'wuxia' });
  const lw = clW.getState().lights;
  ok('补光 3 盏（key/fill/rim）已加入场景', clW.lights.group.parent === clW.scene && clW.lights.group.children.length === 3 && lw);
  ok('wuxia 系数 → 强度（key=1.55×0.30, fill=1.10×0.12, rim=2.30×0.52）',
    near(lw.key, 1.55 * LOOKS.wuxia.char.key, 0.01) && near(lw.fill, 1.10 * LOOKS.wuxia.char.fill, 0.01) && near(lw.rim, 2.30 * LOOKS.wuxia.char.rim, 0.01), JSON.stringify(lw));
  clW.update(1 / 60, { hero, camera: cam, look: 'guoman' });
  const lg = clW.getState().lights;
  ok('guoman 系数更强（key/fill/rim 均 > wuxia）', lg.key > lw.key && lg.fill > lw.fill && lg.rim > lw.rim, JSON.stringify(lg));
  // 位置：key 在角色前上方（相机侧），rim 在角色后方（比 key 更远离相机）
  const camZ = cam.position.z, chestZ = 4;
  ok('key 位于角色前上方（相机侧，比角色更靠近相机）', lw.pos.key[2] < chestZ && lw.pos.key[1] > 1.5, `key z=${lw.pos.key[2]}`);
  ok('rim 位于角色背后上方（勾轮廓，不挡面光）', lw.pos.rim[2] > chestZ && lw.pos.rim[1] > 1.5, `rim z=${lw.pos.rim[2]}`);
  ok('?lights=0 不创建补光；?post=0 仍创建补光（后处理与补光解耦）', mk('?lights=0').lights === null && mk('?post=0').lights !== null);
}

console.log('\n--- char_look_check 汇总 ---');
console.log(`passed=${pass} failed=${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
