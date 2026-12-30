/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 村舍、溪桥、山门、古井与常用摆件
 * 建筑局部坐标：+X 为面阔，+Z 为门面朝向；rotation.y 与布局一致。
 * ============================================================ */

import { ANCHORS } from './config.js';
import { bridgeDeckY, houseStepSpecs, HOUSE_GROUP_Y, HOUSE_PLINTH_TOP, HOUSE_PLINTH_THICK } from './terrain.js';
import { makeRng } from './utils.js';
import {
  tileUV, mergeBoxes, cylinderBetween, addGlow, makeLantern,
  makePlaque, makeBanner, localToWorld, makeSmallRoof, mergeStaticMeshes
} from './materials.js';

function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

/* ============================================================
 * 碰撞登记小工具（M69 真形碰撞）
 *   口径：玩家身高≈1.88m、碰撞半径 0.30m；碰撞体=实体在离地 0.28–1.90m 高度带内
 *   的真实水平占地（屋顶/檐口/高空灯笼/匾额不算；门槛/低台阶/竹匾等低矮可跨物不算；
 *   房屋台基与台阶算——玩家不能站上台基；石础/底座按可视尺寸计入，玩家脚不陷进石头）。
 *   cam:true = 挡相机（台基/墙/高柱，防镜头穿模）；cam:false = 不挡相机（低矮物/台阶/附件）。
 *   局部坐标一律用 localToWorld() 转世界；盒的世界 yaw = baseYaw + localYaw。
 * ============================================================ */
/** 登记局部圆：圆心在 (cx,cz) 的 baseYaw 局部坐标系 (lx,lz) 处，半径 r */
export function pushLocalCircle(colliders, cx, cz, baseYaw, lx, lz, r, cam = false) {
  const p = localToWorld(cx, cz, baseYaw, lx, lz);
  colliders.push({ type: 'circle', x: p.x, z: p.z, r, cam });
}
/** 登记局部盒：hw 沿局部 X、hd 沿局部 Z；中心 (lx,lz) 相对 (cx,cz,baseYaw)，局部朝向 localYaw */
export function pushLocalBox(colliders, cx, cz, baseYaw, lx, lz, hw, hd, localYaw = 0, cam = false, keepoutOnly = false) {
  const p = localToWorld(cx, cz, baseYaw, lx, lz);
  const c = { type: 'box', x: p.x, z: p.z, hw, hd, yaw: baseYaw + localYaw, cam };
  if (keepoutOnly) c.keepoutOnly = true;   // 只给植被/落石避让用；玩家/相机不撞（M70 可走的台基/台阶）
  colliders.push(c);
}

/* makeJar / makeBarrel / makeBasket 实测最大水平半径（同一几何变量，勿另写魔数）：
 *   makeJar  ：缸身底 r0.32、缸腹球 r0.32（y 压扁 0.72）→ 0.32；乘 scale。
 *   makeBarrel：桶身底 r0.37；箍环 Torus(0.35, 0.025) 外沿 0.375 → 0.375。
 *   makeBasket：篓口 r0.30；提梁 Torus(0.28, 0.025) 外沿 0.305 → 0.305；乘 scale。 */
const JAR_MAX_R = 0.32;
const BARREL_MAX_R = 0.375;
const BASKET_MAX_R = 0.305;
export const jarRadius = (scale = 1) => JAR_MAX_R * scale + 0.01;       // 留 1cm 余量
export const barrelRadius = () => BARREL_MAX_R + 0.015;                  // 留 1.5cm 余量
export const basketRadius = (scale = 1) => BASKET_MAX_R * scale + 0.005; // 留 0.5cm 余量
/* makeHerbRack 实测外沿：立柱 x=±0.86（半宽 0.05）+ 横档 0.12 → x±0.92；立柱 z=±0.28（半深 0.05）+ 横档 0.78 → z±0.39 */
export const HERB_RACK_HW = 0.92;
export const HERB_RACK_HD = 0.39;

/* ============================================================
 * 歇山式简化双坡屋顶：脊高檐低、檐角微翘，UV 顺瓦垄
 * ============================================================ */
function makeRoofMesh(mats, w, d, roofH, { overhangX = 0.56, overhangZ = 0.74, upturn = 0.34, material = mats.roof } = {}) {
  const hw = w / 2 + overhangX;
  const hd = d / 2 + overhangZ;
  const segX = 8, segZ = 4;
  const positions = [], uvs = [], indices = [];
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      for (let iz = 0; iz <= segZ; iz++) {
        const u = ix / segX, t = iz / segZ;
        const x = -hw + 2 * hw * u;
        const z = side * hd * t;
        const corner = Math.pow(Math.abs(u * 2 - 1), 2.2);
        const y = roofH * Math.pow(1 - t, 1.55) + upturn * corner * Math.pow(t, 2.2) + 0.08 * corner * (1 - t);
        positions.push(x, y, z);
        uvs.push(u * Math.ceil((2 * hw) / 1.05), t * 2.6);
      }
    }
    for (let ix = 0; ix < segX; ix++) {
      for (let iz = 0; iz < segZ; iz++) {
        const a = base + ix * (segZ + 1) + iz;
        const b = a + (segZ + 1);
        const c = a + 1;
        const d2 = b + 1;
        if (side > 0) indices.push(a, c, b, b, c, d2);
        else indices.push(a, b, c, b, d2, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, hw, hd };
}

/** 带木框与窗纸的窗单元（父级放在墙外表面） */
function makeWindowUnit(mats, wm = 1.02, hm = 0.94) {
  const g = new THREE.Group();
  const glowMat = mats.window;
  const pane = add(g, new THREE.PlaneGeometry(wm, hm), glowMat, 0, 0, 0, 0, 0, 0, false, false);
  pane.renderOrder = 1;
  const frameMat = mats.woodDark;
  add(g, new THREE.BoxGeometry(wm + 0.2, 0.09, 0.07), frameMat, 0, hm / 2 + 0.04, 0.035, 0, 0, 0, false);
  add(g, new THREE.BoxGeometry(wm + 0.2, 0.09, 0.07), frameMat, 0, -hm / 2 - 0.04, 0.035, 0, 0, 0, false);
  add(g, new THREE.BoxGeometry(0.09, hm + 0.1, 0.07), frameMat, -wm / 2 - 0.045, 0, 0.035, 0, 0, 0, false);
  add(g, new THREE.BoxGeometry(0.09, hm + 0.1, 0.07), frameMat, wm / 2 + 0.045, 0, 0.035, 0, 0, 0, false);
  add(g, new THREE.BoxGeometry(wm + 0.34, 0.08, 0.18), frameMat, 0, -hm / 2 - 0.12, 0.06, 0, 0, 0, false);
  return g;
}

/* ============================================================
 * 村舍（家 / 药庐 / 村塾 / 青崖茶坊）
 * ============================================================ */
export function buildHouse(ctx, spec) {
  const { mats, tex, colliders, fx } = ctx;
  const { x, z, yaw, w, d } = spec;
  const wallH = spec.height, roofH = spec.roof;
  const group = new THREE.Group();
  group.position.set(x, HOUSE_GROUP_Y, z);
  group.rotation.y = yaw;
  ctx.scene.add(group);

  const F = HOUSE_PLINTH_TOP;           // 台基顶面（局部；与 terrain.housePlatformY 共用）
  const wallTop = F + wallH;
  // M67：粉墙调色真正生效——每栋屋按 ANCHORS[k].wallTint 克隆一份粉墙材质（暖白/粉白），
  // 墙体与山墙共用；不再让 10 栋屋全用同一张 #eae3d1 底图 + 纯白材质（旧 wallTint 是死字段）。
  const wallMat = spec.wallTint ? mats.plaster.clone() : mats.plaster;
  if (spec.wallTint) wallMat.color.set(spec.wallTint);
  const gableMat = wallMat;

  // 台基 & 门前石阶（碰撞与几何共用同一组尺寸常量；terrain.housePlatformY 用同一组数算可站高度）
  const baseW = w + 1.08, baseD = d + 1.08;               // 台基 (w+1.08)×(d+1.08)
  const stepSpecs = houseStepSpecs(w, d);
  add(group, tileUV(new THREE.BoxGeometry(baseW, HOUSE_PLINTH_THICK, baseD), 2.4, 0.8), mats.stone, 0, F - HOUSE_PLINTH_THICK / 2, 0);
  for (const s of stepSpecs) {
    add(group, tileUV(new THREE.BoxGeometry(s.w, s.thick, s.d), s === stepSpecs[0] ? 2 : 1.2, 0.4), mats.stone, 0, s.top - s.thick / 2, s.z);
  }
  // M70：台基/台阶改成「可走上去」——玩家脚底高度由 terrain.housePlatformY 抬高，可沿台阶走上廊台。
  // 只挡墙（含门/窗/角柱）、廊柱石础与屋侧附件；台上物（村塾廊下书案等）各自补碰撞。
  // 台基/台阶仍登记为 keepoutOnly：玩家/相机不撞，但树木/山石/草花照旧避让（不会长到廊台或台阶上）。
  pushLocalBox(colliders, x, z, yaw, 0, 0, w / 2, d / 2, 0, true);
  pushLocalBox(colliders, x, z, yaw, 0, 0, baseW / 2, baseD / 2, 0, false, true);
  for (const s of stepSpecs) pushLocalBox(colliders, x, z, yaw, 0, s.z, s.w / 2, s.d / 2, 0, false, true);

  // 墙体（M67：用每栋屋的 wallMat 粉墙色）
  add(group, tileUV(new THREE.BoxGeometry(w, wallH, d), Math.max(1.2, w / 2.4), Math.max(1.1, wallH / 2.1)), wallMat, 0, F + wallH / 2, 0);

  // 木构：角柱、上下枋、腰枋
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(group, new THREE.BoxGeometry(0.19, wallH + 0.06, 0.19), mats.woodDark, sx * (w / 2 - 0.06), F + wallH / 2, sz * (d / 2 - 0.06));
    }
    add(group, new THREE.BoxGeometry(0.16, 0.17, d + 0.18), mats.woodDark, sx * (w / 2 + 0.01), wallTop - 0.085, 0);
    add(group, new THREE.BoxGeometry(0.16, 0.15, d + 0.18), mats.woodDark, sx * (w / 2 + 0.01), F + 0.085, 0);
  }
  for (const sz of [-1, 1]) {
    add(group, new THREE.BoxGeometry(w + 0.18, 0.17, 0.16), mats.woodDark, 0, wallTop - 0.085, sz * (d / 2 + 0.01));
    add(group, new THREE.BoxGeometry(w + 0.18, 0.15, 0.16), mats.woodDark, 0, F + 0.085, sz * (d / 2 + 0.01));
    // 腰枋（窗下）
    add(group, new THREE.BoxGeometry(w + 0.1, 0.1, 0.13), mats.woodDark, 0, F + 0.95, sz * (d / 2 + 0.03));
  }

  // 门框、木门、门槛
  const doorH = 2.02;
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.16, 2.22, 0.16), mats.woodDark, sx * 0.78, F + 1.11, d / 2 + 0.07);
  }
  add(group, new THREE.BoxGeometry(1.86, 0.17, 0.18), mats.woodDark, 0, F + 2.24, d / 2 + 0.08);
  add(group, new THREE.BoxGeometry(1.74, 0.1, 0.3), mats.stoneDark, 0, F + 0.05, d / 2 + 0.15);
  const door = add(group, new THREE.PlaneGeometry(1.2, doorH), mats.door, 0, F + doorH / 2 + 0.04, d / 2 + 0.068, 0, 0, 0, false, true);
  door.renderOrder = 1;
  // 春联红签
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.16, 1.28, 0.022), mats.red, sx * 1.02, F + 1.36, d / 2 + 0.055, 0, 0, 0, false);
    add(group, new THREE.BoxGeometry(0.2, 0.07, 0.026), mats.gold, sx * 1.02, F + 2.04, d / 2 + 0.056, 0, 0, 0, false);
  }

  // 前窗（两扇）
  const winY = F + 1.46;
  const winX = Math.max(1.45, w * 0.31);
  for (const sx of [-1, 1]) {
    const unit = makeWindowUnit(mats, 1.0, 0.92);
    unit.position.set(sx * winX, winY, d / 2 + 0.072);
    group.add(unit);
    const gl = addGlow(group, tex, sx * winX, winY, d / 2 + 0.25, 0xffc078, 1.1, 0.13);
    fx.glows.push(gl);
  }
  // 侧窗
  for (const sx of [-1, 1]) {
    const unit = makeWindowUnit(mats, 0.84, 0.84);
    unit.position.set(sx * (w / 2 + 0.072), F + 1.52, 0.05);
    unit.rotation.y = sx * Math.PI / 2;
    group.add(unit);
  }

  // 匾额（M49：随屋身放大——1/2/3/4 字分别 1.9/2.2/2.6/3.0 宽，高 0.82~0.90；
  // 底边离地 ≥2.40m，挂在门楣/前墙上方；顶端按屋面在匾面处的高度留 ≥2cm 净空，不穿屋檐。
  // 2.8m 檐墙 + 2.1m 屋顶的矮檐屋（药庐/竹屋/竹庐）可用净空只有约 1.0m，匾高取 0.82、底边 2.40；
  // 其余屋取 0.88~0.90；家/村塾底边 2.60，茶坊/农舍 2.42（屋檐较低），宗祠 2.80（落在门楣上方）。）
  const signW = spec.sign.length === 1 ? 1.9 : spec.sign.length === 2 ? 2.2 : spec.sign.length === 3 ? 2.6 : 3.0;
  let signH, signBottom;
  if (spec.platform === 'herb' || spec.platform === 'bamboo') { signH = 0.82; signBottom = 2.40; }
  else if (spec.platform === 'ancestral') { signH = 0.90; signBottom = 2.80; }
  else if (spec.platform === 'tea' || spec.platform === 'farm') { signH = 0.88; signBottom = 2.42; }
  else { signH = 0.88; signBottom = 2.60; }
  const plaqueHalfH = (signH + 0.16) / 2;
  const plaqueZ = d / 2 + 0.17;
  const roofAtPlaque = wallTop + roofH * Math.pow(1 - plaqueZ / (d / 2 + 0.74), 1.55);
  // 高檐屋按 signBottom 落位；矮檐屋（药庐/竹屋/竹庐）由屋面净空 0.02m 反推，匾底正好 2.40m
  const plaqueY = Math.min(signBottom + plaqueHalfH - 0.12, roofAtPlaque - 0.02 - plaqueHalfH);
  const plaque = makePlaque(mats, spec.sign, signW, signH);
  plaque.position.set(0, plaqueY, plaqueZ);
  group.add(plaque);

  // 廊柱与檐下横枋
  const porchZ = d / 2 + 0.72;
  const porchBaseHalf = 0.18;             // 廊柱石础 0.36×0.36（半宽 0.18）；柱身 0.16 在其内
  for (const sx of [-1, 1]) {
    const px = sx * (w / 2 - 0.42);
    add(group, new THREE.BoxGeometry(0.16, wallTop - 0.12 - F, 0.16), mats.woodDark, px, F + (wallTop - 0.12 - F) / 2, porchZ);
    add(group, tileUV(new THREE.BoxGeometry(porchBaseHalf * 2, 0.22, porchBaseHalf * 2), 0.6, 0.4), mats.stone, px, 0.12, porchZ);
    add(group, new THREE.BoxGeometry(0.14, 0.14, 0.72), mats.woodDark, px, wallTop - 0.16, d / 2 + 0.38);
    // 雀替
    add(group, new THREE.BoxGeometry(0.12, 0.24, 0.32), mats.wood, px, wallTop - 0.32, d / 2 + 0.62, 0.4, 0, 0, false);
    // 碰撞：廊柱石础圆 r=0.18（石础在台基外 0.18m；柱身在圆内，不另给）
    pushLocalCircle(colliders, x, z, yaw, px, porchZ, porchBaseHalf, false);
  }
  add(group, new THREE.BoxGeometry(w * 0.92, 0.17, 0.18), mats.woodDark, 0, wallTop - 0.12, porchZ);

  // 檐下灯笼（M49：挂在放大后的匾额外侧，不再压住匾面：匾半宽 +0.40m，且不越出廊柱）
  const lanX = Math.min(w / 2 - 0.95, Math.max(1.32, (signW + 0.16) / 2 + 0.40));
  for (const sx of [-1, 1]) {
    const lx = sx * lanX;
    const lan = makeLantern(mats, tex, { red: spec.platform !== 'herb', scale: 0.92, glowSize: 1.6 });
    lan.group.position.set(lx, wallTop - 0.32, porchZ + 0.06);
    group.add(lan.group);
    fx.glows.push(lan.glow);
  }

  // 屋顶
  const roof = makeRoofMesh(mats, w, d, roofH, {
    overhangX: 0.56, overhangZ: 0.74, upturn: spec.roofStyle === 'thatch' ? 0.16 : 0.36,
    material: spec.roofStyle === 'thatch' ? mats.thatch : mats.roof
  });
  roof.mesh.position.y = wallTop;
  group.add(roof.mesh);
  // 正脊 + 脊端翘角
  add(group, new THREE.BoxGeometry(roof.hw * 2 + 0.16, 0.18, 0.24), mats.woodDark, 0, wallTop + roofH + 0.02, 0);
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.6, 0.13, 0.19), mats.woodDark, sx * (roof.hw + 0.09), wallTop + roofH + 0.12, 0, 0, 0, -sx * 0.52);
    add(group, new THREE.ConeGeometry(0.1, 0.34, 4), mats.roof, sx * (roof.hw + 0.35), wallTop + roofH + 0.3, 0, 0, sx * 0.5, -sx * 0.35);
  }
  // 檐口封檐板
  for (const sz of [-1, 1]) {
    add(group, new THREE.BoxGeometry(roof.hw * 2, 0.09, 0.1), mats.woodDark, 0, wallTop + 0.05, sz * roof.hd);
  }
  // 山墙三角
  for (const sx of [-1, 1]) {
    const gx = sx * (w / 2 - 0.006);
    const geo = new THREE.BufferGeometry();
    const ys = [wallTop, wallTop, wallTop + roofH - 0.1];
    const zs = [-d / 2 + 0.04, d / 2 - 0.04, 0];
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      gx, ys[0], zs[0], gx, ys[1], zs[1], gx, ys[2], zs[2]
    ], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    geo.setIndex([0, 1, 2]);
    geo.computeVertexNormals();
    add(group, geo, gableMat, 0, 0, 0, 0, 0, 0, false, true);
    // 山墙木压条
    add(group, new THREE.BoxGeometry(0.1, 0.12, d + 0.1), mats.woodDark, sx * (w / 2 + 0.01), wallTop + 0.02, 0);
  }

  // 烟囱（药庐 / 家 / 农舍 / 竹屋；M48 新区共用）
  if (spec.platform === 'herb' || spec.platform === 'home' || spec.platform === 'farm' || spec.platform === 'bamboo') {
    const cx = -w * 0.26, cz = -d * 0.2;
    const chTop = wallTop + roofH * 0.86 + 0.55;
    add(group, tileUV(new THREE.BoxGeometry(0.6, roofH * 0.72 + 1.0, 0.6), 0.6, 0.8), mats.stone, cx, wallTop + roofH * 0.44 + 0.16, cz);
    add(group, new THREE.BoxGeometry(0.78, 0.12, 0.78), mats.stoneDark, cx, chTop + 0.08, cz);
    const wp = localToWorld(x, z, yaw, cx, cz);
    fx.smoke.push({ x: wp.x, y: 0.12 + chTop + 0.2, z: wp.z, kind: spec.platform === 'herb' ? 'herb' : 'home' });
  }

  // 农舍：檐下水缸（M48 新村舍共用）
  if (spec.platform === 'farm') {
    const jx = w / 2 + 0.62, jz = d / 2 - 0.2;
    const jar = makeJar(mats);
    jar.position.set(jx, 0, jz);
    group.add(jar);
    // 碰撞：makeJar 实测 r0.32 + 1cm → 0.33（旧 r0.42 偏大 9cm）
    pushLocalCircle(colliders, x, z, yaw, jx, jz, jarRadius(), false);
  }

  // 农舍 / 竹屋：屋侧柴垛（M48 新区）
  if (spec.platform === 'farm' || spec.platform === 'bamboo') {
    const wx = -(w / 2 + 0.86), wz = 0.2;
    const logR = 0.11, logX0 = wx - 0.15, logX1 = wx + 1.2;
    const boardW = 1.45, boardD = 1.4, boardCX = wx + 0.52;
    const logs = [];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - row; i++) {
        const cy = 0.15 + row * 0.24;
        const cz2 = -0.4 + i * 0.26 + row * 0.13;
        logs.push(cylinderBetween(
          new THREE.Vector3(logX0, cy, cz2),
          new THREE.Vector3(logX1, cy, cz2 + 0.05), logR, logR, mats.woodMap, 7
        ));
      }
    }
    for (const l of logs) group.add(l);
    add(group, new THREE.BoxGeometry(boardW, 0.12, boardD), mats.woodDark, boardCX, 0.08, wz, 0, 0, 0, false);
    // 碰撞：木板 1.45×1.4 ∪ 原木堆（x wx-0.15..wx+1.2 + 端头 2×r0.11；z 最底排 4 根 -0.4..-0.4+3*0.26+0.05，+2×r0.11）
    //      → 1.57×1.41 盒（旧 r0.85 圆既挡了木堆外的空气、又盖不住木堆两端与四角）
    const fx0 = Math.min(boardCX - boardW / 2, logX0 - logR), fx1 = Math.max(boardCX + boardW / 2, logX1 + logR);
    const fz0 = Math.min(wz - boardD / 2, -0.4 - logR), fz1 = Math.max(wz + boardD / 2, -0.4 + 3 * 0.26 + 0.05 + logR);
    pushLocalBox(colliders, x, z, yaw, (fx0 + fx1) / 2, (fz0 + fz1) / 2, (fx1 - fx0) / 2, (fz1 - fz0) / 2, 0, false);
  }

  // 竹屋：檐下葫芦与竹篓（与药庐檐下呼应，但更简朴）
  if (spec.platform === 'bamboo') {
    for (let i = 0; i < 3; i++) {
      const gourd = new THREE.Group();
      add(gourd, new THREE.SphereGeometry(0.11, 7, 6), mats.strawDark, 0, 0, 0);
      add(gourd, new THREE.SphereGeometry(0.075, 7, 6), mats.strawDark, 0, 0.14, 0);
      add(gourd, new THREE.CylinderGeometry(0.012, 0.018, 0.2, 4), mats.rope, 0, 0.26, 0);
      gourd.position.set(-w / 2 + 0.55 + i * 0.23, wallTop - 0.62 - (i % 2) * 0.12, d / 2 + 0.55);
      group.add(gourd);
    }
    const basket = makeBasket(mats);
    const bx = w / 2 + 0.48, bz = d / 2 - 0.32;
    basket.position.set(bx, 0, bz);
    group.add(basket);
    // M70：竹篓压在台基边角上，玩家上廊台后会撞到 → 按 makeBasket 实测 r0.305 挡
    pushLocalCircle(colliders, x, z, yaw, bx, bz, basketRadius(1), false);
  }

  // 门前红签/小物
  if (spec.platform === 'home') {
    // 柴垛（屋侧）
    const wx = -w / 2 - 0.82, wz = 0.15;
    const logR = 0.11, logX0 = wx - 0.15, logX1 = wx + 1.25;
    const boardW = 1.5, boardD = 1.4, boardCX = wx + 0.55;
    const logs = [];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - row; i++) {
        const cy = 0.15 + row * 0.24;
        const cz2 = wz - 0.42 + i * 0.26 + row * 0.13;
        logs.push(cylinderBetween(
          new THREE.Vector3(logX0, cy, cz2),
          new THREE.Vector3(logX1, cy, cz2 + 0.05), logR, logR, mats.woodMap, 7
        ));
      }
    }
    for (const l of logs) group.add(l);
    add(group, new THREE.BoxGeometry(boardW, 0.12, boardD), mats.woodDark, boardCX, 0.06, wz, 0, 0, 0, false);
    // 碰撞：木板 1.5×1.4 ∪ 原木堆（x wx-0.15..wx+1.25 + 端头 2×r0.11；z wz-0.42..wz-0.42+3*0.26+0.05，+2×r0.11）
    //      → 1.62×1.40 盒（旧 r0.85 圆没有覆盖原木端头）
    const fx0 = Math.min(boardCX - boardW / 2, logX0 - logR), fx1 = Math.max(boardCX + boardW / 2, logX1 + logR);
    const fz0 = Math.min(wz - boardD / 2, wz - 0.42 - logR), fz1 = Math.max(wz + boardD / 2, wz - 0.42 + 3 * 0.26 + 0.05 + logR);
    pushLocalBox(colliders, x, z, yaw, (fx0 + fx1) / 2, (fz0 + fz1) / 2, (fx1 - fx0) / 2, (fz1 - fz0) / 2, 0, false);
    // 水缸：makeJar 实测 r0.32 + 1cm → 0.33（旧 r0.42）
    const jarX = w / 2 + 0.62, jarZ = d / 2 - 0.2;
    const jar = makeJar(mats);
    jar.position.set(jarX, 0, jarZ);
    group.add(jar);
    pushLocalCircle(colliders, x, z, yaw, jarX, jarZ, jarRadius(), false);
  }

  if (spec.platform === 'herb') {
    // 药架 + 药篓 + 葫芦
    const rack = makeHerbRack(mats);
    const rackX = -(w / 2 + 0.9), rackZ = 0.35, rackYaw = Math.PI / 2 + 0.1;
    rack.position.set(rackX, 0.02, rackZ);
    rack.rotation.y = rackYaw;
    group.add(rack);
    // 碰撞：药架实测 1.84×0.78 旋转盒（旧 r0.72 圆盖不住两端、还挡了两侧空气）
    pushLocalBox(colliders, x, z, yaw, rackX, rackZ, HERB_RACK_HW, HERB_RACK_HD, rackYaw, false);
    // 药篓（篓口 r0.30 + 提梁外沿 0.305；scale 1 / 0.8；都在台基外，需各自挡）
    for (const [bx, bz, s] of [[-(w / 2 + 0.55), d / 2 - 0.35, 1], [-(w / 2 + 0.95), d / 2 - 0.95, 0.8]]) {
      const basket = makeBasket(mats);
      basket.position.set(bx, 0, bz);
      basket.scale.setScalar(s);
      group.add(basket);
      pushLocalCircle(colliders, x, z, yaw, bx, bz, basketRadius(s), false);
    }
    // 檐下葫芦
    for (let i = 0; i < 3; i++) {
      const gourd = new THREE.Group();
      add(gourd, new THREE.SphereGeometry(0.11, 7, 6), mats.strawDark, 0, 0, 0);
      add(gourd, new THREE.SphereGeometry(0.075, 7, 6), mats.strawDark, 0, 0.14, 0);
      add(gourd, new THREE.CylinderGeometry(0.012, 0.018, 0.2, 4), mats.rope, 0, 0.26, 0);
      gourd.position.set(-w / 2 + 0.55 + i * 0.23, wallTop - 0.62 - (i % 2) * 0.12, d / 2 + 0.55);
      group.add(gourd);
    }
  }

  if (spec.platform === 'school') {
    // 檐下小铜钟
    const bell = new THREE.Group();
    add(bell, new THREE.CylinderGeometry(0.16, 0.22, 0.3, 10, 1, true), mats.bronze, 0, 0, 0);
    add(bell, new THREE.SphereGeometry(0.16, 8, 5), mats.bronze, 0, 0.11, 0);
    add(bell, new THREE.CylinderGeometry(0.022, 0.022, 0.24, 5), mats.woodDark, 0, 0.32, 0);
    add(bell, new THREE.CylinderGeometry(0.04, 0.03, 0.1, 5), mats.gold, 0, -0.2, 0);
    bell.position.set(w * 0.36, wallTop - 0.62, d / 2 + 0.72);
    group.add(bell);
    // 廊下小书案（M70 玩家可走上廊台 → 书案按真实 1.0×0.48 挡路）
    add(group, new THREE.BoxGeometry(1.0, 0.08, 0.48), mats.wood, w * 0.2, F + 0.42, d / 2 + 0.42);
    for (const sx of [-0.4, 0.4]) add(group, new THREE.BoxGeometry(0.08, 0.4, 0.4), mats.woodDark, w * 0.2 + sx, F + 0.22, d / 2 + 0.42);
    pushLocalBox(colliders, x, z, yaw, w * 0.2, d / 2 + 0.42, 0.5, 0.24, 0, false);
  }

  if (spec.platform === 'tea') {
    // 茶幡
    const poleX = w / 2 + 1.05, poleZ = d / 2 + 0.7;
    const pole = cylinderBetween(new THREE.Vector3(poleX, 0, poleZ), new THREE.Vector3(poleX, 3.5, poleZ), 0.075, 0.055, mats.woodDark, 6);
    group.add(pole);
    add(group, new THREE.BoxGeometry(0.16, 0.24, 0.16), mats.stone, poleX, 0.12, poleZ);
    add(group, new THREE.BoxGeometry(0.08, 0.08, 1.0), mats.woodDark, poleX, 3.32, poleZ - 0.42);
    const ban = makeBanner(mats, '茶', { tone: 'jade', w: 0.62, h: 1.72, rod: false });
    ban.position.set(poleX, 3.28, poleZ - 0.72);
    ban.rotation.y = Math.PI / 2;
    group.add(ban);
    // 碰撞：茶幡杆（杆底 r0.075 + 石墩 0.16×0.16/2）→ r0.16（旧 r0.28 多挡 12cm）
    pushLocalCircle(colliders, x, z, yaw, poleX, poleZ, 0.16, false);
    // 茶匾晾晒架：竹匾摊茶（竹匾 r0.62，其下四腿 ±0.42/±0.38 都在圆内）
    const trayG = new THREE.Group();
    add(trayG, new THREE.CylinderGeometry(0.62, 0.62, 0.07, 16), mats.bamboo, 0, 0.62, 0);
    add(trayG, new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16), mats.leaf, 0, 0.66, 0);
    for (let i = 0; i < 12; i++) {
      const a = i * 1.7;
      add(trayG, new THREE.SphereGeometry(0.06, 5, 4), i % 2 ? mats.herb : mats.strawDark, Math.cos(a) * (0.15 + (i % 4) * 0.1), 0.69, Math.sin(a) * (0.15 + (i % 4) * 0.1));
    }
    const legG = mergeBoxes([
      { w: 0.08, h: 0.56, d: 0.08, x: -0.42, y: 0.28, z: -0.38 },
      { w: 0.08, h: 0.56, d: 0.08, x: 0.42, y: 0.28, z: -0.38 },
      { w: 0.08, h: 0.56, d: 0.08, x: -0.42, y: 0.28, z: 0.38 },
      { w: 0.08, h: 0.56, d: 0.08, x: 0.42, y: 0.28, z: 0.38 }
    ], mats.wood);
    trayG.add(legG);
    const trayX = -(w / 2 + 1.05), trayZ = d / 2 - 0.1;
    trayG.position.set(trayX, 0, trayZ);
    group.add(trayG);
    // 碰撞：茶匾架圆 r=0.62（竹匾实测 r0.62；旧 r0.70 偏大 8cm）
    pushLocalCircle(colliders, x, z, yaw, trayX, trayZ, 0.62, false);
    // 酒坛 / 木桶
    for (const [bx, bz] of [[w / 2 + 0.6, -d / 2 + 0.55], [w / 2 + 1.05, -d / 2 + 0.95]]) {
      const jar = makeJar(mats, 1.12);
      jar.position.set(bx, 0, bz);
      group.add(jar);
      // 碰撞：makeJar(scale 1.12) 实测 0.32*1.12=0.358 + 1cm → 0.37（旧 r0.40）
      pushLocalCircle(colliders, x, z, yaw, bx, bz, jarRadius(1.12), false);
    }
    const barrelX = w / 2 + 0.78, barrelZ = 0.2;
    const barrel = makeBarrel(mats);
    barrel.position.set(barrelX, 0, barrelZ);
    group.add(barrel);
    // 碰撞：makeBarrel 实测 0.375（桶身底 0.37 / 箍环外沿 0.375）+ 1.5cm → 0.39（旧 r0.45）
    pushLocalCircle(colliders, x, z, yaw, barrelX, barrelZ, barrelRadius(), false);
  }

  // 碰撞：台基/台阶/廊柱石础已在上方按几何登记（旧版整块大盒已删）。
  mergeStaticMeshes(group);
  return group;
}

/* ============================================================
 * 溪桥：微拱木板桥、栏杆、桥头石墩与灯笼
 * ============================================================ */
export function buildBridge(ctx, bridge = ANCHORS.bridge) {
  const { mats, tex, fx } = ctx;
  const b = bridge;
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  ctx.scene.add(group);
  const len = b.halfLen;
  const halfW = 1.02;

  // 桥板（沿 X 排布，逐块随拱形起伏）
  const plankSpecs = [];
  const n = 26;
  for (let i = 0; i < n; i++) {
    const lx = -len + 0.13 + (i / (n - 1)) * (2 * len - 0.26);
    const y = bridgeDeckY(b.x + lx, b.z) - 0.07;
    plankSpecs.push({ w: 0.25, h: 0.12, d: halfW * 2, x: lx, y, z: 0, rx: 0, ry: 0, rz: 0, tile: [0.5, 1.2] });
  }
  // 桥板之间的深色横梁（下弦）
  for (const sz of [-0.72, 0.72]) {
    for (let s = 0; s < 6; s++) {
      const x0 = -len + s * (2 * len / 6), x1 = x0 + 2 * len / 6;
      const y0 = bridgeDeckY(b.x + x0, b.z) - 0.15, y1 = bridgeDeckY(b.x + x1, b.z) - 0.15;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const r = Math.atan2(y1 - y0, x1 - x0);
      plankSpecs.push({ w: Math.hypot(x1 - x0, y1 - y0) + 0.08, h: 0.16, d: 0.16, x: mx, y: my, z: sz, rz: r });
    }
  }
  const planks = mergeBoxes(plankSpecs, mats.woodMap);
  group.add(planks);

  // 栏杆：望柱 + 扶手 + 下横木（M57：柱距按桥长等比缩放——旧桥 len=3.65 时与原值完全一致，官道溪桥 len=3.3 不越界）
  const railMat = mats.woodDark;
  const postSpecs = [], railSpecs = [];
  const pk = len / 3.65;
  const postsX = [-3.45, -2.1, -0.72, 0.72, 2.1, 3.45].map((v) => v * pk);
  for (const sz of [-1, 1]) {
    const z = sz * (halfW + 0.08);
    for (const lx of postsX) {
      const py = bridgeDeckY(b.x + lx, b.z);
      postSpecs.push({ w: 0.13, h: 1.0, d: 0.13, x: lx, y: py + 0.43, z });
      postSpecs.push({ w: 0.2, h: 0.1, d: 0.2, x: lx, y: py + 0.98, z });
      postSpecs.push({ w: 0.18, h: 0.08, d: 0.18, x: lx, y: py + 0.07, z });
    }
    for (let i = 0; i < postsX.length - 1; i++) {
      const x0 = postsX[i], x1 = postsX[i + 1];
      const y0 = bridgeDeckY(b.x + x0, b.z), y1 = bridgeDeckY(b.x + x1, b.z);
      for (const lift of [0.82, 0.44]) {
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + lift;
        const ang = Math.atan2(y1 - y0, x1 - x0);
        railSpecs.push({ w: Math.hypot(x1 - x0, y1 - y0) + 0.14, h: 0.1, d: 0.1, x: mx, y: my, z, rz: ang });
      }
    }
  }
  group.add(mergeBoxes([...postSpecs, ...railSpecs], railMat));

  // 桥头石墩
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(group, tileUV(new THREE.BoxGeometry(0.62, 0.52, 0.62), 0.6, 0.5), mats.stone, sx * (len + 0.08), 0.2, sz * (halfW + 0.06));
    }
  }
  // 桥头灯笼（两根小柱）
  for (const sx of [-1, 1]) {
    const px = sx * (len + 0.2), pz = halfW + 0.34;
    const py = bridgeDeckY(b.x + sx * len, b.z) - 0.05;
    add(group, new THREE.BoxGeometry(0.12, 1.75, 0.12), mats.woodDark, px, py + 0.7, pz);
    add(group, new THREE.BoxGeometry(0.42, 0.08, 0.1), mats.woodDark, px - sx * 0.16, py + 1.5, pz);
    const lan = makeLantern(mats, tex, { red: false, scale: 0.78, glowSize: 1.5 });
    lan.group.position.set(px - sx * 0.32, py + 1.48, pz);
    group.add(lan.group);
    fx.glows.push(lan.glow);
  }
  mergeStaticMeshes(group);
  return group;
}

/* ============================================================
 * 栖云坞山门：木牌楼 + 小瓦顶 + 匾额 + 灯笼
 * ============================================================ */
export function buildGate(ctx) {
  const { mats, tex, colliders, fx } = ctx;
  const g = ANCHORS.gate;
  const group = new THREE.Group();
  group.position.set(g.x, 0.12, g.z);
  group.rotation.y = g.yaw;
  ctx.scene.add(group);

  // M49：为 2.8×1.0 的「栖云坞」匾把山门整体加高约 10%（柱 3.45→3.80、梁 +0.38、瓦顶 +0.38），
  // 柱/梁加粗并外移灯笼（挂到柱外侧 ±2.08），匾底 3.06m（旧 2.83m）、顶 4.22m，收在檐口 4.28m 与瓦面 4.67m 之下。
  const postX = 1.72;
  const postBaseW = 0.52;                  // 石础 0.52×0.52×0.40（柱身 0.30 在石础内）
  for (const sx of [-1, 1]) {
    add(group, tileUV(new THREE.BoxGeometry(postBaseW, 0.40, postBaseW), 0.5, 0.4), mats.stone, sx * postX, 0.18, 0);
    add(group, new THREE.BoxGeometry(0.30, 3.80, 0.30), mats.woodDark, sx * postX, 2.02, 0);
    add(group, new THREE.BoxGeometry(0.44, 0.18, 0.44), mats.woodDark, sx * postX, 3.96, 0);
    add(group, new THREE.BoxGeometry(0.14, 0.7, 0.2), mats.wood, sx * (postX - 0.34), 3.40, 0, 0, 0, sx * 0.62);
    // 红灯笼：挂在主梁两端（柱外侧），不再与放大后的匾打架
    add(group, new THREE.BoxGeometry(0.08, 0.08, 0.38), mats.woodDark, sx * 2.08, 3.69, 0.08);
    const lan = makeLantern(mats, tex, { red: true, scale: 0.88, glowSize: 1.7 });
    lan.group.position.set(sx * 2.08, 3.68, 0.22);
    group.add(lan.group);
    fx.glows.push(lan.glow);
    // 碰撞：石础 0.52×0.52 盒（柱身 0.30 在盒内；旧 r0.36 盖不住石础四角 0.368，侧面又少 0.10m）。
    // 柱高 4m → 挡相机（cam:true）；门槛石 0.1m 高、灯笼/匾额/横梁都在 1.90m 以上，不计。
    pushLocalBox(colliders, g.x, g.z, g.yaw, sx * postX, 0, postBaseW / 2, postBaseW / 2, 0, true);
  }
  // 主梁与次梁
  add(group, new THREE.BoxGeometry(5.2, 0.24, 0.32), mats.woodDark, 0, 3.84, 0);
  add(group, new THREE.BoxGeometry(4.6, 0.18, 0.26), mats.wood, 0, 3.30, 0);
  // 小瓦顶
  const roof = makeSmallRoof(mats, tex, 4.6, 1.05, 0.58, 0.34);
  roof.position.set(0, 4.16, 0);
  group.add(roof);
  add(group, new THREE.BoxGeometry(5.3, 0.14, 0.2), mats.woodDark, 0, 4.75, 0);
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.46, 0.11, 0.14), mats.woodDark, sx * 2.82, 4.83, 0, 0, 0, -sx * 0.5);
  }
  // 匾额（双面）：2.8×1.0（板 2.96×1.16），底边离地 3.06m、顶 4.22m，背面贴主梁/次梁前缘
  const plaque = makePlaque(mats, '栖云坞', 2.8, 1.0);
  plaque.position.set(0, 3.52, 0.20);
  group.add(plaque);
  // 门柱石础 + 门槛石
  add(group, tileUV(new THREE.BoxGeometry(1.9, 0.1, 0.6), 1, 0.5), mats.stone, 0, 0.06, 0, 0, 0, 0, false);
  mergeStaticMeshes(group);
  return group;
}

/* ============================================================
 * 古井：石井栏 + 辘轳木架 + 小瓦顶 + 木桶
 * ============================================================ */
export function buildWell(ctx, anchor) {
  const { mats, tex, colliders, fx } = ctx;
  // M67：anchor 可传 {x,z} 以在别处复用井（临溪镇南后巷水井）；缺省仍为村心古井。
  const a = anchor || ANCHORS.well;
  const groundY = 0.13;
  const group = new THREE.Group();
  group.position.set(a.x, groundY, a.z);
  ctx.scene.add(group);
  const rng = makeRng('well');

  // 井台石圈（0.18m 高，离地 <0.28m，按低台阶可跨，不计碰撞）
  add(group, tileUV(new THREE.CylinderGeometry(1.42, 1.52, 0.18, 20), 2.2, 0.3), mats.stone, 0, 0.09, 0);
  // 井栏：一圈石块（0.56 切向 × 0.30 径向，中心半径 0.92，y 0.28–0.90 离地 → 在高度带内）
  const ringN = 10;
  const ringR = 0.92, ringBlockW = 0.56, ringBlockD = 0.3;
  for (let i = 0; i < ringN; i++) {
    const ang = (i / ringN) * Math.PI * 2;
    const block = add(group, tileUV(new THREE.BoxGeometry(ringBlockW, 0.62, ringBlockD), 0.5, 0.5), i % 3 === 0 ? mats.stoneDark : mats.stone, Math.cos(ang) * ringR, 0.46, Math.sin(ang) * ringR);
    block.rotation.y = -ang + Math.PI / 2;
    block.rotation.z = 0.02 * (rng() - 0.5);
  }
  // 井栏外沿：块心半径 0.92 + 径向半宽 0.15，再叠切向半宽 0.28 → 角点半径 √(1.07²+0.28²)=1.106
  const ringOuterR = Math.hypot(ringR + ringBlockD / 2, ringBlockW / 2) + 0.005;
  // 井水
  const water = add(group, new THREE.CircleGeometry(0.74, 20), mats.waterDark, 0, 0.49, 0, -Math.PI / 2, 0, 0, false, false);
  water.renderOrder = 2;
  // 辘轳木架（柱 0.18×0.18 + 石脚 0.34×0.34，均在井栏圆 r1.106 内；横梁/轴/摇把离地 >1.9m 不计）
  for (const sx of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.18, 2.25, 0.18), mats.woodDark, sx * 0.96, 1.15, 0.02);
    add(group, new THREE.BoxGeometry(0.34, 0.22, 0.34), mats.stone, sx * 0.96, 0.44, 0.02);
    add(group, new THREE.BoxGeometry(0.16, 0.14, 0.9), mats.wood, sx * 0.96, 2.2, 0.0);
  }
  add(group, new THREE.BoxGeometry(2.3, 0.2, 0.24), mats.woodDark, 0, 2.28, 0);
  // 辘轳轴与摇把
  const axle = add(group, new THREE.CylinderGeometry(0.1, 0.1, 1.6, 8), mats.wood, 0, 2.12, 0, 0, 0, Math.PI / 2);
  add(group, new THREE.CylinderGeometry(0.035, 0.035, 0.55, 5), mats.wood, 1.02, 2.12, 0.0, 0, 0, Math.PI / 2);
  add(group, new THREE.CylinderGeometry(0.035, 0.035, 0.34, 5), mats.wood, 1.25, 2.0, 0.0);
  // 小瓦顶
  const roof = makeSmallRoof(mats, tex, 2.55, 1.2, 0.6, 0.28);
  roof.position.y = 2.44;
  group.add(roof);
  add(group, new THREE.BoxGeometry(2.95, 0.14, 0.19), mats.woodDark, 0, 3.06, 0);
  // 井绳与木桶
  const rope = cylinderBetween(new THREE.Vector3(0.0, 2.1, 0), new THREE.Vector3(0.0, 1.02, 0), 0.022, 0.022, mats.rope, 5);
  group.add(rope);
  add(group, new THREE.CylinderGeometry(0.21, 0.17, 0.32, 9, 1, true), mats.woodMap, 0, 0.86, 0);
  add(group, new THREE.CylinderGeometry(0.22, 0.22, 0.05, 9), mats.woodDark, 0, 1.02, 0);
  add(group, new THREE.TorusGeometry(0.18, 0.02, 4, 9, Math.PI), mats.rope, 0, 1.08, 0);
  // 旁边的木桶与小凳（桶口 r0.26、凳面 0.70×0.36 yaw0.4，均落在井栏圆外，需各自给碰撞）
  add(group, new THREE.CylinderGeometry(0.26, 0.22, 0.36, 9, 1, true), mats.woodMap, 1.28, 0.28, 0.78);
  add(group, new THREE.BoxGeometry(0.7, 0.08, 0.36), mats.wood, -1.35, 0.34, 0.55, 0, 0.4, 0);
  for (const sx of [-0.26, 0.26]) add(group, new THREE.BoxGeometry(0.08, 0.34, 0.3), mats.woodDark, -1.35 + sx, 0.17, 0.55, 0, 0.4, 0);

  // 碰撞：井栏圆 r1.11（旧 r1.38 一圈空气已删；井台石圈 0.18m 高不计）+ 两根木架腿 0.34×0.34
  //      + 木桶 r0.26 + 小凳 0.70×0.36（旧 r1.38 没盖住桶/凳，玩家会站进桶里）。
  pushLocalCircle(colliders, a.x, a.z, 0, 0, 0, ringOuterR, true);
  for (const sx of [-1, 1]) pushLocalBox(colliders, a.x, a.z, 0, sx * 0.96, 0.02, 0.17, 0.17, 0, false);
  pushLocalCircle(colliders, a.x, a.z, 0, 1.28, 0.78, 0.26, false);
  pushLocalBox(colliders, a.x, a.z, 0, -1.35, 0.55, 0.35, 0.18, 0.4, false);
  mergeStaticMeshes(group);
  return group;
}

/* ============================================================
 * 通用摆件：陶罐、木桶、木箱、药架、药篓、路牌、石凳
 * ============================================================ */
export function makeJar(mats, scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.58, 10, 1), mats.clay);
  body.position.y = 0.29; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 7), mats.clay);
  belly.scale.set(1, 0.72, 1); belly.position.y = 0.34; belly.castShadow = true; g.add(belly);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 10), mats.clayDark);
  rim.position.y = 0.64; g.add(rim);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.055, 10), mats.red);
  lid.position.y = 0.7; lid.castShadow = true; g.add(lid);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.018, 4, 10), mats.rope);
  tie.rotation.x = Math.PI / 2; tie.position.y = 0.66; g.add(tie);
  g.scale.setScalar(scale);
  return g;
}

export function makeBarrel(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 0.74, 10, 1, false), mats.woodMap);
  body.position.y = 0.37; body.castShadow = true; body.receiveShadow = true; g.add(body);
  for (const y of [0.14, 0.37, 0.62]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(y === 0.37 ? 0.35 : 0.34, 0.025, 4, 12), mats.woodDark);
    hoop.rotation.x = Math.PI / 2; hoop.position.y = y; g.add(hoop);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 10), mats.woodDark);
  top.position.y = 0.74; g.add(top);
  return g;
}

export function makeCrate(mats, w = 0.62, h = 0.52, d = 0.62) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.woodMap);
  box.position.y = h / 2; box.castShadow = true; box.receiveShadow = true; g.add(box);
  const strip = (sw, sh, sd, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), mats.woodDark);
    m.position.set(x, y, z); g.add(m);
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) strip(0.08, h + 0.04, 0.08, sx * (w / 2 - 0.04), h / 2, sz * (d / 2 - 0.04));
  strip(w + 0.04, 0.07, d + 0.04, 0, h - 0.035, 0);
  strip(w + 0.04, 0.07, d + 0.04, 0, 0.035, 0);
  return g;
}

export function makeBasket(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.36, 9, 1, true), mats.bamboo);
  body.position.y = 0.18; body.castShadow = true; g.add(body);
  const inside = new THREE.Mesh(new THREE.CircleGeometry(0.24, 9), mats.herb);
  inside.rotation.x = -Math.PI / 2; inside.position.y = 0.33; g.add(inside);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), i % 2 ? mats.herb : mats.leaf);
    tuft.position.set(Math.cos(a) * 0.12, 0.38, Math.sin(a) * 0.12); g.add(tuft);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 4, 10, Math.PI), mats.rope);
  handle.position.y = 0.32; g.add(handle);
  return g;
}

export function makeHerbRack(mats) {
  const g = new THREE.Group();
  const specs = [];
  for (const sx of [-0.86, 0.86]) {
    specs.push({ w: 0.1, h: 1.65, d: 0.1, x: sx, y: 0.82, z: -0.28 });
    specs.push({ w: 0.1, h: 1.65, d: 0.1, x: sx, y: 0.82, z: 0.28 });
    specs.push({ w: 0.12, h: 0.1, d: 0.78, x: sx, y: 1.66, z: 0 });
    specs.push({ w: 0.12, h: 0.1, d: 0.78, x: sx, y: 0.45, z: 0 });
  }
  for (const y of [1.52, 1.18, 0.86]) specs.push({ w: 1.72, h: 0.07, d: 0.07, x: 0, y, z: 0 });
  g.add(mergeBoxes(specs, mats.wood));
  const rng = makeRng('herb-rack');
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const x = -0.68 + i * 0.34;
      const y = [1.5, 1.16, 0.84][row];
      const bundle = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 4), mats.rope);
      stem.position.y = -0.16; bundle.add(stem);
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 5), row === 1 ? mats.strawDark : mats.leaf);
      leaves.position.y = -0.36; leaves.rotation.z = rng.range(-0.15, 0.15); bundle.add(leaves);
      const flowers = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), row === 2 ? mats.gold : mats.straw);
      flowers.position.y = -0.5; bundle.add(flowers);
      bundle.position.set(x, y, 0.02);
      g.add(bundle);
    }
  }
  return g;
}

export function makeStoneBench(mats, w = 1.4) {
  const g = new THREE.Group();
  add(g, tileUV(new THREE.BoxGeometry(w, 0.16, 0.46), 1.2, 0.4), mats.stone, 0, 0.42, 0);
  add(g, new THREE.BoxGeometry(0.26, 0.34, 0.36), mats.stoneDark, -w / 2 + 0.24, 0.17, 0);
  add(g, new THREE.BoxGeometry(0.26, 0.34, 0.36), mats.stoneDark, w / 2 - 0.24, 0.17, 0);
  return g;
}

/** 路口指路牌：三块木牌分别指向问剑台 / 听泉石 / 药庐（M49：牌面 1.35×0.55、杆高 2.95m） */
export function buildSignpost(ctx, x, z) {
  const { mats, colliders } = ctx;
  const g = new THREE.Group();
  g.position.set(x, 0.15, z);
  // 杆 2.95m（原 2.35m）；三块 1.35×0.55 木牌（板 1.51×0.71）分三层错开 0.52m 并各自转向
  const poleR = 0.11, baseW = 0.48;                          // 杆底 r0.11（顶 0.09）；石础 0.48×0.48
  const boardW = 1.35 + 0.16, boardH = 0.55 + 0.16, boardD = 0.10, armX = 0.84; // makePlaque(1.35,0.55) 底板 1.51×0.71×0.10；牌心在臂 x=±0.84
  const pole = cylinderBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.95, 0), poleR, 0.09, mats.woodDark, 6);
  g.add(pole);
  add(g, tileUV(new THREE.BoxGeometry(baseW, 0.28, baseW), 0.5, 0.4), mats.stone, 0, 0.11, 0);
  const entries = [
    { text: '问剑台', y: 2.50, ry: -0.35, dir: 1 },
    { text: '听泉石', y: 1.98, ry: 0.55, dir: 1 },
    { text: '药庐', y: 1.46, ry: -1.15, dir: 1 }
  ];
  for (const e of entries) {
    const arm = new THREE.Group();
    arm.position.set(0, e.y, 0);
    arm.rotation.y = e.ry;
    const board = makePlaque(mats, e.text, 1.35, 0.55);
    board.position.x = e.dir * armX;   // 内缘离杆 0.085m，外缘伸到 1.595m
    arm.add(board);
    add(arm, new THREE.BoxGeometry(0.74, 0.09, 0.09), mats.wood, e.dir * 0.40, 0.02, 0);
    g.add(arm);
  }
  ctx.scene.add(g);
  // 碰撞：石础 0.48×0.48 盒 + 杆 r0.11 + 牌底低于 1.90m 的两块牌（y=1.98 / 1.46；板 1.51×0.10，yaw=牌 ry）。
  // 最高一块（y=2.50，底 2.295m）在 1.90m 以上不计；三块牌各自成盒，不与杆/石础合并（旧 r0.28 圆把三块牌全漏了）。
  for (const e of entries) {
    const bottomY = g.position.y + e.y - boardH / 2;
    if (bottomY >= 1.90) continue;
    pushLocalBox(colliders, x, z, e.ry, e.dir * armX, 0, boardW / 2, boardD / 2, 0, false);
  }
  pushLocalBox(colliders, x, z, 0, 0, 0, baseW / 2, baseW / 2, 0, false);
  pushLocalCircle(colliders, x, z, 0, 0, 0, poleR, false);
  return g;
}

export { add as addMesh, makeRoofMesh };
