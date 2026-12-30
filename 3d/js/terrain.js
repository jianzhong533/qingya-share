/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 栖云坞地形与可行走性（纯函数）
 * 这里是 3D 场景的「地脉」：地形高度、溪流、土路、桥、问剑台、田块。
 * 与 three.js 解耦，可在 Node 下直接跑数值/布局自检。
 *
 * M48 扩建：可行走范围 90×76m；地形 156×156m（网格 156 段，约 1m/格），
 * 原核心区坐标/溪流/桥保持不变；新增南/西/北/东岸整平垫层、田块、第二座
 * 松风桥与后山/竹林山势。四周山势起点随 BOUNDS 外推，边界外仍是山/林。
 *
 * A 阶段（M51，青崖宗山门/外门）：
 *   - BOUNDS 北界 z -40 → -92；地形 220×220m、中心北移 z=-28（网格 210 段，约 1.05m/格）
 *     → 覆盖 x[-110,110]、z[-138,82]；北面足够空间做台地 + 山体围合 + 远山。
 *   - 北面（z<-35.5）改用专门地形：南坡从云台（0.16m）沿山脊升到台地（5.0m）；
 *     台地核心 x[-37.2,11.8] × z[-94,-53.8] 整平 y=5.0（外缘 3m 淡出）；
 *     登仙阶 x=-14.6（z -38.9→-54.1，26 步 3 段 2 平台）严格贴合中线高度；
 *     台地左右/北侧按到台地外缘距离抬升成青崖山体（+5.8m/12m，远处继续缓升），
 *     北界外仍封山；山体/台地外沿由松林/竹丛/山石/雾与远山围合，不露地形边。
 *   - 溪流：北面在 z≈-43.6 处以山泉收头（水面没入坡脚石丛），不再穿过宗门台地；
 *     z ≥ -42.5 的既有溪道/桥/岸线完全不变。
 * ============================================================ */

import { ANCHORS, PATHS, BOUNDS, FIELDS, BRIDGES } from './config.js';
import { clamp, lerp, smoothstep, fbm, distToSegment, dist2D } from './utils.js';

export const TERRAIN_SIZE = 232;
export const TERRAIN_SEGMENTS = 210;
/** 地形网格中心（M57：南缘外扩到 z≈92 以覆盖 BOUNDS maxZ=84 + 镇南坡脚；x[-116,116]、z[-140,92]） */
export const TERRAIN_CENTER = { x: 0, z: -24 };
export const WATER_Y = -0.27;
export const STREAM_HALF_BLOCK = 2.05;

/* ============================================================
 * M57 临溪镇（东南）：镇区 / 运河 / 临溪桥 / 码头
 *   镇区 x22..82、z38..78 压平 y=0.16（边缘 5m 柔化）；
 *   运河主体 z29..35、x18..84 水面 y=-0.27，西端与旧溪汇合（x<18 为溪口），
 *   镇口 x31.8..34 有一条南汊（z35..40），临溪桥横跨其上；
 *   码头平台 x45.8..50.2、z34..36.5；木栈桥 x46.9..49.1、z31..34。
 * ============================================================ */
export const TOWN_AREA = { x0: 22, x1: 82, z0: 38, z1: 78, y: 0.16, fade: 5.0 };
export const TOWN_CANAL = {
  x0: 18, x1: 84, z0: 29, z1: 35, waterY: WATER_Y, bedY: -0.82,
  // 水面网格（比水线外扩 0.65m 到岸坡；西端随旧溪水缘）
  meshZ0: 28.35, meshZ1: 35.65, meshX1: 84.65,
  // 镇口南汊（桥下水面）
  inlet: { x0: 31.8, x1: 34.0, z0: 35.0, z1: 40.0, meshX0: 31.15, meshX1: 34.25, meshZ1: 40.65 }
};
/** 临溪桥桥面（与 config.BRIDGES.townBridge 一致：x30.6..35.2, z36..41） */
export const TOWN_BRIDGE = { x0: 30.6, x1: 35.2, z0: 36.0, z1: 41.0, x: 32.9, z: 38.5, halfLen: 2.3, halfWid: 2.5, deckY: 0.34 };
/** 青石码头平台 + 木栈桥（可走面） */
export const TOWN_DOCK = {
  platform: { x0: 45.8, x1: 50.2, z0: 34.0, z1: 36.5, y: 0.18 },
  jetty: { x0: 46.9, x1: 49.1, z0: 31.0, z1: 34.0, y: 0.14 }
};
/** 镇口/桥头整平硬垫层（压过运河岸坡，保证牌坊/桥头不悬空、不落水） */
export const TOWN_PADS = [
  { x0: 34.2, x1: 37.6, z0: 37.5, z1: 46.0 },   // 牌坊台基（西缘即南汊东岸石驳岸）
  { x0: 30.4, x1: 35.3, z0: 40.9, z1: 42.6 }    // 临溪桥南桥头
];
/** 镇区/运河谷地（抑制四周山势 rim，避免镇西/镇北被 5m 山壁围死；范围外仍由 rim 封边） */
export const TOWN_BASIN = { x0: 8, x1: 92, z0: 28, z1: 80, fade: 8.0 };

function rectDistOutside(x, z, r) {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/** 镇区压平权重：矩形内 1，边缘 fade 5m 内平滑到 0 */
export function townAreaWeight(x, z) {
  return 1 - smoothstep(0, TOWN_AREA.fade, rectDistOutside(x, z, TOWN_AREA));
}

/** 是否在镇区矩形内（pad>0 外扩；供植被/山石 keepout） */
export function inTownArea(x, z, pad = 0) {
  return x >= TOWN_AREA.x0 - pad && x <= TOWN_AREA.x1 + pad && z >= TOWN_AREA.z0 - pad && z <= TOWN_AREA.z1 + pad;
}

/** 镇区 + 运河走廊（含桥/码头/岸坡）—— 程序化树/石/草/田 keepout 共用 */
export function inTownClearing(x, z, pad = 0) {
  if (inTownArea(x, z, pad)) return true;
  if (x >= 14 - pad && x <= 88 + pad && z >= 26.5 - pad && z <= 38.5 + pad) return true;
  return false;
}

function inRect(x, z, r, margin = 0) {
  return x >= r.x0 - margin && x <= r.x1 + margin && z >= r.z0 - margin && z <= r.z1 + margin;
}

/** 是否在码头平台/栈桥可走面上 */
export function onTownDock(x, z, margin = 0) {
  return inRect(x, z, TOWN_DOCK.platform, margin) || inRect(x, z, TOWN_DOCK.jetty, margin);
}

/** 码头可走面高度；不在码头返回 null */
export function townDockY(x, z) {
  if (inRect(x, z, TOWN_DOCK.platform, 0.02)) return TOWN_DOCK.platform.y;
  if (inRect(x, z, TOWN_DOCK.jetty, 0.02)) return TOWN_DOCK.jetty.y;
  return null;
}

/**
 * 是否在临溪镇运河水域（blockReason 判水用）。
 * 桥面/码头平台/栈桥可走（返回 false）；旧溪仍由 inStream 管。
 * margin 为外扩（默认 0；blockReason 传 0.2 让玩家在岸边留半步）。
 */
export function inTownCanal(x, z, margin = 0) {
  if (isOnBridge(x, z, 0.05)) return false;
  if (onTownDock(x, z, 0.0)) return false;
  const m = margin;
  // 主体：z 29..35，x 18..84；西端与旧溪汇合（x ≥ 溪心+1.5 也算水域，防在溪口踩水）
  if (z >= 28.35 - m && z <= 35.65 + m) {
    if (x >= Math.min(18, streamCenterX(z) + 1.5) - m && x <= 84.65 + m) return true;
  }
  // 镇口南汊（桥下水面 x31.8..34, z35..40；水线外扩到 31.15..34.25 / z40.65）
  if (z >= 34.8 - m && z <= 40.8 + m && x >= 30.95 - m && x <= 34.3 + m) return true;
  return false;
}

/** 到运河下切区（主体 + 南汊）矩形边界的距离（0=内；供地形着色/岸坡用） */
export function townCanalDist(x, z) {
  const dMain = rectDistOutside(x, z, { x0: 8, x1: 84, z0: 29, z1: 35 });
  const dInlet = rectDistOutside(x, z, { x0: 31.8, x1: 34.0, z0: 35, z1: 40.0 });
  return Math.min(dMain, dInlet);
}

/** 运河下切权重：0=岸上，1=河心；岸坡 1.2m 内收口（水线约在矩形外 0.62m） */
export function townCanalCarve(x, z) {
  return 1 - smoothstep(0, 1.2, townCanalDist(x, z));
}

/** 镇口/桥头硬垫层权重（矩形内 1，外 0.7m 内淡出） */
export function townPadWeight(x, z) {
  let w = 0;
  for (const p of TOWN_PADS) w = Math.max(w, 1 - smoothstep(0, 0.7, rectDistOutside(x, z, p)));
  return w;
}

/** 2.5D streamCx(y) 映射到 3D 的溪流中心线 X(z) */
export function streamCenterX(z) {
  const py = z / 2.2 + 14.0;
  const cx = 18.35 + 1.05 * Math.sin(py * 0.42 + 0.4) + 0.22 * Math.sin(py * 0.95 + 1.1);
  return (cx - 14.5) * 2.2;
}

/* ---------------- 双桥：原溪桥 + 松风桥（M48） ---------------- */
export function bridgeAt(x, z, margin = 0) {
  for (const b of BRIDGES) {
    if (Math.abs(x - b.x) <= b.halfLen + 0.12 + margin && Math.abs(z - b.z) <= b.halfWid + margin) return b;
  }
  return null;
}

export function isOnBridge(x, z, margin = 0) {
  return !!bridgeAt(x, z, margin);
}

/**
 * 桥面高度。桥沿 X 起拱；传 z 时按所在桥取，不传 z 时兼容旧调用（默认为原溪桥）。
 * 两座桥都沿 X 跨溪，故同一套拱形函数通用。
 */
export function bridgeDeckY(x, z) {
  let b = BRIDGES[0];
  if (z !== undefined) b = bridgeAt(x, z, 0.9) || BRIDGES[0];
  const t = clamp((x - (b.x - b.halfLen)) / (2 * b.halfLen));
  return b.deckY + 0.1 * Math.sin(Math.PI * t);
}

/** 到问剑台中心的距离 */
export function distToArena(x, z) {
  return Math.hypot(x - ANCHORS.arena.x, z - ANCHORS.arena.z);
}

/**
 * 到任意土路中心线的最近距离。
 * @param {boolean} [dirtOnly] true 时跳过石板路（stone:true）——土路压平/土色只用土路
 */
export function distToPaths(x, z, dirtOnly = false) {
  let best = 1e9;
  for (const path of PATHS) {
    if (dirtOnly && path.stone) continue;
    const pts = path.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** 到任意石板路（stone:true）中心线的最近距离（A 阶段宗门区） */
export function distToStonePaths(x, z) {
  let best = 1e9;
  for (const path of PATHS) {
    if (!path.stone) continue;
    const pts = path.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/* ---------------- 田块 ---------------- */
/** 点到田块矩形的带符号距离（内部为负；负数越小越靠中心） */
export function fieldDistance(x, z, field) {
  const dx = Math.abs(x - field.x) - field.w / 2;
  const dz = Math.abs(z - field.z) - field.d / 2;
  const ox = Math.max(dx, 0), oz = Math.max(dz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0);
}

/** 到最近田块边界的距离（田内为负） */
export function distToFieldEdge(x, z) {
  let best = 1e9;
  for (const f of FIELDS) {
    const d = fieldDistance(x, z, f);
    if (d < best) best = d;
  }
  return best;
}

/** 是否落在田块内（margin>0 时算上外扩） */
export function inField(x, z, margin = 0) {
  return distToFieldEdge(x, z) <= margin;
}

/* ---------------- 整平垫层 ---------------- */
/** 建筑/地标/田块周边的整平垫层（保证屋基、井台、田垄、亭台不被地形起伏掀翻） */
export const PADS = [
  // 旧核心区（M49：屋身放大后 home/herbHut/school/teaHouse 垫层 r0 +1.2、r1 +1.4）
  { x: ANCHORS.home.x, z: ANCHORS.home.z, r0: 5.8, r1: 9.2 },
  { x: ANCHORS.herbHut.x, z: ANCHORS.herbHut.z, r0: 5.4, r1: 8.6 },
  { x: ANCHORS.school.x, z: ANCHORS.school.z, r0: 6.0, r1: 9.4 },
  { x: ANCHORS.teaHouse.x, z: ANCHORS.teaHouse.z, r0: 5.6, r1: 9.0 },
  { x: ANCHORS.oldTree.x, z: ANCHORS.oldTree.z, r0: 3.6, r1: 6.6 },
  { x: ANCHORS.well.x, z: ANCHORS.well.z, r0: 2.6, r1: 5.2 },
  { x: ANCHORS.garden.x, z: ANCHORS.garden.z, r0: 4.2, r1: 7.0 },
  { x: ANCHORS.glade.x, z: ANCHORS.glade.z, r0: 7.6, r1: 12.0 },
  { x: ANCHORS.medit.x, z: ANCHORS.medit.z, r0: 3.6, r1: 6.8 },
  { x: 6.05, z: ANCHORS.bridge.z, r0: 2.5, r1: 5.0 },
  { x: 13.45, z: ANCHORS.bridge.z, r0: 2.5, r1: 5.0 },
  { x: ANCHORS.gate.x, z: ANCHORS.gate.z, r0: 2.6, r1: 5.2 },

  // M48 村南（M49：农舍 6.3×5.1 / 宗祠 8.0×6.0 后同步放大）
  { x: ANCHORS.farmA.x, z: ANCHORS.farmA.z, r0: 5.8, r1: 9.2 },
  { x: ANCHORS.farmB.x, z: ANCHORS.farmB.z, r0: 5.8, r1: 9.2 },
  { x: ANCHORS.farmC.x, z: ANCHORS.farmC.z, r0: 5.8, r1: 9.2 },
  { x: ANCHORS.ancestral.x, z: ANCHORS.ancestral.z, r0: 6.6, r1: 10.5 },
  { x: ANCHORS.threshing.x, z: ANCHORS.threshing.z, r0: 4.8, r1: 8.2 },

  // M48 村西（M49：竹屋 6.1×5.0）
  { x: ANCHORS.westHut.x, z: ANCHORS.westHut.z, r0: 5.6, r1: 9.0 },
  { x: ANCHORS.orchard.x, z: ANCHORS.orchard.z, r0: 7.0, r1: 10.8 },

  // M48 村北
  { x: ANCHORS.northPavilion.x, z: ANCHORS.northPavilion.z, r0: 4.4, r1: 7.8 },
  { x: ANCHORS.northTrain.x, z: ANCHORS.northTrain.z, r0: 3.8, r1: 6.8 },
  // A 阶段：云台垫层收小（r0 3.6→3.4 / r1 6.6→5.4），北口让给登仙阶起步；台地由 sectNorth 专门整平
  { x: ANCHORS.northView.x, z: ANCHORS.northView.z, r0: 3.4, r1: 5.4 },
  { x: 6.0, z: ANCHORS.northBridge.z, r0: 2.5, r1: 5.0 },
  { x: 14.9, z: ANCHORS.northBridge.z, r0: 2.5, r1: 5.0 },

  // A 阶段：青崖宗台地 / 登仙阶 / 各建筑与演武场（地形主体由 sectNorthHeight 整平；PADS 同步登记，
  // 供植被/摆件/后续系统读取「这里是宗门整平区」）
  { x: -12.7, z: -73.9, r0: 25.0, r1: 29.0 },                                  // 宗门台地（x -37.2..11.8, z -94..-53.8）
  { x: ANCHORS.sectSteps.x, z: ANCHORS.sectSteps.z, r0: 7.0, r1: 10.5 },      // 登仙阶
  { x: ANCHORS.sectGate.x, z: ANCHORS.sectGate.z, r0: 6.4, r1: 10.0 },         // 山门牌坊
  { x: ANCHORS.sectHall.x, z: ANCHORS.sectHall.z, r0: 8.0, r1: 12.0 },         // 外门正殿
  { x: ANCHORS.sectSideHall.x, z: ANCHORS.sectSideHall.z, r0: 6.2, r1: 9.6 },  // 执事堂
  { x: ANCHORS.sectScripture.x, z: ANCHORS.sectScripture.z, r0: 6.6, r1: 10.0 }, // 藏经阁
  { x: ANCHORS.sectDorm.x, z: ANCHORS.sectDorm.z, r0: 8.6, r1: 12.0 },         // 弟子居
  { x: ANCHORS.sectBell.x, z: ANCHORS.sectBell.z, r0: 4.8, r1: 8.0 },          // 钟楼
  { x: ANCHORS.sectArena.x, z: ANCHORS.sectArena.z, r0: 7.4, r1: 11.0 },       // 演武场
  { x: ANCHORS.sectStele.x, z: ANCHORS.sectStele.z, r0: 3.0, r1: 5.6 },        // 试剑石

  // M48 东岸（M49：竹庐 6.1×5.0）
  { x: ANCHORS.eastPond.x, z: ANCHORS.eastPond.z, r0: 4.6, r1: 8.0 },
  { x: ANCHORS.eastHut.x, z: ANCHORS.eastHut.z, r0: 5.6, r1: 9.0 },

  // 田块整平（按外接圆，多留 0.45m；r1 外再缓降）
  ...FIELDS.map((f) => {
    const r0 = Math.hypot(f.w / 2, f.d / 2) + 0.45;
    return { x: f.x, z: f.z, r0, r1: r0 + 3.2 };
  })
];

/* ---------------- 临溪屋基硬垫层（M49） ----------------
 * 放大后的村塾 / 茶坊 / 宗祠台基压到了溪岸坡脚：heightAt 的溪流下切原本最后执行，
 * 会把台基四角切到水面以下（实测村塾后角 -0.69m、茶坊后角 -0.66m、宗祠东南角 -0.27m），
 * 台基悬空、溪水从屋角下穿过。这里给 10 栋屋的台基加一层「硬垫层」：
 * 台基矩形（含 0.25m 压边）内溪流不下切，外扩 0.85m 内平滑过渡；
 * 于是台基下地形恒为整平高度，溪水贴着台基外侧流，不再从台下穿过。 */
const HARD_PADS = ['home', 'herbHut', 'school', 'teaHouse', 'farmA', 'farmB', 'farmC', 'ancestral', 'westHut', 'eastHut']
  .map((k) => {
    const a = ANCHORS[k];
    return { x: a.x, z: a.z, hw: a.w / 2 + 0.54 + 0.25, hd: a.d / 2 + 0.54 + 0.25, yaw: a.yaw };
  });

/** 0~1：当前点落在哪栋屋的台基硬垫层里（1=台基矩形内，向外 0.85m 线性衰减到 0） */
export function hardPadAt(x, z) {
  let best = 0;
  for (const p of HARD_PADS) {
    const dx = x - p.x, dz = z - p.z;
    const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    const qx = Math.abs(lx) - p.hw, qz = Math.abs(lz) - p.hd;
    const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
    if (d < 0.85) best = Math.max(best, 1 - smoothstep(0, 0.85, d));
  }
  return best;
}

/* ============================================================
 * A 阶段：北面青崖宗台地 / 登仙阶（z -35.5 以北）
 *   云台 (-14.6,-36.6, y≈0.16) → 登仙阶 x=-14.6（z -38.9→-54.1，26 步 3 段 2 平台）
 *   → 台地 y=5.0（核心 x -37.2..11.8, z -94..-53.8，外缘 3m 淡出）
 *   台地之外：按到台地外缘的距离抬升（+5.8m / 12m，再远处每 1m 缓升 0.12m，封顶 +5m），
 *   南坡两翼同理按横向外距抬升；北界外仍是山体（z<-94 继续抬升），不露地形边。
 * ============================================================ */
export const SECT_TERRACE = {
  y: 5.0,
  x0: -37.2, x1: 11.8, z0: -94.0, z1: -53.8,
  fade: 3.0,
  southZ: -35.5,           // 南坡基准起点（z=-35.5 处 0.16m）；与旧地形在 z -38..-40.5 平滑衔接（云台/北口保持 0.16）
  // 登仙阶：26 步（8 + 9 + 9），踏步 0.50m、级高 (5.0-0.16)/26 ≈ 0.186154m；两处平台各 1.1m
  stair: {
    x: -14.6, core: 1.9, fade: 3.2, halfW: 3.6,
    south: -38.9, north: -54.1,
    startY: 0.16, endY: 5.0,
    tread: 0.5, steps: 26,
    flights: [
      { z0: -38.9, z1: -42.9, y0: 0.16, steps: 8 },
      { z0: -44.0, z1: -48.5, y0: 1.64923, steps: 9 },
      { z0: -49.6, z1: -54.1, y0: 3.32461, steps: 9 }
    ],
    landings: [
      { z0: -42.9, z1: -44.0, y: 1.64923 },
      { z0: -48.5, z1: -49.6, y: 3.32461 }
    ]
  }
};

/** 宗门区石作铺地矩形（x0..x1, z0..z1；顶面 y≈5.04）—— buildSect 铺地与植被避让共用 */
export const SECT_PAVING = [
  { id: 'plaza', x0: -25.0, x1: -4.8, z0: -74.6, z1: -54.0 },       // 外门广场（含牌坊前神道）
  { id: 'hallCourt', x0: -21.4, x1: -7.8, z0: -81.4, z1: -74.6 },   // 正殿前月台
  { id: 'arenaEntry', x0: -5.2, x1: -4.0, z0: -69.4, z1: -66.6 },   // 广场→演武场过门石
  { id: 'stelePad', x0: -4.3, x1: -1.7, z0: -60.9, z1: -58.3 }      // 试剑石基座
];

/** 登仙阶中线高度（视觉石阶与 heightAt/groundHeightAt 共用；误差在每级 ±0.093m 内） */
export function sectStairY(z) {
  const S = SECT_TERRACE.stair;
  if (z >= S.flights[0].z0) return S.startY;
  const rise = (S.endY - S.startY) / S.steps;
  for (const f of S.flights) {
    if (z <= f.z0 && z >= f.z1) return f.y0 + rise * ((f.z0 - z) / S.tread);
  }
  for (const l of S.landings) if (z <= l.z0 && z >= l.z1) return l.y;
  return S.endY;
}

/** 到台地核心矩形的带符号距离（内部为负） */
export function sectTerraceDist(x, z) {
  const R = SECT_TERRACE;
  const dx = Math.abs(x - (R.x0 + R.x1) / 2) - (R.x1 - R.x0) / 2;
  const dz = Math.abs(z - (R.z0 + R.z1) / 2) - (R.z1 - R.z0) / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
}

/** 台地核心权重：核心内 1，外缘 fade 3m 内平滑到 0 */
export function sectTerraceWeight(x, z) {
  return 1 - smoothstep(0, SECT_TERRACE.fade, sectTerraceDist(x, z));
}

/** 登仙阶走廊权重：中线 ±1.9m 内 1，±5.1m 外 0（z -37.2..-54.3） */
export function sectStairWeight(x, z) {
  const S = SECT_TERRACE.stair;
  if (z > -36.8 || z < S.north - 0.2) return 0;
  return 1 - smoothstep(S.core, S.core + S.fade, Math.abs(x - S.x));
}

/** 北面青崖宗目标地形高度（台地 / 南坡 / 外围青崖山体 + 缓丘噪声） */
export function sectNorthHeight(x, z) {
  const R = SECT_TERRACE;
  // 南坡 → 台地的基础面：z=-35.5 处 0.16，z=-53.8 起 5.0
  const tz = smoothstep(R.southZ, R.z1, z);
  const yBase = 0.16 + (R.y - 0.16) * tz;
  // 台地左右 / 北侧外围山体：按到台地外缘的距离抬升
  const lateral = Math.max(R.x0 - x, x - R.x1, 0);
  const northOut = Math.max(R.z0 - z, 0);
  const outD = Math.hypot(lateral, northOut);
  // 两侧山体随南坡一同抬升（tz：z=-35.5→0，z=-53.8→1），避免在衔接带出现陡坎
  const rise = (5.8 * smoothstep(0, 12, outD) + Math.min(5.0, 0.12 * Math.max(0, outD - 12))) * tz;
  // 缓丘噪声：台地核心为 0（建筑/铺地严格整平），向外渐强
  const wp = sectTerraceWeight(x, z);
  const n = fbm(x * 0.16 + 8.3, z * 0.16 + 5.9, 2);
  return yBase + rise + (n - 0.5) * 0.7 * (1 - wp);
}

/** 是否落在宗门整平/清空区（台地核心+pad、登仙阶走廊+pad、演武场+pad）——植被/山石避让共用 */
export function inSectClearing(x, z, pad = 0) {
  if (sectTerraceDist(x, z) <= pad) return true;
  const S = SECT_TERRACE.stair;
  if (Math.abs(x - S.x) <= 2.4 + pad && z <= -37.4 + pad && z >= S.north - 0.4 - pad) return true;
  const a = ANCHORS.sectArena;
  if (Math.hypot(x - a.x, z - a.z) <= a.r + 0.8 + pad) return true;
  return false;
}

/** 是否落在宗门石作铺地（广场/月台/演武场/试剑石座；pad 为外扩） */
export function inSectPaving(x, z, pad = 0) {
  for (const p of SECT_PAVING) {
    if (x >= p.x0 - pad && x <= p.x1 + pad && z >= p.z0 - pad && z <= p.z1 + pad) return true;
  }
  const a = ANCHORS.sectArena;
  if (Math.hypot(x - a.x, z - a.z) <= a.r + pad) return true;
  return false;
}

/** 四周山势因子：0=村域，1=山脊（旧公式按 27.5/27.0/32 的边界外推，M48 按 54/45/60 放大） */
export function edgeFactor(x, z) {
  return Math.max(Math.abs(x) / 54, Math.abs(z) / 45, Math.hypot(x * 0.82, z * 0.9) / 60);
}

/** 原始地形高度（不含桥面/台面覆盖） */
export function heightAt(x, z) {
  const n = fbm(x * 0.058 + 2.3, z * 0.058 + 7.1, 3);
  const n2 = fbm(x * 0.17 + 9.4, z * 0.17 + 3.2, 2);
  let h = 0.26 + (n - 0.5) * 0.9 + (n2 - 0.5) * 0.2;

  // 村舍、老槐、井、药圃、空地、田块、新屋舍整平
  let flat = 0;
  for (const p of PADS) {
    const d = dist2D(x, z, p.x, p.z);
    if (d < p.r1) flat = Math.max(flat, 1 - smoothstep(p.r0, p.r1, d));
  }
  const pd = distToPaths(x, z, true); // 仅土路压平；石板路由台地/石阶专门整平
  flat = Math.max(flat, 1 - smoothstep(1.7, 4.2, pd));
  h = lerp(h, 0.16 + (n2 - 0.5) * 0.1, flat * 0.93);

  // 四周山势渐高（远处山体/松林/雾遮住世界边缘）
  const rim = smoothstep(0.7, 1.34, edgeFactor(x, z));
  const rn = fbm(x * 0.06 + 31.0, z * 0.06 + 17.0, 3);
  const rn2 = fbm(x * 0.16 + 5.0, z * 0.16 + 23.0, 2);
  // 镇区/运河谷地：压住四周山势（rim），让镇西溪岸/镇北运河/镇南坡脚是缓坡而非 5m 山壁；
  // 谷地外（镇南 z>80、镇东 x>92）rim 照旧抬起封边。
  const basin = 1 - smoothstep(0, TOWN_BASIN.fade, rectDistOutside(x, z, TOWN_BASIN));
  // 垫层/道路（flat）压住山势，保证靠边的后山云台、西坡田、南坡农舍仍是平地；
  // 出了垫层/道路再让 rim 抬起，边界外依旧是山坡/林带。
  h += rim * (5.2 + 4.6 * rn + 1.4 * rn2) * (1 - flat * 0.88) * (1 - basin * 0.93);

  // A 阶段：北面青崖宗台地 / 登仙阶（z<-35.5 起接管，z -35.5..-39 与旧地形平滑衔接）
  if (z < -35.5) {
    const wN = smoothstep(-38.0, -40.5, z);
    h = lerp(h, sectNorthHeight(x, z), wN);
    // 登仙阶走廊：严格贴合石阶中线
    const ws = sectStairWeight(x, z);
    if (ws > 0) h = lerp(h, sectStairY(z), ws);
  }

  // 溪流下切（水面约 -0.27m；岸坡在 2.2~2.7m 处出水）
  const ds = Math.abs(x - streamCenterX(z));
  if (ds < 4.2) {
    let carve = 1 - smoothstep(1.05, 4.0, ds);
    // A 阶段：北面溪流在 z≈-43.6 处以山泉收头（z -43..-46 淡出下切），不再切进宗门台地
    carve *= 1 - smoothstep(-43.0, -46.0, z);
    // 临溪屋基硬垫层内不切（否则台基四角会悬在溪水上）；见 HARD_PADS 注释
    h = lerp(h, -0.72, carve * 0.96 * (1 - hardPadAt(x, z)));
  }

  // M57 临溪镇：镇区压平 y=0.16（边缘 5m 柔化）
  const tw = townAreaWeight(x, z);
  if (tw > 0) h = lerp(h, TOWN_AREA.y, tw);

  // M57 运河下切（主体 z29..35 + 镇口南汊；水线在矩形外 0.62m，岸坡 1.2m 内收口）
  const cc = townCanalCarve(x, z);
  if (cc > 0) h = lerp(h, TOWN_CANAL.bedY, cc * 0.96);

  // 镇口牌坊台基 / 桥头硬垫层（压过南汊岸坡，保证牌坊与桥头落在 0.16 实地上）
  const gp = townPadWeight(x, z);
  if (gp > 0) h = lerp(h, TOWN_AREA.y, gp);
  return h;
}

/* ============================================================
 * M70 房屋台基/台阶可站（与 buildings.js 共用同一组尺寸，避免两处魔数漂移）
 *   房屋组离地 0.12m；台基顶局部 0.34m（世界 0.46）；三级台阶顶局部 0.34/0.30/0.195
 *   （世界 0.46/0.42/0.315）。玩家可沿台阶走上廊台，被墙/廊柱/台上物挡住。
 * ============================================================ */
export const HOUSE_GROUP_Y = 0.12;
export const HOUSE_PLINTH_TOP = 0.34;
export const HOUSE_PLINTH_THICK = 0.52;
export const HOUSE_PLATFORM_KEYS = ['home', 'herbHut', 'school', 'teaHouse', 'farmA', 'farmB', 'farmC', 'ancestral', 'westHut', 'eastHut'];
/** 三级门阶：宽/进深/中心 z（门面局部 +Z）/顶高/厚（均为局部米） */
export function houseStepSpecs(w, d) {
  return [
    { w: w * 0.72, d: 0.98, z: d / 2 + 0.44, top: 0.34, thick: 0.12 },   // 步1（贴台基，与台基同高）
    { w: w * 0.36, d: 0.48, z: d / 2 + 1.16, top: 0.30, thick: 0.16 },   // 步2
    { w: w * 0.44, d: 0.42, z: d / 2 + 1.58, top: 0.195, thick: 0.13 }   // 步3（最低）
  ];
}
/** 房屋台基/台阶的可站高度；不在任何房屋台基/台阶上返回 null */
export function housePlatformY(x, z) {
  for (const key of HOUSE_PLATFORM_KEYS) {
    const a = ANCHORS[key];
    if (!a || a.w == null || a.d == null) continue;
    const dx = x - a.x, dz = z - a.z;
    const cs = Math.cos(a.yaw || 0), sn = Math.sin(a.yaw || 0);
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    if (Math.abs(lx) <= (a.w + 1.08) / 2 + 0.01 && Math.abs(lz) <= (a.d + 1.08) / 2 + 0.01) return HOUSE_GROUP_Y + HOUSE_PLINTH_TOP;
    for (const s of houseStepSpecs(a.w, a.d)) {
      if (Math.abs(lx) <= s.w / 2 + 0.01 && Math.abs(lz - s.z) <= s.d / 2 + 0.01) return HOUSE_GROUP_Y + s.top;
    }
  }
  return null;
}

/** 角色脚底应站立的实际高度：含桥面、问剑台面、码头平台/栈桥 */
export function groundHeightAt(x, z) {
  if (isOnBridge(x, z, 0.0)) return bridgeDeckY(x, z);
  const dockY = townDockY(x, z);
  if (dockY !== null) return dockY;
  let h = heightAt(x, z);
  const ar = ANCHORS.arena;
  const d = Math.hypot(x - ar.x, z - ar.z);
  if (d < ar.r + 1.0) {
    // 问剑台：台面 0.42m，台基斜面 5.05→6.05m 与石台裙边对齐
    const w = 1 - smoothstep(ar.r - 0.15, ar.r + 0.85, d);
    h = Math.max(h, lerp(h, ar.top, w));
  }
  // M70：房屋台基/台阶可站（玩家可真实走上台阶进廊台；墙/廊柱/台上物挡路）
  const py = housePlatformY(x, z);
  if (py !== null) h = Math.max(h, py);
  return h;
}

/** 是否踩在溪水里（桥上除外） */
export function inStream(x, z, margin = 0) {
  if (isOnBridge(x, z, 0.08)) return false;
  // A 阶段：北面溪流在 z≈-43.6 处以山泉收头；以北不再算溪水（宗门台地/演武场不被虚拟溪道阻挡）
  if (z < -43.4) return false;
  return Math.abs(x - streamCenterX(z)) < STREAM_HALF_BLOCK + margin;
}

/** 到溪流中心的水平距离（给岸边摆件/芦苇用） */
export function distToStream(x, z) {
  return Math.abs(x - streamCenterX(z));
}

/** 到林间空地/听泉石中心的距离 */
export function distToGlade(x, z) {
  return Math.hypot(x - ANCHORS.glade.x, z - ANCHORS.glade.z);
}

/**
 * 地形调色输入：返回 { path, stone, terrace, stream, arena, glade, rim, field, thresh, y }
 * 供 world.js 给顶点刷色（不依赖 three）。
 * A 阶段：path 只算土路；stone 为石板路/石阶；terrace 为青崖宗台地（核心 1 → 外缘 0）。
 */
export function terrainMasks(x, z, y) {
  const pd = distToPaths(x, z, true);
  const ps = distToStonePaths(x, z);
  const ds = Math.abs(x - streamCenterX(z));
  const fd = distToFieldEdge(x, z);
  const townW = townAreaWeight(x, z);
  const cd = townCanalDist(x, z);
  return {
    path: 1 - smoothstep(0.7, 2.35, pd),
    stone: 1 - smoothstep(1.0, 2.3, ps),
    terrace: sectTerraceWeight(x, z),
    // A 阶段：z<-43.4 溪流已收头，不再刷溪岸色（否则宗门台地东侧会凭空多一条灰蓝带）
    stream: z > -43.4 ? 1 - smoothstep(1.6, 3.8, ds) : 0,
    arena: 1 - smoothstep(ANCHORS.arena.r - 0.2, ANCHORS.arena.r + 2.4, distToArena(x, z)),
    glade: 1 - smoothstep(3.2, 8.2, distToGlade(x, z)),
    rim: smoothstep(0.7, 1.34, edgeFactor(x, z)),
    field: 1 - smoothstep(-0.4, 2.2, fd),
    thresh: 1 - smoothstep(ANCHORS.threshing.r - 0.2, ANCHORS.threshing.r + 2.6, Math.hypot(x - ANCHORS.threshing.x, z - ANCHORS.threshing.z)),
    // M57 临溪镇：town=镇区权重；townPave=镇内靠石板路的铺地权重；canal=运河岸坡/水底权重
    town: townW,
    townPave: townW * (1 - smoothstep(3.6, 9.0, ps)),
    canal: 1 - smoothstep(0.15, 3.2, cd),
    y
  };
}
