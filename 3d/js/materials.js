/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 共享材质与几何拼装小工具
 * ============================================================ */

import { PALETTE } from './config.js';
import { mergeGeometries } from './utils.js';

export function createMaterials(tex) {
  const L = (opts) => new THREE.MeshLambertMaterial(opts);
  const mats = {
    plaster: L({ map: tex.plaster, color: 0xffffff, side: THREE.DoubleSide }),
    stone: L({ map: tex.stone, color: 0xffffff }),
    stonePlain: L({ color: PALETTE.stone }),
    stoneLight: L({ color: PALETTE.stoneLight }),
    stoneDark: L({ color: PALETTE.stoneDark }),
    roof: L({ map: tex.roof, color: 0xffffff, side: THREE.DoubleSide }),
    thatch: L({ map: tex.thatch, color: 0xffffff, side: THREE.DoubleSide }),
    wood: L({ color: PALETTE.wood }),
    woodDark: L({ color: PALETTE.woodDark }),
    woodLight: L({ color: PALETTE.woodLight }),
    woodMap: L({ map: tex.wood, color: 0xffffff }),
    woodMapDark: L({ map: tex.wood, color: 0x9e9484 }),
    window: new THREE.MeshBasicMaterial({ map: tex.window, toneMapped: false }),
    door: L({ map: tex.door, color: 0xffffff }),
    red: L({ color: PALETTE.cinnabar }),
    redBright: L({ color: PALETTE.cinnabarBright }),
    gold: L({ color: PALETTE.gold }),
    rope: L({ color: 0xa88d5f }),
    ink: L({ color: PALETTE.ink }),
    straw: L({ color: 0xc4a765 }),
    strawDark: L({ color: 0x947842 }),
    bronze: L({ color: 0x8f7647 }),
    clay: L({ color: 0x8c6f52 }),
    clayDark: L({ color: 0x65503b }),
    bamboo: L({ color: 0xb59a5f }),
    leaf: L({ color: 0x5e7c4e }),
    herb: L({ color: 0x7c9a5c }),
    waterDark: new THREE.MeshPhongMaterial({ color: 0x264548, specular: 0x9fc7bd, shininess: 80 }),
    lanternWarm: new THREE.MeshBasicMaterial({ color: 0xffc46e, toneMapped: false }),
    lanternRed: new THREE.MeshBasicMaterial({ color: 0xd85236, toneMapped: false }),
    lanternPaper: new THREE.MeshBasicMaterial({ color: 0xffe3a2, toneMapped: false }),
    clothTea: L({ color: 0x3f6060, side: THREE.DoubleSide }),
    clothCream: L({ color: 0xe3d7b8, side: THREE.DoubleSide }),
    soil: L({ color: PALETTE.soil }),
    soilDark: L({ color: PALETTE.soilDark }),
    moss: L({ color: 0x6c8158 }),
    root: L({ color: 0x4d3a2a }),
    hair: L({ color: 0x171d1c }),
    cloud: new THREE.MeshBasicMaterial({ map: tex.cloud, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, fog: false })
  };
  mats.signCache = new Map();
  mats.sign = (text) => {
    if (!mats.signCache.has(text)) {
      mats.signCache.set(text, new THREE.MeshBasicMaterial({ map: tex.sign(text), toneMapped: false }));
    }
    return mats.signCache.get(text);
  };
  mats.banner = (ch, tone) => new THREE.MeshLambertMaterial({
    map: tex.banner(ch, tone), side: THREE.DoubleSide, alphaTest: 0.38, transparent: false
  });
  return mats;
}

/** 给几何体 UV 乘上平铺系数（配合 RepeatWrapping 贴图） */
export function tileUV(geo, su = 1, sv = 1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

/** 若干立方体合并成一个 Mesh，减少 draw call（栏杆/木板/栅栏/台阶） */
export function mergeBoxes(specs, material, { cast = true, receive = true } = {}) {
  const geos = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3(1, 1, 1);
  for (const s of specs) {
    const g = new THREE.BoxGeometry(s.w, s.h, s.d);
    if (s.tile) tileUV(g, s.tile[0], s.tile[1]);
    tmpE.set(s.rx || 0, s.ry || 0, s.rz || 0, 'XYZ');
    tmpQ.setFromEuler(tmpE);
    tmpP.set(s.x || 0, s.y || 0, s.z || 0);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    geos.push(g);
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos), material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** 在两点之间放一根圆木/柱子，返回 Mesh（自动定向） */
export function cylinderBetween(a, b, r1, r2, material, radial = 7, cast = true) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r2, r1, len, radial, 1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

/** 在父级下挂一个暖色光晕 Sprite；返回 sprite 供闪烁动画 */
export function addGlow(parent, tex, x, y, z, color = 0xffc47a, size = 1.6, opacity = 0.46) {
  const mat = new THREE.SpriteMaterial({
    map: tex.glow, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(x, y, z);
  sp.scale.set(size, size, 1);
  sp.userData.baseOpacity = opacity;
  sp.userData.phase = Math.random() * Math.PI * 2;
  parent.add(sp);
  return sp;
}


/**
 * 把一棵静态 Group 里的 Mesh 按「材质 + 阴影/渲染标记」合并，大幅减少 draw call。
 * 保留 Sprite（光晕、粒子）和非 Mesh 节点；带 userData.noMerge 的子树跳过。
 * 用于建筑、井、石灯、灯笼等完全静态的物件；角色、树冠、木人桩不合并。
 */
export function mergeStaticMeshes(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const remove = [];
  const rel = new THREE.Matrix4();
  root.traverse((o) => {
    if (o === root || !o.isMesh) return;
    // 祖先里若有 noMerge 则跳过
    let p = o;
    while (p && p !== root) {
      if (p.userData && p.userData.noMerge) return;
      p = p.parent;
    }
    if (o.userData && o.userData.noMerge) return;
    if (Array.isArray(o.material)) return; // 多材质网格不合并
    if (o.isSkinnedMesh || o.isInstancedMesh) return;
    rel.copy(invRoot).multiply(o.matrixWorld);
    const key = [o.material.uuid, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.renderOrder || 0].join('|');
    let entry = groups.get(key);
    if (!entry) {
      entry = { material: o.material, cast: o.castShadow, receive: o.receiveShadow, order: o.renderOrder || 0, geos: [] };
      groups.set(key, entry);
    }
    const g = o.geometry.clone();
    g.applyMatrix4(rel);
    entry.geos.push(g);
    remove.push(o);
  });
  for (const m of remove) {
    if (m.parent) m.parent.remove(m);
  }
  for (const entry of groups.values()) {
    const merged = mergeGeometries(entry.geos);
    const mesh = new THREE.Mesh(merged, entry.material);
    mesh.castShadow = entry.cast;
    mesh.receiveShadow = entry.receive;
    mesh.renderOrder = entry.order;
    mesh.frustumCulled = true;
    root.add(mesh);
    for (const g of entry.geos) g.dispose();
  }
  return root;
}

/** 传统红灯笼（含上下金盖、流苏、光晕）。返回 { group, glow } */
export function makeLantern(mats, tex, { red = true, scale = 1, glowSize = 1.5 } = {}) {
  const g = new THREE.Group();
  const bodyMat = red ? mats.lanternRed : mats.lanternWarm;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.34, 8, 1), bodyMat);
  body.position.y = -0.17;
  g.add(body);
  // 竖棱（让灯笼有骨架感）
  const ribMat = mats.woodDark;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.34, 0.016), ribMat);
    rib.position.set(Math.sin(a) * 0.145, -0.17, Math.cos(a) * 0.145);
    g.add(rib);
  }
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.055, 8), mats.gold);
  capT.position.y = 0.01;
  g.add(capT);
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.05, 8), mats.gold);
  capB.position.y = -0.355;
  g.add(capB);
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.28, 5), mats.redBright);
  tassel.position.y = -0.52;
  g.add(tassel);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 4), mats.woodDark);
  line.position.y = 0.17;
  g.add(line);
  const glow = addGlow(g, tex, 0, -0.17, 0, red ? 0xff9b5a : 0xffd08a, glowSize, 0.42);
  g.scale.setScalar(scale);
  mergeStaticMeshes(g);
  return { group: g, glow };
}

/** 石灯（矮灯笼）：底座 + 石柱 + 灯室 + 小石顶 + 暖光 */
export function makeStoneLantern(mats, tex, glowSize = 1.6) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.62), mats.stone);
  base.position.y = 0.08; g.add(base);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), mats.stoneDark);
  base2.position.y = 0.22; g.add(base2);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.2), mats.stone);
  post.position.y = 0.63; g.add(post);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.54), mats.stoneDark);
  plate.position.y = 1.03; g.add(plate);
  const lampRoom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.38), mats.lanternWarm);
  lampRoom.position.y = 1.25; g.add(lampRoom);
  // 灯室四角木框
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.07), mats.stoneDark);
    post2.position.set(x * 0.19, 1.25, z * 0.19); g.add(post2);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.32, 4, 1), mats.stoneDark);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.58; g.add(roof);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), mats.stone);
  cap.position.y = 1.78; g.add(cap);
  const glow = addGlow(g, tex, 0, 1.25, 0, 0xffc378, glowSize, 0.52);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStaticMeshes(g);
  return { group: g, glow };
}

/** 局部坐标 → 世界坐标（绕 Y 轴旋转 yaw，与 Object3D.rotation.y 一致） */
export function localToWorld(cx, cz, yaw, lx, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: cx + lx * c + lz * s, z: cz - lx * s + lz * c };
}

/** 匾额：深木底板 + 贴图题字平面 */
export function makePlaque(mats, text, w = 1.55, h = 0.72) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1), mats.woodDark);
  back.castShadow = true;
  back.receiveShadow = true;
  g.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.sign(text));
  face.position.z = 0.056;
  g.add(face);
  const face2 = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.sign(text));
  face2.position.z = -0.056;
  face2.rotation.y = Math.PI;
  g.add(face2);
  return g;
}

/** 竖直布幡（挂在横杆下），返回 Group */
export function makeBanner(mats, char, { tone = 'cream', w = 0.62, h = 1.72, rod = true } = {}) {
  const g = new THREE.Group();
  if (rod) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, w + 0.26, 5), mats.woodDark);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 0;
    g.add(bar);
  }
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.banner(char, tone));
  cloth.position.y = -h / 2 - 0.03;
  cloth.castShadow = true;
  g.add(cloth);
  return g;
}

/** 带尖顶的屋顶小构件：给门楼/井亭用 */
export function makeSmallRoof(mats, tex, width = 4.8, depth = 1.2, height = 0.62, overhang = 0.3) {
  const geo = new THREE.BufferGeometry();
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const positions = [], uvs = [], indices = [];
  const segX = 4, segZ = 2;
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      for (let iz = 0; iz <= segZ; iz++) {
        const u = ix / segX, t = iz / segZ;
        const x = -hw + 2 * hw * u;
        const z = side * hd * t;
        const up = 0.2 * smooth01((Math.abs(u * 2 - 1) - 0.5) / 0.5) * Math.pow(t, 2.2);
        const y = height * Math.pow(1 - t, 1.55) + up;
        positions.push(x, y, z);
        uvs.push(u * Math.ceil(width / 1.1), t * 1.6);
      }
    }
    for (let ix = 0; ix < segX; ix++) {
      for (let iz = 0; iz < segZ; iz++) {
        const a = base + ix * (segZ + 1) + iz;
        const b = a + (segZ + 1);
        const c = a + 1;
        const d = b + 1;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mats.roof);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function smooth01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export { smooth01 };
