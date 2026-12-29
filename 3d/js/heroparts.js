/* ============================================================
 * 青崖问道 · 3D —— 主角分件装配（W0，2026-12-28）：新衣身 + 无发头 v3 + 发件 v2
 *
 * 三件（均静态挂 `mixamorigHead`，随身体动画/转向/缩放刚性运动）：
 *   1) 无发头 `assets/hero_parts/hero_head.glb`（v3 脸；59,020 三角）→ 运行时按 `BARE_CUT_RANGES`
 *      裁掉旧发髻/高马尾根（y>0.90）与旧红发带（非唇红）2,599 三角 → 保留 56,421：脸/耳/颈/额、
 *      发际/鬓角/前顶短发/后脑短发；`?headCut=0` 不裁（调试，发髻会与新发件叠）。
 *   2) 发件 `assets/hero_parts/hero_hair.glb`（v2，56,726 三角；束发顶髻+红额带+长侧发+长马尾+红带尾；
 *      发壳前面有脸洞）→ 挂 `QY_HeroHair`；`?hair=0` 可单关。
 *   3) 衣身（默认）`assets/hero_parts/hero_body.glb`（49,240 三角；青衫交领长袍+银纹+白内领+深红腰封+玉佩+
 *      护腕+墨裤+长靴+腰侧带鞘剑；mixamo 65 骨 + idle/walk/run/jump/slash）：由 main.js 加载，TripoHero
 *      按总高校准 `model.scale=1.62`（Head rest raw y≈0.960 自动判别）；旧 `hero_tripo.glb`（1.88）回退。
 *
 * 对齐（raw = 衣身模型空间；1 raw = 1.62m；x 前、y 上、z 右）：
 *   head: p_raw = T(basePos) · S(headRawScale) · T(pivot) · R(yaw,pitch,roll) · T(-pivot) · p_head
 *         baseScale=0.185、basePos=(-0.0023, 0.941, 0)、neckPivot=(0.04,0,0)、headYaw=0。
 *         → 脸高物理 ≈0.29m；下巴 raw≈0.985（1.595m）、眼线 raw≈1.039（1.683m）、发顶 raw≈1.123（1.82m）；
 *           颈底 raw 0.941（1.524m）插入衣身颈桩（顶 raw 0.9808=1.589m）→ 藏缝、无领口洞。
 *   hair: 在 head 模型空间再套 T_hair：p' = T(hairX,Y,Z) · S(hairScale) · T(pivotH) · R(hairYaw,Pitch,Roll) · T(-pivotH) · p
 *         default hairX=-0.035、hairY=+0.065、hairScale=1.12、hairPitch=-4°、pivotH=(0.02,0.62,0)
 *         → 脸洞套住 v3 脸、红额带落额头（不压眼）、侧发在耳侧/颊外、长马尾在脑后、发顶 raw≈1.157（1.874m 含髻）。
 *   两件本地矩阵 = inv(R_bind) · T_head(·T_hair)，R_bind = inv(model.matrixWorld)·Head.matrixWorld（TripoHero 构造时记录）。
 *
 * 回退：`?parts=0` 整旧身+旧头（main 加载旧 hero_tripo.glb；本模块 disabled，不裁不挂）；
 *       `?body=0` 旧身+新头/发：改用旧头基准 basePos=(0.014,0.828,0.002)/baseScale=0.158/1.88，按
 *       `OLD_BODY_CUT_RANGES` 裁旧头/旧长发/旧红带（保留旧领/旧颈）；已知旧领口切边在近景略可见（调试回退）。
 *       `?hair=0` 只关发件；`?headCut=0` 不裁裸头。
 * URL 调参：headScale/headX/Y/Z(m)/headPitch/Yaw/Roll(°)；hairScale/hairX/Y/Z(m)/hairYaw/Pitch/Roll(°)。
 * 失败静默回退旧头 + warn，绝不 fatal；发件失败只关发件、头照常。
 * ============================================================ */

import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { OLD_CUT_RANGES } from './heroparts_fix.js';
import { BARE_CUT_RANGES, OLD_BODY_CUT_RANGES } from './heroparts_fix2.js';

const DEG = Math.PI / 180;

/** 主角分部装配常量（调参改这里；默认 = 离线光栅对齐 + 数值校核，实机可在 8902 用 URL 微调后再固化） */
export const HERO_PARTS = {
  /** M67：默认关闭（主角恢复为最开始转 3D 的整身 hero_tripo）；?parts=1 才启用分件调试。 */
  enabled: false,
  headAsset: 'assets/hero_parts/hero_head.glb',
  hairAsset: 'assets/hero_parts/hero_ponytail.glb',
  /** 新衣身（默认；main.js 加载 hero_body.glb）：1 raw = 1.62 m（衣身 0.9808 raw → 1.589m；+头/发 → ≈1.87m） */
  heroUnitsToMeters: 1.62,
  /** 新衣身口径：头模型单位 → 衣身 raw */
  baseScale: 0.185,
  /** M66 止血：退回 M63 之前有离线依据的 0.941（M64 曾为遮颈把头顶到 0.931/0.934 —— 那是"补丁引补丁"，
   *  现在颈套/高领补件默认关，头位必须回到为「头本身对位」标定的 0.941，不再为遮缝让头迁就零件）。
   *  1 raw = 1.62m；0.941 raw = 1.524m（颈底插入衣身颈桩 0.9808 raw=1.589m）。 */
  basePos: { x: -0.0023, y: 0.941, z: 0 },
  neckPivot: { x: 0.04, y: 0, z: 0.0 },
  /** 发件相对头（head 模型空间）的变换；pivotH 在额头中心（缩放/俯仰绕此，脸洞随发壳整体外扩） */
  hair: {
    x: 0, y: 0, z: 0.0,
    scale: 1.0,
    yaw: 0, pitch: 0, roll: 0,
    pivot: { x: 0.04, y: 0, z: 0.0 }
  },
  /** 旧身口径（?body=0）：旧 hero_tripo.glb 1 raw = 1.88m，旧头基准（M56b 验证过的 v3 对位） */
  legacy: {
    heroUnitsToMeters: 1.88,
    baseScale: 0.158,
    basePos: { x: 0.014, y: 0.828, z: 0.002 }
  },
  /** 默认角度（度）/ 倍率 / 平移增量（米）；URL 同名参数覆盖 */
  defaults: {
    headScale: 1,
    headX: 0, headY: 0, headZ: 0,
    headPitch: 0, headYaw: 0, headRoll: 0,
    hairScale: 1.12,
    hairX: -0.06, hairY: -0.02, hairZ: 0,
    hairPitch: 0, hairYaw: 0, hairRoll: 0
  },
  cutOldHead: true,
  cutBareHead: true,
  loaderWaitMs: 2000,
  loadTimeoutMs: 15000
};

/**
 * M63–M65 头-颈-领接合修复（程序化补件；不改压缩 GLB 几何）。
 * **M66 止血：默认关闭（`enabled:false`）**。理由（大白话）：M63 加颈套→拍出来"鬼脖子"，M64 就把头顶低 + 加后领，
 * M65 又把后领改成绕颈整圈高领 —— 补丁引出新补丁（以贷养贷）。真实缝是「头件颈底切边太高/太宽」这一个事实，
 * 该回到头件/对位本身解决，不再靠叠加程序化几何遮。保留手动开关：`?neckFix=1` 打开本补件（调试）、
 * `?neckSleeve=1` 打开肤色颈套（更旧的调试口）；旧身回退 `?body=0` 不启用。
 * 头位同步退回 0.941（M63 之前有离线依据的值），见 HERO_PARTS.basePos 注释。
 *
 * 以下为 M63/M64 的历史结论，仅在 `?neckFix=1` 时生效：
 * M63 根因：头件颈底切边 raw≈0.966（r 0.043~0.046）高于外领带顶(≈0.963)、宽于白内领(0.030~0.040) → 后/侧颈悬空露切边。
 * M64 用户实拍修正（shot4）：
 *   - 肤色颈套在实机成「鬼脖子」（偏粉白/硬边/接缝/把颈拉长到 8~9cm）→ **默认不再渲染颈套**；
 *     仅保留 `?neckSleeve=1` 调试口。改由「头坐低 + 后领加宽加高」直接遮住切边：
 *     basePos.y 0.941→0.934（-1.13cm），下巴(raw≈0.978)到白领前缘(0.959)可见颈 ≈3.0cm；
 *     后领弧 ±85°~180°、顶 0.969~0.977、y≈0.960~0.972 处外半径 0.047~0.054，把切边(降到 raw≈0.958)整个包住。
 *   - 后领颜色提亮到 0xc0c6c0（贴近实机白内领亮部；0x9aa09a 在实机偏暗灰绿）。
 * 坐标系：raw（+x 前、+y 上、+z 右）；1 raw = 1.62m；绕颈轴 (0.008, 0)。
 */
export const NECK_FIX = {
  /** M66 止血：默认关闭（见上方注释）。`?neckFix=1` 可手动打开；`?neckSleeve=1` 打开肤色颈套（调试）。 */
  enabled: false,
  /** sRGB 材质色：后领浅灰青（贴近白内领亮部，实拍比 0x9aa09a 亮一档）；肤色仅调试颈套用 */
  skinColor: 0xa78b79,
  collarColor: 0xccd2cc,
  axis: { x: 0.008, z: 0.0 },
  collarRoughness: 0.78,
  skinRoughness: 0.86,
  sleeve: {
    /** M64：默认关闭（实拍成「鬼脖子」）；?neckSleeve=1 仅调试 */
    enabled: false,
    yTop: 0.992, yHi: 0.988, yMid: 0.958, yLow: 0.946, yBot: 0.930,
    seg: 28,
    shadeTop: 1.0, shadeBottom: 0.84,
    /** [|角度°|, rHi(上端/头内), rMid(y=0.958/切边外), rLow(y<=0.946/衣内)] */
    profile: [
      [0, 0.0115, 0.0185, 0.0110],
      [30, 0.0125, 0.0195, 0.0120],
      [45, 0.0130, 0.0210, 0.0135],
      [60, 0.0145, 0.0240, 0.0155],
      [75, 0.0170, 0.0275, 0.0180],
      [90, 0.0200, 0.0320, 0.0215],
      [105, 0.0240, 0.0375, 0.0245],
      [120, 0.0300, 0.0440, 0.0280],
      [135, 0.0330, 0.0465, 0.0300],
      [150, 0.0345, 0.0470, 0.0310],
      [165, 0.0345, 0.0470, 0.0310],
      [180, 0.0345, 0.0470, 0.0310]
    ]
  },
  collar: {
    /** M65（用户 14:23 实拍：脖子仍显长）：改成「绕颈一整圈的高立领」——
     *  ±0°~360° 全包（前/侧/后），椭圆截面（xScale 0.64：前后更薄、不挡下巴），
     *  y 0.940~0.978，外半径 0.044~0.052，把喉部/侧颈/后颈全盖住，只露下巴到领口 ~2.5cm；
     *  颜色 0xccd2cc 贴近白内领亮部。a0=0/a1=360 在正前合拢（两端封口重合，藏在领口前方）。 */
    a0: 180, a1: 540, seg: 36,
    thickness: 0.0030,
    xScale: 0.92,
    yBot: 0.934, yTop: 0.976,
    profile: [[0, 0.033], [0.15, 0.035], [0.35, 0.037], [0.60, 0.038], [0.82, 0.036], [0.94, 0.034], [1, 0.032]],
    env: [[0, 1.0], [180, 1.0]],
    yTopEnv: [[0, 0.976], [180, 0.976]],
    yBotEnv: [[0, 0.934], [180, 0.934]],
    shadeTop: 1.0, shadeBottom: 0.88
  }
};

const num = (qs, key, dflt) => {
  if (!qs || !qs.has(key)) return dflt;
  const v = Number(qs.get(key));
  return Number.isFinite(v) ? v : dflt;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 解析 URL 参数 → 生效的调参值（不依赖 DOM；Node/测试可直接调用） */
export function parsePartsParams(search) {
  const qs = new URLSearchParams(search == null ? '' : String(search));
  const D = HERO_PARTS.defaults;
  const params = {
    enabled: qs.get('parts') === '1' || (HERO_PARTS.enabled && qs.get('parts') !== '0'),
    hairEnabled: qs.get('hair') === '1', // 默认关 v2 尾件（与 v3 头自身发重叠）；?hair=1 才叠旧尾件
    legacyBody: qs.get('body') === '0',
    headScale: clamp(num(qs, 'headScale', D.headScale), 0.4, 2.5),
    headX: clamp(num(qs, 'headX', D.headX), -0.5, 0.5),
    headY: clamp(num(qs, 'headY', D.headY), -0.5, 0.5),
    headZ: clamp(num(qs, 'headZ', D.headZ), -0.5, 0.5),
    headPitch: clamp(num(qs, 'headPitch', D.headPitch), -60, 60),
    headYaw: clamp(num(qs, 'headYaw', D.headYaw), -90, 90),
    headRoll: clamp(num(qs, 'headRoll', D.headRoll), -60, 60),
    hairScale: clamp(num(qs, 'hairScale', D.hairScale), 0.4, 2.5),
    hairX: clamp(num(qs, 'hairX', D.hairX), -0.3, 0.3),
    hairY: clamp(num(qs, 'hairY', D.hairY), -0.3, 0.3),
    hairZ: clamp(num(qs, 'hairZ', D.hairZ), -0.3, 0.3),
    hairPitch: clamp(num(qs, 'hairPitch', D.hairPitch), -60, 60),
    hairYaw: clamp(num(qs, 'hairYaw', D.hairYaw), -90, 90),
    hairRoll: clamp(num(qs, 'hairRoll', D.hairRoll), -60, 60),
    cutOldHead: HERO_PARTS.cutOldHead && qs.get('headCut') !== '0',
    cutBareHead: HERO_PARTS.cutBareHead && qs.get('bare') === '1' && qs.get('headCut') !== '0',
    /** M66：默认 false（止血）。?neckFix=1 显式打开本补件（调试）；?neckFix=0 显式关闭（等价默认）。 */
    neckFixEnabled: qs.get('neckFix') === '1' || (NECK_FIX.enabled && qs.get('neckFix') !== '0'),
    sleeveEnabled: qs.get('neckSleeve') === '1' // 调试：M64 默认不再渲染肤色颈套
  };
  const fromUrl = {};
  for (const k of ['parts', 'hair', 'body', 'headScale', 'headX', 'headY', 'headZ', 'headPitch', 'headYaw', 'headRoll', 'hairScale', 'hairX', 'hairY', 'hairZ', 'hairPitch', 'hairYaw', 'hairRoll', 'headCut', 'neckFix', 'neckSleeve']) {
    if (qs.has(k)) fromUrl[k] = qs.get(k);
  }
  params.fromUrl = fromUrl;
  return params;
}

/** 当前口径（新衣身 / 旧身回退）的基准常量 */
export function profileOf(params) {
  if (params && params.legacyBody) return HERO_PARTS.legacy;
  return { heroUnitsToMeters: HERO_PARTS.heroUnitsToMeters, baseScale: HERO_PARTS.baseScale, basePos: HERO_PARTS.basePos };
}

/**
 * 头在 raw 空间的基准变换矩阵。
 * p_raw = T(basePos + 平移) · S(baseScale·headScale) · T(pivot) · R(yaw,pitch,roll) · T(-pivot) · p_head
 * 角度：yaw 绕 raw Y；pitch 绕 raw Z（正=抬头）；roll 绕 raw X（正=向右肩偏）。
 */
export function computeHeadTransform(params) {
  const THREE = globalThis.THREE;
  const p = Object.assign({}, HERO_PARTS.defaults, params || {});
  const prof = profileOf(params);
  const rawPerM = 1 / prof.heroUnitsToMeters;
  const scale = prof.baseScale * p.headScale;
  const tx = prof.basePos.x + p.headZ * rawPerM;
  const ty = prof.basePos.y + p.headY * rawPerM;
  const tz = prof.basePos.z + p.headX * rawPerM;
  const pv = HERO_PARTS.neckPivot;
  const pivot = new THREE.Vector3(pv.x, pv.y, pv.z);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.headYaw * DEG);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), p.headPitch * DEG);
  const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), p.headRoll * DEG);
  const q = qYaw.multiply(qPitch).multiply(qRoll);
  const m = new THREE.Matrix4()
    .makeTranslation(tx, ty, tz)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z))
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  return {
    matrix: m,
    info: {
      profile: params && params.legacyBody ? 'legacy' : 'new',
      baseScale: prof.baseScale,
      headScale: p.headScale,
      scaleRaw: +scale.toFixed(6),
      scaleMeters: +(scale * prof.heroUnitsToMeters).toFixed(6),
      rawPos: { x: +tx.toFixed(5), y: +ty.toFixed(5), z: +tz.toFixed(5) },
      offsetMeters: { x: +p.headX.toFixed(4), y: +p.headY.toFixed(4), z: +p.headZ.toFixed(4) },
      anglesDeg: { pitch: +p.headPitch.toFixed(2), yaw: +p.headYaw.toFixed(2), roll: +p.headRoll.toFixed(2) },
      neckPivot: { x: pv.x, y: pv.y, z: pv.z },
      heroUnitsToMeters: prof.heroUnitsToMeters
    }
  };
}

/**
 * 发件相对头的本地变换（head 模型空间）：
 * p' = T(hairX,Y,Z) · S(hairScale·H.hair.scale) · T(pivotH) · R(hairYaw+…, hairPitch+…, hairRoll+…) · T(-pivotH) · p
 * URL 平移以“米”计（物理），换算到 head 模型单位；角度为绝对角（覆盖默认）。
 */
export function computeHairLocalTransform(params) {
  const THREE = globalThis.THREE;
  const p = Object.assign({}, HERO_PARTS.defaults, params || {});
  const H = HERO_PARTS.hair;
  const prof = profileOf(params);
  const headRawScale = prof.baseScale * p.headScale; // raw / head-model
  // 米 → head 模型单位：m / units / headRawScale
  const perM = 1 / (prof.heroUnitsToMeters * headRawScale);
  const tx = H.x + p.hairX * perM;
  const ty = H.y + p.hairY * perM;
  const tz = H.z + p.hairZ * perM;
  const scale = H.scale * p.hairScale;
  const yaw = (p.hairYaw || 0), pitch = H.pitch + (p.hairPitch || 0), roll = (p.hairRoll || 0);
  const pv = new THREE.Vector3(H.pivot.x, H.pivot.y, H.pivot.z);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw * DEG);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch * DEG);
  const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll * DEG);
  const q = qYaw.multiply(qPitch).multiply(qRoll);
  const m = new THREE.Matrix4()
    .makeTranslation(tx, ty, tz)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(new THREE.Matrix4().makeTranslation(pv.x, pv.y, pv.z))
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
    .multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
  return {
    matrix: m,
    info: {
      translateModel: { x: +tx.toFixed(4), y: +ty.toFixed(4), z: +tz.toFixed(4) },
      translateMeters: { x: +(H.x * prof.heroUnitsToMeters * headRawScale + p.hairX).toFixed(4), y: +(H.y * prof.heroUnitsToMeters * headRawScale + p.hairY).toFixed(4), z: +(H.z * prof.heroUnitsToMeters * headRawScale + p.hairZ).toFixed(4) },
      scale: +scale.toFixed(4),
      anglesDeg: { yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), roll: +roll.toFixed(2) },
      pivot: { x: pv.x, y: pv.y, z: pv.z }
    }
  };
}

/** 发件在 raw 空间的完整矩阵 = T_head · T_hairLocal */
export function computeHairTransform(params) {
  const head = computeHeadTransform(params);
  const local = computeHairLocalTransform(params);
  return { matrix: head.matrix.clone().multiply(local.matrix), info: { head: head.info, local: local.info } };
}

function newState(params) {
  return {
    enabled: params.enabled,
    status: params.enabled ? 'loading' : 'disabled',
    asset: HERO_PARTS.headAsset,
    hairAsset: HERO_PARTS.hairAsset,
    bone: 'mixamorigHead',
    body: {
      mode: params.legacyBody ? 'legacy' : 'new',
      legacyBody: params.legacyBody,
      source: params.legacyBody ? 'assets/hero_tripo.glb' : 'assets/hero_parts/hero_body.glb',
      heroUnitsToMeters: profileOf(params).heroUnitsToMeters
    },
    params: {
      headScale: params.headScale, headX: params.headX, headY: params.headY, headZ: params.headZ,
      headPitch: params.headPitch, headYaw: params.headYaw, headRoll: params.headRoll,
      hairScale: params.hairScale, hairX: params.hairX, hairY: params.hairY, hairZ: params.hairZ,
      hairPitch: params.hairPitch, hairYaw: params.hairYaw, hairRoll: params.hairRoll,
      cutOldHead: params.cutOldHead, cutBareHead: params.cutBareHead,
      neckFixEnabled: params.neckFixEnabled, sleeveEnabled: params.sleeveEnabled,
      hairEnabled: params.hairEnabled, fromUrl: params.fromUrl || {}
    },
    effective: null,
    hairEffective: null,
    attached: false,
    fallback: false,
    error: null,
    warnings: [],
    tris: {
      original: null,           // 身体件原始三角（新 49,240 / 旧 148,674）
      oldBodyRemoved: 0,        // 旧身回退时裁掉的旧头/旧长发/旧红带（43,833）
      oldHeadRemoved: 0,        // 旧身回退裁掉的旧头部分（同 oldBodyRemoved；兼容旧字段）
      oldHeadKept: null,
      bareHeadRemoved: 0,       // 无发头裁掉 2,599
      bareHeadKept: 0,          // 56,421
      newHead: 0,               // 挂上的头三角（裁后）
      newHair: 0,               // 发件三角 56,726（?hair=0 → 0）
      total: null,
      headRemovedByMesh: []
    },
    hair: { enabled: params.hairEnabled, status: params.hairEnabled ? 'idle' : 'disabled', attached: false, fallback: false, tris: 0, error: null, asset: HERO_PARTS.hairAsset },
    neckFix: { enabled: !!params.neckFixEnabled, status: params.neckFixEnabled ? 'idle' : 'disabled', attached: false, tris: 0, sleeveTris: 0, collarTris: 0, error: null }, 
    bareCut: { enabled: params.cutBareHead, total: 59020, removed: 0, kept: 0 },
    headBBox: null,
    hairBBox: null,
    cut: null,
    loadMs: null,
    published: false
  };
}

/** 把状态挂到 __QY3D__.parts（不改 main.js；若 __QY3D__ 尚未就绪则稍后重试） */
function publishParts(state, tries = 0) {
  try {
    const api = globalThis.__QY3D__;
    if (api && typeof api === 'object') {
      api.parts = state;
      state.published = true;
      return true;
    }
  } catch (e) { /* ignore */ }
  if (tries < 12) {
    const t = setTimeout(() => publishParts(state, tries + 1), 40);
    if (t && t.unref) t.unref();
  }
  return false;
}

/** 统计 gltf 场景里所有 mesh 的三角数 */
function countTris(root) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    n += Math.round((g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3);
  });
  return n;
}

/** 把 [start,end] 范围表摊成 Set（含端点） */
function rangeSet(ranges) {
  const s = new Set();
  for (const r of (ranges || [])) for (let i = r[0]; i <= r[1]; i++) s.add(i);
  return s;
}

/**
 * 按范围表重建单个 mesh 的 index（只改 index，不动 position/normal/uv/权重）。
 * 用于：① 旧身回退裁旧头/旧长发（148,674）；② 无发头裁发髻/红带（59,020）。
 * @returns {{removed:number, kept:number}} 实际裁/留三角数
 */
export function cutMeshByRanges(mesh, ranges, expectedTris, rule) {
  const THREE = globalThis.THREE;
  const g = mesh && mesh.geometry;
  if (!g || !g.index || !g.index.array) return { removed: 0, kept: 0, applied: false };
  const arr = g.index.array;
  const total = Math.floor(arr.length / 3);
  if (expectedTris != null && total !== expectedTris) return { removed: 0, kept: total, applied: false, skipped: 'tris ' + total + ' != ' + expectedTris };
  const cut = rangeSet(ranges);
  const out = new Uint32Array(arr.length);
  let w = 0, removed = 0;
  for (let k = 0; k < total; k++) {
    if (cut.has(k)) { removed++; continue; }
    out[w++] = arr[k * 3]; out[w++] = arr[k * 3 + 1]; out[w++] = arr[k * 3 + 2];
  }
  const newIndex = out.subarray(0, w);
  const attr = new THREE.BufferAttribute(newIndex, 1);
  g.setIndex(attr);
  g.index.needsUpdate = true;
  if (Array.isArray(g.groups) && g.groups.length) g.clearGroups();
  return { removed, kept: w / 3, applied: true, rule };
}

/** 旧身回退：裁掉旧头/旧长发/旧红带（`OLD_BODY_CUT_RANGES`，43,833 三角），保留旧领/旧颈/长袍 */
export function cutOldBodyGeometry(hero) {
  const res = { removed: 0, kept: 0, meshes: 0, before: 0, after: 0, byMesh: [] };
  const model = hero && hero.model;
  if (!model) return res;
  model.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry) return;
    const r = cutMeshByRanges(o, OLD_BODY_CUT_RANGES, 148674, 'OLD_BODY_CUT_RANGES');
    if (!r.applied) return;
    res.meshes++;
    res.before += 148674;
    res.after += r.kept;
    res.removed += r.removed;
    res.kept += r.kept;
    res.byMesh.push({ mesh: o.name || '', before: 148674, removed: r.removed, kept: r.kept, rule: 'OLD_BODY_CUT_RANGES' });
  });
  return res;
}

/** 裁无发头（v3）：去掉发髻/高马尾根（y>0.90）与旧红发带；返回裁后 raw bbox */
function cutBareHead(root, params, T, units) {
  const THREE = globalThis.THREE;
  let removed = 0, kept = 0, before = 0;
  let box = null;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const r = cutMeshByRanges(o, BARE_CUT_RANGES, 59020, 'BARE_CUT_RANGES');
    before += r.applied ? 59020 : Math.round((g.index ? g.index.count : 0) / 3);
    removed += r.removed;
    kept += r.kept;
    // 裁后 raw bbox（用 index 遍历）
    const I = g.index ? g.index.array : null;
    const P = g.attributes.position;
    if (I && P && T) {
      box = box || new THREE.Box3();
      const v = new THREE.Vector3();
      for (let i = 0; i < I.length; i++) {
        v.set(P.getX(I[i]), P.getY(I[i]), P.getZ(I[i])).applyMatrix4(T);
        box.expandByPoint(v);
      }
    }
  });
  return { removed, kept, before, box };
}

/** 材质/阴影/视锥设置：与 TripoHero 对 hero3 的材质处理保持一致 */
function preparePartScene(root) {
  root.traverse((o) => {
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
  });
}

const fmtBox = (b, k) => b ? ({
  min: b.min.toArray().map((v) => +(v * k).toFixed(4)),
  max: b.max.toArray().map((v) => +(v * k).toFixed(4)),
  size: b.max.clone().sub(b.min).toArray().map((v) => +(v * k).toFixed(4))
}) : null;

/** 设置/更新 parts state 里的三角账（头 + 发都已处理完后调用） */
function updateTris(hero, state, extra) {
  const original = state.tris.original == null ? (hero.triangles || 0) : state.tris.original;
  const oldRemoved = (extra && extra.oldBodyRemoved) || 0;
  const newHead = (extra && extra.newHead) || 0;
  const newHair = (extra && extra.newHair) || 0;
  const total = Math.round(original - oldRemoved + newHead + newHair);
  if (typeof hero.triangles === 'number') hero.triangles = total;
  state.tris.total = total;
  state.tris.oldBodyRemoved = oldRemoved;
  state.tris.oldHeadRemoved = oldRemoved;
  state.tris.oldHeadKept = oldRemoved ? Math.round(original - oldRemoved) : original;
  state.tris.newHead = newHead;
  state.tris.newHair = newHair;
  return total;
}

/* ================= M63 程序化颈套 + 后领片（raw 空间建模，纯 JS 生成；离线渲染同源） ================= */

const _clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const _smooth01 = (t) => { t = _clamp01(t); return t * t * (3 - 2 * t); };
const _srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const _vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const _vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 按 [x, v0, v1, ...] 表线性插值（x 夹在表首尾之间）；返回剩余列插值数组 */
function _lerpTable(table, x) {
  if (!table || !table.length) return [0];
  const cols = table[0].length - 1;
  if (x <= table[0][0]) return table[0].slice(1);
  const last = table[table.length - 1];
  if (x >= last[0]) return last.slice(1);
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i], b = table[i + 1];
    if (x <= b[0]) {
      const u = (x - a[0]) / Math.max(1e-9, b[0] - a[0]);
      const out = [];
      for (let k = 1; k <= cols; k++) out.push(a[k] + (b[k] - a[k]) * u);
      return out;
    }
  }
  return last.slice(1);
}

function _meshBuilder() { return { pos: [], col: [], idx: [] }; }
function _addVert(mb, x, y, z, shadeSrgb) {
  mb.pos.push(x, y, z);
  const l = _srgbToLin(_clamp01(shadeSrgb));
  mb.col.push(l, l, l);
  return mb.pos.length / 3 - 1;
}
/** 加一个三角，按 desired 方向自动纠正绕序（保证法线朝外） */
function _addFace(mb, a, b, c, desired) {
  const P = mb.pos;
  const p0 = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
  const p1 = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]];
  const p2 = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
  const n = _vcross(_vsub(p1, p0), _vsub(p2, p0));
  if (n[0] * desired[0] + n[1] * desired[1] + n[2] * desired[2] < 0) { mb.idx.push(a, c, b); } else { mb.idx.push(a, b, c); }
}
/** 平滑顶点法线（面法线累加；绕序已统一朝外） */
function _finishMesh(mb) {
  const P = mb.pos, I = mb.idx;
  const n = new Float32Array(P.length);
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k], b = I[k + 1], c = I[k + 2];
    const p0 = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
    const p1 = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]];
    const p2 = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    const fn = _vcross(_vsub(p1, p0), _vsub(p2, p0));
    for (const vi of [a, b, c]) { n[vi * 3] += fn[0]; n[vi * 3 + 1] += fn[1]; n[vi * 3 + 2] += fn[2]; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return {
    positions: new Float32Array(P), normals: n, colors: new Float32Array(mb.col),
    indices: new Uint16Array(I), tris: I.length / 3
  };
}

/**
 * 生成 M63 颈套 + 后领片几何（raw 坐标；纯函数，Node 可调用 → 离线渲染/测试同源）。
 * @returns {{axis:object, sleeve:object, collar:object, tris:number, bboxes:object}}
 */
export function buildNeckFixGeometry(cfg) {
  const C = Object.assign({}, NECK_FIX, cfg || {});
  const S = C.sleeve, K = C.collar;
  const ax = C.axis;
  const out = { axis: { x: ax.x, z: ax.z }, sleeve: null, collar: null, tris: 0, bboxes: {} };

  // ---------- 1) 颈套：闭合椭圆柱（环向无缝）；M64 默认关闭（仅调试） ----------
  if (S.enabled) {
    const mb = _meshBuilder();
    const rows = [0.992, 0.988, 0.984, 0.980, 0.976, 0.972, 0.968, 0.964, 0.960, 0.957, 0.954, 0.951, 0.948, 0.945, 0.941, 0.936, 0.930];
    const seg = S.seg;
    const grid = [];
    for (let r = 0; r < rows.length; r++) {
      const y = rows[r];
      const row = [];
      for (let i = 0; i < seg; i++) {
        const ang = -180 + (360 * i) / seg;
        const aAbs = Math.abs(ang);
        const [rHi, rMid, rLow] = _lerpTable(S.profile, aAbs);
        let rad;
        if (y >= S.yHi) rad = rHi;
        else if (y >= S.yMid) rad = rMid + (rHi - rMid) * _smooth01((y - S.yMid) / (S.yHi - S.yMid));
        else if (y >= S.yLow) rad = rLow + (rMid - rLow) * _smooth01((y - S.yLow) / (S.yMid - S.yLow));
        else rad = rLow;
        const t = _clamp01((y - S.yBot) / (S.yTop - S.yBot));
        const shade = S.shadeTop + (S.shadeBottom - S.shadeTop) * t;
        const th = ang * Math.PI / 180;
        row.push(_addVert(mb, ax.x + rad * Math.cos(th), y, ax.z + rad * Math.sin(th), shade));
      }
      grid.push(row);
    }
    for (let r = 0; r < rows.length - 1; r++) {
      const ymid = (rows[r] + rows[r + 1]) * 0.5;
      for (let i = 0; i < seg; i++) {
        const i2 = (i + 1) % seg;
        const a = grid[r][i], b = grid[r][i2], c = grid[r + 1][i2], d = grid[r + 1][i];
        const ang = (-180 + (360 * (i + 0.5)) / seg) * Math.PI / 180;
        const des = [Math.cos(ang), 0, Math.sin(ang)];
        _addFace(mb, a, b, c, des);
        _addFace(mb, a, c, d, des);
      }
    }
    out.sleeve = _finishMesh(mb);
    out.sleeve.color = C.skinColor;
    out.sleeve.day = 'skin';
    out.sleeve.yRange = [rows[rows.length - 1], rows[0]];
  }

  // ---------- 2) 后领片：闭合薄壳立领（外壁+内壁+顶/底缘+两端封口） ----------
  {
    const mb = _meshBuilder();
    const nCol = K.seg + 1, nRow = K.profile.length;
    const cols = [];
    for (let ci = 0; ci < nCol; ci++) {
      const a = K.a0 + ((K.a1 - K.a0) * ci) / K.seg;
      const aNorm = ((a % 360) + 360) % 360;
      const aAbs = Math.min(aNorm, 360 - aNorm);
      const e = _lerpTable(K.env, aAbs)[0];
      const yT = _lerpTable(K.yTopEnv, aAbs)[0];
      const yB = _lerpTable(K.yBotEnv, aAbs)[0];
      const rad = [];
      for (let j = 0; j < nRow; j++) {
        const t = K.profile[j][0];
        rad.push(K.profile[j][1] * e);
      }
      cols.push({ a, aAbs, e, yT, yB, rad, th: a * Math.PI / 180 });
    }
    const outer = [], inner = [];
    for (let ci = 0; ci < nCol; ci++) {
      const col = cols[ci], ro = [], ri = [];
      for (let j = 0; j < nRow; j++) {
        const t = K.profile[j][0];
        const y = col.yB + (col.yT - col.yB) * t;
        const shade = K.shadeTop + (K.shadeBottom - K.shadeTop) * t;
        const co = Math.cos(col.th), si = Math.sin(col.th);
        const xs = K.xScale == null ? 1 : K.xScale;
        ro.push(_addVert(mb, ax.x + col.rad[j] * co * xs, y, ax.z + col.rad[j] * si, shade));
        const rIn = col.rad[j] - K.thickness;
        ri.push(_addVert(mb, ax.x + rIn * co * xs, y, ax.z + rIn * si, shade * 0.94));
      }
      outer.push(ro); inner.push(ri);
    }
    for (let ci = 0; ci < nCol - 1; ci++) {
      const am = (cols[ci].a + cols[ci + 1].a) * 0.5 * Math.PI / 180;
      const xsN = K.xScale == null ? 1 : K.xScale;
      const desOut = [Math.cos(am) * xsN, 0, Math.sin(am)];
      const desIn = [-Math.cos(am) * xsN, 0, -Math.sin(am)];
      for (let j = 0; j < nRow - 1; j++) {
        // 外壁
        _addFace(mb, outer[ci][j], outer[ci + 1][j], outer[ci + 1][j + 1], desOut);
        _addFace(mb, outer[ci][j], outer[ci + 1][j + 1], outer[ci][j + 1], desOut);
        // 内壁（反向）
        _addFace(mb, inner[ci][j], inner[ci + 1][j], inner[ci + 1][j + 1], desIn);
        _addFace(mb, inner[ci][j], inner[ci + 1][j + 1], inner[ci][j + 1], desIn);
      }
      // 顶缘（yT）
      _addFace(mb, outer[ci][nRow - 1], inner[ci][nRow - 1], inner[ci + 1][nRow - 1], [0, 1, 0]);
      _addFace(mb, outer[ci][nRow - 1], inner[ci + 1][nRow - 1], outer[ci + 1][nRow - 1], [0, 1, 0]);
      // 底缘（yB）
      _addFace(mb, outer[ci][0], outer[ci + 1][0], inner[ci + 1][0], [0, -1, 0]);
      _addFace(mb, outer[ci][0], inner[ci + 1][0], inner[ci][0], [0, -1, 0]);
    }
    // 两端封口
    for (const [ci, sign] of [[0, 1], [nCol - 1, -1]]) {
      const th = cols[ci].th;
      // a0 端朝 -dS/da = (sin a, 0, -cos a)；a1 端朝 +dS/da = (-sin a, 0, cos a)
      const des = [sign * Math.sin(th), 0, -sign * Math.cos(th)];
      for (let j = 0; j < nRow - 1; j++) {
        _addFace(mb, outer[ci][j], inner[ci][j], inner[ci][j + 1], des);
        _addFace(mb, outer[ci][j], inner[ci][j + 1], outer[ci][j + 1], des);
      }
    }
    out.collar = _finishMesh(mb);
    out.collar.color = C.collarColor;
    out.collar.day = 'collar';
    out.collar.yRange = [K.yBot, K.yTop];
  }

  out.sleeveEnabled = !!out.sleeve;
  out.tris = (out.sleeve ? out.sleeve.tris : 0) + (out.collar ? out.collar.tris : 0);
  const bboxOf = (m) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    return { min: [x0, y0, z0], max: [x1, y1, z1] };
  };
  out.bboxes = { sleeve: out.sleeve ? bboxOf(out.sleeve) : null, collar: bboxOf(out.collar) };
  return out;
}

/** 挂一个 rig（本地矩阵固定，随 Head 骨世界矩阵更新） */
function attachRig(headBone, rest, rawMatrix, name, root) {
  const THREE = globalThis.THREE;
  const rig = new THREE.Group();
  rig.name = name;
  rig.matrixAutoUpdate = false;
  rig.matrix.copy(new THREE.Matrix4().copy(rest).invert().multiply(rawMatrix));
  rig.matrixWorldNeedsUpdate = true;
  rig.add(root);
  headBone.add(rig);
  return rig;
}

/** 真正应用已加载的头/发：裁旧身（回退口径）/裁裸头、挂 Head 骨、更新三角统计 */
function applyLoadedParts(hero, params, headGltf, hairGltf, state, t0) {
  const THREE = globalThis.THREE;
  const headRoot = headGltf && headGltf.scene;
  if (!headRoot) throw new Error('empty head gltf');
  const headBone = hero.bones && hero.bones.Head;
  const rest = hero._restHeadWorld;
  if (!headBone) throw new Error('hero has no mixamorigHead bone');
  if (!rest || !rest.isMatrix4) throw new Error('hero has no captured Head rest matrix');
  if (!hero.group || !hero.group.parent) throw new Error('hero disposed before head load');

  const prof = profileOf(params);
  const units = prof.heroUnitsToMeters;
  preparePartScene(headRoot);

  // 1) 旧身回退：先裁旧头/旧长发/旧红带（保留旧领/旧颈）；新衣身不裁（无旧头）
  let oldCut = null;
  if (params.legacyBody) {
    if (params.cutOldHead) {
      try {
        const r = cutOldBodyGeometry(hero);
        oldCut = { enabled: true, removed: r.removed, kept: r.kept, meshes: r.meshes, byMesh: r.byMesh };
      } catch (e) {
        state.warnings.push('cutOldBody failed: ' + (e && (e.message || e)));
        console.warn('[青崖3D] heroparts: 旧身回退裁旧头失败（保留旧头/旧发，新头照常覆盖）', e);
        oldCut = { enabled: false, failed: true, error: String(e && (e.message || e)) };
      }
    } else {
      oldCut = { enabled: false, reason: 'headCut=0' };
    }
    state.cut = oldCut;
  } else {
    state.cut = { enabled: false, reason: 'new body (no old head/hair to cut)' };
  }

  // 2) 无发头裁切（v3 发髻/红带）；?headCut=0 保留
  const headTF = computeHeadTransform(params);
  const T = headTF.matrix;
  let bare = { removed: 0, kept: 59020, before: 59020, box: null };
  if (params.cutBareHead) {
    try { bare = cutBareHead(headRoot, params, T, units); } catch (e) { state.warnings.push('cutBareHead failed: ' + (e && (e.message || e))); }
  }
  const headTris = countTris(headRoot);
  if (bare.kept && bare.removed) {
    state.bareCut = { enabled: true, total: bare.before, removed: bare.removed, kept: bare.kept, rule: 'BARE_CUT_RANGES' };
  } else {
    state.bareCut = { enabled: false, total: headTris, removed: 0, kept: headTris };
  }

  // 头 raw bbox（裁后用 index 统计；未裁时用 Box3）
  let rawBox = bare.box;
  if (!rawBox) {
    const mb = new THREE.Box3().setFromObject(headRoot);
    rawBox = mb.clone().applyMatrix4(T);
  }
  state.headBBox = {
    model: null,
    raw: fmtBox(rawBox, 1),
    meters: fmtBox(rawBox, units)
  };

  // 3) 挂头
  const headRig = attachRig(headBone, rest, T, 'QY_HeroHead', headRoot);

  // 3b) M63 颈套 + 后领片（程序化；raw 空间建模，挂同一 Head 骨、恒等 raw 矩阵 → 与衣身 raw 同坐标）
  //     旧身回退（?body=0）口径不同，默认不启用；失败只 warn，不影响头/发。
  if (params.neckFixEnabled && !params.legacyBody) {
    try {
      const fix = buildNeckFixGeometry(params.sleeveEnabled ? { sleeve: Object.assign({}, NECK_FIX.sleeve, { enabled: true }) } : undefined);
      if (!fix.sleeve) fix.tris = fix.collar ? fix.collar.tris : 0;
      const fixRoot = new THREE.Group();
      fixRoot.name = 'QY_HeroNeckFixRoot';
      const mkMesh = (geo, colorHex, name, rough) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(geo.positions, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(geo.normals, 3));
        g.setAttribute('color', new THREE.BufferAttribute(geo.colors, 3));
        g.setIndex(new THREE.BufferAttribute(geo.indices, 1));
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(colorHex),
          vertexColors: true,
          roughness: rough == null ? 0.86 : rough,
          metalness: 0.0,
          side: THREE.DoubleSide,
          depthWrite: true
        });
        mat.name = 'QY_M63_' + name;
        const m = new THREE.Mesh(g, mat);
        m.name = 'QY_Hero' + name;
        m.castShadow = true;
        m.receiveShadow = false;
        m.frustumCulled = false;
        fixRoot.add(m);
        return m;
      };
      const sleeveMesh = fix.sleeve ? mkMesh(fix.sleeve, NECK_FIX.skinColor, 'NeckSleeve', NECK_FIX.skinRoughness) : null;
      const collarMesh = mkMesh(fix.collar, NECK_FIX.collarColor, 'BackCollar', NECK_FIX.collarRoughness);
      const fixRig = attachRig(headBone, rest, new THREE.Matrix4(), 'QY_HeroNeckFix', fixRoot);
      state.neckFixRig = fixRig;
      state.neckFix = {
        enabled: true, status: 'loaded', attached: true,
        bone: 'mixamorigHead', rig: 'QY_HeroNeckFix', matrix: 'identity(raw)',
        tris: fix.tris, sleeveTris: fix.sleeve ? fix.sleeve.tris : 0, collarTris: fix.collar.tris,
        sleeveEnabled: !!fix.sleeve,
        sleeveColor: NECK_FIX.skinColor, collarColor: NECK_FIX.collarColor,
        sleeveBBoxRaw: fix.bboxes.sleeve, collarBBoxRaw: fix.bboxes.collar,
        sleeveYRaw: fix.sleeve ? fix.sleeve.yRange : null, collarYRaw: fix.collar.yRange,
        error: null
      };
    } catch (e) {
      state.neckFix = { enabled: true, status: 'fallback', attached: false, tris: 0, sleeveTris: 0, collarTris: 0, error: String((e && (e.message || e)) || e) };
      state.warnings.push('neckFix failed: ' + state.neckFix.error);
      console.warn('[青崖3D] heroparts: M63 颈套/后领装配失败（头/发照常）——', state.neckFix.error);
    }
  } else if (params.neckFixEnabled && params.legacyBody) {
    state.neckFix = { enabled: false, status: 'disabled', attached: false, tris: 0, sleeveTris: 0, collarTris: 0, error: null, reason: 'legacy body (old collar/neck)' };
  }

  // 4) 发件（失败只关发件，不影响头）
  let hairTris = 0;
  if (params.hairEnabled && hairGltf && hairGltf.scene) {
    try {
      const hairRoot = hairGltf.scene;
      preparePartScene(hairRoot);
      const hairTF = computeHairTransform(params);
      const hairRig = attachRig(headBone, rest, hairTF.matrix, 'QY_HeroHair', hairRoot);
      // hair raw bbox
      const hb = new THREE.Box3().setFromObject(hairRoot).applyMatrix4(hairTF.matrix);
      hairTris = countTris(hairRoot);
      state.hairRig = hairRig;
      state.hairBBox = { raw: fmtBox(hb, 1), meters: fmtBox(hb, units) };
      state.hairEffective = hairTF.info;
      state.hair = { enabled: true, status: 'loaded', attached: true, fallback: false, tris: hairTris, error: null, asset: HERO_PARTS.hairAsset, effective: hairTF.info };
      state.tris.newHair = hairTris;
      state.tris.hairBBox = state.hairBBox;
    } catch (e) {
      state.hair = { enabled: true, status: 'fallback', attached: false, fallback: true, tris: 0, error: String((e && (e.message || e)) || e), asset: HERO_PARTS.hairAsset };
      state.warnings.push('hair failed: ' + state.hair.error);
      console.warn('[青崖3D] heroparts: 发件装配失败（只关发件，头照常）——', state.hair.error);
    }
  } else {
    state.hair = { enabled: false, status: params.hairEnabled ? 'fallback' : 'disabled', attached: false, fallback: !!params.hairEnabled, tris: 0, error: params.hairEnabled ? 'hair gltf unavailable' : null, asset: HERO_PARTS.hairAsset };
  }

  try { hero.group.updateMatrixWorld(true); } catch (e) { /* ignore */ }

  // 5) 三角账（新衣身：original + 头 + 发；旧身回退：original − 旧头/旧发 + 头 + 发）
  const oldBodyRemoved = oldCut && oldCut.enabled ? oldCut.removed : 0;
  updateTris(hero, state, { oldBodyRemoved, newHead: headTris, newHair: hairTris });
  state.tris.bareHeadRemoved = bare.removed || 0;
  state.tris.bareHeadKept = bare.kept || headTris;
  state.tris.headRemovedByMesh = oldCut && oldCut.byMesh ? oldCut.byMesh : [];

  state.headRig = headRig;
  state.effective = headTF.info;
  state.attached = true;
  state.status = 'loaded';
  state.fallback = false;
  state.error = null;
  state.loadMs = t0 != null ? Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0) : null;
  publishParts(state);
  try {
    console.info('[青崖3D] 主角分件装配就绪', {
      status: state.status, body: state.body.mode, tris: state.tris,
      head: state.headBBox.raw, hair: state.hair.status, hairTris: state.hair.tris,
      effective: state.effective, hairEffective: state.hairEffective
    });
  } catch (e) { /* ignore */ }
}

/** 失败回退：不裁旧头、不加新头/发、不改 hero.triangles，旧头/旧身照常显示；只 warn 不 throw */
function fallbackOldHead(state, err) {
  if (state.status === 'loaded') return;
  state.status = 'fallback';
  state.fallback = true;
  state.error = String((err && (err.message || err)) || err || 'unknown');
  state.hair = Object.assign({}, state.hair, { enabled: false, status: 'disabled', attached: false });
  try {
    console.warn('[青崖3D] heroparts: 分件装配失败，静默回退旧头/旧身 ——', state.error);
  } catch (e) { /* ignore */ }
  publishParts(state);
}

/**
 * 主角分件装配入口（由 TripoHero 构造函数调用）。
 * 异步加载无发头 + 发件；失败静默回退旧头（不抛错）。返回 live 状态对象（同时挂 hero.parts / __QY3D__.parts）。
 * opts:
 *   search     覆盖 location.search（测试用）
 *   loadHead   自定义加载函数 () => Promise<gltf>（测试用；默认 THREE.GLTFLoader）
 *   loadHair   自定义加载函数 () => Promise<gltf|null>（测试用）
 */
export function attachHeroParts(hero, opts = {}) {
  if (!hero) return null;
  if (hero.parts) return hero.parts;
  const search = opts.search != null ? String(opts.search) : ((globalThis.location && globalThis.location.search) || '');
  const params = parsePartsParams(search);
  const state = newState(params);
  state.tris.original = typeof hero.triangles === 'number' ? hero.triangles : null;
  state.tris.total = state.tris.original;
  // 旧身回退时按旧头基准（yaw=0 与 M56b 一致；defaults 已是 0）
  hero.parts = state;
  publishParts(state);

  if (!params.enabled) {
    state.status = 'disabled';
    state.enabled = false;
    state.cut = { enabled: false, reason: 'parts=0' };
    state.hair = { enabled: false, status: 'disabled', attached: false, fallback: false, tris: 0, error: null, asset: HERO_PARTS.hairAsset };
    state.neckFix = { enabled: false, status: 'disabled', attached: false, tris: 0, sleeveTris: 0, collarTris: 0, error: null };
    state.effective = computeHeadTransform(params).info;
    return state;
  }

  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  let done = false;
  const finishOk = (headGltf, hairGltf) => {
    if (done) return;
    done = true;
    try {
      applyLoadedParts(hero, params, headGltf, hairGltf, state, t0);
    } catch (e) {
      fallbackOldHead(state, e);
    }
    if (timer) clearTimeout(timer);
  };
  const finishErr = (err) => {
    if (done) return;
    done = true;
    fallbackOldHead(state, err);
    if (timer) clearTimeout(timer);
  };
  const timer = setTimeout(() => finishErr(new Error('hero parts load timeout ' + HERO_PARTS.loadTimeoutMs + 'ms')), HERO_PARTS.loadTimeoutMs);
  if (timer && timer.unref) timer.unref();

  try {
    if (typeof opts.loadHead === 'function') {
      Promise.resolve().then(() => opts.loadHead()).then((hg) => {
        if (!params.hairEnabled || typeof opts.loadHair !== 'function') { finishOk(hg, null); return; }
        Promise.resolve().then(() => opts.loadHair()).then((ag) => finishOk(hg, ag), () => finishOk(hg, null));
      }, (e) => finishErr(e));
      return state;
    }
    // 等 THREE.GLTFLoader 就绪（Node 桩/测试环境里可能晚于 main 挂载；浏览器里 index.html 先加载）
    const tWait = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const tryLoad = () => {
      if (done) return;
      const T = globalThis.THREE;
      const Loader = T && T.GLTFLoader;
      if (!Loader) {
        const waited = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tWait;
        if (waited < HERO_PARTS.loaderWaitMs) {
          const t = setTimeout(tryLoad, 80);
          if (t && t.unref) t.unref();
        } else {
          finishErr(new Error('THREE.GLTFLoader unavailable'));
        }
        return;
      }
      try {
        const loader = new Loader();
        try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧 loader 忽略 */ }
        const loadOne = (asset) => new Promise((res, rej) => loader.load(asset, res, undefined, (e) => rej(e || new Error(asset + ' load error'))));
        const pHead = loadOne(HERO_PARTS.headAsset);
        const pHair = (params.hairEnabled && typeof opts.loadHair !== 'function') ? loadOne(HERO_PARTS.hairAsset).catch((e) => { console.warn('[青崖3D] heroparts: 发件加载失败（只关发件）', e && (e.message || e)); return null; }) : Promise.resolve(null);
        Promise.all([pHead, typeof opts.loadHair === 'function' ? opts.loadHair().catch(() => null) : pHair])
          .then(([hg, ag]) => finishOk(hg, ag), (e) => finishErr(e));
      } catch (e) {
        finishErr(e);
      }
    };
    tryLoad();
  } catch (e) {
    finishErr(e);
  }
  return state;
}

/** 测试/调试辅助：当前生效的默认值摘要 */
export function partsSummary(hero) {
  const st = hero && hero.parts;
  if (!st) return null;
  return {
    enabled: st.enabled, status: st.status, attached: st.attached, fallback: st.fallback,
    error: st.error, asset: st.asset, hairAsset: st.hairAsset, bone: st.bone,
    body: st.body, params: st.params, effective: st.effective, hairEffective: st.hairEffective,
    tris: st.tris, cut: st.cut, bareCut: st.bareCut, hair: st.hair, hairBBox: st.hairBBox,
    headBBox: st.headBBox, neckFix: st.neckFix, loadMs: st.loadMs, published: st.published
  };
}
