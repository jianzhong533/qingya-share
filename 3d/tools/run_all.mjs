#!/usr/bin/env node
/* ============================================================
 * 青崖问道 · 3D —— M66 一键全测（run_all.mjs）
 *
 * 顺序跑 11 个探针 + docs_rules_check（纯静态守卫），逐项打印 passed/failed 与退出码，最后汇总。
 * 用法：
 *   node tools/run_all.mjs              # 全跑（含 npcparts/char_look 等重项）
 *   node tools/run_all.mjs --fast       # 跳过重项（npcparts_check / char_look_check）
 *   node tools/run_all.mjs --only=hero  # 只跑文件名含 hero 的项（可多次）
 *   node tools/run_all.mjs --list       # 只列出计划跑的项
 *   node tools/run_all.mjs -v           # 失败时也打印该探针完整输出（默认只打印末尾 30 行）
 *   node tools/run_all.mjs --timeout=600000
 *
 * 口径：**以子进程退出码为准**（0=通过）；同时尽量从输出里解析 passed/failed 数字做展示，
 *      解析不到就显示 exit code（不会因为解析失败而误判通过/失败）。
 * 退出码：任何一项失败 → 1；全通过 → 0。
 * ============================================================ */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const Q3D = path.resolve(HERE, '..');
const ARGV = process.argv.slice(2);
const FAST = ARGV.includes('--fast');
const VERBOSE = ARGV.includes('-v') || ARGV.includes('--verbose');
const LIST = ARGV.includes('--list');
const ONLY = ARGV.filter((a) => a.startsWith('--only=')).map((a) => a.slice(7));
const TIMEOUT = (() => {
  const a = ARGV.find((x) => x.startsWith('--timeout='));
  const v = a ? Number(a.slice(10)) : 0;
  return Number.isFinite(v) && v > 0 ? v : 900000; // 默认 15 分钟/项
})();

/* 11 个探针 + 1 个静态守卫（顺序即执行顺序） */
const PROBES = [
  { file: 'simcheck.mjs', label: '运行时冒烟（真 three.js + 假渲染器/DOM）' },
  { file: 'heroparts_check.mjs', label: '主角分件装配（真 GLB；M66 止血口径）' },
  { file: 'char_look_check.mjs', label: '脸/眼/发材质与后处理', heavy: true },
  { file: 'movefeel_check.mjs', label: '移动手感 / 走跑切换' },
  { file: 'pathscheck.mjs', label: '门路 / 人物卷 / 存档' },
  { file: 'townwalk_check.mjs', label: '临溪镇行走 / 落点' },
  { file: 'linxi_npc_check.mjs', label: '临溪镇 6 位镇民话头' },
  { file: 'npcparts_check.mjs', label: '村人分件（141MB 资产；最重）', heavy: true },
  { file: 'collision_check.mjs', label: '真形碰撞：道具/建筑/山门/树石/相机/门洞' },
  { file: 'cultivation_check.mjs', label: 'M70 场景打坐吐纳：三处点/玄气公式/破境特效/修为 HUD/优先级' },
  { file: 'tripotest.mjs', label: 'TripoHero 动作机' },
  { file: 'docs_rules_check.mjs', label: 'M66 文档/口径静态守卫（端口/开关/三角/止血/违禁词）' }
];

function parseCounts(out) {
  // 取**最后一次**出现（探针内部可能引用子进程计数，最后一行才是汇总）
  const last = (re) => { let m = null; for (const x of out.matchAll(re)) m = x; return m; };
  let m = last(/passed=(\d+)\s+failed=(\d+)/g);
  if (m) return { passed: Number(m[1]), failed: Number(m[2]) };
  m = last(/(\d+)\s*通过\s*\/\s*(\d+)\s*失败/g);
  if (m) return { passed: Number(m[1]), failed: Number(m[2]) };
  m = last(/(\d+)\s+passed,\s*(\d+)\s+failed/g);
  if (m) return { passed: Number(m[1]), failed: Number(m[2]) };
  m = last(/rules=(\d+)\s+passed=(\d+)\s+failed=(\d+)/g);
  if (m) return { passed: Number(m[2]), failed: Number(m[3]), note: `rules=${m[1]}` };
  m = last(/---\s*errors:\s*(\d+)/g);
  if (m) return { errors: Number(m[1]) };
  m = last(/fails\s+(\d+)/g);
  if (m) return { failed: Number(m[1]) };
  if (/\ball pass\b/.test(out)) return { note: 'all pass' };
  return null;
}

const plan = PROBES.filter((p) => (!FAST || !p.heavy) && (!ONLY.length || ONLY.some((o) => p.file.includes(o))));
if (LIST) {
  console.log(`计划执行 ${plan.length}/${PROBES.length} 项${FAST ? '（--fast）' : ''}${ONLY.length ? `（--only=${ONLY.join(',')}）` : ''}：`);
  for (const p of plan) console.log(`  - ${p.file}${p.heavy ? '  [heavy]' : ''}  ${p.label}`);
  process.exit(0);
}

console.log('=== qingya3d 一键全测 run_all ===');
console.log(`目录：${Q3D}`);
console.log(`模式：${FAST ? '--fast（跳过 heavy）' : '全跑'} · 单项目超时 ${TIMEOUT}ms · ${plan.length} 项${plan.length < PROBES.length ? `（跳过 ${PROBES.length - plan.length} 项）` : ''}\n`);

const rows = [];
for (const p of plan) {
  const abs = path.join(Q3D, 'tools', p.file);
  if (!fs.existsSync(abs)) {
    rows.push({ ...p, status: 'MISSING', code: null, ms: 0, out: '' });
    console.log(`✗ ${p.file}  —— 文件不存在（${abs}）`);
    continue;
  }
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [abs], {
    cwd: Q3D, encoding: 'utf8', timeout: TIMEOUT, maxBuffer: 96 * 1024 * 1024,
    env: { ...process.env, QY_RUN_ALL: '1' }
  });
  const ms = Date.now() - t0;
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const timedOut = r.error && r.error.code === 'ETIMEDOUT';
  const code = timedOut ? 'TIMEOUT' : (r.status == null ? 'NO-EXIT' : r.status);
  const okRun = code === 0;
  const counts = parseCounts(out);
  rows.push({ ...p, status: okRun ? 'PASS' : 'FAIL', code, ms, out, counts, timedOut });
  const num = counts
    ? (counts.passed != null ? `passed=${counts.passed} failed=${counts.failed}` : (counts.errors != null ? `errors=${counts.errors}` : (counts.note || '')))
    : '（未解析到计数，按退出码判定）';
  console.log(`${okRun ? '✓' : '✗'} ${p.file.padEnd(24)} ${okRun ? 'PASS' : 'FAIL'}  exit=${code}  ${(ms / 1000).toFixed(1)}s  ${num}`);
  if (!okRun) {
    const lines = out.trimEnd().split('\n');
    const show = VERBOSE ? lines : lines.slice(-30);
    console.log(`  —— ${p.file} 输出${VERBOSE ? '（全部）' : '（末 30 行）'} ——`);
    for (const l of show) console.log('  | ' + l);
  }
}

const pass = rows.filter((x) => x.status === 'PASS').length;
const fail = rows.filter((x) => x.status !== 'PASS').length;
const skipped = PROBES.length - rows.length;
console.log('\n--- run_all 汇总 ---');
for (const x of rows) {
  const num = x.counts && x.counts.passed != null ? ` ${x.counts.passed}/${x.counts.passed + x.counts.failed}` : '';
  console.log(`  ${x.status === 'PASS' ? '✓' : '✗'} ${x.file.padEnd(24)} ${x.status}  exit=${x.code}  ${(x.ms / 1000).toFixed(1)}s${num}`);
}
if (skipped) console.log(`  （--fast/--only 跳过 ${skipped} 项：${PROBES.filter((p) => !plan.includes(p)).map((p) => p.file).join(', ')}）`);
const totalMs = rows.reduce((a, x) => a + x.ms, 0);
console.log(`passed=${pass} failed=${fail} skipped=${skipped} 总耗时=${(totalMs / 1000).toFixed(1)}s`);
if (fail) console.log('FAILED: ' + rows.filter((x) => x.status !== 'PASS').map((x) => x.file).join(', '));
process.exit(fail ? 1 : 0);
