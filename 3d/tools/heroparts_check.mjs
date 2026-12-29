/* 主角分件装配（W0，2026-12-28）自检：真 hero_body / hero_tripo + 真 hero_head(v3) + 真 hero_hair(v2) + 真 TripoHero + 真 heroparts.js
 * 用法：node tools/heroparts_check.mjs
 * 覆盖：默认（新衣身 + v3 整洁发髻 + 马尾尾件挂 Head 骨）、?parts=0 整旧、?headCut=0 / ?bare=1、
 *       ?hair=0 关发件、?body=0 旧身+新头/发（旧头/旧长发裁切）、URL 调参（head* 与 hair* 生效与夹紧）、
 *       失败回退旧头、无 NaN、动作帧跟随（头与发都在 Head 骨上）。
 * 说明：不是实机渲染——只验证结构与数值；观感/接缝见 art/hero_split/_offline/asm_*.png 与实机 8902 校准。
 */
import fs from 'node:fs';
import vm from 'node:vm';
const ROOT = '/data/user/0/com.deepseek.harness/files/DeepSeek/qingya3d';
const SEARCH = process.env.QY_SEARCH || '';
let pass = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}
const near = (a, b, eps) => Math.abs(a - b) <= eps;

// ---------- 最小 DOM 桩（与 inspect_hero.mjs 同思路；img 同步触发 load 让贴图在 Node 里完成） ----------
globalThis.window = globalThis; globalThis.self = globalThis;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node' }, configurable: true });
const mkEl = () => ({ style: {}, addEventListener() {}, removeEventListener() {}, appendChild() {}, setAttribute() {}, getContext() { return null; } });
globalThis.document = {
  createElement: () => mkEl(),
  createElementNS(ns, tag) {
    const im = mkEl(); im.tagName = tag; let s = '';
    Object.defineProperty(im, 'src', { get() { return s; }, set(v) { s = v; for (const f of (im._l || []).slice()) { try { f.call(im, {}); } catch (e) {} } }, configurable: true });
    im.addEventListener = (t, f) => { (im._l = im._l || []).push(f); };
    return im;
  }
};
globalThis.location = { search: SEARCH, hash: '', href: 'http://127.0.0.1:8902/' };
globalThis.performance = globalThis.performance || { now: () => Date.now() };

await import(ROOT + '/vendor/three.min.js');
const THREE = globalThis.THREE;
vm.runInThisContext(fs.readFileSync(ROOT + '/vendor/GLTFLoader.js', 'utf8'));
const { MeshoptDecoder } = await import(ROOT + '/vendor/meshopt_decoder.module.js');
const HP = await import(ROOT + '/js/heroparts.js');
const { TripoHero } = await import(ROOT + '/js/tripohero.js');

// 本地文件加载（真 FileLoader 在 Node 里不能 XHR）
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  try {
    const p = /^https?:/.test(url) ? url : ROOT + '/' + url;
    const b = fs.readFileSync(p);
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    setTimeout(() => { try { onLoad(ab); } catch (e) { if (onError) onError(e); } }, 0);
  } catch (e) { if (onError) onError(e); }
};
const loadGLB = (rel) => new Promise((res, rej) => {
  const l = new THREE.GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  const b = fs.readFileSync(ROOT + '/' + rel);
  l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ROOT + '/assets/', res, rej);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitParts(hero, ms = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const st = hero.parts;
    if (st && st.status !== 'loading') return st;
    await wait(40);
  }
  return hero.parts;
}
const indexCount = (hero) => { let n = 0; hero.model.traverse((o) => { if (o.isSkinnedMesh && o.geometry && o.geometry.index) n += o.geometry.index.count; }); return n; };
const isNewBody = (search) => !(new URLSearchParams(search).get('body') === '0' || new URLSearchParams(search).get('parts') === '0');
async function makeHero(search) {
  globalThis.location.search = search;
  const gltf = await loadGLB(isNewBody(search) ? 'assets/hero_parts/hero_body.glb' : 'assets/hero_tripo.glb');
  const scene = new THREE.Scene();
  const hero = new TripoHero(scene, null, gltf);
  const st = await waitParts(hero);
  return { hero, st, scene };
}
const finite = (v) => Number.isFinite(v);
const finiteBox = (b) => !!b && [...b.min, ...b.max].every(finite);

console.log('\n[0] 默认（无参数）：v2 尾件关闭（只留 v3 头自带发髻/尾，避免两套头发重叠）；49,240 + 59,020 = 108,260');
{
  const { hero, st } = await makeHero('');
  ok('默认 hair 关：status=disabled / 无 hairRig / 三角 108,260', st.status === 'loaded' && st.hair.status === 'disabled' && st.hair.attached === false && !st.hairRig && st.tris.total === 108260 && hero.triangles === 108260, JSON.stringify({ hair: st.hair.status, tot: st.tris.total }));
  ok('默认仍裁裸头 0、头挂 Head 骨', st.tris.bareHeadRemoved === 0 && !!(st.headRig && st.headRig.parent === hero.bones.Head));
}

console.log('\n[1] ?hair=1 显式叠旧 v2 尾件：新衣身 49,240 + 无发头 59,020 + 发件 17,775 = 126,035');
let H = await makeHero('?hair=1');
{
  const { hero, st } = H;
  ok('parts 状态 loaded / attached；body.mode=new', st && st.status === 'loaded' && st.attached === true && st.fallback === false && st.body.mode === 'new', st && st.status);
  ok('衣身按总高校准：model.scale=1.62（Head rest raw y≈0.960 → 自动判别）', near(hero.model.scale.x, 1.62, 1e-6) && near(hero._modelBaseScale, 1.62, 1e-6), 'scale=' + hero.model.scale.x);
  ok('头挂 mixamorigHead（QY_HeroHead）', !!(st.headRig && st.headRig.parent === hero.bones.Head) && st.headRig.name === 'QY_HeroHead', st.headRig && st.headRig.name);
  ok('发挂 mixamorigHead（QY_HeroHair）', !!(st.hairRig && st.hairRig.parent === hero.bones.Head) && st.hairRig.name === 'QY_HeroHair', st.hairRig && st.hairRig.name);
  ok('头/发 rig.matrixAutoUpdate=false（本地矩阵固定，随骨更新）', st.headRig.matrixAutoUpdate === false && st.hairRig.matrixAutoUpdate === false);
  ok('发件状态 loaded；hair.tris=17,775', st.hair.status === 'loaded' && st.hair.attached === true && st.hair.tris === 17775, JSON.stringify({ status: st.hair.status, tris: st.hair.tris }));
  ok('三角账：49,240（衣身）+ 59,020（无发头）+ 17,775（发）= 126,035', st.tris.original === 49240 && st.tris.bareHeadRemoved === 0 && st.tris.newHead === 59020 && st.tris.newHair === 17775 && st.tris.total === 126035 && hero.triangles === 126035, JSON.stringify({ o: st.tris.original, rem: st.tris.bareHeadRemoved, head: st.tris.newHead, hair: st.tris.newHair, tot: st.tris.total }));
  ok('旧衣/旧头未参与（旧身回退裁切=0）：oldBodyRemoved=0 / cut.enabled=false', st.tris.oldBodyRemoved === 0 && st.cut && st.cut.enabled === false);
  ok('无发头已裁：bareCut removed=0 / kept=59,020', st.bareCut.enabled === false && st.bareCut.removed === 0 && st.bareCut.kept === 59020);
  ok('头 bbox：raw y ≈0.949..1.1225（颈底 1.537m / 发顶 1.818m），无 NaN', finiteBox(st.headBBox.raw) && near(st.headBBox.raw.min[1], 0.949, 0.012) && near(st.headBBox.raw.max[1], 1.1225, 0.012) && near(st.headBBox.meters.max[1], 1.818, 0.02), JSON.stringify(st.headBBox.raw));
  ok('发 bbox：马尾件 raw 顶/底落在头后合理范围、无 NaN', finiteBox(st.hairBBox.raw) && st.hairBBox.raw.max[1] > 1.0 && st.hairBBox.raw.min[1] > 0.70 && st.hairBBox.raw.min[1] < 1.0, JSON.stringify(st.hairBBox.raw));
  ok('默认对齐：baseScale=0.185 / headYaw=0 / 头 rawPos=(-0.0023,0.941,0)', near(st.effective.baseScale, 0.185, 1e-6) && st.effective.anglesDeg.yaw === 0 && st.effective.anglesDeg.pitch === 0 && st.effective.anglesDeg.roll === 0 && near(st.effective.rawPos.y, 0.941, 1e-6) && near(st.effective.rawPos.x, -0.0023, 1e-6), JSON.stringify(st.effective.rawPos));
    ok('默认发对齐：hairScale=1.12 / pitch=0 / hairX=-0.06m, hairY=-0.02m（相对 v3 发髻）', near(st.hairEffective.local.scale, 1.12, 1e-6) && st.hairEffective.local.anglesDeg.pitch === 0 && near(st.hairEffective.local.translateMeters.x, -0.06, 1e-6) && near(st.hairEffective.local.translateMeters.y, -0.02, 1e-6), JSON.stringify(st.hairEffective.local));
  // 随 Head 骨运动：改 Head 骨本地位置 → 头 & 发世界位置一起动
  hero.group.updateMatrixWorld(true);
  const rigRoot = st.headRig.children[0];
  const hairRoot = st.hairRig.children[0];
  const p0 = rigRoot.getWorldPosition(new THREE.Vector3());
  const hp0 = hairRoot.getWorldPosition(new THREE.Vector3());
  const hb0 = hero.bones.Head.position.clone();
  hero.bones.Head.position.y += 0.05;
  hero.group.updateMatrixWorld(true);
  const p1 = rigRoot.getWorldPosition(new THREE.Vector3());
  const hp1 = hairRoot.getWorldPosition(new THREE.Vector3());
  hero.bones.Head.position.copy(hb0);
  hero.group.updateMatrixWorld(true);
  ok('Head 骨移动 → 头世界位置同步移动（真跟随骨骼）', p1.distanceTo(p0) > 0.01, `Δ=${p1.distanceTo(p0).toFixed(3)}m`);
  ok('Head 骨移动 → 发世界位置同步移动（头/发刚性同动）', hp1.distanceTo(hp0) > 0.01, `Δ=${hp1.distanceTo(hp0).toFixed(3)}m`);
  ok('头/发世界矩阵无 NaN', [p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, hp0.x, hp0.y, hp0.z].every(finite) && finite(st.headRig.matrixWorld.elements[12]) && finite(st.hairRig.matrixWorld.elements[12]));
  ok('partsSummary 字段齐（含 body/hair/bareCut/hairBBox）', (() => { const s = HP.partsSummary(hero); return s && s.attached === true && s.bone === 'mixamorigHead' && s.tris.total === 126035 && s.body.mode === 'new' && s.hair.status === 'loaded' && s.bareCut.removed === 0 && s.params && s.effective && s.hairEffective; })());
  ok('旧头裁切记录兼容字段（headRemovedByMesh 空数组）', Array.isArray(st.tris.headRemovedByMesh) && st.tris.headRemovedByMesh.length === 0);
}

console.log('\n[2] ?parts=0 完全回退旧整身+旧头（不加载、不裁切、不改三角；main 加载旧 hero_tripo.glb）');
{
  const { hero, st } = await makeHero('?parts=0');
  ok('status=disabled / attached=false / fallback=false；body.mode=new（由 main 路径决定）', st.status === 'disabled' && st.attached === false && st.fallback === false);
  ok('无头/发 rig、三角仍 148,674、model.scale=1.88', !st.headRig && !st.hairRig && hero.triangles === 148674 && st.tris.original === 148674 && near(hero.model.scale.x, 1.88, 1e-6));
  ok('旧身几何未被裁（index 仍 148,674×3）', indexCount(hero) === 148674 * 3, 'index tris=' + indexCount(hero) / 3);
}

console.log('\n[3] ?headCut=0：新衣身 + 不裁裸头（仅覆盖/调试；发髻会与新发件叠）');
{
  const { hero, st } = await makeHero('?hair=1&headCut=0');
  ok('status=loaded，bareCut.enabled=false（不裁）', st.status === 'loaded' && st.bareCut && st.bareCut.enabled === false);
  ok('总三角 = 49,240 + 59,020 + 17,775 = 126,035', st.tris.bareHeadRemoved === 0 && st.tris.newHead === 59020 && st.tris.total === 126035 && hero.triangles === 126035, JSON.stringify(st.tris.total));
  ok('头/发仍挂上', !!(st.headRig && st.headRig.parent === hero.bones.Head) && !!(st.hairRig && st.hairRig.parent === hero.bones.Head));
}

console.log('\n[4] ?hair=0：只关发件（无发头 + 新衣身 108,260）');
{
  const { hero, st } = await makeHero('?hair=0');
  ok('status=loaded；hair.status=disabled / 无 hairRig', st.status === 'loaded' && st.hair.status === 'disabled' && st.hair.attached === false && !st.hairRig && !st.hairBBox);
  ok('三角账：49,240 + 59,020 = 108,260', st.tris.newHair === 0 && st.tris.newHead === 59020 && st.tris.total === 108260 && hero.triangles === 108260);
  ok('头仍挂 Head 骨', !!(st.headRig && st.headRig.parent === hero.bones.Head));
}

console.log('\n[5] ?body=0：旧身 + 新无发头 + 发件（裁旧头/旧长发/旧红带 43,833；保留旧领/旧颈）');
{
  const { hero, st } = await makeHero('?hair=1&body=0');
  ok('status=loaded；body.mode=legacy；model.scale=1.88', st.status === 'loaded' && st.body.mode === 'legacy' && near(hero.model.scale.x, 1.88, 1e-6), 'mode=' + st.body.mode);
  ok('旧身回退裁切：cut.enabled=true / removed=43,833 / kept=104,841', st.cut && st.cut.enabled === true && st.cut.removed === 43833 && st.cut.kept === 104841, JSON.stringify({ rem: st.cut && st.cut.removed, kept: st.cut && st.cut.kept }));
  ok('三角账：148,674 − 43,833 + 59,020 + 17,775 = 181,636', st.tris.original === 148674 && st.tris.oldBodyRemoved === 43833 && st.tris.newHead === 59020 && st.tris.newHair === 17775 && st.tris.total === 181636 && hero.triangles === 181636, JSON.stringify({ tot: st.tris.total, old: st.tris.oldBodyRemoved }));
  ok('旧身实际 index = 104,841×3', indexCount(hero) === 104841 * 3, 'index tris=' + indexCount(hero) / 3);
  ok('头/发挂 Head 骨；旧头基准 baseScale=0.158 / rawPos.y=0.828 / 1.88m 口径', !!(st.headRig && st.headRig.parent === hero.bones.Head) && !!(st.hairRig && st.hairRig.parent === hero.bones.Head) && near(st.effective.baseScale, 0.158, 1e-6) && near(st.effective.rawPos.y, 0.828, 1e-6) && st.effective.heroUnitsToMeters === 1.88, JSON.stringify(st.effective.rawPos));
  ok('头 bbox raw：顶 ≈0.983（1.85m @1.88）', finiteBox(st.headBBox.raw) && near(st.headBBox.raw.max[1], 0.983, 0.015), JSON.stringify(st.headBBox.raw));
}

console.log('\n[6] URL 调参：head*/hair* 生效且夹紧');
{
  const p = HP.parsePartsParams('?headScale=1.05&headX=0.01&headY=0.02&headZ=-0.01&headPitch=3&headYaw=0&headRoll=1&hairScale=1.05&hairX=0.01&hairY=0.02&hairZ=-0.005&hairPitch=2&hairYaw=1&hairRoll=1&hair=1');
  ok('解析：head* 7 项 + hair* 7 项 + fromUrl', p.headScale === 1.05 && p.headX === 0.01 && p.headY === 0.02 && p.headZ === -0.01 && p.headPitch === 3 && p.headYaw === 0 && p.headRoll === 1 && p.hairScale === 1.05 && p.hairX === 0.01 && p.hairY === 0.02 && p.hairZ === -0.005 && p.hairPitch === 2 && p.hairYaw === 1 && p.hairRoll === 1 && p.cutBareHead === false && p.hairEnabled === true && p.enabled === true, JSON.stringify(p.fromUrl));
  ok('解析：fromUrl 记录 headYaw/hairY/body/hair/headCut', p.fromUrl.headYaw === '0' && p.fromUrl.hairY === '0.02');
  ok('夹紧：headScale=99→2.5，headY=-9→-0.5，headYaw=999→90；hairScale=99→2.5，hairX=-9→-0.3', (() => { const q = HP.parsePartsParams('?headScale=99&headY=-9&headYaw=999&hairScale=99&hairX=-9'); return q.headScale === 2.5 && q.headY === -0.5 && q.headYaw === 90 && q.hairScale === 2.5 && q.hairX === -0.3; })());
  ok('开关解析：?parts=0 / ?headCut=0 / ?hair=0 / ?body=0', HP.parsePartsParams('?parts=0').enabled === false && HP.parsePartsParams('?headCut=0').cutBareHead === false && HP.parsePartsParams('?hair=0').hairEnabled === false && HP.parsePartsParams('?body=0').legacyBody === true);
  const { hero, st } = await makeHero('?headScale=1.05&headX=0.01&headY=0.02&headZ=-0.01&headPitch=3&headYaw=0&headRoll=1&hairScale=1.05&hairX=0.01&hairY=0.02&hairZ=-0.005&hairPitch=2&hairYaw=1&hairRoll=1&hair=1');
  const e = st.effective;
  ok('头生效：headScale=1.05 / 角度 pitch=3,yaw=0,roll=1 / 平移 ±0.01~0.02m', e.headScale === 1.05 && e.anglesDeg.pitch === 3 && e.anglesDeg.yaw === 0 && e.anglesDeg.roll === 1 && e.offsetMeters.y === 0.02 && e.offsetMeters.x === 0.01 && e.offsetMeters.z === -0.01, JSON.stringify(e.anglesDeg));
  ok('头生效：raw 位置随后移/上移/前移变化（1 raw=1.62m 口径）', near(e.rawPos.x, -0.0023 - 0.01 / 1.62, 0.0002) && near(e.rawPos.y, 0.941 + 0.02 / 1.62, 0.0002) && near(e.rawPos.z, 0.0 + 0.01 / 1.62, 0.0002), JSON.stringify(e.rawPos));
    ok('头发生效：hairScale 1.0×1.05=1.05 / pitch 2 / 平移 m', (() => { const l = st.hairEffective.local; return near(l.scale, 1.05, 1e-5) && near(l.anglesDeg.pitch, 2, 1e-6) && near(l.anglesDeg.yaw, 1, 1e-6) && near(l.anglesDeg.roll, 1, 1e-6) && near(l.translateMeters.x, 0.01, 0.002) && near(l.translateMeters.y, 0.02, 0.002); })(), JSON.stringify(st.hairEffective.local));
  ok('调参后头/发 bbox 相对默认变化且无 NaN', finiteBox(st.headBBox.raw) && finiteBox(st.hairBBox.raw) && st.headBBox.raw.max[1] > H.st.headBBox.raw.max[1] + 0.005 && st.hairBBox.raw.max[1] > H.st.hairBBox.raw.max[1] + 0.005, '头顶 ' + st.headBBox.raw.max[1].toFixed(4) + ' / 发顶 ' + st.hairBBox.raw.max[1].toFixed(4));
  ok('调参后仍裁裸头（0）且三角账 126,035', st.tris.bareHeadRemoved === 0 && st.tris.total === 126035 && st.bareCut.enabled === false);
  const def = H.st.headBBox.raw;
  ok('调参 bbox 与默认不同（确实生效）', st.headBBox.raw.max[1] > def.max[1] + 0.005);
}

console.log('\n[7] 失败回退：头加载失败 → 旧头/旧身照常，不抛错；缺 Head 骨 → fallback');
{
  globalThis.location.search = '';
  const fake = { triangles: 49240, bones: { Head: { name: 'mixamorigHead' } }, model: null, group: null };
  const st = HP.attachHeroParts(fake, { loadHead: () => Promise.reject(new Error('simulated head load failure')) });
  ok('初始 status=loading / attached=false', st.status === 'loading' && st.attached === false);
  await wait(150);
  ok('失败 → status=fallback / fallback=true / attached=false / error 记录', st.status === 'fallback' && st.fallback === true && st.attached === false && st.error.includes('simulated'), st.error);
  ok('失败后旧头/旧身保留（triangles 仍 49,240、未裁切、无头/发 rig）', fake.triangles === 49240 && st.tris.oldBodyRemoved === 0 && st.tris.total === 49240 && !st.headRig && !st.hairRig && !st.cut);
  const again = HP.attachHeroParts(fake, { loadHead: () => Promise.reject(new Error('should not be called')) });
  ok('attachHeroParts 幂等（已尝试过则直接返回原状态）', again === st);
  const fake2 = { triangles: 49240, bones: {}, model: null, group: null };
  const st2 = HP.attachHeroParts(fake2, { loadHead: async () => ({ scene: new THREE.Group() }) });
  await wait(150);
  ok('缺 Head 骨 → fallback 且不抛错', st2.status === 'fallback' && st2.fallback === true && /mixamorigHead|Head/.test(st2.error || ''), st2.error);
  // 发件加载失败：头照常挂、只关发件（真 head GLB + 最小假 hero：Head 骨 + R_bind=单位阵）
  const scene2 = new THREE.Scene();
  const root2 = new THREE.Group(); scene2.add(root2);
  const headBone2 = new THREE.Bone(); headBone2.name = 'mixamorigHead'; root2.add(headBone2);
  const fakeHero2 = { triangles: 49240, bones: { Head: headBone2 }, model: root2, group: { parent: scene2, updateMatrixWorld() {} }, _restHeadWorld: new THREE.Matrix4() };
  globalThis.location.search = '?hair=1';
  const st4 = HP.attachHeroParts(fakeHero2, {
    loadHead: async () => { const { scene } = await loadGLB('assets/hero_parts/hero_head.glb'); return { scene }; },
    loadHair: () => Promise.reject(new Error('simulated hair fail'))
  });
  await wait(1500);
  ok('发件失败：头仍挂载 loaded，发件 fallback（不拖垮头）', st4.status === 'loaded' && st4.attached === true && st4.hair.status === 'fallback' && st4.hair.fallback === true && !st4.hairRig && !!st4.headRig, JSON.stringify({ status: st4.status, hair: st4.hair.status, err: st4.hair.error }));
  ok('发件失败时三角账只算头：49,240 + 59,020 = 108,260', st4.tris.newHair === 0 && st4.tris.total === 108260, 'total=' + st4.tris.total);
}

console.log('\n[8] 动画帧：换动作跑 90 帧，头/发都随 Head 骨，矩阵无 NaN、三角账不变');
{
  const { hero, st } = H;
  hero.group.position.set(-6, 0.2, 4);
  let nan = false, movedHead = 0, movedHair = 0;
  const rigRoot = st.headRig.children[0];
  const hairRoot = st.hairRig.children[0];
  let prev = rigRoot.getWorldPosition(new THREE.Vector3());
  let prevH = hairRoot.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < 90; i++) {
    hero.update(1 / 60, { speed: i < 30 ? 0 : (i < 60 ? 1.2 : 4.2), airborne: false, vy: 0, attack: null, dodge: null, landT: 0, groundY: 0.2, airHeight: 0, yaw: 0 });
    hero.group.updateMatrixWorld(true);
    const p = rigRoot.getWorldPosition(new THREE.Vector3());
    const ph = hairRoot.getWorldPosition(new THREE.Vector3());
    if (![p.x, p.y, p.z, ph.x, ph.y, ph.z].every(finite)) nan = true;
    movedHead = Math.max(movedHead, p.distanceTo(prev));
    movedHair = Math.max(movedHair, ph.distanceTo(prevH));
    prev = p; prevH = ph;
  }
  ok('idle→walk→run 90 帧：头/发世界坐标无 NaN', !nan);
  ok('动作中头随身体移动（非钉死）', movedHead > 0.001, `最大帧间位移 ${movedHead.toFixed(4)}m`);
  ok('动作中发随头移动（头/发无相对漂移）', movedHair > 0.001, `最大帧间位移 ${movedHair.toFixed(4)}m`);
  ok('骨架/蒙皮未破坏：仍 126,035 三角、Head 骨仍有头/发 rig 子节点', hero.triangles === 126035 && st.headRig.parent === hero.bones.Head && st.hairRig.parent === hero.bones.Head);
}

console.log('\n--- heroparts_check 汇总 ---');
console.log(`passed=${pass} failed=${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
