/* ============================================================
 * 青崖问道 · 3D Phase 0 —— 数学 / 随机 / 几何小工具
 * 不依赖 DOM 的纯函数放在前面，方便 Node 端自检。
 * ============================================================ */

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}
export function dampAngle(current, target, lambda, dt) {
  let d = ((target - current + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return current + d * (1 - Math.exp(-lambda * dt));
}
export const approach = (cur, target, maxDelta) => {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + Math.sign(d) * maxDelta;
};
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInQuad = (t) => t * t;

/** 由字符串生成 0..1 的确定性种子 */
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** mulberry32：小巧、确定性的伪随机数发生器 */
export function makeRng(seed = 1) {
  let a = (typeof seed === 'string' ? hashString(seed) * 4294967296 : seed) >>> 0;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * rng());
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  return rng;
}

/** 二维点/线距离 */
export function dist2D(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = clamp(t);
  const x = ax + dx * t, z = az + dz * t;
  return Math.hypot(px - x, pz - z);
}

/** 二维 value noise + fbm（地形、摆件、纹理共用） */
function hashInt(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hashInt(xi, yi);
  const b = hashInt(xi + 1, yi);
  const c = hashInt(xi, yi + 1);
  const d = hashInt(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm(x, y, octaves = 3, gain = 0.5, lacunarity = 2.0) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** 把 [x,z] 折线按 Catmull-Rom 采样成平滑点列（用于土路飘带、草叶避让） */
export function samplePolyline(pts, step = 0.8) {
  if (pts.length < 2) return pts.map(([x, z]) => ({ x, z }));
  const out = [];
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(segLen / step));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push({ x, z });
    }
  }
  out.push({ x: pts[pts.length - 1][0], z: pts[pts.length - 1][1] });
  return out;
}

/* ---------------- 几何工具 ---------------- */

/** 给几何体逐顶点刷色。fn(x, y, z, i) → THREE.Color | [r,g,b] */
export function paintGeometry(geometry, fn) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = { r: 1, g: 1, b: 1 };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const out = fn(x, y, z, i);
    if (Array.isArray(out)) { c.r = out[0]; c.g = out[1]; c.b = out[2]; }
    else if (out) { c.r = out.r; c.g = out.g; c.b = out.b; }
    else { c.r = 1; c.g = 1; c.b = 1; }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * 合并若干 BufferGeometry（转非索引后拼接 position/normal/uv/color）。
 * 所有几何体需有 position；可选 normal/uv/color 必须全体一致。
 */
export function mergeGeometries(geoms) {
  if (!geoms.length) return new THREE.BufferGeometry();
  const nonIndexed = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  const attrs = ['position', 'normal', 'uv', 'color'];
  const present = attrs.filter((name) => nonIndexed.every((g) => g.attributes[name]));
  const arrays = {};
  let total = 0;
  for (const g of nonIndexed) total += g.attributes.position.count;
  for (const name of present) {
    const itemSize = nonIndexed[0].attributes[name].itemSize;
    arrays[name] = { data: new Float32Array(total * itemSize), itemSize, offset: 0 };
  }
  for (const g of nonIndexed) {
    const count = g.attributes.position.count;
    for (const name of present) {
      const src = g.attributes[name].array;
      const dst = arrays[name];
      dst.data.set(src, dst.offset);
      dst.offset += count * dst.itemSize;
    }
  }
  const merged = new THREE.BufferGeometry();
  for (const name of present) {
    merged.setAttribute(name, new THREE.BufferAttribute(arrays[name].data, arrays[name].itemSize));
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** 生成一个带噪声起伏的低模石块几何（共享实例用，顶点色由调用方另刷） */
export function makeRockGeometry(seed = 1, detail = 0) {
  const rng = makeRng(seed);
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  // 用哈希按方向扰动，保持相同位置的顶点一致
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 0.72 + 0.5 * valueNoise(x * 2.1 + seed * 3.1 + 10, z * 2.1 + y * 1.7 + 4);
    pos.setXYZ(i, x * n * (0.85 + rng() * 0.2), y * n * 0.72, z * n * (0.85 + rng() * 0.2));
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
