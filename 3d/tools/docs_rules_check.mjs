#!/usr/bin/env node
/* ============================================================
 * 青崖问道 · 3D —— M66 文档/口径静态守卫（docs_rules_check.mjs）
 *
 * 纯静态检查：只读文件、不加载 GLB、不需要浏览器/网络，秒级完成。
 * 用法：
 *   node tools/docs_rules_check.mjs            # 默认：硬规则 fail → 退出码 1；文档漂移只 warn
 *   node tools/docs_rules_check.mjs --strict   # 文档漂移也计入失败
 *   node tools/docs_rules_check.mjs --json     # 末尾额外输出机器可读 JSON
 *
 * 覆盖项：
 *   [1] port-single-source     主入口只允许 18902；serve.js 默认端口与文档口径一致；8902 只能以「旧入口兼容」出现
 *   [2] url-switch-real        js/*.js + index.html 里真实读取的 URL 开关 ↔ README.md 记载 双向核对
 *   [3] touch-default-policy   index.html 触屏自动跳转存在；文档不得再写「触屏需显式 ?touch=1」
 *   [4] hero-triangle-whitelist 全仓 hero 三角数字白名单 {108260,126035,148674,181636,59020,17775,49240}；
 *                              黑名单 {170638,175166,178777,162387,204184,55510,29018} 在**代码/现行**里出现即 fail，
 *                              在 README/规划/history/art 里出现只列清单（--strict-history 可升级为 fail）
 *   [5] no-bodge-default       NECK_FIX.enabled === false（M66 止血守卫）；basePos.y === 0.941；补件不得默认开
 *   [6] no-quest-words         js/npcs.js + js/paths.js 去注释后不得出现「任务/接取/奖励/打勾」等词
 *   [7] realm-constants        paths.js REALMS 9 境 / 玄关上限 56 ↔ qingya/DESIGN_PRINCIPLES.md 逐项比对（不一致只报不 fail）
 *
 * 设计口径：**断言不许和被测对象共用同一个事实源**——期望值全部硬编码在本文件（白/黑名单、端口、境名、违禁词），
 * 只把被测文件当"读数"用，实现改了不会让这里自动变绿。
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const Q3D = path.resolve(HERE, '..');
const REPO = path.resolve(Q3D, '..');
const ARGV = process.argv.slice(2);
const STRICT = ARGV.includes('--strict');
const STRICT_HISTORY = ARGV.includes('--strict-history');
const JSON_OUT = ARGV.includes('--json');

/* ---------------- 硬编码期望（独立事实源） ---------------- */
const EXP = {
  MAIN_PORT: 18902,           // 主入口
  LEGACY_PORT: 8902,          // 旧入口兼容（serve.js 代码默认值）
  DOWNLOAD_PORT: 18903,       // exe 下载静态目录
  NON_ENTRY_PORTS: [8788],    // 与游戏入口无关：PC 桥接/无头截图调试通道（README 347）
  SERVE_JS_DEFAULT_PORT: 8902,// README 明写「serve.js 代码默认端口仍是 8902」
  HERO_TRIS_WHITE: [108260, 126035, 148674, 181636, 59020, 17775, 49240],
  HERO_TRIS_BLACK: [170638, 175166, 178777, 162387, 204184, 55510, 29018],
  HEAD_RAW_Y: 0.941,          // M66 止血：头位退回值（M63 之前有离线依据）
  REALMS: ['初玄', '入玄', '真玄', '灵玄', '地玄', '天玄', '王玄', '霸玄', '君玄'],
  MAX_XUAN_GUAN: 56,
  QUEST_WORDS: ['任务栏', '任务列表', '任务', '接取', '接任务', '完成任务', '奖励', '打勾', '主线', '派任务', '领奖', '√', '✓']
};

const results = [];
let pass = 0, fail = 0, warnN = 0;
const rel = (p) => path.relative(REPO, p) || p;

function readFile(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } }
function walk(dir, filter, out = [], skipDirs = ['assets', 'vendor', 'node_modules', '.git', 'cache']) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (skipDirs.includes(e.name)) continue; walk(p, filter, out, skipDirs); }
    else if (filter(p)) out.push(p);
  }
  return out;
}
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function lineOf(text, idx) { return text.slice(0, idx).split('\n').length; }

/** 规则容器：hard 检查（ok→pass / !ok→fail）+ 漂移项（warn，不改退出码，除非 --strict） */
function rule(name, fn) {
  const r = { name, checks: [], drift: [], error: null };
  try { fn(r); } catch (e) { r.error = String((e && e.stack) || e); }
  const bad = r.checks.filter((c) => !c.ok);
  const status = r.error ? '✗' : (bad.length ? '✗' : (r.drift.length ? '△' : '✓'));
  if (r.error || bad.length) fail++; else pass++;
  if (!r.error && !bad.length && r.drift.length) warnN++;
  results.push(r);
  console.log(`\n[${results.length}] ${name}  ${status}`);
  if (r.error) { console.log('  ✗ 规则自身异常: ' + r.error.split('\n')[0]); return; }
  for (const c of r.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.msg}`);
  for (const d of r.drift) console.log(`  ⚠ 漂移(不改退出码，--strict 才 fail): ${d}`);
}
const ok = (r, cond, msg) => r.checks.push({ ok: !!cond, msg });
const drift = (r, msg) => r.drift.push(msg);

/* ================= [1] port-single-source ================= */
rule('port-single-source', (r) => {
  const serve = readFile(path.join(Q3D, 'serve.js')) || '';
  const m = serve.match(/Number\(\s*process\.env\.PORT\s*\)\s*\|\|\s*(\d{2,5})/);
  ok(r, !!m && Number(m[1]) === EXP.SERVE_JS_DEFAULT_PORT,
    `qingya3d/serve.js 默认端口 = ${m ? m[1] : '未解析到'}（期望 ${EXP.SERVE_JS_DEFAULT_PORT}，即"旧入口兼容"）`);
  ok(r, /PORT/.test(serve) && /process\.env\.HOST|process\.env\.PORT/.test(serve),
    'serve.js 端口/主机可由环境变量覆盖（手机常驻以 PORT=18902 起）');

  const docs = ['README.md', '运行说明_桌面版.txt'].map((f) => path.join(Q3D, f)).filter((p) => fs.existsSync(p));
  let mainMentions = 0, legacyBad = [], otherPorts = [];
  for (const p of docs) {
    const s = readFile(p) || '';
    s.split('\n').forEach((line, i) => {
      const n = i + 1;
      if (new RegExp(`\\b${EXP.MAIN_PORT}\\b`).test(line)) mainMentions++;
      if (new RegExp(`\\b${EXP.LEGACY_PORT}\\b`).test(line) && !/旧入口|兼容|历史|旧服|旧进程|已失效|仍是/.test(line)) legacyBad.push(`${rel(p)}:${n}`);
      for (const pm of line.matchAll(/\b(1?\d{4})\b/g)) {
        const v = Number(pm[1]);
        if ([EXP.MAIN_PORT, EXP.LEGACY_PORT, EXP.DOWNLOAD_PORT].includes(v)) continue;
        // 与"游戏入口"无关的辅助端口：PC 桥接/无头截图/调试通道（README 347 行 8788 属此类）
        if (EXP.NON_ENTRY_PORTS.includes(v)) continue;
        if (/桥接|pc_bridge|无头|headless|截图|PowerShell|Debug/i.test(line)) continue;
        if (!/https?:\/\/|入口|端口|port/i.test(line)) continue;
        otherPorts.push(`${rel(p)}:${n} → ${v}`);
      }
    });
  }
  ok(r, mainMentions >= 3, `文档把 ${EXP.MAIN_PORT} 写成主入口（命中 ${mainMentions} 行：README.md + 运行说明_桌面版.txt）`);
  ok(r, legacyBad.length === 0, `${EXP.LEGACY_PORT} 的每处文档出现都标注「旧入口兼容/仍是」（未标注 ${legacyBad.length} 处）${legacyBad.slice(0, 6).join(', ')}`);
  ok(r, otherPorts.length === 0, `没有其它端口被当作入口（${otherPorts.slice(0, 6).join(', ') || '0 处'}）`);
  const watch = readFile(path.join(REPO, 'cache/tmp/serve_watch.sh'));
  if (watch) {
    const ports = [...watch.matchAll(/PORT=(\d{2,5})/g)].map((x) => Number(x[1]));
    ok(r, ports.includes(EXP.MAIN_PORT) && ports.includes(EXP.LEGACY_PORT),
      `常驻脚本 cache/tmp/serve_watch.sh 同时拉起 ${EXP.MAIN_PORT}(主) + ${EXP.LEGACY_PORT}(旧) [${ports.join(',')}]（只读核对，不改）`);
  } else {
    drift(r, 'cache/tmp/serve_watch.sh 不存在，跳过常驻脚本端口核对');
  }
  if (legacyBad.length) drift(r, `建议给这些行补「旧入口兼容」注记（README 不在本任务写权限内）：${legacyBad.slice(0, 8).join(', ')}`);
});

/* ================= [2] url-switch-real ================= */
const URL_KEY_FILES = () => [...walk(path.join(Q3D, 'js'), (p) => p.endsWith('.js')), path.join(Q3D, 'index.html')];
function extractCodeKeys() {
  const found = new Map();
  const add = (k, src) => { if (k && /^[A-Za-z][A-Za-z0-9_]*$/.test(k)) { if (!found.has(k)) found.set(k, new Set()); found.get(k).add(rel(src)); } };
  for (const f of URL_KEY_FILES()) {
    const s = readFile(f); if (!s) continue;
    for (const m of s.matchAll(/\.(?:get|has)\(\s*['"]([A-Za-z0-9_]+)['"]/g)) add(m[1], f);
    for (const m of s.matchAll(/\b(?:num|numQ|flag|int|str)\(\s*['"]([A-Za-z0-9_]+)['"]/g)) add(m[1], f);
    for (const m of s.matchAll(/\bnum\(\s*qs\s*,\s*['"]([A-Za-z0-9_]+)['"]/g)) add(m[1], f);
  }
  return found;
}
/** `?a/b/c=0` → [a, ab?, ...]：大写后缀按词干替换（eyeX/Y/Z→eyeX,eyeY,eyeZ），小写段独立成键（dof/bloom→bloom） */
function expandSlashToken(tok) {
  const parts = tok.split('/');
  const out = [parts[0]];
  for (const seg of parts.slice(1)) {
    if (!seg) continue;
    if (/^[A-Z]/.test(seg)) { const stem = parts[0].replace(/[A-Z][A-Za-z0-9]*$/, ''); out.push(stem + seg); }
    else out.push(seg);
  }
  return out;
}
function extractReadmeKeys() {
  const s = readFile(path.join(Q3D, 'README.md')) || '';
  const found = new Map();
  s.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/[?&]([A-Za-z][A-Za-z0-9_]*(?:\/[A-Za-z][A-Za-z0-9_]*)*)/g)) {
      const removed = /已移除|已废止|废弃|作废|已删|不存在|gone|removed/.test(line);
      for (const k of expandSlashToken(m[1])) {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(k)) continue;
        if (!found.has(k)) found.set(k, { line: i + 1, removed, text: line.trim().slice(0, 90) });
      }
    }
  });
  return found;
}
rule('url-switch-real', (r) => {
  const code = extractCodeKeys();
  const readme = extractReadmeKeys();
  const missing = [...code.keys()].filter((k) => !readme.has(k)).sort();
  const extraRaw = [...readme.keys()].filter((k) => !code.has(k));
  const extra = extraRaw.filter((k) => !readme.get(k).removed).sort();
  const removedDoc = extraRaw.filter((k) => readme.get(k).removed).sort();
  ok(r, code.size >= 40, `从 js/*.js + index.html 提取到 ${code.size} 个 URL 开关读取键（阈值 ≥40）`);
  ok(r, readme.size >= 30, `README.md 提到 ${readme.size} 个开关键`);
  if (removedDoc.length) ok(r, true, `README 明确标注"已移除"的开关 ${removedDoc.length} 个（不计多记）：${removedDoc.join(', ')}`);
  if (missing.length) drift(r, `README 漏记 ${missing.length} 个仍可用的开关：${missing.join(', ')}`);
  if (extra.length) drift(r, `README 多记 ${extra.length} 个代码里不存在的开关：${extra.slice(0, 12).join(', ')}`);
  ok(r, true, `双向核对完成：漏记 ${missing.length} / 多记 ${extra.length}（详见上方 ⚠）`);
});

/* ================= [3] touch-default-policy ================= */
rule('touch-default-policy', (r) => {
  const html = readFile(path.join(Q3D, 'index.html')) || '';
  ok(r, /new URLSearchParams\(location\.search\)/.test(html) && /pointer:\s*coarse/.test(html) && /matchMedia/.test(html),
    'index.html 有触屏判定（URLSearchParams + matchMedia("(pointer: coarse)")）');
  ok(r, /q\.set\(\s*['"]touch['"]\s*,\s*['"]1['"]\s*\)/.test(html) && /location\.replace\(/.test(html),
    'index.html 触屏设备自动跳转 ?touch=1（q.set + location.replace）');
  ok(r, /q\.get\(\s*['"]desktop['"]\s*\)/.test(html) || /q\.has\(\s*['"]desktop['"]/.test(html),
    'index.html 保留 ?desktop=1 回 PC 布局的旁路');
  const docs = ['README.md', '运行说明_桌面版.txt', 'tools/README_M66_GUARD.md'].map((f) => path.join(Q3D, f));
  const bad = [];
  for (const p of docs) {
    const s = readFile(p); if (!s) continue;
    s.split('\n').forEach((line, i) => {
      if (!line.includes('touch')) return;
      if (/需显式\s*`?\?touch=1|必须加\s*`?\?touch=1|默认是\s*PC\s*键鼠[；;].{0,12}网址后加.{0,12}touch=1\s*才启用|显式\s*`?\?touch=1`?\s*(才|方)启用/.test(line)) bad.push(`${rel(p)}:${i + 1}`);
    });
  }
  ok(r, bad.length === 0, `文档里没有「触屏需显式 ?touch=1」的旧口径（命中 ${bad.length} 处）${bad.slice(0, 4).join(', ')}`);
  const readme = readFile(path.join(Q3D, 'README.md')) || '';
  ok(r, /触屏设备\s*\*{0,2}自动|自动.{0,4}触屏|自动进精简/.test(readme), 'README 明确写了触屏"自动"进精简/touch（与 index.html 一致）');
  if (bad.length) drift(r, `旧口径残留行：${bad.join(', ')}（README 不在本任务写权限内，交 lead）`);
});

/* ================= [4] hero-triangle-whitelist ================= */
const HARD_SCOPE = () => [
  ...walk(path.join(Q3D, 'js'), (p) => /\.(js|mjs)$/.test(p)),
  ...walk(path.join(Q3D, 'tools'), (p) => /\.(js|mjs|json)$/.test(p)),
  path.join(Q3D, 'index.html'), path.join(Q3D, 'package.json')
].filter((p) => !/docs_rules_check\.mjs$/.test(p)); // 本文件自带黑/白名单，跳过自身
const HISTORY_SCOPE = () => [
  path.join(Q3D, 'README.md'), path.join(Q3D, '运行说明_桌面版.txt'),
  ...walk(path.join(REPO, 'qingya'), (p) => /\.(md|txt)$/.test(p)),
  ...walk(path.join(REPO, 'art'), (p) => /\.(md|txt)$/.test(p))
];
rule('hero-triangle-whitelist', (r) => {
  const scan = (files, strip) => {
    const hits = [];
    for (const p of files) {
      let s = readFile(p); if (s == null) continue;
      if (strip) s = stripComments(s);
      s = s.replace(/,(\d{3})\b/g, '$1'); // 108,260 → 108260
      s.split('\n').forEach((line, i) => {
        for (const m of line.matchAll(/\b(\d{5,6})\b/g)) {
          const v = Number(m[1]);
          if (EXP.HERO_TRIS_BLACK.includes(v)) hits.push({ p: rel(p), line: i + 1, v, kind: 'BLACK' });
          else if (EXP.HERO_TRIS_WHITE.includes(v)) hits.push({ p: rel(p), line: i + 1, v, kind: 'WHITE' });
        }
      });
    }
    return hits;
  };
  const hard = scan(HARD_SCOPE(), true);
  const hardBlack = hard.filter((h) => h.kind === 'BLACK');
  const hardWhite = [...new Set(hard.filter((h) => h.kind === 'WHITE').map((h) => h.v))].sort((a, b) => a - b);
  ok(r, hardBlack.length === 0, `代码/现行文件（js + tools + index.html + package.json）无黑名单三角数字（命中 ${hardBlack.length}）${hardBlack.slice(0, 6).map((h) => `${h.p}:${h.line}(${h.v})`).join(', ')}`);
  ok(r, hardWhite.every((v) => EXP.HERO_TRIS_WHITE.includes(v)),
    `代码里出现的 hero 三角数字全在白名单内：${hardWhite.join(', ')}`);
  const hist = scan(HISTORY_SCOPE(), false);
  const histBlack = hist.filter((h) => h.kind === 'BLACK');
  const byNum = {};
  for (const h of histBlack) (byNum[h.v] = byNum[h.v] || new Set()).add(h.p);
  const histDesc = Object.keys(byNum).sort((a, b) => a - b).map((v) => `${v}×${byNum[v].size}文件`).join(' ');
  if (histBlack.length) {
    const msg = `历史文档（README/规划/art）含黑名单数字 ${histBlack.length} 处：${histDesc} —— 只列清单不 fail（历史记录，且 README/art 不在本任务写权限内）`;
    if (STRICT_HISTORY) ok(r, false, msg); else { ok(r, true, msg.replace('只列清单不 fail', '按约定不 fail')); drift(r, `历史/规划文档黑名单清单：${[...new Set(histBlack.map((h) => `${h.p}:${h.line}(${h.v})`))].slice(0, 10).join(', ')}`); }
  } else ok(r, true, '历史文档里也没有黑名单数字');
});

/* ================= [5] no-bodge-default ================= */
rule('no-bodge-default', (r) => {
  const src = readFile(path.join(Q3D, 'js/heroparts.js')) || '';
  const i = src.indexOf('export const NECK_FIX');
  const body = i >= 0 ? src.slice(i, i + 400) : '';
  const en = body.match(/enabled:\s*(true|false)/);
  ok(r, !!en && en[1] === 'false', `NECK_FIX.enabled === false（M66 止血，读到 ${en ? en[1] : '未解析到'}）`);
  ok(r, /qs\.get\(\s*['"]neckFix['"]\s*\)\s*===\s*['"]1['"]/.test(src), "保留手动开：?neckFix=1 仍能打开补件（qs.get('neckFix') === '1'）");
  ok(r, /qs\.get\(\s*['"]neckSleeve['"]\s*\)\s*===\s*['"]1['"]/.test(src), '保留调试口：?neckSleeve=1 仍能打开肤色颈套');
  const docStart = src.lastIndexOf('/**', i);
  const docBlock = docStart >= 0 ? src.slice(docStart, i) : '';
  const bodge = [];
  docBlock.split('\n').forEach((l, k) => { if (/默认(开|开启|启用)|inline[ _-]?default\s*on/.test(l)) bodge.push(`注释 +${k + 1} 行: ${l.trim().slice(0, 60)}`); });
  ok(r, bodge.length === 0, `NECK_FIX 上方注释不再宣称「补件默认开」（命中 ${bodge.length}）${bodge.slice(0, 3).join(' | ')}`);
  ok(r, /M66\s*止血[\s\S]{0,120}默认关闭|默认关闭/.test(docBlock), '注释里明确写了「M66 止血 / 默认关闭」的理由');
  const bp = src.match(/basePos:\s*\{\s*x:\s*(-?[\d.]+),\s*y:\s*([\d.]+),\s*z:\s*(-?[\d.]+)\s*\}/);
  ok(r, !!bp && Math.abs(Number(bp[2]) - EXP.HEAD_RAW_Y) < 1e-9,
    `HERO_PARTS.basePos.y = ${bp ? bp[2] : '未解析到'}（M66 止血期望 ${EXP.HEAD_RAW_Y}）`);
  ok(r, !!bp && Number(bp[1]) === -0.0023 && Number(bp[3]) === 0, `basePos.x/z 未被动过（${bp ? `${bp[1]}, ${bp[3]}` : '?'}）`);
  ok(r, /不再靠叠加程序化几何|补丁引出新补丁|以贷养贷|回到头件/.test(src), '注释记录了"不再靠叠加程序化几何遮缝"的止血理由');
});

/* ================= [6] no-quest-words ================= */
rule('no-quest-words', (r) => {
  const files = ['js/npcs.js', 'js/paths.js'].map((f) => path.join(Q3D, f));
  const allow = (process.env.QY_QUEST_WHITELIST || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hits = [];
  for (const p of files) {
    const s = readFile(p); if (s == null) { ok(r, false, `缺文件 ${rel(p)}`); continue; }
    const code = stripComments(s);
    for (const w of EXP.QUEST_WORDS) {
      if (allow.includes(w)) continue;
      for (const m of code.matchAll(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))) {
        hits.push(`${rel(p)}:${lineOf(code, m.index)}(${w})`);
      }
    }
  }
  ok(r, hits.length === 0, `去注释后 npcs.js/paths.js 无「任务/接取/奖励/打勾/主线」等词（命中 ${hits.length}）${hits.slice(0, 8).join(', ')}`);
  const npcs = readFile(path.join(Q3D, 'js/npcs.js')) || '';
  const paths = readFile(path.join(Q3D, 'js/paths.js')) || '';
  ok(r, /差事/.test(paths) && !/任务栏/.test(stripComments(paths)), '设计用词是「差事」（不是任务栏/任务列表）');
  ok(r, /不派任务|不派活|不接取任务|不催你/.test(npcs) || /不派活|不派任务|不接取/.test(paths),
    'NPC/paths 注释里保留了"不派任务/不派活"的底线说明（原文命中；违禁词判定只看去注释后的代码与文案）');
  if (allow.length) drift(r, `已按 QY_QUEST_WHITELIST 白名单豁免：${allow.join(', ')}`);
});

/* ================= [7] realm-constants ================= */
rule('realm-constants', (r) => {
  const paths = readFile(path.join(Q3D, 'js/paths.js')) || '';
  const m = paths.match(/export const REALMS\s*=\s*\[([^\]]*)\]/);
  const realms = m ? [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]) : [];
  const mx = paths.match(/export const MAX_XUAN_GUAN\s*=\s*(\d+)/);
  const maxXuan = mx ? Number(mx[1]) : NaN;
  ok(r, realms.length === EXP.REALMS.length, `paths.js REALMS 数量 = ${realms.length}（期望 ${EXP.REALMS.length}）：${realms.join('/')}`);
  ok(r, realms.join(',') === EXP.REALMS.join(','), `REALMS 境名与硬编码期望逐项一致（${realms.join('、')}）`);
  ok(r, maxXuan === EXP.MAX_XUAN_GUAN, `paths.js MAX_XUAN_GUAN = ${maxXuan}（期望 ${EXP.MAX_XUAN_GUAN}）`);
  const dp = path.join(REPO, 'qingya/DESIGN_PRINCIPLES.md');
  const ds = readFile(dp);
  if (ds == null) { drift(r, 'qingya/DESIGN_PRINCIPLES.md 不存在，跳过设计文档比对'); return; }
  const line = ds.split('\n').find((l) => /九境名|REALMS/.test(l) && /初玄/.test(l));
  const docRealms = line ? EXP.REALMS.filter((x) => line.includes(x)) : [];
  const docMax = ds.match(/玄关上限\s*(\d+)/);
  ok(r, docRealms.length === EXP.REALMS.length, `DESIGN_PRINCIPLES.md 九境名逐项与代码一致（doc 命中 ${docRealms.length}/${EXP.REALMS.length}）${line ? '' : '（未找到九境名行）'}`);
  ok(r, !!docMax && Number(docMax[1]) === EXP.MAX_XUAN_GUAN, `DESIGN_PRINCIPLES.md「玄关上限 ${docMax ? docMax[1] : '?'}」= 代码值 ${EXP.MAX_XUAN_GUAN}`);
  if (!(docRealms.length === EXP.REALMS.length && docMax && Number(docMax[1]) === EXP.MAX_XUAN_GUAN)) {
    drift(r, '设计文档与代码口径不一致：请人工核对（本项按约定只报不 fail）');
  }
});

/* ================= 汇总 ================= */
const driftTotal = results.reduce((a, r) => a + r.drift.length, 0);
console.log('\n--- docs_rules_check 汇总 ---');
console.log(`rules=${results.length} passed=${pass} failed=${fail} warned=${warnN} driftItems=${driftTotal} strict=${STRICT} strictHistory=${STRICT_HISTORY}`);
if (driftTotal) {
  console.log('[漂移清单]');
  for (const r of results) for (const d of r.drift) console.log(`  ⚠ ${r.name}: ${d}`);
}
if (JSON_OUT) console.log('\n[JSON]\n' + JSON.stringify(results.map((r) => ({ name: r.name, checks: r.checks, drift: r.drift, error: r.error })), null, 1));
if (fail || (STRICT && driftTotal)) process.exitCode = 1;
