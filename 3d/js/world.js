/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 栖云坞世界
 * 地形、天空、远山、溪流、土路、草木竹石、建筑装配、碰撞与交互。
 * ============================================================ */

import {
  ANCHORS, PATHS, BOUNDS, INTERACTABLES, PALETTE, SUN_DIR, RENDER, FIELDS, BRIDGES, LOOKS
} from './config.js';
import {
  clamp, lerp, smoothstep, TAU, makeRng, fbm, valueNoise, mergeGeometries,
  paintGeometry, makeRockGeometry, distToSegment, samplePolyline
} from './utils.js';
import {
  heightAt, groundHeightAt, streamCenterX, distToPaths, distToStream, distToArena,
  distToGlade, inStream, isOnBridge, terrainMasks, WATER_Y, TERRAIN_SIZE, TERRAIN_SEGMENTS,
  TERRAIN_CENTER, inField, distToFieldEdge, inSectClearing, inSectPaving,
  sectTerraceWeight, inTownArea, inTownClearing, inTownCanal, onTownDock,
  TOWN_CANAL, TOWN_DOCK, TOWN_AREA, townAreaWeight, townCanalDist, TOWN_BRIDGE
} from './terrain.js';
import { getTextures } from './textures.js';
import { buildStructures } from './landmarks.js';
import { NPC_DEFS, DOG_DEF, FARM_DEFS, CHICKEN_DEFS } from './npcs.js';
import { PROP_PLACEMENTS, TOWN_PLACEMENTS } from './props.js';
import { PROP_COLLIDERS } from './prop_colliders.js';


/* ============================================================
 * 避让表（M48）：给新区植被/山石留出既有 NPC、动物、道具与见闻点
 * 注：这些表只用于程序化植被/山石的落点避让，不改 NPC/动物/道具本身。
 * ============================================================ */
const ROUTE_SEGMENTS = [];
function pushRoute(pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    ROUTE_SEGMENTS.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  }
}
for (const n of NPC_DEFS) {
  if (n.home) ROUTE_SEGMENTS.push([n.home.x, n.home.z, n.home.x, n.home.z]);
  if (n.wander) {
    pushRoute(n.wander.points);
    if (n.wander.points.length > 2) ROUTE_SEGMENTS.push([...n.wander.points[n.wander.points.length - 1], ...n.wander.points[0]]);
  }
}
pushRoute(DOG_DEF.route);
for (const f of FARM_DEFS) pushRoute(f.route);
for (const c of CHICKEN_DEFS) ROUTE_SEGMENTS.push([c.x, c.z, c.x, c.z]);

// M69：植被净距用「真形碰撞」表（GLB 实量），不再读手填 collider 字段
const PROP_KEEPOUT = PROP_PLACEMENTS
  .filter((p) => !(p.y !== undefined && p.y > 1.2) && p.key !== 'boat')
  .map((p) => {
    const shapes = PROP_COLLIDERS[p.id];
    let r = 0.42;
    if (shapes && shapes.length) {
      r = 0;
      for (const c of shapes) r = Math.max(r, c.type === 'box' ? Math.max(c.hw, c.hd) : c.r);
    }
    return { x: p.x, z: p.z, r };
  });

/** M57：到临溪镇新建道路（town*）中心线的距离（植被/山石后置 keepout 用） */
function distToTownPaths(x, z) {
  let best = 1e9;
  for (const path of PATHS) {
    if (!path.id.startsWith('town')) continue;
    const pts = path.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** M57：临溪镇后置植被 keepout —— 镇区/运河走廊/运河水面/新官道与街巷两侧 3m 内不生成树石草花 */
function townVegKeepout(x, z, pad = 0) {
  if (inTownClearing(x, z, 0.6 + pad)) return true;
  if (inTownCanal(x, z, 0.9 + pad)) return true;
  if (distToTownPaths(x, z) < 3.0 + pad) return true;
  return false;
}

function minRouteDist(x, z) {
  let best = 1e9;
  for (const s of ROUTE_SEGMENTS) {
    const d = distToSegment(x, z, s[0], s[1], s[2], s[3]);
    if (d < best) best = d;
  }
  return best;
}

/** A 阶段：为后续 3 位宗门 NPC 预留的站位（与 ANCHORS.sectNpc 同步；植被/山石/草避让用） */
const SECT_NPC_SPOTS = [
  [ANCHORS.sectNpc.hanzhanglao.x, ANCHORS.sectNpc.hanzhanglao.z],
  [ANCHORS.sectNpc.shoushan.x, ANCHORS.sectNpc.shoushan.z],
  [ANCHORS.sectNpc.jiaoxi.x, ANCHORS.sectNpc.jiaoxi.z]
];

/** 北面溪流在 z≈-43.6 处以山泉收头：z < -42.5 不再按溪道避让（溪已没入坡脚） */
function streamAt(x, z) {
  return z > -42.5 ? distToStream(x, z) : 99;
}

/** 植被/山石与既有 NPC/动物路线、旧道具、见闻点、宗门 NPC 预留位的净距检查 */
function nearKeepout(x, z, pad = 0) {
  if (minRouteDist(x, z) < 2.1 + pad) return true;
  for (const p of PROP_KEEPOUT) {
    if (Math.hypot(x - p.x, z - p.z) < 1.7 + p.r + pad) return true;
  }
  for (const it of INTERACTABLES) {
    if (Math.hypot(x - it.x, z - it.z) < 2.5 + pad) return true;
  }
  for (const [sx, sz] of SECT_NPC_SPOTS) {
    if (Math.hypot(x - sx, z - sz) < 1.6 + pad) return true;
  }
  return false;
}

/* ---------- 通用碰撞判定 ---------- */
export function pointInColliders(colliders, x, z, margin = 0) {
  for (const c of colliders) {
    if (c.type === 'circle') {
      if (Math.hypot(x - c.x, z - c.z) < c.r + margin) return true;
    } else {
      const dx = x - c.x, dz = z - c.z;
      const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      if (Math.abs(lx) < c.hw + margin && Math.abs(lz) < c.hd + margin) return true;
    }
  }
  return false;
}

/**
 * 圆（半径 r）与旋转盒的最近点接触（M52 收尾：blockReason / _contactInfo / _normalFrom 共用同一几何，
 * 旧 blockReason 用「盒外扩 r 的方角」，与滑行用的圆角最近点不一致，斜顶盒角时会先被方角拦住而卡住）。
 * 返回 depth>0 表示重叠（= r - 最近点距离；圆心在盒内时 = r + 到最近面的距离），nx/nz 为离开盒的法线。
 */
function boxContact(c, x, z, r) {
  const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0);
  const dx = x - c.x, dz = z - c.z;
  const lx = dx * cs - dz * sn;
  const lz = dx * sn + dz * cs;
  const qx = clamp(lx, -c.hw, c.hw);
  const qz = clamp(lz, -c.hd, c.hd);
  const ex = lx - qx, ez = lz - qz;
  const d = Math.hypot(ex, ez);
  let nlx, nlz, depth;
  if (d > 1e-6) {
    depth = r - d;
    nlx = ex / d; nlz = ez / d;
  } else {
    // 圆心已进盒：沿最浅轴推出
    const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
    if (px < pz) { nlx = lx >= 0 ? 1 : -1; nlz = 0; depth = r + px; }
    else { nlx = 0; nlz = lz >= 0 ? 1 : -1; depth = r + pz; }
  }
  return { depth, nx: nlx * cs + nlz * sn, nz: -nlx * sn + nlz * cs };
}

/* ============================================================
 * 程序化植被几何
 * ============================================================ */
function makeGrassTuftGeometry() {
  const pos = [], col = [], idx = [];
  const cBase = new THREE.Color('#445f3c');
  const cTip = new THREE.Color('#a9ba76');
  const blades = 6;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * TAU + b * 0.7;
    const lean = 0.16 + (b % 3) * 0.1;
    const h = 0.42 + (b % 4) * 0.09;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz * 0.055, pz = dx * 0.055;
    const base = pos.length / 3;
    pos.push(px, 0, pz, -px, 0, -pz, dx * lean + px * 0.4, h, dz * lean + pz * 0.4);
    col.push(cBase.r, cBase.g, cBase.b, cBase.r, cBase.g, cBase.b, cTip.r, cTip.g, cTip.b);
    idx.push(base, base + 1, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeFlowerGeometry() {
  const pos = [], col = [], idx = [];
  // 茎（细长三角形）
  pos.push(-0.018, 0, 0, 0.018, 0, 0, 0.01, 0.34, 0);
  col.push(0.22, 0.34, 0.16, 0.22, 0.34, 0.16, 0.28, 0.42, 0.2);
  idx.push(0, 1, 2);
  // 五瓣
  const base = pos.length / 3;
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU;
    const a2 = a + 0.5;
    const r = 0.11;
    pos.push(0, 0.35, 0, Math.cos(a) * r, 0.38, Math.sin(a) * r, Math.cos(a2) * r * 1.15, 0.36, Math.sin(a2) * r * 1.15);
    const c = 1;
    col.push(0.95 * c, 0.92 * c, 0.86 * c, 1 * c, 0.97 * c, 0.88 * c, 0.96 * c, 0.92 * c, 0.82 * c);
    idx.push(base + i * 3, base + i * 3 + 1, base + i * 3 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeBambooStalkGeometry() {
  const g = new THREE.CylinderGeometry(0.045, 0.075, 1, 5, 4, true).toNonIndexed();
  paintGeometry(g, (x, y, z) => {
    const t = clamp((y + 0.5) / 1);
    const node = 0.5 + 0.5 * Math.sin(t * 22);
    const base = [0.2 + t * 0.18, 0.34 + t * 0.22, 0.16 + t * 0.08];
    const k = 0.72 + 0.28 * node;
    return [base[0] * k, base[1] * k, base[2] * k];
  });
  g.translate(0, 0.5, 0); // 底部在 y=0，顶部 y=1（实例缩放高度）
  return g;
}

function makeBambooLeafGeometry() {
  const pos = [], idx = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + i * 0.6;
    const len = 0.95 + (i % 3) * 0.2;
    const droop = 0.35 + (i % 2) * 0.2;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz * 0.11, pz = dx * 0.11;
    const base = pos.length / 3;
    pos.push(px, 0, pz, -px, 0, -pz, dx * len, -droop, dz * len);
    idx.push(base, base + 1, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeTreeCanopyGeometry() {
  const geos = [];
  const blobs = [
    [0, 0.1, 0, 1.55, 1.15, 1.45],
    [1.25, -0.25, 0.35, 1.2, 0.95, 1.15],
    [-1.2, -0.15, -0.3, 1.25, 0.95, 1.2],
    [0.3, 0.95, -0.45, 1.3, 1.0, 1.25],
    [-0.4, 0.3, 1.05, 1.05, 0.85, 1.0]
  ];
  for (const [x, y, z, sx, sy, sz] of blobs) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    geos.push(g);
  }
  const merged = mergeGeometries(geos);
  paintGeometry(merged, (x, y) => {
    const t = clamp((y + 2.0) / 3.6);
    const v = 0.42 + t * 0.62;
    return [v * 0.98, v, v * 0.88];
  });
  return merged;
}

function makeTreeTrunkGeometry() {
  const g = new THREE.CylinderGeometry(0.17, 0.34, 3.0, 7, 2, true).toNonIndexed();
  g.translate(0, 1.5, 0);
  paintGeometry(g, (x, y) => {
    const t = clamp(y / 3.0);
    const v = 0.55 + t * 0.35;
    return [v * 0.9, v * 0.78, v * 0.64];
  });
  return g;
}

function makePineGeometry() {
  const geos = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.2, 2.6, 6, 1, true).toNonIndexed();
  trunk.translate(0, 1.3, 0);
  paintGeometry(trunk, () => [0.36, 0.28, 0.2]);
  geos.push(trunk);
  const tiers = [
    [0.0, 1.9, 1.35, 1.15],
    [1.6, 1.35, 1.05, 1.0],
    [2.9, 1.0, 0.78, 0.9],
    [4.0, 0.7, 0.5, 0.8]
  ];
  for (const [y, r, h, _] of tiers) {
    const c = new THREE.ConeGeometry(r, h, 6, 1, true).toNonIndexed();
    c.translate(0, y + h * 0.5, 0);
    paintGeometry(c, (x, yy) => {
      const t = clamp((yy - y) / h);
      const v = 0.34 + t * 0.28;
      return [v * 0.82, v, v * 0.86];
    });
    geos.push(c);
  }
  const merged = mergeGeometries(geos);
  return merged;
}

/* ============================================================
 * World
 * ============================================================ */
export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.tex = getTextures();
    this.time = 0;
    this.colliders = [];
    this.interactables = INTERACTABLES.map((it) => ({ ...it }));
    this.dummy = null;
    this.clouds = [];
    this.petals = null;
    this.motes = null;
    this.smoke = [];
    this.waterSparkles = null;
    this.stats = {};
    this._tmpColor = new THREE.Color();

    // 观感（LOOKS）：默认 wuxia；applyLook 统一切换天空/雾/灯/水/远山/Tripo 材质
    this.look = 'wuxia';
    this._photoActive = false;       // 观景模式中（决定观景面光是否加入 scene）
    this._lookSubject = null;        // 主角对象（{x,y,z}，由 main 注入）→ 轮廓光/面光对位
    this._lookCamera = null;
    this._rimCfg = null;
    this._fillCfg = null;
    this._sparkle = LOOKS.wuxia.water;
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this.rimLight = null;            // 冷色轮廓光（仅 guoman 加入 scene，不投影）
    this.photoFillLight = null;      // 观景面光（仅 guoman + 观景加入 scene，不投影）
    this.mountainFar = [];           // 远山远环网格（guoman 略提亮、层次略淡）
    this._lookMats = new Set();      // 记录调过 roughness 的 Tripo 材质（切回 wuxia 精确还原）
    this._lookMatsOrig = new WeakMap();
    this._lookMatScanAt = -99;

    this._setupAtmosphere();
    this._buildTerrain();
    this._buildPaths();
    this._buildWater();
    this._buildMountains();
    const ctx = buildStructures(scene, this.tex);
    this.mats = ctx.mats;
    this.colliders = ctx.colliders;
    // M57/M69：临溪镇建筑/道具碰撞作为静态场景碰撞登记（不随 GLB 加载失败而撤销；无 GLB 的 Node 探针/NPC 校验照常生效）
    // 碰撞来自 PROP_COLLIDERS（由 GLB 真实几何自动生成；见 art/props_collision/footprints.mjs）
    for (const def of TOWN_PLACEMENTS) {
      for (const spec of PROP_COLLIDERS[def.id] || []) {
        this.colliders.push(spec.type === 'box'
          ? { type: 'box', x: spec.x, z: spec.z, hw: spec.hw, hd: spec.hd, yaw: spec.yaw || 0, cam: spec.cam }
          : { type: 'circle', x: spec.x, z: spec.z, r: spec.r, cam: spec.cam });
      }
    }
    this.fx = ctx.fx;
    this.dummy = this.fx.dummy;
    this._buildVegetation();
    this._buildAmbient();
    this._stats();
    // 基线：显式按 wuxia 段落一遍（与构造初始值一致；保证之后能精确恢复）
    this.applyLook('wuxia');
  }

  /* ---------------- 天光、雾、云 ---------------- */
  _setupAtmosphere() {
    const scene = this.scene;
    scene.background = new THREE.Color(PALETTE.fog);
    scene.fog = new THREE.Fog(new THREE.Color(PALETTE.fog), RENDER.fogNear, RENDER.fogFar);

    // 天空穹顶：手绘渐变 + 日晕 + 水墨云（1024×512 CanvasTexture）
    // A 阶段：地形 220m、远山外环 182m；穹顶半径 258（< 相机 far 270），随镜头移动
    const skyGeo = new THREE.SphereGeometry(258, 24, 14);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.tex.sky, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.renderOrder = -100;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    // 远云（A 阶段：云环随 220m 地形/北移中心外推到 135~235m，y 36~76）
    const rng = makeRng('clouds');
    for (let i = 0; i < 10; i++) {
      const baseOpacity = rng.range(0.22, 0.48);
      const mat = new THREE.SpriteMaterial({
        map: this.tex.cloud, color: 0xfff2dd, transparent: true,
        opacity: baseOpacity, depthWrite: false, fog: false, toneMapped: false
      });
      const sp = new THREE.Sprite(mat);
      const ang = rng.range(0, TAU);
      const r = rng.range(135, 235);
      sp.position.set(Math.cos(ang) * r, rng.range(36, 76), TERRAIN_CENTER.z + Math.sin(ang) * r);
      const sw = rng.range(84, 152);
      sp.scale.set(sw, sw * 0.38, 1);
      sp.renderOrder = -20;
      sp.userData.drift = rng.range(0.15, 0.45);
      sp.userData.ang = ang;
      sp.userData.r = r;
      sp.userData.baseOpacity = baseOpacity;
      scene.add(sp);
      this.clouds.push(sp);
    }

    // 光照
    this.hemi = new THREE.HemisphereLight(0xd6e7e4, 0x5d6b51, 0.88);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xfff1dd, 0.12);
    scene.add(this.ambient);

    const sun = new THREE.DirectionalLight(0xffe3b6, 1.72);
    sun.castShadow = true;
    sun.shadow.mapSize.set(RENDER.shadowMapSize, RENDER.shadowMapSize);
    sun.shadow.camera.left = -19;
    sun.shadow.camera.right = 19;
    sun.shadow.camera.top = 19;
    sun.shadow.camera.bottom = -19;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 95;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
    this._updateSun({ x: 0, z: 0 });
  }

  _updateSun(focus) {
    const s = this.sun;
    const d = SUN_DIR;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    s.target.position.set(focus.x, 1.0, focus.z);
    s.position.set(focus.x + (d.x / len) * 44, 1.0 + (d.y / len) * 44, focus.z + (d.z / len) * 44);
    s.target.updateMatrixWorld();
  }

  /* ============================================================
   * 观感（LOOKS）：写实武侠（默认/基线） ⇄ 国漫年番风
   * applyLook 一次切换：雾/背景/天空/远云/三盏基础灯/水面/远山/
   * 轮廓光 + 观景面光（仅 guoman 加入 scene，wuxia 移除 → 灯数回到基线）/
   * Tripo 材质 roughness（WeakMap 记原值，切回 wuxia 精确还原，metalness 不动）。
   * 参数全部来自 config.js 的 LOOKS；不引入后处理管线。
   * ============================================================ */
  setLookSubject(subject) {
    this._lookSubject = subject || null;
  }

  /** 观景模式开关：guoman 下进入时加入跟随镜头的面光，退出时移除 */
  setPhotoActive(active) {
    this._photoActive = !!active;
    const cfg = LOOKS[this.look] || LOOKS.wuxia;
    const wantFill = !!cfg.photoFill && this._photoActive;
    if (wantFill) {
      this._ensureLookLights();
      this.photoFillLight.color.set(cfg.photoFill.color);
      this.photoFillLight.intensity = cfg.photoFill.intensity;
      this._fillCfg = cfg.photoFill;
    }
    this._setLookLight(this.photoFillLight, wantFill);
    if (wantFill) this._updateLookLights(this._lookCamera, this._lookSubject);
    return wantFill;
  }

  applyLook(name) {
    const key = name === 'guoman' ? 'guoman' : 'wuxia';
    const cfg = LOOKS[key];
    this.look = key;

    // 1) 雾 / 背景 / 清屏色
    const fog = cfg.fog;
    if (this.scene.fog) {
      this.scene.fog.color.set(fog.color);
      this.scene.fog.near = fog.near;
      this.scene.fog.far = fog.far;
    }
    if (this.scene.background && this.scene.background.isColor) this.scene.background.set(fog.color);
    if (this.renderer && this.renderer.setClearColor) this.renderer.setClearColor(this.scene.fog.color, 1);

    // 2) 天空贴图（guoman 用懒烘焙的青蓝/暖云天空；wuxia 换回默认贴图，零额外开销）
    if (this.sky && this.sky.material) {
      const map = (this.tex && this.tex.skyFor) ? this.tex.skyFor(key) : this.tex.sky;
      if (this.sky.material.map !== map) {
        this.sky.material.map = map;
        this.sky.material.needsUpdate = true;
      }
    }

    // 3) 远云 Sprite
    const cloudCfg = cfg.clouds;
    for (const sp of this.clouds) {
      if (!sp.material) continue;
      const base = sp.userData.baseOpacity == null ? 0.35 : sp.userData.baseOpacity;
      sp.material.color.set(cloudCfg.color);
      sp.material.opacity = base * cloudCfg.opacity;
    }

    // 4) 基础灯：太阳 / 半球 / 环境
    this.hemi.color.set(cfg.hemi.sky);
    this.hemi.groundColor.set(cfg.hemi.ground);
    this.hemi.intensity = cfg.hemi.intensity;
    this.ambient.color.set(cfg.ambient.color);
    this.ambient.intensity = cfg.ambient.intensity;
    this.sun.color.set(cfg.sun.color);
    this.sun.intensity = cfg.sun.intensity;

    // 5) 水面
    if (this.waterMat) {
      this.waterMat.color.set(cfg.water.color);
      this.waterMat.opacity = cfg.water.opacity;
      this.waterMat.specular.set(cfg.water.specular);
      this.waterMat.shininess = cfg.water.shininess;
    }
    if (this.waterSparklesMat) this.waterSparklesMat.color.set(cfg.water.sparkleColor);
    this._sparkle = cfg.water;

    // 6) 远山：远环略提亮、层次略淡
    for (const m of this.mountainFar) {
      if (!m || !m.material) continue;
      m.material.emissive.set(cfg.mountains.farEmissive);
      m.material.emissiveIntensity = cfg.mountains.farEmissiveIntensity;
    }

    // 7) 观感灯：冷色轮廓光（guoman 常驻）+ 观景面光（guoman + 观景）
    const wantRim = !!cfg.rim;
    const wantFill = !!cfg.photoFill && this._photoActive;
    if (wantRim || wantFill) this._ensureLookLights();
    if (wantRim) {
      this.rimLight.color.set(cfg.rim.color);
      this.rimLight.intensity = cfg.rim.intensity;
      this._rimCfg = cfg.rim;
    }
    if (wantFill) {
      this.photoFillLight.color.set(cfg.photoFill.color);
      this.photoFillLight.intensity = cfg.photoFill.intensity;
      this._fillCfg = cfg.photoFill;
    }
    this._setLookLight(this.rimLight, wantRim);
    this._setLookLight(this.photoFillLight, wantFill);

    // 8) Tripo 材质 roughness（metalness 不变）；切回 wuxia 精确还原
    this._scanLookMaterials();
    this._lookMatScanAt = this.time || 0;

    // 9) 立即按上一帧相机摆好灯（首帧前无相机时，等 update 再摆）
    if ((this.rimLight && this.rimLight.parent) || (this.photoFillLight && this.photoFillLight.parent)) {
      this._updateLookLights(this._lookCamera, this._lookSubject);
    }
    return key;
  }

  /** 懒创建两盏观感灯（不投影；未启用时不进 scene，不占灯数） */
  _ensureLookLights() {
    if (!this.rimLight) {
      const rim = new THREE.DirectionalLight(0xffffff, 0);
      rim.name = 'look-rim';
      rim.castShadow = false;
      rim.target.name = 'look-rim-target';
      this.rimLight = rim;
    }
    if (!this.photoFillLight) {
      const fill = new THREE.DirectionalLight(0xffffff, 0);
      fill.name = 'look-photo-fill';
      fill.castShadow = false;
      fill.target.name = 'look-photo-fill-target';
      this.photoFillLight = fill;
    }
  }

  /** 加入/移除观感灯（连 target 一起），保证 wuxia 时 scene 灯数与基线一致 */
  _setLookLight(light, on) {
    if (!light) return;
    const tgt = light.target;
    if (on) {
      if (!light.parent) this.scene.add(light);
      if (tgt && !tgt.parent) this.scene.add(tgt);
    } else {
      if (light.parent) this.scene.remove(light);
      if (tgt && tgt.parent) this.scene.remove(tgt);
    }
  }

  /** 每帧对位：轮廓光在角色侧后上方（相对镜头，随镜头方位环绕）；观景面光跟随镜头打向面部 */
  _updateLookLights(camera, subject) {
    if (!camera || !subject) return;
    const px = subject.x, pz = subject.z;
    const py = typeof subject.y === 'number' ? subject.y : 0;

    if (this.rimLight && this.rimLight.parent && this._rimCfg) {
      const c = this._rimCfg;
      let fx = px - camera.position.x, fz = pz - camera.position.z;
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl; fz /= fl;
      const rx = -fz, rz = fx; // 屏幕右方向（水平）
      const tx = px, ty = py + c.targetY, tz = pz;
      this.rimLight.target.position.set(tx, ty, tz);
      this.rimLight.position.set(
        tx + fx * c.back + rx * c.side,
        ty + c.up,
        tz + fz * c.back + rz * c.side
      );
      this.rimLight.target.updateMatrixWorld();
      this.rimLight.updateMatrixWorld();
    }

    if (this.photoFillLight && this.photoFillLight.parent && this._fillCfg) {
      const c = this._fillCfg;
      const tx = px, ty = py + c.targetY, tz = pz;
      const q = camera.quaternion;
      const right = this._tmpRight.set(1, 0, 0).applyQuaternion(q);
      const up = this._tmpUp.set(0, 1, 0).applyQuaternion(q);
      this.photoFillLight.target.position.set(tx, ty, tz);
      this.photoFillLight.position.set(
        camera.position.x + right.x * c.side + up.x * c.up,
        camera.position.y + right.y * c.side + up.y * c.up,
        camera.position.z + right.z * c.side + up.z * c.up
      );
      this.photoFillLight.target.updateMatrixWorld();
      this.photoFillLight.updateMatrixWorld();
    }
  }

  /** Tripo 材质：guoman 略降 roughness（柔和高光，metalness 不变）；wuxia 精确还原 */
  _scanLookMaterials() {
    if (this.look === 'guoman') {
      const mc = LOOKS.guoman.materials || {};
      const factor = typeof mc.tripoRoughnessFactor === 'number' ? mc.tripoRoughnessFactor : 1;
      const minR = typeof mc.tripoRoughnessMin === 'number' ? mc.tripoRoughnessMin : 0.2;
      if (factor === 1) return;
      this.scene.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || !m.isMeshStandardMaterial) continue;
          if (!this._lookMats.has(m)) {
            this._lookMats.add(m);
            this._lookMatsOrig.set(m, Number.isFinite(m.roughness) ? m.roughness : 0.72);
          }
          const orig = this._lookMatsOrig.get(m);
          m.roughness = Math.max(minR, Math.min(1, orig * factor));
        }
      });
    } else {
      for (const m of this._lookMats) {
        const orig = this._lookMatsOrig.get(m);
        if (typeof orig === 'number') m.roughness = orig;
      }
    }
  }

  /* ---------------- 地形 ---------------- */
  _buildTerrain() {
    const N = TERRAIN_SEGMENTS;
    const size = TERRAIN_SIZE;
    const half = size / 2;
    const cx0 = TERRAIN_CENTER.x, cz0 = TERRAIN_CENTER.z;
    const verts = [], cols = [], uvs = [], idx = [];
    const cGrassA = new THREE.Color('#6a8a5a');
    const cGrassB = new THREE.Color('#829c62');
    const cGrassC = new THREE.Color('#9daa6d');
    const cDry = new THREE.Color('#a8a375');
    const cForest = new THREE.Color('#47634b');
    const cHill = new THREE.Color('#4c6450');
    const cRock = new THREE.Color('#777c6e');
    const cPath = new THREE.Color('#a98c60');
    const cBank = new THREE.Color('#898b74');
    const cGlade = new THREE.Color('#7f9861');
    const cArena = new THREE.Color('#928f7e');
    const cField = new THREE.Color('#8c8059');
    const cThresh = new THREE.Color('#b89a68');
    // A 阶段：宗门台地草色（山腰草甸，略偏冷绿）与石板路底色
    const cTerrace = new THREE.Color('#6f8660');
    const cStone = new THREE.Color('#8d8b7c');
    // M57 临溪镇：青石板铺地 / 镇内草地 / 运河岸坡与河底
    const cTownStone = new THREE.Color('#9a9688');
    const cTownGrass = new THREE.Color('#7f9562');
    const cCanal = new THREE.Color('#7c8574');
    const cCanalBed = new THREE.Color('#586b63');
    const tmp = new THREE.Color();
    for (let iz = 0; iz <= N; iz++) {
      for (let ix = 0; ix <= N; ix++) {
        const x = cx0 - half + (ix / N) * size;
        const z = cz0 - half + (iz / N) * size;
        const y = heightAt(x, z);
        verts.push(x, y, z);
        uvs.push(x / 5.6 + 0.19, z / 5.6 + 0.43);
        const m = terrainMasks(x, z, y);
        const n1 = fbm(x * 0.11 + 11.2, z * 0.11 + 4.6, 2);
        const n2 = fbm(x * 0.29 + 4.2, z * 0.29 + 9.8, 2);
        const n3 = fbm(x * 0.07 + 21.0, z * 0.07 + 13.0, 2);
        tmp.copy(cGrassA).lerp(cGrassB, smoothstep(0.35, 0.75, n1));
        if (n2 > 0.6) tmp.lerp(cDry, clamp((n2 - 0.6) * 2.0) * 0.55);
        if (n3 > 0.6) tmp.lerp(cGrassC, clamp((n3 - 0.6) * 2.2) * 0.6);
        if (m.rim > 0) tmp.lerp(cHill, clamp(m.rim * 1.15));
        if (m.rim > 0.6) tmp.lerp(cForest, clamp((m.rim - 0.6) * 1.6));
        // 宗门台地：山腰草甸；台地形体区（terrace）压住「高即岩」的刷色，避免台地变灰
        if (m.terrace > 0) tmp.lerp(cTerrace, m.terrace * 0.58);
        const rockW = clamp((y - 2.6) / 5.5) * 0.58 * (1 - m.terrace * 0.88);
        if (rockW > 0) tmp.lerp(cRock, rockW);
        if (m.field > 0) tmp.lerp(cField, m.field * 0.62);
        if (m.thresh > 0) tmp.lerp(cThresh, m.thresh * 0.86);
        if (m.glade > 0) tmp.lerp(cGlade, m.glade * 0.42);
        if (m.arena > 0) tmp.lerp(cArena, m.arena * 0.7);
        if (m.path > 0) tmp.lerp(cPath, m.path * 0.92);
        if (m.stone > 0) tmp.lerp(cStone, m.stone * 0.62);
        if (m.stream > 0) tmp.lerp(cBank, m.stream * 0.86);
        // M57 临溪镇：镇内草地底色 → 靠石板路铺地 → 运河岸坡/水底
        if (m.town > 0) tmp.lerp(cTownGrass, m.town * 0.52);
        if (m.townPave > 0) tmp.lerp(cTownStone, m.townPave * 0.9);
        if (m.canal > 0) {
          tmp.lerp(cCanal, m.canal * 0.9);
          if (y < WATER_Y - 0.08) tmp.lerp(cCanalBed, clamp((WATER_Y - 0.08 - y) / 0.5) * 0.85);
        }
        // 微小明暗颗粒
        const grain = 0.93 + 0.14 * valueNoise(x * 1.3 + 3, z * 1.3 + 7);
        cols.push(tmp.r * grain, tmp.g * grain, tmp.b * grain);
      }
    }
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const a = iz * (N + 1) + ix;
        const b = a + 1;
        const c = a + (N + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex.terrainDetail });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'terrain';
    this.scene.add(mesh);
    this.terrain = mesh;
  }

  /* ---------------- 土路飘带 ---------------- */
  _buildPaths() {
    const pos = [], uvs = [], idx = [];
    for (const path of PATHS) {
      // A 阶段：石板路（stone:true）不画土路飘带——由 landmarks.buildSect 铺石板/石阶/广场
      if (path.stone || path.noRibbon) continue;
      const pts = samplePolyline(path.pts, 0.7);
      const halfW = path.w * 0.68;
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
        const wob = 0.82 + 0.28 * valueNoise(p.x * 0.6 + 4, p.z * 0.6 + 8);
        const hw = halfW * wob;
        const lx = p.x + nx * hw, lz = p.z + nz * hw;
        const rx = p.x - nx * hw, rz = p.z - nz * hw;
        const yL = heightAt(lx, lz) + 0.035;
        const yR = heightAt(rx, rz) + 0.035;
        pos.push(lx, yL, lz, rx, yR, rz);
        uvs.push(0, dist / 2.3, 1, dist / 2.3);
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
    const mat = new THREE.MeshLambertMaterial({
      map: this.tex.dirt, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      alphaTest: 0.02
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.name = 'paths';
    this.scene.add(mesh);
    this.pathsMesh = mesh;
  }

  /* ---------------- 溪流 ---------------- */
  _buildWater() {
    const pos = [], uvs = [], idx = [];
    // A 阶段：北面溪流在 z≈-43.6 处以山泉收头（z -43..-46 地形抬升把水面盖住），水带自 -45.5 起；
    // M57：南端延到 90（地形南缘外扩到 z≈92；旧溪 z 38..84 段现在在 BOUNDS 内，不能断水）
    const z0 = -45.5, z1 = 90, step = 0.8;
    const rows = [];
    for (let z = z0; z <= z1 + 0.001; z += step) {
      const cx = streamCenterX(z);
      const d = (streamCenterX(z + 0.4) - streamCenterX(z - 0.4)) / 0.8;
      const nx = 1, nz = -d;
      const nl = Math.hypot(nx, nz) || 1;
      const halfW = 2.44 + 0.16 * Math.sin(z * 0.55 + 1.3);
      rows.push({
        lx: cx - (nx / nl) * halfW, lz: z - (nz / nl) * halfW,
        rx: cx + (nx / nl) * halfW, rz: z + (nz / nl) * halfW
      });
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      pos.push(r.lx, WATER_Y, r.lz, r.rx, WATER_Y, r.rz);
      uvs.push(0, r.lz / 4.3, 1, r.rz / 4.3 + 0.4);
    }
    for (let i = 0; i < rows.length - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const waterMap = this.tex.water.clone();
    waterMap.wrapS = THREE.RepeatWrapping;
    waterMap.wrapT = THREE.RepeatWrapping;
    waterMap.needsUpdate = true;
    const mat = new THREE.MeshPhongMaterial({
      map: waterMap, color: 0xcfe8e2, transparent: true, opacity: 0.9,
      shininess: 120, specular: 0xe8f7f0, side: THREE.DoubleSide, depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    mesh.receiveShadow = false;
    mesh.name = 'stream';
    this.scene.add(mesh);
    this.water = mesh;
    this.waterMat = mat;
    this.waterMap = waterMap;

    // M57 临溪镇运河水面：主体 z28.35..35.65（西端随旧溪水缘汇合，东到 x84.65）+ 镇口南汊 z35.65..40.65
    // 沿用溪水同一材质/水纹；与旧溪只在西端重叠 0.09m，不产生大面积共面。
    {
      const cpos = [], cuvs = [], cidx = [];
      const pushGrid = (x0, x1, z0, z1, nx, nz) => {
        const base = cpos.length / 3;
        for (let iz = 0; iz <= nz; iz++) {
          const z = z0 + ((z1 - z0) * iz) / nz;
          for (let ix = 0; ix <= nx; ix++) {
            const x = x0 + ((x1 - x0) * ix) / nx;
            cpos.push(x, WATER_Y, z);
            cuvs.push(x / 4.3 + 0.3, z / 4.3 + 0.4);
          }
        }
        for (let iz = 0; iz < nz; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            const a = base + iz * (nx + 1) + ix, b = a + 1, c = a + (nx + 1), d = c + 1;
            cidx.push(a, c, b, b, c, d);
          }
        }
      };
      // 主体：逐行让西缘贴合旧溪水缘（streamCenterX(z)+2.35），东缘 84.65
      {
        const nz = 10, z0 = TOWN_CANAL.meshZ0, z1 = TOWN_CANAL.meshZ1, nx = 12;
        const base = cpos.length / 3;
        for (let iz = 0; iz <= nz; iz++) {
          const z = z0 + ((z1 - z0) * iz) / nz;
          const xl = streamCenterX(z) + 2.35;
          for (let ix = 0; ix <= nx; ix++) {
            const x = xl + ((TOWN_CANAL.meshX1 - xl) * ix) / nx;
            cpos.push(x, WATER_Y, z);
            cuvs.push(x / 4.3 + 0.3, z / 4.3 + 0.4);
          }
        }
        for (let iz = 0; iz < nz; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            const a = base + iz * (nx + 1) + ix, b = a + 1, c = a + (nx + 1), d = c + 1;
            cidx.push(a, c, b, b, c, d);
          }
        }
      }
      // 镇口南汊（从主体南缘 z35.65 到 z40.65；x31.15..34.25）
      pushGrid(TOWN_CANAL.inlet.meshX0, TOWN_CANAL.inlet.meshX1, TOWN_CANAL.meshZ1, TOWN_CANAL.inlet.meshZ1, 2, 5);
      const cgeo = new THREE.BufferGeometry();
      cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
      cgeo.setAttribute('uv', new THREE.Float32BufferAttribute(cuvs, 2));
      cgeo.setIndex(cidx);
      cgeo.computeVertexNormals();
      const cmesh = new THREE.Mesh(cgeo, mat);
      cmesh.renderOrder = 1;
      cmesh.receiveShadow = false;
      cmesh.name = 'townCanal';
      this.scene.add(cmesh);
      this.townWater = cmesh;
    }

    // 水面碎光（A 阶段：北到 z≈-42，溪头山泉处不再撒碎光）
    const rng = makeRng('water-sparkle');
    const sp = [];
    for (let i = 0; i < 160; i++) {
      const z = rng.range(-42, 34);
      const cx = streamCenterX(z);
      sp.push(cx + rng.range(-1.9, 1.9), WATER_Y + 0.05, z);
    }
    // M57 运河碎光（主体 x 20..82 / z 29.6..34.4；避开桥面与码头正下方）
    for (let i = 0; i < 56; i++) {
      const x = rng.range(20, 82), z = rng.range(29.6, 34.4);
      if (Math.abs(x - TOWN_BRIDGE.x) < 2.6) continue;
      if (x > TOWN_DOCK.platform.x0 - 0.6 && x < TOWN_DOCK.platform.x1 + 0.6 && z > 30.8) continue;
      sp.push(x, WATER_Y + 0.05, z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const sm = new THREE.PointsMaterial({
      map: this.tex.softDot, color: 0xeafaf0, size: 0.34, transparent: true,
      opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, toneMapped: false
    });
    const sparkles = new THREE.Points(sg, sm);
    sparkles.frustumCulled = false;
    sparkles.renderOrder = 2;
    this.scene.add(sparkles);
    this.waterSparkles = sparkles;
    this.waterSparklesMat = sm;
  }

  /* ---------------- 远山 ---------------- */
  _buildMountains() {
    const group = new THREE.Group();
    group.name = 'mountains';
    const rng = makeRng('far-mountains');
    // A 阶段：地形 220m、中心北移 z=-28（x ±110 / z -138..82）；山环同中心北移：
    //   近山环 116~142m、远山环 152~182m；山体基座加大到 26~36m，与地形边缘重叠、不露边；
    //   雾 48~240m、穹顶 258m、相机 far 270m。
    const MC = { x: TERRAIN_CENTER.x, z: TERRAIN_CENTER.z };
    const layers = [
      { n: 16, rMin: 116, rMax: 142, hMin: 26, hMax: 46, base: '#4a6a62', top: '#6f8d84', baseR: 25, span: 28 },
      { n: 18, rMin: 152, rMax: 182, hMin: 38, hMax: 64, base: '#7b9991', top: '#a7bdb4', baseR: 34, span: 34 }
    ];
    const cBase = new THREE.Color(), cTop = new THREE.Color();
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      cBase.set(L.base); cTop.set(L.top);
      for (let i = 0; i < L.n; i++) {
        const ang = (i / L.n) * TAU + rng.range(-0.16, 0.16) + li * 0.21;
        const r = rng.range(L.rMin, L.rMax);
        // 北侧 / 西侧 / 东侧（青崖方向）抬高，南侧低一些，留出村南田畴的开阔天际
        const northK = 0.72 + 0.42 * clamp(-Math.sin(ang) * 0.8 + 0.35);
        const height = rng.range(L.hMin, L.hMax) * northK;
        const baseR = L.baseR * rng.range(0.78, 1.36);
        let g = new THREE.ConeGeometry(baseR, height, 7, 3, true).toNonIndexed();
        const pos = g.attributes.position;
        const seed = i * 7.3 + li * 19;
        for (let k = 0; k < pos.count; k++) {
          const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
          const hRel = clamp((y + height / 2) / height);
          const n = valueNoise(x * 0.23 + seed, z * 0.23 + seed * 0.7 + y * 0.11);
          const n2 = valueNoise(x * 0.5 + seed + 5, z * 0.5 + y * 0.3);
          const rad = 0.78 + 0.42 * n;
          pos.setXYZ(k, x * rad + (n2 - 0.5) * baseR * 0.26, y + (n2 - 0.5) * height * 0.12, z * rad + (n - 0.5) * baseR * 0.2);
          void hRel;
        }
        g.computeVertexNormals();
        paintGeometry(g, (x, y) => {
          const t = clamp((y + height / 2) / height);
          const v = 0.68 + t * 0.42 + (valueNoise(x * 0.2 + seed, y * 0.2) - 0.5) * 0.16;
          return [lerp(cBase.r, cTop.r, t) * v, lerp(cBase.g, cTop.g, t) * v, lerp(cBase.b, cTop.b, t) * v];
        });
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
        const m = new THREE.Mesh(g, mat);
        m.position.set(MC.x + Math.cos(ang) * r, height / 2 - 4.8, MC.z + Math.sin(ang) * r);
        m.rotation.y = rng.range(0, TAU);
        m.castShadow = false;
        m.receiveShadow = false;
        group.add(m);
        if (li === 1) this.mountainFar.push(m);
      }
    }
    // 青崖高崖（北 / 西北 / 东北 / 西 / 东）：比旧版更高更峭，立在宗门台地之后；
    // 北面正中偏西 (-1.75rad) 一峰最高，作为「青崖」主峰；台地 y=5 往上望，崖顶约 70m。
    const cliffs = [
      [-1.75, 142, 76, 26],   // 北（主峰，正对正殿/山门轴线偏西）
      [-1.15, 136, 70, 24],   // 东北
      [-2.35, 140, 72, 26],   // 西北
      [2.90, 138, 64, 27],    // 西
      [0.35, 142, 62, 27]     // 东
    ];
    for (const [ang, r, h, br] of cliffs) {
      let g = new THREE.ConeGeometry(br, h, 8, 4, true).toNonIndexed();
      const pos = g.attributes.position;
      const seed = ang * 13;
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
        const n = valueNoise(x * 0.2 + seed, z * 0.2 + seed * 0.6 + y * 0.12);
        const n2 = valueNoise(x * 0.48 + seed + 7, z * 0.48 + y * 0.2);
        pos.setXYZ(k, x * (0.66 + 0.56 * n), y + (n2 - 0.5) * h * 0.15, z * (0.66 + 0.56 * n) + (n2 - 0.5) * br * 0.3);
      }
      g.computeVertexNormals();
      paintGeometry(g, (x, y) => {
        const t = clamp((y + h / 2) / h);
        return [lerp(0.18, 0.34, t), lerp(0.29, 0.43, t), lerp(0.28, 0.38, t)];
      });
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      m.position.set(MC.x + Math.cos(ang) * r, h / 2 - 5.4, MC.z + Math.sin(ang) * r);
      m.rotation.y = 0.6;
      group.add(m);
    }
    this.scene.add(group);
    this.mountains = group;
  }

  /* ---------------- 植被 ---------------- */
  /** 树/竹/松的公共避让：土路、溪、旧地标、田块、新区地标、建筑碰撞、NPC/动物路线、旧道具 */
  _treeBlocked(x, z, pad = 0) {
    // A 阶段：北面放宽到 z -98（新区山腰/台地外围杂树）；宗门台地/登仙阶/演武场清空
    if (x < -54 || x > 50 || z < -98 || z > 42) return true;
    if (inSectClearing(x, z, 2.0 + pad)) return true;
    if (inTownClearing(x, z, 2.0 + pad)) return true;
    if (distToPaths(x, z) < 2.7 + pad) return true;
    if (streamAt(x, z) < 4.4 + pad) return true;
    if (distToArena(x, z) < 8.6 + pad) return true;
    if (distToGlade(x, z) < 7.4 + pad) return true;
    if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < 4.6 + pad) return true;
    if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 5.6 + pad) return true;
    if (Math.hypot(x - ANCHORS.garden.x, z - ANCHORS.garden.z) < 7.0 + pad) return true;
    if (Math.hypot(x - ANCHORS.oldTree.x, z - ANCHORS.oldTree.z) < 5.2 + pad) return true;
    if (inField(x, z, 2.2 + pad)) return true;
    if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < 6.4 + pad) return true;
    if (Math.hypot(x - ANCHORS.northPavilion.x, z - ANCHORS.northPavilion.z) < 5.6 + pad) return true;
    if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 4.4 + pad) return true;
    if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 4.2 + pad) return true;
    for (const b of BRIDGES) {
      if (Math.hypot(x - (b.x - b.halfLen), z - b.z) < 3.4 + pad || Math.hypot(x - (b.x + b.halfLen), z - b.z) < 3.4 + pad) return true;
    }
    if (pointInColliders(this.colliders, x, z, 2.8 + pad)) return true;
    if (nearKeepout(x, z, 0.2 + pad)) return true;
    return false;
  }

  _pineBlocked(x, z, pad = 0) {
    // A 阶段：北面松林/山脊松可到 z=-137（地形北缘）、x ±108；宗门台地/登仙阶/演武场清空
    if (x < -108 || x > 108 || z < -137 || z > 70) return true;
    if (inSectClearing(x, z, 1.2 + pad)) return true;
    if (inTownClearing(x, z, 2.6 + pad)) return true;
    if (distToPaths(x, z) < 2.8 + pad) return true;
    if (streamAt(x, z) < 5.4 + pad) return true;
    if (distToArena(x, z) < 9.6 + pad) return true;
    if (distToGlade(x, z) < 9.0 + pad) return true;
    if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < 5.0 + pad) return true;
    if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 6.0 + pad) return true;
    if (inField(x, z, 2.6 + pad)) return true;
    if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < 6.8 + pad) return true;
    if (Math.hypot(x - ANCHORS.northPavilion.x, z - ANCHORS.northPavilion.z) < 6.0 + pad) return true;
    if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 4.8 + pad) return true;
    if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 4.6 + pad) return true;
    for (const b of BRIDGES) {
      if (Math.hypot(x - (b.x - b.halfLen), z - b.z) < 3.8 + pad || Math.hypot(x - (b.x + b.halfLen), z - b.z) < 3.8 + pad) return true;
    }
    if (pointInColliders(this.colliders, x, z, 2.2 + pad)) return true;
    if (nearKeepout(x, z, 0.5 + pad)) return true;
    return false;
  }

  _bambooBlocked(x, z, pad = 0) {
    // A 阶段：北面竹丛可到 z=-96；宗门台地核心/登仙阶/演武场清空
    if (x < -52 || x > 48 || z < -96 || z > 40) return true;
    if (inSectClearing(x, z, 0.4 + pad)) return true;
    if (inTownClearing(x, z, 1.2 + pad)) return true;
    if (distToPaths(x, z) < 2.15 + pad) return true;
    if (streamAt(x, z) < 4.6 + pad) return true;
    if (distToGlade(x, z) < 6.8 + pad) return true;
    if (Math.hypot(x - ANCHORS.medit.x, z - ANCHORS.medit.z) < 4.2 + pad) return true;
    if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < 3.6 + pad) return true;
    if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 4.6 + pad) return true;
    if (inField(x, z, 1.8 + pad)) return true;
    if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < 5.2 + pad) return true;
    if (Math.hypot(x - ANCHORS.northPavilion.x, z - ANCHORS.northPavilion.z) < 4.8 + pad) return true;
    if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 3.8 + pad) return true;
    if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 3.6 + pad) return true;
    if (pointInColliders(this.colliders, x, z, 1.9 + pad)) return true;
    if (nearKeepout(x, z, 0.4 + pad)) return true;
    return false;
  }

  _buildVegetation() {
    const scene = this.scene;
    const rng = makeRng('vegetation-v1');
    const treeSpecs = [];

    // 有名字的树：家门口的桃、药圃旁的桃、山门前的春树、听泉旁的红枫、问剑台后的古木
    const specials = [
      { x: -15.8, z: 8.8, type: 'peach', scale: 0.92 },
      { x: -20.9, z: -6.0, type: 'peach', scale: 0.84 },
      // M67：原 (-13.0,12.6) 距开场镜头起点 (-12.2,13.3) 仅 1.06m，树冠怼镜头；西移 4.2m 到山门西侧
      { x: -16.0, z: 15.2, type: 'spring', scale: 1.00 },
      { x: 20.2, z: -3.6, type: 'maple', scale: 1.08 },
      { x: -3.5, z: -20.8, type: 'green', scale: 1.22 }
    ];
    for (const s of specials) treeSpecs.push({ ...s, special: true });

    // 外围杂树：避开道路、溪流、建筑与空地
    let guard = 0;
    while (treeSpecs.length < 31 && guard++ < 1500) {
      const ang = rng.range(0, TAU);
      const rr = Math.sqrt(rng()) * 35;
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr + 1.5;
      if (this._treeBlocked(x, z)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 5.2)) continue;
      const type = rng.pick(['green', 'green', 'spring', 'dark', 'green', 'peach']);
      treeSpecs.push({ x, z, type, scale: rng.range(0.82, 1.24) });
    }
    // 额外再添几棵靠村的树（固定点，均经过避让检查）
    for (const [x, z, type, sc] of [[-22.8, 2.8, 'green', 1.0], [9.4, -8.2, 'spring', 0.9], [12.6, 12.8, 'green', 0.94], [-22.6, 13.2, 'dark', 1.05], [21.2, 11.2, 'green', 1.0], [23.0, 5.2, 'spring', 0.92]]) {
      if (this._treeBlocked(x, z, -0.8)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 4.2)) continue;
      treeSpecs.push({ x, z, type, scale: sc });
    }

    // ---------- M48 新增：青崖果园（3×3 成行）+ 新区外围杂树 ----------
    // 果园树直接落在 FIELDS.orchard 内，行距/株距固定，不与环园土路（外圈）打架。
    const orchardTrees = [
      [-42.2, 2.4, 'peach', 1.05], [-39.8, 2.4, 'peach', 0.96], [-37.4, 2.4, 'spring', 1.00],
      [-42.2, 4.8, 'peach', 1.00], [-39.8, 4.8, 'green', 1.04], [-37.4, 4.8, 'peach', 0.95],
      [-42.2, 7.2, 'spring', 1.02], [-39.8, 7.2, 'peach', 1.00], [-37.4, 7.2, 'green', 1.06]
    ];
    for (const [x, z, type, scale] of orchardTrees) treeSpecs.push({ x, z, type, scale, orchard: true });

    const baseTrees = treeSpecs.length;
    const rngM = makeRng('vegetation-m48');
    let gm = 0;
    while (treeSpecs.length < baseTrees + 34 && gm++ < 6000) {
      const x = rngM.range(-51, 45), z = rngM.range(-43, 41);
      if (this._treeBlocked(x, z, 0.35)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 5.0)) continue;
      const type = rngM.pick(['green', 'green', 'spring', 'dark', 'green', 'peach', 'green', 'dark']);
      treeSpecs.push({ x, z, type, scale: rngM.range(0.84, 1.26) });
    }
    // 新区点名树：后山红枫、西坡果园外桃、东岸竹海旁春树
    for (const [x, z, type, sc] of [[-20.0, -35.4, 'maple', 1.05], [-37.4, 10.4, 'peach', 0.98], [37.2, 12.2, 'spring', 1.0], [-42.6, 29.6, 'dark', 1.08]]) {
      if (this._treeBlocked(x, z, -0.65)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 4.4)) continue;
      treeSpecs.push({ x, z, type, scale: sc });
    }

    // ---------- A 阶段：北面青崖宗台地点名树（枫/春/绿）+ 山腰外围杂树 ----------
    // 点名树在台地 y=5.0 上：西北角红枫 / 东北角春树 / 执事堂西绿荫 / 藏经阁东红枫 / 殿后与阁后各一
    for (const [x, z, type, sc] of [
      [-35.4, -56.2, 'maple', 1.05], [9.4, -56.0, 'spring', 1.0], [-36.2, -80.2, 'green', 1.0],
      [9.6, -80.6, 'maple', 1.0], [-8.6, -91.6, 'spring', 0.95], [8.6, -91.2, 'green', 1.0]
    ]) {
      treeSpecs.push({ x, z, type, scale: sc, sect: true });
    }
    const treeSectBase = treeSpecs.length;
    const rngTS = makeRng('trees-sect-north');
    let gts = 0;
    while (treeSpecs.length < treeSectBase + 10 && gts++ < 4000) {
      const x = rngTS.range(-45, 41), z = rngTS.range(-90, -43);
      if (this._treeBlocked(x, z, 0.45)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 5.0)) continue;
      const type = rngTS.pick(['green', 'dark', 'spring', 'maple', 'green', 'dark']);
      treeSpecs.push({ x, z, type, scale: rngTS.range(0.82, 1.16) });
    }

    // M57：临溪镇/运河/新官道 keepout（后置过滤，不改变旧区随机序列的候选抽取）
    for (let i = treeSpecs.length - 1; i >= 0; i--) if (townVegKeepout(treeSpecs[i].x, treeSpecs[i].z, 1.2)) treeSpecs.splice(i, 1);

    // ---------- M67 桃林补植 + 边界林带（固定点，后置追加：不改旧随机树序列） ----------
    // 目的：粉树 14→约 40 棵，成片落在官道/村南/西坡/东岸/临溪镇外围；同时用混合林带给
    // 远东/西南/镇东/镇南缘的大空地一点边界感与远景层次（不新增任务/奖励，纯场景）。
    // 规则：沿用既有树生成（同一 InstancedMesh / 树种配色 / 树干碰撞）；固定点用 groveOk
    // 校验土路/田块/溪流/旧道具/路线/POI 净空，镇内后巷桃树单独走镇区净空校验。
    const M67_PLANT = [
      // —— 官道南坡「青崖桃林」（官道西侧 + 西南缓坡；与坡上原有 1 棵 dark 混成林）——
      [-24.6, 33.4, 'peach', 1.02], [-24.8, 35.8, 'peach', 0.96], [-25.0, 38.4, 'peach', 1.00],
      [-22.4, 41.4, 'peach', 1.06], [-19.0, 42.2, 'peach', 0.98], [-17.6, 44.6, 'peach', 1.04],
      [-24.0, 46.2, 'peach', 1.02], [-27.8, 41.6, 'peach', 0.94], [-26.4, 44.2, 'peach', 0.96],
      // —— 村南（南坡农舍西侧 / 南坡稻田西南）——
      [-28.2, 25.0, 'peach', 1.00], [-30.2, 23.6, 'peach', 0.96], [-16.4, 22.6, 'peach', 0.98],
      // —— 西坡（果园南 / 西坡菜园外）——
      [-33.2, 11.0, 'peach', 1.00], [-28.0, 11.2, 'peach', 0.96], [-27.4, 13.6, 'peach', 1.02],
      [-25.6, 15.2, 'peach', 0.94], [-29.6, 16.8, 'peach', 0.98],
      // —— 东岸（茶田东 / 竹庐东南坡）——
      [37.4, 22.8, 'peach', 1.02], [39.6, 21.0, 'peach', 0.96], [41.2, 23.4, 'peach', 1.00], [39.0, 24.4, 'peach', 0.92],
      // —— 临溪镇外围（镇东 x≥84 / 镇南 z≥80）——
      [84.8, 49.5, 'peach', 1.04], [85.6, 55.6, 'peach', 0.98], [85.0, 62.4, 'peach', 1.06],
      [36.0, 80.8, 'peach', 1.02], [52.0, 81.2, 'peach', 0.96], [68.0, 81.0, 'peach', 1.04],
      // —— 远东野地 / 镇东边界林带（混合树种，给 97% 空地一点林带轮廓）——
      [88.0, 44.0, 'green', 1.08], [88.6, 56.0, 'dark', 1.05], [86.8, 72.0, 'spring', 0.98],
      [88.0, 14.0, 'green', 1.12], [84.8, 7.0, 'dark', 1.08], [80.0, 0.0, 'green', 1.10],
      [72.0, 4.0, 'spring', 1.02], [64.0, 10.0, 'dark', 1.04], [56.0, 22.0, 'maple', 1.00],
      [50.0, 14.0, 'green', 1.05], [44.0, 16.0, 'green', 0.98], [58.0, 16.0, 'spring', 0.96],
      // —— 西南野地 / 官道南坡林带（把 96% 空地收成远坡林带）——
      [-30.0, 52.0, 'dark', 1.10], [-34.0, 56.0, 'green', 1.06], [-28.0, 46.0, 'spring', 0.98],
      [-16.0, 48.0, 'green', 1.04], [-32.0, 62.0, 'green', 1.08], [-24.0, 66.0, 'maple', 1.00],
      [-20.0, 52.0, 'green', 1.06], [-38.0, 47.0, 'dark', 1.08], [-18.0, 56.0, 'spring', 0.98],
      [-26.0, 60.0, 'dark', 1.02]
    ];
    const m67GroveOk = (x, z) => {
      if (x < BOUNDS.minX + 1.2 || x > BOUNDS.maxX - 1.2 || z < BOUNDS.minZ + 1.2 || z > BOUNDS.maxZ - 1.2) return false;
      if (inSectClearing(x, z, 2.0)) return false;
      if (inTownClearing(x, z, 1.6)) return false;
      if (inTownCanal(x, z, 0.7)) return false;
      if (distToPaths(x, z) < 1.8) return false;   // 固定点桃树可贴路缘 1.1m（树干碰撞 r0.54 仍不压路）
      if (inField(x, z, 1.6)) return false;
      if (streamAt(x, z) < 3.8) return false;
      if (pointInColliders(this.colliders, x, z, 1.5)) return false;
      if (nearKeepout(x, z, -0.75)) return false;
      return true;
    };
    let m67Added = 0;
    const m67SpacingOk = (x, z) => {
      for (const t of treeSpecs) {
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < (t.grove ? 2.2 : 3.0)) return false; // 旧树 3.0m；同一片新桃林内 2.2m（近果园 2.4m 株距）
      }
      return true;
    };
    for (const [x, z, type, sc] of M67_PLANT) {
      if (!m67GroveOk(x, z)) continue;
      if (!m67SpacingOk(x, z)) continue;
      treeSpecs.push({ x, z, type, scale: sc, grove: 'm67' });
      m67Added++;
    }
    // 镇内后巷桃树：镇区 keepout 内（townVegKeepout 会整片滤掉），单独按建筑/道具/街巷净空落位
    for (const [x, z, sc] of [[57.2, 65.4, 0.94], [73.6, 72.8, 0.98], [27.9, 74.4, 0.96]]) {
      if (pointInColliders(this.colliders, x, z, 1.15)) continue;
      if (distToTownPaths(x, z) < 1.6) continue;
      if (inTownCanal(x, z, 0.6) || inField(x, z, 0.4)) continue;
      if (treeSpecs.some((t) => Math.hypot(t.x - x, t.z - z) < 3.0)) continue;
      treeSpecs.push({ x, z, type: 'peach', scale: sc, grove: 'm67-town' });
      m67Added++;
    }
    this.m67Trees = m67Added;

    // 树冠/树干实例
    const trunkGeo = makeTreeTrunkGeometry();
    const canopyGeo = makeTreeCanopyGeometry();
    const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const canopyMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpecs.length);
    trunks.castShadow = true; trunks.receiveShadow = true;
    canopies.castShadow = true; canopies.receiveShadow = true;
    const colors = {
      green: ['#5f7d52', '#6c8c59', '#75945f'],
      dark: ['#48694f', '#537455', '#5c7c5b'],
      spring: ['#93a56a', '#a4b274', '#b1bd7c'],
      peach: ['#d991a0', '#e5a7b0', '#eebac0'],
      maple: ['#b85a38', '#cb6d3f', '#d98a4c']
    };
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    treeSpecs.forEach((t, i) => {
      const gy = heightAt(t.x, t.z);
      const sc = t.scale || 1;
      dummy.position.set(t.x, gy, t.z);
      dummy.rotation.set(0, rng.range(0, TAU), 0);
      dummy.scale.set(sc * rng.range(0.9, 1.12), sc * rng.range(0.9, 1.18), sc * rng.range(0.9, 1.12));
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      c.set('#5c4a38').offsetHSL(0, 0, rng.range(-0.045, 0.045));
      trunks.setColorAt(i, c);
      dummy.position.set(t.x, gy + 3.3 * sc, t.z);
      dummy.rotation.set(0, rng.range(0, TAU), 0);
      dummy.scale.set(sc * rng.range(0.92, 1.12), sc * rng.range(0.92, 1.15), sc * rng.range(0.92, 1.12));
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      const pal = colors[t.type] || colors.green;
      c.set(pal[rng.int(0, pal.length - 1)]).offsetHSL(rng.range(-0.015, 0.015), rng.range(-0.04, 0.04), rng.range(-0.035, 0.035));
      canopies.setColorAt(i, c);
      // 树干碰撞（M69：按真实树干半径 0.20m×sc + 2cm；树冠不算；旧 0.42+0.12*sc 约 2.5 倍粗，空气墙）
      if (t.x > BOUNDS.minX - 0.5 && t.x < BOUNDS.maxX + 0.5 && t.z > BOUNDS.minZ - 0.5 && t.z < BOUNDS.maxZ + 0.5) {
        this.colliders.push({ type: 'circle', x: t.x, z: t.z, r: 0.20 * sc + 0.02, cam: false });
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.frustumCulled = false;
    canopies.frustumCulled = false;
    scene.add(trunks, canopies);
    this.treeSpecs = treeSpecs;

    // 松树：外围山脊（38~56m 环）+ 村北松林（M48 新增 46 棵，避开亭/练功场/云台/土路/动物路线）
    const pineGeo = makePineGeometry();
    const pineMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const pineList = [];
    const rngP = makeRng('pines-ring-m48');
    let pg = 0;
    while (pineList.length < 34 && pg++ < 5000) {
      const ang = rngP.range(0, TAU);
      const rr = rngP.range(38, 56);
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr + 2;
      if (this._pineBlocked(x, z, 0.35)) continue;
      if (pineList.some((p) => Math.hypot(p.x - x, p.z - z) < 4.0)) continue;
      pineList.push({ x, z, scale: rngP.range(0.92, 1.72), y: heightAt(x, z) });
    }
    const rngN = makeRng('pines-north-m48');
    let pn = 0;
    while (pineList.length < 34 + 38 && pn++ < 7000) {
      const x = rngN.range(-40, 33), z = rngN.range(-39.6, -23.6);
      if (this._pineBlocked(x, z, 0.0)) continue;
      if (pineList.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4)) continue;
      pineList.push({ x, z, scale: rngN.range(0.95, 1.7), y: heightAt(x, z) });
    }
    // 外圈山脊松林：贴着地形边缘（58~72m），把 156m 地形边缘与远山衔接起来；多为背景（界外不设碰撞）
    const rngR = makeRng('pines-rim-m48');
    let pr = 0;
    while (pineList.length < 34 + 38 + 26 && pr++ < 4000) {
      const ang = rngR.range(0, TAU);
      const rr = rngR.range(58, 72);
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr + 2;
      if (this._pineBlocked(x, z, 0.6)) continue;
      if (pineList.some((p) => Math.hypot(p.x - x, p.z - z) < 4.2)) continue;
      pineList.push({ x, z, scale: rngR.range(1.1, 1.95), y: heightAt(x, z) });
    }
    // ---------- A 阶段：北面宗门区松林（台地外围/登仙阶两翼/北坡）+ 点名古松 + 山脊背景松 ----------
    const rngSN = makeRng('pines-sect-north');
    let psn = 0;
    const pineSectStart = pineList.length;
    while (pineList.length < pineSectStart + 38 && psn++ < 9000) {
      const x = rngSN.range(-46, 42), z = rngSN.range(-91.5, -40.5);
      if (this._pineBlocked(x, z, 0.1)) continue;
      if (pineList.some((p) => Math.hypot(p.x - x, p.z - z) < 3.6)) continue;
      pineList.push({ x, z, scale: rngSN.range(0.95, 1.75), y: heightAt(x, z), sect: true });
    }
    // 点名古松：登仙阶两翼 6 + 台地四周 8 + 殿后/阁后 2（全部在界内 → 有树干碰撞）
    for (const [x, z, sc] of [
      [-19.8, -41.4, 1.32], [-9.4, -42.0, 1.22], [-19.6, -46.8, 1.42], [-9.8, -47.4, 1.28], [-20.4, -52.2, 1.50], [-8.6, -52.4, 1.36],
      [-39.2, -57.4, 1.42], [-39.6, -69.0, 1.56], [-39.8, -81.2, 1.48], [-39.0, -90.6, 1.62],
      [14.2, -58.2, 1.36], [14.6, -68.2, 1.50], [14.2, -78.6, 1.42], [13.6, -89.8, 1.56],
      [-7.2, -92.8, 1.30], [6.2, -92.6, 1.24]
    ]) {
      pineList.push({ x, z, scale: sc, y: heightAt(x, z), sect: true });
    }
    // 北面 / 西 / 东 山脊背景松（界外，不设碰撞；与远山衔接、遮住地形边）
    const rngSR = makeRng('pines-sect-rim');
    let psr = 0;
    const pineRimStart = pineList.length;
    while (pineList.length < pineRimStart + 18 && psr++ < 4000) {
      let x, z;
      if (rngSR.chance(0.62)) { x = rngSR.range(-92, 92); z = rngSR.range(-136, -96); }
      else if (rngSR.chance(0.5)) { x = rngSR.range(-107, -53); z = rngSR.range(-94, -42); }
      else { x = rngSR.range(47, 107); z = rngSR.range(-94, -42); }
      if (this._pineBlocked(x, z, 0.8)) continue;
      if (pineList.some((p) => Math.hypot(p.x - x, p.z - z) < 4.2)) continue;
      pineList.push({ x, z, scale: rngSR.range(1.15, 2.05), y: heightAt(x, z), sect: true });
    }
    // M57：临溪镇/运河/新官道 keepout（后置过滤松树；在候选抽完之后，保持旧区松林序列不变）
    for (let i = pineList.length - 1; i >= 0; i--) if (townVegKeepout(pineList[i].x, pineList[i].z, 1.6)) pineList.splice(i, 1);
    this._pinesSect = pineList.filter((p) => p.sect).length;

    const pines = new THREE.InstancedMesh(pineGeo, pineMat, pineList.length);
    pines.castShadow = true; pines.receiveShadow = true;
    pineList.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, rng.range(0, TAU), 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      pines.setMatrixAt(i, dummy.matrix);
      c.set(rng.pick(['#35594a', '#3e6250', '#4a6c57']));
      pines.setColorAt(i, c);
      if (p.x > BOUNDS.minX && p.x < BOUNDS.maxX && p.z > BOUNDS.minZ && p.z < BOUNDS.maxZ) {
        this.colliders.push({ type: 'circle', x: p.x, z: p.z, r: 0.46 });
      }
    });
    pines.instanceMatrix.needsUpdate = true;
    if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
    pines.frustumCulled = false;
    scene.add(pines);

    // ---------- 竹林 ----------
    const clumpCenters = [];
    // 东岸主竹林
    let bg = 0;
    while (clumpCenters.length < 30 && bg++ < 1600) {
      const x = rng.range(12.8, 30.5);
      const z = rng.range(-23.5, 15.5);
      const dx = x - 17.0, dz = z - 0.5;
      // 与听泉空地保持环状留白
      if (this._bambooBlocked(x, z)) continue;
      if (Math.hypot(x - ANCHORS.medit.x, z - ANCHORS.medit.z) < 4.2) continue;
      if (Math.hypot(x - ANCHORS.glade.x, z - ANCHORS.glade.z) < 6.4) continue;
      if (clumpCenters.some((p) => Math.hypot(p.x - x, p.z - z) < 2.0)) continue;
      if (Math.hypot(x - 20.2, z + 3.6) < 2.4) continue; // 红枫
      if (Math.hypot(x - 16.35, z + 0.7) < 2.2) continue;
      clumpCenters.push({ x, z, n: rng.int(4, 7), h: rng.range(1.0, 1.25) });
      void dx; void dz;
    }
    // 听泉空地环竹
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.25;
      const rr = 7.1 + (i % 3) * 1.0 + rng.range(-0.2, 0.5);
      const x = ANCHORS.glade.x + Math.cos(a) * rr;
      const z = ANCHORS.glade.z + Math.sin(a) * rr;
      if (this._bambooBlocked(x, z, -0.4)) continue;
      if (Math.hypot(x - ANCHORS.medit.x, z - ANCHORS.medit.z) < 3.6) continue;
      if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < 3.2) continue;
      if (clumpCenters.some((p) => Math.hypot(p.x - x, p.z - z) < 1.9)) continue;
      clumpCenters.push({ x, z, n: rng.int(4, 6), h: rng.range(1.0, 1.2) });
    }
    // 西岸/南侧点缀竹丛
    for (const [x, z] of [[-22.9, 9.8], [-23.2, 5.2], [-22.8, -14.8], [-13.8, 14.6], [7.2, 13.6], [7.4, -17.2], [22.8, -12.6], [25.6, 9.0]]) {
      if (this._bambooBlocked(x, z, 0.2)) continue;
      if (distToStream(x, z) < 4.4) continue;
      if (Math.hypot(x - ANCHORS.garden.x, z - ANCHORS.garden.z) < 4.8) continue;
      if (Math.hypot(x - ANCHORS.home.x, z - ANCHORS.home.z) < 5.2) continue;
      if (pointInColliders(this.colliders, x, z, 1.8)) continue;
      clumpCenters.push({ x, z, n: rng.int(3, 5), h: rng.range(0.92, 1.08) });
    }
    // M48：东岸竹海扩展（x 15..40 / z -37..33）+ 村西竹屋旁竹丛
    const rngB = makeRng('bamboo-m48');
    let bgn = 0;
    while (clumpCenters.length < 30 + 10 + 8 + 22 && bgn++ < 7000) {
      const x = rngB.range(15, 40), z = rngB.range(-37, 33);
      if (this._bambooBlocked(x, z, 0.0)) continue;
      if (Math.hypot(x - ANCHORS.medit.x, z - ANCHORS.medit.z) < 4.0) continue;
      if (Math.hypot(x - ANCHORS.glade.x, z - ANCHORS.glade.z) < 6.2) continue;
      if (Math.hypot(x - 20.2, z + 3.6) < 2.6) continue; // 红枫
      if (clumpCenters.some((p) => Math.hypot(p.x - x, p.z - z) < 2.0)) continue;
      clumpCenters.push({ x, z, n: rngB.int(4, 7), h: rngB.range(1.0, 1.28) });
    }
    for (const [x, z] of [[-43.4, -9.2], [-42.6, -14.4], [-40.8, -16.0], [-37.8, -15.6], [-35.2, -13.8], [-42.2, -6.2]]) {
      if (this._bambooBlocked(x, z, 0.15)) continue;
      if (Math.hypot(x - ANCHORS.westHut.x, z - ANCHORS.westHut.z) < 4.2) continue;
      if (clumpCenters.some((p) => Math.hypot(p.x - x, p.z - z) < 1.9)) continue;
      clumpCenters.push({ x, z, n: rng.int(4, 6), h: rng.range(0.96, 1.18) });
    }
    // A 阶段：北面竹丛 11 丛（溪头坡地 5 + 台地西缘 3 + 东缘 3）；避让宗门台地核心/登仙阶/石作
    const rngBS = makeRng('bamboo-sect');
    for (const [x, z] of [
      [1.6, -42.8], [-0.4, -46.0], [-2.2, -44.0], [2.6, -48.6], [3.0, -51.4],
      [-40.0, -60.0], [-40.4, -72.6], [-40.0, -83.6],
      [14.4, -60.8], [15.0, -72.0], [14.6, -83.8]
    ]) {
      if (this._bambooBlocked(x, z, 0.05)) continue;
      if (clumpCenters.some((p) => Math.hypot(p.x - x, p.z - z) < 2.1)) continue;
      clumpCenters.push({ x, z, n: rngBS.int(4, 6), h: rngBS.range(0.98, 1.24) });
    }
    // M57：临溪镇/运河/新官道 keepout（后置过滤竹丛）
    for (let i = clumpCenters.length - 1; i >= 0; i--) if (townVegKeepout(clumpCenters[i].x, clumpCenters[i].z, 1.4)) clumpCenters.splice(i, 1);
    // 生成竹竿与竹叶实例
    const stalkSpecs = [], leafSpecs = [];
    for (const c0 of clumpCenters) {
      for (let k = 0; k < c0.n; k++) {
        const a = rng.range(0, TAU);
        const rr = rng.range(0.15, 0.82);
        const x = c0.x + Math.cos(a) * rr, z = c0.z + Math.sin(a) * rr;
        if (inStream(x, z, 0.4)) continue;
        const gy = heightAt(x, z);
        const h = rng.range(4.4, 7.2) * c0.h;
        const leanX = rng.range(-0.09, 0.09), leanZ = rng.range(-0.09, 0.09);
        const scaleR = rng.range(0.8, 1.2);
        stalkSpecs.push({ x, y: gy, z, h, leanX, leanZ, scaleR, color: rng.pick(['#6b965f', '#7ba36b', '#5e8a58', '#86aa70', '#6f9a66']) });
        const leafY = gy + h * rng.range(0.62, 0.96);
        leafSpecs.push({ x: x + leanX * h * 0.7, y: leafY, z: z + leanZ * h * 0.7, scale: rng.range(0.85, 1.45), rot: rng.range(0, TAU), color: rng.pick(['#7da367', '#8aad70', '#6f965d', '#95b375']) });
        if (rng.chance(0.45)) {
          leafSpecs.push({ x: x + rng.range(-0.6, 0.6), y: leafY - rng.range(0.5, 1.2), z: z + rng.range(-0.6, 0.6), scale: rng.range(0.65, 1.05), rot: rng.range(0, TAU), color: rng.pick(['#7da367', '#8aad70', '#6f965d']) });
        }
      }
    }
    const stalkGeo = makeBambooStalkGeometry();
    const leafGeo = makeBambooLeafGeometry();
    const stalkMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkSpecs.length);
    stalks.castShadow = true; stalks.receiveShadow = true;
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafSpecs.length);
    leaves.castShadow = true; leaves.receiveShadow = true;
    stalkSpecs.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.leanZ, rng.range(0, TAU), -s.leanX);
      dummy.scale.set(s.scaleR, s.h, s.scaleR);
      dummy.updateMatrix();
      stalks.setMatrixAt(i, dummy.matrix);
      c.set(s.color);
      stalks.setColorAt(i, c);
    });
    leafSpecs.forEach((l, i) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(rng.range(-0.2, 0.2), l.rot, rng.range(-0.2, 0.2));
      dummy.scale.setScalar(l.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      c.set(l.color);
      leaves.setColorAt(i, c);
    });
    stalks.instanceMatrix.needsUpdate = true;
    if (stalks.instanceColor) stalks.instanceColor.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    stalks.frustumCulled = false;
    leaves.frustumCulled = false;
    scene.add(stalks, leaves);
    this.bambooClumps = clumpCenters.length;

    // ---------- 山石 ----------
    const rockSpecs = [];
    // 溪岸卵石（M48：沿全溪 -38..35）
    for (let i = 0; i < 72; i++) {
      const z = rng.range(-38, 35);
      if (BRIDGES.some((b) => Math.abs(z - b.z) < 1.9)) continue;
      const cx = streamCenterX(z);
      const side = rng.chance(0.5) ? 1 : -1;
      const ds = rng.range(2.35, 3.7);
      const x = cx + side * ds;
      if (distToPaths(x, z) < 1.35) continue;
      if (inField(x, z, 0.3)) continue;
      if (pointInColliders(this.colliders, x, z, 0.5)) continue;
      if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 4.4) continue;
      const sc = rng.range(0.28, 0.9);
      rockSpecs.push({ x, z, y: heightAt(x, z) + 0.05, s: sc, sy: rng.range(0.5, 0.9), rot: rng.range(0, TAU), color: rng.pick(['#8a8d7f', '#7b8176', '#989a88', '#727a70']), collide: sc > 0.55 && distToPaths(x, z) > 2.0 && !nearKeepout(x, z, 0) });
    }
    // 溪中石
    for (let i = 0; i < 16; i++) {
      const z = rng.range(-36, 34);
      if (BRIDGES.some((b) => Math.abs(z - b.z) < 2.2)) continue;
      const x = streamCenterX(z) + rng.range(-1.4, 1.4);
      rockSpecs.push({ x, z, y: WATER_Y - 0.06, s: rng.range(0.35, 0.8), sy: rng.range(0.5, 0.8), rot: rng.range(0, TAU), color: rng.pick(['#6e7a70', '#7d877b', '#5e6d66']), collide: false });
    }
    // 村中与草坡散石（M48：覆盖新区；避让路线/旧道具/见闻点/田块/地标）
    let rg = 0;
    while (rockSpecs.filter((r) => r.village).length < 20 && rg++ < 2200) {
      const x = rng.range(-46, 40), z = rng.range(-38, 34);
      if (inTownClearing(x, z, 1.0)) continue;
      if (distToPaths(x, z) < 2.2) continue;
      if (distToStream(x, z) < 3.8) continue;
      if (distToArena(x, z) < 6.9) continue;
      if (Math.hypot(x - ANCHORS.glade.x, z - ANCHORS.glade.z) < 4.8) continue;
      if (Math.hypot(x - ANCHORS.oldTree.x, z - ANCHORS.oldTree.z) < 3.6) continue;
      if (Math.hypot(x - ANCHORS.garden.x, z - ANCHORS.garden.z) < 4.6) continue;
      if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 4.6) continue;
      if (inField(x, z, 0.8)) continue;
      if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < 5.4) continue;
      if (Math.hypot(x - ANCHORS.northPavilion.x, z - ANCHORS.northPavilion.z) < 5.0) continue;
      if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 4.0) continue;
      if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 4.0) continue;
      if (BRIDGES.some((b) => Math.hypot(x - (b.x - b.halfLen), z - b.z) < 3.2 || Math.hypot(x - (b.x + b.halfLen), z - b.z) < 3.2)) continue;
      if (pointInColliders(this.colliders, x, z, 1.4)) continue;
      if (nearKeepout(x, z, 0.2)) continue;
      if (rockSpecs.some((r) => Math.hypot(r.x - x, r.z - z) < 2.2)) continue;
      const sc = rng.range(0.45, 1.05);
      rockSpecs.push({ x, z, y: heightAt(x, z) + 0.04, s: sc, sy: rng.range(0.55, 0.95), rot: rng.range(0, TAU), color: rng.pick(['#888b7d', '#7c8277', '#949685']), collide: true, village: true });
    }
    // 山石（外围山脊 42~72m）
    for (let i = 0; i < 24; i++) {
      const ang = rng.range(0, TAU);
      const rr = rng.range(42, 72);
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr + 2;
      if (inTownClearing(x, z, 1.5)) continue;
      if (distToStream(x, z) < 4.6) continue;
      if (distToPaths(x, z) < 2.2) continue;
      if (inField(x, z, 1.0)) continue;
      if (pointInColliders(this.colliders, x, z, 1.5)) continue;
      if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 3.6) continue;
      rockSpecs.push({ x, z, y: heightAt(x, z) + 0.05, s: rng.range(0.7, 1.9), sy: rng.range(0.55, 1.0), rot: rng.range(0, TAU), color: rng.pick(['#7e8476', '#8a8c7d', '#6e756a']), collide: false });
    }
    // ---------- A 阶段：北面宗门区山石（随机 26 + 点名 11）：台地外围/登仙阶两翼/溪头石丛/台地角石 ----------
    {
      const rngRS = makeRng('rocks-sect');
      let rs = 0;
      const rockSectStart = rockSpecs.length;
      while (rockSpecs.length < rockSectStart + 26 && rs++ < 5000) {
        const x = rngRS.range(-46, 41), z = rngRS.range(-91, -41);
        if (inSectClearing(x, z, 0.7)) continue;
        if (inSectPaving(x, z, 1.2)) continue;
        if (distToPaths(x, z) < 2.2) continue;
        if (streamAt(x, z) < 3.8) continue;
        if (pointInColliders(this.colliders, x, z, 1.4)) continue;
        if (nearKeepout(x, z, 0.2)) continue;
        if (rockSpecs.some((r) => Math.hypot(r.x - x, r.z - z) < 2.2)) continue;
        const sc = rngRS.range(0.5, 1.25);
        rockSpecs.push({ x, z, y: heightAt(x, z) + 0.05, s: sc, sy: rngRS.range(0.55, 1.0), rot: rngRS.range(0, TAU), color: rngRS.pick(['#888b7d', '#7c8277', '#949685', '#6f766c']), collide: sc > 0.55 });
      }
      // 点名：溪头山泉石丛 3（不碰撞）、台地四角 4（碰撞）、东西山坡大石 4（界内但不挡路）
      for (const [x, z, sc, sy, col] of [
        [8.7, -43.2, 0.85, 0.75, false], [6.0, -42.4, 0.60, 0.70, false], [9.3, -44.2, 0.55, 0.65, false],
        [10.9, -57.4, 0.90, 0.80, true], [-36.4, -58.2, 0.95, 0.85, true], [10.2, -90.8, 0.85, 0.80, true], [-35.5, -91.6, 0.90, 0.80, true],
        [16.6, -63.4, 1.50, 0.90, false], [17.2, -76.2, 1.35, 0.85, false], [-40.8, -65.2, 1.45, 0.90, false], [-40.2, -77.8, 1.30, 0.85, false]
      ]) {
        rockSpecs.push({ x, z, y: heightAt(x, z) + 0.05, s: sc, sy, rot: rng.range(0, TAU), color: rng.pick(['#888b7d', '#7c8277', '#949685', '#6f766c']), collide: col });
      }
    }
    // 路面小石子（不碰撞；A 阶段只撒土路，石板路由铺地/飘带承担）
    const dirtPathsPebble = PATHS.filter((p) => !p.stone && !p.noRibbon && !p.id.startsWith('town'));
    for (let i = 0; i < 110; i++) {
      const path = rng.pick(dirtPathsPebble);
      const seg = rng.int(0, path.pts.length - 2);
      const a = path.pts[seg], b = path.pts[seg + 1];
      const t = rng();
      const tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      const off = rng.range(-1, 1) * (path.w * 0.62);
      const x = a[0] + tx * t + nx * off, z = a[1] + tz * t + nz * off;
      if (inStream(x, z, 0.3) || BRIDGES.some((b) => Math.abs(z - b.z) < 1.4)) continue;
      if (inField(x, z, 0.2)) continue;
      rockSpecs.push({ x, z, y: heightAt(x, z) + 0.025, s: rng.range(0.08, 0.22), sy: rng.range(0.35, 0.6), rot: rng.range(0, TAU), color: rng.pick(['#b8ad8e', '#a89d80', '#c7bd9e', '#918b76']), collide: false });
    }
    // M57：新官道（镇外段）路面小石子（独立 rng，不扰动旧序列）
    {
      const rngTP = makeRng('town-road-pebbles');
      const townDirt = PATHS.filter((p) => !p.stone && !p.noRibbon && p.id.startsWith('town'));
      for (let i = 0; i < 34; i++) {
        const path = rngTP.pick(townDirt);
        const seg = rngTP.int(0, path.pts.length - 2);
        const a = path.pts[seg], b = path.pts[seg + 1];
        const t = rngTP();
        const tx = b[0] - a[0], tz = b[1] - a[1];
        const tl = Math.hypot(tx, tz) || 1;
        const nx = -tz / tl, nz = tx / tl;
        const off = rngTP.range(-1, 1) * (path.w * 0.62);
        const x = a[0] + tx * t + nx * off, z = a[1] + tz * t + nz * off;
        if (inStream(x, z, 0.3) || isOnBridge(x, z, 0.2) || inTownCanal(x, z, 0.4)) continue;
        rockSpecs.push({ x, z, y: heightAt(x, z) + 0.025, s: rngTP.range(0.08, 0.22), sy: rngTP.range(0.35, 0.6), rot: rngTP.range(0, TAU), color: rngTP.pick(['#b8ad8e', '#a89d80', '#c7bd9e', '#918b76']), collide: false });
      }
    }
    // M57：临溪镇/运河/新官道 keepout（后置过滤山石）
    for (let i = rockSpecs.length - 1; i >= 0; i--) if (townVegKeepout(rockSpecs[i].x, rockSpecs[i].z, 0.4)) rockSpecs.splice(i, 1);
    const rockGeo = makeRockGeometry(5, 0);
    paintGeometry(rockGeo, (x, y) => {
      const t = clamp((y + 0.8) / 1.6);
      const v = 0.58 + t * 0.5;
      return [v, v, v * 0.95];
    });
    // M70：量出石块几何的最大水平半径（按石头真实大小定「大石挡路 / 小石可踢」）
    let ROCK_GEO_R = 0;
    {
      const pos = rockGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const rr = Math.hypot(pos.getX(i), pos.getZ(i));
        if (rr > ROCK_GEO_R) ROCK_GEO_R = rr;
      }
    }
    const ROCK_BIG_S = 0.85;      // 摆放 scale ≥0.85（视觉宽约 1.5m+）算大石：挡路；更小的算小石：不挡、可踢飞
    const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpecs.length);
    rocks.castShadow = true; rocks.receiveShadow = true;
    const kickRocks = [];
    rockSpecs.forEach((r, i) => {
      // 注意 rng 取值顺序必须与旧版一致（rx, rz, sx, sz），否则后面芦苇/草丛的随机序列会整体漂移
      const rx0 = rng.range(-0.12, 0.12);
      const rz0 = rng.range(-0.12, 0.12);
      const sx = r.s * rng.range(0.85, 1.22);
      const sz = r.s * rng.range(0.85, 1.22);
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(rx0, r.rot, rz0);
      dummy.scale.set(sx, r.s * r.sy, sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      c.set(r.color);
      rocks.setColorAt(i, c);
      const inPlay = r.x > BOUNDS.minX - 0.5 && r.x < BOUNDS.maxX + 0.5 && r.z > BOUNDS.minZ - 0.5 && r.z < BOUNDS.maxZ + 0.5;
      const wet = inStream(r.x, r.z, 0.2) || r.y <= WATER_Y + 0.12;   // 溪里/水边石：玩家够不着，不给碰撞/踢
      if (!inPlay || wet) return;
      const rVis = ROCK_GEO_R * Math.max(sx, sz);   // 视觉最大水平半径
      if (r.s >= ROCK_BIG_S) {
        // 大石：按真实大小挡路（旧 0.62*s 偏小会陷进石里/卡脚；新 0.92*s 贴轮廓，沿圆滑开不卡）
        this.colliders.push({ type: 'circle', x: r.x, z: r.z, r: Math.max(0.58, r.s * 0.92), cam: false, rock: true });
      } else {
        // 小石：不挡路；玩家走过/跑过会把它踢飞（world._updateRocks）
        kickRocks.push({
          i, x: r.x, z: r.z, y: r.y, sx, sy: r.s * r.sy, sz, r: Math.max(0.12, rVis * 0.85),
          rot: r.rot, rx: rx0, ry: r.rot, rz: rz0, rx0, rz0,
          active: false, rest: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0
        });
      }
    });
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.frustumCulled = false;
    scene.add(rocks);
    this.rockField = { mesh: rocks, kick: kickRocks, active: [], dummy: new THREE.Object3D() };
    this._rockFocus = null;
    this._rockRng = makeRng('rock-kick');

    // ---------- 岸边芦苇 ----------
    const reedSpecs = [];
    for (let i = 0; i < 190; i++) {
      const z = rng.range(-42.4, 35); // A 阶段：北到溪头山泉（z≈-43.6）为止
      if (BRIDGES.some((b) => Math.abs(z - b.z) < 2.0)) continue;
      const cx = streamCenterX(z);
      const side = rng.chance(0.5) ? 1 : -1;
      const ds = rng.range(2.45, 3.35);
      const x = cx + side * ds;
      if (distToPaths(x, z) < 1.6) continue;
      if (inField(x, z, 0.3)) continue;
      if (pointInColliders(this.colliders, x, z, 0.25)) continue;
      if (nearKeepout(x, z, -0.2)) continue;
      const gy = heightAt(x, z);
      if (gy < WATER_Y - 0.25) continue;
      reedSpecs.push({ x, z, y: Math.max(gy, WATER_Y - 0.12), s: rng.range(0.72, 1.25), rot: rng.range(0, TAU), color: rng.pick(['#b8ab72', '#9ca268', '#c5b37a', '#8b9a60']) });
    }
    // 听泉潭边芦苇（西侧栈桥口留空）
    {
      const p = ANCHORS.eastPond;
      const gy = heightAt(p.x, p.z);
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * TAU + 0.35;
        if (Math.abs(ang - Math.PI) < 0.62) continue;
        const rr = p.r + rng.range(0.05, 0.34);
        const x = p.x + Math.cos(ang) * rr, z = p.z + Math.sin(ang) * rr;
        if (pointInColliders(this.colliders, x, z, 0.2)) continue;
        reedSpecs.push({ x, z, y: gy - 0.02, s: rng.range(0.62, 1.02), rot: rng.range(0, TAU), color: rng.pick(['#b8ab72', '#9ca268', '#c5b37a', '#8b9a60']) });
      }
    }
    // ---------- 草丛 ----------
    const grassSpecs = [];
    let gg = 0;
    while (grassSpecs.length < 3300 && gg++ < 30000) {
      const x = rng.range(-48, 42);
      const z = rng.range(-40, 37);
      if (inTownClearing(x, z, 0.6)) continue;
      if (distToPaths(x, z) < 0.85) continue;
      if (distToStream(x, z) < 2.55) continue;
      if (distToArena(x, z) < 6.1) continue;
      if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < ANCHORS.pond.r + 0.3) continue;
      if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < ANCHORS.eastPond.r + 0.35) continue;
      if (Math.abs(x - ANCHORS.garden.x) < 3.0 && Math.abs(z - ANCHORS.garden.z) < 2.4) continue;
      if (inField(x, z, 0.3)) continue;
      if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < ANCHORS.threshing.r + 0.25) continue;
      if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 3.25) continue;
      if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 2.55) continue;
      if (minRouteDist(x, z) < 0.62) continue;
      if (PROP_KEEPOUT.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.38)) continue;
      if (pointInColliders(this.colliders, x, z, 0.32)) continue;
      const y = heightAt(x, z);
      if (y > 9.2) continue;
      grassSpecs.push({ x, y, z, s: rng.range(0.72, 1.6), rot: rng.range(0, TAU), color: rng.pick(['#ffffff', '#e8f0d8', '#f4ecc9', '#dce8cc', '#fff6df']) });
    }
    // A 阶段：北面草地（台地草甸 + 坡地 + 台地外沿；约 620 丛）——避开铺地/石阶/石作/路径/道具/NPC 位
    let ggn = 0, northGrass = 0;
    while (northGrass < 620 && ggn++ < 16000) {
      const x = rng.range(-47, 41);
      const z = rng.range(-91, -41);
      if (inSectPaving(x, z, 0.5)) continue;
      if (Math.abs(x + 14.6) < 2.55 && z > -54.7 && z < -38.0) continue; // 登仙阶石面
      if (distToPaths(x, z) < 0.85) continue;
      if (streamAt(x, z) < 2.55) continue;
      if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 2.55) continue;
      if (minRouteDist(x, z) < 0.62) continue;
      if (PROP_KEEPOUT.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.38)) continue;
      if (SECT_NPC_SPOTS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.85)) continue;
      if (pointInColliders(this.colliders, x, z, 0.32)) continue;
      const y = heightAt(x, z);
      if (y > 11.8) continue;
      grassSpecs.push({ x, y, z, s: rng.range(0.72, 1.55), rot: rng.range(0, TAU), color: rng.pick(['#ffffff', '#e8f0d8', '#f4ecc9', '#dce8cc', '#fff6df']) });
      northGrass++;
    }
    // M57：临溪镇/运河/新官道 keepout（后置过滤草丛）
    for (let i = grassSpecs.length - 1; i >= 0; i--) if (townVegKeepout(grassSpecs[i].x, grassSpecs[i].z, 0.2)) grassSpecs.splice(i, 1);
    const grassGeo = makeGrassTuftGeometry();
    const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassSpecs.length);
    grass.castShadow = false; grass.receiveShadow = true;
    grassSpecs.forEach((g, i) => {
      dummy.position.set(g.x, g.y + 0.01, g.z);
      dummy.rotation.set(0, g.rot, 0);
      dummy.scale.set(g.s, g.s * rng.range(0.8, 1.3), g.s);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      c.set(g.color);
      grass.setColorAt(i, c);
    });
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    grass.frustumCulled = false;
    scene.add(grass);

    // ---------- 野花 ----------
    const flowerSpecs = [];
    let fg = 0;
    while (flowerSpecs.length < 400 && fg++ < 9000) {
      const x = rng.range(-47, 41);
      const z = rng.range(-39, 36);
      if (inTownClearing(x, z, 0.6)) continue;
      if (distToPaths(x, z) < 1.15) continue;
      if (distToStream(x, z) < 2.9) continue;
      if (distToArena(x, z) < 6.3) continue;
      if (Math.hypot(x - ANCHORS.pond.x, z - ANCHORS.pond.z) < ANCHORS.pond.r + 0.2) continue;
      if (Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < ANCHORS.eastPond.r + 0.3) continue;
      if (inField(x, z, 0.45)) continue;
      if (Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z) < ANCHORS.threshing.r + 0.3) continue;
      if (Math.hypot(x - ANCHORS.northTrain.x, z - ANCHORS.northTrain.z) < 3.3) continue;
      if (Math.hypot(x - ANCHORS.northView.x, z - ANCHORS.northView.z) < 2.6) continue;
      if (pointInColliders(this.colliders, x, z, 0.35)) continue;
      if (minRouteDist(x, z) < 0.45) continue;
      if (PROP_KEEPOUT.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.3)) continue;
      const y = heightAt(x, z);
      if (y > 8.8) continue;
      // 空地、田埂、果园/听泉潭/竹海旁花更密
      const near = Math.hypot(x - ANCHORS.glade.x, z - ANCHORS.glade.z) < 8.5
        || distToFieldEdge(x, z) < 2.8
        || Math.hypot(x - ANCHORS.eastPond.x, z - ANCHORS.eastPond.z) < 7.5
        || Math.hypot(x - 26.0, z + 3.0) < 8.0;
      if (!near && rng.chance(0.58)) continue;
      const col = rng.pick(['#ffffff', '#f4d98a', '#e9b7c8', '#cdb6de', '#f7e6d0', '#f0c96a']);
      flowerSpecs.push({ x, y, z, s: rng.range(0.75, 1.35), rot: rng.range(0, TAU), color: col });
    }
    // A 阶段：北面野花（约 90 朵；台地草甸/登仙阶坡地/台地外沿更密）
    let fgn = 0, northFlowers = 0;
    while (northFlowers < 90 && fgn++ < 6000) {
      const x = rng.range(-46, 40), z = rng.range(-90.5, -42);
      if (inSectPaving(x, z, 0.55)) continue;
      if (Math.abs(x + 14.6) < 2.6 && z > -54.7 && z < -38.0) continue;
      if (distToPaths(x, z) < 1.15) continue;
      if (streamAt(x, z) < 2.9) continue;
      if (pointInColliders(this.colliders, x, z, 0.35)) continue;
      if (minRouteDist(x, z) < 0.45) continue;
      if (PROP_KEEPOUT.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.3)) continue;
      if (SECT_NPC_SPOTS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.9)) continue;
      const y = heightAt(x, z);
      if (y > 11.2) continue;
      const near = sectTerraceWeight(x, z) > 0.15 || (Math.abs(x + 14.6) < 10 && z < -38 && z > -54);
      if (!near && rng.chance(0.55)) continue;
      const col = rng.pick(['#ffffff', '#f4d98a', '#e9b7c8', '#cdb6de', '#f7e6d0', '#f0c96a']);
      flowerSpecs.push({ x, y, z, s: rng.range(0.75, 1.3), rot: rng.range(0, TAU), color: col });
      northFlowers++;
    }
    // M57：临溪镇/运河/新官道 keepout（后置过滤野花）
    for (let i = flowerSpecs.length - 1; i >= 0; i--) if (townVegKeepout(flowerSpecs[i].x, flowerSpecs[i].z, 0.2)) flowerSpecs.splice(i, 1);
    const flowerGeo = makeFlowerGeometry();
    const flowerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpecs.length);
    flowers.castShadow = false; flowers.receiveShadow = true;
    flowerSpecs.forEach((f, i) => {
      dummy.position.set(f.x, f.y + 0.02, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
      c.set(f.color);
      flowers.setColorAt(i, c);
    });
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    flowers.frustumCulled = false;
    scene.add(flowers);

    this._vegCounts = {
      trees: treeSpecs.length, pines: pineList.length, pinesSect: this._pinesSect || 0, bambooClumps: clumpCenters.length,
      bambooStalks: stalkSpecs.length, bambooLeaves: leafSpecs.length,
      rocks: rockSpecs.length, reeds: reedSpecs.length, grass: grassSpecs.length, flowers: flowerSpecs.length,
      bambooClumpsSect: 11
    };
  }

  /* ---------------- 氛围粒子：落花、流萤、炊烟、涟漪、灯晕 ---------------- */
  _buildAmbient() {
    const scene = this.scene;
    const rng = makeRng('ambient-v1');

    // 落花/落叶（Points，逐帧漂移循环）
    const petalCount = 118;
    const pp = new Float32Array(petalCount * 3);
    const pc = new Float32Array(petalCount * 3);
    const meta = [];
    const palettes = [
      [1.0, 0.78, 0.82], [1.0, 0.86, 0.9], [0.95, 0.72, 0.66], [0.74, 0.82, 0.5], [0.88, 0.68, 0.4], [0.98, 0.95, 0.86]
    ];
    const sources = [
      { x: ANCHORS.oldTree.x, z: ANCHORS.oldTree.z, y: 7.5, r: 5.5, kind: 'leaf' },
      { x: -15.8, z: 8.8, y: 4.6, r: 2.4, kind: 'petal' },
      { x: 20.2, z: -3.6, y: 4.8, r: 2.6, kind: 'maple' },
      { x: ANCHORS.glade.x + 4, z: ANCHORS.glade.z - 2, y: 4.2, r: 4.0, kind: 'petal' },
      { x: -20.9, z: -6.0, y: 4.4, r: 2.2, kind: 'petal' },
      // M48：青崖果园桃花、后山红枫、东岸竹海落花
      { x: -40.6, z: 4.8, y: 4.8, r: 4.6, kind: 'petal' },
      { x: -20.0, z: -35.4, y: 5.2, r: 3.0, kind: 'maple' },
      { x: 26.0, z: -2.5, y: 4.2, r: 4.4, kind: 'petal' },
      // A 阶段：宗门台地红枫/春树落花（台地 y≈5.0）
      { x: -35.4, z: -56.2, y: 6.2, r: 2.8, kind: 'maple' },
      { x: 9.6, z: -80.6, y: 6.2, r: 2.6, kind: 'maple' },
      { x: -36.2, z: -80.2, y: 6.0, r: 2.4, kind: 'petal' }
    ];
    for (let i = 0; i < petalCount; i++) {
      const src = rng.pick(sources);
      const a = rng.range(0, TAU), rr = Math.sqrt(rng()) * src.r;
      const x = src.x + Math.cos(a) * rr + rng.range(-4.5, 4.5);
      const z = src.z + Math.sin(a) * rr + rng.range(-4.5, 4.5);
      const y = heightAt(x, z) + rng.range(0.6, 7.5);
      meta.push({
        x, y, z,
        vy: rng.range(-0.42, -0.16), phase: rng.range(0, TAU), speed: rng.range(0.5, 1.4),
        drift: rng.range(0.5, 1.5), baseY: y
      });
      pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z;
      let col;
      if (src.kind === 'leaf') col = rng.pick([[0.85, 0.75, 0.42], [0.72, 0.66, 0.36], [0.9, 0.82, 0.52]]);
      else if (src.kind === 'maple') col = rng.pick([[0.9, 0.42, 0.24], [0.82, 0.35, 0.2], [0.96, 0.58, 0.28]]);
      else col = rng.pick(palettes);
      pc[i * 3] = col[0]; pc[i * 3 + 1] = col[1]; pc[i * 3 + 2] = col[2];
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
    const pm = new THREE.PointsMaterial({
      map: this.tex.petal, size: 0.28, transparent: true, alphaTest: 0.12,
      depthWrite: false, vertexColors: true, sizeAttenuation: true, toneMapped: false, opacity: 0.92
    });
    const petals = new THREE.Points(pg, pm);
    petals.frustumCulled = false;
    petals.renderOrder = 3;
    scene.add(petals);
    this.petals = { points: petals, meta, array: pp };

    // 流萤/浮尘（听泉空地、听泉潭、东岸茶田、A 阶段宗门台地、溪边）
    const moteCount = 76;
    const mp = new Float32Array(moteCount * 3);
    const mmeta = [];
    for (let i = 0; i < moteCount; i++) {
      let x, z;
      if (i < 26) {
        const a = rng.range(0, TAU), rr = rng.range(1.5, 8.5);
        x = ANCHORS.glade.x + Math.cos(a) * rr;
        z = ANCHORS.glade.z + Math.sin(a) * rr;
      } else if (i < 42) {
        const a = rng.range(0, TAU), rr = rng.range(1.5, 6.5);
        x = ANCHORS.eastPond.x + Math.cos(a) * rr;
        z = ANCHORS.eastPond.z + Math.sin(a) * rr;
      } else if (i < 52) {
        x = 27.8 + rng.range(-5.5, 5.5);
        z = 18.8 + rng.range(-4.5, 4.5);
      } else if (i < 64) {
        // A 阶段：宗门台地（广场/演武场/台地草甸）流萤
        x = -14.6 + rng.range(-11, 13);
        z = -68 + rng.range(-14, 12);
      } else {
        const zz = rng.range(-36, 33);
        x = streamCenterX(zz) + rng.range(-4, 4);
        z = zz;
      }
      const y = heightAt(x, z) + rng.range(0.6, 2.4);
      mp[i * 3] = x; mp[i * 3 + 1] = y; mp[i * 3 + 2] = z;
      mmeta.push({ x, y, z, phase: rng.range(0, TAU), speed: rng.range(0.35, 1.0), amp: rng.range(0.18, 0.6) });
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const mm = new THREE.PointsMaterial({
      map: this.tex.softDot, color: 0xffe9a8, size: 0.24, transparent: true,
      opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, toneMapped: false
    });
    const motes = new THREE.Points(mg, mm);
    motes.frustumCulled = false;
    motes.renderOrder = 3;
    scene.add(motes);
    this.motes = { points: motes, meta: mmeta, array: mp, mat: mm };

    // 炊烟：每个烟囱 5 团柔雾 Sprite
    for (const em of this.fx.smoke) {
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.tex.softDot, color: 0xece5d6, transparent: true, opacity: 0.22,
          depthWrite: false, toneMapped: false
        });
        const sp = new THREE.Sprite(mat);
        sp.position.set(em.x, em.y, em.z);
        const s = 0.8 + i * 0.35;
        sp.scale.set(s, s, 1);
        scene.add(sp);
        this.smoke.push({ sprite: sp, emitter: em, phase: i / 5, drift: rng.range(-0.22, 0.35) });
      }
    }
  }

  _stats() {
    let tris = 0, meshes = 0, instanced = 0, sprites = 0, points = 0;
    const seen = new Set();
    this.scene.traverse((o) => {
      if (o.isMesh) {
        const g = o.geometry;
        if (!g || !g.attributes || !g.attributes.position) return;
        const per = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
        if (o.isInstancedMesh) {
          tris += per * o.count;
          instanced++;
        } else {
          tris += per;
          meshes++;
        }
      } else if (o.isSprite) sprites++;
      else if (o.isPoints) points++;
      void seen;
    });
    // 顶层物件三角数排行（调优/自检用）
    const top = [];
    for (const child of this.scene.children) {
      let ct = 0;
      child.traverse((o) => {
        if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
          const g = o.geometry;
          const per = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
          ct += per * (o.isInstancedMesh ? o.count : 1);
        }
      });
      if (ct > 0) {
        const li = child.isInstancedMesh ? `${child.count} inst` : (child.children ? `${child.children.length} ch` : '');
        top.push({ label: (child.name || child.type) + (li ? ' ' + li : ''), tris: Math.round(ct) });
      }
    }
    top.sort((a, b) => b.tris - a.tris);
    this.stats = {
      triangles: Math.round(tris),
      meshObjects: meshes,
      instancedMeshes: instanced,
      sprites,
      points,
      colliders: this.colliders.length,
      vegetation: this._vegCounts,
      skyRadius: 258,
      terrainSize: TERRAIN_SIZE,
      terrainSegments: TERRAIN_SEGMENTS,
      top: top.slice(0, 10)
    };
  }

  /* ---------------- 碰撞、移动与视点阻挡 ---------------- */

  /** 溪岸法线（从溪心指向岸上；f(x,z)=side*(x-streamCenterX(z)) 的梯度） */
  _waterNormal(x, z) {
    const side = x >= streamCenterX(z) ? 1 : -1;
    const eps = 0.08;
    const slope = (streamCenterX(z + eps) - streamCenterX(z - eps)) / (2 * eps);
    let nx = side, nz = -side * slope;
    const l = Math.hypot(nx, nz) || 1;
    return { nx: nx / l, nz: nz / l };
  }

  /** 临溪镇运河/南汊水域的离水法线（推到最近岸：主体看 z 岸，南汊看最近边） */
  _townWaterNormal(x, z) {
    if (inTownCanal(x, z, 0.2)) {
      // 南汊优先（z ≥ 34.8 且 x 在南汊 x 范围）
      if (z >= 34.8 && x >= 30.65 && x <= 34.6) {
        const dW = x - 31.8, dE = 34.0 - x, dS = 40.0 - z;
        if (dS <= dW && dS <= dE) return { nx: 0, nz: 1 };
        return dW <= dE ? { nx: -1, nz: 0 } : { nx: 1, nz: 0 };
      }
      return z < 32.0 ? { nx: 0, nz: -1 } : { nx: 0, nz: 1 };
    }
    return { nx: 0, nz: 1 };
  }

  /** 某个实体碰撞体在 (x,z) 处指向外侧的法线（圆：径向；盒：最近点方向 / 最近面） */
  _normalFrom(c, x, z) {
    if (c.type === 'circle') {
      const dx = x - c.x, dz = z - c.z;
      const d = Math.hypot(dx, dz);
      return d > 1e-6 ? { nx: dx / d, nz: dz / d } : { nx: 0, nz: 1 };
    }
    return boxContact(c, x, z, 0);
  }

  /**
   * 候选位置 (x,z) 的「最深」阻挡接触（供贴边滑行用；是否可走仍以 blockReason 为准）。
   * 优先级与 blockReason 一致：边界 > 溪水 > 实体；实体取穿透最深者。
   * @returns {{nx:number,nz:number,depth:number,type:string,c:object|null}|null}
   */
  _contactInfo(x, z, r) {
    if (x < BOUNDS.minX + r) return { nx: 1, nz: 0, depth: BOUNDS.minX + r - x, type: 'boundary', c: null };
    if (x > BOUNDS.maxX - r) return { nx: -1, nz: 0, depth: x - (BOUNDS.maxX - r), type: 'boundary', c: null };
    if (z < BOUNDS.minZ + r) return { nx: 0, nz: 1, depth: BOUNDS.minZ + r - z, type: 'boundary', c: null };
    if (z > BOUNDS.maxZ - r) return { nx: 0, nz: -1, depth: z - (BOUNDS.maxZ - r), type: 'boundary', c: null };
    // M69：只有真正在水面以下（地形低于水面）才算水；屋基/村塾硬垫层把溪床填平的地方不再算“隐形水”
    if (inStream(x, z, Math.min(0.2, r * 0.5)) && heightAt(x, z) < WATER_Y + 0.01) {
      const n = this._waterNormal(x, z);
      return { nx: n.nx, nz: n.nz, depth: 0.2, type: 'water', c: null };
    }
    if (inTownCanal(x, z, Math.min(0.2, r * 0.5))) {
      const n = this._townWaterNormal(x, z);
      return { nx: n.nx, nz: n.nz, depth: 0.2, type: 'water', c: null };
    }
    let best = null;
    for (const c of this.colliders) {
      if (c.keepoutOnly) continue;   // M70：可走台基/台阶只做植被避让，不挡玩家
      let nx, nz, depth;
      if (c.type === 'circle') {
        const dx = x - c.x, dz = z - c.z;
        const d = Math.hypot(dx, dz);
        if (d >= c.r + r) continue;
        depth = c.r + r - d;
        if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { nx = 0; nz = 1; }
      } else {
        const bc = boxContact(c, x, z, r);
        if (bc.depth <= 0) continue;
        nx = bc.nx; nz = bc.nz; depth = bc.depth;
      }
      if (!best || depth > best.depth) best = { nx, nz, depth, type: 'solid', c };
    }
    return best;
  }

  /** 起点已陷在障碍里时，沿接触法线轻推出来（防传送/重叠导致一上来就动不了；最多 40 次 ≈ 4.8m，足够从大殿/溪心推出） */
  _unstick(x, z, r) {
    let px = x, pz = z;
    for (let i = 0; i < 40; i++) {
      if (!this.blockReason(px, pz, r)) break;
      const c = this._contactInfo(px, pz, r);
      if (!c || c.depth <= 1e-6) break;
      const push = Math.min(c.depth + 0.004, 0.12);
      px += c.nx * push;
      pz += c.nz * push;
    }
    return { x: px, z: pz };
  }

  /**
   * 单个子步的贴边滑行：撞到障碍时把位移投影到接触切线，沿切线走。
   * 关键：实体用「起点处对同一障碍的法线」做投影——圆是径向、盒是最近点方向（盒角即圆角切点），
   * 沿其切线走不会更贴近该障碍。投影后按子步长度沿切线走（贴墙 45° 时切向速度 ≈ 输入速度，
   * 不减速、不粘不抖；纯正撞时切向为零 → 返回 null 由轴向兜底/停住）。
   * 切向仍被第二障碍挡住时，沿切向继续迭代（最多 4 次）；全失败返回 null 由调用方兜底。
   */
  _slideStep(px, pz, sx, sz, r) {
    let vx = sx, vz = sz;
    for (let it = 0; it < 4; it++) {
      const len = Math.hypot(vx, vz);
      if (len < 1e-5) return null;
      const qx = px + vx, qz = pz + vz;
      if (!this.blockReason(qx, qz, r)) return { x: qx, z: qz };
      const con = this._contactInfo(qx, qz, r);
      if (!con) return null;
      // 候选法线候选：起点处对同一障碍的法线（首选）→ 候选点接触法线（角落/多障碍兜底）
      const normals = [];
      if (con.type === 'solid') normals.push(this._normalFrom(con.c, px, pz));
      else if (con.type === 'water') normals.push(inStream(px, pz, 0.2) && heightAt(px, pz) < WATER_Y + 0.01 ? this._waterNormal(px, pz) : this._townWaterNormal(px, pz));
      else normals.push({ nx: con.nx, nz: con.nz });
      normals.push({ nx: con.nx, nz: con.nz });
      for (const n of normals) {
        const dot = vx * n.nx + vz * n.nz;
        if (dot >= -1e-6) continue;
        let tx = vx - n.nx * dot, tz = vz - n.nz * dot;
        const tl = Math.hypot(tx, tz);
        if (tl < 1e-5) continue;
        tx /= tl; tz /= tl;
        for (const k of [1, 0.85, 0.7, 0.5, 0.35, 0.2]) {
          const d = len * k;
          const nx2 = px + tx * d, nz2 = pz + tz * d;
          if (!this.blockReason(nx2, nz2, r)) return { x: nx2, z: nz2 };
        }
      }
      // 切向被第二障碍挡住：沿首选法线的切向继续做一次投影（下一次迭代会再取新接触）
      const n0 = normals[0];
      const dot0 = vx * n0.nx + vz * n0.nz;
      if (dot0 >= -1e-6) return null;
      const tx = vx - n0.nx * dot0, tz = vz - n0.nz * dot0;
      const tl = Math.hypot(tx, tz);
      if (tl < 1e-5) return null;
      vx = (tx / tl) * len * 0.78;
      vz = (tz / tl) * len * 0.78;
    }
    return null;
  }

  blockReason(x, z, r = 0.34) {
    if (x < BOUNDS.minX + r || x > BOUNDS.maxX - r || z < BOUNDS.minZ + r || z > BOUNDS.maxZ - r) return 'boundary';
    if (inStream(x, z, Math.min(0.2, r * 0.5)) && heightAt(x, z) < WATER_Y + 0.01) return 'water';
    if (inTownCanal(x, z, Math.min(0.2, r * 0.5))) return 'water';
    for (const c of this.colliders) {
      if (c.keepoutOnly) continue;   // M70：可走台基/台阶不挡玩家
      if (c.type === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + r) return 'solid';
      } else if (boxContact(c, x, z, r).depth > 0) {
        // 圆角最近点（与滑行/_contactInfo 同一几何；方角会在盒角提前 0.1m 左右卡住）
        return 'solid';
      }
    }
    return null;
  }

  canStand(x, z, r = 0.34) {
    return this.blockReason(x, z, r) === null;
  }

  /**
   * 带贴边滑行的位移求解（高速冲刺/挥剑突进时按 0.14m 分段，避免穿墙）。
   * 旧版只做「整步 → 单独 X → 单独 Z」：斜顶圆/斜墙时两步都被挡住就急停，
   * 且只能沿世界轴滑，手感粘。现改为：整步 → 接触切线投影滑行 → 轴向兜底；
   * 起点若已重叠先轻推出来。返回 blocked 仅在「完全走不动」时给出原因。
   */
  moveWithCollision(x, z, dx, dz, r = 0.34) {
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-9)) return { x, z, blocked: null };
    const un = this._unstick(x, z, r);
    let px = un.x, pz = un.z;
    const steps = Math.max(1, Math.ceil(len / 0.14));
    const sx = dx / steps, sz = dz / steps;
    let blocked = null;
    for (let i = 0; i < steps; i++) {
      // 1) 整步可走
      if (!this.blockReason(px + sx, pz + sz, r)) { px += sx; pz += sz; continue; }
      // 2) 贴边滑行（圆/盒/斜墙/溪岸/边界都走切线）
      const slid = this._slideStep(px, pz, sx, sz, r);
      if (slid) { px = slid.x; pz = slid.z; continue; }
      // 3) 兜底：轴向分步（极窄夹角仍能蹭出一点）
      let moved = false;
      if (Math.abs(sx) > 1e-9 && !this.blockReason(px + sx, pz, r)) { px += sx; moved = true; }
      if (Math.abs(sz) > 1e-9 && !this.blockReason(px, pz + sz, r)) { pz += sz; moved = true; }
      if (moved) continue;
      blocked = this.blockReason(px + sx, pz + sz, r) || 'solid';
      break;
    }
    return { x: px, z: pz, blocked };
  }

  /** 相机穿墙检查（建筑盒体 + 大石/树干；地形由相机模块另算） */
  cameraBlocked(x, z) {
    for (const c of this.colliders) {
      if (c.cam === false || c.keepoutOnly) continue;   // M69：低矮物/台阶/小道具不挡相机；M70：可走台基/台阶也不挡
      if (c.type === 'box') {
        const dx = x - c.x, dz = z - c.z;
        const cs = Math.cos(c.yaw || 0), sn = Math.sin(c.yaw || 0);
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        if (Math.abs(lx) < c.hw + 0.12 && Math.abs(lz) < c.hd + 0.12) return true;
      } else if (c.r >= 0.85 && Math.hypot(x - c.x, z - c.z) < c.r + 0.18) {
        return true;
      }
    }
    return false;
  }

  /** 木人桩受击：给一个弹簧初速度 */
  hitDummy(dirX, dirZ, power = 1) {
    if (!this.dummy) return;
    const dx = this.dummy.x - dirX, dz = this.dummy.z - dirZ;
    const l = Math.hypot(dx, dz) || 1;
    this.dummy.velX += (dz / l) * 5.2 * power;
    this.dummy.velZ += -(dx / l) * 5.2 * power;
    this.dummy.hitFlash = 1;
  }

  _updateDummy(dt) {
    const d = this.dummy;
    if (!d) return;
    const k = 46, damp = 5.2;
    d.velX += (-k * d.wobbleX - damp * d.velX) * dt;
    d.velZ += (-k * d.wobbleZ - damp * d.velZ) * dt;
    d.wobbleX += d.velX * dt;
    d.wobbleZ += d.velZ * dt;
    d.wobbleX = clamp(d.wobbleX, -0.5, 0.5);
    d.wobbleZ = clamp(d.wobbleZ, -0.5, 0.5);
    d.pivot.rotation.x = d.wobbleX;
    d.pivot.rotation.z = d.wobbleZ;
    d.hitFlash = Math.max(0, d.hitFlash - dt * 2.6);
  }

  /**
   * M70 山石：大石挡路（见 _buildVegetation 碰撞）；小石不挡，玩家走过/跑过时踢飞。
   * 由 update(dt,time,camera,focus) 调用：用 focus（玩家 x,z）的帧间位移估速度与方向；
   * 只对脚边/前方小石生效；踢飞后受重力、弹跳、地面摩擦，停下即静止。
   */
  _updateRocks(dt, focus) {
    const R = this.rockField;
    if (!R) return;
    if (focus && dt > 0.001) {
      const f = this._rockFocus;
      if (f) {
        const dx = focus.x - f.x, dz = focus.z - f.z;
        const dist = Math.hypot(dx, dz);
        const sp = dist / dt;
        if (sp > 0.9 && sp < 9.5) {
          const ux = dx / (dist || 1), uz = dz / (dist || 1);
          for (const k of R.kick) {
            if (k.active) continue;
            const ddx = k.x - focus.x, ddz = k.z - focus.z;
            const d = Math.hypot(ddx, ddz);
            if (d > k.r + 0.44) continue;
            const dot = d > 1e-4 ? (ddx * ux + ddz * uz) / d : 1;
            if (dot < -0.25) continue;   // 不从背后踢
            const p = Math.min(4.8, 1.15 + sp * 0.72);
            k.active = true; k.rest = 0;
            k.vx = ux * p + (ddx / (d || 1)) * 0.55;
            k.vz = uz * p + (ddz / (d || 1)) * 0.55;
            k.vy = 1.15 + (this._rockRng ? this._rockRng() : 0.5) * 0.85;
            k.spinX = ((this._rockRng ? this._rockRng() : 0.5) - 0.5) * 10;
            k.spinZ = ((this._rockRng ? this._rockRng() : 0.5) - 0.5) * 10;
            k.rx = k.rx0; k.rz = k.rz0; k.ry = k.rot;
            R.active.push(k);
          }
        }
      }
      this._rockFocus = { x: focus.x, z: focus.z };
    }
    if (!R.active.length) return;
    const d = R.dummy;
    let any = false;
    for (let n = R.active.length - 1; n >= 0; n--) {
      const k = R.active[n];
      k.vy -= 13.5 * dt;
      k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt;
      const gy = heightAt(k.x, k.z) + 0.03;
      let grounded = false;
      if (k.y <= gy && k.vy <= 0) {
        k.y = gy;
        if (k.vy < -1.1) { k.vy = -k.vy * 0.32; k.vx *= 0.72; k.vz *= 0.72; }
        else { k.vy = 0; grounded = true; }
      }
      if (grounded) {
        const damp = Math.exp(-3.4 * dt);
        k.vx *= damp; k.vz *= damp;
        k.rx += k.spinX * dt * 0.35; k.rz += k.spinZ * dt * 0.35;
        k.spinX *= damp; k.spinZ *= damp;
        if (Math.hypot(k.vx, k.vz) < 0.12) {
          k.active = false;
          k.y = heightAt(k.x, k.z) + 0.04;
          R.active.splice(n, 1);
        }
      } else {
        k.rx += k.spinX * dt; k.rz += k.spinZ * dt;
      }
      d.position.set(k.x, k.y, k.z);
      d.rotation.set(k.rx, k.ry, k.rz);
      d.scale.set(k.sx, k.sy, k.sz);
      d.updateMatrix();
      R.mesh.setMatrixAt(k.i, d.matrix);
      any = true;
    }
    if (any) R.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- 每帧更新 ---------------- */
  update(dt, time, camera, focus) {
    this.time = time;
    this._updateRocks(dt, focus);
    const t = time;
    if (camera) this.sky.position.copy(camera.position);
    if (focus) this._updateSun(focus);

    // 观感灯对位（轮廓光随镜头环绕；观景面光跟随镜头）+ 追扫晚加载的 Tripo 材质
    this._lookCamera = camera || null;
    if (this.look === 'guoman') {
      this._updateLookLights(camera, this._lookSubject || focus);
      if (time - this._lookMatScanAt > 1.25) {
        this._lookMatScanAt = time;
        this._scanLookMaterials();
      }
    }

    // 水面流动
    if (this.waterMap) {
      this.waterMap.offset.y = -t * 0.075;
      this.waterMap.offset.x = Math.sin(t * 0.22) * 0.018;
    }
    for (const m of this.fx.waterMats) {
      if (m.map) { m.map.offset.y = -t * 0.045; m.map.offset.x = Math.sin(t * 0.2) * 0.012; }
    }
    if (this.waterSparklesMat) {
      const sk = this._sparkle || LOOKS.wuxia.water;
      this.waterSparklesMat.opacity = sk.sparkleOpacity + 0.22 * Math.sin(t * 1.7);
      this.waterSparklesMat.size = sk.sparkleSize + 0.08 * Math.sin(t * 2.1);
    }

    // 云缓慢漂移
    for (const sp of this.clouds) {
      sp.position.x += sp.userData.drift * dt;
      if (sp.position.x > 265) sp.position.x = -265;
    }

    // 灯晕呼吸
    for (const g of this.fx.glows) {
      const base = g.userData.baseOpacity || 0.45;
      const ph = g.userData.phase || 0;
      g.material.opacity = base * (0.82 + 0.18 * Math.sin(t * 2.3 + ph) + 0.06 * Math.sin(t * 7.1 + ph * 2));
    }
    // 树冠与红绸摇曳
    for (const s of this.fx.sway) {
      if (!s.node) continue;
      s.node.rotation.z = Math.sin(t * s.speed + s.phase) * s.amp;
      s.node.rotation.x = Math.sin(t * s.speed * 0.73 + s.phase + 1.1) * s.amp * 0.5;
    }
    // 水潭涟漪
    for (const r of this.fx.ripples) {
      let p = (t * 0.22 + r.phase) % 1;
      const s = 0.35 + p * 2.2;
      r.mesh.scale.setScalar(s);
      r.mesh.material.opacity = 0.34 * Math.pow(1 - p, 1.4);
      r.mesh.position.x = r.x + Math.sin((t + r.phase * 9) * 0.7) * 0.07;
      r.mesh.position.z = r.z + Math.cos((t + r.phase * 9) * 0.6) * 0.07;
    }
    // 木人桩
    this._updateDummy(dt);

    // 落花
    if (this.petals) {
      const arr = this.petals.array;
      for (let i = 0; i < this.petals.meta.length; i++) {
        const m = this.petals.meta[i];
        m.phase += dt * m.speed;
        m.y += m.vy * dt;
        const gy = heightAt(m.x + Math.sin(m.phase * 0.7) * 0.8, m.z + Math.cos(m.phase * 0.9) * 0.8);
        if (m.y < gy + 0.08) {
          m.y = gy + m.baseY * 0.75 + 2.5 + (i % 5) * 0.3;
        }
        arr[i * 3] = m.x + Math.sin(m.phase) * m.drift * 1.6;
        arr[i * 3 + 1] = m.y;
        arr[i * 3 + 2] = m.z + Math.cos(m.phase * 0.8) * m.drift * 1.3;
      }
      this.petals.points.geometry.attributes.position.needsUpdate = true;
    }
    // 流萤
    if (this.motes) {
      const arr = this.motes.array;
      for (let i = 0; i < this.motes.meta.length; i++) {
        const m = this.motes.meta[i];
        const ph = t * m.speed + m.phase;
        arr[i * 3] = m.x + Math.sin(ph) * m.amp * 2.2;
        arr[i * 3 + 1] = m.y + Math.sin(ph * 1.7 + 1.3) * m.amp;
        arr[i * 3 + 2] = m.z + Math.cos(ph * 0.8) * m.amp * 2.0;
      }
      this.motes.points.geometry.attributes.position.needsUpdate = true;
      this.motes.mat.opacity = 0.58 + 0.22 * Math.sin(t * 1.1);
    }
    // 炊烟
    for (const p of this.smoke) {
      p.phase = (p.phase + dt * 0.16) % 1;
      const e = p.emitter;
      const k = p.phase;
      p.sprite.position.set(
        e.x + k * 2.6 + Math.sin(k * 7 + p.drift * 8) * 0.6,
        e.y + k * 5.4,
        e.z + k * 1.6 + Math.cos(k * 5 + p.drift * 4) * 0.5
      );
      const sc = 0.8 + k * 3.6;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = 0.26 * Math.sin(Math.PI * Math.min(1, k * 1.12)) * (1 - k * 0.5);
    }
  }
}

export { heightAt, groundHeightAt, streamCenterX, distToPaths, inStream, isOnBridge };
