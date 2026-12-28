/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 主循环与玩法
 * 移动 / 轻功 / 闪避 / 握剑 / 砍刺连段 / 木人桩命中 / 交互 / HUD / 画质自适应
 * ============================================================ */

import {
  ANCHORS, PLAYER_TUNING, CAMERA_TUNING, COMBAT, RENDER, PALETTE, LOOKS
} from './config.js';
import { clamp, damp, dampAngle, approach } from './utils.js';
import { groundHeightAt, heightAt, streamCenterX } from './terrain.js';
import { getTextures } from './textures.js';
import { World } from './world.js';
import { Character } from './character.js';
import { TripoHero } from './tripohero.js';
import { NpcManager, dialogueOf } from './npcs.js';
import { Props } from './props.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { Effects } from './effects.js';
import { CameraRig } from './camera.js';
import { Controls } from './controls.js';
import { HUD } from './hud.js';

const qs = new URLSearchParams(location.search);
const WANT_DEBUG = qs.get('debug') === '1' || qs.get('diag') === '1';
const DIAG = qs.get('diag') === '1';
const AUTOSTART = qs.get('autostart') === '1';
const SELFTEST = qs.get('selftest') === '1';
const TP = qs.get('tp');
const WANT_TRIPO = qs.get('hero') !== 'lowpoly' && qs.get('tripo') !== '0';
const WANT_NPCS = qs.get('npc') !== '0';
const WANT_PROPS = qs.get('props') !== '0';
// 观感：?look=guoman 启用「国漫年番风」；?look=wuxia / 缺省 / 非法值 → 「写实武侠」（默认，与现状一致）
const INITIAL_LOOK = qs.get('look') === 'guoman' ? 'guoman' : 'wuxia';

function boot() {
  if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
  let look = INITIAL_LOOK;      // wuxia | guoman（运行中按 G 切换）
  let lookToastTimer = 0;
  const hud = new HUD();
  const makeLoader = () => {
    const loader = new THREE.GLTFLoader();
    try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧 loader 忽略 */ }
    return loader;
  };
  const showRuntimeError = (err) => {
    console.error('[青崖3D] runtime error', err);
    try {
      hud.setFatal('场景运行中发生错误。请刷新重试；若仍失败，请将下方错误信息反馈给开发者。', err && (err.stack || err.message || err));
    } catch (_) { /* ignore */ }
  };
  window.addEventListener('error', (e) => {
    if (e && e.error) showRuntimeError(e.error);
  });
  window.addEventListener('unhandledrejection', (e) => {
    if (e && e.reason) showRuntimeError(e.reason);
  });
  const canvas = document.getElementById('game-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false
    });
  } catch (err) {
    console.error('[青崖3D] WebGL init failed', err);
    hud.setFatal('当前浏览器未能初始化 WebGL。请尝试在 Android Chrome / Edge 中打开，并确认未禁用硬件加速；若仍失败，请刷新或更换浏览器。', err && (err.stack || err.message || err));
    return;
  }

  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOKS[look].exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(new THREE.Color(PALETTE.fog), 1);

  let baseDpr = Math.min(window.devicePixelRatio || 1, RENDER.maxPixelRatio);
  let dprSteps = [baseDpr];
  for (const v of [1.25, 1.0]) {
    const d = Math.min(baseDpr, v);
    if (d < dprSteps[dprSteps.length - 1] - 0.01) dprSteps.push(d);
  }
  let qualityStep = 0;
  let shadowsOff = false;
  renderer.setPixelRatio(dprSteps[0]);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_TUNING.fov, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 270);

  let world, character, effects, rig, controls, tex, npcs = null, props = null;
  try {
    tex = getTextures();
    world = new World(scene, renderer);
    character = new Character(scene, tex);
    effects = new Effects(scene, tex);
    rig = new CameraRig(camera, world);
    try {
      if (WANT_NPCS) {
        npcs = new NpcManager(scene, tex, world);
        npcs.load();
      }
    } catch (e) { console.warn('[青崖3D] npc init failed', e); npcs = null; }
    // Tripo 手绘风道具（44 种 / 63 实例旧 + M48 新区 30 实例）：碰撞同步落位、模型异步加载；?props=0 可关
    try {
      if (WANT_PROPS) {
        props = new Props(scene, world, renderer);
        props.load();
      }
    } catch (e) { console.warn('[青崖3D] props init failed', e); props = null; }
    // 青锋剑：Blender 导出的 GLB（加载失败就保留程序化剑）
    try {
      if (THREE.GLTFLoader) {
        makeLoader().load('assets/sword.glb', (gltf) => {
          try { character.attachSwordModel(gltf.scene); } catch (e) { console.warn('[青崖3D] sword attach failed', e); }
        }, undefined, (e) => console.warn('[青崖3D] sword glb load failed', e));
      }
      // 主角：Blender 导出的 GLB（加载失败就保留程序化角色）
      if (THREE.GLTFLoader) {
        makeLoader().load('assets/hero.glb', (gltf) => {
          try { character.attachHeroModel(gltf); } catch (e) { console.warn('[青崖3D] hero attach failed', e); }
        }, undefined, (e) => console.warn('[青崖3D] hero glb load failed (keep procedural)', e));
      }
    } catch (e) { /* ignore */ }
    // Tripo 手绘风主角（绑骨 + 动作）；?hero=lowpoly 可退回低模
    if (WANT_TRIPO) {
      try {
        if (THREE.GLTFLoader) {
          makeLoader().load('assets/hero_tripo.glb', (gltf) => {
            try {
              const th = new TripoHero(scene, tex, gltf);
              try { if (character.dispose) character.dispose(); } catch (e) {}
              character = th;
              makeLoader().load('assets/sword.glb', (sg) => {
                try { th.attachSwordModel(sg.scene); } catch (e) { console.warn('[青崖3D] tripo sword attach failed', e); }
              }, undefined, (e) => console.warn('[青崖3D] tripo sword load failed', e));
              console.info('[青崖3D] Tripo hero ready', { tris: th.triangles, clips: Object.keys(th.clips) });
            } catch (e) { console.warn('[青崖3D] tripo hero setup failed (keep low-poly)', e); }
          }, undefined, (e) => console.warn('[青崖3D] tripo hero load failed (keep low-poly)', e));
        }
      } catch (e) { /* ignore */ }
    }
  } catch (err) {
    console.error('[青崖3D] build failed', err);
    hud.setFatal('栖云坞场景构建失败。请刷新重试；若仍失败，请将下方错误信息反馈给开发者。', err && (err.stack || err.message || err));
    return;
  }

  // ---------------- 玩家状态 ----------------
  const spawn = ANCHORS.spawn;
  const player = {
    x: spawn.x, z: spawn.z,
    y: groundHeightAt(spawn.x, spawn.z),
    yaw: spawn.yaw,
    vx: 0, vz: 0, vy: 0,
    airVx: 0, airVz: 0, airDx: 0, airDz: 0,
    grounded: true, airborne: false,
    animSpeed: 0,
    landT: 0,
    armed: false,
    stamina: PLAYER_TUNING.staminaMax,
    lastStaminaUse: -99,
    qgCd: 0, dodgeCd: 0,
    attack: null, queuedAttack: false, lastMove: null, chainWindow: 0,
    dodge: null,
    stepTimer: 0
  };

  let gameState = 'intro'; // intro | playing
  let paused = false;
  let photoMode = false; // 观景 / 自由镜头（V 进入；Esc 或 V 退出）
  let loreOpen = false;
  let loreAnchor = null;
  let lorePos = null;
  let loreTimer = 0;
  let nearAnchor = null;
  let nearNpc = null;
  let talkOpen = false;
  let talkNpc = null;
  let talkMode = 'topics';
  let talkLine = '';
  let talkLines = [];
  let talkLineIdx = 0;
  let talkWasLocked = false;
  const npcTalkMem = new Map();
  let time = 0;
  let lastFrame = 0;
  let lowAccum = 0;
  let frames = 0;
  let fpsAcc = 0;
  let fps = 60;
  let lastHint = { water: -99, boundary: -99 };
  let lastCamPaint = { fov: -1, dist: -1 };
  let firstFrame = true;
  let testInput = null;
  let hitCount = 0;

  // ---------------- 输入 ----------------
  controls = new Controls({
    canvas,
    rig,
    joystickZone: document.getElementById('joystick-zone'),
    joystickKnob: document.getElementById('joystick-knob'),
    buttons: {
      attack: document.getElementById('btn-attack'),
      qinggong: document.getElementById('btn-qinggong'),
      dodge: document.getElementById('btn-dodge'),
      sword: document.getElementById('btn-sword')
    },
    onAction: (action, payload) => onAction(action, payload)
  });
  hud.setTouch(controls.touch);
  hud.setArea('栖云坞');
  hud.setPrompt(null);
  hud.setStamina(player.stamina, PLAYER_TUNING.staminaMax);
  hud.setQinggong(0, PLAYER_TUNING.qinggong.cooldown, true);
  hud.setDodge(0, PLAYER_TUNING.dodge.cooldown);
  hud.setSword(false);
  hud.setCamera(rig.fov, rig.dist);
  hud.setFullscreenLabel(!!document.fullscreenElement);
  if (WANT_DEBUG) hud.setDebug(true, '调试面板初始化…');

  // ---------------- 动作 ----------------
  function closeLore() {
    if (!loreOpen) return;
    loreOpen = false;
    loreAnchor = null;
    lorePos = null;
    hud.hideLore();
  }

  function openLore(anchor) {
    if (!anchor || gameState !== 'playing' || paused || photoMode) return;
    closeLore();
    loreOpen = true;
    loreAnchor = anchor;
    lorePos = { x: player.x, z: player.z };
    loreTimer = time + 12;
    hud.showLore(anchor);
  }

  /* ---------------- 与人搭话 ---------------- */
  function talkMemOf(npc) {
    let mem = npcTalkMem.get(npc.id);
    if (!mem) {
      mem = { greeted: false, greetIdx: -1, smallIdx: -1 };
      npcTalkMem.set(npc.id, mem);
    }
    return mem;
  }

  function paintTalk() {
    if (!talkOpen || !talkNpc) return;
    const d = dialogueOf(talkNpc);
    if (!d) { closeTalk(false); return; }
    if (talkMode === 'topics') {
      const topics = d.topics.map((t) => ({ label: t.label }));
      topics.push({ label: '告辞', bye: true });
      hud.setTalk({
        line: talkLine,
        topics,
        // PC 键位提示：数字键选话头（含「告辞」共 1~4），F/空格 继续，Esc 告辞；鼠标点击同样可用
        hint: `1-${topics.length} 选择 · F/空格 继续 · Esc 告辞`,
        nextLabel: '再聊两句'
      });
    } else {
      hud.setTalk({
        line: talkLines[talkLineIdx] || '',
        topics: [],
        hint: 'F/空格 继续 · Esc 告辞',
        nextLabel: talkLineIdx >= talkLines.length - 1 ? '说完了' : '继续 →'
      });
    }
  }

  function openTalk(npc) {
    if (!npc || !npc.ready || gameState !== 'playing' || paused || photoMode) return;
    closeLore();
    talkOpen = true;
    talkNpc = npc;
    npc.talking = true;
    talkMode = 'topics';
    talkLines = [];
    talkLineIdx = 0;
    // 面向彼此
    player.yaw = Math.atan2(-(npc.x - player.x), -(npc.z - player.z));
    player.attack = null; player.queuedAttack = false; player.dodge = null;
    player.vx = 0; player.vz = 0;
    character.cancelDraw();
    hud.hideAttack();
    talkWasLocked = document.pointerLockElement === canvas;
    // 对话期间鼠标交给 UI：不锁定/不出招/不转视角，光标可见可点话头、继续、×
    controls.setUiBlocked(true);
    if (talkWasLocked) controls.exitPointerLock();
    const d = dialogueOf(npc);
    const mem = talkMemOf(npc);
    if (!mem.greeted) {
      talkLine = d.first;
      mem.greeted = true;
    } else {
      mem.greetIdx = (mem.greetIdx + 1) % d.greet.length;
      talkLine = d.greet[mem.greetIdx];
    }
    hud.showTalk(npc);
    paintTalk();
    hud.setPrompt(null);
  }

  function closeTalk(relock = true) {
    if (!talkOpen) return;
    if (talkNpc) talkNpc.talking = false;
    talkOpen = false;
    talkNpc = null;
    talkMode = 'topics';
    talkLines = [];
    talkLineIdx = 0;
    hud.hideTalk();
    const was = talkWasLocked;
    talkWasLocked = false;
    controls.setUiBlocked(false);
    if (relock && was) {
      try { controls.requestPointerLock(); } catch (e) { /* ignore */ }
    }
    updateNearby();
  }

  function advanceTalk() {
    if (!talkOpen || !talkNpc) return;
    const d = dialogueOf(talkNpc);
    if (!d) { closeTalk(); return; }
    if (talkMode === 'topics') {
      const mem = talkMemOf(talkNpc);
      mem.smallIdx = (mem.smallIdx + 1) % d.smalltalk.length;
      talkLine = d.smalltalk[mem.smallIdx];
      paintTalk();
      return;
    }
    if (talkLineIdx < talkLines.length - 1) {
      talkLineIdx++;
      paintTalk();
      return;
    }
    // 一段说完：回到话头，顺带一句闲话作引
    talkMode = 'topics';
    talkLines = [];
    talkLineIdx = 0;
    const mem = talkMemOf(talkNpc);
    mem.smallIdx = (mem.smallIdx + 1) % d.smalltalk.length;
    talkLine = d.smalltalk[mem.smallIdx];
    paintTalk();
  }

  function pickTalkTopic(i) {
    if (!talkOpen || !talkNpc || talkMode !== 'topics') return;
    const d = dialogueOf(talkNpc);
    if (!d) return;
    if (i === d.topics.length) { closeTalk(); return; }
    const t = d.topics[i];
    if (!t) return;
    talkMode = 'line';
    talkLines = t.lines;
    talkLineIdx = 0;
    paintTalk();
  }

  function closeTalkAction() {
    if (talkOpen) { closeTalk(); return true; }
    return false;
  }

  function computeInputDir() {
    if (talkOpen) return { x: 0, z: 0, mag: 0, run: false };
    if (testInput) {
      let tx = testInput.x || 0, ty = testInput.y || 0;
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-5) { tx /= tl; ty /= tl; }
      const cy0 = rig.yaw;
      const fx0 = -Math.sin(cy0), fz0 = -Math.cos(cy0);
      const rx0 = Math.cos(cy0), rz0 = -Math.sin(cy0);
      return { x: fx0 * ty + rx0 * tx, z: fz0 * ty + rz0 * tx, mag: Math.min(1, tl), run: !!testInput.run };
    }
    const mv = controls.getMove();
    const cy = rig.yaw;
    const fx = -Math.sin(cy), fz = -Math.cos(cy);
    const rx = Math.cos(cy), rz = -Math.sin(cy);
    let dx = fx * mv.y + rx * mv.x;
    let dz = fz * mv.y + rz * mv.x;
    const len = Math.hypot(dx, dz);
    if (len > 1e-5) { dx /= len; dz /= len; }
    return { x: dx, z: dz, mag: Math.min(1, len), run: mv.run };
  }

  function faceDir(dx, dz) {
    return Math.atan2(-dx, -dz);
  }

  function spendStamina(n) {
    if (player.stamina < n) return false;
    player.stamina = Math.max(0, player.stamina - n);
    player.lastStaminaUse = time;
    return true;
  }

  function hint(kind, text) {
    if (time - (lastHint[kind] || -99) < 2.6) return;
    lastHint[kind] = time;
    hud.toast(text, 'info', 1300);
  }

  function startAttack(forcedMove = null) {
    let move = forcedMove;
    if (!move) {
      if (player.chainWindow > 0 && player.lastMove) {
        move = player.lastMove === 'chop' ? 'thrust' : 'chop';
      } else {
        move = 'chop';
      }
    }
    const spec = COMBAT.moves[move];
    if (!spendStamina(spec.cost)) {
      hud.toast('气力不济 · 缓一息再出剑', 'warn', 1100);
      hud.flashStamina();
      return false;
    }
    // 面向：有移动输入沿移动方向，否则沿镜头正前方
    const inp = computeInputDir();
    let dx, dz;
    if (inp.mag > 0.15) { dx = inp.x; dz = inp.z; }
    else { dx = -Math.sin(rig.yaw); dz = -Math.cos(rig.yaw); }
    player.yaw = faceDir(dx, dz);
    player.lastMove = move;
    player.chainWindow = 0;
    player.queuedAttack = false;
    player.attack = {
      move, t: 0, dur: spec.duration, windup: spec.windup, activeEnd: spec.activeEnd,
      trailDone: false, hitDone: false, dirX: dx, dirZ: dz
    };
    player.vx = 0; player.vz = 0;
    if (!player.armed) {
      player.armed = true;
      character.setArmed(true, false);
      hud.setSword(true);
    }
    character.cancelDraw();
    hud.setAttack(move, spec, 'windup', true);
    return true;
  }

  function tryAttack() {
    if (gameState !== 'playing' || paused || talkOpen || photoMode) return;
    closeLore();
    if (player.dodge) return;
    if (player.attack) {
      const spec = COMBAT.moves[player.attack.move];
      if (player.attack.t < spec.duration - 0.06) player.queuedAttack = true;
      return;
    }
    if (player.airborne) {
      hud.toast('轻功落地后再出招', 'info', 900);
      return;
    }
    startAttack(null);
  }

  function toggleSword() {
    if (gameState !== 'playing' || paused || talkOpen || photoMode) return;
    if (player.attack || player.dodge) return;
    if (player.airborne) { hud.toast('落地后再握剑', 'info', 850); return; }
    if (character.drawKind) return;
    closeLore();
    player.armed = !player.armed;
    character.setArmed(player.armed, true);
    hud.setSword(player.armed);
    hud.toast(player.armed ? '握剑 · 青锋出鞘' : '收剑入鞘', player.armed ? 'good' : 'info', 1150);
  }

  function tryQinggong() {
    if (gameState !== 'playing' || paused || talkOpen || photoMode) return;
    closeLore();
    if (player.attack || player.dodge || player.airborne) return;
    const qg = PLAYER_TUNING.qinggong;
    const jg = PLAYER_TUNING.jump || { v0: 4.7, cost: 2, cooldown: 0.35 };
    const inp = computeInputDir();
    const horizontal = inp.mag > 0.15;
    const cost = horizontal ? PLAYER_TUNING.qinggongCost : jg.cost;
    if (player.qgCd > 0.02) {
      hud.toast(`${horizontal ? '轻功' : '起跳'}未复 · 还需 ${player.qgCd.toFixed(2)}s`, 'warn', 850);
      return;
    }
    if (player.stamina < cost) {
      hud.toast(horizontal ? '气力不足 · 轻功难起' : '气力不足 · 跳不起来', 'warn', 1000);
      hud.flashStamina();
      return;
    }
    player.landT = 0;
    player.attack = null;
    player.queuedAttack = false;
    player.chainWindow = 0;
    hud.hideAttack();
    character.cancelDraw();
    if (horizontal) {
      // 有方向：轻功沿输入方向腾空前掠（不按角色朝向兜底）
      const m = Math.hypot(inp.x, inp.z) || 1;
      const dx = inp.x / m, dz = inp.z / m;
      player.yaw = faceDir(dx, dz);
      spendStamina(cost);
      player.qgCd = qg.cooldown;
      player.airborne = true;
      player.grounded = false;
      player.vy = qg.v0;
      player.airDx = dx; player.airDz = dz;
      player.airVx = dx * qg.forward; player.airVz = dz * qg.forward;
      effects.burstDust(player.x, player.y, player.z, 7, 1.05);
      rig.addShake(0.06);
      rig.pulseFov(2.4);
    } else {
      // 无方向：原地向上起跳（不向前）
      spendStamina(cost);
      player.qgCd = jg.cooldown;
      player.airborne = true;
      player.grounded = false;
      player.vy = jg.v0;
      player.airDx = 0; player.airDz = 0;
      player.airVx = 0; player.airVz = 0;
      effects.burstDust(player.x, player.y, player.z, 4, 0.8);
      rig.pulseFov(1.2);
    }
  }

  function tryDodge() {
    if (gameState !== 'playing' || paused || talkOpen || photoMode) return;
    closeLore();
    if (player.dodge || player.airborne) return;
    if (player.dodgeCd > 0.02) return;
    if (player.attack) {
      const spec = COMBAT.moves[player.attack.move];
      if (player.attack.t < spec.activeEnd) return;
      player.attack = null;
      player.queuedAttack = false;
      hud.hideAttack();
    }
    if (player.stamina < PLAYER_TUNING.dodgeCost) {
      hud.toast('气力不足 · 闪避难成', 'warn', 1000);
      hud.flashStamina();
      return;
    }
    const inp = computeInputDir();
    const hasDir = inp.mag > 0.15;
    let dx, dz;
    if (hasDir) {
      const m = Math.hypot(inp.x, inp.z) || 1;
      dx = inp.x / m; dz = inp.z / m;
      player.yaw = faceDir(dx, dz);
    } else {
      // 无方向：向后闪（不转身）
      dx = Math.sin(player.yaw); dz = Math.cos(player.yaw);
    }
    spendStamina(PLAYER_TUNING.dodgeCost);
    player.dodge = { t: 0, dur: PLAYER_TUNING.dodge.duration, dirX: dx, dirZ: dz, dust: false, back: !hasDir };
    player.dodgeCd = PLAYER_TUNING.dodge.cooldown;
    player.vx = 0; player.vz = 0;
    character.cancelDraw();
    rig.pulseFov(2.0);
  }

  function teleportTo(x, z, yaw) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    if (world.blockReason(x, z, PLAYER_TUNING.radius)) return false;
    if (photoMode) exitPhoto(false);
    player.x = x; player.z = z; player.y = groundHeightAt(x, z);
    if (typeof yaw === 'number') { player.yaw = yaw; rig.yaw = yaw; }
    player.vx = 0; player.vz = 0; player.vy = 0;
    player.airborne = false; player.grounded = true;
    player.attack = null; player.queuedAttack = false; player.dodge = null; player.landT = 0;
    player.chainWindow = 0;
    testInput = null;
    closeTalk(false);
    closeLore();
    hud.hideAttack();
    // 越肩机位完全由 rig/config 推导（pivotHeight / pitch / dist / shoulder），不再硬编码高度
    rig.snapBehind(player, typeof yaw === 'number' ? yaw : undefined);
    character.group.position.set(x, player.y, z);
    character.group.rotation.y = player.yaw;
    updateNearby();
    return true;
  }

  function resetPlayer() {
    if (gameState !== 'playing' || paused) return;
    if (photoMode) exitPhoto(false);
    closeTalk(false);
    closeLore();
    player.x = spawn.x; player.z = spawn.z; player.y = groundHeightAt(spawn.x, spawn.z);
    player.yaw = spawn.yaw;
    player.vx = 0; player.vz = 0; player.vy = 0;
    player.airborne = false; player.grounded = true;
    player.attack = null; player.queuedAttack = false; player.chainWindow = 0;
    player.dodge = null; player.landT = 0;
    rig.yaw = spawn.yaw;
    rig.snapBehind(player, spawn.yaw);
    character.cancelDraw();
    hud.hideAttack();
    hud.toast('已回到村口', 'info', 1100);
  }

  function toggleHelp() {
    if (hud.isHelpOpen()) {
      closeHelp();
      return;
    }
    closeTalk(false);
    closeLore();
    hud.hidePrompt();
    hud.showHelp();
    paused = true;
    // 先置位再退锁：帮助打开期间不弹"鼠标已解锁"提示，也不让点击抢鼠标
    controls.setUiBlocked(true);
    controls.setEnabled(false);
    controls.exitPointerLock();
  }

  function closeHelp() {
    hud.hideHelp();
    paused = false;
    controls.setUiBlocked(false);
    if (gameState === 'playing') controls.setEnabled(true);
  }

  /* ---------------- 观感切换（G）：写实武侠 ⇄ 国漫年番风 ---------------- */
  /**
   * 应用观感：曝光 / #game-canvas CSS filter / body.look-guoman / 世界灯光·天空·雾·水·材质。
   * filter 只加在 canvas 上，不作用于 HUD / 观景胶囊 / 对话卡；切回 wuxia 时清空。
   * 参数全部在 config.js 的 LOOKS 中（guoman 可微调，wuxia 为基线）。
   */
  function applyLook(name, { silent = false } = {}) {
    const next = name === 'guoman' ? 'guoman' : 'wuxia';
    const prev = look;
    look = next;
    const cfg = LOOKS[next];
    renderer.toneMappingExposure = cfg.exposure;
    if (canvas && canvas.style) {
      if (cfg.cssFilter) canvas.style.filter = cfg.cssFilter;
      else {
        canvas.style.filter = '';
        if (typeof canvas.style.removeProperty === 'function') canvas.style.removeProperty('filter');
      }
    }
    if (document.body && document.body.classList) document.body.classList.toggle('look-guoman', next === 'guoman');
    if (world && world.applyLook) world.applyLook(next);
    if (!silent && prev !== next) {
      // 观景模式下 CSS 默认隐藏 toast：这条观感切换提示附加 look-switch 类，观景中也能看到
      hud.toast(`观感 · ${cfg.label}`, 'info', 1400);
      const t = hud.el && hud.el.toast;
      if (t && t.classList && t.classList.add) {
        t.classList.add('look-switch');
        clearTimeout(lookToastTimer);
        lookToastTimer = setTimeout(() => t.classList.remove('look-switch'), 1400);
      }
    }
    if (WANT_DEBUG) paintDebug(true);
    return next;
  }

  function toggleLook() {
    return applyLook(look === 'guoman' ? 'wuxia' : 'guoman');
  }

  /* ---------------- 观景 / 自由镜头（V 进入；Esc 或 V 退出） ---------------- */
  function enterPhoto() {
    if (photoMode) return false;
    if (gameState !== 'playing' || paused) return false;
    if (talkOpen) { hud.toast('先结束对话，再进入观景', 'info', 1200); return false; }
    if (hud.isHelpOpen()) return false;
    if (player.airborne) { hud.toast('落地后再进观景', 'info', 1000); return false; }
    // 角色定身：收招/收闪避/清速度；场景动画、NPC、动物、风、水照常
    player.attack = null; player.queuedAttack = false; player.chainWindow = 0;
    player.dodge = null; player.landT = 0;
    player.vx = 0; player.vz = 0; player.vy = 0;
    testInput = null;
    closeLore();
    hud.hideAttack();
    hud.setPrompt(null);
    character.cancelDraw();
    photoMode = true; // 先置位：退出指针锁定时不再弹"鼠标已解锁"提示
    controls.setPhoto(true);
    controls.exitPointerLock();
    rig.enterPhoto(player);
    hud.setPhoto(true);
    if (world && world.setPhotoActive) world.setPhotoActive(true); // 观景面光（仅 guoman 生效）
    return true;
  }

  function exitPhoto(announce = true) {
    if (!photoMode) return false;
    photoMode = false;
    controls.setPhoto(false);
    rig.exitPhoto(player); // 恢复进入前的越肩参数，并平滑 blend 回跟随相机
    hud.setPhoto(false);
    if (world && world.setPhotoActive) world.setPhotoActive(false); // 撤掉观景面光
    updateNearby();
    if (announce && !controls.touch) hud.toast('已退出观景 · 点画面重新锁定鼠标', 'info', 1300);
    return true;
  }

  function togglePhoto() {
    if (photoMode) { exitPhoto(); return; }
    enterPhoto();
  }

  function closeLoreAction() {
    if (loreOpen) { closeLore(); return true; }
    return false;
  }

  function onInteract() {
    if (gameState !== 'playing' || paused || photoMode) return;
    if (talkOpen) { advanceTalk(); return; }
    if (loreOpen) { closeLore(); return; }
    if (nearNpc) { openTalk(nearNpc); return; }
    if (nearAnchor) openLore(nearAnchor);
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
        if (controls.touch && screen.orientation && screen.orientation.lock) {
          try { await screen.orientation.lock('landscape'); } catch (_) { /* ignore */ }
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (err) {
      hud.toast('当前浏览器未允许全屏，可继续窗口游玩', 'warn', 1800);
    }
  }

  function tryAutoFullscreen() {
    if (!controls.touch) return;
    try {
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
      const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) {
        p.then(() => {
          if (screen.orientation && screen.orientation.lock) {
            try { const q = screen.orientation.lock('landscape'); if (q && q.catch) q.catch(() => {}); } catch (_) { /* ignore */ }
          }
        }).catch(() => {});
      }
    } catch (_) { /* ignore */ }
  }

  function startGame(userGesture = true) {
    if (gameState === 'playing') return;
    gameState = 'playing';
    paused = false;
    photoMode = false;
    controls.setPhoto(false);
    controls.setUiBlocked(false);
    closeLore();
    hud.hideIntro();
    hud.hideHelp();
    hud.setPlaying(true);
    controls.setEnabled(true);
    if (!controls.touch) controls.requestPointerLock();   // 进入即把鼠标锁成视角中心（失败自动回退拖动）
    rig.startFollow(player.yaw);
    hud.setSword(player.armed);
    hud.setCamera(rig.fov, rig.dist);
    if (userGesture) tryAutoFullscreen();
    setTimeout(() => {
      if (gameState === 'playing') hud.toast('风起青崖 · 且试一剑', 'good', 1700);
    }, 900);
    updateNearby();
  }

  function onAction(action, payload) {
    switch (action) {
      case 'attack': tryAttack(); break;
      case 'sword': toggleSword(); break;
      case 'qinggong': tryQinggong(); break;
      case 'dodge': tryDodge(); break;
      case 'interact': onInteract(); break;
      case 'photo': togglePhoto(); break;
      case 'look': toggleLook(); break;
      case 'help': toggleHelp(); break;
      case 'debug': {
        const vis = hud.toggleDebug();
        if (vis) paintDebug(true);
        break;
      }
      case 'reset': resetPlayer(); break;
      case 'view': paintCamera(); break;
      case 'lock': {
        hud.setLockLabel(!!payload);
        // 进观景/开对话/开帮助时主动退锁不弹提示，避免打断
        if (!payload && !photoMode && !talkOpen && !hud.isHelpOpen()) {
          hud.toast('鼠标已解锁 · 点画面重新锁定，或按住拖动转视角', 'info', 1700);
        }
        break;
      }
      case 'lockerror': hud.toast('鼠标锁定失败 · 可按住拖动转视角', 'warn', 1600); break;
      default: break;
    }
  }

  // ---------------- DOM 绑定 ----------------
  const btnStart = document.getElementById('btn-start');
  if (btnStart) btnStart.addEventListener('click', () => startGame(true));
  const btnHelp = document.getElementById('btn-help');
  if (btnHelp) btnHelp.addEventListener('click', toggleHelp);
  const btnCloseHelp = document.getElementById('btn-close-help');
  if (btnCloseHelp) btnCloseHelp.addEventListener('click', closeHelp);
  const btnHelpResume = document.getElementById('btn-help-resume');
  if (btnHelpResume) btnHelpResume.addEventListener('click', closeHelp);
  const btnFullscreen = document.getElementById('btn-fullscreen');
  if (btnFullscreen) btnFullscreen.addEventListener('click', toggleFullscreen);
  const btnLock = document.getElementById('btn-lock');
  if (btnLock) btnLock.addEventListener('click', () => controls.requestPointerLock());
  const btnPhoto = document.getElementById('btn-photo');
  if (btnPhoto) btnPhoto.addEventListener('click', () => togglePhoto());
  const photoPill = document.getElementById('photo-pill');
  if (photoPill) photoPill.addEventListener('click', (e) => { e.stopPropagation(); if (photoMode) exitPhoto(); });
  const promptBtn = document.getElementById('prompt-btn');
  if (promptBtn) promptBtn.addEventListener('click', onInteract);
  const loreClose = document.getElementById('lore-close');
  if (loreClose) loreClose.addEventListener('click', closeLore);
  const talkCloseBtn = document.getElementById('talk-close');
  if (talkCloseBtn) talkCloseBtn.addEventListener('click', () => closeTalk());
  const talkNextBtn = document.getElementById('talk-next');
  if (talkNextBtn) talkNextBtn.addEventListener('click', () => { if (talkOpen) advanceTalk(); });
  hud.onTalkTopic = (i) => { if (talkOpen) pickTalkTopic(i); };

  document.addEventListener('fullscreenchange', () => {
    hud.setFullscreenLabel(!!document.fullscreenElement);
  });

  window.addEventListener('keydown', (e) => {
    if (talkOpen) {
      if (e.code === 'Escape') { closeTalk(); e.preventDefault(); return; }
      // 数字键 1~4 选话头（含「告辞」；主键盘与小键盘都支持）
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (!e.repeat && digit) {
        if (talkMode === 'topics') { pickTalkTopic(Number(digit[1]) - 1); e.preventDefault(); return; }
      }
      if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
        advanceTalk();
        e.preventDefault();
        return;
      }
    }
    if (e.code === 'Escape') {
      if (hud.isHelpOpen()) { closeHelp(); e.preventDefault(); return; }
      if (closeTalkAction()) { e.preventDefault(); return; }
      if (closeLoreAction()) { e.preventDefault(); return; }
      if (photoMode) { exitPhoto(); e.preventDefault(); return; }
    }
    if (gameState === 'intro' && !hud.isHelpOpen() && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      startGame(true);
    }
  });

  // ---------------- 交互与区域 ----------------
  /**
   * 新区（M48）区域名兜底：附近没有见闻点时按坐标报区域/院落名。
   * 旧核心区（x -24..溪东岸之间）返回 null，继续显示「栖云坞」。
   */
  function zoneName(x, z) {
    if (Math.hypot(x + 22.5, z - 24.4) < 6.8) return '南坡农舍';
    if (Math.hypot(x + 13.8, z - 32.2) < 6.0) return '溪南农舍';
    if (Math.hypot(x + 39.0, z - 22.8) < 6.6) return '西坡农舍';
    if (Math.hypot(x + 14.0, z + 26.4) < 5.0) return '松林练功场';
    const east = x > streamCenterX(z) + 2.2;
    if (z > 17.4) return east ? (z > 25 ? '东岸竹林' : '东岸茶田') : (x < -24 ? '村南稻田' : '村南田畴');
    if (z < -22.2) return east ? '东岸竹海' : '村北松林';
    if (east || x > 21.5) return '东岸竹海';
    if (x < -24) return z > 10 ? '村西果园' : '村西药田';
    return null;
  }

  function updateNearby() {
    if (photoMode) { hud.setPrompt(null); return; }
    if (gameState !== 'playing') {
      nearAnchor = null;
      nearNpc = null;
      hud.setPrompt(null);
      return;
    }
    let best = null, bestD = Infinity;
    let areaName = '栖云坞', areaD = Infinity;
    for (const a of world.interactables) {
      const d = Math.hypot(a.x - player.x, a.z - player.z);
      if (d < a.r && d < bestD) { best = a; bestD = d; }
      if (a.id === 'dummy') continue;
      const ar = a.areaR || (a.id === 'arena' ? 8.8 : a.id === 'glade' ? 6.4 : a.id === 'garden' ? 5.2 : a.r + 0.9);
      if (d < ar && d < areaD) { areaD = d; areaName = a.name; }
    }
    if (areaName === '栖云坞') {
      const zn = zoneName(player.x, player.z);
      if (zn) areaName = zn;
    }
    nearNpc = null;
    if (npcs) {
      for (const n of npcs.list) {
        if (!n.ready) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d < 2.55 && d < bestD) {
          best = { id: 'npc_' + n.id, name: n.name, desc: n.role, verb: '搭话', npc: n };
          bestD = d;
          nearNpc = n;
        }
      }
    }
    nearAnchor = best;
    hud.setArea(areaName);
    if (talkOpen) {
      hud.setPrompt(null);
      if (talkNpc && Math.hypot(talkNpc.x - player.x, talkNpc.z - player.z) > 3.4) closeTalk(false);
    } else if (loreOpen) {
      hud.setPrompt(null);
      if (lorePos && Math.hypot(lorePos.x - player.x, lorePos.z - player.z) > 1.7) closeLore();
    } else {
      hud.setPrompt(best);
    }
  }

  // ---------------- 模拟 ----------------
  // 观景模式下的玩家定身：不移动/不出招/不闪避，只保留待机呼吸、计时器与气力回复；
  // 场景动画（NPC/动物/风/水/粒子）仍由外部 update 照常推进。
  function idlePlayer(dt) {
    player.attack = null; player.queuedAttack = false; player.dodge = null;
    player.vx = 0; player.vz = 0; player.vy = 0;
    player.airborne = false; player.grounded = true;
    player.animSpeed = 0;
    player.qgCd = Math.max(0, player.qgCd - dt);
    player.dodgeCd = Math.max(0, player.dodgeCd - dt);
    if (player.chainWindow > 0) player.chainWindow = Math.max(0, player.chainWindow - dt);
    if (player.landT > 0) player.landT = Math.max(0, player.landT - dt);
    if (time - player.lastStaminaUse > PLAYER_TUNING.staminaRegenDelay) {
      player.stamina = Math.min(PLAYER_TUNING.staminaMax, player.stamina + PLAYER_TUNING.staminaRegen * dt);
    }
    player.stamina = clamp(player.stamina, 0, PLAYER_TUNING.staminaMax);
    const groundY = groundHeightAt(player.x, player.z);
    character.group.position.set(player.x, player.y, player.z);
    character.group.rotation.y = player.yaw;
    character.update(dt, {
      speed: 0, airborne: false, vy: 0, attack: null, dodge: null,
      landT: 0, groundY, airHeight: 0
    });
  }

  function simulate(dt) {
    const prevX = player.x, prevZ = player.z;
    const qg = PLAYER_TUNING.qinggong;
    const dodgeCfg = PLAYER_TUNING.dodge;

    player.qgCd = Math.max(0, player.qgCd - dt);
    player.dodgeCd = Math.max(0, player.dodgeCd - dt);
    if (player.chainWindow > 0) player.chainWindow = Math.max(0, player.chainWindow - dt);
    if (player.landT > 0) player.landT = Math.max(0, player.landT - dt);

    const inp = computeInputDir();
    let usedStamina = false;

    if (player.dodge) {
      // ---- 闪避 ----
      const d = player.dodge;
      d.t += dt;
      const u = clamp(d.t / d.dur);
      const speed = (dodgeCfg.distance / d.dur) * (1.3 - 0.6 * u);
      const res = world.moveWithCollision(player.x, player.z, d.dirX * speed * dt, d.dirZ * speed * dt, PLAYER_TUNING.radius);
      player.x = res.x; player.z = res.z;
      if (!d.back) player.yaw = faceDir(d.dirX, d.dirZ);
      if (!d.dust && d.t > 0.03) {
        d.dust = true;
        effects.burstDust(player.x, player.y, player.z, 5, 0.9);
      }
      player.y = groundHeightAt(player.x, player.z);
      player.vx = 0; player.vz = 0; player.vy = 0;
      player.grounded = true;
      if (d.t >= d.dur) {
        player.dodge = null;
        if (res.blocked === 'water') hint('water', '溪水湍急 · 走溪桥去东岸');
        else if (res.blocked === 'boundary') hint('boundary', '山势渐高，前路未开');
      }
    } else if (player.airborne) {
      // ---- 轻功腾空 ----
      player.vy -= qg.gravity * dt;
      player.y += player.vy * dt;
      const steerAmt = inp.mag > 0.08 ? 2.2 * Math.min(1, inp.mag * 1.6) : 0;
      const tvx = player.airDx * qg.forward + inp.x * steerAmt;
      const tvz = player.airDz * qg.forward + inp.z * steerAmt;
      player.airVx = damp(player.airVx, tvx, 4.5, dt);
      player.airVz = damp(player.airVz, tvz, 4.5, dt);
      const res = world.moveWithCollision(player.x, player.z, player.airVx * dt, player.airVz * dt, PLAYER_TUNING.radius);
      player.x = res.x; player.z = res.z;
      if (res.blocked === 'water') hint('water', '溪水湍急 · 走溪桥去东岸');
      else if (res.blocked === 'boundary') hint('boundary', '山势渐高，前路未开');
      const gy = groundHeightAt(player.x, player.z);
      const hs = Math.hypot(player.airVx, player.airVz);
      if (hs > 0.6) player.yaw = dampAngle(player.yaw, faceDir(player.airVx, player.airVz), 7.5, dt);
      if (player.y <= gy) {
        if (player.vy <= 0) {
          // 落地
          player.y = gy;
          player.airborne = false;
          player.grounded = true;
          player.vy = 0;
          player.airVx = 0; player.airVz = 0;
          player.landT = 0.26;
          effects.burstDust(player.x, player.y, player.z, 9, 1.15);
          rig.addShake(0.15);
        } else {
          player.y = gy;
        }
      }
    } else if (player.attack) {
      // ---- 挥剑（前摇 / 出招 / 收招）----
      const atk = player.attack;
      const spec = COMBAT.moves[atk.move];
      const prevT = atk.t;
      atk.t += dt;
      const lungeStart = spec.windup * 0.55;
      const lungeEnd = spec.activeEnd;
      const lungeDur = Math.max(0.05, lungeEnd - lungeStart);
      const p0 = clamp((prevT - lungeStart) / lungeDur);
      const p1 = clamp((atk.t - lungeStart) / lungeDur);
      const moveDist = (p1 - p0) * spec.lunge;
      if (moveDist > 0.0005) {
        const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
        const res = world.moveWithCollision(player.x, player.z, fx * moveDist, fz * moveDist, PLAYER_TUNING.radius);
        player.x = res.x; player.z = res.z;
        if (res.blocked === 'water') hint('water', '溪水湍急 · 走溪桥去东岸');
        else if (res.blocked === 'boundary') hint('boundary', '山势渐高，前路未开');
      }
      player.y = groundHeightAt(player.x, player.z);
      player.vx = 0; player.vz = 0; player.vy = 0; player.grounded = true;

      if (!atk.trailDone && atk.t >= spec.windup) {
        atk.trailDone = true;
        effects.playTrail(atk.move, player.x, player.y, player.z, player.yaw);
        rig.addShake(atk.move === 'chop' ? 0.07 : 0.05);
      }
      const hitAt = spec.windup + (spec.activeEnd - spec.windup) * 0.42;
      if (!atk.hitDone && atk.t >= hitAt) {
        atk.hitDone = true;
        const d = world.dummy;
        if (d) {
          const ddx = d.x - player.x, ddz = d.z - player.z;
          const dist = Math.hypot(ddx, ddz);
          const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
          const dot = dist > 1e-4 ? (ddx * fx + ddz * fz) / dist : 1;
          if (dist < spec.hitRange && dot > 0.2) {
            hitCount++;
            const power = atk.move === 'chop' ? 1 : 0.82;
            world.hitDummy(player.x, player.z, power);
            effects.burstSparks(d.x - fx * 0.18, d.y, d.z - fz * 0.18, fx, fz, atk.move === 'chop' ? 17 : 12, atk.move === 'chop' ? 1.1 : 0.85);
            effects.burstDust(d.x, player.y + 0.4, d.z, 3, 0.55, 0xd8c7a0);
            rig.addShake(atk.move === 'chop' ? 0.26 : 0.18);
            hud.hitmark();
            hud.toast(atk.move === 'chop' ? '命中 · 木人桩' : '贯穿 · 木人桩', 'good', 820);
          }
        }
      }
      const phase = atk.t < spec.windup ? 'windup' : atk.t < spec.activeEnd ? 'active' : 'recovery';
      hud.setAttack(atk.move, spec, phase, true);
      if (atk.t >= spec.duration) {
        const finished = atk.move;
        player.attack = null;
        player.chainWindow = COMBAT.chainWindow;
        hud.hideAttack();
        if (player.queuedAttack) {
          player.queuedAttack = false;
          const next = finished === 'chop' ? 'thrust' : 'chop';
          if (player.stamina >= COMBAT.moves[next].cost) {
            startAttack(next);
          } else {
            hud.toast('气力不济 · 接招中断', 'warn', 1000);
            hud.flashStamina();
          }
        }
      }
    } else {
      // ---- 地面行走 / 奔跑 ----
      player.airborne = false;
      player.grounded = true;
      player.vy = 0;
      const runWanted = inp.run && inp.mag > 0.12 && player.stamina > 1.5;
      const targetSpeed = (runWanted ? PLAYER_TUNING.runSpeed : PLAYER_TUNING.walkSpeed) * inp.mag;
      const tvx = inp.x * targetSpeed, tvz = inp.z * targetSpeed;
      const acc = inp.mag > 0.02 ? PLAYER_TUNING.accel : PLAYER_TUNING.decel;
      player.vx = approach(player.vx, tvx, acc * dt);
      player.vz = approach(player.vz, tvz, acc * dt);
      if (runWanted) {
        player.stamina = Math.max(0, player.stamina - PLAYER_TUNING.runDrain * dt);
        player.lastStaminaUse = time;
        usedStamina = true;
      }
      const res = world.moveWithCollision(player.x, player.z, player.vx * dt, player.vz * dt, PLAYER_TUNING.radius);
      const rdx = res.x - player.x, rdz = res.z - player.z;
      player.x = res.x; player.z = res.z;
      if (res.blocked) {
        // 将速度收敛为实际位移，避免顶墙时继续积累
        player.vx = rdx / Math.max(dt, 1e-4);
        player.vz = rdz / Math.max(dt, 1e-4);
        if (res.blocked === 'water') hint('water', '溪水湍急 · 走溪桥去东岸');
        else if (res.blocked === 'boundary') hint('boundary', '山势渐高，前路未开');
      }
      if (inp.mag > 0.05) {
        const targetYaw = faceDir(inp.x, inp.z);
        player.yaw = dampAngle(player.yaw, targetYaw, PLAYER_TUNING.turnRate, dt);
      }
      player.y = groundHeightAt(player.x, player.z);

      // 跑步脚步扬尘
      const realSpeed = Math.hypot(rdx, rdz) / Math.max(dt, 1e-4);
      if (realSpeed > 4.6) {
        player.stepTimer -= dt;
        if (player.stepTimer <= 0) {
          player.stepTimer = 0.24;
          effects.burstDust(player.x, player.y, player.z, 1, 0.42);
        }
      } else {
        player.stepTimer = Math.min(player.stepTimer, 0.08);
      }
    }

    // 气力回复
    if (!usedStamina && time - player.lastStaminaUse > PLAYER_TUNING.staminaRegenDelay) {
      player.stamina = Math.min(PLAYER_TUNING.staminaMax, player.stamina + PLAYER_TUNING.staminaRegen * dt);
    }
    player.stamina = clamp(player.stamina, 0, PLAYER_TUNING.staminaMax);

    // 实际平面速度（动画用）
    player.animSpeed = dt > 0 ? Math.hypot(player.x - prevX, player.z - prevZ) / dt : 0;
    if (!Number.isFinite(player.animSpeed)) player.animSpeed = 0;

    // 角色根节点与姿态
    const groundY = groundHeightAt(player.x, player.z);
    character.group.position.set(player.x, player.y, player.z);
    character.group.rotation.y = player.yaw;
    character.update(dt, {
      speed: player.dodge ? 0 : player.animSpeed,
      airborne: player.airborne,
      vy: player.vy,
      attack: player.attack ? { move: player.attack.move, t: player.attack.t } : null,
      dodge: player.dodge ? { t: player.dodge.t, dur: player.dodge.dur } : null,
      landT: player.landT,
      groundY,
      airHeight: Math.max(0, player.y - groundY)
    });

    // 交互 / 区域 / 见闻
    if (loreOpen && time > loreTimer) closeLore();
    updateNearby();
  }

  // ---------------- 相机 / HUD ----------------
  function paintCamera() {
    if (lastCamPaint.fov !== rig.fov || lastCamPaint.dist !== rig.dist) {
      lastCamPaint.fov = rig.fov;
      lastCamPaint.dist = rig.dist;
      hud.setCamera(rig.fov, rig.dist);
    }
  }

  function paintHUD() {
    hud.setStamina(player.stamina, PLAYER_TUNING.staminaMax);
    hud.setQinggong(player.qgCd, PLAYER_TUNING.qinggong.cooldown, player.stamina >= PLAYER_TUNING.qinggongCost);
    hud.setDodge(player.dodgeCd, PLAYER_TUNING.dodge.cooldown);
    paintCamera();
    if (gameState === 'playing') hud.setCompass(rig.yaw);
    hud.updateFPS(fps);
  }

  // ---------------- 调试面板 ----------------
  let debugTick = 0;
  function paintDebug(force = false) {
    if (!hud.debugVisible) return;
    const now = performance.now();
    if (!force && now - debugTick < 180) return;
    debugTick = now;
    const info = renderer.info.render;
    const atk = player.attack;
    const lines = [
      `青崖问道 3D · Phase 0   three r${THREE.REVISION}`,
      `FPS ${fps.toFixed(0)}  DPR ${renderer.getPixelRatio().toFixed(2)}  q${qualityStep}  shadow:${shadowsOff ? 'off' : 'on'}  look:${look}`,
      `draw calls ${info.calls}  frame tris ${info.triangles}  world tris≈${world.stats.triangles}  char tris ${character.triangles}`, 
      `pos(${player.x.toFixed(1)}, ${player.y.toFixed(2)}, ${player.z.toFixed(1)}) yaw ${(player.yaw * 57.3).toFixed(0)}°  speed ${player.animSpeed.toFixed(1)}`,
      `cam FOV ${rig.fov.toFixed(0)}°  dist ${rig.dist.toFixed(1)}m  pitch ${rig.pitch.toFixed(2)}  photo:${photoMode ? `on ${rig.photoDist.toFixed(2)}m/${rig.photoPitch.toFixed(2)}` : 'off'}`,
      `armed:${player.armed ? 1 : 0}  atk:${atk ? atk.move + ' ' + atk.t.toFixed(2) : '-'}  qgCd:${player.qgCd.toFixed(2)}  stamina:${player.stamina.toFixed(0)}`,
      `near:${nearAnchor ? nearAnchor.id : '-'}  talk:${talkOpen && talkNpc ? talkNpc.id : '-'}  lore:${loreOpen ? 1 : 0}  prompt:${!hud.el.prompt.hidden ? 1 : 0}  game:${gameState}  paused:${paused ? 1 : 0}`,
      `npcs: ${npcs ? npcs.list.map((n) => n.id + (n.ready ? '✓' : '…') + '@' + n.x.toFixed(1) + ',' + n.z.toFixed(1)).join(' ') : 'off'}`,
      `ambient: ${npcs ? (() => { const a = npcs.ambientSummary(); const farm = a.animals.map((x) => `${x.label}${x.ready ? '✓' : '…'}@${x.x.toFixed(1)},${x.z.toFixed(1)}`).join(' '); return `狗${a.dog.ready ? '✓' : '…'}@${a.dog.x.toFixed(1)},${a.dog.z.toFixed(1)} 家畜${a.animals.filter((x) => x.ready).length}/${a.animals.length}(${farm}) 鸡${a.chickens.filter((c) => c.ready).length}/${a.chickens.length}`; })() : 'off'}`,
      `props: ${props ? props.statusLine() : 'off'}`,
      `veg: trees ${world.stats.vegetation.trees} / bamboo ${world.stats.vegetation.bambooStalks} / grass ${world.stats.vegetation.grass} / rocks ${world.stats.vegetation.rocks}`,
      `top: ${world.stats.top.map((t) => t.label + ' ' + t.tris).join(' | ')}`
    ];
    hud.setDebug(true, lines.join('\n'));
  }

  // ---------------- 画质自适应 ----------------
  function applyDpr(dpr) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
  }

  function onResize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 180));

  // ---------------- 主循环 ----------------
  function focusPoint() {
    if (gameState === 'playing') return { x: player.x, z: player.z };
    return { x: -5.0, z: -2.0 };
  }

  function scheduleStep() {
    if (DIAG) {
      setTimeout(() => step(performance.now()), 34);
    } else {
      requestAnimationFrame(step);
    }
  }

  function step(now) {
    scheduleStep();
    if (!lastFrame) lastFrame = now;
    let rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!Number.isFinite(rawDt) || rawDt < 0) rawDt = 0;
    rawDt = Math.min(rawDt, 0.1);

    // FPS 统计（不受暂停影响）
    frames++;
    fpsAcc += rawDt;
    if (fpsAcc >= 0.5) {
      const measured = frames / fpsAcc;
      fps = fps > 0 ? fps * 0.35 + measured * 0.65 : measured;
      frames = 0;
      fpsAcc = 0;
      if (!DIAG && gameState === 'playing' && !paused && !document.hidden && measured < 24) lowAccum += 0.5;
      else lowAccum = 0;
      if (lowAccum >= 3.0 && gameState === 'playing' && !paused) {
        lowAccum = 0;
        if (qualityStep < dprSteps.length - 1) {
          qualityStep++;
          applyDpr(dprSteps[qualityStep]);
          hud.toast('已自动调低渲染精度以保帧率', 'info', 1600);
        } else if (!shadowsOff) {
          shadowsOff = true;
          renderer.shadowMap.enabled = false;
          if (world.sun) world.sun.castShadow = false;
          scene.traverse((o) => {
            if (o.material) {
              const list = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of list) m.needsUpdate = true;
            }
          });
          hud.toast('已关闭实时阴影以保帧率', 'info', 1800);
        }
      }
    }

    if (paused) {
      paintHUD();
      renderer.render(scene, camera);
      if (WANT_DEBUG) paintDebug();
      return;
    }

    const dt = Math.min(rawDt, 0.05);
    time += dt;

    if (gameState === 'playing') {
      // 观景模式：角色定身（idlePlayer），不跑移动/出招/闪避；场景动画照常
      if (photoMode) idlePlayer(dt);
      else simulate(dt);
    } else {
      // 开场待机
      character.group.position.set(player.x, player.y, player.z);
      character.group.rotation.y = player.yaw;
      character.update(dt, {
        speed: 0, airborne: false, vy: 0, attack: null, dodge: null,
        landT: 0, groundY: groundHeightAt(player.x, player.z), airHeight: 0
      });
      updateNearby();
    }

    camera.updateMatrixWorld();
    rig.update(dt, time, player);
    effects.update(dt);
    world.update(dt, time, camera, focusPoint());
    if (npcs) npcs.update(dt, time, player);
    if (props) props.update(dt, time);
    paintHUD();

    renderer.render(scene, camera);
    if (WANT_DEBUG) paintDebug();

    if (firstFrame) {
      firstFrame = false;
      hud.hideBoot();
      console.info('[青崖3D] ready', {
        three: THREE.REVISION,
        triangles: world.stats.triangles,
        characterTriangles: character.triangles,
        drawCalls: renderer.info.render.calls,
        frameTriangles: renderer.info.render.triangles,
        colliders: world.colliders.length,
        props: props ? props.summary() : null,
        vegetation: world.stats.vegetation,
        pixelRatio: renderer.getPixelRatio()
      });
      if (AUTOSTART) {
        startGame(false);
      }
    }
  }

  // 开发/自检：?tp=x,z[,yaw] 直接落到指定位置（正常游玩不需要）
  if (TP) {
    const nums = TP.split(',').map(Number);
    if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
      teleportTo(nums[0], nums[1], Number.isFinite(nums[2]) ? nums[2] : undefined);
    }
  }

  // 观感：注入主角供轮廓光/面光对位；按 URL 应用初始观感（?look=guoman；缺省/非法回落 wuxia）
  world.setLookSubject(player);
  applyLook(INITIAL_LOOK, { silent: true });

  // 首帧预备：把角色放到出生点，相机进入开场位
  character.group.position.set(player.x, player.y, player.z);
  character.group.rotation.y = player.yaw;
  rig.resetIntro();
  rig.update(0, 0, player);
  world.update(0, 0, camera, focusPoint());
  // 初始化交互提示：开场不显示
  hud.setPrompt(null);

  // 上下文丢失提示
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    hud.toast('渲染中断，正在等待恢复…', 'warn', 2600);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setTimeout(() => location.reload(), 400);
  });

  // 调试 API / 自动化自检钩子
  window.__QY3D__ = {
    three: THREE.REVISION,
    scene, camera, renderer, world, character, effects, rig, controls, hud, player, npcs, props,
    getState() {
      return {
        gameState, paused, loreOpen, photo: photoMode, fps: +fps.toFixed(1),
        look,
        lookInfo: {
          exposure: +renderer.toneMappingExposure.toFixed(3),
          filter: (canvas && canvas.style && canvas.style.filter) || '',
          lights: scene.children.reduce((n, o) => n + (o && o.isLight ? 1 : 0), 0),
          rim: !!(world.rimLight && world.rimLight.parent),
          photoFill: !!(world.photoFillLight && world.photoFillLight.parent)
        },
        qualityStep, dpr: renderer.getPixelRatio(), shadowsOff,
        player: {
          x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
          yaw: +player.yaw.toFixed(3), grounded: player.grounded, airborne: player.airborne,
          armed: player.armed, stamina: +player.stamina.toFixed(1),
          attack: player.attack ? { move: player.attack.move, t: +player.attack.t.toFixed(2) } : null,
          dodge: !!player.dodge, qgCd: +player.qgCd.toFixed(2), dodgeCd: +player.dodgeCd.toFixed(2)
        },
        camera: {
          fov: rig.fov, dist: rig.dist, yaw: +rig.yaw.toFixed(3), mode: rig.mode,
          photo: {
            yaw: +rig.photoYaw.toFixed(3), pitch: +rig.photoPitch.toFixed(3),
            dist: +rig.photoDist.toFixed(3), targetDist: +rig.photoTargetDist.toFixed(3),
            distMin: CAMERA_TUNING.photo.distMin, distMax: CAMERA_TUNING.photo.distMax,
            pitchMin: CAMERA_TUNING.photo.pitchMin, pitchMax: CAMERA_TUNING.photo.pitchMax
          }
        },
        nearby: nearAnchor ? nearAnchor.id : null,
        talking: talkOpen && talkNpc ? talkNpc.id : null,
        talkTopics: talkOpen && talkMode === 'topics' ? hud.el.talkTopics.children.length : 0,
        npcs: npcs ? npcs.list.map((n) => ({ id: n.id, ready: n.ready, x: +n.x.toFixed(2), z: +n.z.toFixed(2), tris: n.triangles, talking: n.talking })) : [],
        ambient: npcs ? npcs.ambientSummary() : null,
        props: props ? props.summary() : null,
        stats: world.stats,
        characterTriangles: character.triangles,
        render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
        promptVisible: !!(nearAnchor && !loreOpen && !photoMode),
        hitCount,
        promptText: nearAnchor ? nearAnchor.name : '',
        swordLabel: hud.el.swordState.textContent,
        touch: controls.touch
      };
    },
    get photoMode() { return photoMode; },
    get look() { return look; },
    setLook(name) { return applyLook(name); },
    toggleLook,
    enterPhoto, exitPhoto, togglePhoto,
    action(name, payload) { onAction(name, payload); },
    talk: { open: () => talkOpen, next: onInteract, pick: pickTalkTopic, close: closeTalk },
    start() { startGame(false); },
    teleport(x, z, yaw) { return teleportTo(x, z, yaw); },
    tick(dt = 1 / 60) {
      const d = Math.min(0.05, Math.max(0, dt));
      time += d;
      if (gameState === 'playing' && !paused) {
        if (photoMode) idlePlayer(d);
        else simulate(d);
      }
      effects.update(d);
      rig.update(d, time, player);
      world.update(d, time, camera, focusPoint());
      if (npcs) npcs.update(d, time, player);
      if (props) props.update(d, time);
      paintHUD();
      return true;
    },
    setInput(x, y, run = false) { testInput = (x === null) ? null : { x, y, run }; },
    getCounters() { return { hitCount }; },
    openHelp() { toggleHelp(); },
    closeHelp() { closeHelp(); },
    closeLore() { closeLore(); }
  };

  if (DIAG) hud.setDebug(true, '诊断模式启动…');
  scheduleStep();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
