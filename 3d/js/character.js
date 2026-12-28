/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 程序化低模剑客
 * 层级骨架（Group 嵌套）+ 程序化动画：
 *   待机 / 走 / 跑 / 轻功腾空 / 落地 / 闪避 / 握剑 / 收剑 / 砍 / 刺
 * 模型正面朝 -Z（three.js 惯例），右手在 +X。
 * ============================================================ */

import { PALETTE, COMBAT, HERO_ANIM } from './config.js';
import { clamp, lerp, damp, smoothstep, makeRng } from './utils.js';

function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

const TAU = Math.PI * 2;
const wrapPi = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};

/** 八面汉剑剑身：菱形截面、自剑格向剑尖收窄 */
function makeBladeGeometry() {
  const levels = [
    { y: -0.13, w: 0.052, t: 0.018 },
    { y: -0.42, w: 0.049, t: 0.015 },
    { y: -0.76, w: 0.041, t: 0.012 },
    { y: -0.99, w: 0.027, t: 0.009 },
    { y: -1.09, w: 0.004, t: 0.003 }
  ];
  const pos = [], idx = [];
  for (const l of levels) {
    pos.push(l.w, l.y, 0, 0, l.y, l.t, -l.w, l.y, 0, 0, l.y, -l.t);
  }
  for (let i = 0; i < levels.length - 1; i++) {
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k;
      const b = i * 4 + ((k + 1) % 4);
      const c = (i + 1) * 4 + k;
      const d = (i + 1) * 4 + ((k + 1) % 4);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Character {
  constructor(scene, tex) {
    this.scene = scene;
    this.tex = tex;
    this.animTime = 0;
    this.walkPhase = 0;
    this.armed = false;
    this.drawKind = null;
    this.drawT = 0;
    this.drawDur = 0.36;
    this.rng = makeRng('swordsman');

    // 动作手感状态（2026-12 优化）
    this._yawOff = 0;          // 侧闪/后闪时身体相对 group 的朝向偏移
    this._dodgeInfo = null;    // { kind:'back'|'fwd'|'side', side, yawOff }
    this._wasDodge = false;
    this._lastPos = null;
    this._lastYaw = null;
    this._hipsBase = { y: 0.92, rx: 0, ry: 0, rz: 0 };
    this._modelBaseRotY = 0;
    this._swordBaseQuat = null;

    this._materials();
    this._buildRig();
    this._buildShadow();
    this._initPose();

    // 可用于调试/统计
    this.triangles = 0;
    this.group.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const g = o.geometry;
        this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
    });
    this.triangles = Math.round(this.triangles);
  }

  /** 接入 Blender 导出的剑 GLB（替换程序化剑；加载失败则保留程序化剑） */
  attachSwordModel(root) {
    if (!root || !this.swordPivot) return;
    for (const c of this.swordPivot.children) c.visible = false;
    const holder = new THREE.Group();
    holder.name = 'QY_SwordGLB';
    // GLB 里剑尖朝 +Y，挂在剑柄枢轴上要翻成 -Y；整体略缩到程序化剑的长度
    holder.rotation.x = Math.PI;
    holder.scale.setScalar(0.82);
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
    this.swordPivot.add(holder);
    this.swordGLB = holder;
  }

  /** 接入 Blender 导出的主角 GLB：节点名与程序化骨架一一对应，沿用现有程序化动画 */
  attachHeroModel(gltf) {
    const root = gltf && gltf.scene;
    if (!root) return false;
    const n = (name) => root.getObjectByName(name);
    const need = ['hips','torso','head','armL','elbowL','handL','armR','elbowR','handR',
      'legL','shinL','footL','legR','shinR','footR','cape1','cape2','p1','p2','p3',
      'swordPivot','sheathedHilt','scabbard'];
    const missing = need.filter((k) => !n(k));
    if (missing.length) { console.warn('[青崖3D] hero 缺少节点', missing.join(',')); return false; }

    // 材质适配：无环境贴图时金属度过高会发黑，压低金属度并用场景灯光照
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m) continue;
        const nm = m.name || '';
        if (nm.indexOf('gold') >= 0) { m.metalness = 0.32; m.roughness = 0.36; }
        else if (nm.indexOf('jade') >= 0) { m.metalness = 0.12; m.roughness = 0.38; }
        else { m.metalness = 0; m.roughness = Math.max(0.55, m.roughness == null ? 0.7 : m.roughness); }
        m.needsUpdate = true;
      }
    });

    // 卡通/水墨描边（默认开；?toon=0 可关，便于对比）
    let toonOn = true;
    try { toonOn = new URLSearchParams(location.search).get('toon') !== '0'; } catch (e) { toonOn = true; }
    if (toonOn) {
      const outlineMat = new THREE.MeshBasicMaterial({ color: 0x141c19, side: THREE.BackSide });
      const meshes = [];
      root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) {
        const srcList = Array.isArray(o.material) ? o.material : [o.material];
        const conv = srcList.map((m) => {
          const nm = (m && m.name) || '';
          const c = (m && m.color) ? m.color.clone() : new THREE.Color(0x9aa8a0);
          if (nm.indexOf('eye') >= 0) c.setHex(0x141817);
          const t = new THREE.MeshToonMaterial({ color: c });
          if (nm.indexOf('gold') >= 0) t.emissive = new THREE.Color(0x2a1f0c);
          return t;
        });
        o.material = conv.length === 1 ? conv[0] : conv;
        const ol = new THREE.Mesh(o.geometry, outlineMat);
        ol.position.copy(o.position);
        ol.quaternion.copy(o.quaternion);
        ol.scale.copy(o.scale).multiplyScalar(1.022);
        ol.castShadow = false; ol.receiveShadow = false; ol.renderOrder = -1;
        if (o.parent) o.parent.add(ol);
      }
    }

    const holder = new THREE.Group();
    holder.name = 'QY_HeroRoot';
    holder.add(root);
    if (this.swordGLB && this.swordGLB.parent) this.swordGLB.parent.remove(this.swordGLB);
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
    this.scene.add(holder);
    this.group = holder;
    this.model = root;
    for (const k of need) this[k] = n(k);
    // GLB 没有独立衣摆片（已并入髋部网格）；用空对象占位，动画代码照常驱动不报错
    for (const k of ['panelFL', 'panelFR', 'panelSL', 'panelSR', 'panelB']) this[k] = new THREE.Object3D();
    this._initPose();
    if (this.swordGLB) this.swordPivot.add(this.swordGLB);
    this.swordPivot.visible = !!this.armed;
    this.sheathedHilt.visible = !this.armed;
    let tris = 0;
    root.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const g = o.geometry;
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
    });
    this.triangles = Math.round(tris);
    return true;
  }

  dispose() {
    try {
      this.scene.remove(this.group);
      if (this.shadow) this.scene.remove(this.shadow);
    } catch (e) {}
  }

  _materials() {
    const L = (opts) => new THREE.MeshLambertMaterial(opts);
    this.mats = {
      robe: L({ color: PALETTE.robe }),
      robeDark: L({ color: PALETTE.robeDark }),
      cape: L({ color: PALETTE.robeDark, side: THREE.DoubleSide }),
      robeLight: L({ color: PALETTE.robeLight }),
      inner: L({ color: PALETTE.inner, side: THREE.DoubleSide }),
      sash: L({ color: PALETTE.sash }),
      red: L({ color: PALETTE.cinnabarBright }),
      pants: L({ color: PALETTE.pants }),
      boot: L({ color: PALETTE.boot }),
      bootLight: L({ color: 0x5b4532 }),
      skin: L({ color: PALETTE.skin }),
      skinShade: L({ color: 0xcfa27f }),
      hair: L({ color: PALETTE.hair }),
      hairShine: new THREE.MeshPhongMaterial({ color: 0x2a3230, shininess: 40, specular: 0x6b7e78 }),
      gold: L({ color: PALETTE.gold }),
      jade: L({ color: 0x7fb59f }),
      eye: new THREE.MeshBasicMaterial({ color: 0x141817 }),
      lip: L({ color: 0x9a5d4f }),
      steel: new THREE.MeshPhongMaterial({ color: 0xd3dedd, specular: 0xffffff, shininess: 130, flatShading: true, side: THREE.DoubleSide }),
      steelEdge: new THREE.MeshBasicMaterial({ color: 0xd6f5f2, toneMapped: false, transparent: true, opacity: 0.85 }),
      glow: new THREE.MeshBasicMaterial({ color: 0x9ee6e2, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      scabbard: L({ color: 0x1f2b2d }),
      scabbardBand: L({ color: 0xb59455 }),
      grip: L({ color: 0x5a4634 })
    };
  }

  _buildRig() {
    const M = this.mats;
    const root = new THREE.Group();
    root.name = 'swordsman';
    this.group = root;
    root.rotation.y = 0;
    this.scene.add(root);

    const model = new THREE.Group();
    this.model = model;
    root.add(model);

    const hips = new THREE.Group();
    hips.position.y = 0.92;
    this.hips = hips;
    model.add(hips);

    // ---------- 骨盆与腰带 ----------
    add(hips, new THREE.CylinderGeometry(0.195, 0.205, 0.2, 8), M.pants, 0, 0.0, 0, 0, 0, 0, false).scale.z = 0.74;
    add(hips, new THREE.CylinderGeometry(0.232, 0.238, 0.125, 8), M.sash, 0, 0.075, 0, 0, 0, 0, false).scale.z = 0.76;
    add(hips, new THREE.CylinderGeometry(0.205, 0.215, 0.055, 8), M.robeDark, 0, 0.15, 0, 0, 0, 0, false).scale.z = 0.76;
    // 腰带结 + 垂穗
    add(hips, new THREE.BoxGeometry(0.095, 0.075, 0.035), M.sash, 0.12, 0.05, -0.185);
    add(hips, new THREE.BoxGeometry(0.042, 0.32, 0.02), M.red, 0.14, -0.14, -0.2, 0.08, 0, 0.06, false);
    add(hips, new THREE.BoxGeometry(0.036, 0.23, 0.02), M.sash, 0.07, -0.1, -0.195, 0.05, 0, -0.05, false);
    add(hips, new THREE.SphereGeometry(0.035, 6, 5), M.gold, 0.12, 0.05, -0.2);
    // 玉佩
    add(hips, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 4), M.sash, -0.17, -0.04, -0.17, 0.1, 0, 0.1, false);
    add(hips, new THREE.CylinderGeometry(0.045, 0.045, 0.018, 8), M.jade, -0.175, -0.14, -0.17, Math.PI / 2, 0, 0.08);
    add(hips, new THREE.CylinderGeometry(0.017, 0.017, 0.022, 6), M.gold, -0.175, -0.14, -0.17, Math.PI / 2, 0, 0.08);

    // ---------- 躯干 ----------
    const torso = new THREE.Group();
    this.torso = torso;
    hips.add(torso);
    // 胸背袍身
    add(torso, new THREE.CylinderGeometry(0.19, 0.228, 0.52, 8), M.robe, 0, 0.33, 0, 0, 0, 0).scale.z = 0.72;
    // 交领：米白内衬 V 领
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        -0.078, 0.57, -0.148, 0.078, 0.57, -0.148, 0.0, 0.31, -0.168,
        0.0, 0.57, -0.152, 0.0, 0.57, -0.152, 0.0, 0.31, -0.168
      ], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0, 0, 1, 1, 1, 0.5, 0], 2));
      g.setIndex([0, 1, 2, 3, 4, 5]);
      g.computeVertexNormals();
      add(torso, g, M.inner, 0, 0, 0, 0, 0, 0, false, false);
    }
    // 交领两条袍缘（左压右）
    add(torso, new THREE.BoxGeometry(0.075, 0.4, 0.028), M.robeLight, -0.062, 0.44, -0.157, 0, 0, 0.42);
    add(torso, new THREE.BoxGeometry(0.07, 0.38, 0.028), M.robeDark, 0.066, 0.43, -0.162, 0, 0, -0.4);
    add(torso, new THREE.BoxGeometry(0.02, 0.36, 0.03), M.gold, -0.02, 0.43, -0.17, 0, 0, 0.42, false);
    // 颈与领圈
    add(torso, new THREE.CylinderGeometry(0.058, 0.068, 0.115, 7), M.skinShade, 0, 0.585, 0.01);
    add(torso, new THREE.CylinderGeometry(0.095, 0.12, 0.085, 9, 1, true), M.inner, 0, 0.565, 0.005, 0, 0, 0, false).scale.z = 0.86;
    // 肩部披领（短云肩），让肩线更宽、更有武侠层次
    add(torso, new THREE.CylinderGeometry(0.165, 0.315, 0.17, 9, 1, true), M.robeDark, 0, 0.47, 0.005, 0, 0, 0, false, true).scale.z = 0.78;
    add(torso, new THREE.TorusGeometry(0.312, 0.017, 4, 18), M.robeLight, 0, 0.388, 0.005, Math.PI / 2, 0, 0, false).scale.z = 0.78;
    add(torso, new THREE.TorusGeometry(0.168, 0.015, 4, 16), M.gold, 0, 0.552, 0.005, Math.PI / 2, 0, 0, false).scale.z = 0.82;

    // ---------- 后披风（两段式，随跑/跳飘动） ----------
    const cape1 = new THREE.Group();
    cape1.position.set(0, 0.46, 0.155);
    torso.add(cape1);
    {
      const g = new THREE.PlaneGeometry(0.42, 0.46, 2, 2);
      // 让披风略呈梯形：直接使用平面 + 轻微弯曲顶点
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = (0.24 - y) / 0.46; // 顶部 0 -> 底部 1
        p.setX(i, p.getX(i) * (1 + 0.22 * k));
        p.setZ(i, -0.07 * Math.sin(k * Math.PI) + 0.02 * k);
      }
      g.computeVertexNormals();
      add(cape1, g, M.cape, 0, -0.23, 0.01, 0, 0, 0, true, true);
      // 披风内衬/滚边
      add(cape1, new THREE.BoxGeometry(0.52, 0.035, 0.032), M.robeLight, 0, -0.455, 0.025, 0, 0, 0, false);
      add(cape1, new THREE.BoxGeometry(0.44, 0.02, 0.028), M.gold, 0, -0.43, 0.028, 0, 0, 0, false);
    }
    const cape2 = new THREE.Group();
    cape2.position.set(0, -0.46, 0.02);
    cape1.add(cape2);
    {
      const g = new THREE.PlaneGeometry(0.52, 0.4, 2, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = (0.2 - y) / 0.4;
        p.setX(i, p.getX(i) * (1 + 0.14 * k));
        p.setZ(i, -0.06 * Math.sin(k * Math.PI));
      }
      g.computeVertexNormals();
      add(cape2, g, M.cape, 0, -0.2, 0, 0, 0, 0, true, true);
      add(cape2, new THREE.BoxGeometry(0.58, 0.032, 0.03), M.robeLight, 0, -0.4, 0.01, 0, 0, 0, false);
    }
    this.cape1 = cape1;
    this.cape2 = cape2;

    // ---------- 头部 ----------
    const head = new THREE.Group();
    head.position.set(0, 0.685, 0);
    torso.add(head);
    this.head = head;
    // 头颅
    add(head, new THREE.SphereGeometry(0.138, 12, 9), M.skin, 0, 0.075, 0, 0, 0, 0).scale.set(0.94, 1.08, 0.97);
    // 下颌
    add(head, new THREE.SphereGeometry(0.085, 8, 6), M.skinShade, 0, 0.0, -0.045, 0, 0, 0, false).scale.set(0.85, 0.7, 0.9);
    // 耳朵
    add(head, new THREE.SphereGeometry(0.032, 6, 5), M.skinShade, -0.132, 0.065, 0.005, 0, 0, 0, false).scale.set(0.55, 1, 0.8);
    add(head, new THREE.SphereGeometry(0.032, 6, 5), M.skinShade, 0.132, 0.065, 0.005, 0, 0, 0, false).scale.set(0.55, 1, 0.8);
    // 五官（正面 -Z）
    for (const sx of [-1, 1]) {
      const eye = add(head, new THREE.SphereGeometry(0.021, 7, 5), M.eye, sx * 0.05, 0.085, -0.126, 0, 0, 0, false, false);
      eye.scale.set(1.25, 0.8, 0.45);
      const lid = add(head, new THREE.BoxGeometry(0.062, 0.012, 0.012), M.hair, sx * 0.052, 0.103, -0.132, 0, 0, sx * -0.16, false, false);
      void lid;
      add(head, new THREE.BoxGeometry(0.064, 0.011, 0.012), M.hair, sx * 0.056, 0.123, -0.128, 0, 0, sx * -0.2, false, false);
    }
    add(head, new THREE.BoxGeometry(0.022, 0.05, 0.035), M.skinShade, 0, 0.045, -0.138, 0.2, 0, 0, false, false);
    add(head, new THREE.BoxGeometry(0.05, 0.011, 0.012), M.lip, 0, 0.005, -0.134, 0, 0, 0, false, false);
    // 头发：后脑发罩 + 鬓发
    const hairCap = add(head, new THREE.SphereGeometry(0.152, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), M.hair, 0, 0.09, 0.022, 0, 0, 0, false);
    hairCap.scale.set(0.96, 1.1, 1.0);
    add(head, new THREE.BoxGeometry(0.05, 0.2, 0.055), M.hair, -0.125, 0.0, -0.035, 0.05, 0, -0.08, false);
    add(head, new THREE.BoxGeometry(0.05, 0.2, 0.055), M.hair, 0.125, 0.0, -0.035, 0.05, 0, 0.08, false);
    // 刘海
    add(head, new THREE.BoxGeometry(0.17, 0.055, 0.045), M.hair, -0.03, 0.19, -0.108, 0.35, 0.1, 0.12, false);
    add(head, new THREE.BoxGeometry(0.12, 0.05, 0.04), M.hair, 0.075, 0.18, -0.1, 0.25, -0.1, -0.2, false);
    // 发髻与发簪
    add(head, new THREE.SphereGeometry(0.068, 9, 7), M.hair, 0, 0.235, 0.03, 0, 0, 0, false).scale.set(1, 0.9, 1);
    add(head, new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), M.gold, 0, 0.25, 0.03, 0, 0, Math.PI / 2, false);
    add(head, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 7), M.sash, 0, 0.195, 0.09, 0.35, 0, 0, false);
    // 额带（红），在发际与鬓间
    add(head, new THREE.TorusGeometry(0.147, 0.013, 4, 18), M.sash, 0, 0.135, 0.0, Math.PI / 2, 0, 0, false).scale.set(0.98, 0.98, 0.98);
    // 额带结与飘带（后方）
    add(head, new THREE.BoxGeometry(0.06, 0.05, 0.04), M.sash, 0, 0.14, 0.15, 0, 0, 0, false);
    // 马尾（三节）
    const p1 = new THREE.Group();
    p1.position.set(0, 0.13, 0.15);
    head.add(p1);
    p1.add(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.24, 6), M.hair));
    {
      const seg = p1.children[0];
      seg.position.set(0, -0.1, 0.06);
      seg.rotation.x = -0.5;
    }
    const p2 = new THREE.Group();
    p2.position.set(0, -0.19, 0.12);
    p1.add(p2);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.22, 6), M.hair);
    s2.position.set(0, -0.1, 0.03); s2.rotation.x = -0.25; p2.add(s2);
    const p3 = new THREE.Group();
    p3.position.set(0, -0.19, 0.07);
    p2.add(p3);
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.2, 5), M.hair);
    s3.position.set(0, -0.09, 0.015); s3.rotation.x = -0.12; p3.add(s3);
    // 红发带两条
    for (const sx of [-1, 1]) {
      add(p1, new THREE.BoxGeometry(0.035, 0.42, 0.012), M.red, sx * 0.035, -0.24, 0.08, 0.16, 0, sx * 0.13, false);
    }
    this.p1 = p1; this.p2 = p2; this.p3 = p3;

    // ---------- 手臂 ----------
    const makeArm = (side) => {
      const sx = side === 'R' ? 1 : -1;
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * 0.255, 0.45, 0);
      torso.add(shoulder);
      // 肩甲/袖山
      add(shoulder, new THREE.SphereGeometry(0.105, 8, 6), M.robeDark, 0, 0.01, 0, 0, 0, 0, true, false);
      // 上臂袖
      add(shoulder, new THREE.CylinderGeometry(0.088, 0.078, 0.29, 7), M.robe, 0, -0.145, 0, 0, 0, 0).scale.z = 0.9;
      // 肘
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);
      shoulder.add(elbow);
      // 前臂广袖（袖口更宽）
      add(elbow, new THREE.CylinderGeometry(0.125, 0.082, 0.31, 7, 1, true), M.robe, 0, -0.155, 0);
      add(elbow, new THREE.CylinderGeometry(0.108, 0.118, 0.06, 8, 1, true), M.inner, 0, -0.295, 0, 0, 0, 0, false);
      add(elbow, new THREE.TorusGeometry(0.117, 0.011, 4, 12), M.robeLight, 0, -0.305, 0, Math.PI / 2, 0, 0, false);
      const hand = new THREE.Group();
      hand.position.set(0, -0.3, 0);
      elbow.add(hand);
      add(hand, new THREE.SphereGeometry(0.062, 7, 6), M.skin, 0, -0.045, 0, 0, 0, 0).scale.set(0.82, 1.15, 0.95);
      // 拇指
      add(hand, new THREE.SphereGeometry(0.024, 5, 4), M.skinShade, sx * -0.045, -0.035, -0.025, 0, 0, 0, false);
      return { shoulder, elbow, hand };
    };
    const armL = makeArm('L');
    const armR = makeArm('R');
    this.armL = armL.shoulder; this.elbowL = armL.elbow; this.handL = armL.hand;
    this.armR = armR.shoulder; this.elbowR = armR.elbow; this.handR = armR.hand;

    // ---------- 剑（握在右手） ----------
    const swordPivot = new THREE.Group();
    swordPivot.position.set(0, -0.045, 0);
    armR.hand.add(swordPivot);
    this.swordPivot = swordPivot;
    {
      // 握柄
      add(swordPivot, new THREE.CylinderGeometry(0.027, 0.03, 0.21, 7), M.grip, 0, 0.02, 0);
      for (const y of [-0.06, 0.02, 0.1]) add(swordPivot, new THREE.CylinderGeometry(0.033, 0.033, 0.022, 7), M.gold, 0, y, 0, 0, 0, 0, false);
      // 剑首
      add(swordPivot, new THREE.SphereGeometry(0.045, 7, 6), M.gold, 0, 0.15, 0);
      add(swordPivot, new THREE.CylinderGeometry(0.012, 0.024, 0.18, 5), M.red, 0, 0.26, 0, 0, 0, 0, false);
      // 剑格（云头）
      add(swordPivot, new THREE.BoxGeometry(0.25, 0.055, 0.085), M.gold, 0, -0.1, 0);
      add(swordPivot, new THREE.BoxGeometry(0.08, 0.07, 0.1), M.bronze || M.gold, 0, -0.105, 0);
      for (const sx of [-1, 1]) add(swordPivot, new THREE.ConeGeometry(0.035, 0.09, 4), M.gold, sx * 0.145, -0.09, 0, 0, 0, sx * -1.1, false);
      // 剑身
      const blade = add(swordPivot, makeBladeGeometry(), M.steel, 0, 0, 0, 0, 0, 0, true, false);
      void blade;
      // 青锋寒光（剑脊细线）
      add(swordPivot, new THREE.BoxGeometry(0.012, 0.8, 0.005), M.steelEdge, 0, -0.56, 0.017, 0, 0, 0, false, false).material = M.glow;
      add(swordPivot, new THREE.BoxGeometry(0.012, 0.8, 0.005), M.glow, 0, -0.56, -0.017, 0, 0, 0, false, false);
      add(swordPivot, new THREE.BoxGeometry(0.03, 0.1, 0.012), M.glow, 0, -1.04, 0, 0, 0, 0, false, false);
    }

    // ---------- 剑鞘（左腰） ----------
    const scabbard = new THREE.Group();
    scabbard.position.set(-0.275, 0.06, 0.07);
    scabbard.rotation.set(1.02, -0.22, 0.12);
    hips.add(scabbard);
    this.scabbard = scabbard;
    {
      add(scabbard, new THREE.BoxGeometry(0.085, 0.095, 0.92), M.scabbard, 0, 0, 0.44);
      add(scabbard, new THREE.ConeGeometry(0.06, 0.16, 4), M.scabbardBand, 0, 0, 0.98, Math.PI / 2, 0.78, 0);
      for (const z of [0.1, 0.44, 0.78]) add(scabbard, new THREE.BoxGeometry(0.098, 0.108, 0.045), M.scabbardBand, 0, 0, z);
      add(scabbard, new THREE.BoxGeometry(0.11, 0.12, 0.06), M.scabbardBand, 0, 0, 0.04);
      // 鞘口挂绳
      add(scabbard, new THREE.BoxGeometry(0.035, 0.02, 0.35), M.red, 0.02, 0.08, 0.16, 0.2, 0.2, 0.2, false);
    }
    // 入鞘时的剑柄（握剑后隐藏）
    const sheathedHilt = new THREE.Group();
    sheathedHilt.position.set(0, 0, 0.0);
    scabbard.add(sheathedHilt);
    this.sheathedHilt = sheathedHilt;
    {
      add(sheathedHilt, new THREE.BoxGeometry(0.078, 0.085, 0.34), M.scabbardBand, 0, 0, -0.19);
      add(sheathedHilt, new THREE.BoxGeometry(0.22, 0.05, 0.075), M.gold, 0, 0, -0.37);
      add(sheathedHilt, new THREE.CylinderGeometry(0.03, 0.032, 0.22, 7), M.grip, 0, 0, -0.49, Math.PI / 2, 0, 0);
      add(sheathedHilt, new THREE.SphereGeometry(0.044, 7, 6), M.gold, 0, 0, -0.61);
      add(sheathedHilt, new THREE.CylinderGeometry(0.012, 0.022, 0.17, 5), M.red, 0, 0, -0.73, Math.PI / 2, 0, 0, false);
    }

    // ---------- 腿 ----------
    const makeLeg = (side) => {
      const sx = side === 'R' ? 1 : -1;
      const leg = new THREE.Group();
      leg.position.set(sx * 0.105, 0, 0);
      hips.add(leg);
      add(leg, new THREE.CylinderGeometry(0.092, 0.074, 0.45, 7), M.pants, 0, -0.225, 0).scale.z = 0.95;
      const shin = new THREE.Group();
      shin.position.set(0, -0.44, 0);
      leg.add(shin);
      add(shin, new THREE.CylinderGeometry(0.074, 0.058, 0.42, 7), M.pants, 0, -0.21, 0);
      // 绑腿
      add(shin, new THREE.CylinderGeometry(0.071, 0.063, 0.23, 7), M.inner, 0, -0.33, 0, 0, 0, 0, false).scale.z = 0.98;
      for (const y of [-0.25, -0.33, -0.41]) add(shin, new THREE.TorusGeometry(0.067, 0.009, 4, 10), M.robeDark, 0, y, 0, Math.PI / 2, 0, 0, false);
      const foot = new THREE.Group();
      foot.position.set(0, -0.42, 0);
      shin.add(foot);
      add(foot, new THREE.CylinderGeometry(0.068, 0.075, 0.17, 7), M.boot, 0, -0.005, 0.015);
      add(foot, new THREE.BoxGeometry(0.115, 0.085, 0.25), M.boot, 0, -0.025, -0.065);
      add(foot, new THREE.BoxGeometry(0.125, 0.03, 0.27), M.bootLight, 0, -0.062, -0.06);
      add(foot, new THREE.BoxGeometry(0.12, 0.045, 0.08), M.bootLight, 0, 0.02, -0.16, 0.15, 0, 0, false);
      return { leg, shin, foot };
    };
    const legL = makeLeg('L');
    const legR = makeLeg('R');
    this.legL = legL.leg; this.shinL = legL.shin; this.footL = legL.foot;
    this.legR = legR.leg; this.shinR = legR.shin; this.footR = legR.foot;

    // ---------- 衣摆（五片） ----------
    const makePanel = (x, z, w, len, yaw, mat, trimMat) => {
      const g = new THREE.Group();
      g.position.set(x, 0.03, z);
      g.rotation.y = yaw;
      hips.add(g);
      add(g, new THREE.BoxGeometry(w, len, 0.026), mat, 0, -len / 2, 0);
      add(g, new THREE.BoxGeometry(w + 0.008, 0.035, 0.032), trimMat, 0, -len + 0.02, 0, 0, 0, 0, false);
      return g;
    };
    this.panelFL = makePanel(-0.105, -0.135, 0.2, 0.52, 0.1, M.robe, M.robeLight);
    this.panelFR = makePanel(0.105, -0.135, 0.2, 0.52, -0.1, M.robe, M.robeLight);
    this.panelSL = makePanel(-0.215, 0.02, 0.24, 0.48, Math.PI / 2, M.robeDark, M.robeLight);
    this.panelSR = makePanel(0.215, 0.02, 0.24, 0.48, -Math.PI / 2, M.robeDark, M.robeLight);
    this.panelB = makePanel(0, 0.145, 0.38, 0.58, 0, M.robeDark, M.robeLight);
    // 前襟内衬一条米白
    add(hips, new THREE.BoxGeometry(0.1, 0.46, 0.018), M.inner, 0, -0.22, -0.155, 0, 0, 0, false);

    // 让所有 Mesh 有合理阴影
    root.traverse((o) => {
      if (o.isMesh && o.castShadow === undefined) o.castShadow = true;
    });
  }

  _buildShadow() {
    const geo = new THREE.PlaneGeometry(1.7, 1.12);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex.shadow, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.name = 'player-shadow';
    this.scene.add(m);
    this.shadow = m;
  }

  _initPose() {
    this.group.rotation.y = 0;
    this.model.position.y = 0;
    this.model.scale.set(1, 1, 1);
    this._modelBaseRotY = this.model.rotation.y;
    this.model.rotation.y = this._modelBaseRotY;
    this._yawOff = 0;
    this._dodgeInfo = null;
    this._wasDodge = false;
    this._lastPos = null;
    this._lastYaw = null;
    if (this.hips) {
      this._hipsBase = {
        y: this.hips.position.y,
        rx: this.hips.rotation.x, ry: this.hips.rotation.y, rz: this.hips.rotation.z
      };
    }
    if (this.swordPivot) this._swordBaseQuat = this.swordPivot.quaternion.clone();
    this.swordPivot.visible = false;
    this.sheathedHilt.visible = true;
    this.torso.rotation.set(-0.03, 0, 0);
    this.torso.rotation.z = 0;
    this.head.rotation.set(0.02, 0, 0);
    this.armR.rotation.set(0.08, 0, 0.16);
    this.armL.rotation.set(0.06, 0, -0.16);
    this.elbowR.rotation.x = 0.24;
    this.elbowL.rotation.x = 0.24;
    this.handR.rotation.x = 0;
    this.handL.rotation.x = 0;
    this.legL.rotation.set(0, 0, -0.02);
    this.legR.rotation.set(0, 0, 0.02);
    this.shinL.rotation.x = -0.08;
    this.shinR.rotation.x = -0.08;
    this.footL.rotation.x = 0.04;
    this.footR.rotation.x = 0.04;
    this.cape1.rotation.set(-0.06, 0, 0);
    this.cape2.rotation.set(-0.04, 0, 0);
    this.p1.rotation.set(-0.15, 0, 0);
    this.p2.rotation.set(-0.12, 0, 0);
    this.p3.rotation.set(-0.1, 0, 0);
    for (const [p, v] of [[this.panelFL, 0.04], [this.panelFR, 0.04], [this.panelSL, -0.03], [this.panelSR, 0.03], [this.panelB, -0.06]]) {
      p.rotation.x = v;
    }
  }

  /** 切换握剑/收剑。animate=false 用于挥剑自动拔剑（不播独立拔剑动作）。 */
  setArmed(v, animate = true) {
    if (v === this.armed) {
      if (!animate) { this.drawKind = null; this.drawT = 0; }
      return;
    }
    this.armed = v;
    if (animate) {
      this.drawKind = v ? 'draw' : 'sheathe';
      this.drawT = 0;
      this.drawDur = v ? 0.38 : 0.34;
    } else {
      this.drawKind = null;
      this.drawT = 0;
    }
  }

  cancelDraw() {
    this.drawKind = null;
    this.drawT = 0;
  }

  _baseTargets(state) {
    const tgt = {
      torsoX: -0.03, torsoY: 0, torsoZ: 0,
      headX: 0.02, headY: 0, headZ: 0,
      armRx: 0.08, armRy: 0, armRz: 0.16, elbowR: 0.24, wristR: 0,
      armLx: 0.06, armLy: 0, armLz: -0.16, elbowL: 0.24, wristL: 0,
      legLx: 0.02, legLz: -0.025, kneeL: 0.1, footL: 0,
      legRx: 0.02, legRz: 0.025, kneeR: 0.1, footR: 0,
      headZ: 0, hipDrop: 0, hipX: 0, hipY: 0, hipZ: 0,
      cape1: -0.06, cape2: -0.04,
      panelFL: 0.04, panelFR: 0.04, panelSL: -0.03, panelSR: 0.03, panelB: -0.06,
      ponyX1: -0.15, ponyX2: -0.12, ponyX3: -0.1,
      ponyZ1: 0, ponyZ2: 0, ponyZ3: 0
    };
    const t = this.animTime;
    // 步频/步幅与 Tripo 映射对齐（HERO_ANIM.locomotion.lowpoly）：
    // W 常速 2.0m/s = 全幅 walk 步态（runBlend=0，配合 Tripo walk clip 1.74x）；
    // Shift 5.8m/s = 全跑姿（runBlend=1，配合 Tripo run clip 1.38x）。
    const LP = (HERO_ANIM.locomotion && HERO_ANIM.locomotion.lowpoly) || {};
    const moveAmt = clamp(state.speed / (LP.moveFullSpeed == null ? 2.0 : LP.moveFullSpeed), 0, 1);
    const runBlend = clamp((state.speed - (LP.runFrom == null ? 2.8 : LP.runFrom)) / (LP.runSpan == null ? 2.4 : LP.runSpan), 0, 1);
    const phase = this.walkPhase;
    const sw = Math.sin(phase);
    if (moveAmt > 0.001) {
      const stride = lerp(LP.strideWalk == null ? 0.46 : LP.strideWalk, LP.strideRun == null ? 0.92 : LP.strideRun, runBlend) * moveAmt;
      const kneeAmp = lerp(0.5, 1.02, runBlend) * moveAmt;
      const armAmp = lerp(0.3, 0.62, runBlend) * moveAmt;
      tgt.torsoX = -0.03 - 0.055 * moveAmt - 0.13 * runBlend;
      tgt.torsoY = sw * (0.05 + 0.11 * runBlend) * moveAmt;
      tgt.torsoZ = sw * 0.028 * moveAmt;
      tgt.headX = -tgt.torsoX * 0.55 + 0.015;
      tgt.headY = -tgt.torsoY * 0.62;
      tgt.legLx = 0.03 + sw * stride;
      tgt.legRx = 0.03 - sw * stride;
      tgt.kneeL = 0.1 + kneeAmp * Math.max(0, -Math.sin(phase - 0.4));
      tgt.kneeR = 0.1 + kneeAmp * Math.max(0, -Math.sin(phase + Math.PI - 0.4));
      tgt.footL = -(tgt.legLx - tgt.kneeL) * 0.55;
      tgt.footR = -(tgt.legRx - tgt.kneeR) * 0.55;
      tgt.armRx = 0.08 + sw * armAmp + 0.04 * moveAmt;
      tgt.armLx = 0.06 - sw * armAmp + 0.04 * moveAmt;
      tgt.armRz = 0.16 + 0.06 * runBlend;
      tgt.armLz = -0.16 - 0.06 * runBlend;
      tgt.elbowR = 0.25 + 0.42 * runBlend + 0.18 * Math.max(0, sw) * moveAmt;
      tgt.elbowL = 0.25 + 0.42 * runBlend + 0.18 * Math.max(0, -sw) * moveAmt;
      tgt.cape1 = -0.08 - 0.38 * runBlend - 0.12 * moveAmt + Math.sin(t * 2.4 + phase) * 0.04 * moveAmt;
      tgt.cape2 = -0.05 - 0.26 * runBlend + Math.sin(t * 2.8 + phase + 0.6) * 0.05 * moveAmt;
      tgt.panelFL = 0.03 + tgt.legLx * 0.42 + 0.12 * runBlend + 0.03 * Math.sin(phase * 2);
      tgt.panelFR = 0.03 + tgt.legRx * 0.42 + 0.12 * runBlend + 0.03 * Math.sin(phase * 2 + 1);
      tgt.panelB = -0.07 - 0.3 * runBlend - 0.08 * moveAmt + Math.sin(phase * 2 + 0.5) * 0.05 * moveAmt;
      tgt.panelSL = -0.04 - 0.12 * runBlend;
      tgt.panelSR = 0.04 + 0.12 * runBlend;
      tgt.ponyX1 = -0.18 - 0.38 * runBlend - 0.1 * moveAmt + Math.sin(phase * 2 + 1.2) * 0.05 * moveAmt;
      tgt.ponyX2 = -0.13 - 0.3 * runBlend + Math.sin(phase * 2 + 0.8) * 0.06 * moveAmt;
      tgt.ponyX3 = -0.09 - 0.2 * runBlend + Math.sin(phase * 2 + 0.2) * 0.07 * moveAmt;
      tgt.ponyZ1 = Math.sin(t * 2.6 + phase) * 0.08 * (0.35 + moveAmt);
      tgt.ponyZ2 = Math.sin(t * 2.9 + phase + 0.5) * 0.1 * (0.35 + moveAmt);
      tgt.ponyZ3 = Math.sin(t * 3.2 + phase + 1.0) * 0.12 * (0.35 + moveAmt);
    } else {
      // 待机呼吸
      const br = Math.sin(t * 1.6);
      tgt.torsoX = -0.03 + 0.012 * br;
      tgt.torsoZ = 0.012 * Math.sin(t * 0.8);
      tgt.headX = 0.02 - 0.008 * br;
      tgt.headY = 0.05 * Math.sin(t * 0.42);
      tgt.armRx = 0.08 + 0.02 * br;
      tgt.armLx = 0.06 - 0.015 * br;
      tgt.armRz = 0.17 + 0.01 * br;
      tgt.armLz = -0.17 - 0.01 * br;
      tgt.elbowR = 0.25 + 0.03 * br;
      tgt.elbowL = 0.25 + 0.02 * br;
      tgt.cape1 = -0.07 + 0.02 * Math.sin(t * 1.1);
      tgt.cape2 = -0.045 + 0.025 * Math.sin(t * 1.1 - 0.5);
      tgt.ponyX1 = -0.15 + 0.035 * Math.sin(t * 1.2);
      tgt.ponyX2 = -0.13 + 0.045 * Math.sin(t * 1.2 - 0.5);
      tgt.ponyX3 = -0.1 + 0.055 * Math.sin(t * 1.2 - 1.0);
      tgt.ponyZ1 = 0.04 * Math.sin(t * 0.9);
      tgt.ponyZ2 = 0.06 * Math.sin(t * 0.9 - 0.4);
      tgt.panelFL = 0.04 + 0.015 * Math.sin(t * 1.3);
      tgt.panelFR = 0.04 + 0.015 * Math.sin(t * 1.3 + 0.4);
      tgt.panelB = -0.06 + 0.02 * Math.sin(t * 1.2 + 0.5);
    }

    // 握剑待机/移动时右臂持剑戒备
    const guard = {
      armRx: 0.42 + sw * 0.055 * moveAmt + 0.04 * runBlend,
      armRy: 0.04,
      armRz: 0.28 + 0.06 * runBlend + 0.015 * Math.sin(t * 1.7),
      elbowR: 0.95 + 0.1 * runBlend + 0.03 * Math.sin(t * 1.7 + 0.7),
      wristR: 0.35 + 0.04 * Math.sin(phase * 2 + 0.3),
      armLx: 0.08 - sw * (lerp(0.26, 0.54, runBlend)) * moveAmt + 0.04 * moveAmt,
      armLz: -0.18 - 0.06 * runBlend,
      elbowL: 0.34 + 0.38 * runBlend + 0.12 * Math.max(0, -sw) * moveAmt
    };
    return { tgt, guard, moveAmt, runBlend, sw };
  }

  _sampleKeys(tgt, keys, t) {
    if (t <= keys[0].t) { Object.assign(tgt, keys[0].pose); return; }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t <= b.t) {
        const k = clamp((t - a.t) / Math.max(1e-4, b.t - a.t));
        // 目标关键帧可指定 ease：'in'（蓄势加速，命中瞬间最快）/ 'out'（快速到位后收住）/ 默认 smoothstep
        const e = b.ease === 'in' ? k * k : b.ease === 'out' ? 1 - (1 - k) * (1 - k) : k * k * (3 - 2 * k);
        for (const key of Object.keys(b.pose)) {
          const va = a.pose[key] !== undefined ? a.pose[key] : b.pose[key];
          tgt[key] = lerp(va, b.pose[key], e);
        }
        return;
      }
    }
    Object.assign(tgt, keys[keys.length - 1].pose);
  }

  _guardPose() {
    return {
      torsoX: -0.04, torsoY: 0, torsoZ: 0, headX: 0.02, headY: 0, headZ: 0,
      armRx: 0.42, armRy: 0.04, armRz: 0.28, elbowR: 0.95, wristR: 0.35,
      armLx: 0.08, armLy: 0, armLz: -0.18, elbowL: 0.34,
      legLx: 0.08, legLz: -0.06, kneeL: 0.16, footL: -0.06,
      legRx: -0.08, legRz: 0.06, kneeR: 0.16, footR: 0.06,
      hipDrop: 0, hipX: 0, hipY: 0, hipZ: 0,
      cape1: -0.08, cape2: -0.05,
      panelFL: 0.06, panelFR: 0.06, panelSL: -0.05, panelSR: 0.05, panelB: -0.08,
      ponyX1: -0.2, ponyX2: -0.18, ponyX3: -0.15, ponyZ1: 0, ponyZ2: 0, ponyZ3: 0
    };
  }

  /** 砍：蓄势(举剑扭腰) → 命中(劈下) → 送尽 → 回戒备；命中姿态对齐 main 的 hitAt */
  _chopKeys() {
    const g = this._guardPose();
    const wind = {
      torsoX: 0.12, torsoY: -0.62, torsoZ: -0.08, headX: -0.04, headY: 0.38, headZ: 0,
      armRx: 2.42, armRy: 0.15, armRz: 0.55, elbowR: 0.52, wristR: -0.15,
      armLx: 0.8, armLy: 0, armLz: -0.5, elbowL: 0.75,
      legLx: 0.32, legLz: -0.1, kneeL: 0.36, footL: -0.16,
      legRx: -0.22, legRz: 0.08, kneeR: 0.24, footR: 0.1,
      hipDrop: 0.025, hipX: 0.025, hipY: 0, hipZ: 0,
      cape1: -0.12, cape2: -0.08,
      panelFL: 0.2, panelFR: 0.0, panelSL: -0.12, panelSR: 0.1, panelB: -0.2,
      ponyX1: -0.35, ponyX2: -0.25, ponyX3: -0.18, ponyZ1: 0.08, ponyZ2: 0.1, ponyZ3: 0.1
    };
    const hit = {
      torsoX: -0.34, torsoY: 0.52, torsoZ: 0.08, headX: 0.14, headY: -0.3, headZ: 0,
      armRx: 0.82, armRy: -0.1, armRz: 0.12, elbowR: 0.14, wristR: 0.32,
      armLx: -0.55, armLy: 0, armLz: -0.45, elbowL: 0.5,
      legLx: 0.5, legLz: -0.1, kneeL: 0.58, footL: -0.2,
      legRx: -0.28, legRz: 0.06, kneeR: 0.30, footR: -0.38,
      hipDrop: 0.05, hipX: -0.10, hipY: 0, hipZ: 0,
      cape1: 0.3, cape2: 0.2,
      panelFL: 0.38, panelFR: 0.1, panelSL: -0.16, panelSR: 0.14, panelB: 0.15,
      ponyX1: 0.1, ponyX2: 0.12, ponyX3: 0.1, ponyZ1: -0.1, ponyZ2: -0.12, ponyZ3: -0.12
    };
    const follow = {
      torsoX: -0.44, torsoY: 0.64, torsoZ: 0.1, headX: 0.2, headY: -0.42, headZ: 0,
      armRx: 0.56, armRy: -0.12, armRz: 0.04, elbowR: 0.08, wristR: 0.46,
      armLx: -0.68, armLy: 0, armLz: -0.5, elbowL: 0.42,
      legLx: 0.56, legLz: -0.1, kneeL: 0.64, footL: -0.22,
      legRx: -0.30, legRz: 0.06, kneeR: 0.34, footR: -0.42,
      hipDrop: 0.058, hipX: -0.12, hipY: 0, hipZ: 0,
      cape1: 0.38, cape2: 0.26,
      panelFL: 0.44, panelFR: 0.12, panelSL: -0.18, panelSR: 0.16, panelB: 0.2,
      ponyX1: 0.16, ponyX2: 0.16, ponyX3: 0.12, ponyZ1: -0.12, ponyZ2: -0.14, ponyZ3: -0.14
    };
    const spec = COMBAT.moves.chop;
    const hitAt = spec.windup + (spec.activeEnd - spec.windup) * 0.42;
    const windT = spec.windup * 0.72;
    return [
      { t: 0, pose: g },
      { t: windT, pose: wind, ease: 'out' },   // 快速拉到位，蓄势
      { t: spec.windup, pose: wind },          // 短暂停住，蓄力
      { t: hitAt, pose: hit, ease: 'in' },     // 命中瞬间最快
      { t: spec.activeEnd, pose: follow, ease: 'out' },
      { t: spec.duration, pose: g }            // 收招回位
    ];
  }

  /** 刺：拉剑后引 → 前送贯出 → 送尽 → 回位；比砍更短促、更直、更向前 */
  _thrustKeys() {
    const g = this._guardPose();
    const wind = {
      torsoX: 0.08, torsoY: -0.56, torsoZ: -0.06, headX: 0, headY: 0.34, headZ: 0,
      armRx: -0.22, armRy: 0.05, armRz: 0.34, elbowR: 1.8, wristR: 0.32,
      armLx: 0.72, armLy: 0, armLz: -0.4, elbowL: 0.8,
      legLx: 0.26, legLz: -0.08, kneeL: 0.34, footL: -0.14,
      legRx: -0.35, legRz: 0.08, kneeR: 0.32, footR: 0.12,
      hipDrop: 0.03, hipX: 0.03, hipY: 0, hipZ: 0,
      cape1: -0.14, cape2: -0.08,
      panelFL: 0.16, panelFR: 0.02, panelSL: -0.1, panelSR: 0.08, panelB: -0.18,
      ponyX1: -0.3, ponyX2: -0.22, ponyX3: -0.16, ponyZ1: 0.08, ponyZ2: 0.1, ponyZ3: 0.1
    };
    const hit = {
      torsoX: -0.36, torsoY: 0.42, torsoZ: 0.05, headX: 0.16, headY: -0.26, headZ: 0,
      armRx: 1.55, armRy: -0.05, armRz: 0.14, elbowR: 0.14, wristR: 0.05,
      armLx: -0.62, armLy: 0, armLz: -0.42, elbowL: 0.45,
      legLx: 0.7, legLz: -0.1, kneeL: 0.72, footL: -0.22,
      legRx: -0.20, legRz: 0.08, kneeR: 0.28, footR: -0.34,
      hipDrop: 0.085, hipX: -0.13, hipY: 0, hipZ: 0,
      cape1: 0.36, cape2: 0.24,
      panelFL: 0.42, panelFR: 0.12, panelSL: -0.16, panelSR: 0.12, panelB: 0.22,
      ponyX1: 0.14, ponyX2: 0.14, ponyX3: 0.1, ponyZ1: -0.1, ponyZ2: -0.12, ponyZ3: -0.12
    };
    const follow = {
      torsoX: -0.44, torsoY: 0.52, torsoZ: 0.06, headX: 0.2, headY: -0.32, headZ: 0,
      armRx: 1.68, armRy: -0.05, armRz: 0.10, elbowR: 0.06, wristR: 0.0,
      armLx: -0.72, armLy: 0, armLz: -0.44, elbowL: 0.4,
      legLx: 0.8, legLz: -0.1, kneeL: 0.84, footL: -0.24,
      legRx: -0.24, legRz: 0.08, kneeR: 0.30, footR: -0.42,
      hipDrop: 0.095, hipX: -0.15, hipY: 0, hipZ: 0,
      cape1: 0.44, cape2: 0.3,
      panelFL: 0.48, panelFR: 0.14, panelSL: -0.18, panelSR: 0.14, panelB: 0.28,
      ponyX1: 0.2, ponyX2: 0.18, ponyX3: 0.12, ponyZ1: -0.12, ponyZ2: -0.14, ponyZ3: -0.14
    };
    const spec = COMBAT.moves.thrust;
    const hitAt = spec.windup + (spec.activeEnd - spec.windup) * 0.42;
    const windT = spec.windup * 0.68;
    return [
      { t: 0, pose: g },
      { t: windT, pose: wind, ease: 'out' },
      { t: spec.windup, pose: wind },
      { t: hitAt, pose: hit, ease: 'in' },
      { t: spec.activeEnd, pose: follow, ease: 'out' },
      { t: spec.duration, pose: g }
    ];
  }

  _drawKeys(kind) {
    const g = this._guardPose();
    const reach = {
      torsoX: -0.06, torsoY: 0.34, torsoZ: -0.04, headX: 0.04, headY: -0.22,
      armRx: 0.56, armRy: 0.1, armRz: -0.54, elbowR: 1.38, wristR: 0.25,
      armLx: 0.16, armLy: 0, armLz: -0.34, elbowL: 0.42,
      legLx: 0.05, legLz: -0.04, kneeL: 0.12, footL: -0.04,
      legRx: -0.05, legRz: 0.04, kneeR: 0.12, footR: 0.04
    };
    const relaxed = {
      torsoX: -0.03, torsoY: 0, torsoZ: 0, headX: 0.02, headY: 0,
      armRx: 0.08, armRy: 0, armRz: 0.16, elbowR: 0.24, wristR: 0,
      armLx: 0.06, armLy: 0, armLz: -0.16, elbowL: 0.24,
      legLx: 0.02, legLz: -0.025, kneeL: 0.1, footL: 0,
      legRx: 0.02, legRz: 0.025, kneeR: 0.1, footR: 0
    };
    if (kind === 'draw') {
      return [{ t: 0, pose: g }, { t: 0.14, pose: reach }, { t: 0.38, pose: g }];
    }
    return [{ t: 0, pose: g }, { t: 0.16, pose: reach }, { t: 0.34, pose: relaxed }];
  }

  _classifyDodge(mvx, mvz, oldYaw, yaw) {
    const m = Math.hypot(mvx, mvz);
    const oldF = [-Math.sin(oldYaw), -Math.cos(oldYaw)];
    const oldR = [Math.cos(oldYaw), -Math.sin(oldYaw)];
    const dYaw = wrapPi(yaw - oldYaw);
    let relF, relR;
    if (m > 1e-4 && m < 1.5) {
      relF = (mvx * oldF[0] + mvz * oldF[1]) / m;
      relR = (mvx * oldR[0] + mvz * oldR[1]) / m;
    } else {
      relF = Math.cos(dYaw);
      relR = -Math.sin(dYaw);
      if (Math.abs(dYaw) < 0.2) { relF = -1; relR = 0; }
    }
    const yawOff = Math.abs(dYaw) > 0.2 ? wrapPi(oldYaw - yaw) : 0;
    if (relF < -0.45) return { kind: 'back', side: 0, yawOff };
    if (Math.abs(relR) > 0.6) return { kind: 'side', side: relR >= 0 ? 1 : -1, yawOff };
    return { kind: 'fwd', side: clamp(relR * 0.5, -0.5, 0.5), yawOff };
  }

  /** 闪避姿态：前闪低伏前扑 / 后闪直身后撤 / 侧闪侧倾横滑；e 为包络（0→1→0） */
  _dodgePose(kind, side, u, armed) {
    const D = HERO_ANIM.dodge;
    const e = smoothstep(0, D.envIn, u) * (1 - smoothstep(D.envOut, 1, u));
    const s = side < 0 ? -1 : 1;
    let p;
    if (kind === 'back') {
      p = {
        torsoX: 0.02, torsoY: 0, torsoZ: 0, headX: -0.08, headY: 0, headZ: 0,
        armLx: 0.55, armLy: 0, armLz: -0.55, elbowL: 0.6,
        armRx: armed ? 0.5 : 0.15, armRy: 0, armRz: 0.55, elbowR: armed ? 0.9 : 0.55, wristR: armed ? 0.2 : 0,
        legLx: 0.58, legLz: -0.08, kneeL: 0.92, footL: -0.2,
        legRx: -0.42, legRz: 0.08, kneeR: 0.52, footR: 0.12,
        hipDrop: 0.09, hipX: 0.12, hipY: 0, hipZ: 0,
        cape1: 0.34, cape2: 0.22,
        panelFL: -0.16, panelFR: -0.16, panelSL: -0.2, panelSR: 0.2, panelB: 0.34,
        ponyX1: 0.36, ponyX2: 0.26, ponyX3: 0.16, ponyZ1: 0, ponyZ2: 0, ponyZ3: 0
      };
    } else if (kind === 'side') {
      const leadR = s > 0;
      p = {
        torsoX: -0.42, torsoY: 0.12 * s, torsoZ: -0.32 * s,
        headX: 0.22, headY: -0.10 * s, headZ: 0.18 * s,
        armLx: leadR ? 0.30 : 0.55, armLy: 0, armLz: leadR ? -0.85 : -0.55, elbowL: 0.55,
        armRx: armed ? (leadR ? 0.15 : 0.55) : (leadR ? -0.45 : 0.25), armRy: 0,
        armRz: 0.6 + (leadR ? 0.35 : 0), elbowR: armed ? 0.75 : 0.5, wristR: armed ? 0.2 : 0,
        legLx: leadR ? -0.05 : 0.38, legLz: leadR ? 0.10 : -0.40, kneeL: leadR ? 0.65 : 0.9, footL: leadR ? 0.08 : -0.16,
        legRx: leadR ? 0.38 : -0.05, legRz: leadR ? 0.40 : -0.10, kneeR: leadR ? 0.9 : 0.65, footR: leadR ? -0.16 : 0.08,
        hipDrop: 0.10, hipX: -0.10, hipY: 0, hipZ: -0.10 * s,
        cape1: -0.5, cape2: -0.32,
        panelFL: 0.34, panelFR: 0.34, panelSL: -0.34, panelSR: 0.34, panelB: -0.4,
        ponyX1: -0.5, ponyX2: -0.34, ponyX3: -0.22, ponyZ1: 0.24 * s, ponyZ2: 0.3 * s, ponyZ3: 0.34 * s
      };
    } else {
      p = {
        torsoX: -0.62, torsoY: 0.12, torsoZ: 0.02, headX: 0.38, headY: -0.10, headZ: 0,
        armLx: -0.85, armLy: 0, armLz: -0.55, elbowL: 0.38,
        armRx: armed ? 0.05 : -0.72, armRy: 0, armRz: armed ? 0.6 : 0.5, elbowR: armed ? 0.55 : 0.4, wristR: armed ? 0.2 : 0,
        legLx: 0.86, legLz: -0.10, kneeL: 1.02, footL: -0.24,
        legRx: -0.64, legRz: 0.08, kneeR: 0.5, footR: 0.14,
        hipDrop: 0.11, hipX: -0.18, hipY: 0, hipZ: 0,
        cape1: -0.82, cape2: -0.54,
        panelFL: 0.56, panelFR: 0.40, panelSL: -0.28, panelSR: 0.28, panelB: -0.68,
        ponyX1: -0.78, ponyX2: -0.54, ponyX3: -0.36, ponyZ1: 0.1, ponyZ2: 0.14, ponyZ3: 0.18
      };
    }
    return { pose: p, e };
  }

  /** 剑尖不穿地：只在剑尖低于地面时把剑在竖直面里抬起（与 Tripo 版同一思路；低模剑挂在 swordPivot 上） */
  _clampSword(groundY) {
    const sp = this.swordPivot;
    if (!sp) return;
    const base = this._swordBaseQuat || new THREE.Quaternion();
    if (!sp.visible || groundY === undefined) {
      sp.quaternion.copy(base);
      return;
    }
    sp.quaternion.copy(base);
    sp.updateWorldMatrix(true, false);
    const tip = new THREE.Vector3(0, -1.05, 0).applyMatrix4(sp.matrixWorld);
    const minY = groundY + 0.08;
    if (tip.y >= minY - 0.002) return;
    const piv = new THREE.Vector3();
    sp.getWorldPosition(piv);
    const dir = tip.clone().sub(piv);
    const len = dir.length();
    if (len < 1e-4) return;
    dir.multiplyScalar(1 / len);
    const needDy = clamp((minY - piv.y) / len, -0.98, 0.98);
    let hx = dir.x, hz = dir.z;
    const h = Math.hypot(hx, hz);
    if (h < 1e-4) {
      const yaw = this.group.rotation.y;
      hx = -Math.sin(yaw); hz = -Math.cos(yaw);
    } else { hx /= h; hz /= h; }
    const hDes = Math.sqrt(Math.max(0, 1 - needDy * needDy));
    const dDes = new THREE.Vector3(hx * hDes, needDy, hz * hDes);
    const qDelta = new THREE.Quaternion().setFromUnitVectors(dir, dDes);
    const qSW = sp.getWorldQuaternion(new THREE.Quaternion());
    const qPW = sp.parent.getWorldQuaternion(new THREE.Quaternion());
    sp.quaternion.copy(qPW.invert().multiply(qDelta).multiply(qSW));
  }

  update(dt, state) {
    const t = (this.animTime += dt);
    const speed = state.speed || 0;
    // 步频：按 runBlend 在「走/跑」系数间混合，贴 Tripo loopScale 步频：
    //   W 2.0m/s ≈ 2.98 步/s（walk 1.74x）；Shift 5.8m/s ≈ 4.36 步/s（run 1.38x）；低速随速度线性降频
    const LP = (HERO_ANIM.locomotion && HERO_ANIM.locomotion.lowpoly) || {};
    if (speed > 0.12) {
      const runBlend = clamp((speed - (LP.runFrom == null ? 2.8 : LP.runFrom)) / (LP.runSpan == null ? 2.4 : LP.runSpan), 0, 1);
      const walkRate = speed * (LP.phaseWalkPerSpeed == null ? 4.68 : LP.phaseWalkPerSpeed);
      const runRate = speed * (LP.phaseRunPerSpeed == null ? 2.36 : LP.phaseRunPerSpeed);
      this.walkPhase += dt * lerp(walkRate, runRate, runBlend);
    } else this.walkPhase = damp(this.walkPhase, Math.round(this.walkPhase / Math.PI) * Math.PI, 5, dt);

    // ---- 闪避方向判断（main 在 update 前已把 group 摆到新位置/新朝向）----
    const px = this.group.position.x, pz = this.group.position.z, yaw = this.group.rotation.y;
    let mvx = 0, mvz = 0;
    if (this._lastPos) { mvx = px - this._lastPos.x; mvz = pz - this._lastPos.z; }
    const oldYaw = this._lastYaw == null ? yaw : this._lastYaw;
    if (state.dodge && !this._wasDodge) {
      this._dodgeInfo = this._classifyDodge(mvx, mvz, oldYaw, yaw);
      // 侧闪/后闪：main 会把 yaw 瞬间转向闪避方向；这里让身体先保持原朝向滑步
      if (this._dodgeInfo.yawOff) this._yawOff = this._dodgeInfo.yawOff;
    }
    if (!state.dodge) this._dodgeInfo = null;

    // 拔剑/收剑计时
    let drawAnim = null;
    if (this.drawKind) {
      this.drawT += dt;
      drawAnim = this.drawKind;
      if (this.drawT >= this.drawDur) {
        this.drawKind = null;
        this.drawT = 0;
        drawAnim = null;
      }
    }

    const { tgt, guard, moveAmt, runBlend } = this._baseTargets({ speed });

    // 持剑戒备（攻击/拔剑/腾空/闪避时由对应动作覆盖）
    if (this.armed && !state.attack && !state.airborne && !state.dodge && !drawAnim) {
      Object.assign(tgt, guard);
    }

    let lambda = 13;
    // 独立拔剑/收剑动作
    if (drawAnim && !state.attack && !state.dodge) {
      this._sampleKeys(tgt, this._drawKeys(drawAnim), this.drawT);
      lambda = 24;
    }
    // 攻击动作覆盖：命中姿态在 hitAt 到位（与 main 的刀光/命中判定同刻）
    if (state.attack) {
      const spec = COMBAT.moves[state.attack.move] || COMBAT.moves.chop;
      const keys = state.attack.move === 'thrust' ? this._thrustKeys() : this._chopKeys();
      this._sampleKeys(tgt, keys, clamp(state.attack.t, 0, spec.duration));
      lambda = 34;
    }
    // 轻功腾空：原地跳两臂微张、轻微前倾；轻功前跃大前倾 + 双臂后掠 + 前腿收/后腿拖
    if (state.airborne && !state.attack) {
      const J = HERO_ANIM.jump;
      const vy = state.vy || 0;
      const falling = clamp(-vy / 4.2, 0, 1);
      const fwd = clamp((state.speed || 0) / 5.5, 0, 1);
      const tuck = clamp(0.38 + vy * 0.11 + fwd * 0.22 - 0.2 * falling, 0.18, 1);
      const lean = lerp(J.leanJump, J.leanQinggong, fwd) + J.leanFall * falling;

      tgt.hipX = -lean * 0.7;
      tgt.torsoX = -0.2 - 0.06 * tuck - lean * 0.35;
      tgt.torsoY = 0.04;
      tgt.torsoZ = 0.03 * (1 - fwd);
      tgt.headX = 0.15 + lean * 0.9;
      tgt.headY = -0.02 + 0.03 * fwd;
      tgt.legLx = lerp(0.28, 0.9, tuck) + 0.10 * fwd;
      tgt.legLz = -0.08;
      tgt.kneeL = lerp(0.32, 1.28, tuck) + 0.12 * fwd;
      tgt.footL = 0.28 * tuck;
      tgt.legRx = lerp(-0.28, -0.46, tuck) - 0.28 * fwd * tuck;
      tgt.legRz = 0.08;
      tgt.kneeR = lerp(0.25, 0.78, tuck) - 0.30 * fwd * tuck;
      tgt.footR = 0.3 * tuck;
      tgt.hipDrop = 0.04 * tuck + 0.03 * fwd;
      // 手臂
      const armLxJump = 0.58, armLzJump = -0.95 - 0.12 * tuck, elbowLJump = 0.52;
      const armRxJump = this.armed ? 0.16 : -0.25, armRzJump = 0.95 + 0.12 * tuck, elbowRJump = 0.44;
      tgt.armLx = lerp(armLxJump, -0.55, fwd);
      tgt.armLz = lerp(armLzJump, -0.55, fwd);
      tgt.elbowL = lerp(elbowLJump, 0.32, fwd);
      tgt.armRx = lerp(armRxJump, this.armed ? -0.5 : -0.62, fwd);
      tgt.armRz = lerp(armRzJump, 0.55, fwd);
      tgt.elbowR = lerp(elbowRJump, 0.30, fwd);
      tgt.wristR = this.armed ? 0.28 : 0;
      tgt.cape1 = lerp(-0.78 - 0.18 * tuck, -0.95 - 0.15 * tuck, fwd);
      tgt.cape2 = lerp(-0.52 - 0.14 * tuck, -0.66 - 0.12 * tuck, fwd);
      tgt.panelFL = 0.48 + 0.2 * tuck + 0.1 * fwd;
      tgt.panelFR = 0.4 + 0.2 * tuck + 0.1 * fwd;
      tgt.panelB = -0.7 - 0.2 * tuck - 0.1 * fwd;
      tgt.panelSL = -0.32 - 0.12 * tuck - 0.08 * fwd;
      tgt.panelSR = 0.32 + 0.12 * tuck + 0.08 * fwd;
      tgt.ponyX1 = lerp(-0.82 - 0.2 * tuck, -1.0 - 0.15 * tuck, fwd);
      tgt.ponyX2 = lerp(-0.55 - 0.12 * tuck, -0.68 - 0.1 * tuck, fwd);
      tgt.ponyX3 = -0.36 - 0.12 * fwd;
      tgt.ponyZ1 = 0.12 * Math.sin(t * 6.3);
      tgt.ponyZ2 = 0.16 * Math.sin(t * 6.3 + 0.8);
      tgt.ponyZ3 = 0.2 * Math.sin(t * 6.3 + 1.4);
      lambda = 22;
    }
    // 闪避（低姿滑步 / 侧倾 / 后撤；不再复用 run 的循环）
    let dodgeEnv = 0;
    if (state.dodge) {
      const u = clamp(state.dodge.t / Math.max(0.05, state.dodge.dur || 0.3));
      const info = this._dodgeInfo || { kind: 'fwd', side: 0, yawOff: 0 };
      const dp = this._dodgePose(info.kind, info.side, u, this.armed);
      dodgeEnv = dp.e;
      for (const k of Object.keys(dp.pose)) {
        const cur = tgt[k] === undefined ? 0 : tgt[k];
        tgt[k] = lerp(cur, dp.pose[k], dp.e);
      }
      lambda = 28;
    }
    // 落地缓冲：触地后约 0.07s 压到最深再回弹（与 Tripo 用同一套 HERO_ANIM.land）
    const LAND = HERO_ANIM.land;
    let landAmt = 0;
    if (state.landT > 0 && !state.airborne) {
      const elapsed = LAND.duration - state.landT;
      landAmt = elapsed <= LAND.peakAt
        ? smoothstep(0, LAND.peakAt, elapsed)
        : 1 - smoothstep(LAND.peakAt, LAND.duration, elapsed);
    }
    if (landAmt > 0.001 && !state.airborne && !state.attack && !state.dodge) {
      const c = landAmt;
      tgt.torsoX -= 0.18 * c;
      tgt.headX += 0.16 * c;
      tgt.legLx += 0.40 * c;
      tgt.legRx += 0.40 * c;
      tgt.kneeL += 0.58 * c;
      tgt.kneeR += 0.58 * c;
      tgt.hipDrop += 0.055 * c;
      tgt.hipX -= 0.10 * c;
      tgt.footL = -(tgt.legLx - tgt.kneeL) * 0.7;
      tgt.footR = -(tgt.legRx - tgt.kneeR) * 0.7;
      tgt.armLx = lerp(tgt.armLx, 0.22, 0.6 * c);
      tgt.armLz = lerp(tgt.armLz, -0.62, 0.6 * c);
      tgt.elbowL = lerp(tgt.elbowL, 0.5, 0.6 * c);
      tgt.armRx = lerp(tgt.armRx, this.armed ? 0.5 : -0.1, 0.6 * c);
      tgt.armRz = lerp(tgt.armRz, 0.62, 0.6 * c);
      tgt.elbowR = lerp(tgt.elbowR, this.armed ? 0.95 : 0.5, 0.6 * c);
      tgt.cape1 += 0.16 * c;
      tgt.cape2 += 0.10 * c;
      tgt.panelFL += 0.12 * c;
      tgt.panelFR += 0.12 * c;
      tgt.panelB += 0.12 * c;
      tgt.ponyX1 += 0.2 * c;
      tgt.ponyX2 += 0.14 * c;
      tgt.ponyX3 += 0.1 * c;
      lambda = 26;
    }

    // 阻尼到目标姿态
    const D = (obj, axis, target, l = lambda) => {
      obj.rotation[axis] = damp(obj.rotation[axis], target, l, dt);
    };
    D(this.torso, 'x', tgt.torsoX); D(this.torso, 'y', tgt.torsoY); D(this.torso, 'z', tgt.torsoZ);
    D(this.head, 'x', tgt.headX); D(this.head, 'y', tgt.headY); D(this.head, 'z', tgt.headZ || 0);
    D(this.armR, 'x', tgt.armRx); D(this.armR, 'y', tgt.armRy); D(this.armR, 'z', tgt.armRz);
    D(this.armL, 'x', tgt.armLx); D(this.armL, 'y', tgt.armLy); D(this.armL, 'z', tgt.armLz);
    D(this.elbowR, 'x', tgt.elbowR); D(this.elbowL, 'x', tgt.elbowL);
    D(this.handR, 'x', tgt.wristR); D(this.handL, 'x', tgt.wristL || 0);
    D(this.legL, 'x', tgt.legLx); D(this.legL, 'z', tgt.legLz);
    D(this.legR, 'x', tgt.legRx); D(this.legR, 'z', tgt.legRz);
    D(this.shinL, 'x', -tgt.kneeL); D(this.shinR, 'x', -tgt.kneeR);
    D(this.footL, 'x', tgt.footL); D(this.footR, 'x', tgt.footR);
    D(this.cape1, 'x', tgt.cape1); D(this.cape2, 'x', tgt.cape2);
    D(this.panelFL, 'x', tgt.panelFL); D(this.panelFR, 'x', tgt.panelFR);
    D(this.panelSL, 'z', tgt.panelSL); D(this.panelSR, 'z', tgt.panelSR);
    D(this.panelB, 'x', tgt.panelB);
    D(this.p1, 'x', tgt.ponyX1); D(this.p1, 'z', tgt.ponyZ1);
    D(this.p2, 'x', tgt.ponyX2); D(this.p2, 'z', tgt.ponyZ2);
    D(this.p3, 'x', tgt.ponyX3); D(this.p3, 'z', tgt.ponyZ3);

    // 髋部：下蹲（hipDrop，配合屈膝保持脚在地面）+ 前倾/后仰/侧倾
    const hb = this._hipsBase || { y: 0.92, rx: 0, ry: 0, rz: 0 };
    this.hips.position.y = damp(this.hips.position.y, hb.y - (tgt.hipDrop || 0), 26, dt);
    D(this.hips, 'x', hb.rx + (tgt.hipX || 0), 24);
    D(this.hips, 'y', hb.ry + (tgt.hipY || 0), 24);
    D(this.hips, 'z', hb.rz + (tgt.hipZ || 0), 24);

    // 模型朝向：侧闪/后闪时身体先保持原朝向滑步（抵消 main 的瞬间转向），闪避后再转回
    const DY = HERO_ANIM.dodge;
    const targetYawOff = (state.dodge && this._dodgeInfo) ? (this._dodgeInfo.yawOff || 0) : 0;
    this._yawOff = damp(this._yawOff, targetYawOff, targetYawOff ? DY.yawHold : DY.yawRecover, dt);
    if (Math.abs(this._yawOff) < 0.0005) this._yawOff = 0;
    this.model.rotation.y = this._modelBaseRotY + this._yawOff;

    // 模型微起伏 / 落地压扁 / 闪避前向拉伸
    const bob = state.airborne ? 0 : 0.012 * runBlend * Math.abs(Math.sin(this.walkPhase)) + 0.004 * Math.sin(t * 1.6);
    this.model.position.y = damp(this.model.position.y, bob, 16, dt);
    let tSx = 1, tSy = 1, tSz = 1;
    if (landAmt > 0.001 && !state.attack && !state.dodge) {
      tSy *= 1 - LAND.squashY * landAmt;
      tSx *= 1 + LAND.squashXZ * landAmt;
      tSz *= 1 + LAND.squashXZ * landAmt;
    }
    if (dodgeEnv > 0.001) {
      tSx *= 1 + DY.stretch * 0.3 * dodgeEnv;
      tSy *= 1 - DY.stretch * 1.2 * dodgeEnv;
      tSz *= 1 + DY.stretch * dodgeEnv;
    }
    this.model.scale.y = damp(this.model.scale.y, tSy, 26, dt);
    this.model.scale.x = damp(this.model.scale.x, tSx, 26, dt);
    this.model.scale.z = damp(this.model.scale.z, tSz, 26, dt);

    // 剑与鞘的可视切换
    let swordVisible, hiltVisible;
    if (this.drawKind === 'draw') {
      const show = this.drawT > 0.16;
      swordVisible = show; hiltVisible = !show;
    } else if (this.drawKind === 'sheathe') {
      const stowed = this.drawT > 0.19;
      swordVisible = !stowed; hiltVisible = stowed;
    } else {
      swordVisible = this.armed;
      hiltVisible = !this.armed;
    }
    this.swordPivot.visible = swordVisible;
    this.sheathedHilt.visible = hiltVisible;
    this._clampSword(state.groundY);

    // 脚下圆形假阴影
    if (this.shadow && state.groundY !== undefined) {
      const airH = Math.max(0, (state.airHeight || 0));
      const sc = 1 + Math.min(airH, 3) * 0.14;
      this.shadow.position.set(this.group.position.x, state.groundY + 0.035, this.group.position.z);
      this.shadow.scale.set(sc, sc, 1);
      this.shadow.material.opacity = 0.72 * (1 - Math.min(airH, 3) * 0.2);
    }

    // 记录本帧位置/朝向，供下一帧判断闪避方向
    this._lastPos = { x: px, z: pz };
    this._lastYaw = yaw;
    this._wasDodge = !!state.dodge;
  }
}
