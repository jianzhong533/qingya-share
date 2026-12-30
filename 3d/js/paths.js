/* ============================================================
 * 青崖问道 · 3D —— 门路 / 身份 / 贡献（M52）
 * 纯数据 + 纯逻辑，不碰 DOM（存档只在传入 storage 或存在 localStorage 时用）。
 * 可在 Node 直接 import 单测；3D 侧由 main.js 接线、hud.js 渲染、paths.js 出规则。
 *
 * 设计底线（用户确认）：
 *   · 没有固定主线、没有任务列表/接取/打勾/奖励弹窗；NPC 不派活，只按身份与规矩
 *     告诉你「条件、差在哪、找谁、何时开」。追不追、走哪条路，由玩家自己选。
 *   · 青崖宗：入宗（收徒季）→ 外门 → 内门 → 首席 → 长老；每次晋升都要
 *     「够格 + 有人说话 + 有空位 + 赶上时候」，条件不满足时明确说差在哪。
 *   · 时间/经济/境界都落地：日/时/分推进，收徒季三年一开，论剑大比每年九月，
 *     长老每年十月十五~次年二月十四闭关空位；银两、物品、贡献、玄关、道心、入魔。
 *   · 玄关＝天赋/修行速度，不是境界上限（初值 2~4 关，丙等；高者闭关快）。
 *   · 人情 relations 只以文字档位示人（点头之交/眼熟/熟络/交厚/过命/生死之交），
 *     不向玩家暴露数字；条件对比同样用档位。
 *   · 入魔分善恶只记录（demonNature），不展开善恶两条线。
 *
 * 日期：天玄历，1 年 12 月 × 30 日 = 360 日；日 1 = 正月初一。
 *   收徒季：每年 3 月 15~29（九月初九论剑大比报名、九月十六放榜；十月十五~次年二月十四 长老闭关）。
 * ============================================================ */

export const SAVE_KEY = 'qingya3d.paths.v1';
export const VERSION = 1;

/* ------------------------------ 常量 ------------------------------ */
export const REALMS = ['初玄', '入玄', '真玄', '灵玄', '地玄', '天玄', '王玄', '霸玄', '君玄'];
export const LAYERS_PER_REALM = 10;
export const XUANQI_PER_LAYER = 100;
export const DAYS_PER_YEAR = 360;
export const DAYS_PER_MONTH = 30;
export const MINUTES_PER_DAY = 1440;
export const RECRUIT = { every: 3, month: 3, from: 15, to: 29 };
export const DABI = { month: 9, from: 9, to: 15, result: 16 };
export const INNER_SEATS = 4;
export const INNER_NPC_START = 2;
export const RECOMMEND_VALID_DAYS = 180;
export const REGISTER_VALID_DAYS = 90;
export const MAX_NEWS = 30;
export const MAX_XUAN_GUAN = 56;

export const STIPEND = {
  outer: { silver: 80, contribution: 5 },
  inner: { silver: 150, contribution: 12 },
  chief: { silver: 250, contribution: 20 },
  elder: { silver: 400, contribution: 30 }
};

export const IDENTITY = {
  none: { label: '散人', long: '栖云坞散人', rank: 0 },
  outer: { label: '外门弟子', long: '青崖宗外门弟子', rank: 1 },
  inner: { label: '内门弟子', long: '青崖宗内门弟子', rank: 2 },
  chief: { label: '内门首席', long: '青崖宗内门首席', rank: 3 },
  elder: { label: '内门长老', long: '青崖宗内门长老', rank: 4 }
};

/** 玄关品阶（玄关＝天赋/速度，不是上限；初值 2~4 关，丙等） */
export const XUAN_GUAN_GRADES = [
  { min: 56, label: '天灵神脉' },
  { min: 48, label: '天灵脉（下品）' },
  { min: 32, label: '上品玄脉' },
  { min: 20, label: '中品玄脉' },
  { min: 10, label: '下品玄脉' },
  { min: 5, label: '乙等' },
  { min: 1, label: '丙等' }
];

export const DAO_TIERS = [
  { min: 90, label: '不动' },
  { min: 75, label: '通明' },
  { min: 60, label: '澄明' },
  { min: 45, label: '守一' },
  { min: 30, label: '渐稳' },
  { min: 15, label: '初定' },
  { min: 0, label: '未定' }
];

export const DEMON_TIERS = [
  { min: 60, label: '堕魔' },
  { min: 40, label: '深陷魔道' },
  { min: 20, label: '心魔缠身' },
  { min: 1, label: '微澜' },
  { min: 0, label: '无' }
];

/** 人情档位（不暴露数字；阈值取档位起点，便于用文字说清「差一档」） */
export const RELATION_TIERS = [
  { min: 85, key: 'sworn', label: '生死之交' },
  { min: 65, key: 'lifelong', label: '过命' },
  { min: 45, key: 'close', label: '交厚' },
  { min: 25, key: 'familiar', label: '熟络' },
  { min: 10, key: 'known', label: '眼熟' },
  { min: 0, key: 'nod', label: '点头之交' },
  { min: -20, key: 'distant', label: '生分' },
  { min: -100, key: 'grudge', label: '结怨' }
];

/** 门路关键人情门槛（全部落在档位起点上） */
export const REL_GATE = {
  recommend: 25,        // 熟络：柳照野或韩长老愿意举荐
  councilChiefHan: 45,  // 交厚：长老会推举首席，韩长老
  councilChiefGu: 25,   // 熟络：顾长白
  councilElderHan: 65,  // 过命：长老会推举长老，韩长老
  councilElderGu: 45,   // 交厚：顾长白
  councilElderLiu: 45   // 交厚：柳照野
};

export const INITIAL_RELATIONS = {
  shibo: 10, aheng: 5, wenren: 0, luo: 5, shenpo: 5, xuxiansheng: 5, ahe: 5,
  liu: 10, gu: 0, daoren: 5, dizi: 0,
  hanzhanglao: 0, shoushan: 0, jiaoxi: 0,
  // M57 临溪镇 6 位镇民（初始点头之交；只以档位示人）
  zhouzhanggui: 0, axiu: 0, shendafu: 0, azhi: 0, hesan: 0, shitou: 0
};

/** 20 位人物（人物卷「认识的人」；不依赖 npcs.js，?npc=0 时也能翻卷）：
 *  14 位栖云坞/青崖宗（M52）+ 6 位临溪镇镇民（M57：周掌柜/阿绣/沈大夫/阿芷/何三/石头）。
 *  临溪镇 6 人另带 where/stance/knows/needs/when/links/paths 字段（身份/立场/门路/去处）。 */
export const PEOPLE = [
  { id: 'shibo', name: '石伯', role: '栖云坞村正 · 见多识广', note: '井边歇脚的老村正，说话有分寸，义仓的米册归他管。' },
  { id: 'aheng', name: '阿蘅', role: '药圃少女 · 识得百草', note: '把药圃当命根子的姑娘，清晨采药，认得溪边每一味草。' },
  { id: 'wenren', name: '闻人朔', role: '游方剑客', note: '剑上有野气的游方剑客，在问剑台练剑，不爱多话。' },
  { id: 'luo', name: '骆货郎', role: '行脚商人 · 走南闯北', note: '走南闯北的货郎，歇在溪桥这头，山外的行情问他准没错。' },
  { id: 'shenpo', name: '沈婆婆', role: '药庐老药师 · 炮制药材', note: '药庐里炮制药材的老药师，心细嘴硬，沈家在这里熬了三代药。' },
  { id: 'xuxiansheng', name: '许先生', role: '栖云坞村塾先生 · 教书为生', note: '把读书声看得比功名重的村塾先生，教孩子识字算账。' },
  { id: 'ahe', name: '阿禾', role: '村塾学童', note: '村塾里跑进跑出的小学童，说山外有糖人和戏台。' },
  { id: 'liu', name: '柳照野', role: '青崖宗外门执事 · 收徒使', note: '山门案前收帖记名的收徒使；话硬，心却细。' },
  { id: 'gu', name: '顾长白', role: '青崖宗内门剑师 · 隐居问剑台', note: '寡言重剑的内门剑师，在问剑台看石上的旧剑痕。' },
  { id: 'daoren', name: '游方道人', role: '云游四方的散人', note: '听泉潭边歇脚的游方道人，话里有话，不轻报来历。' },
  { id: 'dizi', name: '青崖宗弟子', role: '青崖宗外门弟子 · 随执事出行', note: '随柳执事下山收帖的外门弟子，入门两年，青涩恭谨。' },
  { id: 'hanzhanglao', name: '韩长老', role: '青崖宗外门长老', note: '管着外门名册与考校的长老；从前也是从阶下一步步走上来的。' },
  { id: 'shoushan', name: '守山弟子', role: '青崖宗守山弟子', note: '山门前轮值守夜的弟子，认得每一张上山的面孔。' },
  { id: 'jiaoxi', name: '演武教习', role: '青崖宗演武教习', note: '演武场的教习，只看下盘稳不稳、收势干不干净。' },
  { id: 'zhouzhanggui', name: '周掌柜', role: '临溪镇 · 杂货铺·牙行掌柜', where: '杂货铺·牙行门口',
    note: '利害秤：买卖要做得长，秤杆子端平；不坑熟人，也不做亏本买卖。知道行情、货路与云安商会的规矩；缺识字的账房与信得过的跑腿。逢五在店门口迎客，平日理账；能牵云安货路、何三的船、药行药材寄卖。',
    stance: '买卖要做得长，秤杆子端平；不坑熟人，也不做亏本买卖；夹在云安商会与税卡之间，逢五成集最看重流水。',
    knows: '临溪行情、逢五成集摊位与抽成、水陆货路、云安商会与税卡、谁家缺什么货。',
    needs: '识字的账房、信得过的跑腿、逢五赶集时看摊的人手。',
    when: '逢五成集在店门口迎客；平日在牙行理账，午后偶去货栈/码头看货。',
    links: '云安商会货路、何三的船、回春药行药材寄卖、码头力夫。',
    paths: ['town.merchant'], unmetNote: '还没打过照面；往东南官道走到临溪镇，长街杂货铺·牙行门口总能遇上。' },
  { id: 'axiu', name: '阿绣', role: '临溪镇 · 花摊卖花女', where: '花摊后（长街南侧街沿）',
    note: '利害秤：花是时令生意，卖新鲜也卖眼缘；不争价，也不让人白拿。知道花市时令与镇口消息；缺逢五赶集时搭把手的人；阿芷是她最惦记的人。早晚在花摊，逢五最忙；能牵牙行摊位、回春药行与过路客商的消息。',
    stance: '花是时令生意，卖新鲜也卖眼缘；不争价，也不让人白拿；听来的话有分寸，伤人的不传。',
    knows: '花市时令与花价、镇口牌坊下的过路消息、青崖宗采买与镖局动向、阿芷与药行的近况、牙行摊位钱。',
    needs: '逢五赶集时搭把手看摊的人；也惦记着替阿芷分担些。',
    when: '早市到晌午守花摊，逢五成集最忙；傍晚收摊后去药行看阿芷。',
    links: '牙行周掌柜（摊位）、回春药行与阿芷、镇口过路客商、货郎。',
    paths: ['town.merchant', 'town.medicine'], unmetNote: '还没打过照面；往东南官道走到临溪镇，长街花摊后总能遇上。' },
  { id: 'shendafu', name: '沈大夫', role: '临溪镇 · 回春药行坐堂大夫', where: '回春药行门口',
    note: '利害秤：先看人、后看钱；药行要开下去，也得算账，但绝不拿陈货充数。知道镇上伤病与药材缺口；缺几味紧药与肯蹲下去翻药的人手。上午坐堂、午后出诊；能牵沈家药庐、牙行进货与码头力夫。',
    stance: '先看人、后看钱；药行要开下去也得算账，但不拿陈货充数、不卖人情药；药苦能咽，话苦也得说。',
    knows: '药材缺口与来路、镇上与码头的伤病、镖局与青崖宗弟子的常见伤、阿芷的底子、沈家药庐的炮制。',
    needs: '续断续骨、荆芥防风、止血散几味紧药；肯蹲下去翻药、晒药、称药的人手。',
    when: '上午在药行坐堂，午后有时出诊（码头、镖局、客栈）；阿芷多在药行与晒药匾旁。',
    links: '沈家药庐（沈婆婆、阿蘅）、牙行周掌柜（药材进货）、码头何三与石头（伤病）、青崖宗采买。',
    paths: ['town.medicine', 'town.merchant'], unmetNote: '还没打过照面；往东南官道走到临溪镇，回春药行门口总能遇上。' },
  { id: 'azhi', name: '阿芷', role: '临溪镇 · 回春药行药童', where: '回春药行/晒药匾旁',
    note: '利害秤：药不能错、晒药要看天；沈大夫的规矩记在心里，阿绣是她最亲的人。知道采药地头、镇里孩子的门道与药行零碎；缺采药帮手与喘口气的工夫。早晚在药行晒药，得空往溪边坡上跑；能牵药行、花摊与镇里孩子。',
    stance: '药不能错、晒药要看天；沈大夫的规矩记在心里；阿绣是她最亲的人，镇里孩子她也护着。',
    knows: '溪边/坡上哪处长什么药、采药时令与晒药火候、镇里孩子的门道与消息、花摊与阿绣的事、药行哪味药快没了。',
    needs: '逢五前帮手采药、认药的人；也想替阿绣分担赶集时的人手。',
    when: '天不亮去溪边/坡上采药，白天在药行晒药、抓药；逢五前后最忙，傍晚去花摊找阿绣。',
    links: '沈大夫与回春药行、阿绣与花摊、镇里孩子、溪边采药地头。',
    paths: ['town.medicine', 'town.merchant'], unmetNote: '还没打过照面；往东南官道走到临溪镇，回春药行晒药匾旁总能遇上。' },
  { id: 'hesan', name: '何三', role: '临溪镇 · 码头老艄公', where: '码头/栈桥口',
    note: '利害秤：水上的事命比钱大；船帮不抢客、不欺生，天黑不走回水弯。知道溪上航路、船期与码头规矩；缺个肯学水性、心稳的帮手。早晚在码头看船，逢五前后货多；能牵船帮、周掌柜的水路与码头力夫。',
    stance: '水上的事命比钱大；船帮不抢客、不欺生、不压价，天黑不走回水弯；远门未开，只摆渡、看船。',
    knows: '溪上航路与回水弯、上下游与云安水网、船期与货路、码头规矩与行价、周掌柜的货、石头等力夫。',
    needs: '肯学水性、心稳、熬得住的后生搭把手；夜里看船缺个可靠的人。',
    when: '早晚在码头/栈桥看船；逢五前后货多；晌午在船篷下歇脚，夜里有时睡在船上。',
    links: '船帮、周掌柜的水路货、码头力夫石头、上下游与云安航路。',
    paths: ['town.ferry', 'town.merchant'], unmetNote: '还没打过照面；往东南官道走到临溪镇，码头栈桥口总能遇上。' },
  { id: 'shitou', name: '石头', role: '临溪镇 · 码头力夫', where: '码头货担旁',
    note: '利害秤：力气换饭吃，一担是一担的价；最怕白干，也最认扛到底的理。知道码头活计、行价与谁家进货；缺靠得住的长期活计与搭手的人，腰上还有旧伤。天晴在货担旁等活，逢五前后最忙；能牵码头活计、牙行进货与药行伤病。',
    stance: '力气换饭吃，一担是一担的价；最怕白干，也最认扛到底的理；主家结账爽快，他就肯把货当自己的货扛。',
    knows: '码头活计与行价、哪条船到货、牙行与药行/客栈/茶楼的进货、码头哪块石板滑、谁家要搬东西。',
    needs: '靠得住的长期活计与逢五赶集时搭手抬重物的人；腰上有旧伤，重货不敢硬扛。',
    when: '天晴在码头货担旁等活；船到就卸、牙行进货就搬；逢五前后最忙，午后闲时蹲着歇脚。',
    links: '码头活计（周掌柜的货、何三的船、药行/客栈进货）、力夫行价、药行伤病。',
    paths: ['town.ferry', 'town.merchant'], unmetNote: '还没打过照面；往东南官道走到临溪镇，码头货担旁总能遇上。' }
];

/** 临溪镇 6 位镇民 id（与 npcs.js 的 NPC_DEFS 对应；人物卷/探针用） */
export const LINXI_IDS = ['zhouzhanggui', 'axiu', 'shendafu', 'azhi', 'hesan', 'shitou'];

/** 临溪镇地名/去处（见闻与人物卷共用；纯数据，不依赖 world.js，?npc=0 时也能读） */
export const LINXI_PLACES = [
  { id: 'linxi.town', name: '临溪镇', note: '栖云坞东南的水乡小镇，溪水绕镇、逢五成集；青石板长街，店铺沿街。' },
  { id: 'linxi.gate', name: '镇口牌坊', note: '官道进镇的入口，三间四柱；牌坊底下是镇口消息最杂的地方。' },
  { id: 'linxi.street', name: '临溪长街', note: '青石板长街，客栈、茶楼、药行、牙行、铁匠铺与花摊都在这条街上。' },
  { id: 'linxi.inn', name: '临溪客栈', note: '长街上的两层客栈，过路客商与镖局趟子手常在此歇脚。' },
  { id: 'linxi.teahouse', name: '临溪茶楼', note: '长街上的两层茶楼，南来北往的话都在茶桌上过一遍。' },
  { id: 'linxi.pharmacy', name: '回春药行', note: '沈家本家的药铺，沈大夫坐堂，阿芷抓药晒药；药材缺口是常事。' },
  { id: 'linxi.grocery', name: '杂货铺·牙行', note: '周掌柜的铺面与牙行：杂货、行情、货路、云安商会的消息都从这里过。' },
  { id: 'linxi.smithy', name: '铁匠铺', note: '长街北侧的铁匠铺，农具、船钉、刀坯都打。' },
  { id: 'linxi.dock', name: '临溪码头', note: '溪边的青石码头与木栈桥，何三看船、石头搬货；往来的货从这里上岸。' },
  { id: 'linxi.flower', name: '花摊', note: '长街边的花摊，阿绣守着；时令花与镇口消息都在这一摊上。' },
  { id: 'linxi.market', name: '市集摊位', note: '逢五成集时沿街支起的摊位，周掌柜的牙行管着摊位与抽成。' },
  { id: 'linxi.stream', name: '临溪', note: '绕镇而过的溪水，上游通几个村子，下游汇入云安水网；水上有船，岸上有码头。' }
];


export const NPC_NORM = {
  han: 'hanzhanglao', hans: 'hanzhanglao', hanzhang: 'hanzhanglao', hanzhanglao: 'hanzhanglao',
  shoushan: 'shoushan', shoushandizi: 'shoushan', shou: 'shoushan',
  jiaoxi: 'jiaoxi', yanwu: 'jiaoxi', yanwujiaoxi: 'jiaoxi',
  xuxian: 'xuxiansheng', xuxiansheng: 'xuxiansheng', shenpo: 'shenpo', aheng: 'aheng',
  liu: 'liu', gu: 'gu', dizi: 'dizi', daoren: 'daoren', luo: 'luo', shibo: 'shibo',
  wenren: 'wenren', ahe: 'ahe',
  // M57 临溪镇 6 人（含常用简称）
  zhouzhanggui: 'zhouzhanggui', zhou: 'zhouzhanggui', zhanggui: 'zhouzhanggui', zhouzhang: 'zhouzhanggui',
  axiu: 'axiu', xiuer: 'axiu',
  shendafu: 'shendafu', shen: 'shendafu', shenyi: 'shendafu', shendaifu: 'shendafu',
  azhi: 'azhi', zhi: 'azhi',
  hesan: 'hesan', he: 'hesan', hesanbo: 'hesan',
  shitou: 'shitou', shi: 'shitou'
};
export function normNpc(id) { const k = String(id || '').trim(); return NPC_NORM[k] || k; }

/* ------------------------------ 小工具 ------------------------------ */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export function cnNum(n) {
  n = Math.max(0, Math.floor(Number(n) || 0));
  if (n <= 10) return CN[n];
  if (n < 20) return '十' + CN[n - 10];
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return CN[t] + '十' + (o ? CN[o] : ''); }
  return String(n);
}
const tierOf = (tiers, v) => tiers.find((t) => v >= t.min) || tiers[tiers.length - 1];
const pickNpcName = (id) => { const p = PEOPLE.find((x) => x.id === id); return p ? p.name : id; };

/* ------------------------------ 日历 / 时令 ------------------------------ */
export function yearOf(day) { return Math.floor((day - 1) / DAYS_PER_YEAR) + 1; }
export function dayOfYear(day) { return ((day - 1) % DAYS_PER_YEAR) + 1; }
export function monthOf(day) { return Math.floor((dayOfYear(day) - 1) / DAYS_PER_MONTH) + 1; }
export function dayOfMonth(day) { return ((dayOfYear(day) - 1) % DAYS_PER_MONTH) + 1; }
export function dayFromYMD(year, month, dom) { return (year - 1) * DAYS_PER_YEAR + (month - 1) * DAYS_PER_MONTH + dom; }
export function isRecruitYear(year) { return (year - 1) % RECRUIT.every === 0; }
/** 收徒季：每年 3 月 15~29，三年一开（第 1、4、7…年） */
export function isRecruitSeason(day) {
  const y = yearOf(day), doy = dayOfYear(day);
  return isRecruitYear(y) && doy >= (RECRUIT.month - 1) * 30 + RECRUIT.from && doy <= (RECRUIT.month - 1) * 30 + RECRUIT.to;
}
export function nextRecruitSeason(day) {
  const y = yearOf(day);
  for (let yy = y; yy <= y + RECRUIT.every; yy++) {
    if (!isRecruitYear(yy)) continue;
    const startDay = dayFromYMD(yy, RECRUIT.month, RECRUIT.from);
    const endDay = dayFromYMD(yy, RECRUIT.month, RECRUIT.to);
    if (day <= endDay) return { year: yy, startDay, endDay, daysUntil: Math.max(0, startDay - day), inSeason: day >= startDay && day <= endDay };
  }
  const yy = y + RECRUIT.every;
  const startDay = dayFromYMD(yy, RECRUIT.month, RECRUIT.from);
  return { year: yy, startDay, endDay: startDay + (RECRUIT.to - RECRUIT.from), daysUntil: startDay - day, inSeason: false };
}
/** 论剑大比：每年九月初九~十五报名，九月十六放榜 */
export function dabiInfo(day) {
  const y = yearOf(day), doy = dayOfYear(day);
  const startDay = dayFromYMD(y, DABI.month, DABI.from), endDay = dayFromYMD(y, DABI.month, DABI.to), resultDay = dayFromYMD(y, DABI.month, DABI.result);
  const isRegister = doy >= (DABI.month - 1) * 30 + DABI.from && doy <= (DABI.month - 1) * 30 + DABI.to;
  const nextStartDay = doy <= (DABI.month - 1) * 30 + DABI.to ? startDay : dayFromYMD(y + 1, DABI.month, DABI.from);
  return { year: y, isRegister, startDay, endDay, resultDay, nextStartDay, daysUntil: doy < (DABI.month - 1) * 30 + DABI.from ? startDay - day : 0, resultPassed: day >= resultDay };
}
export function isDabiRegister(day) { return dabiInfo(day).isRegister; }
/** 首席空位：每年 四月初一 ~ 九月十五（谢长庚外出游历） */
export function chiefVacancyInfo(day) {
  const y = yearOf(day), doy = dayOfYear(day);
  const startDay = dayFromYMD(y, 4, 1), endDay = dayFromYMD(y, 9, 15);
  const vacant = doy >= 91 && doy <= 255;
  const nextStartDay = doy > 255 ? dayFromYMD(y + 1, 4, 1) : startDay;
  return { vacant, startDay, endDay, nextStartDay, inDays: vacant ? 0 : Math.max(0, nextStartDay - day) };
}
/** 内门长老空位：每年 十月十五 ~ 次年 二月十四（秦长老闭关） */
export function elderVacancyInfo(day) {
  const y = yearOf(day), doy = dayOfYear(day);
  if (doy >= 285) {
    return { vacant: true, startDay: dayFromYMD(y, 10, 15), endDay: dayFromYMD(y + 1, 2, 14), nextStartDay: dayFromYMD(y, 10, 15), inDays: 0, closeDay: dayFromYMD(y + 1, 2, 15) };
  }
  if (doy <= 45) {
    return { vacant: true, startDay: dayFromYMD(y - 1, 10, 15), endDay: dayFromYMD(y, 2, 14), nextStartDay: dayFromYMD(y - 1, 10, 15), inDays: 0, closeDay: dayFromYMD(y, 2, 15) };
  }
  const startDay = dayFromYMD(y, 10, 15);
  return { vacant: false, startDay, endDay: dayFromYMD(y + 1, 2, 14), nextStartDay: startDay, inDays: startDay - day, closeDay: dayFromYMD(y + 1, 2, 15) };
}

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export function shichenOf(hour) {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const idx = Math.floor(((h + 1) % 24) / 2);
  return SHICHEN[idx] + '时';
}
export function dateLabel(state) {
  return `天玄历 ${yearOf(state.day)} 年 ${monthOf(state.day)} 月 ${dayOfMonth(state.day)} 日 · ${shichenOf(state.hour)}`;
}
export function dateShort(day) { return `天玄历 ${yearOf(day)} 年 ${monthOf(day)} 月 ${dayOfMonth(day)} 日`; }
export function seasonTag(state) {
  const day = state.day;
  if (isRecruitSeason(day)) return `收徒季 · 第 ${dayOfYear(day) - 74} 日`;
  if (isDabiRegister(day)) return `论剑大比报名 · 第 ${dayOfYear(day) - 248} 日`;
  return '';
}

/* ------------------------------ 随机（可存档、可复现） ------------------------------ */
/** 线性同余；状态存在 state.seed，读档后结果可复现 */
export function rand(state) {
  state.seed = (Math.imul(state.seed >>> 0, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

/* ------------------------------ 初始状态 / 规范化 ------------------------------ */
export function createInitialState(opts = {}) {
  const seed = (opts.seed != null ? opts.seed : ((Date.now() ^ 0x9e3779b9) >>> 0)) >>> 0;
  const state = {
    version: VERSION,
    name: opts.name || '青崖客',
    day: opts.day != null ? opts.day : 1,
    hour: opts.hour != null ? opts.hour : 8,
    minute: opts.minute != null ? opts.minute : 0,
    realm: { realmIdx: 0, layer: 1, xuanQi: 0 },
    xuanGuan: 2,
    daoHeart: 0,
    demon: 0,
    demonNature: 'none',
    identity: { sect: 'none', title: '散人' },
    contribution: 0,
    silver: 50,
    items: { '干粮': 2 },
    relations: { ...INITIAL_RELATIONS },
    flags: {
      registered: null, spar: null, hanExam: null, recommend: null, dabi: null,
      guPracticeDay: null, outerSince: null, innerSince: null, chiefSince: null, elderSince: null
    },
    knownPaths: ['sect.enter'],
    discovered: {},
    met: {},
    choreLog: [],
    seats: {
      inner: { cap: INNER_SEATS, npc: INNER_NPC_START },
      chief: { cap: 1, npc: 1 },
      elder: { cap: 1, npc: 1 }
    },
    stipendDue: { months: 0, silver: 0, contribution: 0 },
    news: [],
    seed,
    lastSavedAt: 0
  };
  // 玄关：2~4 关（丙等），由 seed 决定；测试可显式传入
  if (opts.xuanGuan != null) state.xuanGuan = clamp(Math.floor(opts.xuanGuan), 1, MAX_XUAN_GUAN);
  else state.xuanGuan = 2 + Math.floor(rand(state) * 3);
  if (opts.relations) Object.assign(state.relations, opts.relations);
  if (opts.silver != null) state.silver = opts.silver;
  if (opts.daoHeart != null) state.daoHeart = opts.daoHeart;
  if (opts.realm) Object.assign(state.realm, opts.realm);
  addNews(state, '初到栖云坞：山门在村北，青崖宗三年一开山门收徒；先安顿下来，再想往哪走。', 'story');
  addNews(state, '你带着五十文钱、两包干粮住下。山门案前有个收徒使，村人各有各的活计。', 'story');
  return state;
}

export function normalizeState(raw) {
  const base = createInitialState({ seed: 1 });
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  s.realm = { ...base.realm, ...(raw.realm || {}) };
  s.identity = { ...base.identity, ...(raw.identity || {}) };
  s.relations = { ...base.relations, ...(raw.relations || {}) };
  s.flags = { ...base.flags, ...(raw.flags || {}) };
  s.seats = {
    inner: { ...base.seats.inner, ...((raw.seats && raw.seats.inner) || {}) },
    chief: { ...base.seats.chief, ...((raw.seats && raw.seats.chief) || {}) },
    elder: { ...base.seats.elder, ...((raw.seats && raw.seats.elder) || {}) }
  };
  s.stipendDue = { ...base.stipendDue, ...(raw.stipendDue || {}) };
  s.items = { ...(raw.items || {}) };
  s.knownPaths = Array.isArray(raw.knownPaths) ? raw.knownPaths.slice() : ['sect.enter'];
  s.discovered = { ...(raw.discovered || {}) };
  s.met = { ...(raw.met || {}) };
  s.choreLog = Array.isArray(raw.choreLog) ? raw.choreLog.slice(-12) : [];
  s.news = Array.isArray(raw.news) ? raw.news.slice(-MAX_NEWS) : [];
  s.day = Math.max(1, Math.floor(Number(s.day) || 1));
  s.hour = clamp(Math.floor(Number(s.hour) || 0), 0, 23);
  s.minute = clamp(Math.floor(Number(s.minute) || 0), 0, 59);
  s.xuanGuan = clamp(Math.floor(Number(s.xuanGuan) || 2), 1, MAX_XUAN_GUAN);
  s.daoHeart = clamp(Math.floor(Number(s.daoHeart) || 0), 0, 100);
  s.demon = clamp(Math.floor(Number(s.demon) || 0), 0, 100);
  s.demonNature = ['none', 'good', 'evil'].includes(s.demonNature) ? s.demonNature : 'none';
  s.contribution = Math.max(0, Math.floor(Number(s.contribution) || 0));
  s.silver = Math.max(0, Math.floor(Number(s.silver) || 0));
  s.realm.realmIdx = clamp(Math.floor(Number(s.realm.realmIdx) || 0), 0, REALMS.length - 1);
  s.realm.layer = clamp(Math.floor(Number(s.realm.layer) || 1), 1, LAYERS_PER_REALM);
  s.realm.xuanQi = clamp(Math.floor(Number(s.realm.xuanQi) || 0), 0, XUANQI_PER_LAYER);
  if (!IDENTITY[s.identity.sect]) s.identity.sect = 'none';
  s.identity.title = IDENTITY[s.identity.sect].label;
  if (!Number.isFinite(s.seed)) s.seed = 1;
  s.version = VERSION;
  return s;
}

/* ------------------------------ 存档（localStorage 可注入，便于 Node 测） ------------------------------ */
export function serializeState(state) { return JSON.stringify(state); }
export function deserializeState(str) { return normalizeState(JSON.parse(str)); }
function defaultStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch (e) { /* ignore */ }
  return null;
}
export function saveState(state, storage) {
  const store = storage || defaultStorage();
  if (!store) return false;
  try {
    state.lastSavedAt = Date.now();
    store.setItem(SAVE_KEY, serializeState(state));
    return true;
  } catch (e) { return false; }
}
export function loadState(storage) {
  const store = storage || defaultStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return null;
    const st = deserializeState(raw);
    return st && st.version === VERSION ? st : null;
  } catch (e) { return null; }
}
export function loadOrCreate(storage, opts = {}) {
  const loaded = loadState(storage);
  if (loaded) return { state: loaded, loaded: true };
  return { state: createInitialState(opts), loaded: false };
}
export function clearSave(storage) {
  const store = storage || defaultStorage();
  if (!store) return false;
  try { store.removeItem(SAVE_KEY); return true; } catch (e) { return false; }
}

/* ------------------------------ 见闻 / 门路发现 ------------------------------ */
export function addNews(state, text, kind = 'info') {
  if (!text) return;
  const last = state.news[state.news.length - 1];
  if (last && last.text === text && last.day === state.day) return;
  state.news.push({ day: state.day, text: String(text), kind });
  if (state.news.length > MAX_NEWS) state.news.splice(0, state.news.length - MAX_NEWS);
}
export function newsView(state, n = 5) {
  return state.news.slice(-n).reverse().map((x) => ({ day: x.day, dayLabel: dateShort(x.day), text: x.text, kind: x.kind || 'info' }));
}
/** 打听到某条门路：记入 knownPaths + 见闻（只第一次） */
export function discoverPath(state, pathId, source = '') {
  if (!PATHS[pathId]) return false;
  if (state.knownPaths.includes(pathId)) return false;
  state.knownPaths.push(pathId);
  addNews(state, `打听到一条门路：${PATHS[pathId].title}${source ? '（' + source + '）' : ''}。`, 'path');
  return true;
}
function tellOnce(state, key, text, kind = 'info') {
  const k = 'news:' + key;
  if (state.discovered[k]) return;
  state.discovered[k] = true;
  addNews(state, text, kind);
}

/* ------------------------------ 境界 / 玄关 / 道心 / 入魔 / 人情 ------------------------------ */
export function realmLabelOf(realmIdx, layer) {
  const i = clamp(Math.floor(realmIdx || 0), 0, REALMS.length - 1);
  const l = clamp(Math.floor(layer || 1), 1, LAYERS_PER_REALM);
  return `${REALMS[i]}${cnNum(l)}层`;
}
export function realmName(state) { return realmLabelOf(state.realm.realmIdx, state.realm.layer); }
export function realmIndex(state) { return state.realm.realmIdx * LAYERS_PER_REALM + (state.realm.layer - 1); }
export function realmIndexOf(realmIdx, layer) { return realmIdx * LAYERS_PER_REALM + (layer - 1); }
export function xuanGuanGrade(v) { return tierOf(XUAN_GUAN_GRADES, v).label; }
export function xuanGuanLabel(state) { return `${xuanGuanGrade(state.xuanGuan)} · ${cnNum(state.xuanGuan)}关`; }
export function daoHeartTier(v) { return tierOf(DAO_TIERS, v).label; }
export function daoHeartLabel(state) { return `${daoHeartTier(state.daoHeart)}（${state.daoHeart}）`; }
export function demonTier(v) { return tierOf(DEMON_TIERS, v).label; }
export function demonNatureLabel(n) { return n === 'good' ? '善念' : n === 'evil' ? '恶念' : ''; }
export function demonState(state) {
  const tier = demonTier(state.demon);
  if (state.demon <= 0) return '无';
  const nat = demonNatureLabel(state.demonNature);
  return nat ? `${tier} · ${nat}` : tier;
}
export function addDaoHeart(state, n) {
  const before = state.daoHeart;
  state.daoHeart = clamp(state.daoHeart + Math.round(n), 0, 100);
  return state.daoHeart - before;
}
export function addDemon(state, n, nature = '') {
  const before = state.demon;
  state.demon = clamp(state.demon + Math.round(n), 0, 100);
  if (state.demon > 0 && state.demonNature === 'none' && nature) state.demonNature = nature;
  if (state.demon === 0) state.demonNature = 'none';
  return state.demon - before;
}
export function addXuanQi(state, amount) {
  let left = Math.max(0, Math.round(amount));
  const ups = [];
  const maxLevel = REALMS.length * LAYERS_PER_REALM; // 90
  while (left > 0 && (realmIndex(state) < maxLevel - 1 || state.realm.xuanQi < XUANQI_PER_LAYER)) {
    const need = XUANQI_PER_LAYER - state.realm.xuanQi;
    if (left < need) { state.realm.xuanQi += left; left = 0; break; }
    left -= need;
    state.realm.xuanQi = 0;
    if (state.realm.layer < LAYERS_PER_REALM) state.realm.layer += 1;
    else if (state.realm.realmIdx < REALMS.length - 1) { state.realm.realmIdx += 1; state.realm.layer = 1; }
    else { state.realm.layer = LAYERS_PER_REALM; state.realm.xuanQi = XUANQI_PER_LAYER; left = 0; break; }
    ups.push(realmName(state));
  }
  return { gain: Math.round(amount) - left, ups };
}
export function xuanGuanSpeed(state) { return 1 + Math.max(0, state.xuanGuan - 1) * 0.04; }
export function meditatePerDay(state) {
  return (4 + state.xuanGuan * 1.2 + state.daoHeart * 0.05) * xuanGuanSpeed(state);
}
/**
 * 场景内打坐吐纳（M70）：每秒玄气 = 每日闭关所得 / 12 × 地点倍率。
 *   - 听泉石青石 rate 1.5（玄气最盛）/ 林间空地 1.25 / 老槐树下 1.0。
 *   - 只涨玄气（用 addXuanQi 累加，层满自动破境）；不推进日/时、不涨道心、不走火。
 *   - 闭关一月（meditate）仍是长修：时间/道心/顿悟/走火都在那边结算。
 */
export function meditatePerSecond(state, spotRate = 1) {
  const r = Number(spotRate);
  return (meditatePerDay(state) / 12) * (Number.isFinite(r) && r > 0 ? r : 1);
}
export function relationOf(state, npcId) { return state.relations[normNpc(npcId)] != null ? state.relations[normNpc(npcId)] : 0; }
export function relationTier(v) { return tierOf(RELATION_TIERS, v); }
export function relationLabel(state, npcId) { return relationTier(relationOf(state, npcId)).label; }
export function adjustRelation(state, npcId, delta) {
  const id = normNpc(npcId);
  const before = relationOf(state, id);
  state.relations[id] = clamp(before + Math.round(delta), -100, 100);
  return state.relations[id] - before;
}
/** 人情是否到某一档（门槛取档位起点；不暴露数字） */
export function relationAtLeast(state, npcId, minTier) {
  return relationOf(state, npcId) >= minTier;
}

/** 称呼：NPC 如何称呼玩家（随身份变化；村里长辈另有叫法） */
const ADDRESS = {
  liu: { none: '小友', outer: '师弟', inner: '师兄', chief: '首席', elder: '长老' },
  shoushan: { none: '小友', outer: '师弟', inner: '师兄', chief: '首席', elder: '长老' },
  dizi: { none: '小友', outer: '师弟', inner: '师兄', chief: '首席', elder: '长老' },
  gu: { none: '小友', outer: '小友', inner: '师弟', chief: '首席', elder: '长老' },
  jiaoxi: { none: '小友', outer: '小友', inner: '师弟', chief: '首席', elder: '长老' },
  hanzhanglao: { none: '小友', outer: '小友', inner: '师侄', chief: '首席', elder: '长老' },
  shibo: { none: '后生', outer: '小师父', inner: '仙师', chief: '首席', elder: '长老' },
  shenpo: { none: '孩子', outer: '小师父', inner: '仙师', chief: '首席', elder: '长老' },
  // M57 临溪镇 6 人：按各人口吻称呼（身份越高越客气；只影响人物卷显示/台词口径）
  zhouzhanggui: { none: '客官', outer: '少东家', inner: '仙师', chief: '首席', elder: '长老' },
  axiu: { none: '小友', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' },
  shendafu: { none: '后生', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' },
  azhi: { none: '客人', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' },
  hesan: { none: '后生', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' },
  shitou: { none: '兄弟', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' }
};
const ADDRESS_DEFAULT = { none: '小友', outer: '少侠', inner: '仙师', chief: '首席', elder: '长老' };
export function addressOf(npcId, state) {
  const id = normNpc(npcId);
  const sect = (state && state.identity && state.identity.sect) || 'none';
  const row = ADDRESS[id] || ADDRESS_DEFAULT;
  return row[sect] || row.none;
}
export function titleFor(state) { return IDENTITY[state.identity.sect].label; }
export function identityLong(state) {
  const s = state.identity.sect;
  if (s === 'none') return '栖云坞 · 散人';
  if (s === 'outer') return '青崖宗 · 外门弟子';
  if (s === 'inner') return '青崖宗 · 内门弟子';
  if (s === 'chief') return '青崖宗 · 内门首席';
  return '青崖宗 · 内门长老';
}

/* ------------------------------ 席位 / 空位 ------------------------------ */
export function innerSeatUsed(state) {
  const sect = state.identity.sect;
  return state.seats.inner.npc + (sect === 'inner' ? 1 : 0);
}
export function innerVacancy(state) { return Math.max(0, state.seats.inner.cap - innerSeatUsed(state)); }
export function chiefVacancy(state) { return Math.max(0, state.seats.chief.cap - state.seats.chief.npc - (state.identity.sect === 'chief' ? 1 : 0)); }
export function elderVacancy(state) { return Math.max(0, state.seats.elder.cap - state.seats.elder.npc - (state.identity.sect === 'elder' ? 1 : 0)); }

/* ------------------------------ 时间 / 世界节拍 ------------------------------ */
export function advanceTime(state, minutes, opts = {}) {
  let mins = Math.max(0, Math.floor(Number(minutes) || 0));
  const oldDay = state.day;
  const total = state.hour * 60 + state.minute + mins;
  state.hour = Math.floor(total / 60) % 24;
  state.minute = total % 60;
  const addDays = Math.floor(total / MINUTES_PER_DAY);
  state.day += addDays;
  const events = [];
  if (!opts.silent) {
    for (let d = oldDay + 1; d <= state.day; d++) {
      const ev = onNewDay(state, d);
      if (ev && ev.length) events.push(...ev);
    }
  }
  return { oldDay, day: state.day, days: state.day - oldDay, events };
}

/** 每日零点/换日结算：月例入账、收徒季开山门与补位、首席游历/回山、论剑大比放榜、长老闭关/出关 */
function onNewDay(state, day) {
  const events = [];
  const doy = dayOfYear(day), y = yearOf(day);
  // 月初：月例记账（外门以上）
  if ((doy - 1) % DAYS_PER_MONTH === 0) {
    const st = STIPEND[state.identity.sect];
    if (st) {
      state.stipendDue.months += 1;
      state.stipendDue.silver += st.silver;
      state.stipendDue.contribution += st.contribution;
      addNews(state, `月初：执事堂记下本月月例（银 ${st.silver} 文、贡献 ${st.contribution}），得空去领。`, 'stipend');
      events.push({ type: 'stipend', month: monthOf(day) });
    }
  }
  // 收徒季开山门（三月十五，收徒年）
  if (isRecruitYear(y) && doy === 75) {
    addNews(state, '青崖宗开山门收徒：三月十五至廿九，山门案前递名帖；过时不候。', 'season');
    events.push({ type: 'recruit-open' });
    if (innerVacancy(state) === 0 && state.seats.inner.npc > 0) {
      state.seats.inner.npc -= 1;
      addNews(state, '内门一名弟子出师外派，空出一席（至四月初一，宗内会有人补上）。', 'sect');
      events.push({ type: 'inner-vacancy' });
    }
  }
  // 四月初一：首席外出游历（每年）；收徒年末补内门（收徒年）
  if (doy === 91) {
    if (state.identity.sect !== 'chief' && state.seats.chief.npc !== 0) {
      state.seats.chief.npc = 0;
      addNews(state, '谢长庚外出游历，首席之位暂悬（至九月十六论剑大比放榜）。', 'sect');
      events.push({ type: 'chief-vacancy' });
    }
    if (isRecruitYear(y) && innerVacancy(state) > 0 && state.seats.inner.npc < state.seats.inner.cap) {
      state.seats.inner.npc += 1;
      addNews(state, '收徒季毕，宗内一名弟子补入内门；空位又少一席。', 'sect');
      events.push({ type: 'inner-fill' });
    }
  }
  // 九月十六：论剑大比放榜 + 首席续任
  if (doy === 256) {
    const dabiEv = resolveDabi(state, day);
    if (dabiEv) events.push(dabiEv);
    if (state.identity.sect !== 'chief') {
      if (state.seats.chief.npc !== 1) {
        state.seats.chief.npc = 1;
        addNews(state, '论剑大比毕，谢长庚回山续任首席。', 'sect');
        events.push({ type: 'chief-return' });
      }
    } else {
      state.seats.chief.npc = 0;
    }
  }
  // 十月十五：秦长老闭关（长老位空悬）；次年二月十五出关
  if (doy === 285) {
    if (state.identity.sect !== 'elder' && state.seats.elder.npc !== 0) {
      state.seats.elder.npc = 0;
      addNews(state, '秦长老闭关，内门长老之位暂悬（至次年二月十五出关）。', 'sect');
      events.push({ type: 'elder-vacancy' });
    }
  }
  if (doy === 46) {
    if (state.identity.sect !== 'elder' && state.seats.elder.npc !== 1) {
      state.seats.elder.npc = 1;
      addNews(state, '秦长老出关，续领内门长老。', 'sect');
      events.push({ type: 'elder-return' });
    }
  }
  return events;
}

/** 论剑大比放榜（九月十六）：已报名且仍够格 → 夺魁拜首席；否则谢长庚留任 */
function resolveDabi(state, day) {
  const d = state.flags.dabi;
  state.flags.dabi = null;
  if (!d || d.year !== yearOf(day)) return null;
  if (state.identity.sect !== 'inner') return null;
  const base = chiefBaseRows(state).every((r) => r.ok);
  const sparOk = !!(state.flags.spar && state.flags.spar.passed);
  if (base && sparOk) {
    promoteToChief(state, { by: 'dabi', day });
    addNews(state, '论剑大比放榜：你夺魁，掌门亲授首席剑印；谢长庚退为内门剑师。', 'sect');
    return { type: 'dabi-won' };
  }
  addNews(state, '论剑大比放榜：魁首仍是谢长庚，你差了一筹；明年再试。', 'sect');
  return { type: 'dabi-lost' };
}

/** 歇息/等待 n 日（不涨修为；换日节拍照常） */
export function waitDays(state, n = 1) {
  const days = Math.max(0, Math.floor(Number(n) || 0));
  if (!days) return { ok: true, days: 0, lines: [] };
  const res = advanceTime(state, days * MINUTES_PER_DAY);
  return { ok: true, days, events: res.events };
}

/**
 * 闭关 n 日：涨玄气/境界（玄关、道心影响速度），每 7 日涨道心，偶有顿悟开玄关；
 * 道心不足（<15）时有走火入魔之险；道心稳（≥30）时闭关可化去一些心魔。
 */
export function meditate(state, days = 30) {
  const d = Math.max(1, Math.floor(Number(days) || 30));
  const before = { realm: realmName(state), dao: state.daoHeart, demon: state.demon, xg: state.xuanGuan };
  const weeks = Math.floor(d / 7);
  const gain = Math.round(meditatePerDay(state) * d);
  const ups = addXuanQi(state, gain);
  const daoGain = addDaoHeart(state, weeks);
  const lines = [];
  // 心魔 / 走火（按整周结算一次；seed 决定）
  let walkedFire = false;
  if (weeks > 0 && state.daoHeart < 15) {
    if (rand(state) < 0.18) {
      walkedFire = true;
      addDemon(state, 3, 'evil');
      addNews(state, '闭关时心浮气躁，险些走火入魔；入魔 +3。', 'demon');
    }
  } else if (weeks > 0 && state.daoHeart >= 30 && state.demon > 0) {
    const calm = Math.min(weeks, 2, state.demon);
    if (calm > 0) {
      addDemon(state, -calm);
      addNews(state, `闭关静心，化去心魔 ${calm}。`, 'demon');
    }
  }
  // 顿悟开玄关（整周才有；随道心略增概率，最多 25%）
  let gateGain = 0;
  if (weeks > 0 && state.xuanGuan < MAX_XUAN_GUAN) {
    const chance = Math.min(0.25, 0.05 + weeks * 0.02 + state.daoHeart * 0.001);
    if (rand(state) < chance) {
      state.xuanGuan += 1;
      gateGain = 1;
      addNews(state, `闭关中偶有所悟，玄关又开一关（共 ${state.xuanGuan} 关，${xuanGuanGrade(state.xuanGuan)}）；往后修行更快。`, 'cultivate');
    }
  }
  const timeRes = advanceTime(state, d * MINUTES_PER_DAY);
  addNews(state, `闭关 ${d} 日：玄气 +${gain}，道心 +${daoGain}，修为至 ${realmName(state)}。`, 'cultivate');
  return { ok: true, days: d, gain, daoGain, gateGain, ups, walkedFire, events: timeRes.events, before, after: { realm: realmName(state), dao: state.daoHeart, demon: state.demon, xg: state.xuanGuan } };
}

/** 领月例（执事堂；可累积多月） */
export function claimStipend(state) {
  const due = state.stipendDue;
  if (!due || due.months <= 0) return { ok: false, lines: [{ t: '账上还没有月例。月初才记，急不来。', act: 'shrug' }] };
  const silver = due.silver, contribution = due.contribution, months = due.months;
  state.silver += silver;
  state.contribution += contribution;
  state.stipendDue = { months: 0, silver: 0, contribution: 0 };
  advanceTime(state, 10);
  addNews(state, `在执事堂领了 ${months} 个月月例：银 ${silver} 文、贡献 ${contribution}。`, 'stipend');
  return {
    ok: true, months, silver, contribution,
    lines: [
      { t: `这是 ${cnNum(months)} 个月的月例，银 ${silver} 文、贡献记 ${contribution}。数一数，缺了来找我。`, act: 'present:desk' },
      { t: '月例是宗门养你的口粮，不是白给的。拿了，就把该做的事做好。', act: 'nod' }
    ]
  };
}

/* ------------------------------ 人物卷 / 门路条件 ------------------------------ */
function row(label, have, need, ok, gap) {
  return { label, have: String(have), need: String(need), ok: !!ok, gap: ok ? '' : (gap || '') };
}
export function rowText(r) {
  if (!r) return '';
  return `你：${r.have}；要：${r.need}` + (r.ok ? ' —— 已够' : ' —— ' + (r.gap || '没到'));
}

export function realmRow(state, idx, layer, label = '境界') {
  const need = realmLabelOf(idx, layer);
  const have = realmName(state);
  const ok = realmIndex(state) >= realmIndexOf(idx, layer);
  const diff = realmIndexOf(idx, layer) - realmIndex(state);
  return row(label, have, need, ok, diff > 0 ? `还差${cnNum(diff)}层` : '');
}
export function xuanGuanRow(state, n, label = '根骨（玄关）') {
  const ok = state.xuanGuan >= n;
  return row(label, `${state.xuanGuan}关（${xuanGuanGrade(state.xuanGuan)}）`, `${n}关（${xuanGuanGrade(n)}）`, ok,
    ok ? '' : `还差 ${n - state.xuanGuan} 关（玄关是天赋；闭关偶有顿悟可开，急不来）`);
}
export function daoHeartRow(state, n, label = '心性（道心）') {
  const ok = state.daoHeart >= n;
  return row(label, `${state.daoHeart}（${daoHeartTier(state.daoHeart)}）`, `${n}（${daoHeartTier(n)}）`, ok,
    ok ? '' : `还差 ${n - state.daoHeart} 点（抄经、静坐、做差事都养道心）`);
}
export function demonRow(state, max, label = '入魔') {
  const ok = state.demon < max;
  return row(label, `${state.demon}（${demonState(state)}）`, `未入魔（< ${max}）`, ok,
    ok ? '' : `入魔 ${state.demon}，须先静心化解（闭关守心、少做失德事）`);
}
export function contributionRow(state, n, label = '贡献') {
  const ok = state.contribution >= n;
  return row(label, `${state.contribution}`, `${n}`, ok, ok ? '' : `还差 ${n - state.contribution} 贡献（做宗门差事、领月例）`);
}
export function identityRow(state, needSect, label = '身份') {
  const rank = IDENTITY[state.identity.sect].rank;
  const needRank = IDENTITY[needSect].rank;
  const ok = rank >= needRank;
  const order = ['none', 'outer', 'inner', 'chief', 'elder'];
  return row(label, IDENTITY[state.identity.sect].label, IDENTITY[needSect].label, ok,
    ok ? '' : (state.identity.sect === 'none' ? '还没入宗；先走青崖宗入宗' : `先到「${IDENTITY[needSect].label}」`));
}
export function relationRow(state, npcId, minTier, label) {
  const name = pickNpcName(npcId);
  const cur = relationTier(relationOf(state, npcId));
  const need = relationTier(minTier);
  const ok = relationOf(state, npcId) >= minTier;
  return row(label || `${name}的人情`, cur.label, need.label, ok,
    ok ? '' : `还差一档人情（现「${cur.label}」，需「${need.label}」）——多走动、做差事`);
}
export function credentialRow(state, label = '实战考评') {
  const spar = state.flags.spar && state.flags.spar.passed;
  const han = state.flags.hanExam && state.flags.hanExam.passed;
  const ok = !!(spar || han);
  const have = spar && han ? '教习考评、韩长老考校都已画押' : spar ? '演武教习考评（已画押）' : han ? '韩长老考校（已批字）' : '还没人画押';
  return row(label, have, '教习考评 或 韩长老考校', ok, ok ? '' : '去演武场找演武教习约一场考校；非收徒季也可上殿求韩长老考校');
}
export function seasonRow(state) {
  const day = state.day;
  const ok = isRecruitSeason(day);
  const next = nextRecruitSeason(day);
  const have = ok ? `收徒季 · 第 ${dayOfYear(day) - 74} 日` : (next.inSeason ? '非收徒季' : '非收徒季');
  let gap = '';
  if (!ok) {
    gap = next.daysUntil <= 0 ? '收徒季已过；下一季在山门再开时' : `还没到开山门的日子；下次 ${dateShort(next.startDay)}（还有 ${next.daysUntil} 天）`;
  }
  return row('时机', have, '收徒季（三月十五~廿九，三年一开）', ok, gap);
}
export function recommendRow(state, label = '举荐') {
  const r = state.flags.recommend;
  const ok = !!(r && r.for === 'inner' && state.day <= r.expires);
  let have = '尚无人举荐';
  if (ok) have = `${pickNpcName(r.by)}愿为你说话（有效至 ${dateShort(r.expires)}）`;
  else if (r && r.for === 'inner') have = '举荐已过期';
  return row(label, have, '柳执事或韩长老的一封举荐', ok, ok ? '' : '请柳照野或韩长老举荐（人情到「熟络」才肯开口；也可由韩长老在递帖时一并举荐）');
}
export function innerVacancyRow(state, label = '内门空位') {
  const v = innerVacancy(state);
  const used = innerSeatUsed(state);
  const ok = v >= 1;
  return row(label, `空位 ${v} 席（在册 ${used}/${state.seats.inner.cap}）`, '内门空位 ≥ 1 席', ok,
    ok ? '' : '内门已满；每逢收徒季开山门（三月十五）如有弟子出师会空出一席，至四月初一由宗内补上——下次收徒季再赶早');
}
export function chiefVacancyRow(state) {
  const v = chiefVacancy(state);
  const info = chiefVacancyInfo(state.day);
  const ok = v >= 1;
  const have = ok ? '首席空悬（谢长庚外出游历）' : '谢长庚在任';
  return row('首席空位', have, '每年四月初一~九月十五 首席空悬', ok,
    ok ? '' : `谢长庚在任；下次四月初一他外出游历，首席空悬（${dateShort(info.nextStartDay)}，还有 ${info.inDays} 天）；或九月初九论剑大比夺魁`);
}
export function elderVacancyRow(state) {
  const v = elderVacancy(state);
  const info = elderVacancyInfo(state.day);
  const ok = v >= 1;
  const have = ok ? '内门长老空悬（秦长老闭关）' : '秦长老在任';
  return row('长老空位', have, '每年十月十五~次年二月十四 空悬', ok,
    ok ? '' : `秦长老在任；下次十月十五闭关后空悬（${dateShort(info.nextStartDay)}，还有 ${info.inDays} 天）`);
}
export function dabiRow(state) {
  const d = state.flags.dabi;
  const info = dabiInfo(state.day);
  const year = yearOf(state.day);
  const reg = d && d.year === year;
  const ok = !!reg || info.isRegister;
  let have;
  if (reg) have = `已报名（${dateShort(info.resultDay)} 放榜）`;
  else if (info.isRegister) have = `报名期 · 第 ${dayOfYear(state.day) - 248} 日`;
  else if (state.day > info.resultDay) have = '今年大比已过';
  else have = '还没开始报名';
  let gap = '';
  if (!ok) gap = state.day > info.resultDay ? `今年已过；下次 ${dateShort(info.nextStartDay)}（还有 ${info.nextStartDay - state.day} 天）` : `九月初九~十五 到演武场找演武教习递名（${dateShort(info.startDay)} 开报名，还有 ${info.nextStartDay - state.day} 天）`;
  return row('论剑大比', have, '九月初九~十五报名，九月十六放榜；夺魁即拜首席', ok, gap);
}

/* ---- 各门路条件组 ---- */
export function enterBaseRows(state) {
  return [realmRow(state, 0, 3), xuanGuanRow(state, 2), daoHeartRow(state, 15), demonRow(state, 20)];
}
export function enterRows(state) {
  return [...enterBaseRows(state), credentialRow(state), seasonRow(state)];
}
export function enterBaseOk(state) { return enterBaseRows(state).every((r) => r.ok); }
export function hasExamCredential(state) { return !!((state.flags.spar && state.flags.spar.passed) || (state.flags.hanExam && state.flags.hanExam.passed)); }
export function canRegisterNow(state) {
  return state.identity.sect === 'none' && !state.flags.registered
    && isRecruitSeason(state.day) && enterBaseRows(state).every((r) => r.ok) && hasExamCredential(state);
}

export function innerBaseRows(state) {
  return [identityRow(state, 'outer', '身份'), realmRow(state, 0, 9), daoHeartRow(state, 50), contributionRow(state, 100), demonRow(state, 30)];
}
export function innerRows(state) {
  return [...innerBaseRows(state), recommendRow(state), innerVacancyRow(state)];
}
export function innerBaseOk(state) { return innerBaseRows(state).every((r) => r.ok); }
export function recommendValid(state) {
  const r = state.flags.recommend;
  return !!(r && r.for === 'inner' && state.day <= r.expires);
}
export function innerReady(state) { return innerRows(state).every((r) => r.ok); }

export function chiefBaseRows(state) {
  return [identityRow(state, 'inner', '身份'), realmRow(state, 1, 3), daoHeartRow(state, 65), contributionRow(state, 260), demonRow(state, 40)];
}
export function councilChiefRows(state) {
  return [relationRow(state, 'hanzhanglao', REL_GATE.councilChiefHan, '韩长老（长老会）'), relationRow(state, 'gu', REL_GATE.councilChiefGu, '顾长白（长老会）')];
}
export function chiefRows(state) {
  const year = yearOf(state.day);
  const reg = !!(state.flags.dabi && state.flags.dabi.year === year);
  return [...chiefBaseRows(state), dabiRow(state), chiefVacancyRow(state), ...councilChiefRows(state)];
}
export function chiefBaseOk(state) { return chiefBaseRows(state).every((r) => r.ok); }
export function councilChiefOk(state) { return councilChiefRows(state).every((r) => r.ok); }
export function dabiRegistered(state) { return !!(state.flags.dabi && state.flags.dabi.year === yearOf(state.day)); }
export function chiefReady(state) {
  return chiefBaseOk(state) && (dabiRegistered(state) || (chiefVacancy(state) >= 1 && councilChiefOk(state)));
}

export function elderBaseRows(state) {
  return [identityRow(state, 'chief', '身份'), realmRow(state, 1, 7), daoHeartRow(state, 80), contributionRow(state, 500), demonRow(state, 50)];
}
export function councilElderRows(state) {
  return [
    relationRow(state, 'hanzhanglao', REL_GATE.councilElderHan, '韩长老（长老会）'),
    relationRow(state, 'gu', REL_GATE.councilElderGu, '顾长白（长老会）'),
    relationRow(state, 'liu', REL_GATE.councilElderLiu, '柳照野（长老会）')
  ];
}
export function elderRows(state) {
  return [...elderBaseRows(state), elderVacancyRow(state), ...councilElderRows(state)];
}
export function elderBaseOk(state) { return elderBaseRows(state).every((r) => r.ok); }
export function elderReady(state) { return elderRows(state).every((r) => r.ok); }

/* ------------------------------ 门路目录（含山外占位门路） ------------------------------ */
export const PATHS = {
  'sect.enter': {
    id: 'sect.enter', group: '青崖宗', title: '青崖宗 · 入宗', order: 1,
    blurb: '三年一开山门。够格、有人画押，收徒季到山门递名帖，次日放榜。',
    contact: '柳照野（山门案前）· 守山弟子（山门）', when: '收徒季：每年 3 月 15~29，三年一开（第 1、4、7…年）'
  },
  'sect.inner': {
    id: 'sect.inner', group: '青崖宗', title: '青崖宗 · 外门升内门', order: 2,
    blurb: '境界、心性、贡献够了，还要有人举荐、内门有空位，再由韩长老递名帖。',
    contact: '韩长老（外门正殿/山门）· 举荐：柳照野或韩长老', when: '空位：收徒季开山门（三月十五）出师空一席，至四月初一补上；举荐有效 180 日'
  },
  'sect.chief': {
    id: 'sect.chief', group: '青崖宗', title: '青崖宗 · 内门升首席', order: 3,
    blurb: '两条路：论剑大比夺魁（九月初九~十五报名，九月十六放榜）；或首席空悬时（四月初一~九月十五）得长老会推举。',
    contact: '论剑大比：演武教习（演武场）· 长老会推举：韩长老', when: '大比：每年九月初九~十五报名，九月十六放榜；首席空悬：每年四月初一~九月十五'
  },
  'sect.elder': {
    id: 'sect.elder', group: '青崖宗', title: '青崖宗 · 首席升长老', order: 4,
    blurb: '长老之位每年十月十五~次年二月十四空悬（秦长老闭关）；须长老会三人共同认可。',
    contact: '韩长老（长老会）· 需韩长老、顾长白、柳照野三人人情', when: '空位：每年十月十五~次年二月十四（秦长老闭关）'
  },
  'town.merchant': {
    id: 'town.merchant', group: '山外', title: '临溪镇 · 经商', order: 10, placeholder: true,
    contact: '周掌柜（临溪镇杂货铺·牙行）', when: '逢五成集；平日在牙行/店门口理账', blurb: '逢五成集，牙行周掌柜管着摊位、货栈与行情；云安商会的货路也从这里过。',
    next: '去临溪镇长街的杂货铺·牙行找周掌柜：带上本钱与货样，先问清行情、抽成与船期。'
  },
  'town.medicine': {
    id: 'town.medicine', group: '山外', title: '回春药行 · 学医', order: 11, placeholder: true,
    contact: '沈大夫、阿芷（临溪镇回春药行）', when: '上午坐堂、午后出诊；阿芷多在药行与晒药匾旁', blurb: '沈家药行在临溪镇有铺面；识药、抓药、晒药、认火候，都从学徒做起。',
    next: '去临溪镇长街的回春药行找沈大夫与阿芷：先问药材缺口与学医的规矩，肯从晒药、称药做起再说。'
  },
  'town.escort': {
    id: 'town.escort', group: '山外', title: '威远镖局 · 走镖', order: 12, placeholder: true,
    contact: '雷震山（威远镖局）', when: '威远镖局开张后', blurb: '走镖看手上功夫，也看嘴严不严、路熟不熟。',
    next: '威远镖局还没开张；先把剑练稳，再去递名帖。'
  },
  'town.ferry': {
    id: 'town.ferry', group: '山外', title: '码头船帮 · 撑船', order: 13, placeholder: true,
    contact: '何三（临溪镇码头）', when: '早晚看船；逢五前后货多；远行未开，只在溪上摆渡', blurb: '船帮靠水吃饭，讲的是力气、水性、和码头的规矩。',
    next: '去临溪镇码头找何三：先看水势、问船期；远行未开，眼下只看船、摆渡、学规矩。'
  },
  'wanderer': {
    id: 'wanderer', group: '山外', title: '游方散修 · 云游问道', order: 14, placeholder: true,
    contact: '游方道人（听泉潭边）', when: '山外地图开放后', blurb: '不拜山门，不领月例，走到哪算哪；见识广，也苦。',
    next: '眼下先听游方道人讲山外的事；路远，不急。'
  }
};
export const PATH_ORDER = ['sect.enter', 'sect.inner', 'sect.chief', 'sect.elder', 'town.merchant', 'town.medicine', 'town.escort', 'town.ferry', 'wanderer'];

export function pathStatus(state, id) {
  const sect = state.identity.sect;
  if (id === 'sect.enter') {
    if (sect !== 'none') return { key: 'done', label: sect === 'outer' ? '已入门 · 外门' : (ID.identityLabel(sect) + ' · 已入门') };
    if (state.flags.registered) return { key: 'wait', label: '名帖已递 · 待放榜' };
    const base = enterBaseRows(state).every((r) => r.ok);
    if (base && hasExamCredential(state)) return { key: isRecruitSeason(state.day) ? 'ready' : 'progress', label: isRecruitSeason(state.day) ? '收徒季 · 可报名' : '条件已备 · 待收徒季' };
    return { key: 'progress', label: '未入门' };
  }
  if (id === 'sect.inner') {
    if (sect === 'inner') return { key: 'done', label: '已入内门' };
    if (sect === 'chief' || sect === 'elder') return { key: 'done', label: '已过内门' };
    if (sect === 'outer') return innerReady(state) ? { key: 'ready', label: '可递名帖' } : { key: 'progress', label: '外门弟子' };
    return { key: 'locked', label: '未入外门' };
  }
  if (id === 'sect.chief') {
    if (sect === 'chief') return { key: 'done', label: '已为首席' };
    if (sect === 'elder') return { key: 'done', label: '已为长老' };
    if (sect === 'inner') return chiefReady(state) ? { key: 'ready', label: '可争首席' } : { key: 'progress', label: '内门弟子' };
    return { key: 'locked', label: '未入内门' };
  }
  if (id === 'sect.elder') {
    if (sect === 'elder') return { key: 'done', label: '已为长老' };
    if (sect === 'chief') return elderReady(state) ? { key: 'ready', label: '可请长老会推举' } : { key: 'progress', label: '内门首席' };
    return { key: 'locked', label: '未至首席' };
  }
  return { key: 'placeholder', label: '临溪镇 · 可去打听' };
}
// 小兼容对象（避免上面模板字符串里引用未定义）
const ID = { identityLabel: (s) => ({ inner: '内门弟子', chief: '内门首席', elder: '内门长老' }[s] || '外门弟子') };

/** 下一步找谁/何时（纯文本，人物卷与 NPC 台词共用） */
export function pathNext(state, id) {
  const sect = state.identity.sect;
  if (id === 'sect.enter') {
    if (sect !== 'none') return `已入${titleFor(state)}；下一步问「${sect === 'outer' ? '外门升内门' : sect === 'inner' ? '内门升首席' : '首席升长老'}」。`;
    const reg = state.flags.registered;
    if (reg) {
      if (state.day < reg.day + 1) return '名帖已递，明日放榜；到时找柳照野或守山弟子看榜。';
      return '已到放榜日：找柳照野（山门案前）或守山弟子看榜。';
    }
    const base = enterBaseRows(state).every((r) => r.ok);
    if (!base) return '先把境界、玄关、道心、入魔这几项补齐（闭关、村中差事都使得）。';
    if (!hasExamCredential(state)) return '手上功夫还没人画押：去演武场找演武教习约一场考校；非收徒季也可上殿求韩长老考校。';
    if (!isRecruitSeason(state.day)) {
      const n = nextRecruitSeason(state.day);
      return `条件都备齐了，只等收徒季：${dateShort(n.startDay)}（还有 ${n.daysUntil} 天）；到山门案前找柳照野或守山弟子递名帖。`;
    }
    return '收徒季已开：到山门案前找柳照野（或守山弟子）递名帖；次日放榜。';
  }
  if (id === 'sect.inner') {
    if (sect === 'none') return '先走青崖宗入宗；入了外门，才谈得上内门。';
    if (sect !== 'outer') return '已过内门这一关，问下一程。';
    if (innerReady(state)) return '条件齐了：找韩长老递名帖（外门正殿/山门）；若还没有举荐，韩长老人情到「熟络」会一并替你写，或先请柳照野举荐。';
    const base = innerBaseOk(state);
    if (!base) return '先补境界/道心/贡献/入魔；差事与月例都在执事堂与各处差事里。';
    if (!recommendValid(state)) return '差一封举荐：找柳照野或韩长老（人情到「熟络」）；也可以先做出样子，请韩长老一并举荐。';
    if (innerVacancy(state) < 1) return '内门眼下满了：等收徒季开山门（三月十五）看是否出师空席，或四月初一补位后等下一季；空位一开，尽快找韩长老递名帖。';
    return '找韩长老递名帖。';
  }
  if (id === 'sect.chief') {
    if (sect === 'none' || sect === 'outer') return '先入内门。';
    if (sect !== 'inner') return '已过首席这一关，问长老。';
    const base = chiefBaseOk(state);
    if (!base) return '先补境界/道心/贡献/入魔；论剑大比与首席之位都要这些底子。';
    if (dabiRegistered(state)) return '已报名论剑大比：九月十六放榜；夺魁即拜首席。';
    if (isDabiRegister(state.day)) {
      if (hasExamCredential(state)) return '论剑大比正在报名（至九月十五）：去演武场找演武教习递名帖；九月十六放榜。';
      return '论剑大比报名中，但教习还没给你画押：先找演武教习约一场考校。';
    }
    if (chiefVacancy(state) >= 1) {
      if (councilChiefOk(state)) return '首席空悬，长老会也愿替你说话：找韩长老请长老会推举（九月十五前；或等九月大比）。';
      return '首席空悬（四月初一~九月十五），但长老会还差人情：韩长老「交厚」、顾长白「熟络」；或等九月初九论剑大比夺魁。';
    }
    const info = dabiInfo(state.day);
    return `谢长庚在任：等 ${dateShort(info.nextStartDay)} 九月初九论剑大比报名夺魁；或每年四月初一首席空悬时请长老会推举。`;
  }
  if (id === 'sect.elder') {
    if (sect !== 'chief') return '先成为内门首席；长老之位只从首席里推举。';
    if (elderReady(state)) return '条件齐了：找韩长老请长老会推举（须在秦长老闭关、长老位空悬时）。';
    const base = elderBaseOk(state);
    if (!base) return '先补境界/道心/贡献/入魔，再谈长老会。';
    if (elderVacancy(state) < 1) {
      const info = elderVacancyInfo(state.day);
      return `秦长老在任：每年十月十五闭关后空悬（${dateShort(info.nextStartDay)}，还有 ${info.inDays} 天；至次年二月十五出关），那时请韩长老开长老会。`;
    }
    return '长老位空悬中：还差长老会人情——韩长老「过命」、顾长白「交厚」、柳照野「交厚」。';
  }
  if (id === 'town.merchant') return '去临溪镇长街的杂货铺·牙行找周掌柜：带上本钱与货样，先问行情、抽成与船期。';
  if (id === 'town.medicine') return '去临溪镇长街的回春药行找沈大夫与阿芷：先问药材缺口与学医的规矩。';
  if (id === 'town.ferry') return '去临溪镇码头找何三：先看水势、问船期；远行未开，只在溪上摆渡、看船。';
  if (id === 'town.escort') return '威远镖局还没开张；先把剑练稳，再去递名帖。';
  if (id === 'wanderer') return '游方散修没有帖子可递：先听游方道人讲山外的事；路远，不急。';
  return '临溪镇已经通了；这条路先记着，去镇上找对应的人问清楚，再决定走不走。';
}

/** 单条门路视图（人物卷用；纯数据） */
export function pathView(state, id) {
  const meta = PATHS[id];
  if (!meta) return null;
  const status = pathStatus(state, id);
  let rows = [], next = pathNext(state, id), note = '';
  if (id === 'sect.enter') rows = enterRows(state);
  else if (id === 'sect.inner') rows = innerRows(state);
  else if (id === 'sect.chief') rows = chiefRows(state);
  else if (id === 'sect.elder') rows = elderRows(state);
  else note = meta.next || '';
  return {
    id, group: meta.group, title: meta.title, blurb: meta.blurb || '', placeholder: !!meta.placeholder,
    statusKey: status.key, statusLabel: status.label,
    rows: rows.map((r) => ({ ...r, text: rowText(r) })),
    next, contact: meta.contact || '', when: meta.when || '', note,
    gaps: rows.filter((r) => !r.ok).map((r) => rowText(r))
  };
}
export function allPathViews(state, ids) {
  const list = ids || PATH_ORDER.filter((id) => state.knownPaths.includes(id));
  return list.map((id) => pathView(state, id)).filter(Boolean);
}

/* ------------------------------ 差事（不叫任务；当面问、当面做，做完就记） ------------------------------ */
/**
 * tier: village（谁都能做）/ sect（须外门以上）
 * 风险：满足 when(state) 时按 chance 失手——这次不算数，还倒扣贡献/人情（偷懒/失约的代价）
 */
export const CHORES = [
  {
    id: 'shibo_errand', name: '义仓送信', npc: 'shibo', tier: 'village', minutes: 180,
    silver: 8, contribution: 0, daoHeart: 2, relations: { shibo: 3 }, items: {},
    intro: '义仓的米册要送到村南牌坊外李家，你替我跑一趟。路上看着点脚下。',
    done: ['送到了？李家婆媳没留你吃口饭？……嗯，簿子上又添了一笔。', '替人跑腿不丢人。脚勤的人，消息也灵。'],
    summary: '石伯在义仓簿上记了一笔：银 8 文；他看你的眼神，比方才近了些。'
  },
  {
    id: 'aheng_pick', name: '药圃采药', npc: 'aheng', tier: 'village', minutes: 180,
    silver: 10, contribution: 0, daoHeart: 2, relations: { aheng: 3 }, items: {},
    intro: '溪边石缝里的紫苏要趁日头没高起来采。你帮我跑一趟，我教你认叶子。',
    done: ['你采的紫苏叶背没伤，根上还带着湿泥——是懂轻重的。', '这些晒上半天就能入药。沈婆婆看见了，准要夸你两句。'],
    summary: '阿蘅分了银 10 文给你；你记住了紫苏叶背的白霜。'
  },
  {
    id: 'xuxian_copy', name: '村塾抄经', npc: 'xuxiansheng', tier: 'village', minutes: 180,
    silver: 6, contribution: 0, daoHeart: 5, relations: { xuxiansheng: 3 }, items: {},
    intro: '村塾的旧经卷要誊一遍，孩子们的字帖也缺几张。你字还端正，帮我抄一个时辰。',
    done: ['字不必多漂亮，要一笔一画落到纸上。你抄得慢，但没出错。', '心浮的时候抄经，抄着抄着就静了。这比抄完几页更要紧。'],
    summary: '许先生给了银 6 文，另留你喝了一盏粗茶；心里像被纸页压平了些。'
  },
  {
    id: 'shenpo_help', name: '药庐帮工', npc: 'shenpo', tier: 'village', minutes: 120,
    silver: 8, contribution: 0, daoHeart: 2, relations: { shenpo: 3 }, items: {},
    intro: '药庐里新采的药材要摊开翻晒，灶上还温着药膳。你过来搭把手，别毛手毛脚。',
    done: ['药要翻三遍，火候要看着，灶上的汤也不能糊——你倒还稳当。', '拿去，几文钱，别嫌少。手上有活，心里才不空。'],
    summary: '沈婆婆塞给你银 8 文；药庐里那股苦香，你记了很久。'
  },
  {
    id: 'sweep_steps', name: '扫登仙阶', npc: 'dizi', tier: 'sect', minutes: 180,
    silver: 2, contribution: 6, daoHeart: 1, relations: { dizi: 2, liu: 2 }, items: {},
    intro: '登仙阶昨晚落了松针，执事说今早要扫净。师兄，我分你一把扫帚？',
    done: ['扫完了！执事方才从阶上下来，看了一眼，没说话——那就是还算干净。', '外门的差事大半不出彩，可阶前干净了，上山的人心也静些。'],
    summary: '扫净了登仙阶：贡献 +6、银 +2；同门看你的眼神熟了些。'
  },
  {
    id: 'guard_mountain', name: '守山巡夜', npc: 'shoushan', tier: 'sect', minutes: 480,
    silver: 0, contribution: 12, daoHeart: 3, relations: { shoushan: 3, hanzhanglao: 2 }, items: {},
    requires: { daoHeartMin: 0 },
    risk: { chance: 0.22, when: (s) => s.daoHeart < 30, contribution: -4, relations: { liu: -3, hanzhanglao: -2 },
      news: '守山时打了盹，被查夜的执事记了一笔——这夜不算数，还倒扣了贡献。',
      failLines: ['……你后半夜靠在石狮旁打了盹。执事巡到山门，停了一步，什么也没说，只在本子上记了一笔。', '这夜守山不算数；明晚把精神养足了再来。'] },
    intro: '今夜轮到我守山门。你既来了，替我盯上半夜：牌坊下不许喧哗，外人止步，有香客问路就指到广场。',
    done: ['天亮了。夜里没人喧哗，也没人乱闯——还算安稳。', '守夜是熬人的活。可山门夜里亮着灯，山下的人看见，心里就踏实。'],
    summary: '守了一夜山门：贡献 +12、道心 +3；守山弟子把下半夜的干粮分了你一半。'
  },
  {
    id: 'letter', name: '送信下山', npc: 'liu', tier: 'sect', minutes: 300,
    silver: 15, contribution: 8, daoHeart: 1, relations: { liu: 3, luo: 1 }, items: {},
    intro: '这封帖子要送到溪桥那头的茶亭，交给临溪镇来的货郎带给周掌柜。天黑前送到。',
    done: ['送到了？货郎收了帖子，没多问。这就好。', '下山跑腿，眼睛放亮些：山外的路，比山门的阶难走。'],
    summary: '把帖子送到了货郎手里：贡献 +8、银 +15；柳执事点了点头。'
  },
  {
    id: 'spar_train', name: '演武陪练', npc: 'jiaoxi', tier: 'sect', minutes: 180,
    silver: 0, contribution: 9, daoHeart: 4, relations: { jiaoxi: 4, gu: 1 }, items: {},
    requires: { daoHeartMin: 20 },
    risk: { chance: 0.18, when: (s) => s.demon >= 25, contribution: -3, relations: { jiaoxi: -2 },
      news: '陪练时出手失了分寸，被教习喝止——这一场不算，还挨了训。',
      failLines: ['停手。你方才那一剑，眼里没有对手，只有火气。演武场不教人撒气。', '今日不算；回去把心定下来，再来。'] },
    intro: '新入门的师弟师妹缺个对练的。你去场上喂三场招，只许拆招、不许逞强——下盘站稳，收势收干净。',
    done: ['收势比上回干净。喂招不是挨打，是让人看清你的剑路。', '你让他们挨了打，也让他们看明白了自己差在哪。这就是陪练。'],
    summary: '在演武场陪练半日：贡献 +9、道心 +4；教习收剑时冲你点了点头。'
  },
  {
    id: 'copy_sutra', name: '抄录经文', npc: 'hanzhanglao', tier: 'sect', minutes: 240,
    silver: 0, contribution: 6, daoHeart: 5, relations: { hanzhanglao: 3 }, items: {},
    intro: '殿里几卷旧经被虫蛀了边，趁天好誊一份新本。你坐得住，便来抄；抄错一字，整页重来。',
    done: ['字迹还稳，错处也少。抄经不是练字，是练心——写完这一卷，你自己该觉出来。', '宗门里最不缺聪明人，缺的是肯把一页纸抄完的人。'],
    summary: '在殿里抄完一卷经文：贡献 +6、道心 +5；韩长老收卷时多看了你一眼。'
  },
  {
    id: 'herb_sect', name: '采药献公', npc: 'shenpo', tier: 'sect', minutes: 240,
    silver: 0, contribution: 7, daoHeart: 2, relations: { shenpo: 3, liu: 1 }, items: {},
    intro: '后山那几味药，宗门药圃里缺。你既入了外门，采回来交给执事堂，算你一份差事。',
    done: ['药采得齐，根也没伤。药庐这边留一半，另一半你送执事堂入账。', '别忘了报一声：采药献公，也算为宗门出力。'],
    summary: '采回一筐药材交公：贡献 +7、道心 +2；沈婆婆把品相最好的几株收进了药屉。'
  }
];
export const CHORE_MAP = Object.fromEntries(CHORES.map((c) => [c.id, c]));

/** 差事是否轮到玩家（身份/道心门槛）；返回 { ok, reason } */
export function choreAvailable(state, choreId) {
  const c = CHORE_MAP[choreId];
  if (!c) return { ok: false, reason: '没有这桩差事' };
  if (c.tier === 'sect' && IDENTITY[state.identity.sect].rank < 1) {
    return { ok: false, reason: '这是外门以上的差事；你还没入宗，轮不到你。村中也有差事可问。' };
  }
  if (c.requires && c.requires.daoHeartMin != null && state.daoHeart < c.requires.daoHeartMin) {
    return { ok: false, reason: `这桩差事要道心到 ${c.requires.daoHeartMin}（你眼下 ${state.daoHeart}）；先把心定一定。` };
  }
  return { ok: true };
}

/**
 * 做一桩差事：推进时间 → 结算（成功/失手）→ 记贡献、银两、道心、人情、见闻、差事簿。
 * 返回 { ok, outcome:'done'|'failed', chore, lines }（lines 可直接喂给对话）
 */
export function doChore(state, choreId) {
  const c = CHORE_MAP[choreId];
  if (!c) return { ok: false, lines: [{ t: '……没有这桩事。' }] };
  const av = choreAvailable(state, choreId);
  if (!av.ok) return { ok: false, lines: [{ t: av.reason, act: 'shrug' }] };
  // 先推进时间（跨日节拍照常：月例、收徒季、大比等）；c.minutes 已是分钟数（如 180 = 3 时）
  const timeRes = advanceTime(state, c.minutes);
  let outcome = 'done';
  let failed = false;
  if (c.risk) {
    const applies = !c.risk.when || c.risk.when(state);
    if (applies && rand(state) < c.risk.chance) { failed = true; outcome = 'failed'; }
  }
  const deltas = { silver: 0, contribution: 0, daoHeart: 0, relations: {} };
  const lines = [];
  lines.push({ t: c.intro, act: 'nod' });
  if (!failed) {
    state.silver += c.silver || 0;
    state.contribution += c.contribution || 0;
    if (c.daoHeart) addDaoHeart(state, c.daoHeart);
    for (const [id, dv] of Object.entries(c.relations || {})) adjustRelation(state, id, dv);
    for (const [item, n] of Object.entries(c.items || {})) state.items[item] = (state.items[item] || 0) + n;
    deltas.silver = c.silver || 0;
    deltas.contribution = c.contribution || 0;
    deltas.daoHeart = c.daoHeart || 0;
    deltas.relations = { ...(c.relations || {}) };
    for (const t of c.done || []) lines.push({ t, act: 'nod' });
    lines.push({ t: c.summary, act: 'present:player' });
    addNews(state, `差事「${c.name}」：${c.summary}`, 'chore');
  } else {
    const r = c.risk;
    state.contribution = Math.max(0, state.contribution + (r.contribution || 0));
    deltas.contribution = r.contribution || 0;
    for (const [id, dv] of Object.entries(r.relations || {})) { adjustRelation(state, id, dv); deltas.relations[id] = dv; }
    for (const t of r.failLines || []) lines.push({ t, act: 'sigh' });
    lines.push({ t: `这桩差事没做成，贡献 ${r.contribution || 0}，人情也折了些。${r.news || ''}`, act: 'sigh' });
    addNews(state, r.news || `差事「${c.name}」没做成。`, 'chore');
  }
  state.choreLog.push({ day: state.day, choreId, name: c.name, outcome, silver: deltas.silver, contribution: deltas.contribution, daoHeart: deltas.daoHeart });
  if (state.choreLog.length > 12) state.choreLog.splice(0, state.choreLog.length - 12);
  return { ok: true, outcome, chore: c, lines, deltas, events: timeRes.events };
}

/** 某位 NPC 手边可问的差事（未入宗时宗门差事标 available=false） */
export function choresForNpc(state, npcId) {
  const id = normNpc(npcId);
  return CHORES.filter((c) => c.npc === id).map((c) => ({ chore: c, available: choreAvailable(state, c.id) }));
}

/* ------------------------------ 入宗 / 晋升 行动 ------------------------------ */
function maxLines(lines) {
  const arr = (lines || []).filter(Boolean).map((x) => (typeof x === 'string' ? { t: x } : x)).filter((x) => x.t);
  return arr.length ? arr : [{ t: '……' }];
}
function gapLines(rows, intro, outro) {
  const fails = rows.filter((r) => !r.ok);
  return maxLines([
    intro,
    ...fails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
    outro
  ]);
}

/** 报名入宗（收徒季，柳照野/守山弟子收帖）：递名帖，次日放榜 */
export function registerSect(state, opts = {}) {
  const by = normNpc(opts.by || 'liu');
  if (state.identity.sect !== 'none') {
    return { ok: false, lines: maxLines([{ t: '你已经是青崖宗的人了，还递什么名帖？', act: 'shrug' }]) };
  }
  if (state.flags.registered) {
    return { ok: false, lines: maxLines([{ t: '名帖已经递上去了，明日放榜。急什么？', act: 'lookAt:player' }]) };
  }
  if (!isRecruitSeason(state.day)) {
    const n = nextRecruitSeason(state.day);
    return { ok: false, lines: maxLines([
      { t: '名册还没摊开。收徒季在三月十五到廿九，三年一开山门，过时不候。', act: 'present:desk' },
      { t: `下一季是 ${dateShort(n.startDay)}（还有 ${n.daysUntil} 天）。非收徒季不正式录名——你要真想早做准备，去求韩长老考校，或到演武场让教习画个押。`, act: 'lookAt:gate' }
    ]) };
  }
  const rows = [...enterBaseRows(state), credentialRow(state)];
  if (!rows.every((r) => r.ok)) {
    return { ok: false, lines: gapLines(rows, '名帖不是想递就递的。你先自己对一对：', '补齐了，再来案前。名册到廿九封，赶早。') };
  }
  state.flags.registered = { day: state.day, year: yearOf(state.day), seasonStart: dayFromYMD(yearOf(state.day), RECRUIT.month, RECRUIT.from) };
  advanceTime(state, 30);
  adjustRelation(state, by === 'shoushan' ? 'shoushan' : 'liu', 3);
  addNews(state, `在${by === 'shoushan' ? '守山弟子' : '柳执事'}案前递了名帖（收徒季），明日放榜。`, 'sect');
  tellOnce(state, 'enter.season', '打听到：青崖宗收徒季在三月十五~廿九，三年一开山门；收徒季到山门案前递名帖。', 'path');
  return {
    ok: true,
    lines: maxLines([
      { t: '名帖收下了。根骨、心性、手上功夫，都记在册上。', act: 'present:desk' },
      { t: '明日放榜。你来，或者让守山的弟子替你看着，都成。', act: 'nod' },
      { t: '收徒季到廿九封册；过了日子，名册就背回山了。', act: 'lookAt:gate' }
    ])
  };
}
/** 报名日之后才放榜 */
export function examPending(state) {
  const reg = state.flags.registered;
  return !!(reg && state.day < reg.day + 1);
}

/** 看放榜 / 领考核结果（次日及之后；柳照野或守山弟子处） */
export function claimExamResult(state, opts = {}) {
  const by = normNpc(opts.by || 'liu');
  const reg = state.flags.registered;
  if (!reg) {
    return { ok: false, passed: false, lines: maxLines([{ t: '你还没递名帖，榜上哪来的名字？', act: 'shrug' }]) };
  }
  if (state.day < reg.day + 1) {
    return { ok: false, pending: true, lines: maxLines([
      { t: '名册刚封上去，墨还没干透呢。明日再来。', act: 'present:desk' },
      { t: '夜里别乱跑，养足精神。明日放榜，看的是你，不是名帖。', act: 'nod' }
    ]) };
  }
  if (state.day - reg.day > REGISTER_VALID_DAYS) {
    state.flags.registered = null;
    addNews(state, '那一季的名册早封了；你错过了放榜，只能等下一季。', 'sect');
    return { ok: false, expired: true, lines: maxLines([
      { t: '上一季的名册早背回山了。你这时候才来问？', act: 'shakeHead' },
      { t: '收徒季三年一开。下一季再赶早；这几日先去把功夫练稳。', act: 'lookAt:gate' }
    ]) };
  }
  state.flags.registered = null;
  const rows = [...enterBaseRows(state), credentialRow(state)];
  const passed = rows.every((r) => r.ok) && state.identity.sect === 'none';
  if (passed) {
    promoteToOuter(state, { by, day: state.day });
    return { ok: true, passed: true, lines: maxLines([
      { t: '名册批下来了。你上前来。', act: 'present:desk' },
      { t: '从今日起，你是青崖宗外门弟子。腰牌去执事堂领；明日到演武场听教习分派。', act: 'bowHands' },
      { t: '外门的规矩不多：差事做好，月例记在账上，别让执事替你背名字。', act: 'nod' }
    ]) };
  }
  addNews(state, '放榜：你的名字被划去了。', 'sect');
  return {
    ok: true, passed: false,
    lines: maxLines([
      { t: '名册上，你的名字被划去了。', act: 'sigh' },
      ...rows.filter((r) => !r.ok).map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '这一季还没过的话，把缺的补上，再来递帖；过了，就等下一季。', act: 'lookAt:gate' }
    ])
  };
}

function promoteToOuter(state, { by = 'liu', day = state.day } = {}) {
  state.identity.sect = 'outer';
  state.identity.title = IDENTITY.outer.label;
  state.items['青崖宗外门腰牌'] = 1;
  state.flags.outerSince = day;
  discoverPath(state, 'sect.inner', '入了外门');
  adjustRelation(state, 'liu', 10);
  adjustRelation(state, 'hanzhanglao', 5);
  if (by === 'shoushan') adjustRelation(state, 'shoushan', 3);
  addNews(state, '放榜：你入了青崖宗外门，成了外门弟子。', 'sect');
}

/** 请柳照野/韩长老举荐（升内门）：人情到「熟络」+ 底子够，才肯开口；有效 180 日 */
export function requestRecommend(state, npcId) {
  const id = normNpc(npcId);
  if (id !== 'liu' && id !== 'hanzhanglao') return { ok: false, lines: maxLines([{ t: '举荐的事，得找柳执事或韩长老。', act: 'shrug' }]) };
  if (state.identity.sect !== 'outer') {
    return { ok: false, lines: maxLines([{ t: '你还没入外门，谈什么内门举荐？', act: 'shakeHead' }]) };
  }
  if (recommendValid(state)) {
    const r = state.flags.recommend;
    return { ok: true, already: true, lines: maxLines([
      { t: `举荐的话，我已经替你递到长老会前了（${pickNpcName(r.by)}；有效至 ${dateShort(r.expires)}）。`, act: 'nod' },
      { t: '剩下的看你自己的底子，和内门有没有空位。', act: 'lookAt:player' }
    ]) };
  }
  const baseRows = [identityRow(state, 'outer', '身份'), realmRow(state, 0, 9), daoHeartRow(state, 50), contributionRow(state, 100), demonRow(state, 30)];
  const fails = baseRows.filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '不是我不肯开口。你这底子递上去，落人口实的是我，也是你：', '先把这些做出来；到时候不用你求，我自会替你说话。') };
  }
  if (relationOf(state, id) < REL_GATE.recommend) {
    return { ok: false, lines: maxLines([
      { t: '你的底子够了，可我们之间还没到能替你押上名声的交情。', act: 'lookAt:player' },
      { t: '多做几桩差事，多走动走动；人情到了「熟络」，不用你开口，我自会替你说话。', act: 'nod' }
    ]) };
  }
  state.flags.recommend = { by: id, for: 'inner', day: state.day, expires: state.day + RECOMMEND_VALID_DAYS };
  adjustRelation(state, id, 2);
  advanceTime(state, 15);
  addNews(state, `${pickNpcName(id)}愿为你举荐内门（有效至 ${dateShort(state.day + RECOMMEND_VALID_DAYS - 15)}）。`, 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '你的境界、心性、贡献，我都看在眼里。这封举荐，我替你写。', act: 'nod' },
      { t: `举荐有效 ${RECOMMEND_VALID_DAYS} 日；这期间内门若有空位，去寻韩长老递名帖。`, act: 'lookAt:player' }
    ])
  };
}

/** 韩长老处递名帖（升内门）：无举荐时，若韩长老已到「熟络」会一并举荐；空位不足则先留举荐 */
export function applyInner(state) {
  if (state.identity.sect === 'inner' || state.identity.sect === 'chief' || state.identity.sect === 'elder') {
    return { ok: false, lines: maxLines([{ t: '你已经是内门的人了。往上走，问首席去。', act: 'nod' }]) };
  }
  if (state.identity.sect !== 'outer') {
    return { ok: false, lines: maxLines([{ t: '你还没入外门。先走青崖宗入宗那一道。', act: 'shakeHead' }]) };
  }
  const baseRows = [identityRow(state, 'outer', '身份'), realmRow(state, 0, 9), daoHeartRow(state, 50), contributionRow(state, 100), demonRow(state, 30)];
  const fails = baseRows.filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '递名帖之前，先看看你够不够格：', '内门不是熬年头就能进的。把这些补齐，再来。') };
  }
  let rec = recommendValid(state);
  const lines = [];
  if (!rec) {
    if (relationOf(state, 'hanzhanglao') >= REL_GATE.recommend) {
      state.flags.recommend = { by: 'hanzhanglao', for: 'inner', day: state.day, expires: state.day + RECOMMEND_VALID_DAYS };
      rec = true;
      lines.push({ t: '你的底子我看了，够。这封举荐，我替你写——不必再跑一趟柳执事。', act: 'nod' });
    } else {
      if (relationOf(state, 'liu') >= REL_GATE.recommend) {
        return { ok: false, lines: maxLines([
          { t: '你的底子够了，可名帖上还差一封举荐。', act: 'lookAt:player' },
          { t: '柳执事那边既已肯为你说话，就先去他案前把举荐拿到；或者，多来殿里走动，等我也肯替你写。', act: 'nod' }
        ]) };
      }
      return { ok: false, lines: maxLines([
        { t: '你的底子够了，可名帖上还差一封举荐。', act: 'lookAt:player' },
        { t: '举荐不是求来的：找柳执事（人情到「熟络」），或者多来殿里抄经、守山，等我也肯替你说话。', act: 'nod' }
      ]) };
    }
  }
  if (innerVacancy(state) < 1) {
    addNews(state, '内门已满，你递名帖未成；举荐暂留。', 'sect');
    return {
      ok: false, kept: true,
      lines: maxLines([
        ...lines,
        { t: '只是内门眼下满了，四席都在。名帖我先替你收着——等收徒季开山门，看有没有弟子出师空出位置。', act: 'sigh' },
        { t: `下一次收徒季：${dateShort(nextRecruitSeason(state.day).startDay)}；三月十五若空出一席，四月初一就会被宗内弟子补上。你要赶早。`, act: 'lookAt:player' }
      ])
    };
  }
  promoteToInner(state, { day: state.day });
  return {
    ok: true,
    lines: maxLines([
      ...lines,
      { t: '名帖我收了。长老会那边，我替你说话。', act: 'nod' },
      { t: '从今日起，你是青崖宗内门弟子。内门的剑要自己练，内门的路也要自己走；首席之位空着，看你和论剑大比。', act: 'bowHands' }
    ])
  };
}
function promoteToInner(state, { day = state.day } = {}) {
  state.identity.sect = 'inner';
  state.identity.title = IDENTITY.inner.label;
  state.items['青崖宗内门腰牌'] = 1;
  state.flags.innerSince = day;
  state.flags.recommend = null;
  discoverPath(state, 'sect.chief', '入了内门');
  adjustRelation(state, 'hanzhanglao', 10);
  adjustRelation(state, 'liu', 5);
  addNews(state, '你升入内门，成了内门弟子。', 'sect');
}

/** 演武教习处：约一场考校（入宗/大比的实战考评；入魔太重则教习不肯画押） */
export function askJiaoxiExam(state) {
  if (state.flags.spar && state.flags.spar.passed) {
    return { ok: true, already: true, lines: maxLines([
      { t: '你名帖上已经有我的押了，还考什么？', act: 'lookAt:player' },
      { t: '剑要自己练。去木人桩上把起手收势做对三十下，比再考十场都有用。', act: 'guardStance' }
    ]) };
  }
  advanceTime(state, 120);
  if (state.demon >= 30) {
    addNews(state, '演武场考校未过：教习说你心浮气躁，不肯画押。', 'sect');
    return {
      ok: false,
      lines: maxLines([
        { t: '站住。你方才那一剑，眼里没有剑路，只有火气。', act: 'guardStance' },
        { t: '我这一押，画的是“手上功夫”，不是“戾气”。心魔压下去，再来。这半日不算白站——你回去把心定一定。', act: 'lookAt:player' }
      ])
    };
  }
  state.flags.spar = { passed: true, day: state.day };
  adjustRelation(state, 'jiaoxi', 5);
  addDaoHeart(state, 2);
  addNews(state, '演武场考校过关，教习在名帖上画了押。', 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '先扎马步。……嗯，下盘还算稳。出剑——再出。收势！', act: 'guardStance' },
      { t: '剑路不花哨，起手收势也肯做干净。够看了。', act: 'nod' },
      { t: '过来，我在你名帖上画个押。入宗也好，大比也好，有这个押，教习这一关就算过了。', act: 'present:player' }
    ])
  };
}

/** 韩长老处：求考校（非收徒季也能考；可作入宗实战凭据） */
export function askHanExam(state) {
  if (state.flags.hanExam && state.flags.hanExam.passed) {
    return { ok: true, already: true, lines: maxLines([
      { t: '你的考校我批过字了，不必再考。', act: 'nod' },
      { t: '收徒季到了，就去柳执事案前递帖；没到日子，就先把功夫攒着。', act: 'lookAt:player' }
    ]) };
  }
  if (state.identity.sect !== 'none') {
    return { ok: false, lines: maxLines([{ t: '你已经是宗门的人了，还考什么入宗？往上走，问晋升。', act: 'nod' }]) };
  }
  const baseRows = enterBaseRows(state);
  const fails = baseRows.filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '考校不是走过场。你先看看自己够不够：', '不用急。山门年年都在，先把底子打实。') };
  }
  advanceTime(state, 120);
  if (state.demon >= 20) {
    return { ok: false, lines: maxLines([
      { t: '你眼里有戾气。考校先考心，心不稳，手上功夫我不看。', act: 'lookAt:player' },
      { t: '回去静一静，把心魔化开些，再来。', act: 'nod' }
    ]) };
  }
  state.flags.hanExam = { passed: true, day: state.day };
  adjustRelation(state, 'hanzhanglao', 5);
  addDaoHeart(state, 2);
  addNews(state, '韩长老考校过关，在名帖上批了字。', 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '坐。我问你一句：若入了宗，头三年无人喝彩、只管扫阶守山，你守不守？', act: 'lookAt:player' },
      { t: '……答得实在。再看你的手：出剑前先看肩、肘、腕，是不是一条线。嗯，还知道收势。', act: 'nod' },
      { t: '好。我在你名帖上批个字——非收徒季不正式录名，但这道凭据，收徒季递帖时作数。', act: 'present:player' }
    ])
  };
}

/** 演武教习处：报名论剑大比（内门；九月初九~十五；需教习考评） */
export function registerDabi(state) {
  if (state.identity.sect !== 'inner') {
    return { ok: false, lines: maxLines([{ t: '论剑大比只在内门弟子中比。你先把身份走稳。', act: 'lookAt:player' }]) };
  }
  if (dabiRegistered(state)) {
    return { ok: true, already: true, lines: maxLines([
      { t: '名已经报上了。九月十六放榜，回去把剑磨稳。', act: 'nod' },
      { t: '大比场上只看两样：下盘稳不稳，收势干不干净。', act: 'guardStance' }
    ]) };
  }
  const info = dabiInfo(state.day);
  if (!info.isRegister) {
    const n = dabiInfo(state.day);
    return { ok: false, lines: maxLines([
      { t: `论剑大比每年九月初九到十五报名，九月十六放榜。眼下不是报名的时候。`, act: 'lookAt:arena' },
      { t: `下一次报名：${dateShort(n.nextStartDay)}（还有 ${n.nextStartDay - state.day} 天）。到时候再来。`, act: 'nod' }
    ]) };
  }
  const fails = chiefBaseRows(state).filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '报名大比，先把底子亮出来：', '大比不是给你练手的地方；补齐了，九月十六才有你的名字。') };
  }
  if (!(state.flags.spar && state.flags.spar.passed)) {
    return { ok: false, lines: maxLines([
      { t: '大比报名，得先过教习这一关。我还没在你名帖上画押。', act: 'guardStance' },
      { t: '先约一场考校；我看过你的剑，再谈大比。', act: 'nod' }
    ]) };
  }
  state.flags.dabi = { year: yearOf(state.day), day: state.day };
  advanceTime(state, 30);
  adjustRelation(state, 'jiaoxi', 3);
  addNews(state, '在演武场递了论剑大比的名帖；九月十六放榜。', 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '名帖收了。九月十六放榜，魁首拜内门首席——谢长庚在任也好、游历也好，大比场上见真章。', act: 'present:player' },
      { t: '回去练。别只练好看的；大比场上的石头，不认花架子。', act: 'guardStance' }
    ])
  };
}

/** 韩长老处：请长老会推举为首席（首席空悬时：每年四月初一~九月十五） */
export function applyChiefByCouncil(state) {
  if (state.identity.sect !== 'inner') {
    return { ok: false, lines: maxLines([{ t: '首席之位，只从内门弟子里推举。', act: 'lookAt:player' }]) };
  }
  const baseFails = chiefBaseRows(state).filter((r) => !r.ok);
  if (baseFails.length) {
    return { ok: false, lines: gapLines(baseFails, '想坐首席，先看这些：', '首席不是靠人抬上去的；底下不实，坐上去也烫。') };
  }
  if (chiefVacancy(state) < 1) {
    const info = chiefVacancyInfo(state.day);
    return { ok: false, lines: maxLines([
      { t: '谢长庚在任，首席没有空位。长老会总不能把在任的人撵下去。', act: 'sigh' },
      { t: `等到四月初一他外出游历，首席空悬（${dateShort(info.nextStartDay)}，还有 ${info.inDays} 天）；或者，九月初九论剑大比夺魁，一样能坐上首席。`, act: 'nod' }
    ]) };
  }
  const fails = councilChiefRows(state).filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '首席空着，可长老会不是我一人的长老会。你的底子够，差的是人情：', '论剑大比不考人情——九月初九，凭剑说话也是一条路。') };
  }
  promoteToChief(state, { by: 'council', day: state.day });
  addNews(state, '长老会推举你为内门首席。', 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '首席之位悬了这些日子，也该有人坐了。', act: 'nod' },
      { t: '长老会里，我替你说话；顾剑师也应了；柳执事那边，没摇头。', act: 'lookAt:player' },
      { t: '从今日起，你是青崖宗内门首席。首席的剑，不只要快，还要稳得住一宗弟子的心。', act: 'bowHands' }
    ])
  };
}
function promoteToChief(state, { by = 'council', day = state.day } = {}) {
  state.identity.sect = 'chief';
  state.identity.title = IDENTITY.chief.label;
  state.items['首席剑印'] = 1;
  state.flags.chiefSince = day;
  state.flags.dabi = null;
  state.seats.chief.npc = 0;
  discoverPath(state, 'sect.elder', '成了首席');
  adjustRelation(state, 'hanzhanglao', 8);
  adjustRelation(state, 'gu', 6);
  adjustRelation(state, 'liu', 5);
  adjustRelation(state, 'jiaoxi', 3);
  if (by === 'dabi') addNews(state, '论剑大比夺魁，你拜内门首席。', 'sect');
  else addNews(state, '长老会推举你为内门首席。', 'sect');
}

/** 韩长老处：请长老会推举为长老（秦长老闭关空位；每年十月十五~次年二月十四） */
export function applyElder(state) {
  if (state.identity.sect !== 'chief') {
    return { ok: false, lines: maxLines([{ t: '长老之位，只从内门首席里推举。', act: 'lookAt:player' }]) };
  }
  const baseFails = elderBaseRows(state).filter((r) => !r.ok);
  if (baseFails.length) {
    return { ok: false, lines: gapLines(baseFails, '想入长老会，先看这些：', '首席是剑，长老是担子；底子不厚，挑不起来。') };
  }
  if (elderVacancy(state) < 1) {
    const info = elderVacancyInfo(state.day);
    return { ok: false, lines: maxLines([
      { t: '秦长老还在任上，长老位没有空。', act: 'nod' },
      { t: `每年十月十五他闭关，位子会空到次年二月十五（下次 ${dateShort(info.nextStartDay)}，还有 ${info.inDays} 天）。那时候再来，长老会才能议事。`, act: 'lookAt:player' }
    ]) };
  }
  const fails = councilElderRows(state).filter((r) => !r.ok);
  if (fails.length) {
    return { ok: false, lines: gapLines(fails, '长老位空着，可长老会三个人，得都点头：', '人情不是一天攒的。急不得，但也没白走的路。') };
  }
  promoteToElder(state, { day: state.day });
  addNews(state, '长老会推举你为内门长老；秦长老退居太上。', 'sect');
  return {
    ok: true,
    lines: maxLines([
      { t: '秦长老闭关前留了话：位子空着，若有人压得住，便推上去。', act: 'nod' },
      { t: '长老会三个人，都点了头。不是我一个人说了算，也不是你一个人挣来的。', act: 'lookAt:player' },
      { t: '从今日起，你是青崖宗内门长老。往后你看人，不能只看他站得多直，还要看他愿意为宗门弯几次腰。', act: 'bowHands' }
    ])
  };
}
function promoteToElder(state, { day = state.day } = {}) {
  state.identity.sect = 'elder';
  state.identity.title = IDENTITY.elder.label;
  state.items['长老令牌'] = 1;
  state.flags.elderSince = day;
  state.seats.elder.npc = 0;
  state.seats.chief.npc = 1;
  adjustRelation(state, 'hanzhanglao', 10);
  adjustRelation(state, 'gu', 8);
  adjustRelation(state, 'liu', 8);
  addNews(state, '你入长老会，成了青崖宗内门长老。', 'sect');
}

/* ------------------------------ 对话动态话题：计划 + 结算 ------------------------------ */
const P = (key, label) => ({ key, label });
const S = (staticIndex) => ({ staticIndex });
const stipendLabel = (state) => `领月例（${state.stipendDue.months} 个月）`;
const sparPassed = (state) => !!(state.flags.spar && state.flags.spar.passed);
const hanExamPassed = (state) => !!(state.flags.hanExam && state.flags.hanExam.passed);
const dabiPending = (state) => dabiRegistered(state);

/**
 * 某位 NPC 本次对话的 3 个话头（3 + 告辞 = 4，与既有对话/测试契约一致）。
 * 返回 null 表示沿用 NPC 原有 3 个静态话头。
 * 每项：{ key, label }（动态）或 { staticIndex }（沿用原话头）。
 */
export function planTopics(npcId, state) {
  const id = normNpc(npcId);
  const sect = state.identity.sect;
  const due = state.stipendDue.months > 0;
  switch (id) {
    case 'shibo':
      return [P('shibo.work', '村里有什么差事'), S(0), P('chore.shibo_errand', '帮义仓送信（耗 3 时）')];
    case 'aheng':
      return [P('aheng.work', '药圃有什么差事 · 回春药行'), S(0), P('chore.aheng_pick', '帮阿蘅采药（耗 3 时）')];
    case 'xuxiansheng':
      return [P('xuxian.work', '村塾有什么差事'), S(0), P('chore.xuxian_copy', '帮先生抄经（耗 3 时）')];
    case 'shenpo':
      return sect === 'none'
        ? [P('shenpo.work', '药庐有什么差事 · 回春药行'), S(0), P('chore.shenpo_help', '药庐帮工（晒药·帮厨，耗 2 时）')]
        : [P('shenpo.work', '药庐有什么差事 · 回春药行'), S(0), P('chore.herb_sect', '采药献公（耗 4 时）')];
    case 'luo':
      return [P('luo.town', '打听临溪镇的门路'), S(0), S(2)];
    case 'daoren':
      return [P('daoren.outside', '问山外的宗门与门路'), S(0), S(2)];
    case 'gu':
      return [P('gu.sect', '问青崖宗的门路'), S(0), P('gu.practice', '请教一式（耗 2 时）')];
    case 'dizi':
      return [P('dizi.life', '外门的日子怎么样'), S(2), P('dizi.chores', '宗门有什么差事')];
    case 'liu': {
      if (sect === 'none') {
        if (state.flags.registered) {
          const ready = state.day >= state.flags.registered.day + 1;
          return [P('sect.enter.cond', '问入宗的条件'), P(ready ? 'sect.exam' : 'sect.exam.wait', ready ? '来看放榜' : '问名册的事（已递帖）'), P('sect.enter.when', '何时开山门 · 怎么报名')];
        }
        if (canRegisterNow(state)) {
          return [P('sect.enter.cond', '问入宗的条件'), P('sect.enter.gap', '我差在哪'), P('sect.register', '我要报名（青崖宗收徒）')];
        }
        return [P('sect.enter.cond', '问入宗的条件'), P('sect.enter.gap', '我差在哪'), P('sect.enter.when', '何时开山门 · 怎么报名')];
      }
      if (sect === 'outer') {
        let third;
        if (due) third = P('sect.stipend', stipendLabel(state));
        else if (innerBaseOk(state) && !recommendValid(state) && relationOf(state, 'liu') >= REL_GATE.recommend) third = P('sect.inner.recommend.liu', '请执事举荐（升内门）');
        else third = P('sect.inner.gap', '我差在哪 · 何时有空位');
        return [P('sect.inner.cond', '外门升内门要什么'), P('sect.chores', '宗门有什么差事'), third];
      }
      if (sect === 'inner') {
        const third = due ? P('sect.stipend', stipendLabel(state)) : P('sect.chief.gap', '我差在哪 · 何时开位');
        return [P('sect.chief.cond', '内门升首席要什么'), P('sect.chores', '宗门有什么差事'), third];
      }
      if (sect === 'chief') {
        const third = due ? P('sect.stipend', stipendLabel(state)) : P('sect.elder.gap', '我差在哪 · 何时有空位');
        return [P('sect.elder.cond', '首席升长老要什么'), P('sect.chores', '宗门有什么差事'), third];
      }
      return [P('sect.news', '问宗门近况'), P('sect.chores', '宗门有什么差事'), due ? P('sect.stipend', stipendLabel(state)) : S(1)];
    }
    case 'hanzhanglao': {
      if (sect === 'none') {
        return [P('sect.enter.cond', '问入宗的条件'), P('sect.enter.gap', '我差在哪 · 何时开山门'), P('han.exam', hanExamPassed(state) ? '考校的事（已批字）' : (enterBaseOk(state) ? '求韩长老考校' : '问考校的事'))];
      }
      if (sect === 'outer') {
        let third;
        if (innerBaseOk(state)) third = P('sect.inner.apply', '递名帖（升内门）');
        else if (due) third = P('sect.stipend', stipendLabel(state));
        else third = S(2);
        return [P('sect.inner.cond', '外门升内门要什么'), P('sect.inner.gap', '我差在哪 · 何时有空位'), third];
      }
      if (sect === 'inner') {
        let third;
        if (chiefBaseOk(state) && chiefVacancy(state) >= 1) third = P('sect.chief.council', '请长老会推举（升首席）');
        else if (due) third = P('sect.stipend', stipendLabel(state));
        else third = P('sect.chief.when', '问论剑大比与首席空位');
        return [P('sect.chief.cond', '内门升首席要什么'), P('sect.chief.gap', '我差在哪'), third];
      }
      if (sect === 'chief') {
        let third;
        if (elderBaseOk(state) && elderVacancy(state) >= 1) third = P('sect.elder.apply', '请长老会推举（升长老）');
        else if (due) third = P('sect.stipend', stipendLabel(state));
        else third = P('sect.elder.when', '问长老闭关与空位');
        return [P('sect.elder.cond', '首席升长老要什么'), P('sect.elder.gap', '我差在哪'), third];
      }
      return [P('sect.news', '问宗门近况'), P('sect.chores', '宗门有什么差事'), due ? P('sect.stipend', stipendLabel(state)) : S(0)];
    }
    case 'shoushan': {
      if (sect === 'none') {
        let third;
        if (state.flags.registered) {
          const ready = state.day >= state.flags.registered.day + 1;
          third = P(ready ? 'sect.exam' : 'sect.exam.wait', ready ? '来看放榜' : '问名册的事（已递帖）');
        } else if (canRegisterNow(state)) {
          third = P('sect.register', '我要报名（青崖宗收徒）');
        } else {
          third = P('sect.enter.when', '何时开山门 · 怎么报名');
        }
        return [P('sect.enter.cond', '问入宗的条件'), P('sect.enter.gap', '我差在哪'), third];
      }
      if (sect === 'outer') return [P('sect.inner.cond', '外门升内门要什么'), P('sect.chores', '宗门有什么差事'), P('chore.guard_mountain', '今夜守山（耗 8 时）')];
      if (sect === 'inner') return [P('sect.chief.cond', '内门升首席要什么'), P('sect.chores', '宗门有什么差事'), P('chore.guard_mountain', '今夜守山（耗 8 时）')];
      return [P('sect.chores', '宗门有什么差事'), S(0), S(1)];
    }
    case 'jiaoxi': {
      if (sect === 'none') {
        return [P('jiao.practice', '演武场怎么练'), P('sect.chores', '宗门有什么差事'), sparPassed(state) ? P('jiao.spar.done', '考校的事（已画押）') : P('jiao.spar', '约一场考校（实战考评）')];
      }
      if (sect === 'outer') {
        return [P('jiao.practice', '演武场怎么练'), P('sect.chores', '宗门有什么差事'), sparPassed(state) ? P('chore.spar_train', '演武陪练（耗 3 时）') : P('jiao.spar', '约一场考校（实战考评）')];
      }
      if (sect === 'inner') {
        let third;
        if (dabiPending(state)) third = P('jiao.dabi.wait', '大比的事（已递名，九月十六放榜）');
        else if (isDabiRegister(state.day)) third = P('jiao.dabi', '报名论剑大比（九月十六放榜）');
        else if (!sparPassed(state)) third = P('jiao.spar', '约一场考校（实战考评）');
        else third = P('chore.spar_train', '演武陪练（耗 3 时）');
        return [P('sect.chief.cond', '内门升首席要什么'), P('sect.chores', '宗门有什么差事'), third];
      }
      return [S(0), P('sect.chores', '宗门有什么差事'), S(2)];
    }
    /* ---- 临溪镇 6 位镇民（M57）：话头全部由 paths 动态生成；不设主线、不接取、不打勾、不发奖励 ---- */
    case 'zhouzhanggui':
      return [P('linxi.zhou.market', '问行情与逢五成集'), P('linxi.zhou.route', '问货路与云安商会'), P('linxi.zhou.help', '问牙行缺什么样的人')];
    case 'axiu':
      return [P('linxi.axiu.flower', '问花摊与花市'), P('linxi.axiu.tidings', '问镇口消息'), P('linxi.axiu.azhi', '问阿芷与药行')];
    case 'shendafu':
      return [P('linxi.shen.herb', '问药材缺口与药行'), P('linxi.shen.hurt', '问镇上伤病与码头'), P('linxi.shen.study', '问学医的门槛')];
    case 'azhi':
      return [P('linxi.azhi.pick', '问采药与晒药'), P('linxi.azhi.kids', '问镇里孩子'), P('linxi.azhi.axiu', '问阿绣与花摊')];
    case 'hesan':
      return [P('linxi.he.route', '问溪上航路与船期'), P('linxi.he.dock', '问码头规矩与货'), P('linxi.he.help', '问撑船与找帮手')];
    case 'shitou':
      return [P('linxi.shi.work', '问码头活计与行价'), P('linxi.shi.goods', '问货路与主家'), P('linxi.shi.rules', '问搬货门道与腰伤')];
    default:
      return null;
  }
}

/* ---- 话题台词生成（NPC 口吻；数字/差距全部来自规则） ---- */
function introFor(id, kind) {
  const m = {
    liu: {
      enter: '青崖宗收徒，三年一开山门。看的是根骨、心性，还有手上功夫。你且自己对一对。',
      inner: '外门升内门，看的不是资历，是境界、心性、贡献，还有没有人在长老会前替你说话。',
      chief: '内门升首席，两条路：论剑大比夺魁，或首席空悬时得长老会推举。先把底子亮出来。',
      elder: '首席升长老，不只看剑，也看担子。长老会三个人，得都点头。',
      news: '宗门近来还算安稳。山门、演武场、藏经阁，各有各的忙。',
      close: '路是自己走的；问清楚了，就去做。'
    },
    hanzhanglao: {
      enter: '入宗的门槛，我替你说清楚。别听人传得玄乎，就这几样。',
      inner: '内门四席，不是谁熬得久谁就上。你且看：',
      chief: '首席之位，要么大比夺魁，要么长老会推举。要什么，我一条条说给你听。',
      elder: '长老会不是一个人说了算。你既到了这一步，就该知道：差哪一样，补哪一样。',
      news: '殿里弟子还在听讲；山门一切如常。',
      close: '补齐了再来。山门不关门，但空位不等人。'
    },
    shoushan: {
      enter: '收徒的事，执事比我清楚。不过名册上的条件，我也背得下来。',
      inner: '内门的事，我打听过一些；你且听听，回头还是得去问韩长老。',
      chief: '首席……那是大比场上见真章的事。我守山的人，只说说听来的规矩。',
      news: '山门没出什么事，夜里照旧点灯。',
      close: '把话带给执事，别只带一半。'
    },
    jiaoxi: {
      enter: '入宗要考手上功夫。教习这一关，我来把。',
      inner: '内门的事，问韩长老更准；不过剑上的底子，我替你看着。',
      chief: '论剑大比？那是我演武场的场子。规矩我讲给你听。',
      news: '演武场还是老样子：早上跑阶，上午拆招，午后自己练。',
      close: '练去。站着问，问不出功夫。'
    },
    gu: {
      inner: '内门的门槛，不在剑谱上，在人心里。你且听。',
      chief: '首席是拿剑说话的位置。哪条路近，哪条路远，我替你分一分。',
      elder: '长老会里，我这一票不会轻给。你先把该做的做出来。',
      outer: '先入了外门，再来问内门的事。',
      enter: '先入外门。剑要练，路也要一步一步走。',
      close: '说多了没用。练去。'
    }
  };
  const row = m[id] || {};
  return row[kind] || '你且听——';
}
function enterCondLines(state, npcId) {
  const rows = enterRows(state);
  const intro = npcId === 'liu'
    ? '青崖宗收徒，三年一开山门。看的是根骨、心性，还有手上功夫。你且自己对一对。'
    : (npcId === 'shoushan'
      ? '收徒的事，执事比我清楚。不过名册上要看什么，我也背得下来：'
      : '入宗的门槛，我替你说清楚。别听人传得玄乎，就这几样：');
  const outro = npcId === 'liu'
    ? '收徒季里到山门案前递名帖，次日放榜；非收徒季，可先找韩长老求考校，把手上功夫画个押。'
    : (npcId === 'shoushan'
      ? '收徒季到了，就来找我或柳执事递帖；名帖递上去，次日放榜。'
      : '收徒季三月十五到廿九，到山门找柳执事或守山弟子递帖；非收徒季，我这儿先替你考校，画了押作凭据。');
  return maxLines([
    { t: intro, act: npcId === 'liu' ? 'present:desk' : 'lookAt:player' },
    ...rows.map((r) => ({ t: rowText(r), act: r.ok ? 'nod' : 'lookAt:player' })),
    { t: outro, act: 'lookAt:gate' }
  ]);
}
function enterGapLines(state, npcId) {
  if (state.flags.registered) {
    const ready = state.day >= state.flags.registered.day + 1;
    return maxLines([
      { t: ready ? '名帖已递，榜也快出来了。眼下不差什么，就看你稳不稳。' : '名帖已经递上去了，明日放榜。名册上看的是你，不是这张嘴。', act: 'nod' },
      { t: '回去歇一晚，别乱跑。明日来听信。', act: 'lookAt:gate' }
    ]);
  }
  if (state.identity.sect !== 'none') {
    return maxLines([
      { t: '你已经是宗门中人了，还问入宗差在哪？', act: 'shrug' },
      { t: `往上走的事，问「${state.identity.sect === 'outer' ? '外门升内门' : state.identity.sect === 'inner' ? '内门升首席' : '首席升长老'}」。`, act: 'nod' }
    ]);
  }
  const rows = [...enterBaseRows(state), credentialRow(state)];
  const fails = rows.filter((r) => !r.ok);
  if (fails.length) {
    return maxLines([
      { t: '我看看你的底子——', act: 'lookAt:player' },
      ...fails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '这些补齐了，再谈递帖。闭关、村中差事、演武场，都使得；玄关急不来，但别的能挣。', act: 'nod' }
    ]);
  }
  if (!isRecruitSeason(state.day)) {
    const n = nextRecruitSeason(state.day);
    return maxLines([
      { t: '你不差什么了。境界、根骨、心性、手上功夫，都够了。', act: 'nod' },
      { t: `差的是时候——收徒季还没开。下一次在 ${dateShort(n.startDay)}（还有 ${n.daysUntil} 天）。等山门开了，来案前递帖。`, act: 'lookAt:gate' }
    ]);
  }
  return maxLines([
    { t: '你不差什么了。', act: 'nod' },
    { t: '收徒季正开着：到案前递名帖，明日放榜。', act: 'present:desk' }
  ]);
}
function enterWhenLines(state, npcId) {
  const n = nextRecruitSeason(state.day);
  const now = isRecruitSeason(state.day);
  return maxLines([
    { t: '收徒季在每年三月十五到廿九，三年一开山门。开山门的时候，柳执事在山门案前收帖。', act: 'lookAt:gate' },
    { t: now ? `眼下正是收徒季（第 ${dayOfYear(state.day) - 74} 日），到廿九封册；要递帖，趁早。` : `下一季在 ${dateShort(n.startDay)}（还有 ${n.daysUntil} 天）。过时不候。`, act: 'nod' },
    { t: '非收徒季不正式录名。你可以先找韩长老求考校，或去演武场找教习过一手——把手上功夫画了押，收徒季递帖时作数。', act: 'present:player' }
  ]);
}
function innerCondLines(state, npcId = 'liu') {
  const rows = innerRows(state);
  return maxLines([
    { t: introFor(npcId, 'inner'), act: npcId === 'hanzhanglao' ? 'lookAt:player' : 'nod' },
    ...rows.map((r) => ({ t: rowText(r), act: r.ok ? 'nod' : 'lookAt:player' })),
    { t: npcId === 'hanzhanglao' ? '条件都够了，就来殿前递名帖；举荐若还没有，我若肯替你写，便一并写了。' : '够了就来找韩长老递名帖；差哪一样，上面都写着。', act: 'nod' }
  ]);
}
function innerGapLines(state, npcId = 'liu') {
  if (state.identity.sect === 'none') {
    return maxLines([
      { t: '你还没入外门。内门的事，等你先过了入宗那道门槛再说。', act: 'lookAt:player' },
      { t: '先去问入宗的条件；一步一步来，急不得。', act: 'nod' }
    ]);
  }
  if (state.identity.sect !== 'outer') {
    return maxLines([
      { t: '你已过内门这一关，往上问首席、长老。', act: 'shrug' },
      { t: '内门的路，你已经走完了。', act: 'nod' }
    ]);
  }
  const rows = innerRows(state);
  const fails = rows.filter((r) => !r.ok);
  if (fails.length) {
    return maxLines([
      { t: '我看看你差在哪——', act: 'lookAt:player' },
      ...fails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '举荐靠人情，空位看收徒季；别的，就靠自己一桩桩做出来。', act: 'nod' }
    ]);
  }
  return maxLines([
    { t: '你不差什么了：境界、心性、贡献、举荐、空位，都齐了。', act: 'nod' },
    { t: npcId === 'hanzhanglao' ? '来殿前递名帖；我替你写举荐，也替你递上去。' : '去找韩长老递名帖；举荐若还没递，先让柳执事或韩长老替你说话。', act: 'present:player' }
  ]);
}
function chiefCondLines(state, npcId = 'liu') {
  const rows = chiefRows(state);
  return maxLines([
    { t: introFor(npcId === 'hanzhanglao' ? 'hanzhanglao' : (npcId === 'gu' ? 'gu' : (npcId === 'jiaoxi' ? 'jiaoxi' : 'liu')), 'chief'), act: 'nod' },
    ...rows.map((r) => ({ t: rowText(r), act: r.ok ? 'nod' : 'lookAt:player' })),
    { t: '两条路：九月初九到十五，去演武场找教习报名，九月十六放榜，夺魁即拜首席；或者等四月初一谢长庚游历、首席空悬，请韩长老开长老会推举。', act: 'lookAt:player' }
  ]);
}
function chiefGapLines(state, npcId = 'liu') {
  if (state.identity.sect !== 'inner') {
    return maxLines([
      { t: state.identity.sect === 'chief' ? '你已经是首席了；再往上，是长老会的事。' : '首席之位，只在内门弟子里争。你先把身份走稳。', act: 'nod' },
      { t: '先入内门；内门的路，问外门升内门。', act: 'lookAt:player' }
    ]);
  }
  const base = chiefBaseRows(state);
  const baseFails = base.filter((r) => !r.ok);
  if (baseFails.length) {
    return maxLines([
      { t: '想争首席，先看底子：', act: 'lookAt:player' },
      ...baseFails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '底子不实，坐在首席上也服不了众。', act: 'nod' }
    ]);
  }
  if (dabiPending(state)) {
    return maxLines([
      { t: '你已经递了论剑大比的名帖，九月十六放榜。', act: 'nod' },
      { t: '这期间别惹事，把剑磨稳。夺魁即拜首席；若失手，明年再来，或等四月初一首席空悬时走长老会。', act: 'lookAt:player' }
    ]);
  }
  if (isDabiRegister(state.day)) {
    if (sparPassed(state)) {
      return maxLines([
        { t: '论剑大比正在报名（到九月十五）。你底子够、教习也画了押，去演武场找教习递名帖。', act: 'lookAt:player' },
        { t: '夺魁即拜首席；谢长庚在任也好、游历也好，大比场上见真章。', act: 'nod' }
      ]);
    }
    return maxLines([
      { t: '论剑大比正在报名，可你名帖上还缺教习的押。', act: 'lookAt:player' },
      { t: '先去演武场找教习约一场考校；过了，再递大比名帖。', act: 'nod' }
    ]);
  }
  if (chiefVacancy(state) >= 1) {
    const fails = councilChiefRows(state).filter((r) => !r.ok);
    if (!fails.length) {
      return maxLines([
        { t: '首席空悬（谢长庚外出游历），长老会也肯替你说话。', act: 'nod' },
        { t: '去找韩长老请长老会推举——赶在九月十五之前；或者等九月初九论剑大比，夺魁一样能坐上首席。', act: 'lookAt:player' }
      ]);
    }
    return maxLines([
      { t: '首席空悬，但长老会还差人情：', act: 'lookAt:player' },
      ...fails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '要么把人情走动到位，要么等九月初九论剑大比——大比不考人情，凭剑说话。', act: 'nod' }
    ]);
  }
  const info = dabiInfo(state.day);
  return maxLines([
    { t: '谢长庚在任，首席没有空位。', act: 'nod' },
    { t: `等 ${dateShort(info.nextStartDay)} 九月初九论剑大比报名夺魁；或每年四月初一他外出游历、首席空悬时请长老会推举。`, act: 'lookAt:player' }
  ]);
}
function chiefWhenLines(state) {
  const info = dabiInfo(state.day);
  const cinfo = chiefVacancyInfo(state.day);
  return maxLines([
    { t: `论剑大比：每年九月初九到十五到演武场找教习报名，九月十六放榜；夺魁即拜内门首席。`, act: 'lookAt:arena' },
    { t: dabiInfo(state.day).isRegister ? '眼下正是大比报名期；过了十五，就得等明年。' : `下一次大比报名：${dateShort(info.nextStartDay)}（还有 ${info.nextStartDay - state.day} 天）。`, act: 'nod' },
    { t: cinfo.vacant ? '首席眼下空悬（谢长庚外出游历），到九月十五前可请长老会推举。' : `首席空悬在每年四月初一到九月十五；下一次四月初一：${dateShort(cinfo.nextStartDay)}（还有 ${cinfo.inDays} 天）。`, act: 'lookAt:player' }
  ]);
}
function elderCondLines(state, npcId = 'hanzhanglao') {
  const rows = elderRows(state);
  return maxLines([
    { t: introFor(npcId === 'gu' ? 'gu' : 'hanzhanglao', 'elder'), act: 'nod' },
    ...rows.map((r) => ({ t: rowText(r), act: r.ok ? 'nod' : 'lookAt:player' })),
    { t: '长老会推举只在秦长老闭关、长老位空悬时议事；每年十月十五到次年二月十五。', act: 'lookAt:player' }
  ]);
}
function elderGapLines(state, npcId = 'hanzhanglao') {
  if (state.identity.sect !== 'chief') {
    return maxLines([
      { t: state.identity.sect === 'elder' ? '你已在长老会中；往后是宗门的事，不是哪一条门路的事了。' : '长老之位，只从内门首席里推举。', act: 'nod' },
      { t: '先成为内门首席；首席的路，问论剑大比与长老会。', act: 'lookAt:player' }
    ]);
  }
  const baseFails = elderBaseRows(state).filter((r) => !r.ok);
  if (baseFails.length) {
    return maxLines([
      { t: '想入长老会，先看底子：', act: 'lookAt:player' },
      ...baseFails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '补齐了，再谈长老会。', act: 'nod' }
    ]);
  }
  if (elderVacancy(state) < 1) {
    const info = elderVacancyInfo(state.day);
    return maxLines([
      { t: '秦长老还在任上，长老位没有空。', act: 'nod' },
      { t: `每年十月十五他闭关后空悬，到次年二月十五出关。下一次：${dateShort(info.nextStartDay)}（还有 ${info.inDays} 天）。`, act: 'lookAt:player' }
    ]);
  }
  const fails = councilElderRows(state).filter((r) => !r.ok);
  if (fails.length) {
    return maxLines([
      { t: '长老位空着，可长老会三个人，得都点头：', act: 'lookAt:player' },
      ...fails.map((r) => ({ t: rowText(r), act: 'lookAt:player' })),
      { t: '人情不是一天攒的；补齐了，再来请长老会议事。', act: 'nod' }
    ]);
  }
  return maxLines([
    { t: '条件齐了，长老会三个人也都肯替你说话。', act: 'nod' },
    { t: '来殿前，请长老会推举——趁秦长老闭关，位子空着。', act: 'present:player' }
  ]);
}
function elderWhenLines(state) {
  const info = elderVacancyInfo(state.day);
  return maxLines([
    { t: '内门长老之位，每年十月十五秦长老闭关后空悬，到次年二月十五出关。', act: 'lookAt:player' },
    { t: info.vacant ? '眼下长老位正空着；去找韩长老请长老会推举。' : `下一次十月十五：${dateShort(info.nextStartDay)}（还有 ${info.inDays} 天）。`, act: 'nod' },
    { t: '长老会要韩长老、顾长白、柳照野三个人都点头——人情差一档，都推不动。', act: 'lookAt:player' }
  ]);
}
function sectChoresLines(state, npcId) {
  const sect = state.identity.sect;
  if (sect === 'none') {
    return maxLines([
      { t: '宗门里的差事，要入了外门才轮得到。扫阶、守山、送信、陪练、抄经……都是外门弟子做的。', act: 'nod' },
      { t: '眼下你先做村中的差事：药庐帮工、药圃采药、村塾抄经、义仓送信。银两、道心、人情，一样样攒。', act: 'lookAt:valley' },
      { t: '入了外门，再来问宗门差事；我这儿也缺人。', act: 'lookAt:player' }
    ]);
  }
  const lines = [
    { t: '宗门里的差事不挂单，也不催人。你问谁，谁手头有活就分你一件；做完记贡献，做砸了也记着。', act: 'nod' }
  ];
  if (npcId === 'shoushan') {
    lines.push({ t: '我这儿是守山巡夜（8 时，贡献 12、道心 3）；夜里精神不足，会打盹误事——倒扣贡献，人情也折。', act: 'lookAt:gate' });
  } else if (npcId === 'jiaoxi') {
    lines.push({ t: '我这儿是演武陪练（3 时，贡献 9、道心 4；道心不到 20 先别来，心浮气躁出手失分寸，要挨训）。', act: 'lookAt:arena' });
  } else if (npcId === 'hanzhanglao') {
    lines.push({ t: '我这儿是抄录经文（4 时，贡献 6、道心 5）。坐得住就来；抄错一字，整页重来。', act: 'present:desk' });
  } else if (npcId === 'dizi') {
    lines.push({ t: '我这儿是扫登仙阶（3 时，贡献 6、银 2）。别嫌小；阶前干净了，执事才看得见你。', act: 'nod' });
  } else if (npcId === 'shenpo') {
    lines.push({ t: '我这儿是采药献公（4 时，贡献 7、道心 2）；采回来交执事堂，算你为宗门出力。', act: 'lookAt:player' });
  } else {
    lines.push({ t: '柳执事手边的差事：送信下山（5 时，贡献 8、银 15）、扫登仙阶（3 时，贡献 6、银 2）；守山弟子守夜（8 时，贡献 12、道心 3）；教习陪练（3 时，贡献 9、道心 4）；韩长老抄经（4 时，贡献 6、道心 5）；沈婆婆采药献公（4 时，贡献 7、道心 2）。', act: 'nod' });
  }
  lines.push({ t: '月例月初记在执事堂账上，找柳执事或韩长老领；差事做砸了要倒扣贡献、折人情——偷懒、失约，宗里都记着。', act: 'lookAt:player' });
  return maxLines(lines);
}
function villageChoresLines(state, npcId) {
  const map = {
    shibo: '我这儿是义仓送信（3 时，银 8 文、道心 2）；药庐、药圃、村塾也各缺人手。',
    aheng: '我这儿是药圃采药（3 时，银 10 文、道心 2）；沈婆婆的药庐也常缺人帮工。',
    xuxiansheng: '我这儿是村塾抄经（3 时，银 6 文、道心 5）；字不嫌丑，要一笔一画落到纸上。',
    shenpo: '我这儿是药庐帮工（2 时，银 8 文、道心 2）：晒药、翻药、灶上帮厨；入了外门，还可以采药献公（4 时，贡献 7、道心 2）。'
  };
  return maxLines([
    { t: '村中的差事不问出身，谁肯搭把手都成。做了有银两、有心里头的安稳，也有村人记你一份情。', act: 'nod' },
    { t: map[npcId] || '义仓、药庐、药圃、村塾，都缺人手；你问谁，谁手头有活就分你一件。', act: 'lookAt:player' },
    { t: '不挂单，也不催。你问了，愿意做就做；做完了，簿子上自然记着。', act: 'nod' }
  ]);
}
function sectNewsLines(state) {
  const s = state.identity.sect;
  const seats = `内门在册 ${innerSeatUsed(state)}/${state.seats.inner.cap}，空位 ${innerVacancy(state)} 席；首席 ${state.seats.chief.npc ? '谢长庚在任' : '空悬'}；内门长老 ${state.seats.elder.npc ? '秦长老在任' : '空悬'}。`;
  return maxLines([
    { t: '宗门近来还算安稳。山门、演武场、藏经阁，各有各的忙。', act: 'lookAt:valley' },
    { t: seats + '收徒季三年一开；论剑大比每年九月；秦长老每年十月十五闭关。', act: 'nod' },
    { t: s === 'elder' ? '你已在长老会里。往后看人，不能只看他站得多直，还要看他愿不愿意为宗门弯几次腰。' : '想往上走，就盯着空位和时候；空位不等人。', act: 'lookAt:player' }
  ]);
}

/**
 * 结算一个动态话题（可能改状态、推进时间、记见闻）。
 * 返回 { ok, lines:[{t,act}], ... }；main.js 负责把 lines 交给 dialogue 展示与存档。
 */
export function resolveTopic(state, npcId, key) {
  const id = normNpc(npcId);
  const k = String(key || '');
  const tell = (n, t, kind = 'path') => tellOnce(state, n, t, kind);
  if (k.startsWith('chore.')) {
    const choreId = k.slice(6);
    const c = CHORE_MAP[choreId];
    if (!c) return { ok: false, lines: [{ t: '……没有这桩差事。' }] };
    const res = doChore(state, choreId);
    return { ...res, lines: maxLines(res.lines || []) };
  }
  switch (k) {
    /* ---- 入宗 ---- */
    case 'sect.enter.cond': {
      tell('enter.cond', '打听到入宗条件：境界初玄三层、玄关二关、道心十五、未入魔，还要教习或韩长老在实战上画押；收徒季三月十五~廿九递帖。');
      discoverPath(state, 'sect.enter', '青崖宗');
      return { ok: true, lines: enterCondLines(state, id) };
    }
    case 'sect.enter.gap':
      discoverPath(state, 'sect.enter', '青崖宗');
      return { ok: true, lines: enterGapLines(state, id) };
    case 'sect.enter.when':
      tell('enter.when', '打听到：青崖宗收徒季三年一开（三月十五~廿九）；平时不正式录名，可找韩长老考校或教习考评。');
      return { ok: true, lines: enterWhenLines(state, id) };
    case 'sect.register': {
      const res = registerSect(state, { by: id === 'shoushan' ? 'shoushan' : 'liu' });
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.exam': {
      const res = claimExamResult(state, { by: id === 'shoushan' ? 'shoushan' : 'liu' });
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.exam.wait':
      return { ok: false, pending: true, lines: maxLines([
        { t: '名册刚封上去，还没放榜。明日再来。', act: 'present:desk' },
        { t: '名帖递了，就安心等一晚。明日这个时辰，榜就贴出来了。', act: 'nod' }
      ]) };
    /* ---- 晋升 ---- */
    case 'sect.inner.cond':
      tell('inner.cond', '打听到外门升内门的条件：初玄九层、道心五十、贡献一百、入魔<30，还要举荐与内门空位。');
      discoverPath(state, 'sect.inner', '青崖宗');
      return { ok: true, lines: innerCondLines(state, id) };
    case 'sect.inner.gap':
      discoverPath(state, 'sect.inner', '青崖宗');
      return { ok: true, lines: innerGapLines(state, id) };
    case 'sect.inner.recommend.liu': {
      const res = requestRecommend(state, 'liu');
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.inner.apply': {
      const res = applyInner(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.chief.cond':
      tell('chief.cond', '打听到内门升首席的条件：入玄三层、道心六十五、贡献二百六十、入魔<40；论剑大比夺魁，或首席空悬时长老会推举（韩长老交厚、顾长白熟络）。');
      discoverPath(state, 'sect.chief', '青崖宗');
      return { ok: true, lines: chiefCondLines(state, id) };
    case 'sect.chief.gap':
      discoverPath(state, 'sect.chief', '青崖宗');
      return { ok: true, lines: chiefGapLines(state, id) };
    case 'sect.chief.when':
      discoverPath(state, 'sect.chief', '青崖宗');
      return { ok: true, lines: chiefWhenLines(state) };
    case 'sect.chief.council': {
      const res = applyChiefByCouncil(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.elder.cond':
      tell('elder.cond', '打听到首席升长老的条件：入玄七层、道心八十、贡献五百、入魔<50；长老位空悬（十月十五~次年二月十四）且长老会三人认可。');
      discoverPath(state, 'sect.elder', '青崖宗');
      return { ok: true, lines: elderCondLines(state, id) };
    case 'sect.elder.gap':
      discoverPath(state, 'sect.elder', '青崖宗');
      return { ok: true, lines: elderGapLines(state, id) };
    case 'sect.elder.when':
      discoverPath(state, 'sect.elder', '青崖宗');
      return { ok: true, lines: elderWhenLines(state) };
    case 'sect.elder.apply': {
      const res = applyElder(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    /* ---- 宗门日常 ---- */
    case 'sect.chores':
      return { ok: true, lines: sectChoresLines(state, id) };
    case 'sect.stipend': {
      const res = claimStipend(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'sect.news':
      return { ok: true, lines: sectNewsLines(state) };
    /* ---- 韩长老考校 ---- */
    case 'han.exam': {
      if (hanExamPassed(state)) {
        const exam = state.flags.hanExam;
        return { ok: true, already: true, lines: maxLines([
          { t: `你的考校我批过字了（${dateShort(exam.day)}），不必再考。`, act: 'nod' },
          { t: isRecruitSeason(state.day) ? '收徒季正开着：到柳执事案前递帖，把我批的字一并带去。' : `收徒季到了就去柳执事案前递帖；${isRecruitSeason(state.day) ? '' : '眼下还没开山门，先把功夫攒着。'}`, act: 'lookAt:player' }
        ]) };
      }
      const res = askHanExam(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    /* ---- 演武教习 ---- */
    case 'jiao.practice':
      return { ok: true, lines: maxLines([
        { t: '演武场不教花架子。天不亮先跑阶，跑完站桩；上午拆招、对练，下午自己练，练到日头落山。', act: 'lookAt:arena' },
        { t: '木人桩不是拿来撒气的，是拿来量你剑路正不正的。剑路一歪，桩上就见分晓。', act: 'guardStance' },
        { t: state.identity.sect === 'none' ? '你要入宗，先约一场考校；我看看你的下盘和收势，够了就在名帖上画押。' : '你要争首席，九月初九到十五来报论剑大比；先过考校这一关。', act: 'lookAt:player' }
      ]) };
    case 'jiao.spar': {
      const res = askJiaoxiExam(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'jiao.spar.done':
      return { ok: true, already: true, lines: maxLines([
        { t: '你名帖上有我的押了。教习这一关，你过了。', act: 'nod' },
        { t: '入宗就等收徒季递帖；想争首席，九月初九到十五来报大比。', act: 'lookAt:player' }
      ]) };
    case 'jiao.dabi': {
      const res = registerDabi(state);
      return { ...res, lines: maxLines(res.lines) };
    }
    case 'jiao.dabi.wait':
      return { ok: true, pending: true, lines: maxLines([
        { t: '名已经报上了。九月十六放榜，回去把剑磨稳。', act: 'nod' },
        { t: '大比场上只看两样：下盘稳不稳，收势干不干净。', act: 'guardStance' }
      ]) };
    /* ---- 顾长白 ---- */
    case 'gu.sect': {
      const sect = state.identity.sect;
      if (sect === 'none') {
        return { ok: true, lines: maxLines([
          { t: '先入外门，再来问内门的事。山门看人，看的是肯不肯留下来。', act: 'lookAt:player' },
          { t: '青崖宗的路，一阶一阶走；阶前的落叶，也得有人扫。', act: 'lookAt:arena' }
        ]) };
      }
      if (sect === 'outer') {
        discoverPath(state, 'sect.inner', '顾长白');
        discoverPath(state, 'sect.chief', '顾长白');
        tell('gu.inner', '顾长白说：外门升内门要初玄九层、道心五十、贡献一百，还得有人举荐、内门有空位。');
        return { ok: true, lines: maxLines([
          { t: '外门升内门，剑不是唯一要看的。境界、心性、贡献，还有没有人在长老会前替你说话。', act: 'lookAt:player' },
          { t: '至于首席——那是拿剑说话的位置。论剑大比在每年九月初九到十五，九月十六放榜；或等四月初一谢长庚游历、首席空悬时请长老会推举。', act: 'lookAt:arena' },
          { t: '我这一票，不轻给。你先把剑练稳，把人做稳；到时候不用你开口。', act: 'guardStance' }
        ]) };
      }
      if (sect === 'inner') {
        discoverPath(state, 'sect.chief', '顾长白');
        discoverPath(state, 'sect.elder', '顾长白');
        tell('gu.chief', '顾长白说：想争首席，论剑大比夺魁，或首席空悬时得长老会推举；他这一票看你人情到不到「熟络」。');
        return { ok: true, lines: maxLines([
          { t: '首席有两条路：论剑大比夺魁，或首席空悬时得长老会推举。', act: 'nod' },
          { t: '大比在九月初九到十五报名，九月十六放榜。谢长庚在任也好、游历也好，场上见真章。', act: 'lookAt:arena' },
          { t: '我这一票，看你剑稳不稳，也看你这人值不值得我点头。人情到了「熟络」，我自会应。', act: 'lookAt:player' }
        ]) };
      }
      if (sect === 'chief') {
        discoverPath(state, 'sect.elder', '顾长白');
        tell('gu.elder', '顾长白说：首席升长老，要入玄七层、道心八十、贡献五百；每年十月十五秦长老闭关空位，长老会三人认可——他这一票要到「交厚」。');
        return { ok: true, lines: maxLines([
          { t: '长老会里，我这一票不会轻给。要看你的剑，也要看你拿不拿得住担子。', act: 'guardStance' },
          { t: '每年十月十五秦长老闭关，长老位空悬到次年二月十五。要推举，得韩长老、柳执事和我都点头。', act: 'lookAt:player' },
          { t: '你我之间，到了「交厚」这一步，再谈这一票。', act: 'nod' }
        ]) };
      }
      return { ok: true, lines: maxLines([
        { t: '你已入了长老会。往后看人，不能只看他站得多直，还要看他愿不愿意为宗门弯几次腰。', act: 'lookAt:player' },
        { t: '剑还在练么？到了这一步，剑是拿来护人的，不是拿来压人的。', act: 'guardStance' }
      ]) };
    }
    case 'gu.practice': {
      if (state.flags.guPracticeDay === state.day) {
        return { ok: true, already: true, lines: maxLines([
          { t: '今日已教过你一式。剑要自己练，贪多嚼不烂。', act: 'lookAt:player' },
          { t: '回去把起手收势做对三十下，比在这儿站一下午强。', act: 'guardStance' }
        ]) };
      }
      advanceTime(state, 120);
      state.flags.guPracticeDay = state.day;
      adjustRelation(state, 'gu', 5);
      addDaoHeart(state, 3);
      if (state.demon > 0) addDemon(state, -1);
      addNews(state, '向顾长白请教一式：静心练剑半日，道心 +3，人情近了些。', 'cultivate');
      return {
        ok: true,
        lines: maxLines([
          { t: '过来。先别出剑，站好——肩、肘、腕，是不是一条线？', act: 'guardStance' },
          { t: '线断了，力气再大也到不了剑尖。再走一遍，慢一点。', act: 'drawHalf' },
          { t: '嗯。今日就到这儿。记住这条线，比记住十招有用。', act: 'nod' }
        ])
      };
    }
    /* ---- 骆货郎 / 游方道人：山外门路（占位，只记路） ---- */
    case 'luo.town': {
      discoverPath(state, 'town.merchant', '骆货郎');
      discoverPath(state, 'town.medicine', '骆货郎');
      discoverPath(state, 'town.escort', '骆货郎');
      discoverPath(state, 'town.ferry', '骆货郎');
      tell('luo.town', '骆货郎说：临溪镇逢五成集——牙行周掌柜、回春药行沈大夫与阿芷、码头船帮何三与力夫石头，都是镇上的门路；威远镖局还在筹办，先记着。');
      return { ok: true, lines: maxLines([
        { t: '临溪镇？逢五成集，那日人挤人。长街上的杂货铺·牙行是周掌柜管着；回春药行的沈大夫带着药童阿芷看铺面；码头那边是何三的船帮，石头他们扛货。威远镖局还在筹办，镖旗还没竖起来。', act: 'lookAt:gate' },
        { t: '你想走哪条路，我都替你记着。镇子如今已经通了，顺着村南官道往东南走，过了石桥就是；到了镇上，先找对应的人问清楚。', act: 'nod' },
        { t: '路是走出来的，不是打听出来的。不过没打听过，脚往哪儿迈？', act: 'present:player' }
      ]) };
    }
    case 'daoren.outside': {
      discoverPath(state, 'wanderer', '游方道人');
      discoverPath(state, 'town.merchant', '游方道人');
      discoverPath(state, 'town.medicine', '游方道人');
      discoverPath(state, 'town.escort', '游方道人');
      discoverPath(state, 'town.ferry', '游方道人');
      tell('daoren.outside', '游方道人说：山外宗门不少，青崖宗只是其一；临溪镇有商会、药行、镖局、船帮；再远有云安郡城、四神域传闻——都还只是传闻。');
      return { ok: true, lines: maxLines([
        { t: '山外宗门不止青崖宗一处。有的比它大，有的比它小；有的香火旺，有的只剩半座破殿。贫道都路过，也都只是路过。', act: 'lookAt:gate' },
        { t: '临溪镇是近处最热闹的地方：牙行周掌柜、回春药行沈大夫、码头船帮何三——各吃各的饭，也各有各的规矩；威远镖局还在筹办，等旗子竖起来才算数。', act: 'nod' },
        { t: '再远些，云安郡城、四神域，都是传闻。传闻听听就好，别当路走。眼下先把脚下的栖云坞走明白。', act: 'lookAt:sky' },
        { t: '你若不想入山门，也可以做个散修。散修不是没规矩，是规矩自己扛。路我记下了，你什么时候想走，再问我。', act: 'lookAt:player' }
      ]) };
    }
    /* ---- 村中差事 / 宗门差事 ---- */
    case 'shibo.work':
      return { ok: true, lines: villageChoresLines(state, 'shibo') };
    case 'aheng.work': {
      discoverPath(state, 'town.medicine', '阿蘅');
      return { ok: true, lines: maxLines([
        ...villageChoresLines(state, 'aheng').slice(0, 2),
        { t: '对了，沈婆婆说临溪镇回春药行缺识药的人。镇子已经通了，我兴许去考一考——你要学医，到时候一起。', act: 'lookAt:gate' }
      ]) };
    }
    case 'xuxian.work': {
      discoverPath(state, 'town.merchant', '许先生');
      return { ok: true, lines: maxLines([
        ...villageChoresLines(state, 'xuxiansheng').slice(0, 2),
        { t: '临溪镇商会也缺识字会算账的人。周掌柜若见你字稳，兴许愿意给个账房的活。', act: 'lookAt:gate' }
      ]) };
    }
    case 'shenpo.work': {
      discoverPath(state, 'town.medicine', '沈婆婆');
      return { ok: true, lines: maxLines([
        ...villageChoresLines(state, 'shenpo').slice(0, 2),
        { t: '临溪镇的回春药行，是沈家本家开的，沈大夫坐堂，阿芷抓药。你要真肯学医，先在我这药庐把药材认全；镇子已经通了，我再替你写封信。', act: 'lookAt:player' }
      ]) };
    }
    case 'dizi.life': {
      const sect = state.identity.sect;
      if (sect === 'none') {
        return { ok: true, lines: maxLines([
          { t: '外门的日子……天不亮先扫阶、挑水，再上广场听训；上午听讲、抄经，午后轮值：守山、看药圃、去藏经阁晒书，各领各的差事。', act: 'lookAt:plaza' },
          { t: '执事说，差事不白做：贡献、月例都记在账上。外门升内门要看境界、道心、贡献，还得有人举荐、内门有空位。', act: 'nod' },
          { t: '您要真想进来，先去问执事收徒的条件。我入门两年，也就刚站稳。', act: 'lookAt:player' }
        ]) };
      }
      if (sect === 'outer') {
        return { ok: true, lines: maxLines([
          { t: '师兄别嫌差事小。扫阶、守山、送信、陪练、抄经，哪样都不出彩；可执事和教习，都是看这些小事记人的。', act: 'nod' },
          { t: '贡献攒到一百，境界到初玄九层，道心稳了，再有人替你说话，内门有空位，就能递名帖。', act: 'lookAt:player' },
          { t: '月例月初记在执事堂账上，记得去领；别像上回那位师兄，攒了三个月才想起来。', act: 'laugh' }
        ]) };
      }
      if (sect === 'inner') {
        return { ok: true, lines: maxLines([
          { t: '师兄已入内门，小弟还在外门扫阶……不过我不眼红。执事说，各人脚下有各人的路。', act: 'nod' },
          { t: '听说内门升首席要看论剑大比：九月初九到十五报名，九月十六放榜。也听说首席空悬时，长老会能推举。', act: 'lookAt:gate' },
          { t: '我连剑都还提不稳呢。师兄先往上走，回头提点提点我。', act: 'bowHands' }
        ]) };
      }
      return { ok: true, lines: maxLines([
        { t: '您现在是首席/长老了……我站在您跟前，还跟刚上山那会儿一样，手都不知道往哪儿放。', act: 'bowHands' },
        { t: '不过执事说，位置越高，越要看底下的人。您要是看见山门阶上有落叶，喊我一声就成。', act: 'nod' }
      ]) };
    }
    case 'dizi.chores':
      return { ok: true, lines: maxLines([
        { t: '外门的差事：扫登仙阶（我这儿，3 时，贡献 6）、送信下山（柳执事，5 时，贡献 8）、守山巡夜（守山师兄，8 时，贡献 12）、演武陪练（教习，3 时，贡献 9）、抄录经文（韩长老，4 时，贡献 6）、采药献公（沈婆婆，4 时，贡献 7）。', act: 'nod' },
        { t: '还有村中的：义仓送信、药圃采药、村塾抄经、药庐帮工。没入宗也能做，只是不算宗门贡献。', act: 'lookAt:valley' },
        { t: '差事不挂单，问了就做，做了就记；做砸了要倒扣。您别嫌我啰嗦，都是执事教的。', act: 'bowHands' }
      ]) };
    /* ---- 临溪镇 6 位镇民（M57）：只讲见闻/门路/人情，不推进时间、不发银两物品、不接取任务 ---- */
    /* 周掌柜：牙行行情/货路/云安商会/逢五成集 */
    case 'linxi.zhou.market':
      tell('linxi.zhou.market', '周掌柜说：临溪镇逢五成集，牙行管着摊位与抽成；盐、铁、药、布、山货是走量的货，逢五前后最忙。', 'info');
      discoverPath(state, 'town.merchant', '周掌柜');
      return { ok: true, lines: maxLines([
        { t: '逢五成集，是这条街最挣钱的日子。天不亮摊子就支起来，卖布的、卖鱼的、卖山货的，从镇口一路摆到码头。人一多，秤就得端得更平。', act: 'lookAt:73.2,48' },
        { t: '你要问什么好卖：盐、铁、药、布，四样走得最快；再就是逢五那几天，吃食和草鞋也好出手。可这四样，也最容易被税卡和行会拿捏。', act: 'think' },
        { t: '摊位归牙行划，抽成按成色和地段走。头一回来的，我劝你先支个小摊试试水，别一上来就把本钱全压在货上。', act: 'nod' },
        { t: '行情一天一个样。你隔几天来问我一声，我照实说；信不信、做不做，你自己掂量。', act: 'lookAt:player' }
      ]) };
    case 'linxi.zhou.route':
      tell('linxi.zhou.route', '周掌柜说：临溪镇的货走两路——水路靠何三的船，便宜但慢；官道快，但税卡多。云安商会定着上游的行市与抽成。', 'path');
      discoverPath(state, 'town.merchant', '周掌柜');
      discoverPath(state, 'town.ferry', '周掌柜');
      return { ok: true, lines: maxLines([
        { t: '云安商会手伸得长：上游几个大镇的行市、抽成、货价，都是他们先定个框。咱们临溪镇小，只能在框里腾挪。', act: 'lookAt:73.2,48' },
        { t: '货从云安来，走水路省税，可得看何三的船期和天；走官道快，一路税卡剥一层皮，到了镇上价钱就压不下来。', act: 'present:48,33' },
        { t: '我跟商会的人打过多年交道：他们讲规矩，也讲利。你要跟他们做买卖，账目一定要清，嘴上答应的，纸上也得有。', act: 'nod' },
        { t: '镇上的货栈、码头、船，都在这条线上。你要真想走货路，先去码头认认人，再回来跟我算本钱。', act: 'lookAt:player' }
      ]) };
    case 'linxi.zhou.help':
      tell('linxi.zhou.help', '周掌柜说：牙行缺识字的账房、信得过的跑腿；逢五成集还缺看摊的人手。', 'info');
      return { ok: true, lines: maxLines([
        { t: '缺人？缺的是信得过的人。账房要识字、会打算盘，还得嘴严；跑腿要腿勤、眼活，知道哪家货栈什么脾性。', act: 'think' },
        { t: '逢五成集那几天，摊子多、货多、人多，我这儿恨不得一个人掰成三个用。你要来搭把手，管饭，给几个辛苦钱。', act: 'lookAt:73.2,48' },
        { t: '我这人看人，先看三样：手干不干净、账算不算得清、答应的事办不办得到。三样都有了，别的都好说。', act: 'nod' },
        { t: '不急着应承。你先在镇上走走，看看这行当的辛苦，再想自己要不要吃这碗饭。', act: 'lookAt:player' }
      ]) };

    /* 阿绣：花市/镇口消息/阿芷好友 */
    case 'linxi.axiu.flower':
      tell('linxi.axiu.flower', '阿绣说：她的花摊在长街花摊后，时令花逢五成集最好卖；牙行周掌柜管着摊位与抽成。', 'info');
      discoverPath(state, 'town.merchant', '阿绣');
      discoverPath(state, 'town.medicine', '阿绣');
      return { ok: true, lines: maxLines([
        { t: '花市看时令：春有桃杏、夏有石榴栀子、秋有菊、冬有腊梅水仙。赶对了时令，一把花能顶平时两把的价。', act: 'present:49.5,46.6' },
        { t: '逢五成集，花摊前最挤。办喜事的来挑红，走亲戚的来拣鲜，还有青崖宗下山采买的人，偶尔也捎一束回去。', act: 'laugh' },
        { t: '摊位钱按月交给周掌柜的牙行。他是生意人，账算得精，可只要你的花好、人不赖，他也不会为难你。', act: 'lookAt:75,54' },
        { t: '你要送人，我替你挑；你要自己插瓶，我告诉你哪枝开得久。买不买不要紧，别把花苞捏坏了。', act: 'nod' }
      ]) };
    case 'linxi.axiu.tidings':
      tell('linxi.axiu.tidings', '阿绣说：镇口牌坊下消息最杂——过路客商、青崖宗采买、镖局动向、谁家婚丧，都从这儿过。', 'info');
      return { ok: true, lines: maxLines([
        { t: '镇口牌坊底下，什么都听得见。过路客商歇脚、赶集的人等伴、镖局的人问路，站一会儿就有一耳朵。', act: 'lookAt:36,42' },
        { t: '近来官道上税卡紧了，客商都改走水路。何三的船这几日忙得很，码头上货担一担接一担。', act: 'lookAt:48,37' },
        { t: '青崖宗每月都有人下山采买，来的多半是外门弟子，说话客气，就是不肯多留。', act: 'shrug' },
        { t: '有些话我只听不说。谁家有事、谁跟谁红了脸，传来传去就变味了；真要紧的，我宁可烂在肚子里。', act: 'nod' }
      ]) };
    case 'linxi.axiu.azhi':
      tell('linxi.axiu.azhi', '阿绣说：阿芷在回春药行当药童，天不亮采药、白天晒药抓药；沈大夫坐堂，待她严，也护着她。', 'info');
      discoverPath(state, 'town.medicine', '阿绣');
      return { ok: true, lines: maxLines([
        { t: '阿芷是我从小玩到大的伴儿。她在回春药行当药童，沈大夫坐堂，她抓药、晒药，还得天不亮去采药。', act: 'lookAt:65,55' },
        { t: '她嘴上嫌沈大夫凶，心里敬着。沈大夫也护着她，谁要是在药行里对阿芷说重话，他脸一沉，那人就不敢作声了。', act: 'nod' },
        { t: '药行里缺不缺人手，你得问沈大夫。不过阿芷一个人是真忙，逢五前后，药行里的药匾摆得连下脚的地方都没有。', act: 'lookAt:65,55' },
        { t: '你要去药行，替我看她一眼，让她别只顾着翻药忘了吃饭。', act: 'lookAt:player' }
      ]) };

    /* 沈大夫：药行/伤病/药材缺口 */
    case 'linxi.shen.herb':
      tell('linxi.shen.herb', '沈大夫说：回春药行眼下缺续断续骨、荆芥防风、止血散几味；上游来货不畅，药行也只能省着用。', 'path');
      discoverPath(state, 'town.medicine', '沈大夫');
      discoverPath(state, 'town.merchant', '沈大夫');
      return { ok: true, lines: maxLines([
        { t: '药行是沈家本家的铺面，我坐堂，阿芷抓药。铺子不大，可镇上、码头、镖局，有个头疼脑热都往这儿来。', act: 'present:65,55' },
        { t: '眼下最紧的是三样：治跌打的续断续骨、发散风寒的荆芥防风、还有金疮止血的散。上游来货不畅，我只能省着配。', act: 'think' },
        { t: '药材从云安那边过来，走水路便宜，可何三的船期不定；走官道快，税卡一压，药价就跟着涨。周掌柜的牙行有时也帮我匀货。', act: 'lookAt:48,37' },
        { t: '你要真有心学医，先别问方子。去药柜前认药，去晒匾边翻药；认上些日子，再来说别的。', act: 'lookAt:player' }
      ]) };
    case 'linxi.shen.hurt':
      tell('linxi.shen.hurt', '沈大夫说：码头力夫多伤腰闪筋，镖局趟子手跌打药备得多，青崖宗弟子练剑偶有拉伤，都来药行讨膏药。', 'info');
      discoverPath(state, 'town.medicine', '沈大夫');
      return { ok: true, lines: maxLines([
        { t: '镇上最常见的伤，不在刀剑上，在力气上。码头上扛货的，十个里有八个腰不好；石头那孩子，就是逞强硬扛落下的旧伤。', act: 'lookAt:55.5,40.2' },
        { t: '何三船上的人，风里雨里，膝盖和肩背都有毛病。我劝他们歇，他们嘴上应着，转头又去撑篙。', act: 'lookAt:48,37' },
        { t: '镖局那边练硬功，跌打药备得多；青崖宗下山采买的弟子，偶尔练剑拉伤了，也来我这儿讨副膏药。', act: 'lookAt:73.2,51.6' },
        { t: '治伤，药只占一半。伤了肯歇、肯听劝，才养得回来。你到了码头上，也替我劝他们一句。', act: 'nod' }
      ]) };
    case 'linxi.shen.study':
      tell('linxi.shen.study', '沈大夫说：学医先从识药、晒药、称药这些手边活做起；有心先跟阿芷搭手，做上些日子再谈收徒。', 'info');
      discoverPath(state, 'town.medicine', '沈大夫');
      return { ok: true, lines: maxLines([
        { t: '想学医，先学着认药。药柜里那几十味药，闻得出、摸得出、掂得出，才算入了门。', act: 'lookAt:65,55' },
        { t: '然后学晒药、翻药、称药。这些活看着粗，做久了，手上就有了分寸；分寸有了，才配谈方子。', act: 'nod' },
        { t: '我这儿不收空口说白话的徒弟。你要真有心，先从阿芷手边的活计帮起；做上些日子，我再看你稳不稳。', act: 'bowHands' },
        { t: '我这一支在临溪镇，沈家药庐在栖云坞。你若先在药庐跟沈婆婆、阿蘅认过药，底子会更稳当些。路怎么走，你自己挑。', act: 'lookAt:player' }
      ]) };

    /* 阿芷：采药/镇里孩子/阿绣 */
    case 'linxi.azhi.pick':
      tell('linxi.azhi.pick', '阿芷说：采药要去溪边、坡上，赶露水未干；药行的药匾要按时翻晒；眼下药行缺采药的人手。', 'info');
      discoverPath(state, 'town.medicine', '阿芷');
      return { ok: true, lines: maxLines([
        { t: '我天不亮就往溪边、坡上跑。车前草长在路边，益母草爱潮湿，薄荷得趁露水没干掐，金银花开在坡阳面。', act: 'lookAt:48,37' },
        { t: '采回来的药要摊在竹匾里晒，厚薄分匀，翻的时辰看日头。晒过了就脆，晒不够又返潮；沈大夫说，药坏了比没采还糟。', act: 'present:65,55' },
        { t: '药行这阵子缺药，当归、黄芪、防风都不够用。我两只手采不了多少，又不敢往深山里跑，沈大夫不许。', act: 'sigh' },
        { t: '你要是有空，逢五前后来帮我认认药、搭把手，我教你认几样常见的。别乱尝，认错了要出事的。', act: 'nod' }
      ]) };
    case 'linxi.azhi.kids':
      tell('linxi.azhi.kids', '阿芷说：镇里的半大孩子最认得坡上巷里的路；她常用几块糖换他们帮忙认药、传个话。', 'info');
      return { ok: true, lines: maxLines([
        { t: '镇里那些半大孩子，街口、码头、坡上，哪儿都钻。哪条巷子通哪儿、哪个坡上长什么草，他们比大人还熟。', act: 'lookAt:36,42' },
        { t: '我拿几块糖换他们帮忙认药：谁找到一丛薄荷，谁来报我。沈大夫说不许尝，他们就只认、只闻。', act: 'laugh' },
        { t: '他们最爱往码头跑，看船、看鱼篓，有时还帮石头他们递个绳头。大人们看见骂两句，又舍不得真打。', act: 'lookAt:48,37' },
        { t: '有回一个小丫头在坡上摔了，是阿绣姐先看见的，还是孩子们跑来报的信。镇上孩子多，消息也快。', act: 'nod' }
      ]) };
    case 'linxi.azhi.axiu':
      tell('linxi.azhi.axiu', '阿芷说：阿绣是她最亲的人，在长街花摊卖花；逢五赶集她常去帮阿绣递花收钱。', 'info');
      discoverPath(state, 'town.merchant', '阿芷');
      discoverPath(state, 'town.medicine', '阿芷');
      return { ok: true, lines: maxLines([
        { t: '阿绣姐就在前头花摊。我们从小一起长大，她胆子比我大，嘴也不饶人，可心最软。', act: 'lookAt:49.5,46.6' },
        { t: '她总说我瘦，隔三差五往药行送吃的。我采着好花，也给她留两枝，插在摊子上好看。', act: 'laugh' },
        { t: '逢五赶集，她一个人看摊忙不过来，我去帮她递花、收钱。她的花摊归周掌柜的牙行管，摊位钱按月交。', act: 'lookAt:75,54' },
        { t: '你要买花，去找她，她准给你挑最新鲜的；你要买药，还是来药行找我。我们俩这算不算把长街两头都占上了？', act: 'nod' }
      ]) };

    /* 何三：溪上航路/码头/船 */
    case 'linxi.he.route':
      tell('linxi.he.route', '何三说：临溪的水路往西通上游村子、往东汇入云安水网；水路上货省钱但慢，夜里不走回水弯。', 'path');
      discoverPath(state, 'town.ferry', '何三');
      discoverPath(state, 'town.merchant', '何三');
      return { ok: true, lines: maxLines([
        { t: '这条溪往西通上游几个村子，往东汇进云安那边水网。水路上货比官道省税，可慢；遇上闸口浅滩，还得看天。', act: 'present:48,33' },
        { t: '再往东有处回水弯，夜里不能走。外乡人图近，常在那边搁浅。我撑了这些年只守一条：天黑不从那儿过。', act: 'lookAt:48,33' },
        { t: '周掌柜有货走水路，常来问我船期。我只管把货平安送到；他算盘打得响，可到了水上，得听我的。', act: 'nod' },
        { t: '远门如今还没开，我就在溪上摆渡、看船。你要问云安那边的航路，我讲得清；真要搭船走远，眼下还不行。', act: 'guardStance' }
      ]) };
    case 'linxi.he.dock':
      tell('linxi.he.dock', '何三说：临溪码头先来后到、货先卸后装、夜里挂灯；石头等力夫扛货一趟几文钱，码头上都有数。', 'info');
      discoverPath(state, 'town.ferry', '何三');
      return { ok: true, lines: maxLines([
        { t: '码头就这几条乌篷船，靠岸有先来后到。货先卸后装，不抢道、不压缆；夜里船头挂灯，防着别人撞上来。', act: 'lookAt:48,36.5' },
        { t: '石头他们扛货，一趟几文钱，码头上都有数。谁使坏压价，我第一个不答应——坏了规矩，往后就没人来了。', act: 'lookAt:55.5,40.2' },
        { t: '周掌柜牙行进货、药行的药材、客栈的米面、茶楼的炭，都从这儿上岸。谁的船到，就卸谁的货。', act: 'nod' },
        { t: '船帮不欺生，也不留闲人。想搭船，先问清去哪儿、带什么；能走的，我带你一程。', act: 'lookAt:player' }
      ]) };
    case 'linxi.he.help':
      tell('linxi.he.help', '何三说：撑船先看水性、再看心稳；他年纪大了，想找个肯学肯熬的后生搭把手。', 'info');
      discoverPath(state, 'town.ferry', '何三');
      return { ok: true, lines: maxLines([
        { t: '撑船第一看水性，第二看心稳。水性不好可以练；心上浮，一遇浪就慌，慌了就出事。', act: 'lookAt:48,33' },
        { t: '我年纪上来了，夜里看船有时真犯困。想找个肯学、肯熬的年轻后生搭把手，可这活计苦，来问的多，留下的少。', act: 'sigh' },
        { t: '你要真想试，先别上船。站岸边看水、看风向、看船怎么靠岸；站上几天不嫌闷，再来跟我说。', act: 'nod' },
        { t: '船帮的规矩我教，水上的本事我教；能不能吃这碗饭，还得看你自己肯不肯把脚站稳。', act: 'guardStance' }
      ]) };

    /* 石头：搬货/活计/码头 */
    case 'linxi.shi.work':
      tell('linxi.shi.work', '石头说：码头活计看船期，逢五前后最忙；一担是一担的价，力气换饭吃。', 'info');
      discoverPath(state, 'town.ferry', '石头');
      return { ok: true, lines: maxLines([
        { t: '活计不固定。船来了就卸，牙行进货就搬，逢五赶集前后最忙，一车一车往街上运。闲时就蹲在货担旁等下一趟。', act: 'present:50.5,38.8' },
        { t: '力气换饭吃，一担是一担的价。码头上都有数，谁也不会多给，我也不多要。', act: 'nod' },
        { t: '你要找零活，逢五前后来码头问问。扛不动的别硬扛；闪了腰，歇的是自己，家里也跟着着急。', act: 'lookAt:65,55' },
        { t: '我这腰上有旧伤，重货都得招呼人搭把手。钱是挣不完的，人得先站得住。', act: 'bowHands' }
      ]) };
    case 'linxi.shi.goods':
      tell('linxi.shi.goods', '石头说：码头的货多半是周掌柜牙行进的和何三的船运的；药行的药材、客栈的米面、茶楼的炭也从这儿过。', 'path');
      discoverPath(state, 'town.merchant', '石头');
      discoverPath(state, 'town.ferry', '石头');
      return { ok: true, lines: maxLines([
        { t: '码头上的货，多半是周掌柜牙行进的，还有药行的药材、客栈的米面、茶楼的炭。谁的船到，就卸谁的货。', act: 'lookAt:75,54' },
        { t: '周掌柜结账爽快，就是价压得紧；何三叔的船稳，从不误期。跟他们打交道久了，谁什么脾性，心里都有数。', act: 'lookAt:48,36.5' },
        { t: '要问货路、行情，你得去牙行找周掌柜；要问船期、水路，去问何三叔。我就是个扛货的，只知道哪一担沉、哪一担轻。', act: 'laugh' },
        { t: '你要真想做活，先来码头看两天。别嫌脏、别嫌累，主家看你稳当，才肯把货交到你肩上。', act: 'nod' }
      ]) };
    case 'linxi.shi.rules':
      tell('linxi.shi.rules', '石头说：扛货要腰腿一起使、起担先蹲稳；肩垫麻绳最要紧；腰伤是早年逞强闪的，沈大夫给贴过膏药。', 'info');
      discoverPath(state, 'town.medicine', '石头');
      return { ok: true, lines: maxLines([
        { t: '扛货讲的是腰腿一起使，不能光靠腰。起担先蹲稳，担上肩了再起身，走起来步子要匀。', act: 'bowHands' },
        { t: '一张肩垫、一根麻绳，比什么都要紧。绳子勒进肉里，走不了几步就磨破了。', act: 'lookAt:50.5,38.8' },
        { t: '我腰上的旧伤，是早年逞强闪的。沈大夫给我贴过膏药，骂了我一顿，让我别硬撑。从那以后，重货我都招呼人搭把手。', act: 'lookAt:65,55' },
        { t: '码头上的活，靠的是一副好身板，也靠一帮肯搭手的人。你力气小不要紧，肯递绳、肯让道，就是懂规矩。', act: 'nod' }
      ]) };
    default:
      return { ok: false, lines: maxLines([{ t: '……这话，我没听明白。' }]) };
  }
}

/* ------------------------------ 人物卷视图（纯数据；hud.js 渲染） ------------------------------ */
export function buildChoresView(state) {
  const sect = state.identity.sect;
  const rank = IDENTITY[sect].rank;
  const ask = [];
  ask.push({ npcId: 'shibo', name: '石伯', role: '义仓', hint: '义仓送信：耗 3 时，银 8 文、道心 2、石伯人情', available: true });
  ask.push({ npcId: 'aheng', name: '阿蘅', role: '药圃', hint: '药圃采药：耗 3 时，银 10 文、道心 2、阿蘅人情', available: true });
  ask.push({ npcId: 'xuxiansheng', name: '许先生', role: '村塾', hint: '村塾抄经：耗 3 时，银 6 文、道心 5、许先生人情', available: true });
  if (rank >= 1) {
    ask.push({ npcId: 'shenpo', name: '沈婆婆', role: '药庐', hint: '采药献公：耗 4 时，贡献 7、道心 2、沈婆婆人情', available: true });
    ask.push({ npcId: 'liu', name: '柳照野', role: '执事堂', hint: '送信下山：耗 5 时，贡献 8、银 15、柳照野人情', available: true });
    ask.push({ npcId: 'dizi', name: '青崖宗弟子', role: '演武场', hint: '扫登仙阶：耗 3 时，贡献 6、银 2、同门人情', available: true });
    ask.push({ npcId: 'shoushan', name: '守山弟子', role: '山门', hint: '守山巡夜：耗 8 时，贡献 12、道心 3；道心不足易打盹倒扣', available: true });
    ask.push({ npcId: 'jiaoxi', name: '演武教习', role: '演武场', hint: '演武陪练：耗 3 时，贡献 9、道心 4；需道心 20，心浮易失手', available: state.daoHeart >= 20 });
    ask.push({ npcId: 'hanzhanglao', name: '韩长老', role: '外门正殿', hint: '抄录经文：耗 4 时，贡献 6、道心 5、韩长老人情', available: true });
  } else {
    ask.push({ npcId: 'shenpo', name: '沈婆婆', role: '药庐', hint: '药庐帮工：耗 2 时，银 8 文、道心 2、沈婆婆人情', available: true });
  }
  const recent = state.choreLog.slice().reverse().slice(0, 4).map((x) => ({
    day: x.day, dayLabel: dateShort(x.day), name: x.name, outcome: x.outcome,
    text: x.outcome === 'failed'
      ? `${x.name} · 没做成（贡献 ${x.contribution || 0}）`
      : `${x.name} · 成了${x.contribution ? `（贡献 +${x.contribution}）` : ''}${x.silver ? `${x.contribution ? '、' : '（'}银 +${x.silver}${x.contribution ? '' : '）'}` : ''}`
  }));
  return {
    note: rank < 1
      ? '村中差事不问出身；宗门差事要入了外门才轮得到。差事都是当面问、当面做，不挂单，也不催你。'
      : '差事都是当面问、当面做，做完就记下；不挂单，也不催你。做砸了会倒扣贡献、折人情。',
    ask, recent
  };
}
export function buildPeopleView(state) {
  return PEOPLE.map((p) => {
    const v = relationOf(state, p.id);
    const tier = relationTier(v);
    return {
      id: p.id, name: p.name, role: p.role,
      tierKey: tier.key, tier: tier.label,
      met: !!state.met[p.id],
      address: addressOf(p.id, state),
      note: state.met[p.id] ? p.note : (p.unmetNote || '还没打过照面；山门、村里走走，总能遇上。'),
      // M57：临溪镇 6 人另带身份/立场/门路/去处（旧 14 人无这些字段时给空值，HUD 忽略）
      where: p.where || '', stance: p.stance || '', knows: p.knows || '',
      needs: p.needs || '', when: p.when || '', links: p.links || '',
      paths: p.paths || []
    };
  });
}
export function buildPersonaView(state, opts = {}) {
  const dev = !!opts.dev;
  const items = Object.entries(state.items || {}).filter(([, n]) => n > 0).map(([k, n]) => `${k}×${n}`);
  const tag = seasonTag(state);
  return {
    name: state.name || '青崖客',
    title: titleFor(state),
    identityLong: identityLong(state),
    realm: realmName(state),
    realmIdx: state.realm.realmIdx,
    layer: state.realm.layer,
    xuanQi: state.realm.xuanQi,
    xuanQiMax: XUANQI_PER_LAYER,
    xuanGuan: xuanGuanLabel(state),
    xuanGuanValue: state.xuanGuan,
    daoHeart: daoHeartLabel(state),
    daoHeartValue: state.daoHeart,
    demon: demonState(state),
    demonValue: state.demon,
    silver: state.silver,
    contribution: state.contribution,
    dateLabel: dateLabel(state),
    seasonTag: tag,
    items,
    paths: allPathViews(state),
    chores: buildChoresView(state),
    people: buildPeopleView(state),
    places: LINXI_PLACES,
    news: newsView(state, 5),
    dev: {
      enabled: dev,
      actions: dev ? [
        { key: 'day', label: '+1 天' },
        { key: 'meditate', label: '闭关 1 月' },
        { key: 'contribution', label: '贡献 +20' },
        { key: 'daoHeart', label: '道心 +10' },
        { key: 'relations', label: '众人情 +10' },
        { key: 'season', label: '跳到收徒季' }
      ] : []
    }
  };
}

/** 搭过话就记下「见过」；人物卷据此决定是否展开备注（不改人情） */
export function markMet(state, npcId) {
  const id = normNpc(npcId);
  if (!id || !state || !state.met) return false;
  if (state.met[id]) return false;
  state.met[id] = true;
  return true;
}

/* ------------------------------ 调试（仅 ?debug=1 / ?paths=dev 显示） ------------------------------ */
export function devAction(state, key) {
  switch (key) {
    case 'day': waitDays(state, 1); addNews(state, '【调试】时间 +1 日。', 'dev'); return { ok: true, lines: [{ t: '【调试】时间 +1 日。' }] };
    case 'meditate': { const r = meditate(state, 30); addNews(state, '【调试】闭关 1 月。', 'dev'); return { ok: true, result: r, lines: [{ t: `【调试】闭关 1 月：玄气 +${r.gain}，修为至 ${realmName(state)}。` }] }; }
    case 'contribution': state.contribution += 20; addNews(state, '【调试】贡献 +20。', 'dev'); return { ok: true, lines: [{ t: '【调试】贡献 +20。' }] };
    case 'daoHeart': addDaoHeart(state, 10); addNews(state, '【调试】道心 +10。', 'dev'); return { ok: true, lines: [{ t: '【调试】道心 +10。' }] };
    case 'relations': {
      for (const id of ['liu', 'hanzhanglao', 'gu', 'jiaoxi', 'shoushan', 'dizi', 'shibo', 'aheng', 'shenpo', 'xuxiansheng', 'luo', 'daoren', 'wenren', 'ahe', 'zhouzhanggui', 'axiu', 'shendafu', 'azhi', 'hesan', 'shitou']) adjustRelation(state, id, 10);
      addNews(state, '【调试】众人情 +10。', 'dev'); return { ok: true, lines: [{ t: '【调试】众人情 +10。' }] };
    }
    case 'season': {
      const n = nextRecruitSeason(state.day);
      if (isRecruitSeason(state.day)) { addNews(state, '【调试】已是收徒季。', 'dev'); return { ok: true, lines: [{ t: '【调试】眼下已是收徒季。' }] }; }
      advanceTime(state, n.daysUntil * MINUTES_PER_DAY + 8 * 60 - (state.hour * 60 + state.minute));
      addNews(state, '【调试】时间拨到收徒季。', 'dev');
      return { ok: true, lines: [{ t: `【调试】时间拨到 ${dateShort(state.day)}。` }] };
    }
    default: return { ok: false, lines: [{ t: '【调试】未知操作。' }] };
  }
}

/* ------------------------------ 便捷导出（供 main.js / 测试） ------------------------------ */
export const Paths = {
  SAVE_KEY, VERSION, REALMS, IDENTITY, PEOPLE, LINXI_IDS, LINXI_PLACES, PATHS, CHORES, CHORE_MAP, STIPEND,
  createInitialState, normalizeState, serializeState, deserializeState, saveState, loadState, loadOrCreate, clearSave,
  yearOf, monthOf, dayOfMonth, dayOfYear, dayFromYMD, dateLabel, dateShort, seasonTag, shichenOf,
  isRecruitSeason, nextRecruitSeason, isRecruitYear, dabiInfo, isDabiRegister, chiefVacancyInfo, elderVacancyInfo,
  advanceTime, waitDays, meditate, doChore, claimStipend, choreAvailable, choresForNpc,
  meditatePerDay, meditatePerSecond,
  registerSect, claimExamResult, examPending, requestRecommend, applyInner, registerDabi, applyChiefByCouncil, applyElder, askJiaoxiExam, askHanExam,
  realmName, realmLabelOf, realmIndex, xuanGuanLabel, daoHeartLabel, demonState, relationTier, relationLabel, adjustRelation,
  titleFor, addressOf, identityLong,
  enterRows, enterBaseRows, innerRows, innerBaseRows, chiefRows, chiefBaseRows, elderRows, elderBaseRows,
  pathView, allPathViews, pathStatus, pathNext, buildPersonaView, buildChoresView, buildPeopleView,
  planTopics, resolveTopic, devAction, discoverPath, addNews, newsView, markMet,
  innerVacancy, chiefVacancy, elderVacancy, innerSeatUsed, canRegisterNow, recommendValid, innerReady, chiefReady, elderReady,
  hasExamCredential, relationOf, relationAtLeast, addDaoHeart, addDemon, addXuanQi, rand
};

export default Paths;
