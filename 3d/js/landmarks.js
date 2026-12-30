/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 地标：老槐、问剑台、药圃、听泉石、林间空地
 * 以及全村摆件装配 buildStructures()
 * ============================================================ */

import { ANCHORS, FIELDS, BRIDGES, PATHS } from './config.js';
import {
  groundHeightAt, heightAt, bridgeDeckY, SECT_TERRACE, SECT_PAVING,
  TOWN_AREA, TOWN_CANAL, TOWN_DOCK, TOWN_BRIDGE
} from './terrain.js';
import { makeRng, mergeGeometries, makeRockGeometry, paintGeometry, clamp, lerp, TAU, samplePolyline } from './utils.js';
import {
  createMaterials, mergeStaticMeshes, addGlow, makeStoneLantern, makeLantern,
  makePlaque, makeBanner, localToWorld, tileUV, mergeBoxes, cylinderBetween, makeSmallRoof
} from './materials.js';
import {
  buildHouse, buildBridge, buildGate, buildWell, buildSignpost,
  makeJar, makeBasket, makeCrate, makeStoneBench, addMesh,
  pushLocalBox, pushLocalCircle, jarRadius, basketRadius
} from './buildings.js';

/* ============================================================
 * M69 真形碰撞口径（与 buildings.js / prop_colliders.js 一致）
 *   玩家身高≈1.88m、半径 0.30m；碰撞体=实体在离地 0.28–1.90m 高度带内的真实水平占地。
 *   屋顶/檐口/高空灯笼/匾额不算；门槛/低台阶/竹匾等低矮可跨物不算；房屋台基与台阶算。
 *   cam:true=挡相机（高树/石碑/高柱/大石），cam:false=不挡相机（低矮摆件/围栏/石灯/台阶附件）。
 *   石灯：底座 0.62×0.62 离地 0~0.16m（低台阶不计）；0.28–1.90m 带内最宽是 1.42–1.74m 的石顶
 *   0.764×0.764（ConeGeometry r0.54 四棱 + rotateY(π/4) → 轴对齐方帽，角半径 0.54），次宽为 0.54×0.54 石托板。
 *   取 0.764 方盒：玩家半宽 0.30 + 半宽 0.382 → 正面停 0.68m、对角停 0.84m；旧 r0.36 对角只挡 0.66m（肩会穿石顶）。
 *   所有石灯均无旋转 → 轴对齐盒。
 * ============================================================ */
const STONE_LANTERN_HALF = 0.382;   // 石顶 0.764×0.764 的半宽
function pushStoneLanternCollider(colliders, x, z) {
  colliders.push({ type: 'box', x, z, hw: STONE_LANTERN_HALF, hd: STONE_LANTERN_HALF, yaw: 0, cam: false });
}

/* ============================================================
 * 老槐：虬曲树干 + 层叠树冠 + 红绸 + 石龛香炉
 * ============================================================ */
export function buildOldTree(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const a = ANCHORS.oldTree;
  const group = new THREE.Group();
  group.position.set(a.x, 0.13, a.z);
  ctx.scene.add(group);
  const rng = makeRng('old-tree');

  // 树根与外扩的板根
  const rootSpecs = [
    [[0, 0.1, 0], [1.55, 0.04, 0.42], 0.46, 0.16],
    [[0, 0.1, 0], [-1.5, 0.05, 0.36], 0.44, 0.15],
    [[0, 0.1, 0], [0.35, 0.04, -1.45], 0.42, 0.14],
    [[0, 0.1, 0], [-0.52, 0.06, 1.35], 0.4, 0.14],
    [[0, 0.1, 0], [1.1, 0.03, -1.05], 0.35, 0.12],
    [[0, 0.1, 0], [-1.15, 0.04, -0.95], 0.34, 0.11]
  ];
  for (const [p0, p1, r0, r1] of rootSpecs) {
    group.add(cylinderBetween(new THREE.Vector3(...p0), new THREE.Vector3(...p1), r0, r1, mats.root, 7));
  }
  // 主干（曲折上升）
  const trunkPts = [
    [0, 0.0, 0, 0.98, 0.86],
    [0.12, 1.25, 0.08, 0.84, 0.72],
    [-0.16, 2.55, 0.22, 0.7, 0.6],
    [0.16, 3.75, 0.06, 0.58, 0.48],
    [0.02, 4.9, -0.12, 0.46, 0.34]
  ];
  for (let i = 0; i < trunkPts.length - 1; i++) {
    const p = trunkPts[i], q = trunkPts[i + 1];
    group.add(cylinderBetween(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Vector3(q[0], q[1], q[2]), p[3], q[4], i < 2 ? mats.root : mats.woodDark, 8));
  }
  // 主枝
  const branches = [
    [[0.02, 3.7, 0.0], [2.7, 5.7, 0.9], 0.34, 0.12],
    [[-0.1, 3.9, 0.1], [-2.9, 5.6, 0.5], 0.32, 0.11],
    [[0.1, 4.3, -0.05], [1.5, 6.5, -2.0], 0.3, 0.1],
    [[-0.1, 4.4, 0.05], [-1.8, 6.5, 1.9], 0.28, 0.1],
    [[0.05, 4.7, -0.1], [0.4, 7.1, 0.1], 0.3, 0.11],
    [[0.05, 4.2, 0.1], [3.2, 5.1, -1.2], 0.26, 0.09]
  ];
  for (const [p0, p1, r0, r1] of branches) {
    group.add(cylinderBetween(new THREE.Vector3(...p0), new THREE.Vector3(...p1), r0, r1, mats.root, 7));
  }
  // 次级枝
  const twigs = [
    [[2.7, 5.7, 0.9], [3.8, 6.5, 1.7], 0.13, 0.05],
    [[-2.9, 5.6, 0.5], [-4.0, 6.2, 0.8], 0.12, 0.05],
    [[1.5, 6.5, -2.0], [2.4, 7.3, -2.8], 0.12, 0.04],
    [[-1.8, 6.5, 1.9], [-2.6, 7.2, 2.8], 0.11, 0.04],
    [[0.4, 7.1, 0.1], [0.9, 8.0, 0.9], 0.12, 0.04]
  ];
  for (const [p0, p1, r0, r1] of twigs) {
    group.add(cylinderBetween(new THREE.Vector3(...p0), new THREE.Vector3(...p1), r0, r1, mats.root, 6));
  }

  // 树冠：多团低模叶簇，顶点由深至浅渐变
  const c0 = new THREE.Color('#2c4437');
  const c1 = new THREE.Color('#557350');
  const c2 = new THREE.Color('#91a96e');
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  paintGeometry(canopyGeo, (x, y) => {
    const t = clamp((y + 1) / 2);
    if (t < 0.5) {
      const k = t * 2;
      return [lerp(c0.r, c1.r, k), lerp(c0.g, c1.g, k), lerp(c0.b, c1.b, k)];
    }
    const k = (t - 0.5) * 2;
    return [lerp(c1.r, c2.r, k), lerp(c1.g, c2.g, k), lerp(c1.b, c2.b, k)];
  });
  const canopyMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const canopyGroup = new THREE.Group();
  group.add(canopyGroup);
  const blobs = [
    [-2.8, 6.7, 0.5, 3.1, 2.2, 2.8, 0.2],
    [2.7, 6.9, 0.9, 3.2, 2.3, 2.9, 1.1],
    [0.0, 8.1, -0.2, 3.7, 2.5, 3.2, 2.4],
    [-1.4, 7.3, -2.0, 2.8, 2.0, 2.6, 0.7],
    [1.8, 7.0, -2.2, 2.7, 2.0, 2.5, 3.3],
    [0.9, 8.5, 1.6, 2.9, 2.1, 2.7, 4.1],
    [-3.5, 6.0, -1.3, 2.4, 1.8, 2.3, 5.2],
    [3.5, 6.1, -0.9, 2.4, 1.8, 2.3, 2.0],
    [-1.9, 8.6, 1.1, 2.5, 1.8, 2.4, 1.6],
    [2.0, 8.2, -0.3, 2.3, 1.7, 2.2, 0.4],
    [-0.2, 7.4, 2.3, 2.6, 1.8, 2.3, 2.8],
    [3.0, 6.9, 2.0, 2.1, 1.6, 2.1, 3.7]
  ];
  for (const [bx, by, bz, sx, sy, sz, rot] of blobs) {
    const m = new THREE.Mesh(canopyGeo, canopyMat);
    m.position.set(bx, by, bz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rng.range(-0.2, 0.2), rot, rng.range(-0.2, 0.2));
    m.castShadow = true;
    m.receiveShadow = true;
    canopyGroup.add(m);
  }

  // 满树红绸
  const ribbonGeos = [];
  const ribbonMat = new THREE.MeshLambertMaterial({ color: 0xb83e2d, side: THREE.DoubleSide, emissive: 0x35100a });
  const ribbonSpots = [
    [-3.4, 5.4, 1.0], [-2.6, 5.0, 2.0], [2.8, 5.2, 1.6], [3.4, 5.7, 0.5],
    [1.2, 5.2, -2.4], [-1.5, 5.0, -2.3], [-0.6, 5.7, 2.8], [2.0, 5.9, 2.2],
    [-3.9, 5.9, -0.5], [3.8, 6.1, -1.1], [0.4, 4.8, 2.9], [-2.1, 6.3, 1.8],
    [1.5, 6.2, 2.6], [-0.4, 6.0, -2.7], [2.6, 6.2, -1.9], [-3.0, 6.4, -1.6],
    [0.3, 5.3, -1.8], [3.2, 5.0, 0.9]
  ];
  for (const [rx, ry, rz] of ribbonSpots) {
    const len = rng.range(0.62, 1.15);
    const g = new THREE.PlaneGeometry(0.095, len, 1, 2);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(rx, ry - len / 2, rz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-0.1, 0.1), rng.range(0, Math.PI), rng.range(-0.16, 0.16))),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m);
    ribbonGeos.push(g);
  }
  const ribbons = new THREE.Mesh(mergeGeometries(ribbonGeos), ribbonMat);
  ribbons.castShadow = false;
  group.add(ribbons);
  fx.sway.push({ node: canopyGroup, amp: 0.012, speed: 0.52, phase: 0.4 });
  fx.sway.push({ node: ribbons, amp: 0.03, speed: 1.25, phase: 2.1 });

  // 树根石龛、香炉、红布
  const shrine = new THREE.Group();
  addMesh(shrine, tileUV(new THREE.BoxGeometry(1.5, 0.28, 0.86), 1.2, 0.4), mats.stone, 0, 0.14, 0.6);
  addMesh(shrine, new THREE.BoxGeometry(0.9, 0.5, 0.5), mats.stoneDark, 0, 0.52, 0.62);
  addMesh(shrine, new THREE.BoxGeometry(1.04, 0.12, 0.62), mats.stone, 0, 0.82, 0.62);
  addMesh(shrine, new THREE.CylinderGeometry(0.17, 0.21, 0.26, 10), mats.bronze, 0, 1.02, 0.62);
  addMesh(shrine, new THREE.CylinderGeometry(0.21, 0.18, 0.09, 10), mats.gold, 0, 1.17, 0.62);
  for (let i = 0; i < 3; i++) {
    addMesh(shrine, new THREE.CylinderGeometry(0.012, 0.012, 0.36, 4), i === 1 ? mats.red : mats.wood, (i - 1) * 0.06, 1.37, 0.62, i === 1 ? 0.12 : 0, 0, (i - 1) * 0.12, false);
  }
  const incGlow = addGlow(shrine, tex, 0, 1.34, 0.62, 0xffb36b, 1.0, 0.45);
  fx.glows.push(incGlow);
  group.add(shrine);
  // 树干上的红布与古旧木牌
  addMesh(group, new THREE.CylinderGeometry(0.86, 0.9, 0.22, 14, 1, true), mats.red, 0.03, 1.35, 0.03);
  addMesh(group, tileUV(new THREE.BoxGeometry(0.58, 0.34, 0.1), 0.5, 0.3), mats.woodDark, 0.92, 1.52, 0.38, 0, -0.6, 0.06);
  addMesh(group, new THREE.PlaneGeometry(0.48, 0.26), mats.sign('老槐'), 0.92, 1.52, 0.44, 0, -0.6, 0.06, false, false);

  // 挂在低枝上的两盏红灯笼
  for (const [lx, ly, lz] of [[-2.25, 4.65, 0.6], [2.35, 4.55, 0.3]]) {
    const lan = makeLantern(mats, tex, { red: true, scale: 0.9, glowSize: 1.9 });
    lan.group.position.set(lx, ly, lz);
    group.add(lan.group);
    fx.glows.push(lan.glow);
  }
  // 树根边的小石
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x83877b, flatShading: true });
  for (const [rx, rz, s] of [[-1.4, 0.8, 0.48], [1.5, 0.55, 0.55], [0.9, -1.2, 0.42], [-1.15, -1.15, 0.4]]) {
    const r = new THREE.Mesh(makeRockGeometry(rx * 7 + rz, 0), rockMat);
    r.position.set(rx, 0.15, rz);
    r.scale.setScalar(s);
    r.rotation.y = rx;
    r.castShadow = true;
    r.receiveShadow = true;
    group.add(r);
  }
  // ===== 碰撞（M69 真形；按离地 0.28–1.90m 带裁切几何量出）=====
  //   主干：带内干径 0.98→0.84→0.71，最远点离树心 0.96 → 圆 r0.96（旧 r1.18 在根间空隙多挡 0.2m 空气）。
  //   板根：根尖顶离地仅 0.11–0.16m（<0.28m，可跨）；带内只保留靠树干的粗根段，
  //         只有 root0 (1.55,0.42) 与 root1 (-1.5,0.36) 伸出主干圆（到 1.13/1.14m），按实测 OBB 给盒；
  //         其余 4 根带内止于 0.90/0.82/0.68/0.61m，已被主干圆覆盖，不重复。
  //   树根边 4 块小石顶离地 0.35–0.49m（在带内）→ 各给实测 OBB（旧 r1.18 完全没盖住这 4 块石头）。
  //   树根石龛：底座 1.5×0.86 外沿 0.86m 深 @ 局部 (0,0.6)（龛身/香炉在带内）→ 盒 1.5×0.86。
  //   cam：主干挡相机（镜头不穿树干）；板根/小石/石龛低矮不挡相机。
  pushLocalCircle(colliders, a.x, a.z, 0, 0.021, 0.009, 0.96, true);
  // 板根 OBB：中心(hw沿局部X) 均相对树心/世界 yaw=0
  pushLocalBox(colliders, a.x, a.z, 0, 0.517, 0.143, 0.379, 0.528, 1.306, false);   // root0 (1.55,0.42) 带内段
  pushLocalBox(colliders, a.x, a.z, 0, -0.484, 0.119, 0.357, 0.491, -1.335, false); // root1 (-1.5,0.36) 带内段
  // 根边小石（makeRockGeometry 实测带内 OBB；yaw 为最小外接矩形朝向）
  pushLocalBox(colliders, a.x, a.z, 0, -1.387, 0.801, 0.374, 0.275, -2.349, false); // 石 @ (-1.4,0.8) s0.48
  pushLocalBox(colliders, a.x, a.z, 0, 1.552, 0.556, 0.393, 0.343, -2.288, false);  // 石 @ (1.5,0.55) s0.55
  pushLocalBox(colliders, a.x, a.z, 0, 0.872, -1.261, 0.249, 0.205, 1.885, false);  // 石 @ (0.9,-1.2) s0.42
  pushLocalBox(colliders, a.x, a.z, 0, -1.151, -1.133, 0.203, 0.202, -0.271, false); // 石 @ (-1.15,-1.15) s0.4
  pushLocalBox(colliders, a.x, a.z, 0, 0, 0.62, 0.75, 0.43, 0, false);               // 树根石龛 1.5×0.86
  return group;
}

/* ============================================================
 * 问剑台：石台 + 剑纹台面 + 山门 + 木人桩 + 兵器架
 * ============================================================ */
export function buildArena(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const ar = ANCHORS.arena;
  const root = new THREE.Group();
  root.position.set(ar.x, 0, ar.z);
  ctx.scene.add(root);

  // 石台裙边（下宽上窄，与地面坡面贴合）
  const skirt = new THREE.Mesh(
    tileUV(new THREE.CylinderGeometry(ar.r - 0.08, ar.r + 0.86, ar.top, 64, 1, true), 14, 0.62),
    mats.stone
  );
  skirt.position.y = ar.top / 2;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  root.add(skirt);
  // 台面（程序化剑纹）
  const topMat = new THREE.MeshLambertMaterial({ map: tex.arena, color: 0xffffff });
  const topDisc = new THREE.Mesh(new THREE.CircleGeometry(ar.r - 0.08, 64), topMat);
  topDisc.rotation.x = -Math.PI / 2;
  topDisc.position.y = ar.top + 0.006;
  topDisc.receiveShadow = true;
  root.add(topDisc);
  // 台沿压石圈
  const rim = new THREE.Mesh(new THREE.RingGeometry(ar.r - 0.18, ar.r + 0.02, 64, 1), mats.stoneLight);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = ar.top + 0.012;
  rim.receiveShadow = true;
  root.add(rim);

  // 南面石阶（局部 z 正向）
  const stepSpecs = [
    { w: 4.7, h: 0.12, d: 0.58, x: 0, y: 0.1, z: 6.38 },
    { w: 4.3, h: 0.22, d: 0.52, x: 0, y: 0.14, z: 5.97 },
    { w: 3.9, h: 0.32, d: 0.48, x: 0, y: 0.19, z: 5.57 }
  ];
  for (const s of stepSpecs) {
    const step = new THREE.Mesh(tileUV(new THREE.BoxGeometry(s.w, s.h, s.d), 2.2, 0.4), mats.stone);
    step.position.set(s.x, s.y, s.z);
    step.castShadow = true;
    step.receiveShadow = true;
    root.add(step);
  }

  // 问剑台山门（位于台前）
  const arch = new THREE.Group();
  arch.position.set(0, 0.14, 5.72);
  root.add(arch);
  // M49：2.6×0.95 的「问剑台」匾（板 2.76×1.11）需要更高的门楼：柱 3.3→3.65、梁 +0.35、瓦顶 +0.35；
  // 同时修正门楼小瓦顶两坡旋转方向（原 side*-0.36 把屋面装成了中间凹、两端翘的 V 形，
  // 屋脊梁悬空且匾顶穿瓦）；现两坡外沿压低、屋脊居中，匾底 3.15m、顶 4.26m，瓦面下沿在匾处 4.34m。
  for (const sx of [-1, 1]) {
    addMesh(arch, tileUV(new THREE.BoxGeometry(0.54, 0.4, 0.54), 0.5, 0.4), mats.stone, sx * 2.85, 0.2, 0);
    addMesh(arch, new THREE.BoxGeometry(0.32, 3.65, 0.32), mats.woodDark, sx * 2.85, 2.145, 0);
    addMesh(arch, new THREE.BoxGeometry(0.44, 0.18, 0.44), mats.woodDark, sx * 2.85, 3.99, 0);
    addMesh(arch, new THREE.BoxGeometry(0.14, 0.76, 0.2), mats.wood, sx * 2.48, 3.41, 0, 0, 0, sx * 0.62);
    const lan = makeLantern(mats, tex, { red: true, scale: 0.95, glowSize: 1.9 });
    lan.group.position.set(sx * 2.48, 3.72, 0.2);
    arch.add(lan.group);
    fx.glows.push(lan.glow);
    // 碰撞：门楼石础 0.54×0.54 + 柱身 0.32（石础在带内，柱高 3.65m）→ 方盒 0.54×0.54；旧 r0.4 盖不住石础四角 0.382、侧面又多挡 0.13m
    pushLocalBox(colliders, ar.x, ar.z, 0, sx * 2.85, 5.72, 0.27, 0.27, 0, true);
  }
  addMesh(arch, new THREE.BoxGeometry(6.6, 0.26, 0.34), mats.woodDark, 0, 3.93, 0);
  addMesh(arch, new THREE.BoxGeometry(5.6, 0.18, 0.28), mats.wood, 0, 3.40, 0);
  addMesh(arch, new THREE.ConeGeometry(0.11, 0.44, 4), mats.roof, -3.5, 4.23, 0, 0, 0.6, 0.5);
  addMesh(arch, new THREE.ConeGeometry(0.11, 0.44, 4), mats.roof, 3.5, 4.23, 0, 0, 0.6, -0.5);
  // 门楼横匾：2.6×0.95，底边离地 3.15m、顶 4.26m（世界坐标），收在瓦面（匾处下沿 4.34m）下
  const plaque = makePlaque(mats, '问剑台', 2.6, 0.95);
  plaque.position.set(0, 3.56, 0.21);
  arch.add(plaque);
  // 布幡：问 / 剑
  for (const [sx, ch, tone] of [[-1, '问', 'cream'], [1, '剑', 'cream']]) {
    const ban = makeBanner(mats, ch, { tone, w: 0.6, h: 1.72 });
    ban.position.set(sx * 1.82, 3.86, 0.24);
    arch.add(ban);
  }
  // 门楼小瓦顶
  const gateRoof = new THREE.Group();
  gateRoof.position.set(0, 4.09, 0);
  arch.add(gateRoof);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const g = new THREE.BoxGeometry(6.9, 0.1, 1.1);
    const m = new THREE.Mesh(g, mats.roof);
    m.position.set(0, 0.08, side * 0.42);
    m.rotation.x = side * 0.36;
    m.castShadow = true;
    gateRoof.add(m);
  }
  addMesh(gateRoof, new THREE.BoxGeometry(7.0, 0.16, 0.22), mats.woodDark, 0, 0.3, 0);
  addMesh(gateRoof, new THREE.BoxGeometry(0.22, 0.42, 0.22), mats.woodDark, -3.45, 0.38, 0, 0, 0, 0.5);
  addMesh(gateRoof, new THREE.BoxGeometry(0.22, 0.42, 0.22), mats.woodDark, 3.45, 0.38, 0, 0, 0, -0.5);
  // 门楼两角石灯
  for (const sx of [-1, 1]) {
    const lantern = makeStoneLantern(mats, tex, 1.5);
    lantern.group.position.set(sx * 3.6, 0.05, 5.9);
    root.add(lantern.group);
    fx.glows.push(lantern.glow);
    // 碰撞：石灯 0.764 方盒（石顶外沿，见文件头口径；旧 r0.36）
    pushLocalBox(colliders, ar.x, ar.z, 0, sx * 3.6, 5.9, STONE_LANTERN_HALF, STONE_LANTERN_HALF, 0, false);
  }

  // 台边四角石灯（台外草坡；石灯 0.764 方盒，旧 r0.36）
  const cornerLights = [[-4.95, 3.3], [4.95, 3.3], [-4.55, -3.9], [4.55, -3.9]];
  for (const [lx, lz] of cornerLights) {
    const wx = ar.x + lx, wz = ar.z + lz;
    const gy = groundHeightAt(wx, wz);
    const lantern = makeStoneLantern(mats, tex, 1.9);
    lantern.group.position.set(wx, gy - 0.02, wz);
    ctx.scene.add(lantern.group);
    fx.glows.push(lantern.glow);
    pushStoneLanternCollider(colliders, wx, wz);
  }

  // 兵器架
  const rackPos = ANCHORS.weaponRack;
  const rackY = groundHeightAt(rackPos.x, rackPos.z);
  const rack = new THREE.Group();
  rack.position.set(rackPos.x, rackY, rackPos.z);
  rack.rotation.y = 0.55;
  addMesh(rack, new THREE.BoxGeometry(0.16, 1.55, 0.16), mats.woodDark, -0.8, 0.78, 0);
  addMesh(rack, new THREE.BoxGeometry(0.16, 1.55, 0.16), mats.woodDark, 0.8, 0.78, 0);
  addMesh(rack, new THREE.BoxGeometry(1.85, 0.12, 0.16), mats.wood, 0, 1.38, 0);
  addMesh(rack, new THREE.BoxGeometry(1.85, 0.12, 0.16), mats.wood, 0, 0.52, 0);
  addMesh(rack, new THREE.BoxGeometry(0.46, 0.12, 0.5), mats.stone, -0.8, 0.06, 0, 0, 0, 0, false);
  addMesh(rack, new THREE.BoxGeometry(0.46, 0.12, 0.5), mats.stone, 0.8, 0.06, 0, 0, 0, 0, false);
  // 三件兵器：长枪、青锋剑、木棍
  addMesh(rack, new THREE.CylinderGeometry(0.025, 0.03, 2.25, 6), mats.wood, -0.52, 1.12, 0.12, 0.1, 0, 0.16);
  addMesh(rack, new THREE.ConeGeometry(0.07, 0.32, 4), mats.steel || mats.stoneLight, -0.7, 2.3, 0.26, 0.1, 0, 0.16);
  addMesh(rack, new THREE.BoxGeometry(0.07, 1.45, 0.025), mats.stoneLight, 0.06, 1.16, 0.14, 0.06, 0, 0.08);
  addMesh(rack, new THREE.BoxGeometry(0.26, 0.06, 0.08), mats.gold, 0.02, 1.82, 0.16, 0.06, 0, 0.08);
  addMesh(rack, new THREE.CylinderGeometry(0.035, 0.045, 2.1, 6), mats.woodDark, 0.58, 1.05, 0.1, 0.12, 0, -0.14);
  ctx.scene.add(rack);
  // 碰撞：兵器架实测旋转盒 2.06×0.52（yaw 0.55）——石脚 x=±(0.8+0.46/2)=±1.03、z=±0.25；
  // 横档 1.85 宽；长枪/木棍前倾到 z≈+0.27 → z 中心 +0.01、半深 0.26。旧 r0.62 圆只盖住中心 1.24m，两端与枪尖穿模。
  pushLocalBox(colliders, rackPos.x, rackPos.z, 0.55, 0, 0.01, 1.03, 0.26, 0, false);

  // 木人桩
  const dummyPos = ANCHORS.dummy;
  const dy = groundHeightAt(dummyPos.x, dummyPos.z);
  const dummyRoot = new THREE.Group();
  dummyRoot.position.set(dummyPos.x, dy, dummyPos.z);
  ctx.scene.add(dummyRoot);
  addMesh(dummyRoot, tileUV(new THREE.CylinderGeometry(0.46, 0.52, 0.16, 12), 0.8, 0.3), mats.stone, 0, 0.08, 0);
  const pivot = new THREE.Group();
  pivot.position.y = 0.16;
  dummyRoot.add(pivot);
  addMesh(pivot, new THREE.CylinderGeometry(0.13, 0.16, 1.82, 8), mats.woodDark, 0, 0.92, 0);
  addMesh(pivot, new THREE.CylinderGeometry(0.3, 0.25, 0.82, 10), mats.straw, 0, 1.2, 0);
  for (const yy of [0.84, 1.18, 1.48]) {
    addMesh(pivot, new THREE.TorusGeometry(0.29, 0.028, 4, 12), mats.rope, 0, yy, 0, Math.PI / 2, 0, 0);
  }
  addMesh(pivot, new THREE.BoxGeometry(1.36, 0.13, 0.13), mats.wood, 0, 1.47, 0);
  addMesh(pivot, new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), mats.wood, -0.62, 1.47, 0, 0, 0, 0.25);
  addMesh(pivot, new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), mats.wood, 0.62, 1.47, 0, 0, 0, -0.25);
  addMesh(pivot, new THREE.SphereGeometry(0.22, 9, 7), mats.straw, 0, 1.82, 0);
  addMesh(pivot, new THREE.BoxGeometry(0.4, 0.12, 0.06), mats.red, 0, 1.82, 0.2, 0, 0, 0, false);
  addMesh(pivot, new THREE.ConeGeometry(0.32, 0.34, 9), mats.strawDark, 0, 0.72, 0);
  // 胸口靶布（朝南 +Z）
  addMesh(pivot, new THREE.PlaneGeometry(0.42, 0.42), mats.clothCream, 0, 1.22, 0.31, 0, 0, 0, false, false);
  addMesh(pivot, new THREE.PlaneGeometry(0.18, 0.18), mats.red, 0, 1.22, 0.315, 0, 0, Math.PI / 4, false, false);
  // 碰撞：木人桩石基 r0.52（CylinderGeometry 底 r0.52；桩身/草身 r0.30–0.32、靶布 z0.31 都在圆内）。
  // 横臂在离地 0.58+1.47=2.05m（>1.90m）→ 不计。旧 r0.48 让石基四边穿 4cm。
  colliders.push({ type: 'circle', x: dummyPos.x, z: dummyPos.z, r: 0.52, cam: false });
  fx.dummy = {
    root: dummyRoot, pivot, x: dummyPos.x, z: dummyPos.z, y: dy + 1.35,
    wobbleX: 0, wobbleZ: 0, velX: 0, velZ: 0, hitFlash: 0
  };

  mergeStaticMeshes(root);
  return root;
}

/* ============================================================
 * 药圃：木栅围栏 + 两畦药草 + 药草花点 + 木牌
 * ============================================================ */
export function buildGarden(ctx) {
  const { mats, tex, colliders } = ctx;
  const g = ANCHORS.garden;
  const root = new THREE.Group();
  root.position.set(g.x, 0.15, g.z);
  ctx.scene.add(root);
  const W = 5.6, D = 4.4;
  const rng = makeRng('herb-garden');

  // 栅栏：北、南、西三面，以及东面留出 1.9m 入口
  const fenceSpecs = [];
  const post = (x, z, h = 0.86) => {
    fenceSpecs.push({ w: 0.13, h, d: 0.13, x, y: h / 2 + 0.02, z });
    fenceSpecs.push({ w: 0.2, h: 0.08, d: 0.2, x, y: h + 0.05, z });
  };
  // 南北边
  for (let x = -W / 2; x <= W / 2 + 0.01; x += 0.7) {
    post(x, -D / 2);
    post(x, D / 2);
  }
  // 西边
  for (let z = -D / 2 + 0.7; z < D / 2 - 0.01; z += 0.7) post(-W / 2, z);
  // 东边两段（入口 z ∈ [-0.95, 0.95]）
  for (const z of [-2.2, -1.55, -0.95, 0.95, 1.55, 2.2]) {
    post(W / 2, z, z === -0.95 || z === 0.95 ? 1.18 : 0.86);
  }
  // 横栏
  const rails = [
    [-W / 2, -D / 2, W / 2, -D / 2],
    [-W / 2, D / 2, W / 2, D / 2],
    [-W / 2, -D / 2, -W / 2, D / 2],
    [W / 2, -D / 2, W / 2, -0.95],
    [W / 2, 0.95, W / 2, D / 2]
  ];
  for (const [x0, z0, x1, z1] of rails) {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (const y of [0.34, 0.68]) {
      fenceSpecs.push({ w: 0.055, h: 0.11, d: len, x: mx, y, z: mz, ry: ang });
    }
  }
  root.add(mergeBoxes(fenceSpecs, mats.wood));

  // 入口门架 + 匾额（面向东侧来路；M49：阿蘅 1.58m，原 1.05×0.48 匾只到她胸口、顶 2.07m，太小）
  // 新门架：两根 3.0m 方柱（0.24 粗 + 0.40 石础）+ 2.82m 横梁 + 小瓦檐（檐口 2.96m、脊 3.41m）+ 脊木；
  // 「药圃」匾 1.8×0.90（板 1.96×1.06），底边离地 1.86m、顶 2.92m —— 整块匾高过阿蘅头顶 0.34m，总高 2.92m。
  for (const z of [-1.0, 1.0]) {
    addMesh(root, tileUV(new THREE.BoxGeometry(0.40, 0.26, 0.40), 0.6, 0.4), mats.stone, W / 2, 0.13, z);
    addMesh(root, new THREE.BoxGeometry(0.24, 3.0, 0.24), mats.woodDark, W / 2, 1.5, z);
  }
  addMesh(root, new THREE.BoxGeometry(0.22, 0.20, 2.64), mats.woodDark, W / 2, 2.82, 0);
  const gateRoof = makeSmallRoof(mats, tex, 2.9, 0.95, 0.45, 0.30);
  gateRoof.position.set(W / 2 + 0.02, 2.96, 0);
  gateRoof.rotation.y = Math.PI / 2;   // 屋脊沿门宽（Z），两坡朝东西
  root.add(gateRoof);
  addMesh(root, new THREE.BoxGeometry(0.14, 0.12, 3.12), mats.woodDark, W / 2 + 0.02, 3.43, 0);
  const sign = makePlaque(mats, '药圃', 1.8, 0.9);
  sign.position.set(W / 2 + 0.20, 2.24, 0);
  sign.rotation.y = Math.PI / 2;
  root.add(sign);
  // 石灯留在原处 (W/2+0.72, 1.35)：在门架北侧外、离 west 土路中心线 0.68m（> 碰撞 0.30+0.34），
  // 不挡入口/阿蘅/沈婆婆/药圃路；新瓦檐只罩到 z=-0.25，灯在其檐角下但不碰柱。
  const lan = makeStoneLantern(mats, tex, 1.5);
  lan.group.position.set(W / 2 + 0.72, 0, 1.35);
  root.add(lan.group);
  ctx.fx.glows.push(lan.glow);

  // 两畦药草
  const bedZ = [-1.55, 1.55];
  const bedW = 4.0, bedD = 1.1;                 // 土畦 4.0×1.1
  const borderX = 2.02, borderZ = 0.58, borderT = 0.12; // 木边框：x=±2.02 厚 0.12、z=bz±0.58 厚 0.12
  for (const bz of bedZ) {
    addMesh(root, tileUV(new THREE.BoxGeometry(bedW, 0.22, bedD), 2.2, 0.5), mats.soilDark, 0, 0.1, bz);
    // 木边框
    const border = [
      { w: 4.16, h: 0.14, d: borderT, x: 0, y: 0.18, z: bz - borderZ },
      { w: 4.16, h: 0.14, d: borderT, x: 0, y: 0.18, z: bz + borderZ },
      { w: borderT, h: 0.14, d: 1.28, x: -borderX, y: 0.18, z: bz },
      { w: borderT, h: 0.14, d: 1.28, x: borderX, y: 0.18, z: bz }
    ];
    root.add(mergeBoxes(border, mats.wood));
    // 畦内小土垄
    for (let i = -2; i <= 2; i++) {
      addMesh(root, new THREE.CylinderGeometry(0.11, 0.14, 0.1, 6), mats.soil, i * 0.74, 0.24, bz, 0, 0, 0, false, true);
    }
    // 碰撞：土畦 + 木边框真实外沿 = 4.16×1.28（±(2.02+0.06) × bz±(0.58+0.06)；边框顶离地 0.25m 高、在带内）。
    // 旧 4.12×1.24（内缩 2cm）让玩家身体陷进木边框；作物柔软不单独挡。
    pushLocalBox(colliders, g.x, g.z, 0, 0, bz, borderX + borderT / 2, borderZ + borderT / 2, 0, false);
  }

  // 栅栏碰撞（东侧留门）：立柱 0.13 + 柱帽 0.20 → 半宽 0.10；东侧两段按柱帽外沿 z=-2.30..-0.85 / 0.85..2.30。
  // 栅栏高 0.91m（门柱 1.23m）→ 低矮不挡相机。旧版南北/西/东各段都比柱帽外沿短 2cm、东段短 8.5cm。
  const fenceHalf = 0.10;
  pushLocalBox(colliders, g.x, g.z, 0, 0, -D / 2, W / 2 + fenceHalf, fenceHalf, 0, false);
  pushLocalBox(colliders, g.x, g.z, 0, 0, D / 2, W / 2 + fenceHalf, fenceHalf, 0, false);
  pushLocalBox(colliders, g.x, g.z, 0, -W / 2, 0, fenceHalf, D / 2 + fenceHalf, 0, false);
  pushLocalBox(colliders, g.x, g.z, 0, W / 2, -1.575, fenceHalf, 0.725, 0, false);   // z -2.30..-0.85
  pushLocalBox(colliders, g.x, g.z, 0, W / 2, 1.575, fenceHalf, 0.725, 0, false);    // z 0.85..2.30
  // 入口门柱（M49 加粗到 0.24 + 石础 0.40×0.40×0.26；3m 高 → cam:true）：方盒 0.40×0.40（旧 r0.19 盖不住石础四角 0.283）
  for (const z of [-1.0, 1.0]) pushLocalBox(colliders, g.x, g.z, 0, W / 2, z, 0.20, 0.20, 0, true);
  // 石灯（原位，root 局部 (W/2+0.72, 1.35)）：0.764 方盒（旧 r0.30 太小，石顶 0.54 角半径）
  pushLocalBox(colliders, g.x, g.z, 0, W / 2 + 0.72, 1.35, STONE_LANTERN_HALF, STONE_LANTERN_HALF, 0, false);

  // 药草（真实几何实例化）：细长叶片簇
  const bladeGeo = new THREE.BufferGeometry();
  {
    const pos = [], idx = [];
    for (let b = 0; b < 5; b++) {
      const a = b * 1.29 + 0.2;
      const lean = 0.24 + (b % 2) * 0.16;
      const dx = Math.sin(a), dz = Math.cos(a);
      const base = pos.length / 3;
      pos.push(-dz * 0.055, 0, dx * 0.055, dz * 0.055, 0, -dx * 0.055);
      pos.push(dx * lean, 0.52 + (b % 3) * 0.08, dz * lean);
      idx.push(base, base + 1, base + 2);
    }
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bladeGeo.setIndex(idx);
    bladeGeo.computeVertexNormals();
  }
  const herbMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const herbCount = 54;
  const herbs = new THREE.InstancedMesh(bladeGeo, herbMat, herbCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const palette = ['#6f9152', '#7fa35b', '#5d7f49', '#93ad63', '#6b8f5d', '#8aa657'];
  let hi = 0;
  for (const bz of bedZ) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 9; i++) {
        if (hi >= herbCount) break;
        const lx = -1.8 + i * 0.44 + rng.range(-0.08, 0.08);
        const lz = bz + (row - 1) * 0.3 + rng.range(-0.05, 0.05);
        dummy.position.set(lx, 0.22, lz);
        dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
        const sc = rng.range(0.72, 1.22);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        herbs.setMatrixAt(hi, dummy.matrix);
        cTmp.set(palette[(hi + row) % palette.length]);
        herbs.setColorAt(hi, cTmp);
        hi++;
      }
    }
  }
  herbs.count = hi;
  herbs.instanceMatrix.needsUpdate = true;
  if (herbs.instanceColor) herbs.instanceColor.needsUpdate = true;
  herbs.castShadow = false;
  herbs.receiveShadow = true;
  root.add(herbs);
  // 药草花点：紫苏小花、金盏、白花
  {
    const pts = [];
    const cols = [];
    const fp = ['#f4e8c8', '#e8c05a', '#c79bc4', '#f1d9dd', '#fff4dc'];
    const c = new THREE.Color();
    for (let i = 0; i < 46; i++) {
      const bz = bedZ[i % 2];
      const lx = rng.range(-1.85, 1.85), lz = bz + rng.range(-0.38, 0.38);
      pts.push(lx, 0.76 + rng.range(-0.06, 0.12), lz);
      c.set(fp[i % fp.length]);
      cols.push(c.r, c.g, c.b);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    pg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const pm = new THREE.PointsMaterial({
      map: tex.petal, size: 0.3, transparent: true, alphaTest: 0.15, depthWrite: false,
      vertexColors: true, sizeAttenuation: true, toneMapped: false
    });
    const flowers = new THREE.Points(pg, pm);
    flowers.frustumCulled = false;
    root.add(flowers);
  }

  // 畦边陶罐、药篓（都在畦框外：旧版无碰撞，玩家能站进罐/篓里）
  const jar = makeJar(mats, 0.92);
  jar.position.set(2.25, 0.05, -1.35);
  root.add(jar);
  // makeJar(0.92) 实测 0.32*0.92=0.294 + 1cm → 0.30
  pushLocalCircle(colliders, g.x, g.z, 0, 2.25, -1.35, jarRadius(0.92), false);
  const basket = makeBasket(mats);
  basket.position.set(2.32, 0.02, 1.25);
  basket.rotation.y = 0.4;
  root.add(basket);
  // makeBasket 实测 0.305（篓口 0.30 / 提梁外沿 0.305）+ 0.5cm → 0.31
  pushLocalCircle(colliders, g.x, g.z, 0, 2.32, 1.25, basketRadius(1), false);

  mergeStaticMeshes(root);
  return root;
}

/* ============================================================
 * 听泉石 + 小潭 + 林间空地
 * ============================================================ */
export function buildGlade(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const pond = ANCHORS.pond;
  const medit = ANCHORS.medit;
  const root = new THREE.Group();
  ctx.scene.add(root);
  const pondY = heightAt(pond.x, pond.z);
  const meditY = heightAt(medit.x, medit.z);
  const rng = makeRng('spring-glade');

  // 潭底暗色与水面（不参与静态合并，便于流动/涟漪）
  const bed = new THREE.Mesh(new THREE.CircleGeometry(pond.r + 0.22, 40), new THREE.MeshBasicMaterial({ color: 0x243b38 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(pond.x, pondY - 0.04, pond.z);
  bed.userData.noMerge = true;
  root.add(bed);
  const waterMap = tex.water.clone();
  waterMap.repeat.set(2.4, 2.4);
  waterMap.needsUpdate = true;
  const pondMat = new THREE.MeshPhongMaterial({
    map: waterMap, color: 0xb8d8cf, transparent: true, opacity: 0.86,
    shininess: 110, specular: 0xd7efe6, depthWrite: false
  });
  fx.waterMats.push(pondMat);
  const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(pond.r + 0.04, 40), pondMat);
  pondMesh.rotation.x = -Math.PI / 2;
  pondMesh.position.set(pond.x, pondY + 0.045, pond.z);
  pondMesh.renderOrder = 2;
  pondMesh.userData.noMerge = true;
  root.add(pondMesh);
  // 涟漪
  for (let i = 0; i < 3; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: 0xf0fff7, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 36), rm);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pond.x + rng.range(-0.25, 0.25), pondY + 0.06, pond.z + rng.range(-0.25, 0.25));
    ring.scale.setScalar(0.2);
    ring.userData.noMerge = true;
    ring.renderOrder = 3;
    root.add(ring);
    fx.ripples.push({ mesh: ring, phase: i / 3, x: ring.position.x, z: ring.position.z });
  }
  // 潭边卵石
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x898d80, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4;
    const rr = pond.r + 0.1 + rng.range(-0.06, 0.12);
    const rock = new THREE.Mesh(makeRockGeometry(i + 11, 0), rockMat);
    rock.position.set(pond.x + Math.cos(a) * rr, pondY + 0.08, pond.z + Math.sin(a) * rr);
    rock.scale.set(rng.range(0.24, 0.46), rng.range(0.16, 0.3), rng.range(0.26, 0.44));
    rock.rotation.set(0, rng.range(0, 6), 0);
    rock.castShadow = true; rock.receiveShadow = true;
    root.add(rock);
  }
  // 睡莲
  for (const [lx, lz, s] of [[-0.65, 0.25, 0.26], [0.45, 0.55, 0.2], [0.25, -0.55, 0.22]]) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(s, 9), mats.leaf);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(pond.x + lx, pondY + 0.065, pond.z + lz);
    root.add(pad);
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mats.lanternPaper);
    bud.position.set(pond.x + lx + 0.04, pondY + 0.12, pond.z + lz + 0.03);
    root.add(bud);
  }
  // 听泉石：斜立的巨石 + 苔痕
  const stone = new THREE.Mesh(makeRockGeometry(77, 1), new THREE.MeshLambertMaterial({ color: 0x919586, flatShading: true }));
  stone.position.set(medit.x, meditY + 1.05, medit.z);
  stone.scale.set(1.42, 2.15, 1.06);
  stone.rotation.set(0.08, 0.7, -0.12);
  stone.castShadow = true; stone.receiveShadow = true;
  root.add(stone);
  const stone2 = new THREE.Mesh(makeRockGeometry(78, 0), rockMat);
  stone2.position.set(medit.x - 0.9, meditY + 0.36, medit.z + 0.42);
  stone2.scale.set(0.8, 0.62, 0.72);
  stone2.castShadow = true; stone2.receiveShadow = true;
  root.add(stone2);
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 6), mats.moss);
  moss.position.set(medit.x + 0.18, meditY + 1.9, medit.z - 0.12);
  moss.scale.set(1.0, 0.34, 0.8);
  moss.castShadow = false;
  root.add(moss);
  // 石上红绸
  addMesh(root, new THREE.BoxGeometry(0.1, 0.9, 0.035), mats.red, medit.x - 0.58, meditY + 1.48, medit.z + 0.86, 0.1, 0.2, 0.18, false);
  // 碰撞：听泉石实测（makeRockGeometry(77,1) 三角面按离地 0.28–1.90m 裁切 → XZ 凸包 4.68m² → 最小外接旋转盒 5.85m²，
  //   平均空余 5.6cm；空角最大 0.73m 在东南角 (19.06,-0.68)，已被小潭碰撞圈（r1.56 + 0.30 = 1.86）盖住；
  //   旧 r1.02 圆只盖住中心 1/3，巨石东西南北四侧都能穿）。主石高约 3m → cam:true；石脚小石 1.38×1.11 → cam:false。
  pushLocalBox(colliders, medit.x, medit.z, 0, 0.009, -0.085, 1.430, 1.022, -1.802, true);
  // 石脚小石 1.38×1.11（convex hull 最小外接盒）→ cam:false
  pushLocalBox(colliders, medit.x, medit.z, 0, -0.930, 0.410, 0.689, 0.555, -2.931, false);
  // 小潭：水面半径 pond.r+0.04、潭底 pond.r+0.22；碰撞取水面外沿 +2cm（旧 +0.08，多挡 4cm；潭边卵石/睡莲低矮不计）
  colliders.push({ type: 'circle', x: pond.x, z: pond.z, r: pond.r + 0.06, cam: true });

  // 听泉木牌（M49：1.8×0.75，双柱 2.5m ≥2.0m，横梁 2.48m；牌底离地约 1.55m、顶约 2.47m）
  // 原落点 (17.15,-2.72) 放大的 1.8m 匾右缘会贴进听泉石岩体（板缘距岩体仅 0.05m、右柱 0.12m）；
  // 沿 glade 南缘外移约 1.08m 到 (17.2,-3.8)：板缘距岩体 0.33m、柱距 0.51m，离 northE 土路 1.50m、离 medit 见闻点 1.96m。
  {
    const sx = 17.2, sz = -3.8;
    const gy = heightAt(sx, sz);
    const signYaw = -0.48;
    const postX = 0.72, postBaseW = 0.32, postW = 0.16;
    const boardW = 1.8 + 0.16, boardD = 0.10;     // makePlaque(1.8,0.75) 底板 1.96×0.91×0.10
    const signG = new THREE.Group();
    signG.position.set(sx, gy, sz);
    signG.rotation.y = signYaw;
    for (const px of [-postX, postX]) {
      addMesh(signG, tileUV(new THREE.BoxGeometry(postBaseW, 0.18, postBaseW), 0.6, 0.4), mats.stone, px, 0.09, 0);
      addMesh(signG, new THREE.BoxGeometry(postW, 2.5, postW), mats.woodDark, px, 1.25, 0);
    }
    addMesh(signG, new THREE.BoxGeometry(1.92, 0.14, 0.18), mats.wood, 0, 2.48, 0);
    const board = makePlaque(mats, '听泉', 1.8, 0.75);
    board.position.set(0, 1.85, 0.11);
    signG.add(board);
    root.add(signG);
    // 碰撞：双柱石础 0.32×0.32（@±0.72）+ 牌板 1.96×0.10（牌底离地 1.395m <1.90m → 在带内，yaw=牌面 -0.48）。
    // 旧版只在中心给 r0.32 圆：两根柱子、1.96m 宽牌板全漏（板右缘离中心 0.98m）。横梁 2.48m 高不计；cam:false。
    for (const px of [-postX, postX]) pushLocalBox(colliders, sx, sz, signYaw, px, 0, postBaseW / 2, postBaseW / 2, 0, false);
    pushLocalBox(colliders, sx, sz, signYaw, 0, 0.11, boardW / 2, boardD / 2, 0, false);
  }

  // 打坐青石与蒲团
  {
    const sx = 17.0, sz = -1.3;
    const gy = heightAt(sx, sz);
    const slab = new THREE.Group();
    slab.position.set(sx, gy, sz);
    slab.rotation.y = -0.28;
    addMesh(slab, tileUV(new THREE.BoxGeometry(1.85, 0.18, 0.98), 1.4, 0.5), mats.stone, 0, 0.1, 0);
    addMesh(slab, new THREE.BoxGeometry(1.5, 0.1, 0.72), mats.clothTea, 0, 0.24, 0);
    addMesh(slab, new THREE.BoxGeometry(1.56, 0.04, 0.78), mats.clothCream, 0, 0.19, 0);
    root.add(slab);
    // 碰撞：青石面 0.19m + 蒲团 0.29m 高（离地 <0.28m 的可跨低台，与门槛/井台/亭基同口径）→ 不计；
    //       旧版也没有；四周由听泉石/石灯/木牌盒围合。
  }

  // 空地小石灯
  {
    const lx = 15.45, lz = -1.95;
    const gy = groundHeightAt(lx, lz);
    const lan = makeStoneLantern(mats, tex, 1.85);
    lan.group.position.set(lx, gy, lz);
    ctx.scene.add(lan.group);
    fx.glows.push(lan.glow);
    pushStoneLanternCollider(colliders, lx, lz);
  }

  mergeStaticMeshes(root);
  return root;
}

/* ============================================================
 * M48 扩建新区：田块、打谷场、宗祠前庭、听风亭、松林练功场、
 * 后山云台、东岸听泉潭
 * ============================================================ */

/** 低模草丛/稻秧/药草：n 片叶的三角簇（底部 y=0，高 h） */
function makeBladeTuft(blades = 5, h = 0.56, spread = 0.26, width = 0.055) {
  const pos = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * TAU + b * 0.73;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz * width, pz = dx * width;
    const lean = spread * (0.75 + (b % 3) * 0.18);
    const base = pos.length / 3;
    pos.push(px, 0, pz, -px, 0, -pz, dx * lean, h * (0.82 + (b % 2) * 0.24), dz * lean);
    idx.push(base, base + 1, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 田块：稻田 / 菜畦 / 药田 / 茶田（程序化垄、水、作物 + 田埂碰撞；果园交给 world 种树） */
export function buildFields(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const root = new THREE.Group();
  root.name = 'fields';
  ctx.scene.add(root);
  const rng = makeRng('fields-v1');
  const riceSpecs = [], teaSpecs = [], vegSpecs = [], herbSpecs = [];
  const riceCols = ['#7f9c55', '#8fab5e', '#95b064', '#a6b96a', '#b6bd70'];
  const teaCols = ['#4e7045', '#5b7f4f', '#648a55', '#58784a', '#6f925b'];
  const vegCols = ['#6e9a54', '#80a85f', '#93b26b', '#5f8a4a', '#a9bd74'];
  const herbCols = ['#6f9152', '#7fa35b', '#5d7f49', '#93ad63', '#6b8f5d', '#8aa657'];

  // 稻田水面材质（两片田共用；加入 world.fx.waterMats 让水纹流动）
  const paddyMap = tex.water.clone();
  paddyMap.wrapS = THREE.RepeatWrapping;
  paddyMap.wrapT = THREE.RepeatWrapping;
  paddyMap.repeat.set(3.6, 1.8);
  paddyMap.needsUpdate = true;
  const paddyMat = new THREE.MeshPhongMaterial({
    map: paddyMap, color: 0x8aa98b, transparent: true, opacity: 0.68,
    shininess: 90, specular: 0xd9eee0, depthWrite: false, side: THREE.DoubleSide
  });
  fx.waterMats.push(paddyMat);

  for (const f of FIELDS) {
    if (f.kind === 'orchard') continue;
    const gy = groundHeightAt(f.x, f.z);
    const ridgeMat = mats.soilDark;
    // 田土基座 + 四边田埂
    addMesh(root, tileUV(new THREE.BoxGeometry(f.w, 0.16, f.d), f.w / 2.4, f.d / 2.4), mats.soil, f.x, gy + 0.045, f.z);
    const rw = 0.28, rh = 0.26, ry = gy + 0.105;
    addMesh(root, new THREE.BoxGeometry(f.w + rw, rh, rw), ridgeMat, f.x, ry, f.z - f.d / 2);
    addMesh(root, new THREE.BoxGeometry(f.w + rw, rh, rw), ridgeMat, f.x, ry, f.z + f.d / 2);
    addMesh(root, new THREE.BoxGeometry(rw, rh, f.d + rw), ridgeMat, f.x - f.w / 2, ry, f.z);
    addMesh(root, new THREE.BoxGeometry(rw, rh, f.d + rw), ridgeMat, f.x + f.w / 2, ry, f.z);

    if (f.kind === 'rice') {
      // 浅水层（基座顶 gy+0.125，田埂顶 gy+0.235）
      const water = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.4, f.d - 0.4), paddyMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(f.x, gy + 0.145, f.z);
      water.renderOrder = 2;
      water.userData.noMerge = true;
      root.add(water);
    }

    const stepX = f.kind === 'rice' ? 0.56 : f.kind === 'tea' ? 0.74 : f.kind === 'veg' ? 0.52 : 0.55;
    const stepZ = f.kind === 'rice' ? 0.56 : f.kind === 'tea' ? 0.72 : f.kind === 'veg' ? 0.52 : 0.52;
    const inX = 0.62, inZ = 0.58;
    const cols = Math.max(3, Math.floor((f.w - inX * 2) / stepX));
    const rows = Math.max(2, Math.floor((f.d - inZ * 2) / stepZ));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = f.x - f.w / 2 + inX + (c + 0.5) * ((f.w - inX * 2) / cols);
        const z = f.z - f.d / 2 + inZ + (r + 0.5) * ((f.d - inZ * 2) / rows);
        const jx = x + rng.range(-0.1, 0.1), jz = z + rng.range(-0.1, 0.1);
        const rec = {
          x: jx, z: jz, y: gy + (f.kind === 'rice' ? 0.15 : 0.14),
          s: rng.range(0.82, 1.18), rot: rng.range(0, TAU)
        };
        if (f.kind === 'rice') { rec.color = rng.pick(riceCols); rec.s *= rng.range(0.85, 1.0); riceSpecs.push(rec); }
        else if (f.kind === 'tea') { rec.color = rng.pick(teaCols); rec.s = rng.range(0.82, 1.14); teaSpecs.push(rec); }
        else if (f.kind === 'veg') { rec.color = rng.pick(vegCols); vegSpecs.push(rec); }
        else { rec.color = rng.pick(herbCols); herbSpecs.push(rec); }
      }
    }

    // 田块碰撞：田土 + 四边田埂的真实外沿 = (w+rw)×(d+rw)（rw=0.28；旧版内缩 0.12，玩家身体会陷进田埂）。
    // 田埂顶离地 0.235m、田土顶 0.125m（作物柔软不单独挡）→ 低矮，cam:false。
    colliders.push({ type: 'box', x: f.x, z: f.z, hw: f.w / 2 + rw / 2, hd: f.d / 2 + rw / 2, yaw: 0, cam: false });
  }

  // 实例化作物
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const addInstanced = (specs, geo, mat, baseY, cast = false) => {
    if (!specs.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
    specs.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y + baseY, sp.z);
      dummy.rotation.set(0, sp.rot, 0);
      dummy.scale.set(sp.s, sp.s, sp.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      cTmp.set(sp.color).offsetHSL(0, rng.range(-0.025, 0.025), rng.range(-0.035, 0.035));
      mesh.setColorAt(i, cTmp);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  addInstanced(riceSpecs, makeBladeTuft(5, 0.62, 0.27, 0.05), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 0);
  addInstanced(herbSpecs, makeBladeTuft(5, 0.52, 0.22, 0.05), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 0);
  // 茶棵：低矮圆丛（细节 0 的二十面体，压扁）
  {
    const g = new THREE.IcosahedronGeometry(0.42, 0);
    g.scale(1, 0.86, 1);
    g.translate(0, 0.32, 0);
    addInstanced(teaSpecs, g, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 0, true);
  }
  // 菜棵：小圆丛
  {
    const g = new THREE.IcosahedronGeometry(0.25, 0);
    g.scale(1.05, 0.86, 1.05);
    g.translate(0, 0.19, 0);
    addInstanced(vegSpecs, g, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 0, false);
  }

  mergeStaticMeshes(root);
  return root;
}

/** 打谷场：夯土圆场 + 石碾（碌碡/木框/石轨） */
export function buildThreshing(ctx) {
  const { mats, tex, colliders } = ctx;
  const a = ANCHORS.threshing;
  const gy = groundHeightAt(a.x, a.z);
  const root = new THREE.Group();
  root.name = 'threshing-ground';
  ctx.scene.add(root);

  const dirtMat = new THREE.MeshLambertMaterial({ map: tex.dirt, color: 0xd9bd90 });
  const disc = new THREE.Mesh(tileUV(new THREE.CircleGeometry(a.r, 40), 7, 7), dirtMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(a.x, gy + 0.032, a.z);
  disc.receiveShadow = true;
  root.add(disc);
  // 外圈碎石压边
  const edge = new THREE.Mesh(new THREE.RingGeometry(a.r - 0.16, a.r + 0.05, 40), mats.stoneDark);
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(a.x, gy + 0.046, a.z);
  edge.receiveShadow = true;
  root.add(edge);

  // 石碾轨道（石环）
  const track = new THREE.Mesh(tileUV(new THREE.RingGeometry(1.45, 2.25, 36), 3, 1.2), mats.stone);
  track.rotation.x = -Math.PI / 2;
  track.position.set(a.x + 0.1, gy + 0.055, a.z + 0.1);
  track.receiveShadow = true;
  root.add(track);

  // 碌碡（横卧石碾）
  const rx = a.x + 0.24, rz = a.z - 0.1, ry = gy + 0.64;
  const roller = new THREE.Mesh(tileUV(new THREE.CylinderGeometry(0.58, 0.58, 1.5, 14, 1), 1.6, 1.2), mats.stone);
  roller.rotation.z = Math.PI / 2;
  roller.position.set(rx, ry, rz);
  roller.castShadow = true;
  roller.receiveShadow = true;
  root.add(roller);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.11, 14), mats.woodDark);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(rx + sx * 0.78, ry, rz);
    cap.castShadow = true;
    root.add(cap);
  }
  // 木框（两侧夹板 + 横档 + 拖辕）
  const frame = [];
  for (const sz of [-1, 1]) {
    frame.push({ w: 2.85, h: 0.14, d: 0.18, x: rx - 0.05, y: ry + 0.1, z: rz + sz * 0.98 });
  }
  for (const sx of [-1, 1]) {
    frame.push({ w: 0.18, h: 0.14, d: 2.12, x: rx + sx * 1.38, y: ry + 0.1, z: rz });
  }
  for (const sz of [-1, 1]) {
    frame.push({ w: 1.35, h: 0.12, d: 0.14, x: rx + 2.02, y: ry + 0.08, z: rz + sz * 0.56 });
  }
  frame.push({ w: 0.16, h: 0.14, d: 1.25, x: rx + 2.66, y: ry + 0.1, z: rz });
  root.add(mergeBoxes(frame, mats.woodMap));
  // 拖辕前的石墩/木桩（拴牛用）
  addMesh(root, new THREE.BoxGeometry(0.34, 0.62, 0.34), mats.woodDark, rx + 3.05, gy + 0.31, rz + 0.12);
  addMesh(root, tileUV(new THREE.CylinderGeometry(0.38, 0.44, 0.16, 10), 0.8, 0.4), mats.stone, rx + 3.05, gy + 0.08, rz + 0.12);
  // ===== 碰撞（M69 真形）=====
  // 石碾 = 木框（2.85 侧板 @z=±0.98 + 0.18 横档 @x=±1.38，宽 0.18，离地 0.74m → 在带内）
  //        ∪ 碌碡（r0.58×1.5 长 + 两端木帽 r0.63 @±0.78 → x±0.835、z±0.63，均在框内）；
  //        框内空档（碌碡与横档间 0.45m）玩家进不去 → 框外沿一个盒即可：x rx-1.475..rx+1.47、z rz±1.07（旧 r1.52 圆在四角少挡 0.5m、侧面多挡 0.2m）。
  //        拖辕 = 两根 1.35×0.14 纵梁 @z=±0.56 + 前端 0.16×1.25 横档 @x=rx+2.66（离地 0.74~0.80m）→ 分别给盒；
  //        石墩/木桩（0.34 柱 + r0.44 石墩，0.62m 高）→ 圆 r0.44。
  //        石轨（贴地 0.06m 石环）、夯土场、外圈碎石均低矮可走 → 不计；石碾整体 ≤1.22m 高 → cam:false。
  const frameX0 = rx - 0.05 - 2.85 / 2, frameX1 = Math.max(rx - 0.05 + 2.85 / 2, rx + 1.38 + 0.18 / 2);
  const frameZ0 = rz - (0.98 + 0.18 / 2), frameZ1 = rz + (0.98 + 0.18 / 2);
  colliders.push({ type: 'box', x: (frameX0 + frameX1) / 2, z: (frameZ0 + frameZ1) / 2, hw: (frameX1 - frameX0) / 2, hd: (frameZ1 - frameZ0) / 2, yaw: 0, cam: false });
  for (const sz of [-1, 1]) colliders.push({ type: 'box', x: rx + 2.02, z: rz + sz * 0.56, hw: 1.35 / 2, hd: 0.14 / 2, yaw: 0, cam: false });
  colliders.push({ type: 'box', x: rx + 2.66, z: rz, hw: 0.16 / 2, hd: 1.25 / 2, yaw: 0, cam: false });
  colliders.push({ type: 'circle', x: rx + 3.05, z: rz + 0.12, r: 0.44, cam: false });

  mergeStaticMeshes(root);
  return root;
}

/** 陆氏宗祠前庭：石铺月台 + 石灯（宗祠主体由 buildHouse 生成） */
export function buildAncestralCourt(ctx) {
  const { mats, colliders } = ctx;
  const a = ANCHORS.ancestral;
  const gy = groundHeightAt(a.x, a.z);
  const root = new THREE.Group();
  root.name = 'ancestral-court';
  ctx.scene.add(root);
  // 门前石铺（避开门阶；土路止于 z≈24.3）
  addMesh(root, tileUV(new THREE.BoxGeometry(6.4, 0.09, 1.0), 2.8, 0.6), mats.stone, a.x, gy + 0.025, a.z - 4.55);
  addMesh(root, tileUV(new THREE.BoxGeometry(6.0, 0.09, 0.92), 2.8, 0.6), mats.stone, a.x, gy + 0.02, a.z - 3.62);
  // 门前石灯（东西各一，避开土路与石狮）
  addStoneLanternAt(ctx, a.x - 4.7, a.z - 5.9, 1.75);
  addStoneLanternAt(ctx, a.x + 3.5, a.z - 5.8, 1.75);
  mergeStaticMeshes(root);
  return root;
}

/** 听风亭：四柱歇山小亭（可走入），石基、木栏凳、匾额、红灯笼 */
export function buildNorthPavilion(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const p = ANCHORS.northPavilion;
  const gy = groundHeightAt(p.x, p.z);
  const root = new THREE.Group();
  root.position.set(p.x, gy, p.z);
  root.name = 'tingfeng-pavilion';
  ctx.scene.add(root);
  const w = p.w, d = p.d;
  const colX = 2.0, colZ = 1.55, colH = 2.92;

  // 石基与南面石阶
  addMesh(root, tileUV(new THREE.BoxGeometry(w, 0.24, d), 3.2, 0.8), mats.stone, 0, 0.12, 0);
  addMesh(root, tileUV(new THREE.BoxGeometry(2.9, 0.14, 0.56), 1.6, 0.4), mats.stone, 0, 0.09, d / 2 + 0.34);
  addMesh(root, tileUV(new THREE.BoxGeometry(2.4, 0.1, 0.44), 1.4, 0.4), mats.stone, 0, 0.05, d / 2 + 0.76);

  // 四柱 + 柱础（石础 0.44×0.44×0.20、柱身 0.24；柱高 3.3m → 碰撞 0.44 方盒，cam:true；旧 r0.28 盖不住石础四角 0.311、侧面又多挡 0.06m）
  const colBaseW = 0.44, colW = 0.24;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(root, tileUV(new THREE.BoxGeometry(colBaseW, 0.2, colBaseW), 0.6, 0.4), mats.stone, sx * colX, 0.3, sz * colZ);
      addMesh(root, new THREE.BoxGeometry(colW, colH, colW), mats.woodDark, sx * colX, 0.4 + colH / 2, sz * colZ);
      pushLocalBox(colliders, p.x, p.z, 0, sx * colX, sz * colZ, colBaseW / 2, colBaseW / 2, 0, true);
    }
  }
  // 额枋：下枋 + 上枋
  for (const y of [2.62, 3.24]) {
    addMesh(root, new THREE.BoxGeometry(w - 0.3, 0.17, 0.18), mats.woodDark, 0, y, colZ);
    addMesh(root, new THREE.BoxGeometry(w - 0.3, 0.17, 0.18), mats.woodDark, 0, y, -colZ);
    addMesh(root, new THREE.BoxGeometry(0.18, 0.17, d - 0.5), mats.woodDark, colX, y, 0);
    addMesh(root, new THREE.BoxGeometry(0.18, 0.17, d - 0.5), mats.woodDark, -colX, y, 0);
  }
  // 雀替
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(root, new THREE.BoxGeometry(0.12, 0.3, 0.42), mats.wood, sx * (colX - 0.24), 2.4, sz * (colZ - 0.2), 0.4 * sz, 0, 0, false);
    }
  }

  // 瓦顶：四角攒尖（四坡）
  const roofG = new THREE.ConeGeometry(3.95, 1.66, 4, 1, false);
  roofG.rotateY(Math.PI / 4);
  tileUV(roofG, 5, 2.6);
  const roof = new THREE.Mesh(roofG, mats.roof);
  roof.position.y = 3.36 + 0.83;
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);
  // 檐口封檐板（方形一圈）
  const eave = 2.72;
  for (const sz of [-1, 1]) addMesh(root, new THREE.BoxGeometry(eave * 2, 0.14, 0.2), mats.woodDark, 0, 3.38, sz * eave);
  for (const sx of [-1, 1]) addMesh(root, new THREE.BoxGeometry(0.2, 0.14, eave * 2), mats.woodDark, sx * eave, 3.38, 0);
  // 四角翘檐 + 宝顶
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(root, new THREE.BoxGeometry(0.62, 0.12, 0.16), mats.woodDark, sx * (eave + 0.16), 3.46, sz * (eave - 0.02), 0, sx * sz * 0.5, sx * 0.42);
      addMesh(root, new THREE.ConeGeometry(0.1, 0.38, 4), mats.roof, sx * (eave + 0.42), 3.64, sz * eave, 0, sx * 0.5, sx * 0.35);
    }
  }
  addMesh(root, new THREE.CylinderGeometry(0.09, 0.13, 0.34, 8), mats.gold, 0, 5.06, 0);
  addMesh(root, new THREE.SphereGeometry(0.19, 10, 8), mats.gold, 0, 5.3, 0);

  // 匾额与红灯笼（M49：2.0×0.8，板 2.16×0.96；实测板底离地 2.67m、顶 3.63m（匾面 2.75~3.55m），
  // 亭瓦面在匾处 4.16m、净空 0.53m；灯笼仍在外侧 ±1.55，不压匾）
  const plaque = makePlaque(mats, '听风亭', 2.0, 0.8);
  plaque.position.set(0, 3.0, colZ + 0.14);
  root.add(plaque);
  for (const sx of [-1, 1]) {
    const lan = makeLantern(mats, tex, { red: true, scale: 0.82, glowSize: 1.5 });
    lan.group.position.set(sx * 1.55, 2.72, colZ + 0.12);
    root.add(lan.group);
    fx.glows.push(lan.glow);
  }

  // 亭内木凳：北侧长凳 + 东西短凳（可坐；碰撞留出中间通道）
  // 碰撞=凳面真实外沿 bw×bd（凳腿在凳面投影内；旧版长凳深/短凳宽各多给 0.05m 空气）。
  const benchSpecs = [];
  const benchAt = (lx, lz, bw, bd) => {
    benchSpecs.push({ w: bw, h: 0.11, d: bd, x: lx, y: 0.66, z: lz });
    for (const sxx of [-1, 1]) {
      if (bw > bd) benchSpecs.push({ w: 0.12, h: 0.44, d: bd - 0.08, x: lx + sxx * (bw / 2 - 0.18), y: 0.43, z: lz });
      else benchSpecs.push({ w: bw - 0.08, h: 0.44, d: 0.12, x: lx, y: 0.43, z: lz + sxx * (bd / 2 - 0.18) });
    }
    pushLocalBox(colliders, p.x, p.z, 0, lx, lz, bw / 2, bd / 2, 0, false);
  };
  benchAt(0, -1.28, 2.35, 0.42);
  benchAt(-1.66, 0.3, 0.42, 1.55);
  benchAt(1.66, 0.3, 0.42, 1.55);
  root.add(mergeBoxes(benchSpecs, mats.woodMap));

  // 亭前石灯（东西各一，土路从中间进亭）
  addStoneLanternAt(ctx, p.x - 2.75, p.z + 3.05, 1.75);
  addStoneLanternAt(ctx, p.x + 2.75, p.z + 3.05, 1.75);

  mergeStaticMeshes(root);
  return root;
}

/** 松林练功场：夯土场 + 石锁（木人桩/兵器架由 Tripo 道具补充） */
export function buildNorthTraining(ctx) {
  const { mats, tex, colliders } = ctx;
  const a = ANCHORS.northTrain;
  const gy = groundHeightAt(a.x, a.z);
  const root = new THREE.Group();
  root.name = 'pine-training';
  ctx.scene.add(root);

  const dirtMat = new THREE.MeshLambertMaterial({ map: tex.dirt, color: 0xd3b98c });
  const disc = new THREE.Mesh(tileUV(new THREE.CircleGeometry(3.2, 36), 5, 5), dirtMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(a.x, gy + 0.028, a.z);
  disc.receiveShadow = true;
  root.add(disc);
  const edge = new THREE.Mesh(new THREE.RingGeometry(3.02, 3.2, 36), mats.stoneDark);
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(a.x, gy + 0.04, a.z);
  root.add(edge);

  // 石锁 ×2（石砣 + 提梁）
  for (const [lx, lz, yaw, sc] of [[-15.0, -27.8, 0.35, 1.0], [-14.55, -28.35, 1.05, 0.9]]) {
    const g = new THREE.Group();
    g.position.set(lx, gy + 0.04, lz);
    g.rotation.y = yaw;
    g.scale.setScalar(sc);
    // 碰撞：石砣 0.62×0.36（提梁 0.18+0.045=0.225 < 0.31，在砣内），按 yaw 旋转盒（旧 r0.38 圆侧面多挡 0.17m、长边又少 0.06m）
    const lockW = 0.62, lockD = 0.36;
    addMesh(g, tileUV(new THREE.BoxGeometry(lockW, 0.32, lockD), 0.6, 0.4), mats.stone, 0, 0.17, 0);
    addMesh(g, new THREE.TorusGeometry(0.18, 0.045, 5, 10, Math.PI), mats.stoneDark, 0, 0.33, 0);
    addMesh(g, new THREE.BoxGeometry(0.2, 0.1, 0.1), mats.stoneDark, 0, 0.32, 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    root.add(g);
    colliders.push({ type: 'box', x: lx, z: lz, hw: (lockW / 2) * sc, hd: (lockD / 2) * sc, yaw, cam: false });
  }
  addStoneLanternAt(ctx, -16.25, -27.25, 1.7);
  mergeStaticMeshes(root);
  return root;
}

/** 后山云台：青石铺地 + 短石栏 + 石灯 + “登高望远”石碑（长凳由 Tripo 道具补充） */
export function buildNorthView(ctx) {
  const { mats, colliders } = ctx;
  const a = ANCHORS.northView;
  const gy = groundHeightAt(a.x, a.z);
  const root = new THREE.Group();
  root.name = 'backhill-view';
  ctx.scene.add(root);

  // 低石铺台（贴地，不抬脚）
  addMesh(root, tileUV(new THREE.CylinderGeometry(2.2, 2.32, 0.1, 24), 3.0, 0.5), mats.stone, a.x, gy + 0.045, a.z);
  // 外圈压石：东南留出上坡口；A 阶段北面让给登仙阶口（z -38.7..-39.0 一段不压石）
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * TAU + 0.2;
    if (Math.cos(ang) > 0.55 && Math.sin(ang) > 0.35) continue; // 东南留出上坡口
    if (Math.sin(ang) < -0.55 && Math.abs(Math.cos(ang)) < 0.85) continue; // 北面登仙阶口
    const rx = a.x + Math.cos(ang) * 2.4, rz = a.z + Math.sin(ang) * 2.4;
    addMesh(root, tileUV(new THREE.BoxGeometry(0.56, 0.18, 0.38), 0.6, 0.4), i % 2 ? mats.stone : mats.stoneDark, rx, gy + 0.09, rz, 0, -ang, 0);
  }
  // 短石栏柱：北面只留登仙阶口两侧望柱，西/东各二，南面留口（A 阶段把原北侧三柱移开、
  // 让出 3.9m 登仙阶口；云台->石阶->牌坊连通）
  // 碰撞：望柱 0.22 + 柱头 0.32×0.32（离地 0.78–0.90m，在带内）→ 方盒 0.32×0.32（柱头半边 0.16；旧 r0.28 每边多挡 0.12m）。
  const railPostW = 0.22, railCapW = 0.32;
  for (const [lx, lz] of [[-2.15, -1.55], [2.15, -1.55], [-1.95, -0.55], [-1.95, 0.6], [1.95, -0.55], [1.95, 0.6]]) {
    const wx = a.x + lx, wz = a.z + lz;
    addMesh(root, new THREE.BoxGeometry(railPostW, 0.78, railPostW), mats.stone, wx, gy + 0.42, wz);
    addMesh(root, new THREE.BoxGeometry(railCapW, 0.12, railCapW), mats.stoneDark, wx, gy + 0.84, wz);
    colliders.push({ type: 'box', x: wx, z: wz, hw: railCapW / 2, hd: railCapW / 2, yaw: 0, cam: false });
  }
  // 云台石碑：面向来路（南），正面刻“登高望远”（M49：碑身随匾放大——匾 1.8×0.72、板 1.96×0.88，
  // 碑身 2.02×1.85、碑座 1.9×0.7、碑帽 2.2；实测板底离地 1.27m、顶 2.15m（匾面 1.35~2.07m），碑帽顶 2.63m）
  // A 阶段：原碑在云台北缘 (-14.6,-38.15)，正挡登仙阶口；东移 3.2m 至云台东肩 (-11.4,-37.0)，仍面朝来路。
  {
    const sx = a.x + 3.2, sz = a.z - 0.45;
    const baseW = 1.9, baseD = 0.7, bodyW = 2.02, bodyD = 0.28, capW = 2.2, capD = 0.42, trimW = 2.16, trimD = 0.44;
    addMesh(root, tileUV(new THREE.BoxGeometry(baseW, 0.26, baseD), 0.8, 0.4), mats.stoneDark, sx, gy + 0.22, sz);
    addMesh(root, tileUV(new THREE.BoxGeometry(bodyW, 1.85, bodyD), 1.4, 1.5), mats.stone, sx, gy + 1.22, sz);
    addMesh(root, new THREE.BoxGeometry(capW, 0.2, capD), mats.stoneDark, sx, gy + 2.25, sz);
    addMesh(root, new THREE.BoxGeometry(trimW, 0.14, trimD), mats.stoneDark, sx, gy + 0.45, sz, 0, 0, 0, false);
    const plaque = makePlaque(mats, '登高望远', 1.8, 0.72);
    plaque.position.set(sx, gy + 1.43, sz + 0.16);
    root.add(plaque);
    // 碰撞：碑座/碑身/下压条在 0.28–1.90m 带内（碑帽 2.15–2.35m 不计）；外沿 = 下压条 2.16 宽 × 碑座 0.70 深
    //       → 方盒 2.16×0.70 @ (sx,sz)（旧 r0.82 圆：前后多挡 0.47m、左右又少盖 0.31m）；碑高 2.35m → cam:true。
    colliders.push({ type: 'box', x: sx, z: sz, hw: trimW / 2, hd: baseD / 2, yaw: 0, cam: true });
  }
  addStoneLanternAt(ctx, a.x - 1.9, a.z + 0.75, 1.75);
  addStoneLanternAt(ctx, a.x + 1.75, a.z + 0.8, 1.75);
  mergeStaticMeshes(root);
  return root;
}

/** 听泉潭：上游水潭 + 潭边卵石/睡莲/涟漪 + 小木栈桥（西岸） */
export function buildEastPond(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const p = ANCHORS.eastPond;
  const gy = heightAt(p.x, p.z);
  const root = new THREE.Group();
  root.name = 'tingquan-pond';
  ctx.scene.add(root);
  const rng = makeRng('east-pond');

  // 潭底 + 水面
  const bed = new THREE.Mesh(new THREE.CircleGeometry(p.r + 0.22, 44), new THREE.MeshBasicMaterial({ color: 0x213c39 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(p.x, gy - 0.035, p.z);
  bed.userData.noMerge = true;
  root.add(bed);
  const waterMap = tex.water.clone();
  waterMap.repeat.set(3.4, 3.4);
  waterMap.needsUpdate = true;
  const pondMat = new THREE.MeshPhongMaterial({
    map: waterMap, color: 0xaed2c8, transparent: true, opacity: 0.88,
    shininess: 118, specular: 0xdff5ec, depthWrite: false
  });
  fx.waterMats.push(pondMat);
  const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(p.r + 0.04, 44), pondMat);
  pondMesh.rotation.x = -Math.PI / 2;
  pondMesh.position.set(p.x, gy + 0.05, p.z);
  pondMesh.renderOrder = 2;
  pondMesh.userData.noMerge = true;
  root.add(pondMesh);
  // 涟漪
  for (let i = 0; i < 4; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: 0xf0fff7, transparent: true, opacity: 0.34, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.96, 36), rm);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x + rng.range(-1.5, 1.5), gy + 0.07, p.z + rng.range(-1.2, 1.2));
    ring.scale.setScalar(0.25);
    ring.userData.noMerge = true;
    ring.renderOrder = 3;
    root.add(ring);
    fx.ripples.push({ mesh: ring, phase: i / 4, x: ring.position.x, z: ring.position.z });
  }
  // 潭边卵石（西侧栈桥口留空）
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x898d80, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * TAU + 0.3;
    if (Math.abs(ang - Math.PI) < 0.46) continue; // 西侧留栈桥
    const rr = p.r + 0.08 + rng.range(-0.08, 0.16);
    const rock = new THREE.Mesh(makeRockGeometry(i + 31, 0), rockMat);
    rock.position.set(p.x + Math.cos(ang) * rr, gy + 0.07, p.z + Math.sin(ang) * rr);
    rock.scale.set(rng.range(0.24, 0.52), rng.range(0.16, 0.32), rng.range(0.26, 0.5));
    rock.rotation.set(0, rng.range(0, 6), 0);
    rock.castShadow = true; rock.receiveShadow = true;
    root.add(rock);
  }
  // 睡莲
  for (const [lx, lz, s] of [[-1.1, 0.8, 0.3], [0.4, 1.3, 0.24], [1.2, -0.6, 0.28], [0.7, 0.4, 0.2], [-0.4, -1.1, 0.22]]) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(s, 9), mats.leaf);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(p.x + lx, gy + 0.075, p.z + lz);
    root.add(pad);
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mats.lanternPaper);
    bud.position.set(p.x + lx + 0.04, gy + 0.13, p.z + lz + 0.03);
    root.add(bud);
  }
  // 小木栈桥（西岸伸入潭中；观景用，不改变可行走判定）
  {
    const deckY = gy + 0.17;
    const planks = [];
    for (let i = 0; i < 7; i++) {
      planks.push({ w: 0.36, h: 0.08, d: 1.5, x: 25.65 + i * 0.34, y: deckY, z: p.z, rx: 0, ry: 0, rz: 0 });
    }
    planks.push({ w: 2.3, h: 0.12, d: 0.14, x: 26.55, y: deckY - 0.1, z: p.z - 0.62 });
    planks.push({ w: 2.3, h: 0.12, d: 0.14, x: 26.55, y: deckY - 0.1, z: p.z + 0.62 });
    root.add(mergeBoxes(planks, mats.woodMap));
    for (const [px, pz] of [[25.75, p.z - 0.64], [25.75, p.z + 0.64], [27.55, p.z - 0.64], [27.55, p.z + 0.64]]) {
      addMesh(root, new THREE.CylinderGeometry(0.065, 0.08, 0.9, 6), mats.woodDark, px, deckY - 0.34, pz);
    }
    // 栈桥头木桩
    addMesh(root, new THREE.CylinderGeometry(0.07, 0.09, 0.72, 6), mats.woodDark, 25.7, deckY + 0.42, p.z - 0.66);
    addMesh(root, new THREE.CylinderGeometry(0.07, 0.09, 0.72, 6), mats.woodDark, 25.7, deckY + 0.42, p.z + 0.66);
    addMesh(root, new THREE.SphereGeometry(0.085, 6, 5), mats.woodDark, 25.7, deckY + 0.8, p.z - 0.66);
    addMesh(root, new THREE.SphereGeometry(0.085, 6, 5), mats.woodDark, 25.7, deckY + 0.8, p.z + 0.66);
  }
  // 碰撞：水面半径 p.r+0.04、潭底 p.r+0.22 → 取水面外沿 +2cm = p.r+0.06（旧 +0.12 多挡 6cm）。
  // 潭边卵石/睡莲低矮不计；木栈桥按原注释「观景用，不改变可行走判定」不设碰撞（水面圆仍挡在桥头前）。
  colliders.push({ type: 'circle', x: p.x, z: p.z, r: p.r + 0.06, cam: true });
  addStoneLanternAt(ctx, 24.4, -9.5, 1.8);
  mergeStaticMeshes(root);
  return root;
}

/* ============================================================
 * A 阶段（M51）：青崖宗山门 / 外门石作
 *   登仙阶：26 步（8+9+9）三段两平台、踏步 0.50m、级高 0.186m；两侧垂带石 + 石栏柱 + 石灯；
 *   外门广场：20.2×20.6m 青石铺地（边石、中央神道、香炉剑纹圆台）；
 *   正殿月台 13.6×6.8m；试剑石方座；演武场 r6.4 石裙 + 剑纹场心 + 过门石；
 *   执事堂/藏经阁/弟子居/钟楼 4 条石板路飘带（PATHS 中 stone:true 且非 noRibbon）。
 *   Tripo 建筑/道具在 props.js 落位；本函数只做程序化石作、石灯与对应碰撞。
 * ============================================================ */
export function buildSect(ctx) {
  const { mats, tex, colliders } = ctx;
  const T = SECT_TERRACE;
  const Y = T.y;              // 台地 5.00
  const TOP = Y + 0.04;       // 铺地顶面 5.04
  const S = T.stair;
  const A = ANCHORS.sectArena;
  const P = Object.fromEntries(SECT_PAVING.map((p) => [p.id, p]));
  const root = new THREE.Group();
  root.name = 'qingya-sect';
  ctx.scene.add(root);

  // ---- 石材 ----
  const paveMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xe4dfcc });
  const courtMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xd8d3be });
  const borderMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0x9d9a88 });
  const stepMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xdcd6c1 });
  const padMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xc6c1ac });
  const seamMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0x8f8d7d });

  const paveBox = (mat, x0, x1, z0, z1, top = TOP, thick = 0.10) => {
    const w = x1 - x0, d = z1 - z0;
    const geo = tileUV(new THREE.BoxGeometry(w, thick, d), w / 2.4, d / 2.4);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, top - thick / 2, (z0 + z1) / 2);
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const rect = (p, mat, dy = 0, thick = 0.10) => paveBox(mat, p.x0, p.x1, p.z0, p.z1, TOP + dy, thick);
  // 边石（薄条，顶面比铺地高 2cm；脚感无感）
  const border = [];
  const addEdgeX = (x0, x1, z, w = 0.32) => border.push({ w: x1 - x0, h: 0.07, d: w, x: (x0 + x1) / 2, y: TOP - 0.015, z });
  const addEdgeZ = (z0, z1, x, w = 0.32) => border.push({ w, h: 0.07, d: z1 - z0, x, y: TOP - 0.015, z: (z0 + z1) / 2 });

  // ---- 1) 外门广场（x -25..-4.8 / z -74.6..-54.0）----
  rect(P.plaza, paveMat);
  // 广场边石：南边让开登仙阶口（x -16.5..-12.7）；北边让开殿前月台口（月台 x -21.4..-7.8 直接相接）
  addEdgeX(-25.34, -16.55, -53.84);
  addEdgeX(-12.65, -4.46, -53.84);
  addEdgeX(-25.34, -21.5, -74.76);
  addEdgeX(-7.7, -4.46, -74.76);
  addEdgeZ(-74.6, -54.0, -25.16);
  addEdgeZ(-74.6, -54.0, -4.64);
  // 中央神道（牌坊内 → 月台，宽 2.6m，略高 6mm）
  paveBox(stepMat, -15.9, -13.3, -74.6, -56.1, TOP + 0.006, 0.08);
  // 香炉圆台（剑纹石雕圆盘 + 压石圈）：广场正中，青铜大香炉压在其上
  {
    const cx = ANCHORS.sectPlaza.x, cz = ANCHORS.sectPlaza.z;
    const medMat = new THREE.MeshLambertMaterial({ map: tex.arena, color: 0xcdc4aa });
    const med = new THREE.Mesh(new THREE.CircleGeometry(2.75, 56), medMat);
    med.rotation.x = -Math.PI / 2;
    med.position.set(cx, TOP + 0.012, cz);
    med.receiveShadow = true;
    root.add(med);
    const ring = new THREE.Mesh(tileUV(new THREE.RingGeometry(2.75, 3.12, 56, 1), 18, 1), borderMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, TOP + 0.014, cz);
    ring.receiveShadow = true;
    root.add(ring);
  }

  // ---- 2) 正殿前月台（x -21.4..-7.8 / z -81.4..-74.6）----
  rect(P.hallCourt, courtMat, -0.002);
  addEdgeX(P.hallCourt.x0 - 0.2, -15.9, -74.76);
  addEdgeX(-13.3, P.hallCourt.x1 + 0.2, -74.76);
  addEdgeZ(P.hallCourt.z0, P.hallCourt.z1, P.hallCourt.x0 - 0.16);
  addEdgeZ(P.hallCourt.z0, P.hallCourt.z1, P.hallCourt.x1 + 0.16);

  // ---- 3) 试剑石座（2.6m 方石台）----
  rect(P.stelePad, padMat, 0.006, 0.12);
  addEdgeX(P.stelePad.x0 - 0.14, P.stelePad.x1 + 0.14, P.stelePad.z1 + 0.14, 0.24);
  addEdgeX(P.stelePad.x0 - 0.14, P.stelePad.x1 + 0.14, P.stelePad.z0 - 0.14, 0.24);

  // ---- 4) 演武场（r 6.4 石圈 + 剑纹场心 + 过门石）----
  {
    rect(P.arenaEntry, courtMat, 0.008);
    // 台沿石裙（低矮石圈，压住场心圆盘边缘）
    const skirt = new THREE.Mesh(
      tileUV(new THREE.CylinderGeometry(A.r, A.r + 0.36, 0.11, 64, 1, true), 18, 0.3),
      borderMat
    );
    skirt.position.set(A.x, Y + 0.02, A.z);
    skirt.castShadow = false;
    skirt.receiveShadow = true;
    root.add(skirt);
    // 场心：复用问剑台剑纹贴图，压暖色（夯土/青石感），与村中问剑台区分
    const arenaMat = new THREE.MeshLambertMaterial({ map: tex.arena, color: 0xd8c8a8 });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(A.r - 0.04, 64), arenaMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(A.x, TOP + 0.012, A.z);
    disc.receiveShadow = true;
    root.add(disc);
    // 外沿压石圈
    const rim = new THREE.Mesh(tileUV(new THREE.RingGeometry(A.r - 0.34, A.r + 0.04, 64, 1), 22, 1), borderMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(A.x, TOP + 0.018, A.z);
    rim.receiveShadow = true;
    root.add(rim);
  }

  // ---- 5) 登仙阶（26 步 8+9+9，两平台 1.1m；垂带石 + 石栏柱）----
  {
    const rise = (S.endY - S.startY) / S.steps;
    const postSpecs = [];
    const curbSpecs = [];
    // 石栏柱：两平台两端 + 登阶顶；两侧各一
    for (const z of [-42.9, -44.0, -48.5, -49.6, -53.95]) {
      for (const sx of [-1, 1]) postSpecs.push({ x: S.x + sx * (S.halfW + 0.21), z });
    }
    // 石阶踏步
    for (const f of S.flights) {
      for (let i = 0; i < f.steps; i++) {
        const top = f.y0 + rise * (i + 1);
        const zc = f.z0 - (i + 0.5) * S.tread;
        const geo = tileUV(new THREE.BoxGeometry(S.halfW * 2, 0.42, S.tread + 0.035), 3.4, 0.5);
        const m = new THREE.Mesh(geo, stepMat);
        m.position.set(S.x, top - 0.21, zc);
        m.castShadow = true;
        m.receiveShadow = true;
        root.add(m);
      }
      // 垂带石（两侧斜梁，贴合台阶坡度）
      const len = Math.abs(f.z1 - f.z0);
      const dy = rise * f.steps;
      const rx = Math.atan2(dy, len);
      const slopeLen = Math.hypot(len, dy) + 0.16;
      for (const sx of [-1, 1]) {
        curbSpecs.push({
          w: 0.34, h: 0.28, d: slopeLen,
          x: S.x + sx * (S.halfW + 0.17),
          y: (f.y0 + f.y1) / 2 + 0.11,
          z: (f.z0 + f.z1) / 2,
          rx, ry: 0, rz: 0, tile: [1.6, 0.3]
        });
      }
    }
    // 两处歇脚平台
    for (const l of S.landings) {
      const len = l.z0 - l.z1;
      const geo = tileUV(new THREE.BoxGeometry(S.halfW * 2 + 0.68, 0.34, len + 0.06), 3.6, 0.5);
      const m = new THREE.Mesh(geo, stepMat);
      m.position.set(S.x, l.y + 0.02 - 0.17, (l.z0 + l.z1) / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      for (const sx of [-1, 1]) {
        curbSpecs.push({
          w: 0.34, h: 0.30, d: len + 0.10,
          x: S.x + sx * (S.halfW + 0.17), y: l.y + 0.16, z: (l.z0 + l.z1) / 2
        });
      }
    }
    // 石栏望柱（方形石柱 + 柱头 + 四坡小尖）；柱脚随地形/台阶高度
    // 碰撞：柱身 0.28 + 柱头 0.40×0.40（柱头离地 0.815–0.945m，在带内）→ 方盒 0.40×0.40；
    //       柱高 1.3m（望柱）→ cam:false；旧 r0.24 盖不住柱头四角 0.283、且柱身每边少 0.10m。
    const stairPostW = 0.28, stairCapW = 0.40;
    for (const p of postSpecs) {
      const gy = groundHeightAt(p.x, p.z);
      const g = new THREE.Group();
      g.position.set(p.x, gy - 0.04, p.z);
      addMesh(g, tileUV(new THREE.BoxGeometry(stairPostW, 0.86, stairPostW), 0.4, 0.6), mats.stone, 0, 0.43, 0);
      addMesh(g, new THREE.BoxGeometry(stairCapW, 0.13, stairCapW), mats.stoneDark, 0, 0.92, 0);
      addMesh(g, new THREE.ConeGeometry(0.15, 0.24, 4), mats.stone, 0, 1.10, 0, 0, Math.PI / 4, 0);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      root.add(g);
      colliders.push({ type: 'box', x: p.x, z: p.z, hw: stairCapW / 2, hd: stairCapW / 2, yaw: 0, cam: false });
    }
    root.add(mergeBoxes(curbSpecs, mats.stone));
  }

  // ---- 6) 石板路飘带（执事堂 / 藏经阁 / 弟子居 / 钟楼；宽 1.8~2.2）----
  {
    const ribbon = (path, halfW, yOff, mat, vScale) => {
      const pts = samplePolyline(path.pts, 0.55);
      const pos = [], uvs = [], idx = [];
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;
        if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const lx = p.x + nx * halfW, lz = p.z + nz * halfW;
        const rx = p.x - nx * halfW, rz = p.z - nz * halfW;
        pos.push(lx, groundHeightAt(lx, lz) + yOff, lz, rx, groundHeightAt(rx, rz) + yOff, rz);
        uvs.push(0, dist / vScale, (halfW * 2) / 1.7, dist / vScale);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
      root.add(mesh);
    };
    let k = 0;
    for (const p of PATHS) {
      if (!p.stone || p.noRibbon) continue;
      const hw = p.w * 0.5;
      ribbon(p, hw + 0.11, 0.050 + 0.002 * (k % 3), seamMat, 2.2);   // 深色边石（略宽、略低）
      ribbon(p, hw, 0.057 + 0.002 * (k % 3), padMat, 1.9);           // 主石板（浅色）
      k++;
    }
  }

  // ---- 7) 登仙阶石灯（两处平台两侧各一，共 4 盏）----
  for (const [x, z] of [[-17.6, -43.45], [-11.6, -43.45], [-17.6, -49.05], [-11.6, -49.05]]) {
    addStoneLanternAt(ctx, x, z, 1.75);
  }

  // ---- 8) 边石合并 ----
  root.add(mergeBoxes(border, borderMat, { cast: false, receive: true }));

  mergeStaticMeshes(root);
  return root;
}

/* ============================================================
 * 零散摆件与石灯
 * ============================================================ */
function addStoneLanternAt(ctx, x, z, glowSize = 1.55) {
  const gy = groundHeightAt(x, z);
  const lan = makeStoneLantern(ctx.mats, ctx.tex, glowSize);
  lan.group.position.set(x, gy - 0.02, z);
  ctx.scene.add(lan.group);
  ctx.fx.glows.push(lan.glow);
  pushStoneLanternCollider(ctx.colliders, x, z);
}

function buildMisc(ctx) {
  const { mats, tex, scene, colliders, fx } = ctx;

  // 石灯：村路三处（听泉径石灯在 buildGlade 内）
  addStoneLanternAt(ctx, -11.2, 9.9);
  addStoneLanternAt(ctx, 6.75, 5.0);
  addStoneLanternAt(ctx, 14.55, 4.35);
  // M48 新区路口石灯：村北松林岔口 / 东岸茶田东缘 / 果园入口
  addStoneLanternAt(ctx, -8.3, -25.1);
  addStoneLanternAt(ctx, 33.5, 17.3);
  addStoneLanternAt(ctx, -33.4, 0.9);

  // 老槐旁石凳
  {
    const gy = heightAt(-9.5, -6.0);
    const benchW = 1.55, benchD = 0.46, benchYaw = 0.72;   // 凳面 1.55×0.46；凳腿在投影内
    const bench = makeStoneBench(mats, benchW);
    bench.position.set(-9.5, gy, -6.0);
    bench.rotation.y = benchYaw;
    scene.add(bench);
    // 碰撞：凳面真实外沿 1.55×0.46 旋转盒（旧 r0.86 圆两侧各多挡 0.63m、四角又漏 0.05m）；凳高 0.50m → cam:false
    colliders.push({ type: 'box', x: -9.5, z: -6.0, hw: benchW / 2, hd: benchD / 2, yaw: benchYaw, cam: false });
    mergeStaticMeshes(bench);
  }
  // 井边石凳
  {
    const gy = heightAt(-1.55, -5.1);
    const benchW = 1.45, benchD = 0.46, benchYaw = 0.45;
    const bench = makeStoneBench(mats, benchW);
    bench.position.set(-1.55, gy, -5.1);
    bench.rotation.y = benchYaw;
    scene.add(bench);
    colliders.push({ type: 'box', x: -1.55, z: -5.1, hw: benchW / 2, hd: benchD / 2, yaw: benchYaw, cam: false });
    mergeStaticMeshes(bench);
  }
  // 溪边小舟（泊在西岸）
  {
    const x = 10.3, z = 8.6;
    const boat = new THREE.Group();
    boat.position.set(x, -0.19, z);
    boat.rotation.y = 0.26;
    // 船身：两头上翘的简化木船
    addMesh(boat, new THREE.BoxGeometry(2.6, 0.26, 0.86), mats.woodDark, 0, 0.1, 0);
    addMesh(boat, new THREE.BoxGeometry(2.95, 0.14, 0.68), mats.woodMap, 0, 0.26, 0);
    addMesh(boat, new THREE.BoxGeometry(0.5, 0.2, 0.72), mats.woodDark, -1.45, 0.34, 0, 0, 0, 0.38);
    addMesh(boat, new THREE.BoxGeometry(0.5, 0.2, 0.72), mats.woodDark, 1.45, 0.34, 0, 0, 0, -0.38);
    addMesh(boat, new THREE.BoxGeometry(1.7, 0.08, 0.24), mats.wood, 0, 0.38, 0.02);
    addMesh(boat, new THREE.CylinderGeometry(0.028, 0.028, 2.5, 5), mats.wood, 0.2, 0.46, -0.38, 0.16, 0.4, 1.16);
    scene.add(boat);
    mergeStaticMeshes(boat);
  }
  // 桥头小木箱
  {
    const crateW = 0.56, crateH = 0.46, crateYaw = 0.4;   // 箱体 0.56×0.56；上下压条 0.60×0.60（箱体+0.04）
    const crate = makeCrate(mats, crateW, crateH, crateW);
    const wx = 5.15, wz = 2.15;
    crate.position.set(wx, groundHeightAt(wx, wz), wz);
    crate.rotation.y = crateYaw;
    scene.add(crate);
    // 碰撞：压条外沿 0.60×0.60 旋转盒（旧 r0.42 圆四边多挡 0.12m、四角又漏 0.004m）；箱高 0.48m → cam:false
    const crateOut = crateW + 0.04;
    colliders.push({ type: 'box', x: wx, z: wz, hw: crateOut / 2, hd: crateOut / 2, yaw: crateYaw, cam: false });
    mergeStaticMeshes(crate);
  }
  // 村口指路牌
  buildSignpost(ctx, -13.2, 12.2);

  // 路灯的暖光闪烁在 world 中统一驱动；此处只把纹理引用存好
  fx.tex = tex;
}


/* ============================================================
 * M57 临溪镇：青石板街巷 + 临溪桥（石拱）+ 青石码头/木栈桥 + 运河石驳岸
 *   建筑 8 件 + 道具 15 实例走 props.js（PROP_MODELS / PROP_PLACEMENTS）；
 *   本函数只造场景基建与碰撞（桥侧面栏杆、码头边不另加盒——水面本身阻挡）。
 * ============================================================ */
export function buildTown(ctx) {
  const { mats, tex, colliders } = ctx;
  const root = new THREE.Group();
  root.name = 'qingya-town';
  ctx.scene.add(root);

  const TOP = TOWN_AREA.y + 0.03;               // 石板顶面 0.19（地形 0.16）
  const paveMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xd9d4c1 });
  const stoneMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xc8c2ad });
  const brushMat = new THREE.MeshLambertMaterial({ map: tex.stone, color: 0xb3ad98 });
  const woodMat = mats.woodMap;
  const woodDark = mats.woodDark;

  /* ---------- 1) 青石板街巷（townSession stone 路径；桥面段跟随拱形） ---------- */
  {
    const pos = [], uvs = [], idx = [];
    for (const path of PATHS) {
      if (!path.id.startsWith('town') || !path.stone || !path.noRibbon) continue;
      const pts = samplePolyline(path.pts, 0.75);
      const halfW = path.w * 0.5;
      const base = pos.length / 3;
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;
        if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const lx = p.x + nx * halfW, lz = p.z + nz * halfW;
        const rx = p.x - nx * halfW, rz = p.z - nz * halfW;
        // 桥面段用 groundHeightAt（含临溪桥拱形）；其余落在石板顶面
        const yc = Math.max(TOP, groundHeightAt(p.x, p.z) + 0.022);
        pos.push(lx, yc, lz, rx, yc, rz);
        uvs.push(0, dist / 2.2, 1, dist / 2.2);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, paveMat);
    mesh.receiveShadow = true;
    mesh.name = 'town-paving';
    root.add(mesh);
  }
  // 牌坊台基 / 桥头平台 / 码头口石板（整片铺地，压住地形）
  {
    const padSpecs = [
      { w: 3.4, d: 7.7, x: 36.0, z: 42.0 },       // 牌坊台基（x34.3..37.7 / z38.15..45.85）
      { w: 4.9, d: 1.6, x: 32.85, z: 41.75 },     // 桥头平台（x30.4..35.3 / z40.95..42.55）
      { w: 4.4, d: 0.9, x: 48.0, z: 36.9 }        // 码头口（接支路）
    ];
    root.add(mergeBoxes(padSpecs.map((p) => ({ w: p.w, h: 0.1, d: p.d, x: p.x, y: TOP - 0.05, z: p.z, tile: [p.w / 2.2, p.d / 2.2] })), paveMat, { cast: false }));
  }

  /* ---------- 2) 临溪桥：石拱桥（x30.6..35.2 × z36..41，桥面 y=0.34~0.44） ---------- */
  {
    const B = TOWN_BRIDGE;
    const NX = 12;
    const yAt = (x) => bridgeDeckY(x, B.z);
    const pos = [], uvs = [], idx = [];
    const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1) => {
      const base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      uvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    };
    // 桥面（微拱，沿 x 分段）
    for (let i = 0; i < NX; i++) {
      const x0 = B.x0 + ((B.x1 - B.x0) * i) / NX, x1 = B.x0 + ((B.x1 - B.x0) * (i + 1)) / NX;
      const y0 = yAt(x0) + 0.02, y1 = yAt(x1) + 0.02;
      pushQuad(x0, y0, B.z0, x1, y1, B.z0, x0, y0, B.z1, x1, y1, B.z1, x0 / 2.2, 0, x1 / 2.2, (B.z1 - B.z0) / 2.2);
      // 南北侧面（厚 0.42）
      pushQuad(x0, y0, B.z0, x1, y1, B.z0, x0, y0 - 0.42, B.z0, x1, y1 - 0.42, B.z0, x0 / 2.2, 0, x1 / 2.2, 0.22);
      pushQuad(x0, y0, B.z1, x1, y1, B.z1, x0, y0 - 0.42, B.z1, x1, y1 - 0.42, B.z1, x0 / 2.2, 0, x1 / 2.2, 0.22);
    }
    // 两端立面
    pushQuad(B.x0, yAt(B.x0) + 0.02, B.z0, B.x0, yAt(B.x0) + 0.02, B.z1, B.x0, yAt(B.x0) - 0.42, B.z0, B.x0, yAt(B.x0) - 0.42, B.z1, 0, 0, 1.6, 0.22);
    pushQuad(B.x1, yAt(B.x1) + 0.02, B.z0, B.x1, yAt(B.x1) + 0.02, B.z1, B.x1, yAt(B.x1) - 0.42, B.z0, B.x1, yAt(B.x1) - 0.42, B.z1, 0, 0, 1.6, 0.22);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const deck = new THREE.Mesh(geo, stoneMat);
    deck.castShadow = true; deck.receiveShadow = true;
    deck.name = 'town-bridge-deck';
    root.add(deck);

    // 石栏杆：北侧整段、南侧留镇口登桥口（x 33.85..35.2 开口，对牌坊中央门洞）
    const postSpecs = [], railSpecs = [];
    const addRail = (z, xs, gapAfter) => {
      for (const x of xs) {
        const y = yAt(x) + 0.02;
        postSpecs.push({ w: 0.18, h: 0.82, d: 0.18, x, y: y + 0.38, z, tile: [0.12, 0.4] });
        postSpecs.push({ w: 0.24, h: 0.1, d: 0.24, x, y: y + 0.82, z, tile: [0.14, 0.08] });
      }
      for (let i = 0; i < xs.length - 1; i++) {
        if (gapAfter !== undefined && i >= gapAfter) continue;
        const x0 = xs[i], x1 = xs[i + 1];
        const y0 = yAt(x0) + 0.02, y1 = yAt(x1) + 0.02;
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ang = Math.atan2(y1 - y0, x1 - x0);
        railSpecs.push({ w: Math.hypot(x1 - x0, y1 - y0) - 0.16, h: 0.12, d: 0.14, x: mx, y: my + 0.7, z, rz: ang, tile: [0.5, 0.1] });
        railSpecs.push({ w: Math.hypot(x1 - x0, y1 - y0) - 0.16, h: 0.09, d: 0.11, x: mx, y: my + 0.42, z, rz: ang, tile: [0.5, 0.08] });
      }
    };
    // 栏杆碰撞：按柱帽（0.24 宽）真实外沿——北侧 x30.66..35.14、z=36.1±0.12；南侧 x30.66..34.06（栏杆止于 33.94+0.12）、z=40.9±0.12。
    // 旧碰撞北 x30.70..35.10、南 x30.70..33.84 各短 4~22cm（南侧端头可穿），且 hd 只 0.10。
    // 南侧登桥口：栏杆止于 34.06（玩家中心 ≥34.36），接牌坊门洞；东南角桥头石墩（35.0,40.84 0.42×0.42）不单独设盒
    // ——它正卡在登桥口，若给碰撞会把登桥走廊压到 0.13m 宽、主路线走不过去（旧版同样不含石墩）；其余 3 个石墩在栏杆盒/桥头内。
    const northPosts = [B.x0 + 0.18, B.x0 + 1.3, B.x0 + 2.42, B.x0 + 3.54, B.x1 - 0.18];
    const southPosts = [B.x0 + 0.18, B.x0 + 1.3, B.x0 + 2.42, B.x0 + 3.36];
    addRail(B.z0 + 0.1, northPosts);
    addRail(B.z1 - 0.1, southPosts); // 南侧：栏杆止于 x≈33.95，留登桥口
    root.add(mergeBoxes([...postSpecs, ...railSpecs], brushMat));
    const railCapHalf = 0.24 / 2;
    const northX0 = northPosts[0] - railCapHalf, northX1 = northPosts[northPosts.length - 1] + railCapHalf;
    const southX0 = southPosts[0] - railCapHalf, southX1 = southPosts[southPosts.length - 1] + railCapHalf;
    colliders.push({ type: 'box', x: (northX0 + northX1) / 2, z: B.z0 + 0.1, hw: (northX1 - northX0) / 2, hd: railCapHalf, yaw: 0, cam: false });
    colliders.push({ type: 'box', x: (southX0 + southX1) / 2, z: B.z1 - 0.1, hw: (southX1 - southX0) / 2, hd: railCapHalf, yaw: 0, cam: false });
    // 桥头石墩（四角）
    const butt = [];
    for (const sx of [B.x0 + 0.2, B.x1 - 0.2]) {
      for (const sz of [B.z0 + 0.16, B.z1 - 0.16]) {
        butt.push({ w: 0.42, h: 0.66, d: 0.42, x: sx, y: 0.28, z: sz, tile: [0.3, 0.32] });
      }
    }
    root.add(mergeBoxes(butt, stoneMat));
  }

  /* ---------- 3) 青石码头平台 + 木栈桥 ---------- */
  {
    const P = TOWN_DOCK.platform, J = TOWN_DOCK.jetty;
    const px = (P.x0 + P.x1) / 2, pz = (P.z0 + P.z1) / 2;
    const pw = P.x1 - P.x0, pd = P.z1 - P.z0;
    // 石台：顶 0.18；台身入水/入岸
    root.add(mergeBoxes([
      { w: pw, h: 0.16, d: pd, x: px, y: P.y - 0.08, z: pz, tile: [pw / 2.2, pd / 2.2] },
      { w: pw - 0.24, h: 0.64, d: pd - 0.24, x: px, y: P.y - 0.16 - 0.32, z: pz, tile: [(pw - 0.24) / 2.2, 0.3] }
    ], stoneMat));
    // 台沿压石 + 系船桩（2 根，不设碰撞：贴边站也不会被挡）
    const trim = [];
    for (const sx of [P.x0 + 0.12, P.x1 - 0.12]) {
      for (let z = P.z0 + 0.35; z < P.z1 - 0.1; z += 0.62) trim.push({ w: 0.26, h: 0.14, d: 0.54, x: sx, y: P.y + 0.05, z, tile: [0.2, 0.3] });
    }
    for (const x of [P.x0 + 0.35, P.x1 - 0.35]) {
      trim.push({ w: 0.2, h: 0.62, d: 0.2, x, y: P.y + 0.28, z: P.z0 + 0.28, tile: [0.14, 0.4] });
      trim.push({ w: 0.28, h: 0.1, d: 0.28, x, y: P.y + 0.6, z: P.z0 + 0.28, tile: [0.16, 0.08] });
    }
    root.add(mergeBoxes(trim, brushMat));

    // 木栈桥：x46.9..49.1 / z31..34（顶 0.14）
    const planks = [];
    const jw = J.x1 - J.x0;
    for (let z = J.z0 + 0.14; z < J.z1; z += 0.28) {
      planks.push({ w: jw, h: 0.07, d: 0.25, x: (J.x0 + J.x1) / 2, y: J.y - 0.035, z, tile: [jw / 1.2, 0.2] });
    }
    // 纵梁 ×2
    for (const x of [J.x0 + 0.1, J.x1 - 0.1]) {
      planks.push({ w: 0.14, h: 0.16, d: J.z1 - J.z0 + 0.1, x, y: J.y - 0.14, z: (J.z0 + J.z1) / 2, tile: [0.12, 1.6] });
    }
    root.add(mergeBoxes(planks, woodMat));
    // 木桩（入水）+ 横撑
    const piles = [];
    for (const z of [J.z0 + 0.25, J.z0 + 1.25, J.z0 + 2.25, J.z1 - 0.15]) {
      for (const x of [J.x0 + 0.08, J.x1 - 0.08]) {
        piles.push({ w: 0.16, h: 1.5, d: 0.16, x, y: -0.55, z, tile: [0.12, 0.7] });
        piles.push({ w: 0.22, h: 0.08, d: 0.22, x, y: 0.2, z, tile: [0.14, 0.06] });
      }
    }
    root.add(mergeBoxes(piles, woodDark));
    // 栈桥尽头小灯（暖光，与灯笼同色系）
    const lan = makeLantern(mats, tex, { red: true, scale: 0.72, glowSize: 1.35 });
    lan.group.position.set(J.x1 - 0.06, 0.95, J.z0 + 0.12);
    root.add(lan.group);
    ctx.fx.glows.push(lan.glow);
  }

  /* ---------- 4) 运河石驳岸（南/北岸 + 东端封口；镇口南汊东岸即牌坊台基） ---------- */
  {
    const specs = [];
    // 南岸 z≈35.86（留镇口南汊开口 x30.2..35.1）
    for (let x = 18.6; x <= 83.7; x += 1.5) {
      if (x > 30.0 && x < 35.2) continue;
      specs.push({ w: 1.42, h: 0.62, d: 0.52, x, y: -0.12, z: 35.86, tile: [0.6, 0.28] });
    }
    // 北岸 z≈28.14
    for (let x = 18.6; x <= 83.7; x += 1.5) {
      specs.push({ w: 1.42, h: 0.62, d: 0.52, x, y: -0.12, z: 28.14, tile: [0.6, 0.28] });
    }
    // 东端封口 x≈84.78
    for (let z = 28.7; z <= 35.3; z += 1.32) {
      specs.push({ w: 0.55, h: 0.62, d: 1.24, x: 84.78, y: -0.12, z, tile: [0.25, 0.55] });
    }
    // 南汊西岸 x≈30.62（z36..40.7，桥下）
    for (let z = 36.3; z <= 40.6; z += 1.1) {
      specs.push({ w: 0.42, h: 0.62, d: 1.02, x: 30.68, y: -0.12, z, tile: [0.2, 0.45] });
    }
    root.add(mergeBoxes(specs, stoneMat));
  }
  return root;
}

/* ============================================================
 * 装配整个栖云坞：建筑 + 地标 + 摆件
 * ============================================================ */
export function buildStructures(scene, tex) {
  const mats = createMaterials(tex);
  const ctx = {
    scene, mats, tex,
    colliders: [],
    fx: {
      glows: [], smoke: [], sway: [], ripples: [], waterMats: [],
      dummy: null, tex
    }
  };
  // 旧核心区四栋村舍：家、药庐、村塾、青崖茶坊（产业屋）
  buildHouse(ctx, ANCHORS.home);
  buildHouse(ctx, ANCHORS.herbHut);
  buildHouse(ctx, ANCHORS.school);
  buildHouse(ctx, ANCHORS.teaHouse);
  // M48 新区：三座农舍 + 陆氏宗祠 + 村西竹屋 + 东岸竹庐
  buildHouse(ctx, ANCHORS.farmA);
  buildHouse(ctx, ANCHORS.farmB);
  buildHouse(ctx, ANCHORS.farmC);
  buildHouse(ctx, ANCHORS.ancestral);
  buildHouse(ctx, ANCHORS.westHut);
  buildHouse(ctx, ANCHORS.eastHut);
  // 双桥：原溪桥 + 村北松风桥 + 官道溪桥（临溪桥 custom 由 buildTown 造石桥）
  for (const b of BRIDGES) if (!b.custom) buildBridge(ctx, b);
  buildGate(ctx);
  buildWell(ctx);
  buildOldTree(ctx);
  buildArena(ctx);
  buildGarden(ctx);
  buildGlade(ctx);
  // M48 新区地标与田块
  buildFields(ctx);
  buildThreshing(ctx);
  buildAncestralCourt(ctx);
  buildNorthPavilion(ctx);
  buildNorthTraining(ctx);
  buildNorthView(ctx);
  buildSect(ctx);          // A 阶段：青崖宗山门/外门石作（登仙阶/广场/月台/演武场/石板路/石灯）
  buildEastPond(ctx);
  buildTown(ctx);          // M57：临溪镇青石板街巷 / 临溪桥 / 码头栈桥 / 运河石驳岸
  buildWell(ctx, { x: 49.6, z: 67.4 }); // M67：镇南后巷水井（复用 buildWell；井台/辘轳/瓦顶/井绳，圆碰撞 r1.38）
  buildMisc(ctx);
  return ctx;
}
