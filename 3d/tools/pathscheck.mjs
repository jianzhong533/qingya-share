/* 青崖问道 · 3D —— 门路/身份/时间/差事/人物卷 纯逻辑自检（不依赖 DOM/three）
 * 用法：node tools/pathscheck.mjs
 * 覆盖：初始状态 → 入宗（收徒季·考校·递帖·放榜）→ 外门→内门（举荐·空位）→ 首席（大比/长老会）→ 长老（闭关空位·长老会）；
 *       14 人动态话头覆盖与结算、差事、月例、等待/闭关、存档往返、人物卷视图；
 *       M57 临溪镇 6 位镇民（动态话题/人物卷/地名/无主线无差事/静态回退数据）。
 */
import { readFileSync } from 'node:fs';
import * as P from '../js/paths.js';

let pass = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fails.push(name + (extra ? '  ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}
const clone = (s) => P.deserializeState(P.serializeState(s));
const IDS = ['shibo', 'aheng', 'wenren', 'luo', 'shenpo', 'xuxiansheng', 'ahe', 'liu', 'gu', 'daoren', 'dizi', 'hanzhanglao', 'shoushan', 'jiaoxi'];
const SEED = 20261227;
const medTo = (t, idx, max = 30) => { let g = 0; while (P.realmIndex(t) < idx && g++ < max) P.meditate(t, 30); return g; };
const doUntil = (t, fn, chore, max = 300) => { let g = 0; while (!fn(t) && g++ < max) P.doChore(t, chore); return g; };
/** 真实路线入外门：村塾抄经养道心 → 闭关到初玄三层 → 教习画押 → 等收徒季 → 柳执事递帖 → 次日看榜 */
function makeOuter(t) {
  for (let i = 0; i < 3; i++) P.doChore(t, 'xuxian_copy'); // 道心 15
  medTo(t, 2);
  if (!P.hasExamCredential(t)) P.resolveTopic(t, 'jiaoxi', 'jiao.spar');
  if (!P.isRecruitSeason(t.day)) P.waitDays(t, P.nextRecruitSeason(t.day).daysUntil);
  const reg = P.resolveTopic(t, 'liu', 'sect.register');
  P.waitDays(t, 1);
  const claim = P.resolveTopic(t, 'liu', 'sect.exam');
  return { reg, claim };
}

console.log('\n[1] 初始状态');
let s = P.createInitialState({ seed: SEED, xuanGuan: 3 });
ok('名号/境界/玄关/银两/日期', s.name === '青崖客' && P.realmName(s) === '初玄一层' && s.xuanGuan === 3 && s.silver === 50 && s.day === 1, `${P.realmName(s)} · ${P.xuanGuanLabel(s)} · 银${s.silver} · ${P.dateShort(s.day)}`);
ok('初始身份=散人、已知门路=入宗', s.identity.sect === 'none' && s.knownPaths.join() === 'sect.enter');
ok('九境十层 & 玄关上限56', P.REALMS.length === 9 && P.LAYERS_PER_REALM === 10 && P.MAX_XUAN_GUAN === 56);
ok('收徒季三年一开（第1年3/15~29）', P.isRecruitSeason(P.dayFromYMD(1, 3, 15)) && P.isRecruitSeason(P.dayFromYMD(1, 3, 29)) && !P.isRecruitSeason(P.dayFromYMD(2, 3, 15)) && P.isRecruitSeason(P.dayFromYMD(4, 3, 15)));
ok('非收徒季不能报名入宗', P.canRegisterNow(P.createInitialState({ seed: SEED })) === false);

console.log('\n[2] 14 人动态话头：结构与结算');
{
  const st = P.createInitialState({ seed: SEED, xuanGuan: 3 });
  let planCount = 0, dynCount = 0, bad = [];
  for (const id of IDS) {
    const plan = P.planTopics(id, st);
    if (plan === null) { console.log('  · ' + id + ' 沿用静态三话头'); continue; }
    planCount++;
    if (plan.length !== 3) bad.push(id + ' 话头数=' + plan.length);
    for (const it of plan) {
      if (it.key) dynCount++;
      else if (!(it.staticIndex >= 0 && it.staticIndex < 3)) bad.push(id + ' staticIndex=' + it.staticIndex);
    }
    const s2 = clone(st);
    for (const it of plan) {
      if (!it.key) continue;
      let r = null;
      try { r = P.resolveTopic(s2, id, it.key); } catch (e) { bad.push(id + ':' + it.key + ' 抛错 ' + e.message); continue; }
      if (!r || !Array.isArray(r.lines) || !r.lines.length || !r.lines.every((l) => l && typeof l.t === 'string' && l.t.length)) bad.push(id + ':' + it.key + ' 台词为空');
    }
  }
  ok('12 人有动态话头，wenren/ahe 沿用静态', planCount === 12, `planCount=${planCount} dynamic=${dynCount}`);
  ok('动态话头均 3 项、staticIndex 合法、台词非空', bad.length === 0, bad.join('; '));
  ok('首话头至少 2 句（simcheck 连续两句契约）', IDS.every((id) => {
    const plan = P.planTopics(id, clone(st));
    if (!plan || !plan[0].key) return true;
    return P.resolveTopic(clone(st), id, plan[0].key).lines.length >= 2;
  }));
  ok('unknown key 有兜底台词', (() => { const r = P.resolveTopic(clone(st), 'liu', 'no.such.key'); return r && r.ok === false && r.lines.length >= 1; })());
}

console.log('\n[3] 入宗全流程（真实路线：差事→闭关→考校→等收徒季→递帖→放榜）');
{
  let t = P.createInitialState({ seed: SEED, xuanGuan: 3 });
  const d0 = P.dateShort(t.day);
  P.resolveTopic(t, 'shibo', 'chore.shibo_errand');
  ok('差事耗时=3 时（一桩差事后时辰前进 3 小时）', t.day === 1 && t.hour === 11, `${P.dateShort(t.day)} ${t.hour}:${String(t.minute).padStart(2, '0')}（自 ${d0}）`);
  for (let i = 0; i < 7; i++) P.resolveTopic(t, 'shibo', 'chore.shibo_errand');
  ok('差事：8 次送信后道心≥15、银两增加', t.daoHeart >= 15 && t.silver > 50, `道心=${t.daoHeart} 银=${t.silver} 日=${P.dateShort(t.day)} 人情石伯=${P.relationLabel(t, 'shibo')}`);
  ok('差事有记录（choreLog）', t.choreLog.length === 8 && t.choreLog.every((x) => x.outcome === 'done' || x.outcome === 'failed'));
  const med = P.meditate(t, 30);
  ok('闭关一月涨玄气并升境', P.realmIndex(t) >= 2 && med.gain > 0, `${P.realmName(t)} 玄气+${med.gain} 道心+${med.daoGain}`);
  ok('条件未齐时韩长老考校说不', (() => {
    const s2 = P.createInitialState({ seed: SEED });
    const r = P.resolveTopic(s2, 'hanzhanglao', 'han.exam');
    return r.ok === false && /还差|先/.test(r.lines.map((l) => l.t).join(''));
  })());
  ok('入魔≥30 时教习不肯画押', (() => {
    const s2 = clone(t); s2.demon = 30;
    const r = P.resolveTopic(s2, 'jiaoxi', 'jiao.spar');
    return r.ok === false && /戾气|心魔|火气/.test(r.lines.map((l) => l.t).join(''));
  })());
  let r = P.resolveTopic(t, 'jiaoxi', 'jiao.spar');
  ok('教习考校画押成功', r.ok === true && P.hasExamCredential(t), r.lines[0].t.slice(0, 18));
  if (!P.isRecruitSeason(t.day)) P.waitDays(t, P.nextRecruitSeason(t.day).daysUntil);
  ok('等到收徒季（3/15~29）', P.isRecruitSeason(t.day), P.dateShort(t.day));
  ok('收徒季话头出现「我要报名」', (P.planTopics('liu', t) || []).some((x) => x.key === 'sect.register'));
  r = P.resolveTopic(t, 'liu', 'sect.register');
  ok('递名帖成功（名册已递）', r.ok === true && !!t.flags.registered, P.dateShort(t.day));
  ok('递帖当日：话头变「问名册的事（已递帖）」', (P.planTopics('liu', t) || []).some((x) => x.key === 'sect.exam.wait' || x.key === 'sect.exam'));
  if ((P.planTopics('liu', t) || []).some((x) => x.key === 'sect.exam.wait')) {
    r = P.resolveTopic(t, 'liu', 'sect.exam.wait');
    ok('递帖当夜不放榜（pending）', r.ok === false && r.pending === true && r.lines.length >= 2);
  }
  ok('放榜前仍是散人', t.identity.sect === 'none');
  P.waitDays(t, 1);
  ok('次日话头变「来看放榜」', (P.planTopics('liu', t) || []).some((x) => x.key === 'sect.exam'));
  r = P.resolveTopic(t, 'liu', 'sect.exam');
  ok('放榜：入青崖宗外门（sect.exam 台词不空）', r.ok === true && r.passed === true && t.identity.sect === 'outer' && t.items['青崖宗外门腰牌'] === 1 && r.lines.length >= 2 && r.lines[0].t !== '……', `${P.titleFor(t)} · ${P.dateShort(t.day)}`);
  ok('入宗后已知门路增加内门', t.knownPaths.includes('sect.inner') && t.knownPaths.includes('sect.chief') === false);
  ok('外门话头：问升内门条件/差事/差在哪', (() => { const plan = P.planTopics('liu', t); return plan && plan[0].key === 'sect.inner.cond' && plan[1].key === 'sect.chores'; })());
  ok('未到月初：账上无月例，领月例被拒', (() => { const s3 = clone(t); s3.stipendDue = { months: 0, silver: 0, contribution: 0 }; return P.claimStipend(s3).ok === false; })());
  ok('外门可做宗门差事（抄经/送信/守山）', P.choreAvailable(t, 'copy_sutra').ok === true && P.choreAvailable(t, 'letter').ok === true && P.choreAvailable(t, 'guard_mountain').ok === true);
  ok('外门仍可做村中差事', P.choreAvailable(t, 'shibo_errand').ok === true);
  ok('外门→内门条件未齐时递帖被拒并说明差在哪', (() => {
    const s3 = clone(t);
    const rr = P.resolveTopic(s3, 'hanzhanglao', 'sect.inner.apply');
    return rr.ok === false && /还差|先/.test(rr.lines.map((l) => l.t).join(''));
  })());
  ok('入宗后入宗门路状态=已入门', P.pathStatus(t, 'sect.enter').key === 'done' && P.pathView(t, 'sect.enter').statusLabel.includes('外门'));
}

console.log('\n[4] 外门→内门：差事+闭关+举荐+空位');
{
  let t = P.createInitialState({ seed: SEED, xuanGuan: 4 });
  const { reg, claim } = makeOuter(t);
  ok('真实路线入外门', t.identity.sect === 'outer' && reg.ok && claim.ok, `${P.dateShort(t.day)} 银${t.silver} 道心${t.daoHeart}`);
  for (let i = 0; i < 12; i++) P.doChore(t, 'copy_sutra');   // 道心+60 贡献+72
  for (let i = 0; i < 10; i++) P.doChore(t, 'letter');       // 贡献+80 银+150 柳人情+30
  medTo(t, 8);
  ok('内门底子：初玄九层 / 道心50 / 贡献100', P.innerBaseOk(t), `${P.realmName(t)} 道心${t.daoHeart} 贡献${t.contribution} 银${t.silver} 日=${P.dateShort(t.day)}`);
  ok('举荐前：缺举荐', P.recommendValid(t) === false);
  ok('柳照野人情到「熟络」', P.relationOf(t, 'liu') >= 25, P.relationLabel(t, 'liu'));
  let r = P.resolveTopic(t, 'liu', 'sect.inner.recommend.liu');
  ok('柳照野愿举荐', r.ok === true && P.recommendValid(t), r.lines[0].t.slice(0, 16));
  if (P.innerVacancy(t) < 1) {
    ok('内门满员时递帖被拒且保留举荐', (() => {
      const s3 = clone(t);
      const rr = P.resolveTopic(s3, 'hanzhanglao', 'sect.inner.apply');
      return rr.ok === false && rr.kept === true && P.recommendValid(s3);
    })());
    const n = P.nextRecruitSeason(t.day);
    P.waitDays(t, n.daysUntil);
    ok('收徒季开山门空出一席', P.innerVacancy(t) >= 1, `空位=${P.innerVacancy(t)} 日=${P.dateShort(t.day)}`);
  }
  const before = t.identity.sect;
  r = P.resolveTopic(t, 'hanzhanglao', 'sect.inner.apply');
  ok('有举荐+有空位+底子齐：递帖入内门', before === 'outer' && r.ok === true && t.identity.sect === 'inner' && t.items['青崖宗内门腰牌'] === 1, `${P.titleFor(t)} 日=${P.dateShort(t.day)}`);
  ok('入内门后门路：首席已发现、内门状态=已入内门', t.knownPaths.includes('sect.chief') && P.pathStatus(t, 'sect.inner').key === 'done');
  ok('月例：跨月初记账×N，可领（银/贡献入账）', (() => {
    const s3 = clone(t); const s0 = s3.silver, c0 = s3.contribution;
    P.waitDays(s3, 31);
    const due = s3.stipendDue.months;
    const a = P.claimStipend(s3);
    return due >= 1 && a.ok === true && s3.silver === s0 + a.silver && s3.contribution === c0 + a.contribution;
  })());
}

console.log('\n[5] 内门→首席（论剑大比夺魁）→ 长老（闭关空位·长老会）');
{
  let t = P.createInitialState({ seed: SEED, xuanGuan: 5 });
  makeOuter(t);
  for (let i = 0; i < 12; i++) P.doChore(t, 'copy_sutra');
  for (let i = 0; i < 10; i++) P.doChore(t, 'letter');
  medTo(t, 8);
  P.resolveTopic(t, 'liu', 'sect.inner.recommend.liu');
  if (P.innerVacancy(t) < 1) P.waitDays(t, P.nextRecruitSeason(t.day).daysUntil);
  let r = P.resolveTopic(t, 'hanzhanglao', 'sect.inner.apply');
  ok('入内门', t.identity.sect === 'inner', r.ok ? `${P.titleFor(t)} ${P.dateShort(t.day)}` : r.lines[0].t);
  // 首席底子：入玄三层 / 道心65 / 贡献260 / 入魔<40
  medTo(t, 12);
  doUntil(t, (x) => x.contribution >= 260, 'copy_sutra');
  ok('首席底子齐（入玄三层+）', P.chiefBaseOk(t), `${P.realmName(t)} 道心${t.daoHeart} 贡献${t.contribution} 入魔${t.demon}`);
  if (!P.dabiInfo(t.day).isRegister) {
    const info = P.dabiInfo(t.day);
    P.waitDays(t, Math.max(1, info.nextStartDay - t.day));
  }
  ok('到论剑大比报名期（9/9~15）', P.isDabiRegister(t.day), P.dateShort(t.day));
  if (!P.hasExamCredential(t)) P.resolveTopic(t, 'jiaoxi', 'jiao.spar');
  r = P.resolveTopic(t, 'jiaoxi', 'jiao.dabi');
  ok('报名论剑大比（需教习画押）', r.ok === true && !!t.flags.dabi, r.ok ? '' : r.lines[0].t);
  ok('大比报名后可用话头', (P.planTopics('jiaoxi', t) || []).some((x) => x.key === 'jiao.dabi.wait' || x.key === 'jiao.dabi'));
  P.waitDays(t, Math.max(1, P.dabiInfo(t.day).resultDay - t.day)); // 到九月十六
  ok('九月十六放榜：夺魁拜内门首席', t.identity.sect === 'chief' && t.items['首席剑印'] === 1, `${P.titleFor(t)} 日=${P.dateShort(t.day)}`);
  ok('首席后门路：长老已发现、首席状态=已为首席', t.knownPaths.includes('sect.elder') && P.pathStatus(t, 'sect.chief').key === 'done');
  // 长老底子：入玄七层 / 道心80 / 贡献500 / 入魔<50；空位每年10/15~次年2/14；长老会：韩过命/顾交厚/柳交厚
  medTo(t, 16);
  doUntil(t, (x) => x.contribution >= 500, 'copy_sutra');
  doUntil(t, (x) => x.daoHeart >= 80, 'copy_sutra');
  P.adjustRelation(t, 'hanzhanglao', 70);  // 模拟长期走动/抄经攒下的人情
  P.adjustRelation(t, 'gu', 50);
  P.adjustRelation(t, 'liu', 20);
  ok('长老底子齐（入玄七层+）', P.elderBaseOk(t), `${P.realmName(t)} 道心${t.daoHeart} 贡献${t.contribution} 入魔${t.demon}`);
  ok('人情：韩过命/顾交厚/柳交厚', P.relationOf(t, 'hanzhanglao') >= 65 && P.relationOf(t, 'gu') >= 45 && P.relationOf(t, 'liu') >= 45, `${P.relationLabel(t, 'hanzhanglao')}/${P.relationLabel(t, 'gu')}/${P.relationLabel(t, 'liu')}`);
  ok('长老在任期：递长老会被拒并说明闭关空位', (() => {
    const s3 = clone(t);
    if (P.elderVacancy(s3) >= 1) return true;
    const rr = P.resolveTopic(s3, 'hanzhanglao', 'sect.elder.apply');
    return rr.ok === false && /闭关|空位|十月十五/.test(rr.lines.map((l) => l.t).join(''));
  })());
  if (P.elderVacancy(t) < 1) {
    const info = P.elderVacancyInfo(t.day);
    P.waitDays(t, Math.max(1, info.nextStartDay - t.day));
  }
  ok('到长老空位期（10/15~次年2/14）', P.elderVacancy(t) >= 1, `${P.dateShort(t.day)} 空位=${P.elderVacancy(t)}`);
  r = P.resolveTopic(t, 'hanzhanglao', 'sect.elder.apply');
  ok('长老会三人点头：入长老会', r.ok === true && t.identity.sect === 'elder' && t.items['长老令牌'] === 1, r.ok ? `${P.titleFor(t)}` : r.lines[0].t);
  ok('长老后门路状态全 done', ['sect.enter', 'sect.inner', 'sect.chief', 'sect.elder'].every((id) => P.pathStatus(t, id).key === 'done'));
  ok('所有已知门路视图完整', P.allPathViews(t).every((v) => v.title && v.statusLabel && v.next && v.contact && v.when !== undefined));
}

console.log('\n[6] 等待 / 闭关 / 时令事件 / 空位 / 存档 / 人物卷');
{
  let t = P.createInitialState({ seed: SEED, xuanGuan: 3 });
  const w = P.waitDays(t, 74);
  ok('等待 74 日：3/15 开山门事件', t.day === 75 && w.events.some((e) => e.type === 'recruit-open'), `${P.dateShort(t.day)} events=${w.events.map((e) => e.type).join(',')}`);
  P.waitDays(t, 16); // 3/31 → 4/1 (day 91)
  ok('四月初一：谢长庚游历、首席空悬', P.chiefVacancy(t) === 1 && t.day === 91, P.dateShort(t.day));
  P.waitDays(t, 285 - 91);
  ok('十月十五：秦长老闭关、长老空悬', P.elderVacancy(t) === 1 && t.day === 285, `${P.dateShort(t.day)} 空位=${P.elderVacancy(t)}`);
  const m = P.meditate(P.createInitialState({ seed: 7, xuanGuan: 2, daoHeart: 0 }), 30);
  ok('闭关一月：修为/道心/玄气推进（低道心有走火风险）', P.realmIndex(P.createInitialState({ seed: 7 })) === 0 && m.gain > 0 && m.days === 30, `玄气+${m.gain} 道心+${m.daoGain} 走火=${m.walkedFire}`);
  const raw = P.serializeState(t);
  const t3 = P.deserializeState(raw);
  const v1 = P.buildPersonaView(t), v3 = P.buildPersonaView(t3);
  ok('存档往返：日期/身份/门路/人物一致', v1.dateLabel === v3.dateLabel && JSON.stringify(v1.paths) === JSON.stringify(v3.paths) && JSON.stringify(v1.people) === JSON.stringify(v3.people));
  ok('人物卷：自身/门路/差事/人情/见闻齐全', ['name', 'title', 'realm', 'xuanGuan', 'daoHeart', 'demon', 'silver', 'contribution', 'dateLabel', 'paths', 'chores', 'people', 'news'].every((k) => v1[k] !== undefined && v1[k] !== null));
  ok('人物卷：数值扩展字段（xuanQi/daoHeartValue/demonValue）', typeof v1.xuanQi === 'number' && typeof v1.xuanQiMax === 'number' && typeof v1.daoHeartValue === 'number' && typeof v1.demonValue === 'number');
  ok('人物卷：差事清单含村中差事，字段齐', v1.chores.ask.length >= 4 && v1.chores.ask.every((c) => c.name && c.role && c.hint && typeof c.available === 'boolean'));
  // M57：原 14 人 + 临溪 6 人 = 20 人（旧断言「14 位全在」的意图保留：原 14 人一个不少，另加 6 位镇民）
  const OLD14_IDS = ['shibo', 'aheng', 'wenren', 'luo', 'shenpo', 'xuxiansheng', 'ahe', 'liu', 'gu', 'daoren', 'dizi', 'hanzhanglao', 'shoushan', 'jiaoxi'];
  ok('人物卷：20 位人物全在（原 14 位 + 临溪 6 位），未见过者显示未识', v1.people.length === 20 && OLD14_IDS.every((id) => v1.people.some((p) => p.id === id)) && P.LINXI_IDS.every((id) => v1.people.some((p) => p.id === id)) && v1.people.filter((p) => p.met).length === 0 && v1.people[0].note.length > 0);
  P.markMet(t3, 'liu');
  ok('markMet：见过后人物卷展开备注与称呼', P.buildPersonaView(t3).people.find((p) => p.id === 'liu').met === true && P.buildPersonaView(t3).people.find((p) => p.id === 'liu').address.length > 0);
  ok('人物卷：未发现的山外门路不显示，发现后显示占位卡', (() => {
    const s5 = P.createInitialState({ seed: SEED });
    const before = P.buildPersonaView(s5).paths.length;
    P.discoverPath(s5, 'town.merchant', '测试');
    const pv = P.pathView(s5, 'town.merchant');
    return before === 1 && pv && pv.placeholder === true && pv.statusKey === 'placeholder' && !!pv.note && !!pv.contact && P.buildPersonaView(s5).paths.length === 2;
  })());
  ok('称呼随身份变化（柳：小友→师弟；石伯：后生）', (() => {
    const x = P.createInitialState({ seed: SEED }); x.identity.sect = 'outer';
    return P.addressOf('liu', x) === '师弟' && P.addressOf('shibo', P.createInitialState({ seed: SEED })) === '后生' && P.addressOf('liu', P.createInitialState({ seed: SEED })) === '小友';
  })());
  const s4 = P.createInitialState({ seed: SEED });
  const d1 = P.devAction(s4, 'season');
  ok('调试：跳到收徒季', P.isRecruitSeason(s4.day) && d1.ok === true, P.dateShort(s4.day));
  const d2 = P.devAction(s4, 'relations');
  ok('调试：众人情 +10', P.relationOf(s4, 'hanzhanglao') === 10 && d2.ok === true);
  ok('调试：未知动作有兜底', P.devAction(s4, 'nope').ok === false);
  ok('玄关是速度不是上限：高玄关闭关更快', P.meditatePerDay(Object.assign(P.createInitialState({ seed: SEED, xuanGuan: 20 }))) > P.meditatePerDay(P.createInitialState({ seed: SEED, xuanGuan: 2 })));
}

console.log('\n[7] 临溪镇 6 位镇民（M57）：动态话题 / 人物卷 / 无主线无差事 / 静态回退数据');
{
  const st = P.createInitialState({ seed: SEED, xuanGuan: 3 });
  const ids = P.LINXI_IDS;
  const OLD14 = ['shibo', 'aheng', 'wenren', 'luo', 'shenpo', 'xuxiansheng', 'ahe', 'liu', 'gu', 'daoren', 'dizi', 'hanzhanglao', 'shoushan', 'jiaoxi'];
  ok('临溪镇 6 人数据齐：LINXI_IDS=6、PEOPLE 含原 14 人 + 6 人、LINXI_PLACES≥9', ids.length === 6 && P.PEOPLE.length === 20 && OLD14.every((id) => P.PEOPLE.some((p) => p.id === id)) && ids.every((id) => P.PEOPLE.some((p) => p.id === id)) && P.LINXI_PLACES.length >= 9, `people=${P.PEOPLE.length} places=${P.LINXI_PLACES.length}`);

  // 6 人话头：3 项、动态 ≥2/人、key 唯一；paths=0 时静态回退由 linxi_npc_check 实机验证（npcs.js 静态 3 topics）
  let planBad = [], allKeys = [], dynPer = {};
  for (const id of ids) {
    const plan = P.planTopics(id, st);
    if (!plan || plan.length !== 3) { planBad.push(id + ' 话头数=' + (plan && plan.length)); continue; }
    const dyn = plan.filter((it) => it.key);
    dynPer[id] = dyn.length;
    if (dyn.length < 2) planBad.push(id + ' 动态话头=' + dyn.length);
    allKeys.push(...dyn.map((it) => it.key));
  }
  ok('6 人各 3 话头、动态话题 ≥2/人', planBad.length === 0 && Object.values(dynPer).every((n) => n >= 2), JSON.stringify(dynPer));
  ok('6 人动态话题 key 唯一（共 ' + allKeys.length + ' 个）', new Set(allKeys).size === allKeys.length);

  // 逐个结算：台词非空 ≥2 句；只记见闻/门路，不改数值/日期/身份/差事/物品（无奖励、无任务、无接取）
  let lineBad = [], sideBad = [], pathLeadBad = [];
  for (const id of ids) {
    const plan = P.planTopics(id, st);
    const s2 = clone(st);
    // 允许 knownPaths/discovered/news 变化（记门路/见闻）；其余一律不许动
    const snap = () => JSON.stringify({ silver: s2.silver, contribution: s2.contribution, daoHeart: s2.daoHeart, demon: s2.demon, day: s2.day, hour: s2.hour, minute: s2.minute, sect: s2.identity.sect, chores: s2.choreLog.length, items: s2.items, flags: s2.flags, seats: s2.seats, stipendDue: s2.stipendDue, met: s2.met });
    const before = snap();
    for (const it of plan) {
      if (!it.key) continue;
      let r = null;
      try { r = P.resolveTopic(s2, id, it.key); } catch (e) { lineBad.push(id + ':' + it.key + ' 抛错 ' + e.message); continue; }
      if (!r || r.ok !== true || !Array.isArray(r.lines) || r.lines.length < 2 || !r.lines.every((l) => l && typeof l.t === 'string' && l.t.length >= 8)) lineBad.push(id + ':' + it.key + ' 台词不达标');
      else if (r.lines.some((l) => /任务|接取|奖励|领取|打勾|完成/.test(l.t))) lineBad.push(id + ':' + it.key + ' 含任务字样');
    }
    if (snap() !== before) sideBad.push(id + ' 改动了数值/日期/身份/差事/物品');
    if (!s2.knownPaths.includes('town.merchant')) pathLeadBad.push(id + ' 未牵出 town.merchant');
    if (!s2.news.some((n) => /临溪|镇|码头|药行|花摊|牙行/.test(n.text))) pathLeadBad.push(id + ' 未记临溪见闻');
  }
  ok('6 人动态话题台词非空、≥2 句、不含任务/接取/奖励字样', lineBad.length === 0, lineBad.join('; '));
  ok('6 人对话只记见闻/门路：不改银两/贡献/道心/入魔/日期/身份/差事/物品（无任务、无奖励）', sideBad.length === 0, sideBad.join('; '));
  ok('6 人都牵出临溪镇门路、记下临溪见闻', pathLeadBad.length === 0, pathLeadBad.join('; '));

  // 无主线/无差事：6 人不在 CHORES，choresForNpc 为空
  const choreIds = P.CHORES.filter((c) => ids.includes(c.npc));
  ok('6 人无差事/无主线任务（CHORES 不含镇民；choresForNpc 为空）', choreIds.length === 0 && ids.every((id) => P.choresForNpc(st, id).length === 0), 'chores=' + P.CHORES.length);

  // 人物卷：6 人身份/立场/门路/去处字段齐全；见过后显示立场备注；牌位/称呼可读
  const s3 = clone(st);
  for (const id of ids) {
    P.markMet(s3, id);
    P.resolveTopic(s3, id, P.planTopics(id, s3)[0].key); // 每位镇民聊一句，记见闻/门路
  }
  const pv = P.buildPersonaView(s3);
  const linxi = pv.people.filter((p) => ids.includes(p.id));
  ok('人物卷：6 人全在、met/立场/知道/缺/何时在/能牵/门路字段齐全',
    linxi.length === 6 && linxi.every((p) => p.met && p.role.includes('临溪镇') && p.where && p.stance && p.note.includes('利害秤') && p.knows && p.needs && p.when && p.links && Array.isArray(p.paths) && p.paths.length >= 1 && p.paths.every((id) => !!P.PATHS[id])));
  ok('人物卷：见过 6 人后显示各人口吻称呼（周掌柜=客官/沈大夫=后生/石头=兄弟）', linxi.find((p) => p.id === 'zhouzhanggui').address === '客官' && linxi.find((p) => p.id === 'shendafu').address === '后生' && linxi.find((p) => p.id === 'shitou').address === '兄弟');
  ok('人物卷：临溪地名 12 条进视图（places），见闻含临溪/码头/药行/花摊/牙行', pv.places.length === 12 && pv.places.some((p) => p.name === '临溪镇') && pv.news.some((n) => /临溪|码头|药行|花摊|牙行/.test(n.text)));
  ok('人物卷：旧 14 人字段不回归（无临溪字段时给空值）', pv.people.filter((p) => OLD14.includes(p.id)).every((p) => p.stance === '' && p.paths.length === 0 && p.role && p.note));
  ok('人物卷：town.* 占位门路保留 placeholder/statusKey，文案改「已通、去镇上找对应人」', (() => {
    const a = P.pathView(st, 'town.merchant'), b = P.pathView(st, 'town.medicine'), c = P.pathView(st, 'town.ferry');
    return [a, b, c].every((v) => v.placeholder === true && v.statusKey === 'placeholder' && v.next && !/还没建成/.test(v.next + v.note)) && a.next.includes('周掌柜') && b.next.includes('沈大夫') && c.next.includes('何三');
  })());
  ok('town.* 门路仍只记路不派活（pathView.rows 为空、无接取字段）', ['town.merchant', 'town.medicine', 'town.ferry', 'town.escort'].every((id) => { const v = P.pathView(st, id); return v.rows.length === 0 && v.gaps.length === 0 && !('accept' in v) && !('reward' in v); }));
  // 静态回退数据：npcs.js 里 6 人各有 3 个静态话头（?paths=0 时 main.js 直接读 dialogue.topics）；实机由 linxi_npc_check 验证
  const src = (() => { try { return readFileSync(new URL('../js/npcs.js', import.meta.url), 'utf8'); } catch (e) { return ''; } })();
  const staticOk = ids.every((id) => {
    const i = src.indexOf("id: '" + id + "'");
    if (i < 0) return false;
    const seg = src.slice(i, i + 9000);
    const j = seg.indexOf('topics: [');
    if (j < 0) return false;
    const tail = seg.slice(j, seg.indexOf('smalltalk:', j));
    return (tail.match(/label: '/g) || []).length === 3;
  });
  ok('静态回退：6 人在 npcs.js 各有 3 个静态话头（?paths=0 回退用）', staticOk);
}

console.log('\n--- pathscheck 汇总 ---');
console.log(`passed=${pass} failed=${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL: ' + f); process.exitCode = 1; }
