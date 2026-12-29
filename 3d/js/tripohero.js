/* ============================================================
 * 青崖问道 · 3D —— Tripo 手绘风主角（骨骼动画版）
 *   GLB 来自 Tripo 多视图生成 + 自动绑骨 + 动作重定向（Mixamo 骨架）：
 *   idle / walk / run / jump / slash。
 *   保持与 Character 相同的接口（group / update / setArmed / cancelDraw /
 *   attachSwordModel / dispose / triangles / drawKind）。
 *
 * 动作手感（2026-12 优化）：
 *   - 跳跃/轻功：jump 原片 2.23s 实为 5 次连续小跳；只取 0.42~1.04s 的一次
 *     起跳—滞空—触地，按实际滞空时间（v0/重力）映射；上升收腿、下落伸腿、
 *     触地压蹲。轻功（水平速度>1.2）叠加大前倾 + 双臂后掠 + 前向拉伸，与原地跳区分。
 *   - 挥剑·砍：slash 原片 6.6s，有效挥砍只在 1.30~3.36s；把 1.93(举剑蓄势)
 *     →2.09(落剑命中)→2.20(收势) 对齐 COMBAT 的 hitAt，0.36s 后 3.36s 回位；
 *     出招时 Hips 前送，收招残段快速回位，不再整段 2.2 倍速播废动作。
 *   - 挥剑·刺：slash 没有刺，改为 idle 底 + 程序化蓄势/前刺/回位（模型空间偏移），
 *     更短促前送、左脚踏地成弓步；同样对齐 hitAt。
 *   - 闪避：不再直接 1.9 倍速播 run；取 run 的一小段低姿跨步做底，叠加下压、
 *     前倾/后仰/侧倾、双臂后掠，侧闪/后闪时身体先保持原朝向滑步，结束后再转回。
 *   - 过渡：进入动作 0.05~0.07s 快切，收招回 idle 0.14~0.20s；jump→落地连续不重置。
 *   - 剑：挂剑后默认随手指方向；每帧做一次“剑尖不穿地”约束（有效挥砍段不触发），
 *     并让剑只在握剑（armed）时显示，与低模/收剑逻辑一致。
 *   - 头颈稳态（M62 头-颈-身装配修复）：常态动作（idle/walk/run）中把 Head 相对 Spine2 的旋转增量
 *     衰减到 45% 并限幅（yaw ±4° / pitch ±3.5° / roll ±5°），让新头件（脸+发+刚性颈）始终顺着肩线，
 *     不再因 idle 歪头/扭头/跑步甩头把颈从衣领里甩出缝；随呼吸/扭腰的整体摆动与程序化 `_rotBone`
 *     叠加、斜砍/跳/闪避原样保留。`?headStab=0` 关闭，`?headStab=1` 强制（`?parts=0` 旧整身默认不启用），
 *     `?headStabK/Yaw/Pitch/Roll` 可调。
 *   - 根位移归一（2026-12 修正「前后闪」）：hero_tripo.glb 的 walk/run 是**真根位移**——
 *     walk Hips x 0.021→1.560 raw（2.89m/2.333s=1.24m/s），run 0.565→3.570 raw（5.65m/1.267s=4.46m/s）。
 *     旧实现按整段均值扣常量：walk 残余 ±1.43m、run 残余 ±2.82m，每循环末归一化瞬间回跳 → 前后闪。
 *     现对循环/腾空动作**逐帧去根位移**（normalized = raw - (raw(t) - rest) = rest，Hips 水平恒在 rest），
 *     loopScale = 实际速度 / 支撑相步速（步幅匹配，支撑脚不滑）。
 *   - W=walk / Shift=run（task-7 动作分离）：按实际速度选 clip，阈值 runAbove≈2.8m/s：
 *     W 常速 2.0m/s → walk clip 1.74x（快走，约 2.98 步/s）；Shift 5.8m/s → run clip 1.38x（疾跑，约 4.36 步/s）。
 *     W↔Shift 换 clip 用 0.10s 快淡入淡出（≤0.14s），in-place 都对齐 rest，切换不横跳/不重回前后摆。
 *     一次性 slash 仍只扣均值（保留挥砍内重心/前送摆动），jump 去水平根位移（腾空由物理驱动）。
 *     过渡期按 action 权重混合各 clip 的偏移，in-place clip 在同一 rest 上，切换不横跳。
 * ============================================================ */

import { clamp, damp, lerp, smoothstep, easeOutCubic, easeInQuad, easeInOutCubic } from './utils.js';
import { HERO_ANIM, COMBAT, PLAYER_TUNING } from './config.js';
import { attachHeroParts } from './heroparts.js';

const TAU = Math.PI * 2;
const wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};

const BONE_NAMES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'
];
// 程序化叠加会用到的骨骼（顺序固定，便于扁平化插值）
const POSE_BONES = [
  'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'
];
const POSE_LEN = 6 + POSE_BONES.length * 3;
// 逐帧去根位移（in-place）的 clip：循环 locomotion（idle/walk/run）与腾空 jump；
// 其余（slash 等一次性动作）只扣整段均值，保留动作内部重心/前送摆动。
const IN_PLACE_CLIPS = new Set(['idle', 'walk', 'run', 'jump']);

// M62 头颈稳态（头-颈-身装配修复）：常态动作（idle/walk/run）中，把 Head 相对 Spine2（胸口）的旋转
// 衰减并限幅到很小范围。根因：idle 中 Head 相对胸口最大 yaw≈9.5° / pitch≈10° / roll≈14.7°，
// 而头件（脸+发+刚性颈）挂在 mixamorigHead、白领/颈桩留在衣身（Neck/Spine2 蒙皮）：头一歪一扭，
// 刚性的颈就在白领里甩出缝隙/露颈，3/4 侧脸像「头+颈」单独搁在白领上。限幅后头始终顺着肩线，
// 保留随呼吸/扭腰的整体摆动；斜砍/跳/闪避等程序化动作不受影响（_rotBone 叠加照旧、动作模式不启用）。
// ?headStab=0 关闭；?headStabK=0.45 / ?headStabYaw=4 / headStabPitch=3.5 / headStabRoll=5（度）可调。
const HEAD_STAB = {
  enabled: true,
  modes: new Set(['idle', 'walk', 'run']),
  k: 0.45,        // 相对转角保留比例
  yaw: 4.0,       // 上限（度）：相对 rest 的 Head-Spine2
  pitch: 3.5,
  roll: 5.0
};
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));

/** 把 { hips:{pos,rot}, bones:{name:[x,y,z]} } 压成定长通道数组（x 前、y 上、z 右，模型空间） */
function flattenPose(p) {
  const out = new Float32Array(POSE_LEN);
  if (!p) return out;
  if (p.hips) {
    const pos = p.hips.pos || [0, 0, 0];
    const rot = p.hips.rot || [0, 0, 0];
    for (let i = 0; i < 3; i++) { out[i] = pos[i] || 0; out[3 + i] = rot[i] || 0; }
  }
  if (p.bones) {
    for (let i = 0; i < POSE_BONES.length; i++) {
      const a = p.bones[POSE_BONES[i]];
      if (!a) continue;
      out[6 + i * 3] = a[0] || 0;
      out[6 + i * 3 + 1] = a[1] || 0;
      out[6 + i * 3 + 2] = a[2] || 0;
    }
  }
  return out;
}

const ZERO_FLAT = new Float32Array(POSE_LEN);
const THRUST_FLATS = {
  wind: flattenPose(HERO_ANIM.slash.thrust.wind),
  hit: flattenPose(HERO_ANIM.slash.thrust.hit),
  follow: flattenPose(HERO_ANIM.slash.thrust.follow)
};

/** 分段线性采样 knots（[[u, v], ...]） */
function sampleKnots(u, knots) {
  if (u <= knots[0][0]) return knots[0][1];
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i], b = knots[i + 1];
    if (u <= b[0]) {
      const k = (u - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return lerp(a[1], b[1], k);
    }
  }
  return knots[knots.length - 1][1];
}

export class TripoHero {
  constructor(scene, tex, gltf) {
    this.scene = scene;
    this.tex = tex;
    this.armed = false;
    this.drawKind = null;
    this.animTime = 0;
    this.swordGLB = null;
    this.swordPivot = null;
    this._swordBaseQuat = new THREE.Quaternion();

    this.group = new THREE.Group();
    this.group.name = 'QY_TripoHero';
    this.group.userData.hero = this; // 调试/自检入口（scene 里可按名字找到实例）
    this.scene.add(this.group);

    this.model = gltf.scene;
    // Tripo 输出：高 1.0m、面向 +X（左手在 -Z 侧）。缩到 1.88m，并转成面向 -Z（与游戏一致）。
    this.model.scale.setScalar(1.88);
    this.model.rotation.y = Math.PI / 2;
    this.group.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    for (const c of gltf.animations || []) this.clips[c.name] = c;
    this.actions = {};
    for (const name of Object.keys(this.clips)) {
      const a = this.mixer.clipAction(this.clips[name]);
      a.enabled = true;
      a.setEffectiveWeight(0);
      a.play();
      this.actions[name] = a;
    }
    for (const name of ['jump', 'slash', 'hurt', 'fall', 'turn']) {
      if (this.actions[name]) {
        this.actions[name].setLoop(THREE.LoopOnce, 1);
        this.actions[name].clampWhenFinished = true;
      }
    }

    // 骨骼索引（GLTFLoader 会把 mixamorig:Hips 清洗成 mixamorigHips）
    this.bones = {};
    this.model.traverse((o) => {
      const m = /^mixamorig:?(.+)$/.exec(o.name || '');
      if (m && BONE_NAMES.indexOf(m[1]) >= 0) this.bones[m[1]] = o;
    });

    // M62 头颈稳态：记录绑定姿态下 Spine2 / Head 的模型空间朝向（在任何动画/姿态写入之前），
    // 之后每帧把 Head 相对 Spine2 的旋转增量衰减+限幅（见 _stabilizeHead）。
    this._bindQuat = {};
    for (const n of ['Spine2', 'Head']) {
      if (this.bones[n]) this._bindQuat[n] = this._modelQuat(this.bones[n]);
    }
    this._headStab = { enabled: HEAD_STAB.enabled, k: HEAD_STAB.k, yaw: HEAD_STAB.yaw, pitch: HEAD_STAB.pitch, roll: HEAD_STAB.roll, force: false };
    try {
      const qs = new URLSearchParams((globalThis.location && globalThis.location.search) || '');
      const hs = qs.get('headStab');
      if (hs === '0') this._headStab.enabled = false;
      if (hs === '1') { this._headStab.enabled = true; this._headStab.force = true; }
      const numQ = (key, dflt, lo, hi) => { if (!qs.has(key)) return dflt; const v = Number(qs.get(key)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt; };
      this._headStab.k = numQ('headStabK', this._headStab.k, 0, 1);
      this._headStab.yaw = numQ('headStabYaw', this._headStab.yaw, 0, 30);
      this._headStab.pitch = numQ('headStabPitch', this._headStab.pitch, 0, 30);
      this._headStab.roll = numQ('headStabRoll', this._headStab.roll, 0, 30);
    } catch (e) { /* ignore */ }

    // M54 分部装配：在播放任何动画之前，记录 Head 骨绑定姿态相对 raw 模型空间（this.model 自身
    // 旋转/缩放之前）的矩阵；heroparts 用它反算“挂到 mixamorigHead 骨”的本地偏移，新头随 Head 骨动画。
    this._restHeadWorld = null;
    if (this.bones.Head) {
      try {
        this.model.updateMatrixWorld(true);
        this._restHeadWorld = new THREE.Matrix4().copy(this.model.matrixWorld).invert().multiply(this.bones.Head.matrixWorld);
      } catch (e) { this._restHeadWorld = null; }
    }

    // 2026-12-28 主角 W0：默认衣身 `hero_parts/hero_body.glb`（无头人台：衣身自身 0.9808 raw 高=颈桩→脚底，
    // Head 骨 rest raw y≈0.960）按总高校准缩放 1.62（衣身 1.589m + 头/发 → 总高≈1.87m 含发髻）；
    // 旧 `hero_tripo.glb`（?body=0 / ?parts=0，整身含头，Head raw y≈0.883）保持 1.88。
    // 按 Head 骨 rest y 自动判别（>0.93 = 无头人台新衣身），无需 main 额外传参。
    const restHeadY = this._restHeadWorld ? this._restHeadWorld.elements[13] : 0;
    this._modelBaseScale = restHeadY > 0.93 ? 1.62 : 1.88;
    this.model.scale.setScalar(this._modelBaseScale);

    // 根位移归一数据：in-place clip 的逐帧 Hips 水平轨迹（相对 rest）+ 一次性动作的均值偏移 + 实测原生步速
    this._root = this._computeRootData();

    // 运行期状态
    this.current = null;
    this._mode = '';
    this._lastPos = null;
    this._lastYaw = null;
    this._wasAir = false;
    this._wasDodge = false;
    this._airT = 0;
    this._airDur = 0.85;
    this._airKind = 'jump';
    this._dodgeInfo = null;
    this._yawOff = 0;
    this._modelSx = 1;
    this._modelSy = 1;
    this._modelSz = 1;
    this._attackRef = null;
    this._lastAttackT = 0;
    this._attackMove = 'chop';
    this._poseMix = new Float32Array(POSE_LEN);

    // mixer 原始输出缓存：three r149 的 PropertyMixer 有“结果没变就不写回属性”的脏检查，
    // 若我们直接改完骨骼后不还原，下一帧 mixer 会跳过写回，程序化偏移就会逐帧累加。
    // 因此每帧 update 前先把上一帧 mixer 的原始输出还原，再 mixer.update，最后保存新的原始输出。
    this._rawQuats = {};
    for (const name of POSE_BONES) {
      if (this.bones[name]) this._rawQuats[name] = new THREE.Quaternion();
    }
    this._rawHipsPos = new THREE.Vector3();
    this._rawHipsQuat = new THREE.Quaternion();

    this._buildShadow();

    // 材质：保持 Tripo 的 PBR 贴图；略微提高粗糙度，避免无环境贴图时发灰。
    this.triangles = 0;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.min(1, (m.roughness == null ? 0.7 : m.roughness) * 0.9 + 0.12);
          m.metalness = Math.min(m.metalness || 0, 0.35);
          m.needsUpdate = true;
        }
      }
      const g = o.geometry;
      this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    this.triangles = Math.round(this.triangles);

    this._initPose();

    // M54 主角分部装配（独立头 hero_head.glb 装到 hero3）：默认开启，?parts=0 回退旧头；
    // 异步加载、失败静默回退旧头（不抛错）；状态见 this.parts / window.__QY3D__.parts。
    try {
      attachHeroParts(this);
    } catch (e) {
      console.warn('[青崖3D] heroparts attach failed (keep old head)', e);
    }
  }

  /** 读取 clip 的 Hips.position 轨道（raw 模型单位；x 前、z 右） */
  _rootTrack(clip) {
    const tr = clip && clip.tracks ? clip.tracks.find((t) => /Hips\.position$/.test(t.name || '')) : null;
    if (!tr || !tr.values || !tr.values.length) return null;
    const n = Math.floor(tr.values.length / 3);
    const times = new Float32Array(n), xs = new Float32Array(n), zs = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      times[i] = tr.times ? tr.times[i] : i;
      xs[i] = tr.values[i * 3];
      zs[i] = tr.values[i * 3 + 2];
    }
    return { times, xs, zs, n, dur: clip.duration || times[n - 1] || 1 };
  }

  /**
   * 根位移归一数据：
   *   rest        = idle 首帧 Hips 水平位置（模型原点即身体中心；in-place clip 的水平基准）
   *   drift[name] = in-place clip 的逐帧累计根位移 raw(t) - rest；normalized = raw - drift = rest
   *   mean[name]  = 一次性动作整段均值 - rest（保留 clip 内摆动，只对齐中心）
   *   natural     = walk/run 原生地速（m/s，由 Hips x 首尾差/时长 × 模型缩放实测）
   */
  _computeRootData() {
    const tracks = {};
    for (const name of Object.keys(this.clips)) tracks[name] = this._rootTrack(this.clips[name]);
    const idleTr = tracks.idle;
    const rest = idleTr ? { x: idleTr.xs[0], z: idleTr.zs[0] } : { x: 0, z: 0 };
    const root = { rest, drift: {}, mean: {}, natural: {} };
    const modelScale = (this.model && this.model.scale && this.model.scale.x) || 1.88;
    for (const name of Object.keys(tracks)) {
      const tr = tracks[name];
      if (!tr) continue;
      if (IN_PLACE_CLIPS.has(name)) {
        const xs = new Float32Array(tr.n), zs = new Float32Array(tr.n);
        for (let i = 0; i < tr.n; i++) { xs[i] = tr.xs[i] - rest.x; zs[i] = tr.zs[i] - rest.z; }
        root.drift[name] = { times: tr.times, xs, zs, n: tr.n, dur: tr.dur, loop: name !== 'jump' };
        if (name === 'walk' || name === 'run') {
          const travel = Math.hypot(tr.xs[tr.n - 1] - tr.xs[0], tr.zs[tr.n - 1] - tr.zs[0]) * modelScale;
          if (travel > 0.2 && tr.dur > 0.1) root.natural[name] = travel / tr.dur;
        }
      } else {
        let mx = 0, mz = 0;
        for (let i = 0; i < tr.n; i++) { mx += tr.xs[i]; mz += tr.zs[i]; }
        mx /= tr.n; mz /= tr.n;
        root.mean[name] = { x: mx - rest.x, z: mz - rest.z };
      }
    }
    return root;
  }

  /** 在轨道上线性采样（drift 与 tracks 同结构；loop 动作按 clip 自身循环取模） */
  _sampleDrift(tr, t) {
    const n = tr.n;
    const dur = tr.dur || 0;
    let u = t;
    if (tr.loop && dur > 0) u = ((t % dur) + dur) % dur;
    else if (u < 0) u = 0;
    if (u <= tr.times[0]) return { x: tr.xs[0], z: tr.zs[0] };
    if (u >= tr.times[n - 1]) return { x: tr.xs[n - 1], z: tr.zs[n - 1] };
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tr.times[mid] <= u) lo = mid; else hi = mid; }
    const k = (u - tr.times[lo]) / Math.max(1e-6, tr.times[hi] - tr.times[lo]);
    return { x: lerp(tr.xs[lo], tr.xs[hi], k), z: lerp(tr.zs[lo], tr.zs[hi], k) };
  }

  _initPose() {
    this._mode = 'idle';
    this.current = null;
    this._lastPos = null;
    this._lastYaw = null;
    this._wasAir = false;
    this._wasDodge = false;
    this._dodgeInfo = null;
    this._yawOff = 0;
    this._modelSx = 1; this._modelSy = 1; this._modelSz = 1;
    this._attackRef = null;
    this._lastAttackT = 0;
    this._set('idle', { fade: 0.01, scale: 1, time: 0 });
    if (this.mixer) this.mixer.update(0);
    this._saveRaw();
    this._normalizeRoot();
    if (this.model) {
      this.model.rotation.y = Math.PI / 2;
      this.model.scale.setScalar(this._modelBaseScale || 1.88);
    }
  }

  _buildShadow() {
    if (!this.tex || !this.tex.shadow) { this.shadow = null; return; }
    const geo = new THREE.PlaneGeometry(1.7, 1.12);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex.shadow, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.name = 'hero-shadow';
    this.scene.add(m);
    this.shadow = m;
  }

  /** 切动作：淡出旧 action、淡入新 action；同 clip 重启不会再叠渐隐 */
  _set(name, o = {}) {
    const next = this.actions[name];
    if (!next) return false;
    const prev = this.current;
    const fade = o.fade == null ? 0.18 : o.fade;
    next.reset();
    next.time = o.time || 0;
    next.setEffectiveTimeScale(o.scale == null ? 1 : o.scale);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.fadeOut(fade);
      next.fadeIn(fade);
    } else {
      // 首帧 / 同一 action：直接满权重，避免第一帧停在 bind pose
      next.stopFading();
      next.setEffectiveWeight(1);
    }
    this.current = next;
    return true;
  }

  // ---------------- 模型空间骨骼工具 ----------------
  /** 骨骼父链在模型空间（this.model 为根，不含 model 自身旋转/缩放）的四元数 */
  _parentQuat(bone) {
    const chain = [];
    let p = bone.parent;
    while (p && p !== this.model) { chain.unshift(p); p = p.parent; }
    const q = new THREE.Quaternion();
    for (const n of chain) q.multiply(n.quaternion);
    return q;
  }

  /** 骨骼在模型空间（this.model 为根，不含 model 自身旋转/缩放）的四元数（含自身） */
  _modelQuat(bone) {
    const chain = [];
    let p = bone;
    while (p && p !== this.model) { chain.unshift(p); p = p.parent; }
    const q = new THREE.Quaternion();
    for (const n of chain) q.multiply(n.quaternion);
    return q;
  }

  /**
   * M62 头颈稳态：常态动作下把 Head 相对 Spine2 的旋转增量衰减到 k 并限幅（yaw/pitch/roll）。
   * 只改 Head 的局部四元数；Spine/Neck/Hips 与根位移不动，程序化 _rotBone('Head',…) 叠加照旧。
   * 调用时机：mixer.update 之后、_saveRaw 之后、overlay 之前（_rawQuats 里保存的是 mixer 原始值）。
   */
  _stabilizeHead() {
    const cfg = this._headStab;
    if (!cfg || !cfg.enabled) return;
    const head = this.bones.Head, sp = this.bones.Spine2;
    const bH = this._bindQuat && this._bindQuat.Head, bS = this._bindQuat && this._bindQuat.Spine2;
    if (!head || !sp || !bH || !bS) return;
    const dH = this._modelQuat(head).multiply(bH.clone().invert());
    const dS = this._modelQuat(sp).multiply(bS.clone().invert());
    const rel = dS.clone().invert().multiply(dH); // Head 相对胸口（rest 口径；与 hfix 诊断同口径）
    const e = new THREE.Euler().setFromQuaternion(rel, 'YXZ');
    const yaw = clampAbs(e.y * RAD2DEG * cfg.k, cfg.yaw) * DEG2RAD;
    const pitch = clampAbs(e.x * RAD2DEG * cfg.k, cfg.pitch) * DEG2RAD;
    const roll = clampAbs(e.z * RAD2DEG * cfg.k, cfg.roll) * DEG2RAD;
    const relNew = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    const qHnew = dS.multiply(relNew).multiply(bH);
    const pq = this._parentQuat(head);
    head.quaternion.copy(pq.invert().multiply(qHnew));
  }

  /** 在模型空间里绕 x/y/z 轴（XYZ 顺序）旋转骨骼；x 前、y 上、z 右 */
  _rotBone(name, ex, ey, ez) {
    const b = this.bones[name];
    if (!b || (!ex && !ey && !ez)) return;
    const pq = this._parentQuat(b);
    const qOff = new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez, 'XYZ'));
    const m = pq.clone().invert().multiply(qOff).multiply(pq);
    b.quaternion.premultiply(m);
  }

  /** 骨骼在模型空间的位置（沿父链累加，scale 视为 1） */
  _modelPos(bone) {
    const chain = [];
    let p = bone;
    while (p && p !== this.model) { chain.unshift(p); p = p.parent; }
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (const n of chain) {
      v.add(n.position.clone().applyQuaternion(q));
      q.multiply(n.quaternion);
    }
    return v;
  }

  /** 保存 mixer 原始输出（程序化叠加之前） */
  _saveRaw() {
    const h = this.bones.Hips;
    if (h) { this._rawHipsPos.copy(h.position); this._rawHipsQuat.copy(h.quaternion); }
    for (const name in this._rawQuats) {
      const b = this.bones[name];
      if (b) this._rawQuats[name].copy(b.quaternion);
    }
  }

  /** 还原上一帧 mixer 原始输出，避免偏移累加 / 脏检查跳过写回 */
  _restoreRaw() {
    const h = this.bones.Hips;
    if (h) { h.position.copy(this._rawHipsPos); h.quaternion.copy(this._rawHipsQuat); }
    for (const name in this._rawQuats) {
      const b = this.bones[name];
      if (b) b.quaternion.copy(this._rawQuats[name]);
    }
  }

  /**
   * 按 action 权重扣掉根位移：in-place clip 逐帧扣（Hips 水平恒在 rest），
   * 一次性动作扣均值；fade 过渡期按权重混合，in-place clip 都对齐 rest，切换不横跳。
   */
  _normalizeRoot() {
    const hips = this.bones.Hips;
    if (!hips) return;
    let ox = 0, oz = 0, ws = 0;
    for (const name in this.actions) {
      const a = this.actions[name];
      const w = a.getEffectiveWeight ? a.getEffectiveWeight() : 0;
      if (w <= 1e-4) continue;
      ws += w;
      const dr = this._root.drift[name];
      if (dr) {
        const s = this._sampleDrift(dr, a.time || 0);
        ox += w * s.x; oz += w * s.z;
      } else {
        const s = this._root.mean[name];
        if (s) { ox += w * s.x; oz += w * s.z; }
      }
    }
    if (ws > 1e-4) {
      hips.position.x -= ox / ws;
      hips.position.z -= oz / ws;
    }
  }

  _applyFlat(f) {
    const hips = this.bones.Hips;
    if (hips) {
      hips.position.x += f[0];
      hips.position.y += f[1];
      hips.position.z += f[2];
    }
    this._rotBone('Hips', f[3], f[4], f[5]);
    for (let i = 0; i < POSE_BONES.length; i++) {
      const k = 6 + i * 3;
      if (f[k] || f[k + 1] || f[k + 2]) this._rotBone(POSE_BONES[i], f[k], f[k + 1], f[k + 2]);
    }
  }

  _applyBlend(a, b, k) {
    const mix = this._poseMix;
    for (let i = 0; i < POSE_LEN; i++) mix[i] = a[i] + (b[i] - a[i]) * k;
    this._applyFlat(mix);
  }

  // ---------------- 动作曲线 ----------------
  _hitAt(spec) {
    return spec.windup + (spec.activeEnd - spec.windup) * 0.42;
  }

  /** 砍：attack 时间 → slash clip 时间（1.30s 起势 / 1.93s 举剑 / 2.09s 落剑 / 2.20s 收势 / 3.36s 回位） */
  _chopClipTime(t, spec) {
    const c = HERO_ANIM.slash.chopClip;
    const hitAt = this._hitAt(spec);
    const dur = spec.duration;
    if (t <= spec.windup) {
      return lerp(c.start, c.windup, easeOutCubic(clamp(t / Math.max(1e-3, spec.windup))));
    }
    if (t <= hitAt) {
      return lerp(c.windup, c.hit, easeInQuad(clamp((t - spec.windup) / Math.max(1e-3, hitAt - spec.windup))));
    }
    if (t <= spec.activeEnd) {
      return lerp(c.hit, c.activeEnd, clamp((t - hitAt) / Math.max(1e-3, spec.activeEnd - hitAt)));
    }
    return lerp(c.activeEnd, c.recover, easeInOutCubic(clamp((t - spec.activeEnd) / Math.max(1e-3, dur - spec.activeEnd))));
  }

  _chopClipRate(t, spec) {
    const h = 0.004;
    const a = Math.max(0, t - h), b = Math.min(spec.duration, t + h);
    return clamp((this._chopClipTime(b, spec) - this._chopClipTime(a, spec)) / Math.max(1e-4, b - a), 0.2, 7);
  }

  _chopOverlay(t, spec) {
    const hitAt = this._hitAt(spec);
    const L = HERO_ANIM.slash.chopLunge;
    let s;
    if (t <= hitAt) s = L * smoothstep(0, hitAt, t);
    else s = L * (1 - smoothstep(spec.activeEnd, spec.duration, t));
    const hips = this.bones.Hips;
    if (hips) {
      hips.position.x += s;
      hips.position.y -= s * 0.22;
    }
    this._rotBone('Hips', 0, 0, -s * 0.55);
  }

  /** 刺：在 idle 底上叠加 蓄势 → 前刺 → 送尽 → 回位（对齐 windup / hitAt / activeEnd） */
  _thrustOverlay(t, spec) {
    const hitAt = this._hitAt(spec);
    const P = HERO_ANIM.slash.thrust;
    const windT = Math.max(0.06, spec.windup * P.windAt);
    const holdEnd = Math.min(spec.duration - 0.05, spec.activeEnd + P.hold);
    if (t < windT) {
      this._applyBlend(ZERO_FLAT, THRUST_FLATS.wind, easeOutCubic(clamp(t / windT)));
    } else if (t < spec.windup) {
      this._applyBlend(THRUST_FLATS.wind, THRUST_FLATS.wind, 0);
    } else if (t < hitAt) {
      this._applyBlend(THRUST_FLATS.wind, THRUST_FLATS.hit, easeInQuad(clamp((t - spec.windup) / Math.max(1e-3, hitAt - spec.windup))));
    } else if (t < spec.activeEnd) {
      this._applyBlend(THRUST_FLATS.hit, THRUST_FLATS.follow, easeOutCubic(clamp((t - hitAt) / Math.max(1e-3, spec.activeEnd - hitAt))));
    } else if (t < holdEnd) {
      this._applyBlend(THRUST_FLATS.follow, THRUST_FLATS.follow, 0);
    } else {
      this._applyBlend(THRUST_FLATS.follow, ZERO_FLAT, easeInOutCubic(clamp((t - holdEnd) / Math.max(1e-3, spec.duration - holdEnd))));
    }
  }

  /** 腾空：jump clip 做底，叠加前倾/收腿/摆臂（轻功与原地跳区分） */
  _airOverlay(kind, u, vy) {
    const J = HERO_ANIM.jump;
    const qg = kind === 'qinggong';
    const rising = clamp(vy / 4.0, 0, 1);
    const falling = clamp(-vy / 4.0, 0, 1);
    const legEnv = smoothstep(0.10, 0.30, u) * (1 - 0.65 * smoothstep(0.72, 0.96, u));
    const armEnv = smoothstep(0.05, 0.26, u) * (1 - 0.55 * smoothstep(0.80, 1.0, u));
    const headEnv = smoothstep(0.02, 0.22, u) * (1 - 0.5 * smoothstep(0.80, 1.0, u));
    const lean = (qg ? J.leanQinggong : J.leanJump) + J.leanFall * falling;

    this._rotBone('Hips', 0, 0, -lean);
    this._rotBone('Head', 0, 0, (qg ? 0.22 : 0.08) * headEnv + 0.05 * falling);

    if (qg) {
      this._rotBone('Spine', 0, 0, -0.08 * legEnv);
      this._rotBone('RightArm', 0, -0.20 * armEnv, -J.armQinggong * armEnv);
      this._rotBone('RightForeArm', 0, 0, 0.30 * armEnv);
      this._rotBone('LeftArm', 0, -0.25 * armEnv, -J.armQinggong * armEnv);
      this._rotBone('LeftForeArm', 0, 0, 0.25 * armEnv);
      this._rotBone('LeftUpLeg', 0, 0, 0.28 * legEnv);
      this._rotBone('LeftLeg', 0, 0, -0.42 * legEnv);
      this._rotBone('RightUpLeg', 0, 0, -0.22 * legEnv);
      this._rotBone('RightLeg', 0, 0, 0.16 * legEnv);
      const hips = this.bones.Hips;
      if (hips) hips.position.x += 0.02 * legEnv;
      this._modelSx = 1 + J.stretch * legEnv;
      this._modelSy = 1 - J.stretch * legEnv;
      this._modelSz = 1 + J.stretch * 0.3 * legEnv;
    } else {
      this._rotBone('RightArm', 0, 0.18 * armEnv, J.armJump * armEnv);
      this._rotBone('LeftArm', 0, -0.18 * armEnv, J.armJump * armEnv);
      this._rotBone('LeftUpLeg', 0, 0, 0.15 * legEnv);
      this._rotBone('LeftLeg', 0, 0, -0.25 * legEnv);
      this._rotBone('RightUpLeg', 0, 0, 0.15 * legEnv);
      this._rotBone('RightLeg', 0, 0, -0.25 * legEnv);
    }
    void rising;
  }

  /** 落地：触地后压蹲—回弹（与 main 的 landT 0.26s 对齐） */
  _landOverlay(landT) {
    const L = HERO_ANIM.land;
    const elapsed = L.duration - landT;
    const c = elapsed <= L.peakAt
      ? smoothstep(0, L.peakAt, elapsed)
      : 1 - smoothstep(L.peakAt, L.duration, elapsed);
    if (c <= 0.001) return;
    const hips = this.bones.Hips;
    if (hips) hips.position.y -= L.crouch * c;
    this._rotBone('Hips', 0, 0, -L.lean * c);
    this._rotBone('Spine', 0, 0, -0.08 * c);
    this._rotBone('Head', 0, 0, 0.14 * c);
    this._rotBone('RightArm', 0, 0.10 * c, 0.35 * c);
    this._rotBone('LeftArm', 0, -0.10 * c, 0.35 * c);
    this._rotBone('LeftUpLeg', 0, 0, 0.42 * c);
    this._rotBone('LeftLeg', 0, 0, -0.65 * c);
    this._rotBone('RightUpLeg', 0, 0, 0.42 * c);
    this._rotBone('RightLeg', 0, 0, -0.65 * c);
    this._modelSy = 1 - L.squashY * c;
    this._modelSx = 1 + L.squashXZ * c;
    this._modelSz = 1 + L.squashXZ * c;
  }

  /** 闪避：run 跨步做底 + 下压 / 前倾 / 后仰 / 侧倾 / 摆臂 */
  _dodgeOverlay(u, info) {
    const D = HERO_ANIM.dodge;
    const e = smoothstep(0, D.envIn, u) * (1 - smoothstep(D.envOut, 1, u));
    if (e <= 0.001) return;
    const kind = info ? info.kind : 'fwd';
    const side = info ? info.side : 0;
    const hips = this.bones.Hips;

    if (kind === 'back') {
      if (hips) hips.position.y -= D.crouchBack * e;
      this._rotBone('Hips', 0, 0, D.leanBack * e);
      this._rotBone('Spine', 0, 0, 0.08 * e);
      this._rotBone('Head', 0, 0, -0.16 * e);
      this._rotBone('RightArm', 0, 0.08 * e, 0.55 * e);
      this._rotBone('RightForeArm', 0, 0, 0.35 * e);
      this._rotBone('LeftArm', 0, 0.28 * e, 0.42 * e);
      this._rotBone('LeftForeArm', 0, 0, 0.35 * e);
      this._rotBone('RightUpLeg', 0, 0, 0.28 * e);
      this._rotBone('RightLeg', 0, 0, -0.38 * e);
      this._rotBone('LeftUpLeg', 0, 0, 0.10 * e);
      this._rotBone('LeftLeg', 0, 0, -0.12 * e);
    } else if (kind === 'side') {
      const s = side < 0 ? -1 : 1;
      if (hips) hips.position.y -= D.crouchSide * e;
      this._rotBone('Hips', D.rollSide * s * e, 0, -D.leanSide * e);
      this._rotBone('Spine', 0.14 * s * e, 0, -0.04 * e);
      this._rotBone('Head', -0.12 * s * e, 0, 0.14 * e);
      this._rotBone('RightArm', 0.20 * s * e, 0.15 * e, -0.22 * e);
      this._rotBone('RightForeArm', 0, 0, 0.25 * e);
      this._rotBone('LeftArm', -0.20 * s * e, -0.45 * e, 0.30 * e);
      this._rotBone('LeftForeArm', 0, 0, 0.30 * e);
      this._rotBone('LeftUpLeg', 0, 0, 0.34 * e);
      this._rotBone('LeftLeg', 0, 0, -0.46 * e);
      this._rotBone('RightUpLeg', 0, 0, -0.05 * e);
      this._rotBone('RightLeg', 0, 0, 0.10 * e);
    } else {
      if (hips) hips.position.y -= D.crouchFwd * e;
      this._rotBone('Hips', 0, 0, -D.leanFwd * e);
      this._rotBone('Spine', 0, 0, -0.06 * e);
      this._rotBone('Head', 0, 0, 0.16 * e);
      this._rotBone('RightArm', 0, -0.15 * e, -D.armBack * e);
      this._rotBone('RightForeArm', 0, 0, 0.25 * e);
      this._rotBone('LeftArm', 0, -0.25 * e, -D.armBack * e);
      this._rotBone('LeftForeArm', 0, 0, 0.35 * e);
      this._rotBone('LeftUpLeg', 0, 0, 0.30 * e);
      this._rotBone('LeftLeg', 0, 0, -0.42 * e);
      this._rotBone('RightUpLeg', 0, 0, -0.10 * e);
      this._rotBone('RightLeg', 0, 0, 0.10 * e);
    }
    this._modelSx = 1 + D.stretch * e;
    this._modelSy = 1 - D.stretch * 1.2 * e;
    this._modelSz = 1 + D.stretch * 0.25 * e;
  }

  /** 模型整体朝向/缩放：侧闪/后闪先保持原朝向滑步，结束后再转回；腾空/落地/闪避带轻微拉伸压扁 */
  _applyModelTransform(dt, mode) {
    const D = HERO_ANIM.dodge;
    const targetYaw = (mode === 'dodge' && this._dodgeInfo && this._dodgeInfo.yawOff) ? this._dodgeInfo.yawOff : 0;
    const lambda = targetYaw !== 0 ? D.yawHold : (mode === 'slash' ? 20 : D.yawRecover);
    this._yawOff = damp(this._yawOff, targetYaw, lambda, dt);
    if (Math.abs(this._yawOff) < 0.0005) this._yawOff = 0;
    const base = this._modelBaseScale || 1.88;
    this.model.rotation.y = Math.PI / 2 + this._yawOff;
    this.model.scale.set(base * this._modelSx, base * this._modelSy, base * this._modelSz);
  }

  /** 剑尖不穿地：只在剑尖会低于地面时，把剑在竖直面内抬起（有效挥砍段不触发） */
  _clampSword(groundY) {
    const sword = this.swordGLB;
    if (!sword) return;
    const base = this._swordBaseQuat;
    if (!sword.visible) {
      sword.quaternion.copy(base);
      return;
    }
    const hand = this.bones.RightHand;
    if (!hand) { sword.quaternion.copy(base); return; }

    sword.quaternion.copy(base);
    const qHand = this._parentQuat(hand).multiply(hand.quaternion);
    const qBlade = qHand.clone().multiply(base);
    const d = new THREE.Vector3(0, 1, 0).applyQuaternion(qBlade);
    const hp = this._modelPos(hand);
    const sy = this.model.scale.y || 1.88;
    const gy = groundY !== undefined ? groundY : this.group.position.y;
    const tipY = this.group.position.y + sy * (hp.y + HERO_ANIM.sword.tipLen * d.y);
    if (tipY >= gy + HERO_ANIM.sword.minTipY - 0.002) return;

    const needDy = clamp(((gy + HERO_ANIM.sword.minTipY - this.group.position.y) / sy - hp.y) / HERO_ANIM.sword.tipLen, -0.98, 0.98);
    let hx = d.x, hz = d.z;
    const h = Math.hypot(hx, hz);
    if (h < 1e-4) { hx = 1; hz = 0; } else { hx /= h; hz /= h; }
    const hDes = Math.sqrt(Math.max(0, 1 - needDy * needDy));
    const dDes = new THREE.Vector3(hx * hDes, needDy, hz * hDes);
    const qDelta = new THREE.Quaternion().setFromUnitVectors(d, dDes);
    const qNew = qHand.clone().invert().multiply(qDelta).multiply(qHand).multiply(base);
    sword.quaternion.copy(qNew);
  }

  _predictAirTime(vy, airHeight) {
    const g = (PLAYER_TUNING.qinggong && PLAYER_TUNING.qinggong.gravity) || 11;
    const v = Math.max(0.5, vy || 0);
    const h = Math.max(0, airHeight || 0);
    return clamp((v + Math.sqrt(v * v + 2 * g * h)) / g + 0.016, 0.55, 1.35);
  }

  _airClipTime(u) {
    return sampleKnots(u, HERO_ANIM.jump.airKnots);
  }

  _airClipRate(u) {
    const h = 0.01;
    const a = Math.max(0, u - h), b = Math.min(1, u + h);
    return clamp((this._airClipTime(b) - this._airClipTime(a)) / Math.max(1e-4, b - a) / Math.max(0.2, this._airDur), 0.2, 6);
  }

  _landClipTime(landT) {
    const L = HERO_ANIM.land;
    const J = HERO_ANIM.jump;
    const u = clamp((L.duration - landT) / Math.max(0.01, L.duration * J.landClipAt), 0, 1);
    return lerp(J.landClip[0], J.landClip[1], smoothstep(0, 1, u));
  }

  _classifyDodge(mvx, mvz, oldYaw, yaw) {
    const D = HERO_ANIM.dodge;
    const m = Math.hypot(mvx, mvz);
    const oldF = [-Math.sin(oldYaw), -Math.cos(oldYaw)];
    const oldR = [Math.cos(oldYaw), -Math.sin(oldYaw)];
    const dYaw = wrapAngle(yaw - oldYaw);
    let relF, relR;
    if (m > 1e-4 && m < 1.5) {
      relF = (mvx * oldF[0] + mvz * oldF[1]) / m;
      relR = (mvx * oldR[0] + mvz * oldR[1]) / m;
    } else {
      // 位移太小（被挡/首帧）：用 main 的 yaw 变化反推
      relF = Math.cos(dYaw);
      relR = -Math.sin(dYaw);
      if (Math.abs(dYaw) < 0.2) { relF = -1; relR = 0; } // 没转向也没位移：按后闪兜底
    }
    const yawOff = Math.abs(dYaw) > 0.2 ? wrapAngle(oldYaw - yaw) : 0;
    if (relF < -0.45) return { kind: 'back', side: 0, yawOff };
    if (Math.abs(relR) > 0.6) return { kind: 'side', side: relR >= 0 ? 1 : -1, yawOff };
    return { kind: 'fwd', side: clamp(relR * 0.5, -0.5, 0.5), yawOff };
  }

  /** 持剑/收剑（Tripo 模型自带腰间剑鞘；剑只在握剑时显示，与低模一致） */
  setArmed(v, animate = true) {
    this.armed = !!v;
    if (this.swordGLB) this.swordGLB.visible = this.armed;
  }

  cancelDraw() { /* 由动画状态机自动切换，无需取消拔剑动作 */ }

  /** 把 sword.glb 挂到 Mixamo 右手骨上。 */
  attachSwordModel(root) {
    if (!root) return false;
    let hand = this.bones.RightHand || null;
    if (!hand) {
      this.model.traverse((o) => { if (!hand && /RightHand$/i.test(o.name || '')) hand = o; });
    }
    if (!hand) {
      console.warn('[青崖3D] tripo hero: no RightHand bone');
      return false;
    }
    const holder = new THREE.Group();
    holder.name = 'QY_TripoSword';
    // 剑 GLB：剑尖 +Y、握柄在原点；挂到手掌骨上，默认沿骨 Y 方向（手指方向）伸出。
    holder.scale.setScalar(0.72);
    holder.rotation.set(0, 0, 0);
    holder.position.set(0, 0, 0);
    holder.add(root);
    root.traverse((o) => {
      if (!o.isMesh) return;
      const nm = (o.material && o.material.name) || '';
      if (nm.indexOf('Blade') >= 0) {
        o.material = new THREE.MeshPhongMaterial({ color: 0xcfdada, specular: 0xffffff, shininess: 120, flatShading: true });
      } else if (nm.indexOf('Gold') >= 0) {
        o.material = new THREE.MeshPhongMaterial({ color: 0xc9a25a, specular: 0xffe9b0, shininess: 55, flatShading: true });
      } else {
        o.material = new THREE.MeshLambertMaterial({ color: 0x3d3226 });
      }
      o.castShadow = true;
      o.receiveShadow = false;
    });
    hand.add(holder);
    this.swordGLB = holder;
    this._swordBaseQuat = holder.quaternion.clone();
    holder.visible = this.armed;
    return true;
  }

  update(dt, state) {
    const s = state || {};
    const L = HERO_ANIM.locomotion || {};
    const t = (this.animTime += dt);
    const speed = s.speed || 0;
    const attack = s.attack || null;
    const dodge = s.dodge || null;
    const airborne = !!s.airborne;
    const landT = Math.max(0, s.landT || 0);
    const vy = s.vy || 0;
    const groundY = s.groundY;

    const px = this.group.position.x, pz = this.group.position.z;
    const yaw = this.group.rotation.y;
    let mvx = 0, mvz = 0;
    if (this._lastPos) { mvx = px - this._lastPos.x; mvz = pz - this._lastPos.z; }
    const oldYaw = this._lastYaw == null ? yaw : this._lastYaw;

    // ---- 进入一次性动作时记录上下文 ----
    if (attack) {
      const isNew = !this._attackRef || this._attackRef !== attack || attack.t < this._lastAttackT - 0.0001;
      if (isNew) this._attackMove = attack.move === 'thrust' ? 'thrust' : 'chop';
      this._attackRef = attack;
      this._lastAttackT = attack.t;
    } else {
      this._attackRef = null;
      this._lastAttackT = 0;
    }
    if (airborne && !this._wasAir) {
      this._airT = 0;
      this._airDur = this._predictAirTime(vy, s.airHeight || 0);
      this._airKind = speed > 1.2 ? 'qinggong' : 'jump';
    }
    if (airborne) this._airT += dt;
    if (dodge && !this._wasDodge) {
      this._dodgeInfo = this._classifyDodge(mvx, mvz, oldYaw, yaw);
      // main 会在方向闪避时瞬间改 yaw；这里让身体先保持原朝向滑步，避免瞬转
      if (this._dodgeInfo.yawOff) this._yawOff = this._dodgeInfo.yawOff;
    }
    if (!dodge) this._dodgeInfo = null;

    // ---- 选模式（按实际速度：W 2.0→walk，Shift 5.8→run；runAbove 2.8 在两者之间）----
    let mode;
    if (attack) mode = 'slash';
    else if (dodge) mode = 'dodge';
    else if (airborne) mode = 'jump';
    else if (landT > 0.06) mode = 'land';
    else if (speed > (L.runAbove == null ? 2.8 : L.runAbove)) mode = 'run';
    else if (speed > 0.15) mode = 'walk';
    else mode = 'idle';

    const prevMode = this._mode;
    let actionName = 'idle';
    let driven = false;
    let clipTime = 0;
    let rate = 1;
    let loopScale = 1;
    let fade = 0.16;
    let attackMove = null;
    let attackSpec = null;
    let attackT = 0;
    let dodgeU = 0;

    if (mode === 'slash') {
      attackMove = this._attackMove;
      attackSpec = COMBAT.moves[attackMove] || COMBAT.moves.chop;
      attackT = clamp(attack.t, 0, attackSpec.duration);
      fade = HERO_ANIM.slash.fadeIn;
      if (attackMove === 'chop') {
        actionName = 'slash';
        driven = true;
        clipTime = this._chopClipTime(attackT, attackSpec);
        rate = this._chopClipRate(attackT, attackSpec);
      } else {
        actionName = 'idle'; // 刺：idle 做底，上面叠程序化姿态
        loopScale = 1;
      }
    } else if (mode === 'dodge') {
      const D = HERO_ANIM.dodge;
      const dur = Math.max(0.05, dodge.dur || PLAYER_TUNING.dodge.duration);
      dodgeU = clamp(dodge.t / dur, 0, 1);
      const info = this._dodgeInfo;
      const win = info && info.kind === 'back' ? D.runBack : D.runFwd;
      actionName = 'run';
      driven = true;
      clipTime = lerp(win[0], win[1], dodgeU);
      rate = clamp((win[1] - win[0]) / dur, 0.3, 2.5);
      fade = D.fadeIn;
    } else if (mode === 'jump') {
      const J = HERO_ANIM.jump;
      actionName = 'jump';
      driven = true;
      const u = clamp(this._airT / Math.max(0.3, this._airDur), 0, 1);
      clipTime = this._airClipTime(u);
      rate = this._airClipRate(u);
      fade = J.fadeIn;
    } else if (mode === 'land') {
      const J = HERO_ANIM.jump;
      actionName = 'jump';
      driven = true;
      clipTime = this._landClipTime(landT);
      rate = clamp((J.landClip[1] - J.landClip[0]) / Math.max(0.02, HERO_ANIM.land.duration * J.landClipAt), 0.25, 3);
      fade = J.fadeLand;
    } else if (mode === 'run') {
      actionName = 'run';
      // 步幅匹配：按支撑相步速（config.runStrideSpeed=4.2）换算倍率
      // （Shift 5.8m/s → 1.38x 疾跑；实测平均根速 4.46 仅作兜底），支撑脚不滑
      const nat = L.runStrideSpeed != null ? L.runStrideSpeed : (this._root.natural.run || 4.2);
      loopScale = clamp(speed / nat, L.runScaleMin == null ? 0.5 : L.runScaleMin, L.runScaleMax == null ? 1.7 : L.runScaleMax);
      fade = prevMode === 'idle' ? (L.fadeIdleRun == null ? 0.10 : L.fadeIdleRun)
        : prevMode === 'dodge' ? (L.fadeDodge == null ? 0.06 : L.fadeDodge)
        : prevMode === 'walk' ? (L.fadeWalkRun == null ? 0.10 : L.fadeWalkRun) : 0.14;
    } else if (mode === 'walk') {
      actionName = 'walk';
      // W 常速 2.0m/s → walk clip 1.74x（walkStrideSpeed=1.15 支撑相步速；原生根速 1.24 仅兜底）
      const nat = L.walkStrideSpeed != null ? L.walkStrideSpeed : (this._root.natural.walk || 1.15);
      loopScale = clamp(speed / nat, L.walkScaleMin == null ? 0.55 : L.walkScaleMin, L.walkScaleMax == null ? 2.4 : L.walkScaleMax);
      fade = prevMode === 'idle' ? (L.fadeIdleWalk == null ? 0.12 : L.fadeIdleWalk)
        : prevMode === 'run' ? (L.fadeRunWalk == null ? 0.10 : L.fadeRunWalk) : 0.12;
    } else {
      actionName = 'idle';
      loopScale = 1;
      if (prevMode === 'slash') fade = HERO_ANIM.slash.fadeOut;
      else if (prevMode === 'dodge') fade = HERO_ANIM.dodge.fadeOut;
      else if (prevMode === 'jump' || prevMode === 'land') fade = 0.16;
      else if (prevMode === 'walk' || prevMode === 'run') fade = L.fadeMoveIdle == null ? 0.12 : L.fadeMoveIdle;
      else fade = 0.20;
    }

    const wantAction = this.actions[actionName];
    const sameAction = !!wantAction && this.current === wantAction;
    const mdt = Math.min(dt, 0.06);
    // 被驱动的 action：先回退一帧（mixer.update 会再按 dt×rate 前进），使本帧采样时间精确等于映射值
    const setTime = Math.max(0, clipTime - mdt * rate);
    if (!sameAction) {
      if (driven) this._set(actionName, { fade, time: setTime, scale: rate });
      else this._set(actionName, { fade, time: 0, scale: loopScale });
    } else if (driven) {
      // 同 clip 连续驱动：jump→land、砍→砍连段、run→闪避
      const cur = this.current;
      cur.paused = false;
      cur.enabled = true;
      cur.setEffectiveTimeScale(rate);
      cur.time = setTime;
    } else {
      // 同 clip 循环：idle 上的刺、闪避→奔跑
      this.current.setEffectiveTimeScale(loopScale);
      // 刺：从 idle 起手时把 idle 归零，避免沿用已播很久的 idle 相位导致脚位偏移
      if (mode === 'slash' && attackT <= 0.08) this.current.time = 0;
    }
    this._mode = mode;

    this._restoreRaw();
    this.mixer.update(mdt);
    this._saveRaw();
    // M62 头颈稳态：常态动作下衰减并限幅 Head 相对胸口的转动（须在 _saveRaw 之后、overlay 之前）。
    // ?parts=0 整旧身（旧头已烘进整身模型）保持原样；?headStab=1 可强制开启。
    if (this._headStab && this._headStab.enabled && HEAD_STAB.modes.has(mode) && (this._headStab.force || !(this.parts && this.parts.enabled === false))) this._stabilizeHead();

    // ---- 根位移归一 + 程序化叠加 ----
    this._modelSx = 1; this._modelSy = 1; this._modelSz = 1;
    this._normalizeRoot();

    if (mode === 'slash') {
      if (attackMove === 'chop') this._chopOverlay(attackT, attackSpec);
      else this._thrustOverlay(attackT, attackSpec);
    } else if (mode === 'jump') {
      const u = clamp(this._airT / Math.max(0.3, this._airDur), 0, 1);
      this._airOverlay(this._airKind, u, vy);
    } else if (mode === 'land') {
      this._landOverlay(landT);
    } else if (mode === 'dodge') {
      this._dodgeOverlay(dodgeU, this._dodgeInfo);
    }

    this._applyModelTransform(dt, mode);
    this._clampSword(groundY);

    // 脚下假阴影
    if (this.shadow && groundY !== undefined) {
      const airH = Math.max(0, (s.airHeight || 0));
      const sc = 1 + Math.min(airH, 3) * 0.14;
      this.shadow.position.set(this.group.position.x, groundY + 0.035, this.group.position.z);
      this.shadow.scale.set(sc, sc, 1);
      this.shadow.material.opacity = 0.72 * (1 - Math.min(airH, 3) * 0.2);
    }

    // 记录本帧状态，供下一帧判断方向/转向
    this._lastPos = { x: px, z: pz };
    this._lastYaw = yaw;
    this._wasAir = airborne;
    this._wasDodge = !!dodge;
  }

  dispose() {
    try { if (this.mixer) this.mixer.stopAllAction(); } catch (e) {}
    try {
      this.scene.remove(this.group);
      if (this.shadow) this.scene.remove(this.shadow);
    } catch (e) {}
  }
}
