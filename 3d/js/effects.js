/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 战斗与脚步特效
 * 剑光拖尾（砍弧光 / 刺枪芒）、尘土、命中火花、落地尘。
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
    this._buildTrails();
    this._buildDust();
    this._buildSparks();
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

  update(dt) {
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
  }
}
