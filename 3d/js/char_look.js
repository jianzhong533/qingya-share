/* ============================================================
 * 青崖问道 · 3D —— 主角「眼神/char_look」：眼球虹膜 / 高光 / 眨眼 / 视线 / 泪线
 *
 * 背景：Tripo 头（v3 束发头 / 旧头）的眼睛是烘焙在 basecolor 里的静态图，
 * 没有独立高光，近景/观景/对话时像「死鱼眼」，且不会眨、不会看镜头。
 * 本模块不改头部资产，只在主角双眼位叠加一层 canvas 程序化「眼神层」：
 *   1) 眼白/眼睑底贴（sclera）：杏仁形眼裂 + 眼白冷暖渐变 + 上睑阴影 + 下睑水线 + 睫毛
 *   2) 虹膜贴（iris）：深色外环 + 暖棕/冷灰径向纹 + 瞳孔 + 下部暖反光 + 角膜缘暗环
 *   3) 高光层（catch）：加色亮 catchlight 主光斑 + 副光点（随视线/相机微动）
 *   M62：新头 slim 改为「贴眼窝圆虹膜 + 高光 + 泪线 + 眨眼睑」，锚点回到原画虹膜中心（y=0.5205）。
 *   4) 泪线（tear）：下眼睑湿润高光（加色，呼吸微闪）
 *   5) 眨眼：上眼睑肤色片从上方滑下（0.065s 闭 + 0.035s 停 + 0.085s 睁；3~6s 随机，18% 连眨）
 *   6) 视线：虹膜 + 高光按相机方向小幅平滑偏移（≤ 0.42 × 虹膜半径 ≈ 2.4mm）
 *
 * 位置：不写死世界坐标，全部相对「头锚点」：
 *   - 新头（QY_HeroHead，头模型空间：+X 前 / +Y 上 / +Z 角色右）：锚点 = QY_HeroHead.matrixWorld
 *   - 旧头（hero_tripo.glb raw 空间）：锚点 = hero.model.matrixWorld
 *   - 低模（character.js head 局部：+X 右 / +Y 上 / -Z 前）：锚点 = character.head.matrixWorld
 * 新头默认眼位由离线 z-buffer 实测（art/hero_split/diag_eyes.py，M62）：
 *   原画虹膜中心 y≈0.5205、z≈±0.085；虹膜处脸表 x≈0.255（眼窝内凹，眉弓/鼻梁才到 0.295）。
 *   → 锚点贴到脸表前 ~0.2mm（x=0.2555）；圆虹膜 R=0.017 盖住原画虹膜，上下缘由眼窝/眼睑几何自然裁切；
 *     斜视（±30°/俯仰）视差 <1mm，不再在真眼上方/前方浮出第二只眼。?eyeX/Y/Z 仍可厘米级校准。
 *
 * 开关（全部可 URL 覆盖；默认全开）：
 *   ?charLook=0 全关（眼层 + 补光）  ?eyes=0 只关眼层  ?blink=0 关眨眼  ?gaze=0 关视线
 *   ?tear=0 关泪线  ?lights=0 / ?charLight=0 / ?post=0 关角色三点补光
 *   ?eyeScale=1.15 眼层整体缩放  ?eyeX= ?eyeY= ?eyeZ=（厘米；+X=角色右、+Y=上、+Z=前）
 *   ?eyeSep=（厘米，双眼总间距增量）  ?eyeR=（头单位，虹膜半径，仅校准用）
 *   ?highlight=1.4 高光强度  ?irisOpacity=0.94  ?gazeShift=0.30  ?blinkMin/blinkMax=3/6
 *
 * 安全降级：无 WebGL / 无 THREE / 无 document / 主角未就绪 / 低模 / ?parts=0 / 新头加载中
 * 一律静默跳过或按对应锚点回退，不抛错；加载失败只 warn 一次。
 *
 * 范围：仅本文件 + main.js 最小钩子；不改 tripohero.js / heroparts.js / config.js 等。
 * ============================================================ */

import { CHAR_LOOK, LOOKS } from './config.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * Math.max(0, dt)));

/* ------------------------------------------------------------
 * 眼位锚点（锚点局部空间；单位 = 锚点局部单位）
 *   newHead : 头模型单位（1 头单位 = 0.158 raw = 0.29704 m）；离线光栅实测眼位
 *   oldHead : hero_tripo raw 单位（1 raw = 1.88 m）；config 基线
 *   lowpoly : character.head 局部（米）；眼位球心 z=-0.126、球半径 0.021 → 贴片在 -0.1505
 * irisR = 虹膜半径（锚点局部单位）；其余尺寸均按 irisR 比例生成，详见 buildEye。
 * ------------------------------------------------------------ */
export const EYE_ANCHORS = {
  newHead: { x: 0.2555, y: 0.5205, z: 0.0850, irisR: 0.0170 }, // M62：对齐原画虹膜中心（离线 z-buffer 实测眼表 x≈0.255、虹膜中心 y≈0.5205、z≈±0.085）；M61 的 y=0.5285 偏上 ~0.008（落在上眼睑/眉弓）→ 叠层在真眼上方成「第二只眼」
  oldHead: { x: 0.0770, y: 0.9050, z: 0.0190, irisR: 0.0034 },
  lowpoly: { x: 0.0500, y: 0.0850, z: -0.1505, irisR: 0.0110 }
};

/** 锚点局部 → 世界 的朝向约定 */
const HEAD_AXES = {
  newHead: { forward: [1, 0, 0], up: [0, 1, 0], lateral: 'z' },
  oldHead: { forward: [1, 0, 0], up: [0, 1, 0], lateral: 'z' },
  lowpoly: { forward: [0, 0, -1], up: [0, 1, 0], lateral: 'x' }
};

/* ------------------------------------------------------------
 * URL 参数解析（纯函数，Node 探针可直接测）
 * ------------------------------------------------------------ */
export function parseLookParams(search) {
  const qs = new URLSearchParams(search == null ? '' : String(search));
  const C = (typeof CHAR_LOOK === 'object' && CHAR_LOOK) || {};
  const E = (C && C.eyes) || {};
  const num = (k, d) => { if (!qs.has(k)) return d; const v = Number(qs.get(k)); return Number.isFinite(v) ? v : d; };
  const flag = (k, d) => (qs.has(k) ? qs.get(k) !== '0' : d);
  const iv = Array.isArray(E.interval) ? E.interval : [3, 6];
  const master = flag('charLook', C.enabled !== false);
  const postRaw = qs.get('post');
  const postMode = (postRaw === '0' || postRaw === 'off') ? 'off'
    : (postRaw === 'low' ? 'low' : (postRaw === 'high' ? 'high' : (((C.post && C.post.mode) || 'auto'))));
  return {
    master,
    enabled: master && flag('eyes', false), // M63：默认关 3D 眼层叠片（侧视平面必然突出=第二只眼）；原画眼睛保留，需时 ?eyes=1 开
    blink: flag('blink', E.blink !== false),
    gaze: flag('gaze', E.gaze !== false),
    tearOn: flag('tear', true),
    // 角色三点补光：独立开关（?lights=0 / ?charLight=0）；?post=0 只关后处理，不再连带关灯
    lights: master && flag('lights', true) && flag('charLight', true),
    // 皮肤/发丝材质补丁（FakeSSS / 发丝双层高光）：?skin=0 / ?hair=0 单独关
    skin: master && flag('skin', true),
    hair: master && flag('hair', true),
    // 后处理：?post=0 关；?post=low 低档；?post=high 强制高档；?dof=0 ?bloom=0 ?vignette=0 ?aberration=0 分项关
    postOn: master && postMode !== 'off',
    postMode,
    dofOn: flag('dof', true),
    bloomOn: flag('bloom', true),
    vignetteOn: flag('vignette', true),
    aberrationOn: flag('aberration', true),
    eyeScale: clamp(num('eyeScale', 1), 0.35, 3),
    eyeX: clamp(num('eyeX', 0), -20, 20),      // 厘米：+X = 角色右侧
    eyeY: clamp(num('eyeY', 0), -20, 20),      // 厘米：+Y = 上
    eyeZ: clamp(num('eyeZ', 0), -20, 20),      // 厘米：+Z = 前
    eyeSep: clamp(num('eyeSep', 0), -10, 10),  // 厘米：双眼总间距增量
    eyeR: num('eyeR', 0) > 0 ? clamp(num('eyeR', 0), 0.0005, 0.08) : 0,
    irisOpacity: clamp(num('irisOpacity', E.irisOpacity == null ? 0.94 : E.irisOpacity), 0, 1),
    highlight: clamp(num('highlight', E.highlight == null ? 1 : E.highlight), 0, 3),
    tear: flag('tear', true) ? clamp(num('tear', E.tear == null ? 0.18 : E.tear), 0, 2) : 0,
    gazeShift: clamp(num('gazeShift', E.gazeShift == null ? 0.30 : E.gazeShift), 0, 1.5),
    blinkSquash: clamp(num('blinkSquash', E.blinkSquash == null ? 0.04 : E.blinkSquash), 0, 0.5),
    intervalMin: Math.max(0.5, num('blinkMin', iv[0] == null ? 3 : iv[0])),
    intervalMax: Math.max(0.5, num('blinkMax', iv[1] == null ? 6 : iv[1])),
    closeDur: Math.max(0.02, num('blinkClose', E.close == null ? 0.065 : E.close)),
    holdDur: Math.max(0, num('blinkHold', E.hold == null ? 0.035 : E.hold)),
    openDur: Math.max(0.02, num('blinkOpen', E.open == null ? 0.085 : E.open)),
    doubleChance: clamp(num('doubleChance', E.doubleChance == null ? 0.18 : E.doubleChance), 0, 1),
    doubleGap: Math.max(0.05, num('doubleGap', E.doubleGap == null ? 0.22 : E.doubleGap)),
    seed: String(E.seed || 'char-look'),
    look: null
  };
}

/* ------------------------------------------------------------
 * 可复现随机数（mulberry32 + 字符串 hash）——眨眼/纹理/微动都可复现
 * ------------------------------------------------------------ */
function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------
 * Canvas 程序化贴图
 *   注意：全部只用 2D canvas 基础 API（arc/ellipse/bezier/gradient/composite），
 *   Node 桩（simcheck）里 ctx 为 no-op 也不报错。
 * ------------------------------------------------------------ */
function mkCanvas(w, h) {
  try {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  } catch (e) { return null; }
}
function mkTex(THREE, canvas, opts) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  try {
    if (THREE.sRGBEncoding != null) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
  } catch (e) { /* ignore */ }
  return tex;
}

/** 杏仁形眼裂路径。外眼角在 +X（texture 右侧），内眼角在 -X。 */
function almondPath(ctx, cx, cy, rx, ryT, ryB) {
  ctx.beginPath();
  ctx.moveTo(cx + rx, cy - ryT * 0.12);                            // 外眼角（略高）
  ctx.bezierCurveTo(cx + rx * 0.55, cy - ryT * 1.38, cx - rx * 0.50, cy - ryT * 1.30, cx - rx, cy + ryB * 0.10);
  ctx.bezierCurveTo(cx - rx * 0.50, cy + ryB * 1.26, cx + rx * 0.52, cy + ryB * 1.20, cx + rx, cy - ryT * 0.12);
  ctx.closePath();
}

/** 眼白/眼睑底贴：512×176（对应四边 halfW=2.56R × halfH=0.87R 的贴片；杏仁开口 ≈ 0.625 贴片） */
function makeScleraCanvas(rng) {
  const W = 512, H = 176;
  const c = mkCanvas(W, H); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const cx = W / 2, cy = H / 2;
  const rx = 160, ryT = 56, ryB = 58;

  // —— 眼白主体 ——
  ctx.save();
  almondPath(ctx, cx, cy, rx, ryT, ryB);
  ctx.clip();
  // 基底：暖白，上方略灰（上睑阴影）、下方偏暖
  let g = ctx.createLinearGradient(0, cy - ryT, 0, cy + ryB);
  g.addColorStop(0.00, 'rgb(168,152,142)');
  g.addColorStop(0.28, 'rgb(218,209,199)');
  g.addColorStop(0.62, 'rgb(238,231,221)');
  g.addColorStop(0.86, 'rgb(232,220,207)');
  g.addColorStop(1.00, 'rgb(188,164,150)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 4, rx * 2 + 8, ryT + ryB + 8);
  // 左右角暗部：外眼角偏冷灰，内眼角偏粉（泪阜）
  g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
  g.addColorStop(0.00, 'rgba(132,104,94,0.62)');
  g.addColorStop(0.16, 'rgba(150,122,110,0.28)');
  g.addColorStop(0.42, 'rgba(255,250,240,0.06)');
  g.addColorStop(0.72, 'rgba(255,250,240,0.05)');
  g.addColorStop(0.92, 'rgba(168,132,118,0.34)');
  g.addColorStop(1.00, 'rgba(96,70,62,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 4, rx * 2 + 8, ryT + ryB + 8);
  // 内眼角泪阜（肉粉色小三角）
  g = ctx.createRadialGradient(cx - rx * 0.88, cy + 2, 2, cx - rx * 0.88, cy + 2, 46);
  g.addColorStop(0, 'rgba(206,132,116,0.85)');
  g.addColorStop(0.55, 'rgba(196,126,112,0.42)');
  g.addColorStop(1, 'rgba(196,126,112,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 8, cy - 40, 80, 80);
  // 上睑投影：从眼裂上缘压下来（让眼球有窝进去的层次）
  g = ctx.createLinearGradient(0, cy - ryT * 1.05, 0, cy - ryT * 0.05);
  g.addColorStop(0.00, 'rgba(34,20,17,0.82)');
  g.addColorStop(0.36, 'rgba(52,32,27,0.46)');
  g.addColorStop(0.72, 'rgba(72,48,40,0.16)');
  g.addColorStop(1.00, 'rgba(72,48,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 6, rx * 2 + 8, ryT + 12);
  // 下睑湿润水线：贴近下缘的一道亮弧
  ctx.strokeStyle = 'rgba(255,245,232,0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.78, cy + ryB * 0.50);
  ctx.bezierCurveTo(cx - rx * 0.36, cy + ryB * 0.98, cx + rx * 0.46, cy + ryB * 0.94, cx + rx * 0.86, cy + ryB * 0.10);
  ctx.stroke();
  // 下睑缘淡粉
  ctx.strokeStyle = 'rgba(214,140,124,0.34)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.72, cy + ryB * 0.60);
  ctx.bezierCurveTo(cx - rx * 0.32, cy + ryB * 1.06, cx + rx * 0.44, cy + ryB * 1.02, cx + rx * 0.84, cy + ryB * 0.18);
  ctx.stroke();
  // 上缘压暗（睫毛根部阴影）
  g = ctx.createLinearGradient(0, cy - ryT * 1.12, 0, cy - ryT * 0.42);
  g.addColorStop(0, 'rgba(16,9,8,0.92)');
  g.addColorStop(0.55, 'rgba(24,14,12,0.56)');
  g.addColorStop(1, 'rgba(24,14,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 8, rx * 2 + 8, ryT * 0.8 + 8);
  ctx.restore();

  // —— 上睫毛 / 眼线（沿上睑弧线，外眼角拉长上挑）——
  const lash = (w, a, x0, y0, cx1, cy1, cx2, cy2, x1, y1) => {
    ctx.strokeStyle = `rgba(26,16,14,${a})`;
    ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1); ctx.stroke();
  };
  // 主线：内眼角 → 上睑顶 → 外眼角 → 上挑眼尾
  lash(3.0, 0.72, cx - rx * 0.96, cy + 3, cx - rx * 0.55, cy - ryT * 1.22, cx + rx * 0.38, cy - ryT * 1.32, cx + rx * 0.92, cy - ryT * 0.30);
  lash(5.2, 0.92, cx - rx * 0.30, cy - ryT * 1.00, cx + rx * 0.20, cy - ryT * 1.24, cx + rx * 0.66, cy - ryT * 1.12, cx + rx * 1.03, cy - ryT * 0.45);
  lash(4.4, 0.95, cx + rx * 0.55, cy - ryT * 0.94, cx + rx * 0.88, cy - ryT * 0.86, cx + rx * 1.08, cy - ryT * 0.74, cx + rx * 1.20, cy - ryT * 0.86); // 眼尾上挑
  // 睫毛根根：沿上睑外 2/3 向上外散开
  for (let i = 0; i < 26; i++) {
    const u = i / 25;                       // 0=内 → 1=外
    const a = -0.30 + u * 2.28;             // 沿上睑角度
    const bx = cx + Math.cos(Math.PI + a * 0.0) * 0; // 占位（保持简洁）
    const px = cx + (-0.88 + 1.74 * u) * rx;
    const t = (px - cx) / rx;
    const py = cy - ryT * (1.02 + 0.16 * Math.cos(t * 1.35)) + Math.abs(t) * 6;
    const len = 7 + 12 * u + rng() * 7;
    const ang = -Math.PI / 2 - 0.55 + u * 1.25 + (rng() - 0.5) * 0.18;
    ctx.strokeStyle = `rgba(22,13,12,${0.5 + 0.35 * rng()})`;
    ctx.lineWidth = 1.2 + 1.2 * u + rng() * 0.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + Math.cos(ang) * len * 0.5 + 2, py + Math.sin(ang) * len * 0.55, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    ctx.stroke();
  }
  // 下睫毛：外半段几根短细
  for (let i = 0; i < 12; i++) {
    const u = i / 11;
    const px = cx + (0.02 + 0.86 * u) * rx;
    const t = (px - cx) / rx;
    const py = cy + ryB * (0.92 + 0.12 * Math.cos(t * 1.4)) + 2;
    const len = 4 + 5 * rng();
    const ang = Math.PI / 2 - 0.25 + u * 0.35 + (rng() - 0.5) * 0.4;
    ctx.strokeStyle = `rgba(36,22,19,${0.32 + 0.3 * rng()})`;
    ctx.lineWidth = 1.0 + rng() * 0.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    ctx.stroke();
  }
  return c;
}

/**
 * 虹膜贴：256×256（贴片正方形边长 = 2.12R；可见虹膜椭圆 ≈ 2.0R × 1.06R，被上/下睑裁切）
 * 深色角膜缘外环 + 暖棕内环 + 冷灰外环 + 放射纹 + 瞳孔 + 下部暖反光 + 顶部冷反光。
 * 高光不画在这里（由 catch 加色层单独叠加，可随相机/视线微动）。
 */
function makeIrisCanvas(rng) {
  const N = 256;
  const c = mkCanvas(N, N); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const cx = N / 2, cy = N / 2;
  // M62：圆形虹膜（半径 0.47 贴片宽 ≈ 0.996R）；新头 slim 以圆贴片叠在原画虹膜上，由眼窝/眼睑几何自然裁切上下缘。
  // 旧头/低模仍由 _applyEye 把 mesh Y 压到 0.53×（得到原 2R×1.06R 椭圆），外观不变。
  const rx = 0.47 * N, ry = 0.47 * N;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  // 圆内裁剪
  ctx.beginPath(); ctx.arc(0, 0, 1.04, 0, TAU); ctx.closePath(); ctx.clip();

  // 1) 基底：瞳孔缘深棕 → 暖琥珀 → 冷灰青外环 → 深色角膜缘
  let g = ctx.createRadialGradient(0, 0.02, 0.05, 0, 0, 1);
  g.addColorStop(0.00, '#0c0706');
  g.addColorStop(0.16, '#1e120d');
  g.addColorStop(0.32, '#4a2c18');
  g.addColorStop(0.48, '#7d5129');
  g.addColorStop(0.62, '#8a6437');
  g.addColorStop(0.74, '#5f5a48');
  g.addColorStop(0.84, '#3a4a4f');
  g.addColorStop(0.93, '#16242b');
  g.addColorStop(0.98, '#070c0f');
  g.addColorStop(1.00, '#030506');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1.05, 0, TAU); ctx.fill();

  // 2) 下部暖反光（光从下方透进虹膜的琥珀色）
  g = ctx.createRadialGradient(0, 0.42, 0.02, 0, 0.42, 0.82);
  g.addColorStop(0.00, 'rgba(255,214,150,0.56)');
  g.addColorStop(0.42, 'rgba(248,186,112,0.36)');
  g.addColorStop(0.78, 'rgba(210,130,64,0.14)');
  g.addColorStop(1.00, 'rgba(210,130,64,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1.02, 0, TAU); ctx.fill();

  // 3) 顶部冷反光（天光/环境）
  g = ctx.createRadialGradient(0, -0.52, 0.02, 0, -0.52, 0.72);
  g.addColorStop(0.00, 'rgba(176,214,238,0.30)');
  g.addColorStop(0.55, 'rgba(150,196,224,0.16)');
  g.addColorStop(1.00, 'rgba(150,196,224,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1.02, 0, TAU); ctx.fill();

  // 4) 放射纹（暖金 / 冷青 / 暗沟交替）
  const strands = 190;
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * TAU + (rng() - 0.5) * 0.05;
    const r0 = 0.26 + rng() * 0.16;
    const r1 = 0.74 + rng() * 0.24;
    const warm = rng() < 0.58;
    const bright = rng() < 0.42;
    let col;
    if (warm) col = bright ? `rgba(255,212,150,${0.10 + rng() * 0.22})` : `rgba(92,54,26,${0.10 + rng() * 0.16})`;
    else col = bright ? `rgba(168,204,220,${0.08 + rng() * 0.18})` : `rgba(14,18,20,${0.10 + rng() * 0.18})`;
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.008 + rng() * 0.022;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    // 轻微弯曲
    const am = a + (rng() - 0.5) * 0.10;
    ctx.quadraticCurveTo(Math.cos(am) * (r0 + r1) * 0.5, Math.sin(am) * (r0 + r1) * 0.5, Math.cos(a + (rng() - 0.5) * 0.06) * r1, Math.sin(a + (rng() - 0.5) * 0.06) * r1);
    ctx.stroke();
  }
  // 5) 隐窝 / 收缩沟：短暗弧
  for (let i = 0; i < 34; i++) {
    const a = rng() * TAU, r = 0.52 + rng() * 0.30, len = 0.10 + rng() * 0.16;
    ctx.strokeStyle = `rgba(14,10,8,${0.16 + rng() * 0.20})`;
    ctx.lineWidth = 0.016 + rng() * 0.02;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r, a, a + len);
    ctx.stroke();
  }
  // 6) 卷缩轮（瞳孔外围一圈不规则金棕环）
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU + rng() * 0.06;
    const r = 0.34 + rng() * 0.045;
    ctx.fillStyle = `rgba(${210 + rng() * 40 | 0},${160 + rng() * 40 | 0},${90 + rng() * 40 | 0},${0.14 + rng() * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r, 0.05 + rng() * 0.05, 0.018 + rng() * 0.02, a + Math.PI / 2, 0, TAU);
    ctx.fill();
  }
  // 7) 瞳孔：近黑，边缘略透暖棕
  g = ctx.createRadialGradient(0, 0.02, 0.02, 0, 0.02, 0.36);
  g.addColorStop(0.00, 'rgba(0,0,0,1)');
  g.addColorStop(0.72, 'rgba(3,2,2,1)');
  g.addColorStop(0.88, 'rgba(22,12,9,0.94)');
  g.addColorStop(1.00, 'rgba(22,12,9,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0.02, 0.38, 0, TAU); ctx.fill();
  // 瞳孔下缘一点暖色反光（避免死黑）
  ctx.strokeStyle = 'rgba(196,132,76,0.34)';
  ctx.lineWidth = 0.03;
  ctx.beginPath(); ctx.arc(0, 0, 0.33, 0.45, 1.65); ctx.stroke();

  // 8) 角膜缘暗环（外缘更黑，带一点冷青）
  g = ctx.createRadialGradient(0, 0, 0.72, 0, 0, 1.02);
  g.addColorStop(0.00, 'rgba(4,7,9,0)');
  g.addColorStop(0.60, 'rgba(6,10,13,0.34)');
  g.addColorStop(0.88, 'rgba(3,5,7,0.86)');
  g.addColorStop(1.00, 'rgba(0,0,0,0.96)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1.04, 0, TAU); ctx.fill();
  // 角膜缘内缘冷色细亮边
  ctx.strokeStyle = 'rgba(150,182,198,0.20)';
  ctx.lineWidth = 0.022;
  ctx.beginPath(); ctx.arc(0, 0, 0.87, 0, TAU); ctx.stroke();

  ctx.restore();

  // 9) 边缘羽化（椭圆边界 alpha 渐隐，让上/下缘与睫毛底融合）
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  g = ctx.createRadialGradient(0, 0, 0.88, 0, 0, 1.06);
  g.addColorStop(0.00, 'rgba(0,0,0,1)');
  g.addColorStop(0.72, 'rgba(0,0,0,0.98)');
  g.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1.10, 0, TAU); ctx.fill();
  ctx.restore();
  return c;
}

/** 高光贴：128×128 加色。主光斑（左上）+ 副光点 + 下缘反光。 */
function makeCatchCanvas(rng) {
  const N = 128;
  const c = mkCanvas(N, N); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  // 主 catchlight：暖白，中心实、外圈柔
  let g = ctx.createRadialGradient(N * 0.46, N * 0.44, 1, N * 0.46, N * 0.44, N * 0.40);
  g.addColorStop(0.00, 'rgba(255,255,252,0.98)');
  g.addColorStop(0.16, 'rgba(255,253,242,0.94)');
  g.addColorStop(0.34, 'rgba(255,246,222,0.52)');
  g.addColorStop(0.66, 'rgba(255,238,205,0.14)');
  g.addColorStop(1.00, 'rgba(255,238,205,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  // 高光核心（略呈斜椭圆，像角膜上的窗光）
  ctx.save();
  ctx.translate(N * 0.46, N * 0.44);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(255,255,255,0.98)';
  ctx.beginPath(); ctx.ellipse(0, 0, N * 0.105, N * 0.070, 0, 0, TAU); ctx.fill();
  ctx.restore();
  // 副光点（右下小亮点）
  g = ctx.createRadialGradient(N * 0.655, N * 0.635, 0.5, N * 0.655, N * 0.635, N * 0.13);
  g.addColorStop(0.00, 'rgba(232,246,255,0.92)');
  g.addColorStop(0.45, 'rgba(210,236,255,0.42)');
  g.addColorStop(1.00, 'rgba(200,230,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  return c;
}

/** 泪线贴：128×48 加色。下眼睑湿润高光（细长水光 + 两粒碎光）。 */
function makeTearCanvas() {
  const W = 128, H = 48;
  const c = mkCanvas(W, H); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, 0.32);
  let g = ctx.createRadialGradient(0, 0, 1, 0, 0, W * 0.46);
  g.addColorStop(0.00, 'rgba(232,248,255,0.78)');
  g.addColorStop(0.42, 'rgba(206,236,255,0.42)');
  g.addColorStop(1.00, 'rgba(190,228,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, W * 0.47, 0, TAU); ctx.fill();
  ctx.restore();
  // 两粒碎光
  const dots = [[W * 0.31, H * 0.44, 3.6], [W * 0.64, H * 0.56, 4.4], [W * 0.80, H * 0.46, 2.4]];
  for (const [x, y, r] of dots) {
    const g2 = ctx.createRadialGradient(x, y, 0.5, x, y, r * 3.2);
    g2.addColorStop(0, 'rgba(255,255,250,0.92)');
    g2.addColorStop(0.4, 'rgba(220,242,255,0.42)');
    g2.addColorStop(1, 'rgba(200,230,255,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  }
  return c;
}

/** 闭眼上睑贴：384×144 肤色。闭眼时从上方滑下盖住眼裂，底缘带深色睫毛弧。 */
function makeLidCanvas() {
  const W = 384, H = 144;
  const c = mkCanvas(W, H); if (!c) return null;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const cx = W / 2, cy = H / 2;
  const rx = 160, ryT = 56, ryB = 58;

  ctx.save();
  almondPath(ctx, cx, cy, rx, ryT, ryB);
  ctx.clip();
  // 肤色基底（上深下浅，模拟眼皮弧度）
  let g = ctx.createLinearGradient(0, cy - ryT, 0, cy + ryB);
  g.addColorStop(0.00, 'rgb(148,112,96)');
  g.addColorStop(0.30, 'rgb(186,148,130)');
  g.addColorStop(0.62, 'rgb(204,166,147)');
  g.addColorStop(0.86, 'rgb(198,158,139)');
  g.addColorStop(1.00, 'rgb(160,122,106)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 4, rx * 2 + 8, ryT + ryB + 8);
  // 眼球顶起的柔光（中央偏上）
  g = ctx.createRadialGradient(cx - rx * 0.12, cy - ryT * 0.22, 4, cx - rx * 0.12, cy - ryT * 0.22, rx * 0.78);
  g.addColorStop(0.00, 'rgba(244,214,190,0.44)');
  g.addColorStop(0.55, 'rgba(232,196,170,0.16)');
  g.addColorStop(1.00, 'rgba(232,196,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 4, rx * 2 + 8, ryT + ryB + 8);
  // 上缘眼窝阴影
  g = ctx.createLinearGradient(0, cy - ryT * 1.1, 0, cy - ryT * 0.1);
  g.addColorStop(0.00, 'rgba(70,44,34,0.62)');
  g.addColorStop(0.55, 'rgba(96,62,48,0.24)');
  g.addColorStop(1.00, 'rgba(96,62,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy - ryT - 8, rx * 2 + 8, ryT + 10);
  // 下缘淡粉（闭眼睑缘）
  g = ctx.createLinearGradient(0, cy + ryB * 0.25, 0, cy + ryB * 1.05);
  g.addColorStop(0, 'rgba(196,124,108,0)');
  g.addColorStop(0.65, 'rgba(196,124,108,0.34)');
  g.addColorStop(1, 'rgba(120,74,62,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - rx - 4, cy + ryB * 0.2, rx * 2 + 8, ryB + 8);
  ctx.restore();

  // 闭眼睫毛弧（沿下缘，外眼角 +X 略上挑）
  const lash = (w, a, x0, y0, c1x, c1y, c2x, c2y, x1, y1) => {
    ctx.strokeStyle = `rgba(34,21,18,${a})`;
    ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1); ctx.stroke();
  };
  lash(4.2, 0.86, cx - rx * 0.86, cy + ryB * 0.36, cx - rx * 0.46, cy + ryB * 1.04, cx + rx * 0.46, cy + ryB * 1.02, cx + rx * 0.94, cy + ryB * 0.02);
  lash(2.4, 0.62, cx - rx * 0.72, cy + ryB * 0.62, cx - rx * 0.34, cy + ryB * 1.12, cx + rx * 0.40, cy + ryB * 1.10, cx + rx * 0.86, cy + ryB * 0.26);
  // 闭眼睫毛根根（下缘外半段）
  for (let i = 0; i < 15; i++) {
    const u = i / 14;
    const px = cx + (-0.55 + 1.42 * u) * rx;
    const t = (px - cx) / rx;
    const py = cy + ryB * (0.92 + 0.10 * Math.cos(t * 1.4)) + 1;
    const len = 5 + 6 * u + (i % 3) * 1.4;
    const ang = Math.PI / 2 - 0.35 + u * 0.55;
    ctx.strokeStyle = 'rgba(36,22,19,0.62)';
    ctx.lineWidth = 1.4 + u * 0.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    ctx.stroke();
  }
  // 边缘羽化：四周渐隐，和烘焙皮肤融合
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(cx, cy);
  ctx.scale(rx, ryT);
  const gm = ctx.createRadialGradient(0, 0, 0.72, 0, 0, 1.12);
  gm.addColorStop(0.00, 'rgba(0,0,0,1)');
  gm.addColorStop(0.76, 'rgba(0,0,0,1)');
  gm.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = gm;
  ctx.beginPath(); ctx.arc(0, 0, 1.16, 0, TAU); ctx.fill();
  ctx.restore();
  return c;
}

/* ============================================================
 * 轻量后处理管线（不依赖 three 示例 EffectComposer / 外部 passes）
 *   1) scene → rtScene（linear；带 DepthTexture 时供 DOF）
 *   2) bright 提取 → 半分辨率 → 可分离高斯（auto/high 两轮，low 一轮）→ Bloom
 *   3) composite：线性合 bloom → ACES（与 three r149 ACESFilmic 同实现）→ sRGB
 *      → 对比/饱和/暖调 → 暗角 → 轻微色散（径向）→ 抖动去色带
 *   4) 景深：观景（photo）全开 / 对话（talk）轻开 / 跟随时关；?dof=0 关
 * 安全：无 WebGL2 / 无 setRenderTarget（Node 桩）/ 初始化抛错 → 直接退回 renderer.render，
 *       不改变原有画面；?post=0 全程不创建 RT。
 * 性能：默认 1 次场景渲染 + 4 次半分辨率模糊 + 1 次合成（额外 6 个全屏小 pass，无多场景重绘）；
 *       ?post=low → 2 次半分辨率模糊 + 合成、无 DOF；帧率过低由 main.js 调 setPostQuality('low')。
 * ============================================================ */
class CharPost {
  constructor(cl) {
    this.cl = cl;
    this.THREE = cl.THREE;
    this.renderer = cl.renderer || null;
    this.params = cl.params;
    this.P = (CHAR_LOOK && CHAR_LOOK.post) || {};
    this.mode = this.params.postMode || 'auto';
    this.low = this.mode === 'low';
    this.ready = false;
    this.failed = false;
    this.error = null;
    this.w = 0; this.h = 0; this.halfW = 0; this.halfH = 0;
    this.useDepth = false;
    this.rtScene = null; this.rtA = null; this.rtB = null;
    this.mats = null; this.fsScene = null; this.fsCam = null; this.quad = null;
    this.stats = { frames: 0, passes: 0 };
    this._v2 = new this.THREE.Vector2();
    this._initTried = false;
  }

  get supported() {
    const T = this.THREE, r = this.renderer;
    return !!(T && r && typeof r.setRenderTarget === 'function' && typeof r.render === 'function' && T.WebGLRenderTarget);
  }

  setLow(v) { this.low = !!v; }

  _ensure() {
    if (this.ready) return true;
    if (this.failed || this._initTried) return false;
    this._initTried = true;
    try {
      if (!this.supported) { this.failed = true; this.error = 'unsupported renderer (no setRenderTarget)'; return false; }
      const T = this.THREE;
      const R = this.renderer;
      // 半浮点 RT：需要 WebGL2 + EXT_color_buffer_float/half_float；否则 8bit 也能 bloom（高光截到 1.0）
      let halfOK = false;
      if (this.P.halfFloat !== false) {
        const caps = R.capabilities || {};
        let ext = R.extensions;
        // 某些桩没有 extensions.has；尝试 init 后再判
        try { if ((!ext || typeof ext.has !== 'function') && typeof R.init === 'function') ext = R.extensions; } catch (e) { /* ignore */ }
        const has = (n) => !!(ext && typeof ext.has === 'function' && ext.has(n));
        if (caps.isWebGL2 && (has('EXT_color_buffer_float') || has('EXT_color_buffer_half_float'))) halfOK = true;
      }
      this.texType = halfOK ? T.HalfFloatType : T.UnsignedByteType;
      // 贴图/着色器
      this._buildMaterials();
      // 全屏四边形
      this.fsScene = new T.Scene();
      this.fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.mats.comp);
      this.quad.frustumCulled = false;
      this.fsScene.add(this.quad);
      this._ensureRT(true);
      this.ready = true;
      this.failed = false;
      this.error = null;
      return true;
    } catch (e) {
      this.failed = true;
      this.error = String((e && e.message) || e);
      this.ready = false;
      return false;
    }
  }

  _size() {
    const r = this.renderer;
    let w = 0, h = 0;
    try {
      if (typeof r.getDrawingBufferSize === 'function') {
        r.getDrawingBufferSize(this._v2);
        w = this._v2.x | 0; h = this._v2.y | 0;
      }
    } catch (e) { /* ignore */ }
    if (!(w > 0 && h > 0)) {
      const dpr = (typeof r.getPixelRatio === 'function' ? r.getPixelRatio() : 1) || 1;
      const iw = (globalThis.innerWidth || 1280), ih = (globalThis.innerHeight || 720);
      w = Math.round(iw * dpr); h = Math.round(ih * dpr);
    }
    return { w: Math.max(2, w | 0), h: Math.max(2, h | 0) };
  }

  _ensureRT(force = false) {
    if (!this.supported) return;
    const T = this.THREE, P = this.P;
    const { w, h } = this._size();
    if (!force && this.w === w && this.h === h && this.rtScene) return;
    this.w = w; this.h = h;
    this.halfW = Math.max(2, Math.floor(w / 2)); this.halfH = Math.max(2, Math.floor(h / 2));
    try { if (this.rtScene) this.rtScene.dispose(); if (this.rtA) this.rtA.dispose(); if (this.rtB) this.rtB.dispose(); } catch (e) { /* ignore */ }
    let dt = null;
    this.useDepth = false;
    try {
      if (T.DepthTexture && T.UnsignedIntType != null) {
        dt = new T.DepthTexture(w, h, T.UnsignedIntType);
        dt.minFilter = T.NearestFilter; dt.magFilter = T.NearestFilter;
        this.useDepth = true;
      }
    } catch (e) { dt = null; this.useDepth = false; }
    const base = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: this.texType, depthBuffer: true, stencilBuffer: false };
    if (dt) base.depthTexture = dt;
    this.rtScene = new T.WebGLRenderTarget(w, h, base);
    const small = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: this.texType, depthBuffer: false, stencilBuffer: false };
    this.rtA = new T.WebGLRenderTarget(this.halfW, this.halfH, small);
    this.rtB = new T.WebGLRenderTarget(this.halfW, this.halfH, small);
    if (dt) {
      // 有些版本不会从 options 自动挂 depthTexture；显式再挂一次
      try { if (!this.rtScene.depthTexture) this.rtScene.depthTexture = dt; } catch (e) { /* ignore */ }
    }
  }

  _buildMaterials() {
    const T = this.THREE;
    const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
    const mk = (frag, uniforms) => new T.ShaderMaterial({
      uniforms, vertexShader: VS, fragmentShader: frag,
      depthTest: false, depthWrite: false, transparent: false, toneMapped: false, fog: false
    });
    const bright = mk([
      'uniform sampler2D tScene; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;',
      'void main() {',
      '  vec3 c = texture2D( tScene, vUv ).rgb;',
      '  float br = max( c.r, max( c.g, c.b ) );',
      '  float k = smoothstep( uThreshold, uThreshold + max( 1e-4, uKnee ), br );',
      '  gl_FragColor = vec4( c * k, 1.0 );',
      '}'
    ].join('\n'), {
      tScene: { value: null }, uThreshold: { value: 0.74 }, uKnee: { value: 0.26 }
    });
    const blur = mk([
      'uniform sampler2D tTex; uniform vec2 uDir; varying vec2 vUv;',
      'void main() {',
      '  vec3 c = texture2D( tTex, vUv ).rgb * 0.227027;',
      '  c += texture2D( tTex, vUv + uDir * 1.384615 ).rgb * 0.316216;',
      '  c += texture2D( tTex, vUv - uDir * 1.384615 ).rgb * 0.316216;',
      '  c += texture2D( tTex, vUv + uDir * 3.230769 ).rgb * 0.070270;',
      '  c += texture2D( tTex, vUv - uDir * 3.230769 ).rgb * 0.070270;',
      '  gl_FragColor = vec4( c, 1.0 );',
      '}'
    ].join('\n'), {
      tTex: { value: null }, uDir: { value: new T.Vector2(1 / 640, 0) }
    });
    const comp = mk([
      'uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tDepth;',
      'uniform vec2 uResolution;',
      'uniform float uBloom; uniform float uDof; uniform float uFocus; uniform float uNear; uniform float uFar;',
      'uniform float uExposure; uniform float uContrast; uniform float uSaturation; uniform float uWarm;',
      'uniform float uVignette; uniform float uAberr; uniform float uHasDepth;',
      'varying vec2 vUv;',
      'vec3 RRTAndODTFit( vec3 v ) {',
      '  vec3 a = v * ( v + 0.0245786 ) - 0.000090537;',
      '  vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;',
      '  return a / b;',
      '}',
      'vec3 aces( vec3 color ) {',
      '  const mat3 ACESInputMat = mat3(',
      '    vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ),',
      '    vec3( 0.04823, 0.01566, 0.83777 ) );',
      '  const mat3 ACESOutputMat = mat3(',
      '    vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ),',
      '    vec3( -0.07367, -0.00605, 1.07602 ) );',
      '  color *= uExposure / 0.6;',
      '  color = ACESInputMat * color;',
      '  color = RRTAndODTFit( color );',
      '  color = ACESOutputMat * color;',
      '  return clamp( color, 0.0, 1.0 );',
      '}',
      'vec3 linToSRGB( vec3 v ) {',
      '  v = clamp( v, 0.0, 1.0 );',
      '  return mix( pow( v, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), v * 12.92, vec3( lessThanEqual( v, vec3( 0.0031308 ) ) ) );',
      '}',
      'float linDepth( float d ) {',
      '  float z = d * 2.0 - 1.0;',
      '  return ( 2.0 * uNear * uFar ) / max( 1e-4, uFar + uNear - z * ( uFar - uNear ) );',
      '}',
      'void main() {',
      '  vec2 uv = vUv;',
      '  vec2 c = uv - 0.5;',
      '  vec3 s;',
      '  if ( uAberr > 0.000001 ) {',
      '    vec2 ca = c * uAberr * ( 0.35 + dot( c, c ) * 2.2 );',
      '    s = vec3( texture2D( tScene, uv + ca ).r, texture2D( tScene, uv ).g, texture2D( tScene, uv - ca ).b );',
      '  } else {',
      '    s = texture2D( tScene, uv ).rgb;',
      '  }',
      '  vec3 col = s;',
      '  if ( uDof > 0.005 && uHasDepth > 0.5 ) {',
      '    float z = linDepth( texture2D( tDepth, uv ).x );',
      '    float coc = clamp( ( abs( z - uFocus ) - uFocus * 0.10 ) / max( 0.35, uFocus * 0.85 ), 0.0, 1.0 );',
      '    coc = coc * coc * ( 3.0 - 2.0 * coc ) * uDof;',
      '    if ( coc > 0.015 ) {',
      '      vec2 px = 1.0 / uResolution;',
      '      float r = coc * 7.0;',
      '      vec3 acc = s; float ws = 1.0;',
      '      for ( int i = 0; i < 12; i++ ) {',
      '        float a = float( i ) * 0.5235988 + 0.3;',
      '        float rad = mod( float( i ), 2.0 ) < 0.5 ? r : r * 0.55;',
      '        vec2 o = vec2( cos( a ), sin( a ) ) * rad * px;',
      '        acc += texture2D( tScene, uv + o ).rgb; ws += 1.0;',
      '      }',
      '      col = acc / ws;',
      '    }',
      '  }',
      '  if ( uBloom > 0.001 ) col += texture2D( tBloom, uv ).rgb * uBloom;',
      '  col = aces( col );',
      '  col = linToSRGB( col );',
      '  float l = dot( col, vec3( 0.299, 0.587, 0.114 ) );',
      '  col = mix( vec3( l ), col, uSaturation );',
      '  col = ( col - 0.5 ) * uContrast + 0.5;',
      '  col *= mix( vec3( 1.0 ), vec3( 1.045, 1.0, 0.93 ), uWarm );',
      '  float vig = smoothstep( 1.12, 0.28, length( c ) * 1.36 );',
      '  col *= mix( 1.0, vig, uVignette );',
      '  col = clamp( col, 0.0, 1.0 );',
      '  float n = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );',
      '  col += ( n - 0.5 ) / 255.0;',
      '  gl_FragColor = vec4( col, 1.0 );',
      '}'
    ].join('\n'), {
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null },
      uResolution: { value: new T.Vector2(1280, 720) },
      uBloom: { value: 0.5 }, uDof: { value: 0 }, uFocus: { value: 2.5 }, uNear: { value: 0.1 }, uFar: { value: 270 },
      uExposure: { value: 1.04 }, uContrast: { value: 1.04 }, uSaturation: { value: 1.05 }, uWarm: { value: 0.2 },
      uVignette: { value: 0.22 }, uAberr: { value: 0.0007 }, uHasDepth: { value: 0 }
    });
    this.mats = { bright, blur, comp };
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target || null);
    this.renderer.render(this.fsScene, this.fsCam);
    this.stats.passes++;
    this.stats.frames++;
  }

  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} camera
   * @param {object} env { look, photo, talk, focus }
   * @returns {boolean} true = 已走后处理；false = 调用方应自行 renderer.render
   */
  render(scene, camera, env = {}) {
    if (!camera) return false;
    if (!this._ensure()) return false;
    this._ensureRT(false);
    const T = this.THREE, R = this.renderer;
    const look = env.look === 'guoman' ? 'guoman' : 'wuxia';
    const LC = (LOOKS[look] && LOOKS[look].char) || {};
    const P = this.P, params = this.params;
    const low = this.low || this.mode === 'low';
    const photo = !!env.photo, talk = !!env.talk;
    const bloomStrength = params.bloomOn
      ? ((LC.bloom != null ? LC.bloom : P.bloom) * (photo ? 1.12 : 1.0)) : 0;
    const threshold = LC.bloomThreshold != null ? LC.bloomThreshold : P.bloomThreshold;
    const dofStrength = (params.dofOn && this.useDepth && !low)
      ? (photo ? (LC.dofPhoto != null ? LC.dofPhoto : P.dofPhoto)
        : (talk ? (LC.dofTalk != null ? LC.dofTalk : P.dofTalk) : 0)) : 0;
    const contrast = LC.contrast != null ? LC.contrast : P.contrast;
    const saturation = LC.saturation != null ? LC.saturation : P.saturation;
    const warm = LC.warm != null ? LC.warm : P.warm;
    const vignette = params.vignetteOn
      ? ((LC.vignette != null ? LC.vignette : P.vignette) + (photo ? 0.10 : 0)) : 0;
    const aberr = params.aberrationOn
      ? ((LC.aberration != null ? LC.aberration : P.aberration) * (photo ? 1.5 : 1.0)) : 0;
    const exposure = (typeof R.toneMappingExposure === 'number' ? R.toneMappingExposure : 1) * (P.exposure || 1);
    const passes = low ? 1 : Math.max(1, Math.min(3, (P.blurPasses | 0) || 2));
    const focus = (env.focus > 0.05) ? env.focus : 2.2;
    const prevTM = R.toneMapping, prevEnc = R.outputEncoding;
    let prevRT = null;
    try { if (typeof R.getRenderTarget === 'function') prevRT = R.getRenderTarget(); } catch (e) { prevRT = null; }

    try {
      // 1) 场景 → 线性 RT（关掉 renderer 的 tone mapping；r149 对 RT 仍会应用 renderer.toneMapping）
      R.toneMapping = T.NoToneMapping != null ? T.NoToneMapping : 0;
      try { R.outputEncoding = T.LinearEncoding != null ? T.LinearEncoding : 3000; } catch (e) { /* ignore */ }
      R.setRenderTarget(this.rtScene);
      R.render(scene, camera);

      // 2) bloom：bright → half-res → 可分离高斯
      let bloomTex = null;
      if (bloomStrength > 0.001) {
        const bm = this.mats.bright;
        bm.uniforms.tScene.value = this.rtScene.texture;
        bm.uniforms.uThreshold.value = threshold;
        bm.uniforms.uKnee.value = P.bloomKnee != null ? P.bloomKnee : 0.26;
        this._pass(bm, this.rtA);
        const bl = this.mats.blur;
        for (let i = 0; i < passes; i++) {
          const sp = i === 0 ? 1.0 : 1.65;
          bl.uniforms.tTex.value = this.rtA.texture;
          bl.uniforms.uDir.value.set(sp / this.halfW, 0);
          this._pass(bl, this.rtB);
          bl.uniforms.tTex.value = this.rtB.texture;
          bl.uniforms.uDir.value.set(0, sp / this.halfH);
          this._pass(bl, this.rtA);
        }
        bloomTex = this.rtA.texture;
      }

      // 3) 合成 → 屏幕
      const cm = this.mats.comp;
      const u = cm.uniforms;
      u.tScene.value = this.rtScene.texture;
      u.tBloom.value = bloomTex || this.rtA.texture;
      u.tDepth.value = this.useDepth && this.rtScene.depthTexture ? this.rtScene.depthTexture : null;
      u.uResolution.value.set(this.w, this.h);
      u.uBloom.value = bloomStrength;
      u.uDof.value = dofStrength;
      u.uFocus.value = focus;
      u.uNear.value = camera.near || 0.1;
      u.uFar.value = camera.far || 270;
      u.uExposure.value = exposure;
      u.uContrast.value = contrast;
      u.uSaturation.value = saturation;
      u.uWarm.value = warm;
      u.uVignette.value = vignette;
      u.uAberr.value = aberr;
      u.uHasDepth.value = (dofStrength > 0.001 && this.useDepth) ? 1 : 0;
      this._pass(cm, null);

      // 4) 还原 renderer 状态
      R.toneMapping = prevTM;
      try { R.outputEncoding = prevEnc; } catch (e) { /* ignore */ }
      if (prevRT) R.setRenderTarget(prevRT);
      return true;
    } catch (e) {
      try { R.toneMapping = prevTM; R.outputEncoding = prevEnc; R.setRenderTarget(prevRT || null); } catch (e2) { /* ignore */ }
      this.error = String((e && e.message) || e);
      this.failed = true;
      this.ready = false;
      return false;
    }
  }

  getInfo(env = {}) {
    const low = this.low || this.mode === 'low';
    return {
      mode: this.mode, low, supported: this.supported, ready: this.ready, failed: this.failed, error: this.error,
      size: [this.w, this.h], half: [this.halfW, this.halfH], depth: this.useDepth,
      frames: this.stats.frames, passes: this.stats.passes,
      last: { photo: !!env.photo, talk: !!env.talk }
    };
  }
}

/* ------------------------------------------------------------
 * 眨眼时间线（纯函数，探针直接测）
 * 返回 0..1 的闭合量：close 段 0→1，hold 段保持 1，open 段 1→0。
 * ------------------------------------------------------------ */
export function blinkAmountAt(t, closeDur, holdDur, openDur) {
  if (t <= 0) return 0;
  const c = Math.max(1e-4, closeDur), h = Math.max(0, holdDur), o = Math.max(1e-4, openDur);
  if (t < c) return sstep(t / c);
  if (t < c + h) return 1;
  if (t < c + h + o) return 1 - sstep((t - c - h) / o);
  return 0;
}
export function blinkDuration(closeDur, holdDur, openDur) {
  return Math.max(1e-4, closeDur) + Math.max(0, holdDur) + Math.max(1e-4, openDur);
}

/* ------------------------------------------------------------
 * CharLook 主体
 * ------------------------------------------------------------ */
export class CharLook {
  /**
   * @param {object} opts { scene, search?, seed?, THREE? }
   *   可与 main.js 的 charLook.init(scene, hero) 两段式配合；构造时传 scene 即完成初始化。
   */
  constructor(opts = {}) {
    this.THREE = opts.THREE || globalThis.THREE || null;
    this.scene = opts.scene || null;
    this.renderer = opts.renderer || null;   // 后处理用；Node 桩不传 → 自动退回直接渲染
    this.camera = opts.camera || null;       // 备用相机（render 未传时）
    this.search = opts.search != null ? String(opts.search)
      : ((globalThis.location && globalThis.location.search) || '');
    this.params = parseLookParams(this.search);
    this.enabled = !!(this.params.enabled && this.THREE && this.scene);
    this.mode = null;              // newHead | oldHead | lowpoly
    this.time = 0;
    this.frames = 0;
    this._errCount = 0;
    this._warned = false;
    this.gazeX = 0; this.gazeY = 0;
    this.anchorWorld = null;
    this.anchorMode = null;
    this.eyes = [];
    this.root = null;
    this.lights = null;
    // 后处理 / 角色材质补丁（FakeSSS / 发丝高光）状态
    this.post = null;
    this.look = 'wuxia';
    this.photo = false;
    this.talk = false;
    this._focusDist = 0;
    this._matList = null;
    this._matHero = null;
    this._matDiscoverAt = -9;
    this._matApplied = false;

    // 随机序列：纹理 / 眨眼 / 微动各用独立流，避免相互影响
    this._rngBlink = mulberry32(hashStr(this.params.seed + ':blink'));
    this._blink = {
      active: false, t: 0, amount: 0,
      wait: this._randInterval(),          // 首次眨眼也落在 3~6s
      queue: 0
    };
    this._tmp = { v1: null, v2: null, v3: null, m1: null };

    try {
      if (this.enabled) this._build();
      if (this.params.lights && this.THREE && this.scene) this._buildLights();
    } catch (e) {
      this.enabled = false;
      this._warnOnce('init failed', e);
    }
  }

  /** main.js 两段式钩子：构造时不传 scene 时可在场景就绪后调用 init(scene, hero) */
  init(scene, hero) {
    if (this.scene === scene && this.enabled) { if (hero) this._heroSeen = hero; return this; }
    this.scene = scene || this.scene;
    this.THREE = this.THREE || globalThis.THREE || null;
    this.enabled = !!(this.params.enabled && this.THREE && this.scene);
    try {
      if (this.enabled && !this.root) this._build();
      if (this.params.lights && !this.lights) this._buildLights();
    } catch (e) { this.enabled = false; this._warnOnce('init failed', e); }
    return this;
  }

  _warnOnce(msg, e) {
    if (this._warned) return;
    this._warned = true;
    try { console.warn('[char_look] ' + msg + '（已安全降级，不影响游戏）', e && (e.message || e)); } catch (_) { /* ignore */ }
  }

  _randInterval() {
    const a = this.params.intervalMin, b = Math.max(a, this.params.intervalMax);
    return a + this._rngBlink() * (b - a);
  }

  /* -------------------- 构建眼层 -------------------- */
  _build() {
    const THREE = this.THREE;
    this.root = new THREE.Group();
    this.root.name = 'QY_CharLookEyes';
    this.root.matrixAutoUpdate = false;
    this.root.renderOrder = 40;

    const seed = hashStr(this.params.seed);
    const texSclera = mkTex(THREE, makeScleraCanvas(mulberry32(seed + 11)));
    const texIris = mkTex(THREE, makeIrisCanvas(mulberry32(seed + 23)));
    const texCatch = mkTex(THREE, makeCatchCanvas(mulberry32(seed + 37)));
    const texTear = mkTex(THREE, makeTearCanvas());
    const texLid = mkTex(THREE, makeLidCanvas());

    const unit = new THREE.PlaneGeometry(1, 1);
    const mkMat = (map, o) => {
      const m = new THREE.MeshBasicMaterial(Object.assign({
        map, transparent: true, depthWrite: false, depthTest: true,
        side: THREE.DoubleSide, toneMapped: false, fog: false
      }, o || {}));
      return m;
    };
    const irisMat = mkMat(texIris, { opacity: this.params.irisOpacity, blending: THREE.NormalBlending, toneMapped: false });
    const scleraMat = mkMat(texSclera, { opacity: 1, blending: THREE.NormalBlending, toneMapped: true });
    const catchMat = mkMat(texCatch, { opacity: this.params.highlight, blending: THREE.AdditiveBlending, toneMapped: false });
    const tearMat = mkMat(texTear, { opacity: this.params.tear, blending: THREE.AdditiveBlending, toneMapped: false });
    const lidMat = texLid
      ? new THREE.MeshStandardMaterial({
          map: texLid, transparent: true, depthWrite: false, depthTest: true,
          side: THREE.DoubleSide, roughness: 0.86, metalness: 0.0,
          color: 0xffffff, toneMapped: true
        })
      : mkMat(null, { color: 0xc09a85, opacity: 0.98 });

    this.materials = { scleraMat, irisMat, catchMat, tearMat, lidMat };
    this.textures = { texSclera, texIris, texCatch, texTear, texLid };

    for (let i = 0; i < 2; i++) {
      const eye = {
        idx: i,
        sclera: new THREE.Mesh(unit, scleraMat),
        iris: new THREE.Mesh(unit, irisMat),
        catch: new THREE.Mesh(unit, catchMat),
        tear: new THREE.Mesh(unit, tearMat),
        lid: new THREE.Mesh(unit, lidMat)
      };
      eye.sclera.renderOrder = 40;
      eye.iris.renderOrder = 41;
      eye.catch.renderOrder = 42;
      eye.tear.renderOrder = 43;
      eye.lid.renderOrder = 50;
      for (const k of ['sclera', 'iris', 'catch', 'tear', 'lid']) {
        eye[k].frustumCulled = false;
        eye[k].visible = false;
        eye[k].matrixAutoUpdate = true;
      }
      eye.catch.visible = false;
      eye.tear.visible = false;
      eye.lid.visible = false;
      this.root.add(eye.sclera, eye.iris, eye.catch, eye.tear, eye.lid);
      this.eyes.push(eye);
    }
    this.scene.add(this.root);
  }

  /* -------------------- 角色跟随三点补光（key/fill/rim） -------------------- */
  _buildLights() {
    const THREE = this.THREE;
    if (!THREE || !this.scene) return;
    const g = new THREE.Group();
    g.name = 'QY_CharLights';
    this.keyLight = new THREE.PointLight(0xffe8cc, 0.5, 3.4, 2);
    this.fillLight = new THREE.PointLight(0xbcd9ff, 0.16, 3.0, 2);
    this.rimLight = new THREE.PointLight(0xd2e9ff, 1.0, 3.6, 2);
    for (const l of [this.keyLight, this.fillLight, this.rimLight]) {
      l.castShadow = false;
      g.add(l);
    }
    this.scene.add(g);
    this.lights = { group: g, key: this.keyLight, fill: this.fillLight, rim: this.rimLight };
    g.visible = true;
  }

  _applyLightLook(look) {
    if (!this.lights) return;
    const L = (LOOKS && LOOKS[look] && LOOKS[look].char) || (LOOKS && LOOKS.wuxia && LOOKS.wuxia.char) || {};
    const c = {
      key: L.key == null ? 0.30 : L.key,
      fill: L.fill == null ? 0.12 : L.fill,
      rim: L.rim == null ? 0.52 : L.rim
    };
    // 系数 → 点光源强度（距离 ~1m、distance 衰减后的有效照度约为直射的 0.4~0.6×）
    this.lights.key.intensity = 1.55 * c.key;
    this.lights.fill.intensity = 1.10 * c.fill;
    this.lights.rim.intensity = 2.30 * c.rim;
  }

  _updateLights(anchor, look, camera) {
    if (!this.lights) return;
    this._applyLightLook(look);
    const THREE = this.THREE;
    const tmp = this._tmp;
    if (!tmp.v1) { tmp.v1 = new THREE.Vector3(); tmp.v2 = new THREE.Vector3(); tmp.v3 = new THREE.Vector3(); tmp.m1 = new THREE.Matrix4(); }
    // 主角胸口位置：眼位下方 ~0.55m；没有锚点时退回相机前方
    let chest;
    if (anchor) {
      chest = tmp.v1.copy(anchor.center).add(tmp.v2.set(0, -0.55, 0));
    } else if (camera) {
      chest = tmp.v1.copy(camera.position);
      const d = tmp.v2.set(0, 0, -1).applyQuaternion(camera.quaternion || new THREE.Quaternion());
      chest.addScaledVector(d, 2.0); chest.y -= 0.4;
    } else {
      this.lights.group.visible = false;
      return;
    }
    this.lights.group.visible = true;
    let right, up, fwd;
    if (camera && camera.matrixWorld) {
      camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements;
      right = tmp.v2.set(e[0], e[1], e[2]);
      up = tmp.v3.set(e[4], e[5], e[6]);
      fwd = new THREE.Vector3(-e[8], -e[9], -e[10]); // 相机朝前
    } else {
      right = tmp.v2.set(1, 0, 0); up = tmp.v3.set(0, 1, 0); fwd = new THREE.Vector3(0, 0, -1);
    }
    const L = this.lights;
    // key：相机右上方、贴近镜头侧（面光）
    L.key.position.copy(chest).addScaledVector(fwd, -0.85).addScaledVector(right, 0.62).addScaledVector(up, 0.55);
    // fill：相机左下方（冷补光，压暗部）
    L.fill.position.copy(chest).addScaledVector(fwd, -0.75).addScaledVector(right, -0.85).addScaledVector(up, 0.10);
    // rim：角色背后上方（勾轮廓）
    L.rim.position.copy(chest).addScaledVector(fwd, 1.05).addScaledVector(right, -0.38).addScaledVector(up, 0.85);
  }

  /* -------------------- 锚点解析 -------------------- */
  _resolveAnchor(hero) {
    if (!hero) return null;
    const THREE = this.THREE;
    const tmp = this._tmp;
    if (!tmp.v1) { tmp.v1 = new THREE.Vector3(); tmp.v2 = new THREE.Vector3(); tmp.v3 = new THREE.Vector3(); tmp.m1 = new THREE.Matrix4(); }

    // 1) 新头：QY_HeroHead（挂 mixamorigHead 骨；矩阵随骨骼动画更新）
    let rig = (hero.parts && hero.parts.headRig) || null;
    if (!rig && this.scene && this.scene.getObjectByName) {
      try { rig = this.scene.getObjectByName('QY_HeroHead'); } catch (e) { rig = null; }
    }
    if (rig && rig.parent && rig.matrixWorld) {
      try { rig.updateWorldMatrix(true, false); } catch (e) { /* ignore */ }
      return this._anchorFromMatrix('newHead', rig.matrixWorld);
    }
    // 2) 旧头：hero.model（raw 模型空间）
    if (hero.bones && hero.bones.Head && hero.model && hero.model.matrixWorld) {
      try { hero.model.updateWorldMatrix(true, false); } catch (e) { /* ignore */ }
      return this._anchorFromMatrix('oldHead', hero.model.matrixWorld);
    }
    // 3) 低模：character.head
    if (hero.head && hero.head.matrixWorld) {
      try { hero.head.updateWorldMatrix(true, false); } catch (e) { /* ignore */ }
      return this._anchorFromMatrix('lowpoly', hero.head.matrixWorld);
    }
    return null;
  }

  _anchorFromMatrix(mode, mat) {
    const THREE = this.THREE;
    const e = mat.elements;
    const fwd = new THREE.Vector3(e[0], e[1], e[2]);
    const up = new THREE.Vector3(e[4], e[5], e[6]);
    const lat = new THREE.Vector3(e[8], e[9], e[10]);
    const S = fwd.length() || 1e-6;
    fwd.normalize(); up.normalize();
    // 锚点中心（两眼连线中点，用于角色补光瞄准胸口/面部）
    const A = EYE_ANCHORS[mode];
    const center = new THREE.Vector3();
    if (mode === 'lowpoly') center.set(0, A.y, A.z);
    else center.set(A.x, A.y, 0);
    center.applyMatrix4(mat);
    return { mode, matrix: mat.clone(), scale: S, axF: fwd, axU: up, axL: lat.normalize(), center };
  }

  /* -------------------- 每帧更新 -------------------- */
  /**
   * @param {number} dt 秒
   * @param {object} ctx { hero, camera, look, photo, talk }
   */
  update(dt, ctx = {}) {
    const THREE = this.THREE;
    if (!THREE) return;
    dt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
    this.time += dt;
    this.frames++;
    const hero = ctx.hero || this._heroSeen || null;
    const camera = ctx.camera || null;
    const look = ctx.look === 'guoman' ? 'guoman' : 'wuxia';
    this.look = look;
    this.photo = !!ctx.photo;
    this.talk = !!ctx.talk;
    const params = this.params;

    // 皮肤/发丝材质补丁（FakeSSS / 发丝双层高光；?skin=0 / ?hair=0 可关）；低模无 standard 材质 → 自动跳过
    try { if (params.skin || params.hair) this._tuneHero(hero, look); } catch (e) { /* 材质补丁失败不影响眼层 */ }

    try {
      if (!this.enabled || !this.root) {
        // 关眼层时仍可保留补光（?eyes=0 只关眼睛）；charLook=0 则全关
        if (params.lights && this.lights) {
          const anch = this._resolveAnchor(hero);
          this._updateLights(anch, look, camera);
          this._focusDist = (camera && anch) ? camera.position.distanceTo(anch.center) : 0;
        }
        return;
      }
      const anch = this._resolveAnchor(hero);
      this._updateLights(anch, look, camera);
      if (!anch) {
        this._hideEyes(); this.anchorMode = null;
        this._focusDist = (camera && hero && hero.group) ? camera.position.distanceTo(hero.group.position) + 1.45 : 0;
        return;
      }

      // —— 锚点 → 世界朝向基 ——
      const T = this._tmp;
      // 角色脸朝前 F（世界）、上 U、脸颊右侧 R（= F×U）
      const axes = HEAD_AXES[anch.mode];
      const F = T.v1.copy(anch.axF).multiplyScalar(axes.forward[0] + axes.forward[1] + axes.forward[2]);
      const U = T.v2.copy(anch.axU);
      // 归一（防御）
      if (F.lengthSq() < 1e-12) F.set(0, 0, -1);
      F.normalize();
      // U 需与 F 正交化（骨骼可能有微小扭转）
      U.addScaledVector(F, -U.dot(F));
      if (U.lengthSq() < 1e-12) U.set(0, 1, 0);
      U.normalize();
      const R = new THREE.Vector3().crossVectors(F, U); // 角色右 = 观察者左（面向角色时）
      // 贴片局部坐标：+X = U×F = 角色左/观察者右；+Y = up；+Z = forward
      const localX = new THREE.Vector3().crossVectors(U, F).normalize();

      const S = anch.scale || 1;
      const A = EYE_ANCHORS[anch.mode];
      const eyeScale = params.eyeScale;
      const irisR = (params.eyeR > 0 ? params.eyeR : A.irisR) * eyeScale;
      // 世界尺度：1 锚点单位 = S 米
      const Rm = irisR * S; // 虹膜半径（世界米）

      // 眨眼闭合量
      const amt = params.blink ? this._advanceBlink(dt) : 0;
      this._blink.amount = amt;
      const openK = 1 - amt;

      // 视线：相机相对每只眼的方向 → 局部偏移（米 clamp 后换回锚点单位）
      const camPos = new THREE.Vector3();
      if (camera && camera.getWorldPosition) camera.getWorldPosition(camPos);
      else if (camera && camera.position) camPos.copy(camera.position);
      else camPos.set(0, 1.6, -4);
      const camDir = new THREE.Vector3();
      const eyeWorld = new THREE.Vector3();
      const tmpV = new THREE.Vector3();
      const shiftMax = params.gazeShift * irisR;

      // 每只眼的锚点局部坐标
      // 眼位（锚点局部）
      const sepLocal = (params.eyeSep / 100) / S;   // cm→m→锚点单位（总间距增量）
      const dxLocal = (params.eyeX / 100) / S;
      const dyLocal = (params.eyeY / 100) / S;
      const dzLocal = (params.eyeZ / 100) / S;
      const isLow = anch.mode === 'lowpoly';
      const latKey = axes.lateral; // 'z' | 'x'

      for (let i = 0; i < 2; i++) {
        const eye = this.eyes[i];
        const sign = i === 0 ? 1 : -1; // 沿 lateral 轴：+ 为角色右（观察者左）
        const lp = new THREE.Vector3(A.x, A.y, A.z);
        if (latKey === 'z') {
          lp.z = sign * (A.z + sepLocal * 0.5) + dxLocal;
          lp.x += dzLocal;
          lp.y += dyLocal;
        } else {
          lp.x = sign * (A.x + sepLocal * 0.5) + dxLocal;
          lp.y += dyLocal;
          lp.z -= dzLocal;
        }
        eyeWorld.copy(lp).applyMatrix4(anch.matrix);

        // 视线目标（以每只眼各自位置算，产生轻微会聚）
        let tx = 0, ty = 0;
        if (params.gaze && camera) {
          camDir.copy(camPos).sub(eyeWorld);
          const dist = camDir.length();
          if (dist > 0.08) {
            camDir.multiplyScalar(1 / dist);
            const z = camDir.dot(F);
            if (z > 0.12) {
              const x = camDir.dot(localX);   // 局部 +X = 观察者右；相机在观察者右 → 瞳孔向 +X
              const y = camDir.dot(U);
              const yaw = Math.atan2(x, z);
              const pitch = Math.atan2(y, Math.sqrt(x * x + z * z));
              // 相机在观察者右（x>0）→ 瞳孔向 +X；相机在上（y>0）→ 瞳孔向上 +Y
              const nx = clamp(yaw / 0.62, -1, 1);
              const ny = clamp(pitch / 0.42, -1, 1);
              tx = nx * shiftMax;
              ty = ny * shiftMax * 0.80;
            }
          }
        }
        if (params.gaze) {
          // 极缓的注视微漂（呼吸/微扫视），避免「死盯」
          const ph = i * 1.7 + 0.6;
          tx += (Math.sin(this.time * 0.62 + ph) * 0.08 + Math.sin(this.time * 1.31 + ph * 2.1) * 0.045) * irisR;
          ty += (Math.cos(this.time * 0.54 + ph * 1.4) * 0.06 + Math.sin(this.time * 1.12 + ph) * 0.03) * irisR;
        }
        // 平滑（两个眼共用平滑值会略省；这里每眼独立更自然）
        if (!eye.gx) { eye.gx = 0; eye.gy = 0; }
        eye.gx = damp(eye.gx, tx, 6.5, dt);
        eye.gy = damp(eye.gy, ty, 6.5, dt);
        // 限制最大偏移（含微漂不过界）
        const gl = Math.hypot(eye.gx, eye.gy);
        const maxShift = params.gazeShift * irisR * 1.25 + 1e-9;
        if (gl > maxShift) { eye.gx *= maxShift / gl; eye.gy *= maxShift / gl; }

        // 眼根朝向：局部 +X = 观察者右、+Y = 上、+Z = 前（纯旋转；尺寸/偏移再乘锚点世界尺度 S）
        const basis = new THREE.Matrix4().makeBasis(localX, U, F);
        if (!eye._basis) eye._basis = new THREE.Quaternion();
        eye._basis.setFromRotationMatrix(basis);
        eye._pos = eye._pos || new THREE.Vector3();
        eye._pos.copy(eyeWorld);
        // 镜像：外侧睫毛翅在外眼角。锚点 lateral 坐标 > 0 的眼 = 角色右 = 观察者左 → 外眼角在贴片 -X → 需镜像。
        const mirror = latKey === 'z' ? (A.z > 0) : (A.x > 0);
        this._applyEye(eye, S, irisR, mirror, eye.gx, eye.gy, amt, openK, params, anch.mode === 'newHead');
      }

      // root 保持单位矩阵（仅作为子节点容器）；若被外部移动则重置
      this.root.matrix.identity();
      this.root.matrixWorldNeedsUpdate = true;
      this.root.visible = true;
      // 记录供调试/探针
      this.anchorMode = anch.mode;
      this._anchorCenter = this._anchorCenter || new THREE.Vector3();
      this._anchorCenter.copy(eyeWorld);
      this._eyeWorldOut = this._eyeWorldOut || [new THREE.Vector3(), new THREE.Vector3()];
      this._eyeWorldOut[0].copy(this.eyes[0]._pos || eyeWorld);
      if (this.eyes[1]._pos) this._eyeWorldOut[1].copy(this.eyes[1]._pos);
      this._irisRWorld = Rm;
      this._anchorScale = S;
      // 景深对焦距离：相机 → 双眼中点（观景/对话时焦平面落在脸上）
      if (camera) {
        try {
          const mid = new THREE.Vector3().copy(this._eyeWorldOut[0]).add(this._eyeWorldOut[1]).multiplyScalar(0.5);
          this._focusDist = camera.position.distanceTo(mid);
        } catch (e) { /* ignore */ }
      }
      // 记录灯所需胸口位置（用眼位中点近似）
      if (!anch.center) anch.center = new THREE.Vector3();
      anch.center.copy(this._eyeWorldOut[0]).add(this._eyeWorldOut[1]).multiplyScalar(0.5);
      // 供 next frame 的灯（本帧灯已更新过，用上一帧/兜底）
    } catch (e) {
      this._errCount++;
      if (this._errCount <= 1) this._warnOnce('update failed', e);
      this._hideEyes();
    }
  }

  /**
   * 把一只眼的 5 层 mesh 摆到世界位置：
   * 所有 mesh 直接挂在 root（root 位于世界原点、单位矩阵），所以 mesh 的 position/quaternion 即世界位姿。
   */
  _applyEye(eye, S, irisR, mirror, gx, gy, amt, openK, params, slim) {
    const THREE = this.THREE;
    const pos = eye._pos || new THREE.Vector3();
    const q = eye._basis || new THREE.Quaternion();
    // 注意：贴片局部坐标轴：+X = 观察者右、+Y = 上、+Z = 前；mesh 位置 = 眼位 + 局部偏移（旋转后的世界向量）
    // 由于 mesh 直接挂在 root（世界=局部），用四元数把局部偏移转世界。
    const off = new THREE.Vector3();
    const toWorld = (lx, ly, lz) => off.set(lx, ly, lz).applyQuaternion(q).multiplyScalar(S);
    const setMesh = (mesh, lx, ly, lz, sx, sy, mirrorX) => {
      toWorld(lx, ly, lz);
      mesh.position.copy(pos).add(off);
      mesh.quaternion.copy(q);
      mesh.scale.set(sx * S * (mirrorX ? -1 : 1), sy * S, 1);
      mesh.visible = true;
    };

    // 尺寸（锚点局部单位；乘 S 后由 root/mesh 世界缩放体现）
    const scleraHalfW = 2.56 * irisR, scleraHalfH = 0.87 * irisR;
    const irisHalf = 1.06 * irisR;                 // 正方形边 2.12R
    const catchHalfW = 0.65 * irisR, catchHalfH = 0.55 * irisR;
    const tearHalfW = 1.55 * irisR, tearHalfH = 0.30 * irisR;
    const lidHalfW = 2.05 * irisR, lidHalfH = 0.82 * irisR;

    // 1) 眼白/眼睑底贴（新头 slim：原画已有眼白/眼型，不再叠大平面，避免斜看时浮出"第二只眼"）
    if (slim) { eye.sclera.visible = false; } else { setMesh(eye.sclera, 0, 0, 0, scleraHalfW * 2, scleraHalfH * 2, mirror); }

    // 2) 虹膜：随视线移动（局部 XY）；眨眼时纵向压扁（绕中心）
    //    新头 slim：圆虹膜（贴图已画圆，Y 不压）→ 完整盖住原画虹膜，由眼窝几何自然裁切；
    //    旧头/低模：Y 压 0.53× → 仍是旧版 2R×1.06R 椭圆，外观不变。
    const irisSy = lerp(1, params.blinkSquash, amt);
    const irisY = slim ? 1 : 0.53;
    setMesh(eye.iris, gx, gy, 0.0007, irisHalf * 2, irisHalf * 2 * irisY * irisSy, false);
    eye.iris.visible = amt < 0.995;

    // 3) 高光：位于观察者左上（局部 -X, +Y），随视线 1.35× + 微动
    const hx = -0.34 * irisR + gx * 1.35 + Math.sin(this.time * 0.83 + 0.7) * 0.05 * irisR;
    const hy = 0.24 * irisR + gy * 1.20 + Math.cos(this.time * 0.67 + 1.9) * 0.04 * irisR;
    setMesh(eye.catch, hx, hy, 0.0013, catchHalfW * 2, catchHalfH * 2, false);
    eye.catch.material.opacity = params.highlight * Math.pow(openK, 0.6);
    eye.catch.visible = amt < 0.86 && params.highlight > 0.001;

    // 4) 泪线：下眼睑湿润高光（加色微闪；闭眼/眨眼时隐去）
    //    新头 slim 收紧到眼裂内（y=-0.36R），否则贴到眼窝外/脸颊上成一道蓝痕
    if (params.tear > 0.001) {
      const shimmer = 0.82 + 0.18 * Math.sin(this.time * 2.05 + 0.4);
      const tearY = slim ? -0.36 : -0.60;
      const tearW = slim ? 1.35 : 1.55, tearH = slim ? 0.26 : 0.30;
      setMesh(eye.tear, 0.02 * irisR, tearY * irisR, 0.0010, tearW * irisR * 2, tearH * irisR * 2, false);
      eye.tear.material.opacity = params.tear * openK * shimmer;
      eye.tear.visible = amt < 0.9;
    } else {
      eye.tear.visible = false;
    }

    // 5) 上眼睑：从上方滑下（顶端固定），闭眼时盖住眼裂
    if (amt > 0.002 && params.blink) {
      const s = clamp(amt * 1.05, 0, 1);
      // 顶端固定在 +lidHalfH：中心 y = lidHalfH - lidHalfH*s
      setMesh(eye.lid, 0, lidHalfH * (1 - s) + 0.001, 0.0018, lidHalfW * 2, lidHalfH * 2 * s, mirror);
      eye.lid.visible = true;
    } else {
      eye.lid.visible = false;
    }
  }

  _hideEyes() {
    if (!this.eyes) return;
    for (const e of this.eyes) {
      if (e.sclera) e.sclera.visible = false;
      if (e.iris) e.iris.visible = false;
      if (e.catch) e.catch.visible = false;
      if (e.tear) e.tear.visible = false;
      if (e.lid) e.lid.visible = false;
    }
  }

  /* -------------------- 皮肤/发丝材质补丁（FakeSSS / 发丝双层高光） --------------------
   * 不改贴图、不动几何，只调 MeshStandardMaterial 的光照响应（零 shader 重编译风险）：
   *   皮肤（QY_HeroHead）：roughness↓（柔光/透感）+ 极轻暖色 emissive（暗部红润，近似次表面散射的补暗）
   *   发丝（QY_HeroHair）：roughness↓ + 微 metalness（主 key 高光 + 冷 rim 高光 = 双层高光/边缘光）
   *   身体（QY_TripoHero model，含手/颈/衣）：更轻的同款处理
   * 旧头（?parts=0 无 QY_HeroHead）：hero.model 材质为头+发+衣共用 → 只做轻度处理（不破坏旧观感）
   * world.js 在 guoman 下会周期性重扫 roughness → 本模块每帧重贴（幂等），不会被覆盖。
   * ?skin=0 / ?hair=0 时恢复原始值。
   */
  _tuneHero(hero, look) {
    if (!hero || !this.THREE) return;
    const now = this.time;
    if (this._matHero !== hero || now - (this._matDiscoverAt || -9) > 0.5 || now < (this._matDiscoverAt || 0)) {
      this._matHero = hero;
      this._matDiscoverAt = now;
      this._discoverMats(hero);
    }
    this._applyMatTuning(look);
  }

  _discoverMats(hero) {
    const T = this.THREE;
    if (!T) return;
    const prev = this._matList;
    const prevInfo = this._matInfo || (this._matInfo = new Map());
    const list = [];
    const seen = new Set();
    const add = (root, kind) => {
      if (!root || typeof root.traverse !== 'function') return;
      try {
        root.traverse((o) => {
          if (!o || !o.isMesh || !o.material) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m || !m.isMeshStandardMaterial || seen.has(m)) continue;
            seen.add(m);
            if (!prevInfo.has(m)) {
              prevInfo.set(m, {
                kind: null,
                rough: Number.isFinite(m.roughness) ? m.roughness : 0.9,
                metal: Number.isFinite(m.metalness) ? m.metalness : 0.0,
                emissive: m.emissive ? m.emissive.clone() : null,
                emissiveIntensity: Number.isFinite(m.emissiveIntensity) ? m.emissiveIntensity : 1
              });
            }
            const info = prevInfo.get(m);
            if (info.kind == null || kind === 'hair' || kind === 'skin') info.kind = kind;
            list.push({ m, info });
          }
        });
      } catch (e) { /* ignore */ }
    };
    let g = hero.group || null;
    let headRig = (hero.parts && hero.parts.headRig) || null;
    let hairRig = null;
    try {
      if (!headRig && g && g.getObjectByName) headRig = g.getObjectByName('QY_HeroHead');
      if (g && g.getObjectByName) hairRig = g.getObjectByName('QY_HeroHair');
      if (!headRig && this.scene && this.scene.getObjectByName) headRig = this.scene.getObjectByName('QY_HeroHead');
      if (!hairRig && this.scene && this.scene.getObjectByName) hairRig = this.scene.getObjectByName('QY_HeroHair');
    } catch (e) { /* ignore */ }
    const hasNewHead = !!(headRig || hairRig);
    if (hero.model) add(hero.model, hasNewHead ? 'body' : 'oldhead');
    add(headRig, 'skin');
    add(hairRig, 'hair');
    this._matList = list;
    this._matKinds = { newHead: hasNewHead, head: !!headRig, hair: !!hairRig, n: list.length };
    // 旧列表里消失的材质不清理（页面内材质不销毁），保持幂等
    void prev;
  }

  _applyMatTuning(look) {
    const list = this._matList;
    if (!list || !list.length) { this._matApplied = false; return; }
    const S = (CHAR_LOOK && CHAR_LOOK.shade) || {};
    const LC = (LOOKS && LOOKS[look] && LOOKS[look].char) || {};
    const hairK = LC.hair != null ? LC.hair : (S.hairSheen != null ? S.hairSheen : 1.0);
    const skinOn = !!this.params.skin;
    const hairOn = !!this.params.hair;
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const { m, info } = list[i];
      const kind = info.kind;
      let target = null;
      if (kind === 'hair') {
        if (!hairOn) { this._restoreMat(m, info); continue; }
        target = { rough: 0.52, metal: Math.max(info.metal || 0, 0.12), emis: null };
      } else if (kind === 'skin') {
        if (!skinOn) { this._restoreMat(m, info); continue; }
        target = { rough: 0.78, metal: Math.min(info.metal || 0, 0.20), emis: [0.030, 0.013, 0.008], emisI: 0.55 + 0.45 * hairK };
      } else if (kind === 'oldhead') {
        if (!skinOn) { this._restoreMat(m, info); continue; }
        // 旧头单材质（头+发+衣共用）：只轻调，避免衣料/头发过亮
        target = { rough: 0.86, metal: info.metal || 0, emis: [0.018, 0.008, 0.005], emisI: 0.8 };
      } else if (kind === 'body') {
        if (!skinOn) { this._restoreMat(m, info); continue; }
        target = { rough: 0.88, metal: info.metal || 0, emis: [0.012, 0.006, 0.004], emisI: 0.6 };
      }
      if (!target) continue;
      if (Math.abs((m.roughness || 0) - target.rough) > 1e-4) { m.roughness = target.rough; changed = true; }
      if (Math.abs((m.metalness || 0) - target.metal) > 1e-4) { m.metalness = target.metal; changed = true; }
      if (target.emis && m.emissive) {
        if (Math.abs(m.emissive.r - target.emis[0]) > 1e-4 || Math.abs(m.emissive.g - target.emis[1]) > 1e-4 || Math.abs(m.emissive.b - target.emis[2]) > 1e-4) {
          m.emissive.setRGB(target.emis[0], target.emis[1], target.emis[2]); changed = true;
        }
        if (Math.abs((m.emissiveIntensity == null ? 1 : m.emissiveIntensity) - target.emisI) > 1e-4) {
          m.emissiveIntensity = target.emisI; changed = true;
        }
      }
    }
    this._matApplied = changed || this._matApplied;
  }

  _restoreMat(m, info) {
    if (!info) return;
    if (Number.isFinite(info.rough)) m.roughness = info.rough;
    if (Number.isFinite(info.metal)) m.metalness = info.metal;
    if (info.emissive && m.emissive) m.emissive.copy(info.emissive);
    if (Number.isFinite(info.emissiveIntensity)) m.emissiveIntensity = info.emissiveIntensity;
  }

  /* -------------------- 后处理：渲染入口 -------------------- */
  /** 低帧率降档（main.js 画质自适应时调用；?post=low 等效） */
  setPostQuality(q) {
    const low = q === 'low';
    if (this.post) this.post.setLow(low);
    this._postLow = low;
    return low;
  }

  /**
   * 渲染入口：main.js 用 charLook.render(scene, camera) 替换 renderer.render(scene, camera)。
   * ?post=0 / 无 WebGL / 初始化失败 → 自动退回 renderer.render（与原画面一致）。
   * @returns {boolean} true=后处理已渲染；false=已退回直接渲染
   */
  render(scene, camera) {
    const r = this.renderer || null;
    const cam = camera || this.camera;
    if (!r || typeof r.render !== 'function' || !cam) return false;
    if (!this.params.postOn || this._postDisabled) {
      try { r.render(scene, cam); } catch (e) { /* ignore */ }
      return false;
    }
    try {
      if (!this.post) this.post = new CharPost(this);
      if (this.post.failed) { this._postDisabled = true; }
      if (!this.post.failed) {
        const ok = this.post.render(scene, cam, { look: this.look, photo: this.photo, talk: this.talk, focus: this._focusDist });
        if (ok) return true;
      }
    } catch (e) {
      this._postErr = String((e && e.message) || e);
      this._postDisabled = true;
    }
    try { r.render(scene, cam); } catch (e) { /* ignore */ }
    return false;
  }

  getPostInfo() {
    const P = (CHAR_LOOK && CHAR_LOOK.post) || {};
    return {
      enabled: !!this.params.postOn && !this._postDisabled,
      mode: this.params.postMode,
      low: !!(this._postLow || this.params.postMode === 'low'),
      supported: !!(this.renderer && typeof this.renderer.setRenderTarget === 'function'),
      fallback: !!(this._postDisabled || (this.post && this.post.failed)),
      error: this._postErr || (this.post && this.post.error) || null,
      pipeline: this.post ? this.post.getInfo({ photo: this.photo, talk: this.talk }) : null,
      config: { bloom: P.bloom, threshold: P.bloomThreshold, dofPhoto: P.dofPhoto, dofTalk: P.dofTalk, vignette: P.vignette },
      focus: +((this._focusDist || 0)).toFixed(3)
    };
  }

  /* -------------------- 眨眼状态机 -------------------- */
  _advanceBlink(dt) {
    const P = this.params;
    const B = this._blink;
    if (B.active) {
      B.t += dt;
      const total = blinkDuration(P.closeDur, P.holdDur, P.openDur);
      B.amount = blinkAmountAt(B.t, P.closeDur, P.holdDur, P.openDur);
      if (B.t >= total) {
        B.active = false; B.t = 0; B.amount = 0;
        if (B.queue > 0) {
          B.queue--;
          B.wait = P.doubleGap;
        } else {
          B.wait = this._randInterval();
          if (this._rngBlink() < P.doubleChance) B.queue = 1;
        }
      }
      return B.amount;
    }
    B.wait -= dt;
    if (B.wait <= 0) {
      B.active = true; B.t = 0; B.amount = 0;
      return 0;
    }
    return 0;
  }

  /** 探针/调试：立即触发一次眨眼（返回当前状态） */
  forceBlink(keepQueue = false) {
    const B = this._blink;
    B.active = true; B.t = 0; B.amount = 0;
    if (!keepQueue) B.queue = 0;
    return B;
  }

  /** 探针/调试：把下一次自动眨眼安排到 wait 秒后 */
  scheduleBlink(wait) {
    const B = this._blink;
    if (!B.active) { B.wait = Math.max(0, Number(wait) || 0); B.queue = 0; }
  }

  /** 调试/探针状态快照 */
  getState() {
    const P = this.params;
    const B = this._blink;
    const w = this._eyeWorldOut || [];
    const mode = this.anchorMode;
    return {
      enabled: this.enabled,
      mode,
      look: this.look || null,
      time: +this.time.toFixed(4),
      frames: this.frames,
      errorCount: this._errCount,
      params: {
        enabled: P.enabled, blink: P.blink, gaze: P.gaze, tear: P.tear, lights: P.lights,
        skin: P.skin, hair: P.hair, postOn: P.postOn, postMode: P.postMode,
        dofOn: P.dofOn, bloomOn: P.bloomOn, vignetteOn: P.vignetteOn, aberrationOn: P.aberrationOn,
        eyeScale: P.eyeScale, eyeX: P.eyeX, eyeY: P.eyeY, eyeZ: P.eyeZ, eyeSep: P.eyeSep,
        highlight: P.highlight, irisOpacity: P.irisOpacity, gazeShift: P.gazeShift,
        blinkSquash: P.blinkSquash, closeDur: P.closeDur, holdDur: P.holdDur, openDur: P.openDur,
        interval: [P.intervalMin, P.intervalMax]
      },
      blink: {
        active: B.active, t: +B.t.toFixed(4), amount: +B.amount.toFixed(4),
        wait: +B.wait.toFixed(4), queue: B.queue
      },
      gaze: {
        // x/y/x1/y1 = 眼位局部偏移（世界米；含微漂）；irisRWorld = 虹膜半径（世界米）
        x: +(((this.eyes[0] && this.eyes[0].gx) || 0) * (this._anchorScale || 1)).toFixed(6),
        y: +(((this.eyes[0] && this.eyes[0].gy) || 0) * (this._anchorScale || 1)).toFixed(6),
        x1: +(((this.eyes[1] && this.eyes[1].gx) || 0) * (this._anchorScale || 1)).toFixed(6),
        y1: +(((this.eyes[1] && this.eyes[1].gy) || 0) * (this._anchorScale || 1)).toFixed(6),
        irisRWorld: +(this._irisRWorld || 0).toFixed(6),
        maxWorld: +((this._irisRWorld || 0) * P.gazeShift).toFixed(6)
      },
      eyes: w.map((p) => ({ x: +p.x.toFixed(4), y: +p.y.toFixed(4), z: +p.z.toFixed(4) })),
      visible: !!(this.root && this.root.visible && this.eyes[0] && (this.eyes[0].sclera.visible || this.eyes[0].iris.visible)),
      opacity: {
        iris: this.materials ? +this.materials.irisMat.opacity.toFixed(3) : null,
        catch: this.materials ? +this.materials.catchMat.opacity.toFixed(3) : null,
        tear: this.materials ? +this.materials.tearMat.opacity.toFixed(3) : null
      },
      lights: this.lights ? {
        key: +this.lights.key.intensity.toFixed(3),
        fill: +this.lights.fill.intensity.toFixed(3),
        rim: +this.lights.rim.intensity.toFixed(3),
        pos: {
          key: this.lights.key.position.toArray().map((v) => +v.toFixed(3)),
          rim: this.lights.rim.position.toArray().map((v) => +v.toFixed(3))
        }
      } : null,
      // 皮肤/发丝材质补丁：命中的材质数量/类型（低模无 standard 材质 → n=0）
      shade: {
        enabled: !!(P.skin || P.hair), skin: P.skin, hair: P.hair,
        mats: this._matList ? this._matList.length : 0,
        kinds: this._matKinds || null,
        applied: !!this._matApplied
      },
      post: this.getPostInfo()
    };
  }

  dispose() {
    try {
      if (this.root && this.root.parent) this.root.parent.remove(this.root);
      if (this.lights && this.lights.group && this.lights.group.parent) this.lights.group.parent.remove(this.lights.group);
    } catch (e) { /* ignore */ }
    this.enabled = false;
  }
}

/** 便捷工厂：main.js 可 new CharLook({scene}) 或 createCharLook({scene}) */
export function createCharLook(opts) { return new CharLook(opts || {}); }

export default CharLook;
