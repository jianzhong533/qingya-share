/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 越肩第三人称相机 + 观景/自由镜头
 * 开场环绕镜头 → 平滑跟随；鼠标/触摸转视角；滚轮视距；Shift+滚轮 FOV；
 * 地形与建筑防穿模；受击/落地轻微震屏。
 * 观景模式（V）：绕主角自由环绕（拖动旋转 / 滚轮 0.45~9m / 俯仰 -0.35~1.10rad），
 *   近距瞄准点抬到头/脸、远距回落到身位；退出后平滑 blend 回越肩跟随机位。
 * ============================================================ */

import { CAMERA_TUNING } from './config.js';
import { clamp, lerp, smoothstep, damp } from './utils.js';
import { heightAt } from './terrain.js';

export class CameraRig {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.cfg = CAMERA_TUNING;
    this.yaw = CAMERA_TUNING.intro.yaw;
    this.pitch = CAMERA_TUNING.pitch;
    this.dist = CAMERA_TUNING.dist;
    this.fov = CAMERA_TUNING.fov;
    this.mode = 'intro';
    this.time = 0;
    this.shake = 0;
    this.fovPulse = 0;
    this.blendActive = false;
    this.blendT = 0;
    this.blendDur = 1.35;
    this.blendFromFov = 57;
    this.blendFromPos = new THREE.Vector3();
    this.blendFromLook = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.lookPos = new THREE.Vector3();
    // 观景 / 自由镜头（V）状态
    this.photoYaw = 0;
    this.photoPitch = CAMERA_TUNING.photo.pitch;
    this.photoDist = CAMERA_TUNING.photo.dist;
    this.photoTargetDist = CAMERA_TUNING.photo.dist;
    this._savedFollow = { yaw: this.yaw, pitch: this.pitch, dist: this.dist };
    this._photoTarget = new THREE.Vector3();
    this._first = true;
    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._followPos = new THREE.Vector3();
    this._followLook = new THREE.Vector3();
    this._introLook = new THREE.Vector3();
    this._prevFov = -1;
    camera.fov = this.cfg.fov;
    camera.near = 0.1;
    camera.far = 270;
    camera.updateProjectionMatrix();
  }

  resetIntro() {
    this.mode = 'intro';
    this.blendActive = false;
    this._first = true;
    this.shake = 0;
    this.fovPulse = 0;
    this.yaw = this.cfg.intro.yaw;
    this.pitch = 0.14;
  }

  startFollow(playerYaw) {
    this.mode = 'follow';
    this.yaw = playerYaw;
    this.pitch = this.cfg.pitch;
    this.blendActive = true;
    this.blendT = 0;
    this.blendDur = 1.35;
    this.blendFromFov = 57;
    this.blendFromPos.copy(this.camPos);
    this.blendFromLook.copy(this.lookPos);
    this._first = false;
  }

  /**
   * 把越肩相机瞬时摆到玩家身后（传送 / 回出生点 / 初始化用）。
   * 机位高度完全由 CAMERA_TUNING（pivotHeight / pitch / dist / shoulder）推导，避免硬编码。
   */
  snapBehind(player, yaw) {
    if (typeof yaw === 'number') this.yaw = yaw;
    this.pitch = this.cfg.pitch;
    this._computeFollow(player);
    this.camPos.copy(this._followPos);
    this.lookPos.copy(this._followLook);
    this.blendActive = false;
    this._first = false;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.lookPos);
    this.camera.updateMatrixWorld();
  }

  /** 观景模式：进入（保存越肩参数；机位从当前相机位置平滑滑向环绕机位） */
  enterPhoto(player) {
    if (this.mode === 'photo') return false;
    const p = this.cfg.photo;
    this._savedFollow = { yaw: this.yaw, pitch: this.pitch, dist: this.dist };
    this.mode = 'photo';
    this.blendActive = false;
    this.shake = 0;
    this.fovPulse = 0;
    // 从当前视角方向切入，避免进场瞬间甩镜头；随后可 360° 拖动环绕
    this.photoYaw = this.yaw;
    this.photoPitch = clamp(this.pitch, p.pitchMin, p.pitchMax);
    this.photoDist = p.dist;
    this._photoTarget.set(player.x, player.y + this._photoTargetY(this.photoDist), player.z);
    this.photoTargetDist = this.camPos.distanceTo(this._photoTarget);
    return true;
  }

  /** 观景模式：退出并恢复进入前的越肩视角参数；从当前自由机位平滑 blend 回跟随相机 */
  exitPhoto(player) {
    if (this.mode !== 'photo') return false;
    const saved = this._savedFollow || {};
    this.yaw = typeof saved.yaw === 'number' ? saved.yaw : (player ? player.yaw : this.yaw);
    this.pitch = typeof saved.pitch === 'number' ? saved.pitch : this.cfg.pitch;
    this.dist = typeof saved.dist === 'number' ? saved.dist : this.cfg.dist;
    this.mode = 'follow';
    this.blendActive = true;
    this.blendT = 0;
    this.blendDur = this.cfg.photo.enterBlend;
    this.blendFromPos.copy(this.camPos);
    this.blendFromLook.copy(this.lookPos);
    this.blendFromFov = this.camera.fov;
    this._first = false;
    return true;
  }

  /** 观景瞄准点高度：视距越近越贴脸，越远越回落到身位中心 */
  _photoTargetY(dist) {
    const p = this.cfg.photo;
    const faceK = 1 - smoothstep(p.faceNear, p.faceFar, dist);
    return lerp(p.farTargetHeight, p.headHeight, faceK);
  }

  rotate(dx, dy, sensitivity) {
    if (this.mode === 'photo') {
      const p = this.cfg.photo;
      this.photoYaw -= dx * sensitivity;
      this.photoPitch = clamp(this.photoPitch + dy * sensitivity, p.pitchMin, p.pitchMax);
      if (this.photoYaw > Math.PI * 2) this.photoYaw -= Math.PI * 2;
      if (this.photoYaw < -Math.PI * 2) this.photoYaw += Math.PI * 2;
      return;
    }
    if (this.mode !== 'follow') return;
    this.yaw -= dx * sensitivity;
    this.pitch += dy * sensitivity;
    this.pitch = clamp(this.pitch, this.cfg.pitchMin, this.cfg.pitchMax);
    // 保持 yaw 在 [-π, π]，避免长时间旋转数值过大
    if (this.yaw > Math.PI * 2) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI * 2) this.yaw += Math.PI * 2;
  }

  setDistance(d) {
    if (this.mode === 'photo') {
      const p = this.cfg.photo;
      this.photoDist = clamp(d, p.distMin, p.distMax);
      return;
    }
    this.dist = clamp(d, this.cfg.distMin, this.cfg.distMax);
  }

  adjustDistance(delta) {
    if (this.mode === 'photo') {
      const p = this.cfg.photo;
      this.photoDist = clamp(this.photoDist + delta, p.distMin, p.distMax);
      return;
    }
    this.setDistance(this.dist + delta);
  }

  setFov(v) {
    this.fov = clamp(v, this.cfg.fovMin, this.cfg.fovMax);
  }

  adjustFov(delta) {
    this.setFov(this.fov + delta);
  }

  addShake(v) {
    this.shake = Math.max(this.shake, v);
  }

  pulseFov(v) {
    this.fovPulse = Math.max(this.fovPulse, v);
  }

  /** 计算跟随相机的理想位置与视线目标 */
  _computeFollow(player) {
    const cfg = this.cfg;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // 相机视线方向（水平）f = (-sinYaw, -cosYaw)，屏幕右方向 r = (cosYaw, -sinYaw)
    const fx = -sy, fz = -cy;
    const rx = cy, rz = -sy;
    const baseX = player.x;
    const baseY = player.y + cfg.pivotHeight;
    const baseZ = player.z;

    const horiz = this.dist * Math.cos(this.pitch);
    const vert = 0.36 + this.dist * Math.sin(this.pitch);
    const dx = baseX + rx * cfg.shoulder - fx * horiz;
    const dy = baseY + vert;
    const dz = baseZ + rz * cfg.shoulder - fz * horiz;
    const lx = baseX + rx * 0.28 + fx * cfg.aimAhead;
    const ly = baseY + cfg.aimUp;
    const lz = baseZ + rz * 0.28 + fz * cfg.aimAhead;

    // 防穿模：从玩家胸口向理想机位采样，遇建筑/大树/地形则拉近
    let allowed = 1;
    const steps = 12;
    for (let i = 2; i <= steps; i++) {
      const t = i / steps;
      const sx = lerp(baseX, dx, t);
      const sy2 = lerp(baseY, dy, t);
      const sz = lerp(baseZ, dz, t);
      if (this.world.cameraBlocked(sx, sz) || sy2 < heightAt(sx, sz) + 0.45) {
        allowed = Math.max(0.2, (i - 1) / steps);
        break;
      }
    }
    let cx = dx, cy2 = dy, cz = dz;
    if (allowed < 1) {
      cx = lerp(baseX, dx, allowed);
      cy2 = lerp(baseY, dy, allowed);
      cz = lerp(baseZ, dz, allowed);
    }
    const minY = heightAt(cx, cz) + 0.44;
    if (cy2 < minY) cy2 = minY;

    this._followPos.set(cx, cy2, cz);
    this._followLook.set(lx, ly, lz);
  }

  _computeIntro(time) {
    const it = this.cfg.intro;
    const a = it.yaw + Math.sin(time * 0.055) * 0.34;
    const r = it.radius + Math.sin(time * 0.09 + 0.6) * 1.2;
    const x = it.targetX + Math.sin(a) * r;
    const z = it.targetZ + Math.cos(a) * r;
    const y = it.height + Math.sin(time * 0.11) * 0.35;
    this._desiredPos.set(x, y, z);
    this._introLook.set(it.targetX, it.targetY + Math.sin(time * 0.13) * 0.2, it.targetZ);
  }

  /** 观景机位：以主角头/身为环绕中心做球坐标环绕；机位与瞄准点做阻尼，地面兜底不钻地 */
  _computePhoto(player, dt) {
    const p = this.cfg.photo;
    this._photoTarget.set(player.x, player.y + this._photoTargetY(this.photoDist), player.z);

    const cp = Math.cos(this.photoPitch);
    const dx = this._photoTarget.x + Math.sin(this.photoYaw) * cp * this.photoDist;
    const dy = this._photoTarget.y + Math.sin(this.photoPitch) * this.photoDist;
    const dz = this._photoTarget.z + Math.cos(this.photoYaw) * cp * this.photoDist;
    this._desiredPos.set(dx, dy, dz);
    // 低机位时地面兜底（允许贴地仰拍，但不钻入地形/水面）
    const floorDesired = heightAt(dx, dz) + p.groundClearance;
    if (this._desiredPos.y < floorDesired) this._desiredPos.y = floorDesired;

    const kp = 1 - Math.exp(-p.followLambda * dt);
    const kl = 1 - Math.exp(-p.targetLambda * dt);
    this.camPos.lerp(this._desiredPos, kp);
    this.lookPos.lerp(this._photoTarget, kl);
    // 阻尼途中再次兜底，避免穿地
    const minY = heightAt(this.camPos.x, this.camPos.z) + p.groundClearance * 0.8;
    if (this.camPos.y < minY) this.camPos.y = minY;
    this.photoTargetDist = this.camPos.distanceTo(this._photoTarget);
  }

  update(dt, time, player) {
    this.time = time;
    const cam = this.camera;
    let targetFov;

    if (this.mode === 'intro') {
      this._computeIntro(time);
      if (this._first) {
        this.camPos.copy(this._desiredPos);
        this.lookPos.copy(this._introLook);
        this._first = false;
      } else {
        const k = 1 - Math.exp(-5 * dt);
        this.camPos.lerp(this._desiredPos, k);
        this.lookPos.lerp(this._introLook, k);
      }
      cam.position.copy(this.camPos);
      targetFov = 57;
      cam.lookAt(this.lookPos);
    } else if (this.mode === 'photo') {
      // 观景模式：不计算跟随/不覆盖自由机位，只由自由环绕状态驱动
      this._computePhoto(player, dt);
      cam.position.copy(this.camPos);
      cam.lookAt(this.lookPos);
      targetFov = this.fov;
    } else {
      this._computeFollow(player);
      let usePos = this._followPos;
      let useLook = this._followLook;
      if (this.blendActive) {
        this.blendT += dt;
        const u = clamp(this.blendT / this.blendDur);
        const e = smoothstep(0, 1, u);
        this.camPos.lerpVectors(this.blendFromPos, this._followPos, e);
        this.lookPos.lerpVectors(this.blendFromLook, this._followLook, e);
        cam.position.copy(this.camPos);
        cam.lookAt(this.lookPos);
        targetFov = lerp(this.blendFromFov, this.fov, e);
        if (u >= 1) this.blendActive = false;
      } else {
        const kp = 1 - Math.exp(-this.cfg.followLambda * dt);
        const kl = 1 - Math.exp(-this.cfg.targetLambda * dt);
        this.camPos.lerp(usePos, kp);
        this.lookPos.lerp(useLook, kl);
        // 再次做地形兜底，防止阻尼途中钻地
        const minY = heightAt(this.camPos.x, this.camPos.z) + 0.38;
        if (this.camPos.y < minY) this.camPos.y = minY;
        cam.position.copy(this.camPos);
        cam.lookAt(this.lookPos);
        targetFov = this.fov;
      }
    }

    // FOV 脉冲（闪避/轻功的轻微拉伸感）
    this.fovPulse = damp(this.fovPulse, 0, 6, dt);
    const finalFov = clamp(targetFov + this.fovPulse, 40, 95);
    if (Math.abs(finalFov - this._prevFov) > 0.01) {
      cam.fov = finalFov;
      cam.updateProjectionMatrix();
      this._prevFov = finalFov;
    }

    // 震屏（观景模式保持画面稳定，不加震屏）
    if (this.mode !== 'photo' && this.shake > 0.001) {
      const s = this.shake * 0.085;
      cam.position.x += Math.sin(time * 73.0) * s;
      cam.position.y += Math.sin(time * 91.3 + 1.1) * s * 0.7;
      cam.position.z += Math.sin(time * 61.7 + 2.3) * s * 0.55;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    cam.updateMatrixWorld();
  }

  get yawDeg() { return this.yaw * 180 / Math.PI; }
}
