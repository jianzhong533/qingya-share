/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 输入：PC 键鼠优先 + 触屏降级
 * PC：WASD / 鼠标视角（按住拖或指针锁定）/ 滚轮视距 / Shift+滚轮 FOV /
 *     左键出招 / Tab 握剑 / Space 轻功 / Shift×2 或 C 闪避 / F 搭话·细看 /
 *     V 观景（Esc 或 V 退出）/ G 切换观感（写实武侠 ⇄ 国漫年番风）/ H 帮助 / L 锁定鼠标 / R 回出生点 / F3 调试
 * 观景模式：鼠标拖动环绕 / 滚轮 0.45~9m / Shift+滚轮 FOV / 单击不锁定不出招
 * 触屏（需显式 ?touch=1 开启；默认关闭）：左下摇杆 / 右半屏滑动 / 双指开合 / 动作键
 * ============================================================ */

import { CAMERA_TUNING } from './config.js';

export class Controls {
  constructor({ canvas, rig, joystickZone, joystickKnob, buttons, onAction }) {
    this.canvas = canvas;
    this.rig = rig;
    this.joyZone = joystickZone;
    this.joyKnob = joystickKnob;
    this.buttons = buttons || {};
    this.onAction = onAction || (() => {});
    this.enabled = false;
    this.touch = detectTouch();
    this.keys = Object.create(null);
    this.axisX = 0;
    this.axisY = 0;
    this.runHeld = false;
    this.joyX = 0;
    this.joyY = 0;
    this.joyMag = 0;
    this.joyPointer = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyMax = 46;
    this.lookPointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.locked = false;
    this.lockFailed = false;
    this.photo = false;       // 观景模式：拖动环绕/滚轮缩放，不触发锁定/出招/移动
    this.uiBlocked = false;   // 对话等界面打开：鼠标留给 UI，不锁定不出招不转视角
    this.lastShiftTap = -9999;
    this._shiftDownAt = 0;
    this.lockElement = null;

    this._bindKeyboard();
    this._bindMouseLook();
    this._bindWheel();
    this._bindTouchLook();
    this._bindJoystick();
    this._bindButtons();
    this._bindPointerLock();
    this._bindBlur();
  }

  setEnabled(v) {
    this.enabled = !!v;
    if (!v) this._clearHeld();
  }

  /** 观景模式开关：进入时清空所有按键/拖动/摇杆状态，避免定身前的输入残留 */
  setPhoto(active) {
    this.photo = !!active;
    if (this.photo) this._clearHeld();
  }

  /** 界面阻塞（对话/帮助等）：鼠标交给 UI，不锁定鼠标、不转视角、不出招 */
  setUiBlocked(v) {
    this.uiBlocked = !!v;
    if (this.uiBlocked) this._clearHeld();
  }

  _clearHeld() {
    this.keys = Object.create(null);
    this.runHeld = false;
    this._shiftDownAt = 0;
    this.axisX = 0;
    this.axisY = 0;
    this.drag = null;
    this.pinch = null;
    this.lookPointers.clear();
    if (this.joyPointer !== null) this._resetJoystick();
  }

  getMove() {
    let x = this.axisX + this.joyX;
    let y = this.axisY + this.joyY;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    const mag = Math.min(1, l);
    return { x, y, mag, run: this.runHeld || this.joyMag > 0.82 };
  }

  /* ---------------- 键盘 ---------------- */
  _bindKeyboard() {
    this._onKeyDown = (e) => {
      if (isTypingTarget(e.target)) return;
      const code = e.code;
      // 调试/帮助等全局键在禁用时也放行由 main 处理，这里只处理启用时
      if (code === 'KeyH') { if (!e.repeat) this.onAction('help'); return; }
      if (code === 'F3') { e.preventDefault(); if (!e.repeat) this.onAction('debug'); return; }
      // G 切换观感：写实武侠 ⇄ 国漫年番风（全局键：开场/观景/对话/帮助中均可切；不占 V/F/H/R/L/Tab/数字）
      if (code === 'KeyG') { if (!e.repeat) { e.preventDefault(); this.onAction('look'); } return; }
      // P 人物卷：全局键（对话中由 main 拦下不开；观景中由 main 决定先退观景再开；开场中无效）
      if (code === 'KeyP') { if (!e.repeat) { e.preventDefault(); this.onAction('persona'); } return; }
      if (!this.enabled) return;
      // 对话/帮助/人物卷等界面打开时，鼠标键盘交给 UI：不移动、不出招、不闪避、不交互、不切剑、不重置
      // （P 已在上面放行用于合上人物卷；Esc 由 main 的 keydown 处理；H/F3/G 也已在上方放行）
      // 例外：V 交给 main 处理——对话中会提示「先结束对话」，人物卷中会先合上卷再进观景。
      if (this.uiBlocked) {
        if (code === 'KeyV' && !e.repeat) this.onAction('photo');
        return;
      }
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
      if (e.repeat) return;
      // 观景模式：只响应 V / FOV 键；移动、出招、闪避、交互、重置、锁定一律忽略
      if (this.photo) {
        switch (code) {
          case 'KeyV': this.onAction('photo'); break;
          case 'BracketLeft': this.rig.adjustFov(-2); this.onAction('view'); break;
          case 'BracketRight': this.rig.adjustFov(2); this.onAction('view'); break;
          default: break;
        }
        return;
      }
      switch (code) {
        case 'KeyW': case 'ArrowUp': this.keys.forward = true; break;
        case 'KeyS': case 'ArrowDown': this.keys.back = true; break;
        case 'KeyA': case 'ArrowLeft': this.keys.left = true; break;
        case 'KeyD': case 'ArrowRight': this.keys.right = true; break;
        case 'ShiftLeft': case 'ShiftRight': {
          // 永劫式：按住＝疾跑，轻点（松开时按住 ≤0.2s）＝闪避
          this.keys.shift = true;
          this._shiftDownAt = performance.now();
          break;
        }
        case 'Space': this.onAction('qinggong'); break;
        case 'Tab': this.onAction('sword'); break;
        case 'KeyF': this.onAction('interact'); break;
        case 'KeyC': this.onAction('dodge'); break;
        case 'KeyV': this.onAction('photo'); break;
        case 'KeyR': this.onAction('reset'); break;
        case 'KeyL': this.requestPointerLock(); break;
        case 'BracketLeft': this.rig.adjustFov(-2); this.onAction('view'); break;
        case 'BracketRight': this.rig.adjustFov(2); this.onAction('view'); break;
        default: break;
      }
      this._syncAxes();
    };
    this._onKeyUp = (e) => {
      const code = e.code;
      switch (code) {
        case 'KeyW': case 'ArrowUp': this.keys.forward = false; break;
        case 'KeyS': case 'ArrowDown': this.keys.back = false; break;
        case 'KeyA': case 'ArrowLeft': this.keys.left = false; break;
        case 'KeyD': case 'ArrowRight': this.keys.right = false; break;
        case 'ShiftLeft': case 'ShiftRight': {
          this.keys.shift = false;
          const t0 = this._shiftDownAt || 0;
          this._shiftDownAt = 0;
          if (t0 && performance.now() - t0 <= 200) this.onAction('dodge');
          break;
        }
        default: break;
      }
      this._syncAxes();
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _syncAxes() {
    let x = 0, y = 0;
    if (this.keys.right) x += 1;
    if (this.keys.left) x -= 1;
    if (this.keys.forward) y += 1;
    if (this.keys.back) y -= 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.axisX = x;
    this.axisY = y;
    this.runHeld = !!this.keys.shift;
  }

  /* ---------------- 鼠标视角 + 左键出招 ---------------- */
  _bindMouseLook() {
    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch') return; // 触屏由专用处理器
      if (e.button !== 0) return;
      if (!this.enabled || this.uiBlocked) return; // 对话/帮助/暂停时不拖动、不转视角
      if (document.pointerLockElement === this.canvas) return;
      this.drag = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        startX: e.clientX, startY: e.clientY,
        moved: 0, t: performance.now(), button: e.button
      };
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      e.preventDefault();
    };
    this._onPointerMove = (e) => {
      if (e.pointerType === 'touch') return;
      if (!this.drag || e.pointerId !== this.drag.id) return;
      if (!this.enabled || this.uiBlocked) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      const sens = this.photo ? CAMERA_TUNING.photo.mouseSensitivity : CAMERA_TUNING.mouseSensitivity;
      if (this.drag.moved > 2) this.rig.rotate(dx, dy, sens);
    };
    this._onPointerUp = (e) => {
      if (e.pointerType === 'touch') return;
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag;
      this.drag = null;
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (!this.enabled) return;
      // 观景模式 / 对话打开时：单击画面既不锁定鼠标也不出招（观景拖动已由 pointermove 处理）
      if (this.photo || this.uiBlocked) return;
      const dt = performance.now() - d.t;
      if (d.moved < 6 && dt < 420 && e.button === 0 && document.pointerLockElement !== this.canvas) {
        // 把鼠标当视角中心：点一下画面即锁定（隐藏指针、移动鼠标转视角、左键出招）；
        // 若浏览器不支持/被拒，则回退为点击出招，按住拖动仍可转视角。
        if (!this.lockFailed && this.canvas.requestPointerLock) this.requestPointerLock();
        else this.onAction('attack');
      }
    };
    this._onPointerCancel = (e) => {
      if (this.drag && e.pointerId === this.drag.id) this.drag = null;
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerCancel);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // 指针锁定状态下用 mousemove / mousedown
    this._onMouseMove = (e) => {
      if (!this.locked || !this.enabled || this.photo || this.uiBlocked) return;
      this.rig.rotate(e.movementX || 0, e.movementY || 0, CAMERA_TUNING.mouseSensitivity);
    };
    this._onMouseDown = (e) => {
      if (!this.locked || !this.enabled || this.photo || this.uiBlocked) return;
      if (e.button === 0) { e.preventDefault(); this.onAction('attack'); }
    };
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('mousedown', this._onMouseDown);
  }

  _bindPointerLock() {
    this._onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) { this.lockFailed = false; this.drag = null; }
      this.onAction('lock', this.locked);
      if (this.locked && this.lockElement) {
        // HUD 文案由 main 更新
      }
    };
    document.addEventListener('pointerlockchange', this._onLockChange);
    document.addEventListener('pointerlockerror', () => {
      this.lockFailed = true;
      this.onAction('lockerror');
    });
  }

  requestPointerLock() {
    // 观景模式 / 对话打开 / 未启用时都不抢鼠标
    if (!this.enabled || this.photo || this.uiBlocked) return;
    try {
      const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => this.onAction('lockerror'));
    } catch (_) {
      this.onAction('lockerror');
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) { /* ignore */ }
    }
  }

  /* ---------------- 滚轮：视距 / FOV ---------------- */
  _bindWheel() {
    this._onWheel = (e) => {
      if (!this.enabled) return;
      if (this.uiBlocked) return;
      if (e.target && e.target.closest && e.target.closest('.hud-panel, .touch-controls, .overlay, .photo-pill')) return;
      e.preventDefault();
      if (e.shiftKey) {
        this.rig.adjustFov(e.deltaY * 0.02);
        this.onAction('view');
      } else {
        // 观景模式：滚轮 0.45~9m（可推近看脸）；普通模式：3.6~7.0m
        const step = this.photo ? CAMERA_TUNING.photo.wheelScale : 0.0018;
        this.rig.adjustDistance(e.deltaY * step);
        this.onAction('view');
      }
    };
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  /* ---------------- 触屏视角 + 双指捏合 ---------------- */
  _bindTouchLook() {
    const onCanvasPointer = (e) => {
      if (e.pointerType !== 'touch') return;
      if (!this.enabled || this.uiBlocked) return;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.lookPointers.size === 1) {
        this.pinch = null;
      } else if (this.lookPointers.size === 2) {
        const pts = [...this.lookPointers.values()];
        this.pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
      }
      e.preventDefault();
    };
    const onCanvasMove = (e) => {
      if (e.pointerType !== 'touch') return;
      if (!this.enabled || this.uiBlocked) return;
      if (!this.lookPointers.has(e.pointerId)) return;
      const prev = this.lookPointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.lookPointers.size >= 2) {
        const pts = [...this.lookPointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        // 双指张开 = 拉近，捏合 = 拉远（观景模式缩放范围更大）
        if (this.pinch) {
          const k = this.photo ? CAMERA_TUNING.photo.pinchScale : 0.011;
          this.rig.adjustDistance(-(dist - this.pinch.dist) * k);
        }
        this.pinch = { dist };
      } else {
        const sens = this.photo ? CAMERA_TUNING.photo.touchSensitivity : CAMERA_TUNING.touchSensitivity;
        this.rig.rotate(dx, dy, sens);
      }
    };
    const onCanvasEnd = (e) => {
      if (e.pointerType !== 'touch') return;
      this.lookPointers.delete(e.pointerId);
      if (this.lookPointers.size < 2) this.pinch = null;
    };
    this.canvas.addEventListener('pointerdown', onCanvasPointer);
    this.canvas.addEventListener('pointermove', onCanvasMove);
    this.canvas.addEventListener('pointerup', onCanvasEnd);
    this.canvas.addEventListener('pointercancel', onCanvasEnd);
  }

  /* ---------------- 虚拟摇杆 ---------------- */
  _bindJoystick() {
    if (!this.joyZone) return;
    const getCenter = () => {
      const base = this.joyZone.querySelector('.joystick-base') || this.joyZone;
      const r = base.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(30, r.width * 0.36) };
    };
    this._joyDown = (e) => {
      if (!this.enabled || this.photo || this.uiBlocked) return;
      if (this.joyPointer !== null) return;
      const c = getCenter();
      this.joyCenter = c;
      this.joyMax = c.r;
      this.joyPointer = e.pointerId;
      try { this.joyZone.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      this._updateJoy(e.clientX, e.clientY);
      e.preventDefault();
      e.stopPropagation();
    };
    this._joyMove = (e) => {
      if (e.pointerId !== this.joyPointer) return;
      this._updateJoy(e.clientX, e.clientY);
      e.preventDefault();
    };
    this._joyUp = (e) => {
      if (e.pointerId !== this.joyPointer) return;
      this.joyPointer = null;
      this.joyX = 0; this.joyY = 0; this.joyMag = 0;
      if (this.joyKnob) this.joyKnob.style.transform = 'translate(0px, 0px)';
      if (this.joyZone) this.joyZone.classList.remove('active');
      e.preventDefault();
    };
    this.joyZone.addEventListener('pointerdown', this._joyDown);
    this.joyZone.addEventListener('pointermove', this._joyMove);
    this.joyZone.addEventListener('pointerup', this._joyUp);
    this.joyZone.addEventListener('pointercancel', this._joyUp);
    this.joyZone.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.joyPointer) this._joyUp(e);
    });
    this.joyZone.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _updateJoy(cx, cy) {
    let dx = cx - this.joyCenter.x;
    let dy = cy - this.joyCenter.y;
    const max = this.joyMax || 46;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    const nx = dx / max, ny = dy / max;
    this.joyX = nx;
    this.joyY = -ny; // 向上推 = 前进
    this.joyMag = Math.min(1, Math.hypot(nx, ny));
    if (this.joyKnob) {
      const k = this.joyMag > 0.02 ? 1 : 0;
      this.joyKnob.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
    }
    if (this.joyZone) this.joyZone.classList.toggle('active', this.joyMag > 0.08);
  }

  _resetJoystick() {
    this.joyPointer = null;
    this.joyX = 0; this.joyY = 0; this.joyMag = 0;
    if (this.joyKnob) this.joyKnob.style.transform = 'translate(0px, 0px)';
    if (this.joyZone) this.joyZone.classList.remove('active');
  }

  /* ---------------- 动作按钮 ---------------- */
  _bindButtons() {
    const bind = (el, action) => {
      if (!el) return;
      let lastPointer = -9999;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled || this.photo || this.uiBlocked) return;
        lastPointer = performance.now();
        el.classList.add('pressed');
        this.onAction(action);
      });
      // 无障碍/自动化/桌面点击兜底：若 450ms 内没有 pointerdown，则用 click 触发
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled || this.photo || this.uiBlocked) return;
        if (performance.now() - lastPointer < 450) return;
        this.onAction(action);
      });
      const clear = (e) => {
        el.classList.remove('pressed');
        if (e) { /* noop */ }
      };
      el.addEventListener('pointerup', clear);
      el.addEventListener('pointercancel', clear);
      el.addEventListener('pointerleave', clear);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bind(this.buttons.attack, 'attack');
    bind(this.buttons.qinggong, 'qinggong');
    bind(this.buttons.dodge, 'dodge');
    bind(this.buttons.sword, 'sword');
  }

  _bindBlur() {
    const clear = () => {
      this.keys = Object.create(null);
      this.axisX = 0; this.axisY = 0; this.runHeld = false;
      this.drag = null;
      this.pinch = null;
      this.lookPointers.clear();
      this._resetJoystick();
      if (document.pointerLockElement) this.exitPointerLock();
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  }

  dispose() {
    this.exitPointerLock();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerCancel);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('mousedown', this._onMouseDown);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }
}

function detectTouch() {
  // PC 优先：默认键鼠；触屏 UI 仅作为可选降级，需显式加 ?touch=1 开启（?touch=0 强制关闭）
  try {
    const q = new URLSearchParams(location.search).get('touch');
    if (q === '1') return true;
    if (q === '0') return false;
  } catch (_) { /* ignore */ }
  return false;
}

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}
