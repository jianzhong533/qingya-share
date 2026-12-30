/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 战斗与脚步特效
 * 剑光拖尾（砍弧光 / 刺枪芒）、尘土、命中火花、落地尘。
 * M70：场景打坐吐纳（青金/淡绿光点汇入上升 + 柔光晕 + 地面光环）与破境（扩散光环 + 光点迸发）。
 *      全部在构造时预分配 geometry/material，运行期只改 buffer / opacity / transform，不逐帧新建。
 * ============================================================ */

import { clamp, lerp, TAU, makeRng } from './utils.js';

export class Effects {
  constructor(scene, tex) {
    this.scene = scene;
    this.tex = tex;
    this.rng = makeRng('fx');
    this.chopT = -1;
    this.thrustT = -1;
    this.chopDur = 0.24;
    this.thrustDur = 0.17;
    this.shake = 0;
    this.t = 0;                    // 全局特效时钟（光晕呼吸/光环旋转）
    this._buildTrails();
    this._buildDust();
    this._buildSparks();
    this._buildMeditation();
  }

  _buildTrails() {
    // 砍：扇形弧光
    const chopGroup = new THREE.Group();
    chopGroup.visible = false;
    chopGroup.renderOrder = 4;
    this.scene.add(chopGroup);
    this.chopGroup = chopGroup;
    {
      const a0 = -1.22, a1 = 1.22;
      const segs = 28;
      const rIn = 0.55, rOut = 2.72;
      const pos = [], uvs = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = lerp(a0, a1, t);
        const sa = Math.sin(a), ca = Math.cos(a);
        pos.push(sa * rIn, 0, -ca * rIn, sa * rOut, 0, -ca * rOut);
        uvs.push(t, 0, t, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.MeshBasicMaterial({
        map: this.tex.trailChop, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = 1.22;
      mesh.rotation.z = 0.24;
      mesh.renderOrder = 4;
      chopGroup.add(mesh);
      this.chopMesh = mesh;
      this.chopMat = m;
    }

    // 刺：前向枪芒
    const thrustGroup = new THREE.Group();
    thrustGroup.visible = false;
    this.scene.add(thrustGroup);
    this.thrustGroup = thrustGroup;
    {
      const pos = [], uvs = [], idx = [];
      const w = 0.42, z0 = -0.5, z1 = -3.7, y = 1.26;
      pos.push(-w, y, z0, w, y, z0, -w, y, z1, w, y, z1);
      uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
      idx.push(0, 2, 1, 1, 2, 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.MeshBasicMaterial({
        map: this.tex.trailThrust, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = 4;
      thrustGroup.add(mesh);
      // 一柄竖向的细长枪芒，增加侧视可见度
      const g2 = new THREE.PlaneGeometry(0.34, 2.5);
      const m2 = m.clone();
      const mesh2 = new THREE.Mesh(g2, m2);
      mesh2.position.set(0, 1.32, -2.05);
      mesh2.rotation.y = Math.PI / 2;
      mesh2.renderOrder = 4;
      thrustGroup.add(mesh2);
      this.thrustMesh = mesh;
      this.thrustMat = m;
      this.thrustMesh2 = mesh2;
      this.thrustMat2 = m2;
    }
  }

  _buildDust() {
    this.dustPool = [];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex.softDot, color: 0xe9ddc2, transparent: true, opacity: 0,
        depthWrite: false, toneMapped: false
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.renderOrder = 3;
      this.scene.add(sp);
      this.dustPool.push({ sprite: sp, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, baseScale: 0.6, baseOpacity: 0.4 });
    }
  }

  _buildSparks() {
    const N = 48;
    this.sparkN = N;
    this.sparkPos = new Float32Array(N * 3);
    this.sparkCol = new Float32Array(N * 3);
    this.sparkMeta = [];
    for (let i = 0; i < N; i++) {
      this.sparkPos[i * 3 + 1] = -999;
      this.sparkMeta.push({ life: 0, maxLife: 0.3, vx: 0, vy: 0, vz: 0 });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    const m = new THREE.PointsMaterial({
      map: this.tex.softDot, size: 0.32, transparent: true, opacity: 0.95,
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, toneMapped: false
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    this.scene.add(pts);
    this.sparkPoints = pts;
    this.sparkCursor = 0;
  }

  playChop(x, y, z, yaw) {
    this.chopT = 0;
    this.chopGroup.position.set(x, y, z);
    this.chopGroup.rotation.y = yaw;
    this.chopGroup.visible = true;
    this.chopMat.opacity = 0.95;
    this.shake = Math.max(this.shake, 0.08);
  }

  playThrust(x, y, z, yaw) {
    this.thrustT = 0;
    this.thrustGroup.position.set(x, y, z);
    this.thrustGroup.rotation.y = yaw;
    this.thrustGroup.visible = true;
    this.thrustMat.opacity = 0.95;
    this.thrustMat2.opacity = 0.9;
    this.shake = Math.max(this.shake, 0.07);
  }

  playTrail(move, x, y, z, yaw) {
    if (move === 'thrust') this.playThrust(x, y, z, yaw);
    else this.playChop(x, y, z, yaw);
  }

  /** 尘土爆发（落地、起跳、闪避、命中） */
  burstDust(x, y, z, count = 6, power = 1, color = 0xe9ddc2) {
    let used = 0;
    for (const p of this.dustPool) {
      if (p.life > 0) continue;
      const a = this.rng.range(0, TAU);
      const sp = this.rng.range(0.5, 1.7) * power;
      p.life = p.maxLife = this.rng.range(0.38, 0.72);
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = this.rng.range(0.3, 1.1) * power;
      p.baseScale = this.rng.range(0.38, 0.85) * power;
      p.baseOpacity = this.rng.range(0.24, 0.46);
      p.sprite.position.set(x + Math.cos(a) * 0.18, y + 0.12, z + Math.sin(a) * 0.18);
      p.sprite.material.color.set(color);
      p.sprite.material.opacity = p.baseOpacity;
      p.sprite.scale.setScalar(p.baseScale);
      p.sprite.visible = true;
      if (++used >= count) break;
    }
  }

  /** 命中火花（向挥砍方向飞溅） */
  burstSparks(x, y, z, dirX, dirZ, count = 14, power = 1) {
    for (let n = 0; n < count; n++) {
      const i = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkN;
      const m = this.sparkMeta[i];
      const a = this.rng.range(-1.1, 1.1) + Math.atan2(dirX, dirZ);
      const sp = this.rng.range(2.0, 6.0) * power;
      m.life = m.maxLife = this.rng.range(0.18, 0.42);
      m.vx = Math.sin(a) * sp;
      m.vz = Math.cos(a) * sp;
      m.vy = this.rng.range(1.0, 3.6);
      const idx = i * 3;
      this.sparkPos[idx] = x + this.rng.range(-0.15, 0.15);
      this.sparkPos[idx + 1] = y + this.rng.range(-0.18, 0.18);
      this.sparkPos[idx + 2] = z + this.rng.range(-0.15, 0.15);
      const warm = this.rng() > 0.35;
      if (warm) { this.sparkCol[idx] = 1.0; this.sparkCol[idx + 1] = 0.82; this.sparkCol[idx + 2] = 0.46; }
      else { this.sparkCol[idx] = 0.72; this.sparkCol[idx + 1] = 0.96; this.sparkCol[idx + 2] = 1.0; }
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    this.sparkPoints.geometry.attributes.color.needsUpdate = true;
  }

  /* ---------------- M70 · 打坐吐纳 / 破境（预分配） ---------------- */
  _buildMeditation() {
    // 1) 吐纳光点 + 破境光点共用一池：Points + 预分配 position/color 缓冲
    const N = 44;
    this.meditN = N;
    this.meditPos = new Float32Array(N * 3);
    this.meditCol = new Float32Array(N * 3);
    this.meditMeta = [];
    for (let i = 0; i < N; i++) {
      this.meditPos[i * 3 + 1] = -999;
      this.meditMeta.push({
        life: 0, maxLife: 1.8, age: 0,
        mode: 0, // 0=吐纳汇入 1=破境迸发
        ang0: 0, angVel: 0, rad0: 2, rad1: 0.4, h0: 0.2, h1: 1.6,
        r: 0.7, g: 0.95, b: 0.85, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0
      });
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.meditPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.meditCol, 3));
    const pm = new THREE.PointsMaterial({
      map: this.tex.softDot, size: 0.34, transparent: true, opacity: 0.96,
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, toneMapped: false
    });
    const pts = new THREE.Points(pg, pm);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    pts.visible = false;
    this.scene.add(pts);
    this.meditPoints = pts;
    this.meditCursor = 0;
    this.meditAlive = 0;

    // 2) 柔和光晕（角色周身）
    const haloMat = new THREE.SpriteMaterial({
      map: this.tex.glow, color: 0xa9f0d6, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(3.6, 2.8, 1);
    halo.renderOrder = 4;
    halo.visible = false;
    this.scene.add(halo);
    this.meditHalo = halo;

    // 3) 地面光环（缓慢旋转 + 呼吸）
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9fe8d0, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 1.02, 40, 1, 0, TAU), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 3;
    ring.visible = false;
    this.scene.add(ring);
    this.meditRing = ring;

    // 4) 破境扩散光环（金 → 青，一圈荡开）
    const btMat = new THREE.MeshBasicMaterial({
      color: 0xffe6b0, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    const btRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.72, 48), btMat);
    btRing.rotation.x = -Math.PI / 2;
    btRing.renderOrder = 6;
    btRing.visible = false;
    this.scene.add(btRing);
    this.btRing = btRing;

    this.medit = { active: false, x: 0, y: 0, z: 0, spawnAcc: 0, fade: 0, haloPulse: 0 };
    this.bt = { t: -1, dur: 1.05, x: 0, y: 0, z: 0 };
  }

  /** 从池里取一个粒子并初始化（不新建对象） */
  _spawnMeditParticle(mode = 'medit') {
    const m = this.medit;
    const rng = this.rng;
    const i = this.meditCursor;
    this.meditCursor = (this.meditCursor + 1) % this.meditN;
    const p = this.meditMeta[i];
    p.age = 0;
    p.x = 0; p.y = 0; p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0;
    if (mode === 'burst') {
      const a = rng.range(0, TAU);
      const sp = rng.range(1.9, 4.8);
      p.mode = 1;
      p.maxLife = rng.range(0.75, 1.45);
      p.x = m.x + Math.cos(a) * rng.range(0.1, 0.45);
      p.y = m.y + rng.range(0.25, 1.55);
      p.z = m.z + Math.sin(a) * rng.range(0.1, 0.45);
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = rng.range(0.7, 2.8);
      if (rng() < 0.58) { p.r = 1.0; p.g = 0.88; p.b = 0.56; }   // 金
      else { p.r = 0.72; p.g = 0.98; p.b = 0.9; }                // 青
    } else {
      const a = rng.range(0, TAU);
      p.mode = 0;
      p.maxLife = rng.range(1.5, 2.7);
      p.ang0 = a;
      p.angVel = rng.range(0.9, 2.2) * (rng() < 0.5 ? 1 : -1) * 0.55;
      p.rad0 = rng.range(1.45, 2.5);
      p.rad1 = rng.range(0.28, 0.6);
      p.h0 = rng.range(0.12, 0.95);
      p.h1 = p.h0 + rng.range(0.75, 1.7);
      const w = rng();
      if (w < 0.45) { p.r = 0.62; p.g = 0.96; p.b = 0.86; }      // 淡青
      else if (w < 0.8) { p.r = 0.98; p.g = 0.88; p.b = 0.58; }  // 青金
      else { p.r = 0.72; p.g = 1.0; p.b = 0.78; }                // 淡绿
    }
    p.life = p.maxLife;
    return p;
  }

  /**
   * 打坐吐纳开关。active=true 时以 (x, y, z) 为角色脚底位置持续生成汇入光点 + 柔光晕 + 地面光环；
   * active=false 时停止生成，已有光点自然飞完、光晕淡出。
   */
  setMeditation(active, opts = {}) {
    const m = this.medit;
    if (active) {
      if (typeof opts.x === 'number') m.x = opts.x;
      if (typeof opts.y === 'number') m.y = opts.y;
      if (typeof opts.z === 'number') m.z = opts.z;
      m.active = true;
      m.spawnAcc = 0;
      m.fade = 1;
      this.meditPoints.visible = true;
      this.meditHalo.visible = true;
      this.meditRing.visible = true;
    } else if (m.active) {
      m.active = false;            // 不立刻清空：让粒子/光晕收尾淡出
    }
    return m.active;
  }

  /** 破境：一圈金→青的扩散光环 + 金色/青色光点向四周迸发 + 光晕闪亮 */
  burstBreakthrough(x, y, z) {
    const bt = this.bt;
    bt.t = 0;
    bt.x = x; bt.y = y; bt.z = z;
    this.btRing.position.set(x, y + 0.09, z);
    this.btRing.visible = true;
    this.medit.haloPulse = 1;
    for (let n = 0; n < 26; n++) this._spawnMeditParticle('burst');
  }

  /** 供 HUD/自检读取的轻量状态 */
  meditationState() {
    const m = this.medit;
    return {
      active: !!m.active,
      particles: this.meditAlive || 0,
      halo: !!(this.meditHalo && this.meditHalo.visible),
      ring: !!(this.meditRing && this.meditRing.visible),
      breakthrough: !!(this.bt && this.bt.t >= 0),
      breakthroughRing: !!(this.btRing && this.btRing.visible)
    };
  }

  _updateMeditation(dt) {
    const m = this.medit;
    const N = this.meditN;
    // 打坐中：按 13 个/秒 从池里取粒子（池满即复用最老的）
    if (m.active) {
      m.spawnAcc += dt * 13;
      let guard = 0;
      while (m.spawnAcc >= 1 && guard++ < 6) {
        m.spawnAcc -= 1;
        this._spawnMeditParticle('medit');
      }
    } else if (m.fade > 0) {
      m.fade = Math.max(0, m.fade - dt * 1.3);
    }
    // 粒子推进
    let dirty = false;
    let alive = 0;
    for (let i = 0; i < N; i++) {
      const p = this.meditMeta[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.age += dt;
      const idx = i * 3;
      if (p.life <= 0) {
        this.meditPos[idx + 1] = -999;
        this.meditCol[idx] = this.meditCol[idx + 1] = this.meditCol[idx + 2] = 0;
        dirty = true;
        continue;
      }
      alive++;
      let env;
      if (p.mode === 1) {
        // 破境迸发：向外 + 渐缓 + 微上浮
        p.vy -= 1.6 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vx *= (1 - 1.1 * dt); p.vz *= (1 - 1.1 * dt);
        const u = 1 - p.life / p.maxLife;
        env = Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.04)) * (1 - u * 0.3);
        this.meditPos[idx] = p.x;
        this.meditPos[idx + 1] = p.y;
        this.meditPos[idx + 2] = p.z;
      } else {
        // 吐纳：四周汇入 + 螺旋上升（先快后缓）
        const u = 1 - p.life / p.maxLife;
        const eased = 1 - Math.pow(1 - u, 2.2);
        const rad = p.rad0 + (p.rad1 - p.rad0) * eased;
        const ang = p.ang0 + p.angVel * p.age;
        const h = p.h0 + (p.h1 - p.h0) * u;
        this.meditPos[idx] = m.x + Math.cos(ang) * rad;
        this.meditPos[idx + 1] = m.y + h;
        this.meditPos[idx + 2] = m.z + Math.sin(ang) * rad;
        env = Math.sin(Math.PI * Math.min(1, u * 0.98 + 0.02)) * (m.active ? 1 : m.fade);
        env *= 0.35 + 0.65 * (1 - eased * 0.35);
      }
      this.meditCol[idx] = p.r * env;
      this.meditCol[idx + 1] = p.g * env;
      this.meditCol[idx + 2] = p.b * env;
      dirty = true;
    }
    this.meditAlive = alive;
    if (dirty) {
      const geo = this.meditPoints.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
    this.meditPoints.visible = alive > 0 || m.active;

    // 柔光晕 + 地面光环（呼吸脉动）；破境时闪亮一下
    if (m.haloPulse > 0) m.haloPulse = Math.max(0, m.haloPulse - dt * 1.4);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 1.9);
    const glowOn = m.active || m.fade > 0 || m.haloPulse > 0;
    if (glowOn) {
      const base = m.active ? (0.42 + 0.16 * pulse) : m.fade * 0.5;
      const h = Math.max(base, m.haloPulse * 0.85);
      this.meditHalo.visible = true;
      this.meditHalo.position.set(m.x, m.y + 1.05, m.z);
      this.meditHalo.material.opacity = h;
      const sc = 3.5 + 0.35 * pulse + m.haloPulse * 1.9;
      this.meditHalo.scale.set(sc, sc * 0.8, 1);
      this.meditHalo.material.color.setRGB(
        lerp(0.66, 1.0, m.haloPulse), lerp(0.94, 0.89, m.haloPulse), lerp(0.84, 0.64, m.haloPulse)
      );
    } else if (this.meditHalo.visible) {
      this.meditHalo.visible = false;
      this.meditHalo.material.opacity = 0;
    }
    if (m.active || m.fade > 0) {
      const k = m.active ? 1 : m.fade;
      this.meditRing.visible = true;
      this.meditRing.position.set(m.x, m.y + 0.06, m.z);
      this.meditRing.rotation.z = this.t * 0.35;
      this.meditRing.material.opacity = (0.15 + 0.1 * pulse) * k;
      const rs = 1 + 0.06 * pulse;
      this.meditRing.scale.set(rs, rs, 1);
    } else if (this.meditRing.visible) {
      this.meditRing.visible = false;
      this.meditRing.material.opacity = 0;
    }

    // 破境扩散光环：金→青，一圈荡开后消失
    const bt = this.bt;
    if (bt.t >= 0) {
      bt.t += dt;
      const u = bt.t / bt.dur;
      if (u >= 1) {
        bt.t = -1;
        this.btRing.visible = false;
        this.btRing.material.opacity = 0;
      } else {
        const e = 1 - Math.pow(1 - u, 2.0);
        const sc = 1 + e * 6.4;
        this.btRing.visible = true;
        this.btRing.position.set(bt.x, bt.y + 0.09, bt.z);
        this.btRing.scale.set(sc, sc, 1);
        this.btRing.material.opacity = Math.pow(1 - u, 1.35) * 0.95;
        this.btRing.material.color.setRGB(1.0, 0.9 - 0.1 * u, 0.66 + 0.18 * u);
      }
    }
  }

  update(dt) {
    this.t += dt;
    // 剑光
    if (this.chopT >= 0) {
      this.chopT += dt;
      const p = clamp(this.chopT / this.chopDur);
      if (p >= 1) {
        this.chopT = -1;
        this.chopGroup.visible = false;
      } else {
        const env = Math.sin(Math.PI * Math.pow(p, 0.8));
        this.chopMat.opacity = 0.95 * env;
        this.chopMesh.rotation.y = lerp(0.3, -0.32, p);
        this.chopMesh.scale.setScalar(0.9 + 0.2 * p);
      }
    }
    if (this.thrustT >= 0) {
      this.thrustT += dt;
      const p = clamp(this.thrustT / this.thrustDur);
      if (p >= 1) {
        this.thrustT = -1;
        this.thrustGroup.visible = false;
      } else {
        const env = Math.sin(Math.PI * Math.pow(p, 0.65));
        this.thrustMat.opacity = 0.95 * env;
        this.thrustMat2.opacity = 0.85 * env;
        this.thrustMesh.position.z = lerp(0.28, -0.45, p);
        this.thrustMesh2.position.z = -2.05 + lerp(-0.3, 0.35, p);
        this.thrustMesh2.scale.x = lerp(0.65, 1.2, p);
      }
    }
    // 尘土
    for (const p of this.dustPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        p.sprite.material.opacity = 0;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt * (1 - k * 0.7);
      p.sprite.position.z += p.vz * dt;
      p.vy -= 0.7 * dt;
      const sc = p.baseScale * (0.7 + k * 1.5);
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = p.baseOpacity * Math.pow(1 - k, 1.3);
    }
    // 火花
    let sparkDirty = false;
    for (let i = 0; i < this.sparkN; i++) {
      const m = this.sparkMeta[i];
      if (m.life <= 0) continue;
      m.life -= dt;
      const idx = i * 3;
      if (m.life <= 0) {
        this.sparkPos[idx + 1] = -999;
        sparkDirty = true;
        continue;
      }
      m.vy -= 9.5 * dt;
      this.sparkPos[idx] += m.vx * dt;
      this.sparkPos[idx + 1] += m.vy * dt;
      this.sparkPos[idx + 2] += m.vz * dt;
      sparkDirty = true;
    }
    if (sparkDirty) this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 1.9);
    this._updateMeditation(dt);
  }
}
