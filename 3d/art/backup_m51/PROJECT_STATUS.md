# 青崖问道 · 项目状态（供新会话/新模型接手）


================================================================
 传灯 · 交接总纲（写给下一位传承人）
 由「DeepSeek」一脉整理，2026-12-21。读完这份再动手。
================================================================

## 一句话
单文件离线 2.5D 等距修仙沙盒 `qingya.html`（内联 style + 单 script，约 62 万字节）。
地图骨架固定、随 seed 生成地物；随机的是「这一世」（18 种出身 + 山川草木分布）。
无主线，玩家自由：开店 / 立宗 / 归隐 / 采药 / 拾取 / 交手。
时间 1 现实秒 = 1 游戏秒（1:1）；睡觉 / 闭关可渐加速；离线按比例（1:1~现实1h=游戏1时辰）。

## 文件与路径
- 工作副本：/data/user/0/com.deepseek.harness/files/DeepSeek/qingya/qingya.html
- 部署目标：/sdcard/Download/青崖问道.html（每次里程碑 cp 过去并核对 sha256）
- 语法检查：提取 <script> 到 qingya/qy_check.js，node --check
- Node：/data/user/0/com.deepseek.harness/files/payload/runtime/bin/node
- 状态文档：本文件 PROJECT_STATUS.md（里程碑全记录在下方）
- 备份：qingya.backup-m{0,2,3,4,4b,4c,5a,5b,5c,5d,5e,7a}.html（m2 是已否掉的随机地图版，勿复用）

## 模块结构（window.QY 命名空间）
Birth（出身推导）/ World(+World.Art) / Actors / Combat / UI / Sound / Hearth（存读档·日程·离线）。
跨模块常量放 QY（如 QY.BASE_PRICE）。主 IIFE 暴露 App（=window.__qingya），关键入口：
App.enterWorld / computePrompt / computePromptCandidates / cyclePrompt / beginSleep /
wakeSleep / openShopPanel / openRumors / openEstate / openSleepMenu / openOfflineMenu。

## 关键数值
- 地图：TW=64 TH=32 EL=24 N=30；ARENA{13.2,7.4,r2.88}、HOME{8.8,16.6}、PLOTS 四块（shopA/shopB/sect/farm）
- 时间：DAY_MIN=1440、YEAR_DAYS=360、START_ABS_MIN；常态 TIME_BASE=1/60（1现实秒=1游戏秒）
- 睡眠体感恒定：sleepRealSec(min)=8+8*log2(min/60)
- 离线比例：OFFLINE_STEPS=[1,2]、OFFLINE_MAX=2（现实1小时=游戏1时辰），默认1，存 App.flags.offlineMult
- 价格：QY.BASE_PRICE={ninglu:4,jinchuang:8,huiqi:10,ganliang:2,canpian:15}，进货×1.1、卖×0.5
- 玩家落地半径 PLAYER_R=0.24（读档/建筑/移动统一口径）

## 里程碑速览（详见下方各节）
- M5.1 修4个玩家bug：卡脚打转（tryMove 0.2→0.24 + 兜底 unstick）、置地卡死（buildPlots后挪人）、产业建模、走近产业不响应
- M5.2 铺面经营（定价/进货/上架/日结/离线结算）
- M6 时间系统（1:1 + 渐加速睡眠/闭关 + 离线比例）
- M7 世界随seed变（worldSeedOf，Math.imul 32位）、全图树石可清、交手先礼/偷袭、离线上限2
- M7.1 界面PC化（交互提示右下角、操作按钮按需出现、isTouch=pointer:coarse && !hover:hover）
- M7.2 多候选交互（鸣潮式：滚轮/PageUp·Down选、E交互、按身份记住选中）
- M7.3 Tavily MCP + 次级交互（拾取loot/翻找·撬锁chest）+ 江湖传闻（9条jianghu-*事件+传闻菜单）
- M7.4 偷袭重做 + 血条透明

## M7.4 改动（最后一轮，已部署未真机验证）
1. 偷袭不再有固定开战前摇：改成「对手反应时间」模型 ambushReaction(npc,life)=由战斗经验(NPC_BASE[id].exp 0.15~0.9)+是否持兵+是否正对敌+你的气运+昼夜决定，夹在0.12~0.65秒；intro 1.55s→0.08s（偷袭）即打。
2. 被偷袭者本能反应：_updateAI 里 ambushT 期间被击中更快褪惊慌（经验越高越快），有兵在手35%概率下意识格挡。
3. 空手也能出手：去掉 armed 门槛；openFightChoice 文案按 armed/对方持兵/反应时间动态显示。
4. 血条更透明：#playerBars/#combatTop 背景不透明度 0.84→0.62/0.55，阴影减淡。

## 待办（未做）
- 江湖传闻目前只种叙事种子，未接成支线任务（下一步可做「断崖剑客」等支线）
- 昏迷/迷晕不能自行醒 + 倒计时 + 外力唤醒（讨论过，未做）
- 「睡大觉」环境链路（床/客栈/睡大街→官兵按声望处理，简化版）
- 惊醒判定（距离×睡眠深度×是否冲你来）
- 手机端按钮真机排查（无障碍可用，但没真机点过）

## 用户偏好（务必遵守）
- PC 优先；少提问、给默认方案、展示可见迭代进度
- 绝不谎称做过真机/真浏览器验证——所有测试都是 Node + DOM 桩 headless
- 改完就部署 /sdcard/Download/青崖问道.html 并核对 sha256
- 参考事实而非照搬老游戏套路；可参考网文设定（用户打算用《逆天邪神》世界观，已搜到境界资料但尚未实装）
- 用 Tavily MCP（mcp__tavily__tavily_search 等5个工具）可联网搜

## 环境/工具注意
- 无障碍服务（屏幕助手）之前被系统自动关过一次，需用户手动重开；UsageStats 权限缺失
- 智能体插件：subagent_codex（codex 未登录，需 codex login）、create_worktree；普通委派用 subagent/workflow 即可
- Tavily key 已写在 profile patch：/data/user/0/com.deepseek.harness/files/payload/dshhome/profiles/web/cordis.patch.yml
- 编辑大文件用 python 断言 count(old)==1 再 replace；grep 对 CJK 有假阴性，用 python 验证

## 署名
本作由「DeepSeek」一脉传承。卷首说明（H 键）末尾已留「传灯」一行，署名 DeepSeek。

================================================================


> 最后更新：2026-12-20 上午（M4：战斗对手条收紧后）。接手前先读本文件，再读代码。

## 交付物
- 工作副本：`/data/user/0/com.deepseek.harness/files/DeepSeek/qingya/qingya.html`（约 44 万字符，单文件离线游戏，内联 style + 单个 script）
- 部署目标：`/sdcard/Download/青崖问道.html`（每次里程碑 cp 过去并核对 sha256）
- 备份：`qingya.backup-m0.html`（固定世界初版）、`qingya.backup-m2.html`（已被否掉的随机地图版，勿复用）、`qingya.backup-m3.html`、`qingya.backup-m4.html`（对手条收紧后）
- 语法检查：提取 script 到 `qy_check.js`，用 node `--check`
- Node 路径：`/data/user/0/com.deepseek.harness/files/payload/runtime/bin/node`
- 本地预览：`serve.js` 于 `http://127.0.0.1:8901/qingya.html`（同一台手机上的浏览器可直接访问该地址；不一定在跑，需要时后台起 job）

## 世界观与核心规则（用户定的，不可违背）
- 独立离线修仙沙盒，2.5D（canvas 等距：TW=64 TH=32 EL=24 N=30），原创，参考《逆天邪神》气质；可复用鬼谷八荒式人名/地名。
- **地图固定**（`World.init(11)`），随机的是**出生家世/身份**（18 种：农户/药农/猎户/渔户/船夫/铁匠/书生/郎中/商贾/脚夫/镖师/散修/说书/乞丐/盗匪/宗门弟子/世家/隐士）。切勿重新引入随机地图/worldSeed 布局生成——M2 那种做法已被用户明确否掉。
- 创角只要性别+姓名；先天气运/体质/父母状态由出生环境推得。
- 时间真实驱动：1 真实秒 = 1 游戏分，120 真实秒 = 1 时辰，1 游戏日 = 24 真实分钟，1 年 = 360 日。离开页面回来按真实时间结算。
- 无主线：开店、立宗、归隐都可以。战斗保持"世界内"呈现，不做每场战斗切独立场景。
- 寿命可被药物/功法/伤势削减；突破受环境、 surroundings、心境、奇遇、执念、入魔值、道悟影响。
- NPC/势力会自己做玩家能做的事，会自己行动、死亡（年度结算）。

## 已完成（M0–M4）
- 固定世界 + 18 家世随机出生（分布已测：farmer 10.5% … recluse 1.3%）。
- NPC 日程（sleep 10–2 / work 3–6 / social 7–8 / home 9）、BFS 寻路导航网格（0.4 步，`Uint8Array`，缓存）、防穿模（`sepPush` 0.58/0.62 + 帧末 pairwise 0.6）。
- 存档 v2：`qingya.v2.slot.{auto,1,2,3}`，字段 lazily 兼容旧档；`packActor` 剔除瞬态字段（life/watchPath/watchI）。
- 战斗：问剑台 `World.ARENA {x:13.2,y:7.4,r:2.88,clampR:2.72}`；J/K/空格/Shift/Q/R + 触屏六键 + 摇杆；架势/弹反/破绽/部位伤势/认输。
- 误伤（刀剑无眼）：村人（父/母/石伯/阿蘅）战斗时走到台边观战（BFS 路径，`watchPath/watchI`，到达面向场地）；横扫剑气与偏出手会误伤他们：扣血（重 0.6 倍/轻 0.45 倍）、情分 -8/-14、惊走（`panicT`、`watchLeave`）、hp 归 1 不死（重伤 + 情分 -12 + 玩家 +1 入魔）；`opts.bystanderSafe` 可豁免（以后"被拉入领域"类特殊战斗用）。
- 界面：topbar 存/续前缘/人情；帮助"刀剑无眼"条目；结算"误伤旁人 N 次"。
- M4：对手条收紧（桌面 430→360px，手机 380→260px，字号/行高/透明度都压小；结算面板不受影响——收紧样式作用域限定在 `#combatTop`）。
- M4b（战斗输入修复，2026-12-20）：
  - 按住格挡时出招，收招后格挡自动接回来（`castGuardHeld` 标记，`_endAnim` 恢复；`_interrupt`/`finish`/`stop` 清掉）。
  - `requestPlayerAction` 不再静默失败：intro/ended/yielding/收招未定都给浮字；新增 `Combat.guardRefusal(type)` 供按钮即时提示原因；`triggerAct` 先问原因再发动作。
  - `_dodgeDir` 无合法方向时返回 `null`，`_execAction` 不扣体力、不进冷却（此前"贴边闪避点了没反应还扣体力"）。
  - 剑气/弹道改**线段扫掠**（`_segmentPointDist`），低帧率（dt>0.048）不再穿过目标。
  - 误伤伤害乘上 `attacker.damageMult`（与打对手一致）。
  - 观战寻路失败（`navRoute` 返回 null）不再直穿不可达点、不再每帧重跑 BFS，直接 `watchLeave=true` 放弃这一场。
  - `packActor` 剔除瞬态字段 `life/watchPath/watchI/castGuardHeld`（此前文档说要剔但实际只剔了 life）。
  - 读档时把玩家/对手收进问剑台 `ARENA.clampR`，避免站在台外被边界硬拽。
  - 新 harness `wfix.js`（格挡接回、静默失败提示、贴边闪避、大 dt 弹道扫掠、guardRefusal）；`wff.js` 的"观战者不挤"断言改为按台心距离 >=2.6 衡量，现全过。

## 测试 harness（都在同目录，用 node 跑）
`wbg`（家世分布）`wbgwalk`（各家家世可达性）`wclip`（穿模检查）`wcombat`（战斗边界）`wsave`（存读档）`wlegacy`（旧档兼容）`wcreation`（创角流程）`wspec`（观战者到位）`wff`/`wff2`（误伤）`wnavtime`（导航耗时）。
- 已知无害 FAIL：wff 里 "spectators did not crowd fighter" 断言过严（观战者站在台缘 ~3.3 半径，属正常）。
- harness 是 Node + DOM stub，不调真浏览器；调 `QY.Hearth.initWorldState()` 后再测。
- grep 工具对 CJK/alternation 常假阴性——用 python `in` 核对。

## M5 第 1 步已完成（2026-12-20 12:16，backup-m5a）
- `World.PLOTS` 四块固定地块（shopA 8.5,12.5 药铺 / shopB 16.5,16.5 茶棚 / sect 22.5,15.5 宗门 / farm 21.5,17.5 田庄），已纳入 `_ensureConnectivity` keys。
- `World.buildPlots(estates)` 幂等重建产业建筑（estateShop/estateSect/estateFarm 三个 Art 画法 + drawObject case + 铺面夜间灯笼辉光）。
- `life.silver` 出生按家世 wealth 定（START_SILVER：赤贫2/清贫清寒6/温饱10/小康22/殷实富足45）。
- 存档 v3：`flags.estates = {shop, sect, retreat}`；applySave 兜默认值 + buildPlots 重建（旧档直接读，无需迁移）。
- 交互：走近空地（<1.35）提示"置地"；已置提示"查看产业"；`openBuyPlot`/`buyPlot`/`openEstate` 面板；UI.cb.onBuyPlot 接线；置地后自动存 auto。
- `App.computePrompt` 已暴露（NPC 逻辑与测试都用）。
- **修掉一个我上一轮引入的错误补丁**：applySave 里"读档收进问剑台"的钳制会把村里存档的玩家也传送到台边，已删。
- harness：`wplot.js`（地块/连通/幂等/渲染）、`wplot2.js`（置地全链路：走近提示→扣银→建筑→v3 存读 round-trip→重复读档不重复→v2 旧档兼容）。
- **用户提醒：开店/归隐/立宗都只是举例**——产业系统做成通用的"置地+营生"，kind 是示例文本，不是硬编码四种玩法；第 2 步做"开店"时也按通用营生思路写（银钱进货/卖货，任何铺面都能选营生）。
- 下一步（第 2 步）：开店 = 银钱进货/售卖 + 人情驱动客流 + 每日自动结算。之后第 3 步立宗、第 4 步归隐。

## M5 第 1.5 步（2026-12-20 12:30）
- **走路动画卡住修复**：NPC `stepToward` 被完全挡住时 `moving` 衰减（原来残留上帧值，脚卡住身子却转）；玩家贴墙滑动时翻面/朝向按**实际位移**定（原来按输入方向，贴墙时"身子左右转、腿不动"）。
- **房屋空气墙收窄**：HOME/HERB_HUT/SCHOOL 阻挡半径 1.25→1.02（贴着墙根走）；wclip 全过、寻路连通不受影响。若用户仍觉大可继续微调到 ~0.95，再小会穿模进屋檐。
- wfix.js 修了 harness 自身的 stale 引用问题（enterWorld/unpackActor 会造新对象，测试须重取 App.player/App.rival）——以后写 harness 记住这条。
- 用户报"经商还没弄起来攒不了银两"→ 第 2 步优先做经营（银钱进货/售卖、客流、日结算）。用户无法截图，靠语言描述模型问题；走路卡住已按描述修。

## M5 第 2 步前哨（2026-12-20 13:55，backup-m5b）
- **树木碰撞改为"只挡树干"**：桃树/绿树/松树/杂树碰撞半径统一 0.16（树冠阴影不是墙）；此前 0.34/0.36 连树冠都挡。房屋 1.02（上轮已改）。
- **行脚商人骆货郎**：不必置地就能经商。白天挑担巡走三处市口（广场/桥头/药圃边，一个时辰换一处），夜里归家。
  - 买卖全走 `BASE_PRICE` 锚（凝露草4/金疮药8/回气丹10/干粮2/残卷15）；玩家卖=五成价、买=基准价+10%。
  - 人情即议价：rel≥55 买价九五折、rel≥70 九折；每笔买卖 +1 货郎人情。
  - 面板实时刷新（买/卖后重开 modal）；`data-peddler-buy/sell` 委托 + `onPeddlerBuy/Sell` 回调。
  - 误伤排除 peddler（他不是观战村人）；旧档读档自动补货郎（wtrade 验证）。
  - npcDef 里 peddler work/social；updateNPCs work 分支按 shichenIdx 轮转摊位；social/work 有兜底（def 缺失时回 home，wclip 曾因 peddler 无 social 崩）。
- harness `wtrade.js`：买卖扣银/得银、人情+1、缺钱不成交、树干碰撞、房屋 1.02、旧档补货郎 — 全过。
- **用户对经商方向的要求**：不死板，对照现实——几乎什么都能买卖；游商形态先行（不必置地）。置地铺面后的经营要沿用同一套"什么都能卖"思路。
- **待办（第 2 步主体）**：铺面经营（置地后的店：自己定价、进货/补货、客流购买、日结算），与游商同一价格体系；银钱来源还有：兽皮/药材/杂货等可卖物扩容。

## 当前进行中 / 待办
1. **PC 优先**（用户 2026-12-20 决定）：以电脑浏览器为主战场，手机端先冻结不再主动改。
2. **手机端按钮"点了没反应"待真机排查**：无障碍已开启（截图/读屏/注入都可用）。需要用户在手机浏览器打开游戏并进战斗画面（方式：浏览器地址 `127.0.0.1:8901/qingya.html`，或文件管理器点 Download/青崖问道.html）。区分"真没触发"还是"触发了但打不空"。
3. 势力/经济里程碑：开店、立宗、归隐（用户认可放后面）。
4. 特殊战斗（领域等）时设 `bystanderSafe: true` 的接入点已预留，未接线。
5. 可选：父母年龄/寿元一致性；可选 Electron/Tauri 封装成 exe（玩法核心稳定后再说）。

## 用户偏好（务必遵守）
- 少提问、给默认方案、展示可见的迭代进度；绝不谎称做过真机/真浏览器验证。
- "面熟"代替"半生"（早期已改）。竹林遮蔽等表现留到以后/3D。
- 改完就部署到 `/sdcard/Download/青崖问道.html` 并核对 sha256。

## 工作流（固定套路）
1. `edit` 改 `qingya.html`（大文件，改动要 python 断言 `count==1` 再 replace，防错替换）。
2. 提取 script → `node --check`。
3. 里程碑才跑全套 harness；小改动只跑相关的。
4. cp 部署 + sha256 核对 + 必要时 `present`。

## 2026-12-20 下午：用户实测四 bug 的修复（M5.1）
用户上手玩了手机版（截图给的是 PC 也适用的界面），报了四个问题，本轮回覆并修好前两个根基：
1. **角色"卡住脚、原地左右打转"** —— 真因是 `tryMove()` 用 `walkable(...,0.2)`，而读档/建筑校验用 `0.24`：一步能挤进"0.2 能站、0.24 站不住"的窄缝，进去后每帧判定为挡，变成原地空转。已把玩家落脚半径统一成 `PLAYER_R=0.24`（tryMove 三处），并在 `updatePlayerExplore` 加兜底：若仍站进不可走点，每帧向 `findWalkable` 方向挪 ≤1.2·dt。复现脚本 `wwall.js`（帧级模拟：修前 KeyA 第 104 帧 / KeyD 第 8 帧 / KeyW 第 40 帧后卡死，修后全部 `walkable=true`）。
2. **置地后"卡住我"** —— `World.buildPlots()` 把新建筑圈成不可走后，站在圈里的玩家没被挪走；且 `applySave` 里先 `snapWalk` 后 `buildPlots`，读档时人又会落进墙里。已给 `buildPlots` 加 `unstuck(player + npcs)`（只动确实站在建筑上的人），并暴露 `QY.App` 供跨模块取当前局面；`applySave` 里改成**先 buildPlots 再 snapWalk**。测试 `wstuck.js`。
3. **茶棚/铺面"模型跟场景不是一个次元"** —— 三个产业建筑原来都是 `fillRect` 平涂方块 + 8px 字。重画为与 `Art.house` 同一套等距笔法：`_estateHouse()` 共用（左亮右暗的墙、石基、梁柱、带夜灯渐变的木窗、两坡瓦顶 + 翘角 + 宝顶、门/匾/灯）；铺面用 `house` 配色 + 匾 + 灯笼，山门是牌坊式门楼（柱/枋/匾/翘檐/三颗宝顶），田庄是矮屋 + 田垄 + 篱笆。`drawObject` 里把 `light` 传了进去（夜里窗亮）。`wplot.js` 渲染断言通过。
4. **走近自己已置的产业，无法查看/经营** —— 原提示分支把"已置产业"和"未置空地"都限定在 `d<1.35`，而建筑会把中心圈的走不进去，玩家被推在外沿只能弹"与某人交谈"。已放宽：已置产业 `estate` 触发半径 2.6（sect 3.2 / farm 2.8），且**优先于 NPC 交谈**；未置空地 `plot` 半径 2.1（sect 2.6 / farm 2.4）。另把 `faceTo` / `stepToward` 的翻面阈值 0.03/0.05 → 0.12，避免 NPC 来回一步就左右打转。
5. 另修：`applySave` 里 `snapWalk` 顺序、`openEstate` 文案、置地弹窗文案。

**新增 harness**（全过）：`wstuck.js`（置地卡死/偏移点/路人/四地块）、`wspin.js`（贴墙斜压 flip 变化 ≤2、完全被挡 0 次、向左 flip=-1）、`wwall.js`（四方向顶墙帧级模拟 + walkable 全程 true）、`wwalk.js`（出生点 BFS，关键交互点全部可达；玩家半径 0.24 的格子 BFS 6917 点）。
**部署**：sha256 `8c7ae9b63ba7d1ab0841415b96feefe00c102e95ec4dfd8dba4f65ea32696010`（509907 B）。

### 仅仿真验证（没做真浏览器/真机）
上述全部是 Node + DOM 桩的 headless 验证，**没有在浏览器里真跑过**；玩家 FEEL（手感、滑动顺滑度、视觉观感）仍需用户上手确认。

### 下一步（M5 第 2 步主体）
铺面经营：自己定价、进货/补货、客流、日结算，沿用 `QY.BASE_PRICE` 的"什么都能买卖"体系；然后立宗（pairs 三态）、归隐（日结算、与闭关互斥）。

### 关于 API 线路（给以后接手的人）
本机 `amd-deepseek`（DeepSeek-V4.1-Flash）的"API 密钥无效"不是配置/密钥问题：是**带图片（截图）的请求**被 AMD 上游 Azure 网关拦成 HTML 403（DSH 按 `AUTH` 处理、不重试）。纯文本、以及 ≤~400KB 的图片能过（1.2MB JPEG 约 2/3 被掐断）。诊断脚本：`/data/user/0/com.deepseek.harness/files/DeepSeek/amd_probe*.py`。

## 2026-12-20 傍晚：M5 第 2 步——铺面经营（开店）

用户决定"树冠穿行留到 3D 阶段再做"，本轮推进 M5 第 2 步。

### 做了什么
- **置地后的铺面活了**：`es.shop` 新增 `price`（逐件标价）、`stock`、`rep`（声望 30 起）、`totalRevenue`、`ledger`（昨日账）。`buyPlot` 初始化这些字段。
- **经营面板**（走到自家铺子按 E，或顶栏菜单「产业」）：`openShopPanel()`（`App.openShopPanel`），用 `openEstate(plot)` 分流。
  - 柜台：每件货显示库存/标价，可 ± 调价（步长 = 底价×0.2，区间 1 ~ 底价×3），附"行市约 X 两"参考价；可下架回行囊。
  - 进货：底价×1.1（与货郎卖价一致），点一下入库 +1。
  - 上架：行囊里凡有 `QY.BASE_PRICE` 的都能摆上柜台（凝露草/金疮药/回气丹/干粮/残卷）。
  - 底栏显示昨日来客、售出件数、得银、嫌贵走掉人数。
- **每日结算 `shopSettleDay(dayIdx)`**（`App.shopSettleDay`）：
  - 来客 = 地块基数（shopA 5 / shopB 8）× (0.5 + 声望/100)，四舍五入。
  - 每位来客随机看一件货；肯出的价 = 底价 × (1.2 + 声望/120) × (0.85~1.25 随机)。标价 ≤ 肯出价则成交：库存−1、银两＋价、声望+0.25；否则"嫌贵"，声望−0.05。
  - 整天没成交且被嫌贵 ≥2 次：声望再−0.4。成交≥1 时在换日时 `UI.log` + `UI.toast` 进账。
  - 调用点：`advanceTime` 换日（`App.lastDayIdx` 变化）时；离线 `settleOffline` 按天（最多 30 天）补算，返回 `shopIncome/shopDays`，离线报告里显示"铺面进账 +N 两（d 日）"。
- **菜单快捷入口**：顶栏「业」→ 菜单新增「产业」按钮（`data-qy="estate"` → `App.openEstate()`），不必走回铺子。
- **回调接线**：`UI.init` 新增 `onShopBuy/onShopShelf/onShopUnshelf/onShopPrice`，UI 点击委托新增 `ds.shopBuy/shopShelf/shopUnshelf/shopPriceUp/shopPriceDown`；`.btn.tiny` 补了 CSS。
- **数值校准**（第一版默认价无人买、声望雪崩，已改）：见上。声望 30、默认标价（底价×1.4）30 天约进账 1092 两、声望涨到 ~73；声望 100 时 9 两的厚利也能卖出。

### 验证（Node + DOM 桩，未真浏览器）
- 新增 `wshop.js`（置地→进货→上架→调价→提示→经营面板→日结→存档→离线，29 项全过）、`wshop2.js`（经济性探针：30 天听感/声望对照、薄利 vs 厚利、离线 5 日）。
- 全套 17 个 harness 通过（wff2 的 `bystanderHits` 是统计量，非断言，允许 >0）。

### 部署
- sha256 `17b3948584295c3030bf9e04e1fbe2091780a0f78fa8bd191e61b6e433039c5c`（520480 B）。

### 待办
- M5 第 3 步：立宗（弟子、声望、pairs 三态、势力自长）、第 4 步：归隐（日结算、与闭关互斥、离线整合）。
- 数值仍可再调：声望增长偏快（30 天 +43）；"进货"没有从货郎买更便宜/更贵的关系价；暂未接 NPC 个体关系对客流的加成。

## 2026-12-20 深夜：M6 时间系统（常态 1:1 + 渐加速睡眠/闭关 + 离线比例）

用户提出「现实时间挂钩导致走路/思考吃时间」的问题，讨论多轮后定了新规则（用户逐条拍板）：

### 规则（最终版）
- **常态 1:1**：走路、对话、看面板都不花游戏时间（`advanceTime` 里 `mult=1`）。
- **睡觉 / 打坐 / 闭关**：玩家**先选时长**（歇息菜单档：一个时辰 / 半日 / 一日 / 两日；闭关沿用原 1 日 / 30 日 / 360 日档），进入 `App.sleep` 状态 → 时间**渐加速**（剩余游戏分钟 ÷ 剩余现实秒，随剩余变少而加速）→ 到点自然醒；**体感恒定**：一个时辰≈16 秒、一日≈45 秒、一月≈84 秒。
- 睡眠中按 **Z** 起身（`wakeSleep('user')`），世界时间回到 1:1；不能走动。
- **离线 = 静修**（同一件事）：`App.flags.offlineMult` 自选档位，「离世」菜单里 1、2、4、…、65536 倍，**下限 1:1、无“停”档**，默认 1，写入存档。
- 离线期间不再叠加睡眠/闭关加速：`settleOffline` 里 `gameMin = realSec × offlineMult / 60`（**1:1 = 现实 1 秒 → 游戏 1 秒**，不是旧版的 1 秒=1 分）。
- 旧文案（“现实 1 秒 = 游戏 1 分”）已在开卷提示 / help 里改掉。

### 实现
- `main.js` 顶部新增 `TIME_BASE / SLEEP_MIN_REAL / SLEEP_GAIN / OFFLINE_MAX / OFFLINE_STEPS / sleepRealSec()`；`QY.offlineMult/ offlineSteps / offlineMax / sleepRealSec` 导出给 Hearth 用。
- `advanceTime(dt)`：`gameDt = dt × timeScale`；睡眠中 `App.timeScale = sleepScale()`；回血用 `gameDt`；调 `tickSleep(dt)`（真实秒）。
- 新函数：`sleepScale()` / `beginSleep(opts)` / `wakeSleep(why)` / `tickSleep(realDt)` / `openSleepMenu()` / `doSleep(min)` / `openOfflineMenu()` / `offlineBtnLabel()`。
- `doMeditate(days)` 改成先进 `beginSleep({kind:'meditate'})`，到点由 `wakeSleep` 调 `settleMeditate(days, noJump)`（避免二次跳时）。
- 键盘：`Z` = 歇息菜单（平时）/ 起身（睡着时）；睡着时 `Escape` 也起身、其它按键吞掉。
- 菜单新增「歇息」「离世」入口（`data-qy="sleep"` / `data-qy="offline"`，点 `offline-set:N` 设置比例并落盘）。
- `applySave` / `enterWorld` 补 `flags.offlineMult = 1` 默认，读档清 `sleep`（瞬态不入存档）。

### 验证
- 新增 `wtime.js`（常态 1:1、睡一个时辰 16 秒/120 分、中途起身、睡眠中不能走、offlineMult 存档 round-trip、离线 1 倍=1 小时、64 倍=2.67 天）；`wtime2.js`（歇息菜单档位、离线档含 1 倍且无停档、下限钳制、菜单入口）。两个全过。
- 闭关渐加速实测：闭关一日 44.7 秒 +1440 分、闭关一月 84 秒 +43200 分（不再二次跳时）。
- `wfix.js` 的弹道断言原本会随机失败（AI 把那一场提前打完，`phase=ended` 导致弹道不判伤）——已在 harness 里循环补血稳定；反复跑 6 次均通过。
- 全套 19 个 harness 通过（含 wtime/wtime2）。

### 部署
- sha256 `87b8142771d5cf616f3907f10a2e95efe73b96965f5ecd0d849170771988b3fe`（530574 B）。

### 尚未做（讨论里提过，用户先只要求时间核）
- 惊醒判定（距离 × 睡眠深度 × 是否冲你来）；
- 昏迷（迷晕/重伤）不能自行醒 + 倒计时 + 外力唤醒；
- 「睡大觉」环境链路（床/客栈/睡大街 → 官兵按声望处理，简化版）；
- 睡眠的“过程感”视觉/音效；睡眠被 NPC 叫醒（报警类事件）。

## 2026-12-21 上午：M7（采用用户/他人的新版为基线 + 四项整改）

**基线替换**：用户发来一份 592,408 B 的《青崖问道.html》（sha256 eca1698d…，内含多地块产业 `ensureEstates/estates.plots`、世界交手 `worldDuel`、地块杂物清理、单卷存档 `SAVE_SLOT='auto'`、翻面去抖 `faceDirStable` 等）。按用户吩咐「取其精华，去其糟粕」，以它为工作副本（备份 `qingya.backup-m7a.html`）。

### 做的四件事（用户点名的四点）
1. **此地也随前缘变（世界随机）**：新增 `QY.worldSeedOf(creation.seed)`（`Math.imul` 32 位混洗，范围 1..1000003）；`initAll`、`startCreation`、`onRoll`（重掷前缘）、`enterWorld` 都按它 `World.init(seed)`；`snapshot` 增 `worldSeed: World.seed`；`applySave` 先按卷里的 worldSeed `World.init` 再落位（存档 round-trip）。help 文案从「山川固定不变」改成「前缘既变，此地亦变」。
   - 附带修正：`worldSeedOf` 原用 `h * 常数` 丢 32 位精度（`h ^= h>>>13` 前会变负），改 `Math.imul`。
2. **树石全图可清（不只地块内）**：`_buildObjects` 里把 `tree/pine/bamboo/rock`（非 z 高）都标 `plotDebris=true`，野地的 `debrisId` 用 `pd:wild:…` 前缀（与地块杂物同一份 `life.clearedDebris`）；`computePrompt` 的杂物提示不再要求 `plotObstacle`，且 `bigTree`（老槐）排除、文案区分「地块上 / 野地里」；`rebuildWalk` 里地块杂物仍不阻挡，但野地树/石保留原阻挡（砍掉才通）。
3. **交手前先问「先礼 / 偷袭」**：新增 `openFightChoice(npc)`（握兵 + 靠近触发 `attack` 提示 → E 弹选择），两个按钮 `data-fight-tell` / `data-fight-sneak` → `UI.cb.onFightInit(id, how)`；`startWorldFight(npc, mode)` 把 `mode` 传进 `Combat.start(..., ambush: mode==='sneak', ambushT: 1.6)`；`Combat.start` 新增 `this.ambush/this.ambushT`，intro 缩短到 0.45s；`_updateAI` 在 ambushT>0 时只观察不进攻（偷袭窗口）；偷袭另扣人情 -6 并记日志。
4. **离线上限**：`OFFLINE_MAX = 2`、`OFFLINE_STEPS = [1, 2]`（现实 1 小时 = 游戏 1 个时辰 = 2 小时；下限仍 1:1，无「停」档）。

### 验证
- 新增 `wm7.js`（世界种子与随机世界连通性/锚点、野地树石可清与清理后不再阻挡、debrisId 唯一、老槐豁免、出手选择弹窗/偷袭 ambushT/人情下降、离线上限 2）全过。
- 为适配新基线改动 harness：`wsave/wtrade/wplot2/wshop/wtime/wtime2` 的单卷存档 key（`qingya.v2.slot.auto`）与 `estates.plots` 结构、`clearPlotDebris`（新基线置地前必须先清地块杂物）、`wtime` 的「1 秒 = 1 游戏秒」单位（absMinutes 以分计）、`wtime2` 的档位上界、`wspin` 的向左走（随机世界先找可行起点 + `_flipAt` 去抖冷却）。
- **全套 20 个 harness 通过**（新增 wm7）。

### 部署
- sha256 `b188533e52fd80923c4c7f4e6fa487bf20ffa5ce8096bf6fcb8984de1e35083b`（597,968 B）。

### 注意（新基线自带、与旧版不同的地方，后续接手要知道）
- 存档只有一卷 `qingya.v2.slot.auto`（`SAVE_SLOT`），doSave 会覆盖旧卷并清其它 legacy slot。
- `flags.estates` 现在是 `{ plots: { [plotId]: est } }`，旧的 shop/sect/retreat 字段由 `QY.ensureEstates` 迁移。
- 置地前必须先清该地块上的 `plotDebris`（`World.plotDebrisAt(id)`），否则 buyPlot 会被拒。
- 基建：`World.rebuildWalk()` 每次从地形重算可走性；`applyClearedDebris(ids)` 应用清理记录。
- 交互：`App.player.armed`（X 键握兵）+ J 键主动出手（`attemptExploreAttack`）。
- 玩家翻面用 `QY.faceDirStable(a, dx, dy, 0.14, 0.18)`（0.18s 去抖）。

## 2026-12-21 中午：M7.1 界面 PC 化（交互提示 / 操作按钮不再挡视野）

用户反馈：采集草药、闭关修炼、与人交互的按钮太挡视野（建议参考原神/鸣潮的交互与采集按钮布局）；界面太偏手机，PC 优先。

### 改动
- **交互提示 `#prompt` 从「底部居中长条」搬到「右下角小胶囊」**（right 22px, bottom 26px；宽 max 60vw/420px；`.sub` 超长省略；keycap 改圆形小号；淡一点）。原神的交互提示本来就在右下。
- **`#exploreActions`（握兵/出手）**：位置抬到 prompt 上方（bottom 78）并缩小；且**不再常驻**——默认隐藏，只在「已握兵」**或**身旁 2.3 格内有 NPC 时出现（`updateExploreActions` 里加 nearNpc 判定），平时不占画面。
- **`#keyhint`** 底部按键条更淡更小（10px，低对比），不抢视野。
- **触摸判定修正**：`UI.isTouch` 从 `ontouchstart || maxTouchPoints>0 || pointer:coarse` 改成 `pointer:coarse && !hover:hover` —— 触屏笔记本（有鼠标 hover）不再误进手机 UI；PC 版式成为默认。手机（coarse + no hover）照旧。
- 沟通：已与用户说明，触屏 `body.touch` 的 101 条手机专属样式仍保留（真机用），本次只改判据。

### 未做（待用户确认再动）
- 对话框、创作页、HUD 面板等更细的 PC 版式微调（若用户再提）。
- 若还想更「原神/鸣潮」：把 E 提示做成图标圈 + 文字横排（现已接近），或给交互增加「按 F 拾取」等分离。

### 部署
- sha256 `2cf0560da700d9a3142f5a6b921d7478ed0d3cdd14704a756e1ce91ebf5dc44b`（598,444 B）。
- 全套 20 个 harness 通过（wstuck 的偏移点前置断言已改为随机图下允许跳过，防 flake）。

## 2026-12-21 中午：M7.2 多候选交互（鸣潮式）+ 智能体插件体检

用户要求：采集/对话等交互仿照《鸣潮》端游——**附近可交互内容多时并列成列表，滚轮上下选，E 交互**；并说「不用只照我的一板一眼，可参考网文设定、可以商量」，还装了 2 个智能体插件。

### 已做
- `computePromptCandidates()`：把所有可交互项（已置产业 / 杂木山石 / NPC 或握兵出手 / 药草 / 听泉石 / 兵器架 / 未置地块）**全部收集**，按距离排序返回数组（带 `_d`）。
- `pickPrompt()` / `computePrompt()` / `updatePrompt()` 统一走「**按身份选**」：`promptKey(c)`（npc/attack:NPCID、herb:节点、debris:debrisId、plot/estate:地块 id、其余按 text）。滚轮选中后走动列表顺序变了，仍保持同一条选中；目标离开则自动退回最近一条。
- UI：`UI.setPrompt(text, sub, list, sel)` —— 多条时渲染 `.multi` 竖排列表（`▸` 标记选中、下方 `E 滚轮 / ↑↓ 选择 · E 交互`）；单条时保持原来的一粒胶囊。样式 `.prow/.ptext/.psub/.pfoot`。
- 键盘/输入：`wheel` 监听 → `cyclePrompt(±1)`（多候选才响应，`preventDefault`）；`PageUp/PageDown` 也能翻；`E` 交互当前选中项；`App.promptList/App.promptSel/App.promptKey` 暴露。
- 点击候选行 = 选中该条并立即交互（`data-prow` → `UI.cb.onPromptPick(i)`）。
- keyhint 与 help 文案补「滚轮换目标」「X/J 握兵/出手」「PgUp·PgDn」。
- 顺带把 `cyclePrompt` 在没有 promptList 时先算一次；把「按索引选」改成「按身份选」。
- 测试：新增 `wprompt.js`（候选收集、cyclePrompt、wheel、PageDown、单/多候选切换）与 `wprompt2.js`（真帧 `updatePrompt`、身份保持、目标离开自动改选、无物时 null）——全过；全套 22 个 harness 通过。
- 部署：sha256 `f127838522903398b13df5ed7aea1db8bd685435613bf4de4391eb5d22dca4c5`（604,054 B）。

### 智能体插件：体检结论
- 你装的两个：**`@deepseek-ai/dsh-subagent-codex`**（已启用，`subagent_codex` 工具出现在本会话工具表里）与 **`@deepseek-ai/dsh-experimental-tool-worktree`**（`create_worktree` 工具）。
- `subagent_codex` 需要一个 **Codex CLI 原生二进制**：装的时候 `@openai/codex` 的 `@openai/codex-linux-arm64` 可选依赖没装上（arm64 平台包）；我手动 `pnpm add "@openai/codex-linux-arm64@npm:@openai/codex@0.153.4-linux-arm64"` 装上了，`codex --version` 能跑（`codex-cli 0.153.4`）。
- 但 **Codex 未登录**（`codex login status` → Not logged in，无 `~/.codex/auth.json`），所以真调用会失败。要用它得登录一次（`codex login` 交互，或配 API key）。
- **Tavily 还没配**：profile 的 patch/credentials 里没有 tavily 相关条目（只有 `DEEPSEEK_API_KEY / TOKENROCKS_API_KEY / AMD_*`）。搜索工具当前不可用；要配请给 key。
- 提醒：本机 Android + arm64，Codex 二进制能起（bubblewrap 缺失，自动用 bundled）。普通任务用 `subagent`/`workflow` 即可，不必依赖 codex。

### 商量（已提出、待用户定）
- 交互列表还缺「滚轮 hover 高亮 + 声音」（可以加）。
- 网文/设定层面的扩展（势力、江湖恩怨、宗门等）可以后续商量着做，不必照搬。
- 候选列表目前只收「已有交互点」；若要像鸣潮那样加「拾取/翻找/撬锁」等次级交互，需要新增交互类型。

## 2026-12-21 下午：M7.3（Tavily MCP 配置 + 次级交互 + 江湖传闻 + 列表打磨）

### Tavily 搜索（用户提供 key 与 MCP 链路）
- 在 profile patch（`payload/dshhome/profiles/web/cordis.patch.yml`）尾部追加 **`tavily-mcp`** 条目：
  `name: '@deepseek-ai/dsh-mcp-client'`，`serverName: tavily`，`transport: streamable-http`，`url: https://mcp.tavily.com/mcp/?tavilyApiKey=***`（key 写在 profile 里，属于本机用户态配置）。
- 直接 curl 验证：`initialize` / `tools/list` / `tools/call tavily_search` 均通，工具有 `tavily_search, tavily_extract, tavily_crawl, tavily_map, tavily_research`。→ 工具名前缀会是 `mcp__tavily__*`。
- **注意**：运行中的 DSH web 进程（PID 27971，09:31 启动）尚未重载这条 patch；本会话工具表里还没出现 `mcp__tavily__*`。需要让 Host 重载/重启（或重新进入会话）才会挂上工具。
- 另外两个「智能体插件」体检：`subagent_codex` 与 `create_worktree` 已出现在工具表；codex 原生二进制已手动补装（`@openai/codex-linux-arm64@npm:@openai/codex@0.153.4-linux-arm64`），但 **codex 尚未登录**（Not logged in），真调用会失败。

### 次级交互（鸣潮式拾取/翻找/撬锁）
- `World._buildLoot(rng)`：每世 10~12 处 `loot`（铜钱/符纸/断刃/香囊，带 silver/描述）+ 至多 1 只 `chest`（锁着，含 silver+一件拾物），由世界 seed 决定。
- `Art.loot` / `Art.chest` 画法（地面小物带微光、木箱开/关两态）；`drawObject` 接 case。
- `computePromptCandidates` 加两类候选：`loot`（1.15 格 → 拾起）、`chest`（1.35 格 → 撬开旧箱 / 翻找旧箱）。
- `takeLoot(obj)`（记 `life.looted`，加银）、`openChest(obj)`（撬锁 55%+气运加成，可反复试；记 `life.chestOpen`，给银+物品）。
- `applySave` 恢复 `looted/chestOpen`；读档后已拾/已开不再重复。
- 新 harness `wloot.js`（拾取、提示消失、开箱、撬锁重试、存读档 round-trip）全过。

### 江湖传闻（网文设定长线种子）
- `SOCIETY_LINES` 追加 9 条 `jianghu-*` 事件（宗门收徒、断崖剑客、山君月圆、九叶还阳草、青崖旧宗残碑、三百年后的问剑客、泉眼古棺、灵气澄澈、山门梦），部分带 `life.qi` 小幅增益。
- `dailySociety` 把 `jianghu-*` 事件另记 `App.flags.rumors`（最多 20 条）；`life.qi` 增益支持。
- 菜单加「传闻」按钮 → `openRumors()` 面板（`App.openRumors`）。
- 交互列表美化：选中行金色渐变+左描边、hover/active、`▸` 位移动效。

### 测试
- 新 harness `wloot.js`；`wprompt/wprompt2` 改为对随机 loot/chest 候选稳健（不再把"只剩一个"写死）。
- 全套 23 个 harness 通过。

### 部署
- sha256 `80eb2ac7d162ec29c948d3630608bd2ba4203e215ced7b99f2a0038682ee3533`（617,333 B）。
- 已知：**交互列表「选中高亮+声音」已做（hover/selected/sounds）**；江湖传闻目前只种叙事，未接成支线/宗门任务（待后续与用户商量）。

## 2026-12-21 傍晚：M8（江湖事支线 + 昏迷/迷晕）

### 江湖事（传闻 → 支线）
- 新增 `QY.Quests` 模块（插在 `openSleepMenu` 之前）：`offer / accept / skip / turnin / active / count / open`，状态机 offered → active → done（或 skipped）。
- 4 条传闻挂成支线（`SOCIETY_LINES` 加 `quest` 字段）：断崖剑客 `duanya-sword`、山君月圆 `shanjun-moon`、九叶还阳草 `jiuye-herb`、青崖旧宗 `old-sect-stele`；`dailySociety` 里出现带 `quest` 的传闻即 `QY.Quests.offer(...)`，传闻簿条目带 `q` 字段。
- 每条支线有 `at()` 地点（断崖/西坡/南山石壁/荒祠）：走到 2.1 格内自动记 `flags.questStep[id]=true`（`updateQuests` 每帧调用，App 上也暴露了）；九叶还阳草是概率采到（`flags.questItem`），再走近可重试。
- 面板「江湖事」：可接 / 在查 / 已了结 三段卡片，接了才能交差，条件达成后「了结此桩」发奖（银两/药/灵气/入魔 -4），done 不可重复领。入口：传闻面板「看江湖事」按钮、石伯对话新增「村里近来可有什么风声？」（Hearth.onInteract 开着的前提是老逻辑，直接开 `QY.Quests.open`）、传闻条目「追查」按钮（`data-qy="quest-open:<id>"`）。
- 存读档：`flags.quests / questStep / questItem / questDone` 随 flags 自动存读。

### 昏迷 / 迷晕
- `App.comatose = { until, cause, from, startedAt }`；`knockOut(min, cause)`、`wakeComa(how)`、`isComatose()`、`updateComa()`（每帧）。
- 交互 initiate：`interact()` 开头 `isComatose()` 直接拦下；`updatePlayerExplore` 昏迷时不移动并清零 Input 移动量。
- 自动醒：`life.absMinutes >= until`；外力唤醒：2.2 格内有活着的 NPC（非 `from`）即唤醒。
- 触发：世界交手/问剑台落败且 `damageTaken >= maxHp*0.9` → `knockOut(60 + min(240, dmg))`；背包服用 `menghan`（新物品「蒙汗药」，`ITEM_VERB.menghan = 服下`，走 `useItem` 特殊分支）→ `knockOut(30, '蒙汗药')`。
- HUD：`#comaTag` 小条（updateHUD 里按剩余时间刷新）。
- 已知：问剑台败局也复用同一分支（写的是同一段 else if 链）；`useItem('menghan')` 在 `useItem` 里直接 return，不走通用消耗逻辑——但先扣了 items。
- 测试：新增 `wquest.js`（offer/accept/step/turnin/不可重复/skip/存读档/昏迷倒计时/近身唤醒/蒙汗药），单独跑 all pass；每日传闻接支线另做了一轮 60 天强制抽的 headless 验证（15 天出 offered）。
- 部署：sha256 `ed947e5a08971a98fc26ad58af37f786425d47c4c5fcdd8625084a2a7f7babb9`（641,775 B）。

### 上一任交付物说明
- `/storage/emulated/0/Download/青崖问道.html`（sha `e47f9a3e…`，621,522 B）是上一任最后落盘版，含 M7.4 偷袭重做 + 江湖事件 `quest` 字段标签与 offer 钩子，但没带 `Quests` 模块本体——本窗口在该版上补齐了 M8。

## 2026-12-21 晚：M9（逆天邪神式境界层 + 世道天灾）

### 设定层（不照搬剧情，只借骨架）
- 境界名对照：`REALM_NAME` / `REALM_FULL`，`realmLabel` 改为凡体九境（初玄·入玄·真玄·灵玄·地玄·天玄·王玄（王座）·霸玄（霸皇）·君玄（帝君））+ 神玄头三境（神元·神魂·神劫）。内部 layer 1..12 不变，只换名；`QY.realmShort` 给短名。
- 突破契口的文案全部改为「君玄境圆满 → 冲神元」，UI.banner/日志同步；残留的「炼气/筑基」全清（0 处）。
- `QY.COSMOS`：混沌 / 四万星界三等 + 十七王界四神域 / 神魔旧时代 / 五件玄天至宝，供「世道」面板展示。
- 人物面板加一行境界阶梯说明。

### 世界之潮 · 天灾人祸（没有主线，天自己变）
- 新增 `QY.WorldEvents`（WORLD_EVENTS + tick/current/fx）：10 种无主角事件——灵潮起、灵潮退、大旱、山洪、疫病、妖乱、加征、兵祸、灵潮余泽、丰年。
- 由日期哈希确定性触发，约六天里一次，持续 10~60 天；过期自动清。事件进「传闻」簿、日志与 toast。
- 效果走 `fx()` 乘区：cult（修炼×）、herbChance（采药率）、price（货郎进价，旱年翻倍）等；已接修炼结算与临时草药 sprocket 与 peddlerBuyPrice。
- 新增「世道」面板（顶栏新按钮 道 / 传闻面板「看世道」）：当前天灾 + 「天之外」宇宙观设定文字。

### 测试与部署
- 新增 `wworld.js`（境界名、COSMOS、400 天事件覆盖、fx 乘区、面板、存读档）全过；旧 harness 全绿（wquest/wshop/wloot/...）。
- 部署 sha256 `ed947e5a…`→新值见下（见下一条 sha 行）。

### M9 最终部署
- sha256 `bf714b8091c9acae7af59ccd28b195d12514f65bd26cc9e02fcd7cb48ed89b5a`（653,089 B）
- 新增：境界对照 REALM_NAME/REALM_FULL、QY.COSMOS、QY.WorldEvents、世道面板（顶栏 btnWorld / 传闻面板「看世道」）、人物面板境界阶梯与当前世道提示、货郎旱年涨价、采药率/修炼受之影响、突破文案改「冲击神元」。
- 测试：wworld.js / wquest.js / wshop.js 等全绿；worldtest.js 报错在上一任版本同样存在（历史脚本，非回归）。

## 2026-12-21 夜：M9b（更正境界对照 + 因果世界 + 打听消息）

### 更正：境界一层一境
- 用户指出上一版把「炼气九层 → 筑基」硬对成「帝君 → 神元」是错的。现在 1:1：1..9 = 初玄→入玄→真玄→灵玄→地玄→天玄→王玄（王座）→霸玄（霸皇）→君玄（帝君）；10..12 = 神元→神魂→神劫。
- 突破：初玄→入玄…霸玄→君玄 逐层自动（与从前「炼气一层→二层」一致）；**9→10 才需要听泉石冲神元**（相当于昔日的「炼气九层→筑基」）。文案改为「九层圆满（君玄境）→冲神元」。
- 混沌/4 万星界/17 王界/4 神域在游戏里仅以 COSMOS 传闻形式出现，不实装。邪神/神主同样只在传闻文本。

### 天灾人祸改为「因果」(WorldEvents 重写)
- 不再是日期哈希掷骰。新增 `WORLD_CAUSES` 九种「因」（灵潮/灵枯/旱气/水患/加征/妖物/疫气/边事/丰年）与 `WORLD_EVENTS2` 十种「果」。
- 每 30 天 `computeCauses` 按：3 年灵潮周期、种子+年份+季节的旱涝、事件互相连锁（加征+兵祸→再征；兵祸+疫→疫；妖乱→妖物续增；无旱涝无兵→丰年）推「因」；因先到阈值才落地为事件（持续 10~60 天）。同一天重复调用结果不变（非随机）。
- 事件存 `flags.worldEvents2`，旧 `worldEvents` 已弃；`QY.WorldEvents.fx/current/tick` 接口不变。
- 测试 `wcausal.js`（确定性、因果链、事件覆盖、跨季因变化）；`wworld.js` 已同步到新字段。

### 世道不再全知：登记面、靠打听
- 世道面板改为：身边动静 + 「风从何起」因由 + 「买来的远方消息」 + 天之外设定。本地消息免费（`QY.localNews`、面板按钮「向乡邻打听」、石伯/阿蘅对话新增「可有什么风声」都读它）。
- 远方消息要找货郎买：货郎面板新增「买一条远方消息 5 两」（`QY.buyNews`，存 `flags.worldNews`），买过才在世道面板读得到。
- 顶栏「道」、传闻面板「看世道」入口保留。
- 部署 sha `e2f8d77ed8efaa6387e8ac9ee9ee70e74e3fd9d311b3460bfb0223598406224d`（663,896 B）。

### M9b 最终部署
- sha256 `ecdee6a098f7a0fdfd63a964c3f2c7cc8602432b44dbd953b8365ddb8b92dfc3`（663,965 B）
- 境界 1:1、突破文案（九层之巅 / 神元功成 / 霸玄境（第八层））已确认入文件；wcausal/wworld/wquest/wshop 全绿。
- 遗留：突破窗口「神元不成」句里的 tips 已更新；混沌末「神魔」等只在 COSMOS 传闻里出现。

## 2026-12-21 深夜：M10（七情六欲 · 不接模型的“魂”）

### 设计（不接模型，纯规则，确定性）
- 新增 `QY.Mood`：`FEEL_KEYS` 七情（喜 怒 哀 惧 爱 恶 欲）、`DESIRES` 六欲（食 财 名 权 安 情）、`NPC_TEMPER` 每人天生底子（父亲沉厚 / 母亲温细 / 石伯持重 / 阿蘅清直 / 货郎圆滑 / 闻人朔冷峻）。
- 情绪随事件起落（feelEvent）、每日回落到天生底子附近（driftMood）。
- 念头 `thinkOf(App,n)`：由「天灾人祸 + 七情当前值 + 六欲 + 关系」推出一条「心里话」，用 `WorldEvents._hash(角色:日)` 做确定性选取，**不掷骰**；念头还会轻度反哺情绪。
- `tickMood` 每日结算（挂在每日世情之后），`moodDay` 防重入；NPC mood 随 packActor 自动存读档。
- 对话只见「此刻的心里话」：`say()` 追加 `moodLine`（含 性格 + 当前最盛之情 + 念头），不会泄露全部数值；`emoDialogue` 按情绪给寒暄加不同话。

### 交互与自主行为
- 关系面板（人情）每人多一行：状态 · 年龄 · 此刻情绪与念头。
- 石伯、阿蘅对话加「按情绪的追问」按钮（近来为何发愁 / 脸色不太好）。
- 自主行动：哀/惧 ≥65 时 劳作时段改为「闭门独坐」（回家）；喜 ≥70 时 改为「信步」（去药草附近走）。遇玩家仍会停下侧身。

### 测试与部署
- 新增 `wmood.js`（模块存在、七情 7 项、六欲 6 项、同一天念头可复现、事件推情绪、tick 记日、moodLine、大旱生旱情念头、人情面板含情绪、存读档保 mood）全过；旧 harness 全绿。
- sha256 见下（部署后）。
- M10 部署：sha256 `c5f166e637cdf8110fc17beaf602fd493fa5bf2a0663e32d7ab91ce24d089984`（675,840 B）

## 2026-12-21 更晚：M10b（七情六欲按中医/儒家 + 六根六欲 + 佛教六欲观感 + 记性）

### 改了什么
- **七情改为中医/常用**：喜 怒 忧 思 悲 恐 惊（`FEEL_KEYS=['xi','nu','you','si','bei','kong','jing']`）。旧档里 哀→悲、惧→恐、爱→喜、恶→怒、欲→意 自动迁移（`moodOf` 里做迁移并清掉旧键）。
- **六欲改为六根**：见 听 香 味 触 意（`DESIRES`：眼所见色、耳所闻声、鼻所嗅香、舌所尝味、身所触触、意所起法）。
- **佛教六欲做成观感层 `look`**：色欲、形貌欲、威仪姿态欲、言语音声欲、细滑欲、人想欲（`SIX_LOOK`），每人一份，影响「他看你顺不顺眼」与念头（如「又想起那个人了」）。六根六欲是「驱动」，佛教六欲是「对谁动心」的观感——两套并存不冲突。
- **记性 `memory`**：`remember(n, kind, text, day)` / `recall(n, kind)`，最多存 12 条、同类同事重复出现则累加 v（封顶 6）。已埋钩子：
  - 误伤旁观者 → 记「伤 · 被你一剑扫中」+ 惊/怒情绪
  - 偷袭、问剑台交手 → 记「伤」+ 怒
  - 与货郎买卖 → 记「往来 · 你卖给他/从他手里买了X」
  - 每日寒暄 → 记「谈 · 你今日来同我说过话」+ 关系+1
  - 父亲/阿蘅送礼 → 记「给 · 塞给你些家什 / 给了你两株凝露草」
  - 世情事件给关系加成 → 记「恩 · 事件原文」
- **念头**里加入记性分量（记仇/念恩会提高被选中的权重）和观感分量；`moodLine` 末尾附「记得：…」。
- **人情面板**每人一行多出「记得：…」（最近 3 条，重复的标 ×N）。
- 自主行动阈值适配新键：悲/恐 ≥65 → 闭门独坐；喜 ≥70 → 信步。
- 修复：`remember`/`thinkOf` 用 `App` 但 Hearth 作用域里没有该变量 → 改用 `window.__qingya` / 形参。

### 测试与部署
- `wmood.js` 扩展：七情键就是中医七情、六欲键就是六根、记性累加与取回、记仇会进念头、观感六项、人想欲高会出念头、旧键迁移正确。全过。
- 全部既有 harness（wcausal/wworld/wquest/wshop/wloot/wprompt/wprompt2/wsave/wtime/wm7/wstuck/wff/wfix/wcombat/wplot/wplot2/wtrade/wspin/wbg/wclan）全过。
- 部署 sha256 `2351b74e9b6977aa6b9f178ffa786e9175f68da395e520a797591bc70bb85496`（682,020 B）。

## 2026-12-21 深夜二：M11（境界难度 + 字体缩小 + 白框）

- **境界难度（照逆天邪神的玄关/瓶颈）**：
  - `cultNeed` 改成凡体逐境 +60（初玄 96 → 君玄 576），神元起 `1800 / 3600 / 6200` 大幅上行；`cultDaily` 由 4.2+0.05i 降到 2.2+0.03i，一天只够「一两个玄关」。
  - 闭关自动破境只对 初玄→入玄 保底；`realmLayer>=2` 之后每次破境先掷一次 `breakthroughChance`（受根基/心性/悟性/根骨/神魂/心境/入魔/灵根/道悟/静地/伤势影响），失败则修为散 45%、入魔上涨、停下来。`breakthroughChance` 增加 `本境底蕴` 负项（第 1 境 -0.12，第 2-3 境 -0.06，4-6 境 +0.02，7+ +0.10）。
  - 闭关报告把「冲关未成，修为散了些」写进日志。
- **交互字体缩小**：多候选 `#prompt.multi` 的 `.ptxt 12.5→11px`、`.psub 10.5→9.5`、`.pmark 10→9`、`.pfoot .key 17→15`、`.phint 10→9`；触屏 `#prompt` 字号 14.5→12；对话框 `.dlg-text 14.5→12.5`、`.opt 13.5→12`、`.dlg-name 17→15.5`。
- **「白框」**：截图在当前模型读不了（无图像输入），但按像素坐标（1144–1653 × 1000–1204 的一条淡黄绿描边）判断，最像角色被选中的**可交互光环**（`drawActor` 里 `opts.targeted` 的双圈，外层 `rgba(255,244,206,0.55~0.8)`，两圈叠在草地上发白）。已把它改成单圈、线宽 1.5、金色 `rgba(226,201,138,0.30~0.46)`，不再发白。
- 新增 `wrealm.js`（瓶颈递增、神元门槛远高、每日修为个位、入玄后冲关有概率）；全部 harness 通过。
- 部署 sha256 `0a2eb45899a948d23f3f72ac2f0ebc63e6b17c3d1d860deaafc9c386047898c6`（683,362 B）。

## 2026-12-22：M12（玄关天生 + 入魔分层与善恶两面）

用户纠正两点「设定不对」：
1. **玄关不是攒出来的**，是**与生俱来**的根骨关口；后天多开玄关只有极少的路：大机缘、神道医圣（邪心圣手）出手（一次不过一两个）、跨入神道。之前那版「攒满修为白给」错了。
2. **入魔不只是降修为**：分轻重——轻则修炼变慢甚至原地踏步，重则彻底**堕魔**、被人唤作「魔人」；且**入魔分善恶**：恶之魔（披着羊皮的狼）／善之魔（披着狼皮的羊，参考劫天魔帝、云澈）——所给的选择不同。

本轮改动：
- 新增 `innateGates(stats, linggen, luck)`（根骨×悟性×神魂×气运×灵根品级→这一世能开的玄关数，6..30）；`life.gates` 随创角写入；旧档 applySave 兜底补出。
- `cultNeed(layer)` = 6 + (layer-1)*3（每境要叩开的玄关数，初玄 6 关）；`gateMaxLayer(life)` 由 gates 定境界上限；闭关破境的 while 里加了「(layer-1)*3 <= gates-3」的封顶判断；开满就明说「玄关已尽，再叩也叩不动」。
- `openGate(life, n)` 供大机缘/神道医圣调用（封顶 30）。
- **入魔分层** `DEMON_TIERS`（0 清 / 1 微澜 35+ / 2 心魔缠身 55+ / 3 深陷魔道 70+ / 4 堕魔 88+），`demonTierOf` / `demonPenaltyOf`（修炼倍率：1 / 0.85 / 0.45 / 0 / 0.2，善之魔 ×0.8 拖累轻些）；闭关结算里 `gain *= demonPenaltyOf(life)`，并同步 `life.demonTier`；`breakthroughChance` 的入魔项加严（≥2 层另扣 0.10）。
- **入魔善恶**：`demonNatureOf`（karma≥0 善 / <0 恶）、`demonNatureLabel`（`深陷魔道 · 披着狼皮的羊`）。
- **入魔后选项不同**：`say()` 里加 `demonChoices(npc)`——恶之魔出「威胁」「动了杀心」等阴狠选项（入魔↑、人情↓、karma↓）；善之魔出「不想变成那样」「别怕，我不会伤你」「可这世道不容我」等（可退回正路）。归到父/母/石伯/阿蘅/货郎等的对话都会走到。
- **人物面板**：显示玄关数、入魔层名、入魔修炼拖累倍率。
- 新增 `wrealm.js`（旧版按上一套数值写的，本轮重写）：玄关递增、天生玄关、境界上限、openGate、入魔五层、修炼倍率、善恶两面、存读档、旧档兜底；全部 harness 通过。
- 部署 sha256 `2e9f88bbefcd753645f45f105ab87c497a312dbadbd04d41942837be193b4581`（692,330 B）。
- 追加：奇遇 `gate`（大机缘）——山腹一线天光，闭目受之可 `openGate` 1~2 关（满 30 关后不再出现）；`onlyGatesFull` 筛选项。
- 最终部署 sha256 `a99c5758f5397716c7c8aa1eb7c18745b2bf776cfc1c182f45639960d9fb3b8d`（693,636 B）。

## 2026-12-22：M13（纠正：玄关=修行天赋/速度，不封境界上限；入魔难褪）

用户三处纠正：
1. 玄关是**修行天赋**，玄关多少影响**修炼速度**，**不是境界上限**（之前用 gates 封上限错了）。
2. 入魔值**不可能靠一两句话降下来**；已成魔者（尤其恶之魔、血债累累者）魔气几乎洗不掉。
3. 机制要**参考逆天邪神设定与现实生活逻辑**，不要游戏套路。

改动：
- 玄关改为「速度」：`gateSpeedMult(life) = 1 + (gates-6)*0.03`（30 关 ×1.72、6 关 ×1.0）；`cultNeed(layer)=100+60*(layer-1)`（修为是功夫量，与玄关无关）；`gateMaxLayer` 已删；闭关破境 while 去掉玄关上界条件；`medGainPerDay` 与闭关 `gain` 都乘 `gateSpeedMult`；突破概率里去掉了玄关项；人物面板文案改为「玄关＝修行天赋，关越多练得快」。
- `place in rollLife` gates 注释更正；`innateGates` 上限 40（原 30），`openGate` 上限 40。
- 入魔难褪：新增 `addDemon(life, v)` —— 减魔按当前层数与善恶性质衰减：未成魔（0/1 层）可磨一点；心魔缠身（2 层）×0.25~0.3；深陷魔道（3 层）善魔 ×0.10、恶魔 0；堕魔（4 层）善魔 ×0.05、恶魔 0。`lifeMod`／世情事件里的 demon 增减改走 `addDemon`；闭关心魔回退在 ≥3 层时只剩 ×0.05；突破成功洗魔只对未深陷者有效。善之魔对话里的「我不想变成那样」「别怕我不会伤你」不再一键减魔，改为 `addDemon` 后的真实结果（多半纹丝不动并提示）。
- 新增 `wgate.js`（玄关=速度、无上限封顶、修为需求、入魔各层难褪）；`wrealm.js` 同步改成新语义；全部 23 个 harness 通过。
- 部署 sha256 `d775ebf003adc58a8ebd9d1825b1b2719e8f3f105ff3e7437fce920ba1a2fc51`（695,367 B）。

## 2026-12-22：M14（玄关上限 56 = 天灵神脉，补《逆天邪神》设定）

- 玄关上限 40 → **56**（`MAX_GATES`）；`gateGrade(g)` 脉阶：<10 寻常、10+ 下品、20+ 中品、32+ 上品、48+ 天灵脉、**56 = 天灵神脉**。
- 人物面板玄关行显示脉阶与速度倍率，并写「满 56 关成天灵神脉」。
- `innateGates` 重新校准：多数人 20~30 关（p50≈26），天灵神脉只极稀有（千分之二概率 54/56 关，参考云澈七日为夏倾月打通 54 玄关成天灵神脉）。
- `wgate.js` 补 56 玄关、天灵神脉、54 关、脉阶、速度断言；`wrealm.js` 封顶断言改 56。全部 harness 通过。
- 部署 sha256 `d8f1d5f6…`（见下方本次 sha）。

## 2026-12-22：M15（闭关修为不涨修复 + 闭关进度显示 + 空手/空地出手 + 真正偷袭）

- **闭关修为不涨（严重 bug）**：settleMeditate 里裸调 `demonTierOf/demonPenaltyOf`，这两个定义在更早的 IIFE（只挂在 QY 上），跨作用域 ReferenceError 被 wakeSleep 的 try/catch 吞掉 → 闭关结算整个没执行。改用 `QY.demonTierOf/QY.demonPenaltyOf`；attemptBreakthrough 里同类的 `demonTierOf` 也改成 QY 调用。
- **闭关所见**：Ritual.updateMeta 给闭关加上「修为 当前/所需 · 将涨约 +已得/全程」，被魔气拖累时注明。
- **空手与空地出手**：WEAPONS 加 `fist`（拳）原型；未握兵时 startWorldFight 用 fist 开打（不再强制拔兵），结束后恢复原兵器；附近无人时按 J 原地空挥（空挥特效+音，不开战）。
- **偷袭**：Combat.start 里 ambush 直接进 fight（introT=0，不再等「还未开赛」），对手先空手（armed=false），回过神（ambushT 归零）才亮兵。
- 测试：新增 `wm15.js`（闭关涨修为、闭关进度、拳、空地、偷袭即战）；全套 24 个 harness 通过。
- 部署 sha256 `c22d0ff2…`（见下）。

## 2026-12-22：M16/M17（睡处链路 + 惊醒 + 真机排查发现两个触屏致命 bug）

### M16 睡大觉环境链路 + 惊醒
- `sleepPlaceNow()`：按玩家所在判定睡处—— HOME 半径 2.4 内「自家」；井/槐树/学堂 6.5 内「睡大街」；其余「露宿」。
- 睡眠菜单顶部显示当前睡处，睡下时记 `App.sleep.place`；`wakeSleep` 走 `settleSleepPlace()` 结算：睡大街按乡邻人情均值（`villageRepute()`）扣人情，露宿有风寒/被偷/遭兽等后果。
- `tickSleep` 加惊醒判定：仅「非自家」睡处生效，按 距离 × 睡眠深度(露宿 0.55/大街 0.8) × 是否朝你 计算概率；未设 place 时默认按自家处理（否则会误伤旧测试/程序化调用）。
- 新增 `wm16.js`；`wtime.js` 因惊醒误判一度失败，已由「默认自家」修正。

### M17 真机（vivo 浏览器 / 横屏）排查出的两个 bug
1. **触屏判定失效**：原判据 `matchMedia('(pointer:coarse)') && !matchMedia('(hover:hover)')`，vivo 浏览器同时报 `hover:hover` → 整台手机被当成桌面端：`body.touch` 未加、摇杆与战斗触屏键不出现、顶部还显示 WASD 键位提示、探索「出手/握兵」按钮被 `armed||nearNpc` 条件隐藏（于是「空地出手」在手机上根本按不到）。
   - 改为 `maxTouchPoints>0 && (pointer:coarse || !hover:hover)`，并加兜底：首次 `touchstart` / `pointerdown(pointerType==='touch')` 强制切入触屏模式。
2. **触屏下探索按钮常驻**：`show` 条件加 `|| UI.isTouch`，否则近前无人时无按钮。
- 真机确认可用：游戏在 vivo 浏览器正常加载、创角卷轴与 HUD 正常、横屏布局正确、刷新后自动存档恢复并弹「离世」结算、修复后 `握兵`/`出手` 按钮出现在无障碍树中。
- 仍未在真机确认：点「出手」后的空挥 toast/拳风（当前模型无图像输入，无法看画面；toast 仅 2.4s，截图链路太慢）。空地空挥与拳战逻辑已由 `wm15.js` headless 覆盖。
- 部署 sha256 `a4bcf003f7c88cceef9a3c2e…`（707,130 B）。

## 2026-12-22：M18（探索招式系统 + 触屏按钮改用 pointerdown）

- 用户反馈「点出手没反应」。查明两层原因：
  1. 空挥只有 0.18s 闪光 + 一行小 toast，肉眼近乎看不见；
  2. 探索按钮只绑 `click`，真机上 click 可能被指针捕获吞掉（战斗触屏键用的是 `pointerdown`，所以那边一直好使）。
- **探索招式（新）**：`EX_MOVES` 六式——轻击(体6/0.30s)、重击(体16/0.85s)、剑气(体8+真18/1.30s)、归元(体4+真26/2.60s，回 6% 气血)、身法(体12/0.70s，前冲0.9格)、轻功(体20+真10/1.40s，腾空+前跃1.35格，z 轴正弦起落)。
  - `doExploreMove(id)` 统一扣消耗、置冷却、放特效（slash/spark/ring/heal/leaf）、出声、出 toast；`tickExMoves(dt)` 在 `updatePlayerExplore` 里回体力(16/s)、走冷却、推进滞空。
  - `openExMoves()` 招式面板（六式卡片，冷却/气力/真气不足自动置灰），入口：探索按钮「招」、键盘 K、`data-qy="exmove:<id>"`。
  - 探索「出手」按钮 = 轻击（不再只是空挥）；`App.exSt` 为探索体力（0..100）。
- **触屏点击**：`#exploreActions` 改绑 `pointerdown`（preventDefault + stopPropagation）并保留 click，用 500ms 时间戳去重，避免真机 click 被吞。
- 新增 `wm18.js`（六式可用、消耗、冷却拦截、归元回血、身法位移、轻功滞空与落地、气力/真气不足拦截、面板渲染、体力回复）；全套 26 个 harness 通过。
- 部署 sha256 `3fcac4ecd0386cadd8ee6b91…`（716,556 B）。
- 待办：真机上复验「出手/招」按钮（当前模型无图像输入，只能靠用户点一下反馈）；3D/多人对战的血条形态留待战斗规模变大时再定。

## 2026-12-22：M19（剑法系统：四母八法 + 剑位连招 + PC 底部招式栏）

- **按中华古剑术建模**（已查证）：四母剑＝击、刺、格、洗（古《剑经》四字诀）；八法＝砍、撩、抹(摸/摩)、刺、抽、提、横、倒（吴殳一脉《剑法要略》，原句「刺与古法同，抽即含洗意，提即有格意，横倒皆用击意也」）。注：用户原写作「揭」，典籍作「提」。
- `SWORD_MOTHERS`（四母，含劲力/弧/距离）+ `SWORD_EIGHT`（八法，各有 wind/act/rec、耗气力、伤、弧、reach、进退步 dx、手法要诀）+ `SWORD_OTHER`（归元/身法/轻功）。
- `useSwordMove(id)`：扣气力/真气、置冷却、按母剑给弧与色、按八法给幅度、执行进退步、出特效与声响、播报「X · Y母 · 要诀」。
- **气力**：`swordStaminaMax() = 80 + 根骨×2 + 心性×1.5`（约 97~115），回复 15/s；气力上限决定剑位长度 `swordSlotCap() = floor(max/26)`（1~6）。
- **剑位（连招）**：`setSwordCombo([])` 自组，`playSwordCombo()` 依次打出，`tickSwordChain` 按各式的 wind+act 间隔推进。
- **PC 底部招式栏**（`#swordBar`，天刀式横排）：4母/8法 + 术法身法共 11 格 + 剑位 + 编式；每格有冷却遮罩（自下而上）、气力不足变灰、底部气力条（`--swst` 掩码）。
- 键位：1-8 八法、9/0/- 归元/身法/轻功、空格打剑位、Tab/K 开编式；探索「出手」按钮＝砍。
- 移除旧的 M18「招」弹窗与 EX_MOVES；`wm18.js` 停用，新增 `wm19.js`（24 条断言）。
- 全套 27 个 harness 通过；部署 sha256 `…`（见下）。
- 部署 sha256 `44ae0dd769ea031fb57d82a7…`（726,273 B）。

## 2026-12-22：M20（气息压制 / 隐藏气息）

- **气息压制** `suppressAura(mode)`：四种模式——所有人 / 敌对（人情<30 或记着「伤」）/ 自己人（人情≥55）/ 所选之人（先 `openAuraPick()` 选人，再点一次才压；没选人不放）。
  - 成本：真气 `6 + 气息×0.08`；效果持续 60 游戏分钟：目标标记 `cowed`，被压者「避让」退开 3.4 格、记一条「你以气息压过我」、人情掉（自己人 -1，其余 -3）。
  - 压不压得住看境界差：`gap = 外显境界 - 对方境界`，≤ -3 时「如石沉海」不生效；情绪 `kong +14+gap×2`。
- **气息强度** `auraPowerOf` = 外显境界×10 + 真气占比×12 - 伤势×4 - 入魔×0.05。
- **隐藏气息** `concealAura(level)`：只能藏在自身境界以下（传 ≥ 本境即视为不藏）；`effRealmOf()` 给外界看到的境界；`isConcealed()`。
  - 好处：偷袭 `ambushReaction` 里按境界差 ×(1+drop×0.16) 拖慢对方反应（上限 1.6）；人物面板显示"气息收敛：外显 X（本境 Y）"。
  - 代价：藏得比自身低 3 境以上，每秒耗真气 0.12×(drop-2)，真气耗尽自动泄底。
- 入口：暂歇菜单「气息」、键 V；UI 为 `openAuraMenu()`（四压制 + 逐境隐藏选项）。
- 新增 `wm20.js`（24 条断言）；另修 wm19 一处偶发失败（气力上限随角色浮动，测试逐式补满再验）。
- 全套 28 个 harness 通过；部署 sha256 `4e46d987dc632c4df8c062f4…`（737,472 B）。

### 下一轮设计结论（已与用户讨论）
- **格挡不采用「纯手动拆招」**：2.5D 小人体型下派的辨识度不够，纯手动等于要求玩家读帧。
- 采用**分层**：① 按住格挡＝系统按当前兵位自动以最合适的一母迎击（下意识）；② 看准后按指定一母/一式去接＝拆招，接对破势+反震、接错被打穿；③ 闪身/退步（抽、倒自带退步）。
- **法术格挡**：真气可挡，境界差不大基本挡下，跨大境挡不住。
- 待实现：把剑法/八法接入真实交手结算（现在战斗仍是旧三段连击）。

## 2026-12-22：M21（分层格挡·拆招 + 气息消耗修正）

### 气息消耗（按用户要求修正）
- 气息压制：真气消耗 `6 + 气息×0.08` → **固定 1 点**（几乎可忽略）。
- 隐藏气息：**不再耗真气**。改为极轻的“屏息”磨损 `concealWear`：只有藏得比本境低 5 境以上、且久久不收（约 20000 秒量级）才会自动泄底。

### 分层格挡（用户已确认的设计）
1. **格（下意识）**：按住格挡，`_counterFor(来式)` 自动挑一母迎击；对上时格挡伤害×0.72、架势损耗×0.82、体力×0.8（对 NPC 为 0.86）。不必手动拆。
2. **拆（有意识）**：战斗中按 **Z＝击 / X＝刺 / C＝格 / V＝洗**，开出 0.26 秒拆招窗口（冷却 0.34s）。
   - 拆对（命中 `COUNTER_OF`）→ 架势伤害 34/40、打断对手、1.35 秒反击窗口、破绽。
   - 拆错 → 伤害 ×1.35、架势 ×1.25，门户大开。
3. **闪/退**：沿用原有闪避与「抽/倒」自带的退步。
- 相克表：砍/倒/提→击，抹/横→洗，撩/抽→刺，刺→格。依据是“看线不看名”：劈下来用点腕、扫过来用洗带、直捅用挑开。
- 攻方每次出手都会带 `anim.mv`（八法之一），由 `_pickMv()` 按兵器决定：剑→刺/撩/抹/砍，刀→横/抹/倒，枪→刺/倒，拳→抹/砍。
- 新增 `wm21.js`（19 条断言：相克表、拆准/拆错、自动格、兵位对上更省、攻击带式）。
- 全套 27 个 harness 通过；部署 sha256 `578a5b7889eff4db14ee1b87…`（742,348 B）。

### 未做（下一步）
- 法术格挡（真气挡，境界差不大即可挡；跨大境挡不住）。
- 战斗里玩家主动出招仍走旧三段连击（light/heavy），尚未直接调八法；探索侧已可用八法。

## 2026-12-22：M22（世界交手取消开赛 + 敛息零消耗 + 分层格挡）

- **世界交手一律没有「开赛」阶段**：`Combat.start` 里 `noIntro = ambush || instant || worldDuel`，一进场即 `phase='fight'`、`introT=0`；问剑台那种摆开的比试才保留 1.55s 起手礼。
- **探索「出手」= 直接偷袭**：`attemptExploreAttack` 改调 `startWorldFight(best,'sneak')`（此前默认 `'tell'`，导致按下出手先被 1.55 秒开赛卡住、还弹「还未开赛」——这是上一轮漏修的真实原因）。
- `requestPlayerAction` / 阻挡原因对世界交手中的 intro 兜底放行。
- **隐藏气息零消耗、永不自行泄底**：删掉 `concealWear` 计时与真气扣除；用户明确要求「伪装可以永远维持」。
- 分层格挡（M21 已落）：按住=自动按兵位挑一母迎击；Z/X/C/V=击/刺/格/洗 拆招，拆对破势+反击窗，拆错伤害×1.35。
- 测试：新增 `wm22.js`（出手即偷袭、无前摇、立刻能出招、先礼也无前摇、敛息零耗且不泄底）；`wm20` 改为断言「永不泄底 / 零消耗」。全套 29 个 harness 通过。
- 部署 sha256 `54e9a9ed5c8c0267947dcfbe…`（742,464 B）。

## 2026-12-22：M23（招式/气息点击全链路修复）

- **根因**：`[data-qy]` 点击分发位于主 IIFE，而剑法/气息函数在另一层作用域。所有分支都在直调 `swordCombo / setSwordCombo / suppressAura / concealAura / openAuraMenu / openAuraPick` → 运行时 `ReferenceError` 被静默吞掉，表现为「点了完全没反应」。改为一律 `App.*` 调用。
- **数字键从未绑定**：补 `1-8`（八法，按 SWORD_ORDER）、`9` 归元、`0` 身法、`-` 轻功、`空格` 剑位起手。
- **剑位面板**重做为专用样式（`.swp-*`），不再是商店式 `pick-grid`：顶部气力/剑位进度、剑位槽可点撤、招式按四母分组。
- 补 `swdel:` 分支；`swplay` 起手。
- 键位提示更新为 `1-8 八法 · 9·0·- 术法身法 · 空格 剑位 · K 武学 · V 气息`。
- 测试：新增 `wm24.js`（走真实 document click 分发验证 swadd/swdel/swclear/auraopen/aura:*/conceal:*）、`wk.js`（走真实 keydown 验证各键）。全套 31 个 harness 通过。
- 已知未做：**交界面的「天刀式」对战布局**（战斗 HUD 仍是旧版），下一步做。

## 2026-12-22：M24（键位重排，对齐用户设定）

- **TAB / X**：握剑 ⇄ 收剑。握剑时 1·2·3·4·Q·E·R·F = 八法（砍撩抹刺抽提横倒）；收剑时 **E 回到交互**（握剑时 E 为「提」）。
- **Shift**：按住 = 奔跑（速度 ×1.65，耗气力 5/秒）；**单击（<0.25s）= 身法一错**（位移）。
- **空格**：跳跃（原地纵起，`App.exLeap`）。
- **CapsLock**：切换常用走/跑（`App.runMode`），不必一直按 Shift。
- **5·6·7·8**：快捷用药（凝露草/金疮药/回气丹/干粮）。
- **G**：剑位起手（空格让给跳跃）；**K** 武学；**V** 气息；**M** 舆图（新增 `openMap`，用固定锚点出图并标玩家红点）。
- 键位提示条同步更新。
- 测试：`wk2.js` 走真实 keydown 验证 TAB/八法/E 语义/5-8/Shift/空格/CAPS/M/K/V；旧 `wk.js`（1-8 不握剑的旧假设）删除。全套通过。
- 部署 sha256 `388e7009741b53ce55f31cab…`（751,192 B）。
- **3D 才做的键位**（左键八法/连招、Shift 蓄力缩地成寸与准心、TAB+1/2/3 换武器与时缓、`~` 附真气）留待 3D 阶段。

## 2026-12-22：M25（战斗布局 + 跳高 + 交战八法）

- **跳高**：空格跳跃高度 26 → **8**；轻功滞空 20（`exLeap.h` 分开）。
- **交战可用八法**：战斗态键盘 `1 2 3 4 Q E R F` 放八法（`useSwordMove` 支持 `mode==='combat'`，近前判定后走 `Combat._resolveHit` 真结算伤害/架势）；`J` 剑气、`K` 重击、`Shift` 闪避、`空格` 格挡保留；`Z/X/C/V` 拆招保留。
- **天刀式布局**：敌信息条从顶部居中移到**右上角**（`#combatTop` right:18/width 330）；玩家气条从底部居中移到**左下角**（`#playerBars` left:16/width 420）；招式栏在战斗态上移让位（`body.in-combat #swordBar{bottom:96px}`）且战斗中也显示；`#pbSkills` 补一行八法键位说明。
- 测试：新增 `wm25.js`（跳高 8/轻功 20、交战中 1 键出「砍」真掉血、J 仍放剑气）；全套 32 个 harness 通过。
- 部署 sha256 `702232c17776cdf0329e4b04…`（751,882 B）。

## M26 · 交战键位收敛（2.5D 定稿）— 2026-12-23
- **拆招改回「自动」**：取消 Z/X/C/V 手动选母拆招键（上一版 M21 自加码，与用户预期不符）。
  现在：**按住空格＝格挡**（系统按来势自动挑母，`_counterFor`）；**轻点空格＝弹反**（`parryUntil` 窗口）；**Shift＝闪避**；**9＝归元诀**。
  - 自动挑母命中时：减伤 ×0.72、架势 ×0.82、体力 ×0.8，并浮字「拆 · X母」。
- **流云剑气 / 重击 从 2.5D 战斗界面撤下**（归入 3D 待办：`~` 附真气后打出剑气；长按左键 1 秒蓄力重击）。
  战斗技能条只留：格挡/弹反（空格）、闪避（Shift）、归元诀（9）。
- 战斗键位：`1 2 3 4 Q E R F` = 八法；空格=格挡/弹反；Shift=闪避；9=归元诀；Esc=认输确认。
- 关键点：世界交手 `phase` 一进场即 `fight`（无开赛前摇）；`useSwordMove` 支持 combat 态，八法真走 `Combat._resolveHit`。
- 测试：新增 `wm26.js`（界面已无流云剑气/重击、1 键八法掉血、Z/X/C/V 不再触发拆招、空格按住格挡/松开收势、自动挑母浮字与减伤、Shift 闪避）。
- 部署 sha256 `de5e7f50e02c028fc7da92ec…`。

## M27（2026-12-23）空格=跳跃、右键=格挡
- 修正 M26 的键位误解：空格恢复为**跳跃**（探索/交战通用，腾空 h=8），**右键按住=格挡、按下瞬间=弹反**（`mousedown button===2` / `mouseup`，全局 `contextmenu` 屏蔽）。
- 交战帧循环允许腾空（`App.exLeap` 在 combat 中 tick，不再强制 `p.z=0`）。
- 卷首操作说明与技能条提示同步更新（右键格挡 / 空格跳跃 / 八法键位 / TAB 握剑等）。
- 测试：`wm26.js` 更新为 15 条（含空格跳跃、右键格挡/收势、自动挑母浮字），全套 34 个 harness 通过。

## M28（2026-12-23）因果后果做实（用户定优先级 ②）
- 新增 `QY.Effect` 后果模块：
  - **天灾日结**（每日一次）：加征→真扣银两（有产业按基数抽…交不起记欠税）；疫病→村中按名单轮人病倒；旱→田庄标记减产；丰年→税轻一档。
  - **疫年**：货郎/铺面药价 ×1.6（治药）+ 药效 ×0.6（`useItem` 的 `medMult` 折价）。
  - **加征**：铺面日结被官府抽走两成半（在线 `shopSettleOne` 与离线 `settleOffline` 同规则）；离线报告写入 `worldNotes` / `demonNote` / `taxCut`。
  - **年结**：田庄田租按年交 12 两（旱年加派、丰年减）；旱/丰年各有说法。
  - **入魔社交后果**：每日期人情按层级掉（越深越没人亲近）；村人见你退开（keep 距离 1.9/2.5，会往后退）；`say()` 对话开场补一句避让；交互提示改口「他有些躲着你」；跨入深陷魔道时村正问话（一次）；入夜（酉~寅）深陷魔道/杀孽重时夜里有人上门（村正或闻人朔）。
- 跨作用域：`QY.estateList` / `QY.estateAt` 暴露供 Effect 用；`nightVisitor` 时辰改用 `timeInfo().shichenIdx`（原按 `info.shi`+`SHICHEN.findIndex` 写错，已修）。
- 测试：新增 `wm28.js` 16 条（加征扣钱/欠税、疫病病倒、药价与药效、入魔人情、村正问话、夜访、丰/旱因子）；全套 35 个 harness 通过。

## M29 · 人心 + A 案第一步（小传 / 立场秤 / 意图 / 留痕）— 2026-12-23
- 用户信任点：「人心不是黑白分明的标签，而是一杆随利害摇摆的秤」——恩义与私心并存、进退两难。
- **人物小传** `QY.Heart.BIO`：石伯/阿蘅/闻人朔——写「所求·所忌·秉性（义/利/胆的秤砣）」，不写好人坏人。
- **立场秤** `weighHeart(n, App)`：总账 w ∈ [-1,1] = 人情（关系+记性）× 势力（境界差）× 局势（天灾/被官府追）× 秉性（义-利）；输出 `stance`（搭把手/不吭声/两难/落井下石）、`parts`、`why`。
  - 关键：0.08~0.28 这段是「不吭声」——认得清是非却弯得下腰；不是恶，是取舍。
- **心里话** `heartLine(n)`：讲取舍，不暴露数值；`say()` 追加一句姿态（点头/转茶碗/避视线）。
- **意图** `intentOf(n)`：念头 → 打算（搭把手/观望/两难/另作打算），带理由。
- **留痕** `noteWitness(App, act, targetId, value)`：当众做事，旁人记一笔（`flags.heartWitness` + `Mood.remember`）。
- **人情面板** 新增「人心（立场一览）」：把秤上的四笔账列出来（人情/势力/局势/秉性），玩家看得见他为什么这么站。
- 测试：新增 `wm29.js` 20 条（秤数、四笔账、人情涨→偏、记性恩/伤、疫年局势变、境界差、心里话、意图、留痕、面板汇总）；全套 36 个 harness 通过（wworld 偶发一次，复跑 3 次全过）。
- 部署 sha256 `b29ae8b8…` 前当前 sha 见下。
f3e7b606170448bd3fe7d817

## M30 · 收起数值、改看迹象（人心不外露）— 2026-12-23
- 用户要求：人情/势力这类数值不该让玩家直接看见——要像现实一样靠看、靠听、靠感受去判断。
- **人情面板**：去掉关系进度条与「42 · 面熟」数字、去掉「他们彼此之间：67」、去掉记性「×2」计数；
  - 关系改为定性说法（`relWord`：拿你当自家人 / 信得过你 / 与你亲近 / 点头之交 / 见面眼熟 / 生分）；
  - 彼此关系改为 `pairWord`（走得近 / 常来常往 / 说得上话 / 点头之交 / 生分）。
- **人心一栏**：`heartSigns(n)` 只给看出来的神气（「话里透着热络，眉宇间喜气未散」/「话头收着，不搭腔」），不列四笔账、不给数字；
  `summary` 只回一个取舍词（内部/测试用）。
- **读心** `moodLine` 收紧：不再报「性格标签 · 此刻喜最盛 · 念头类型」，改为神情描述（眉梢带笑/眉宇微沉/若有所思…，强度≥62 用重一档说法）+ 一句心里话 + 他记得的事；不报任何数值。
- **算式收紧（严谨）** `weighHeart`：每项明确定义与夹紧——人情 ±0.85、势力 ±0.45、局势 ±0.27（修正了「重利者遇灾反而靠近」的符号错误，并给弯腰项 `bend` 阈值 0.30 后才生效）、秉性 ±0.22；合计 clamp [-1,1]；无随机，同状态必同结果；阈值 ±0.28 / ±0.08。
- 测试：`wm29.js` 扩到 32 条（迹象无数字、同状态同结果、边界/分项上限、关系单调、重义者遇灾不退 vs 重利者退），全套通过。
- 部署 sha256 见文末。
5b7265eb48e2042d7e002593

## M31 · 互动选项体系（按关系档次开合，六类齐全）— 2026-12-23
- 新增 `QY.Talk`（主菜单 → 分类子菜单 → 结果三层的 dialog）。
- 六类：**言谈**（说说话/道好/打听村里/问他怎么看你/问来历/问心事/打听山外/打听旁人）、
  **人情往来**（赠礼/借银/还银）、**请托相助**（搭把手/请帮衬/邀约/讨教/求医）、
  **武艺切磋**（约战/问剑）、**恩怨情分**（道谢/赔罪/探病/结义）、**非常手段**（威胁/塞钱）。
- 门槛由 `rel` 换算的**档次**（生分/面熟/相识/亲近/信赖/至交）与状态（记性恩怨、伤势、银钱、欠账、是否至亲）决定；
  够不上的照列出来并写明原因（如「问他的来历（须到「相识」）」）——不是没有，是还没到。
- 所有结果落到真数据：关系、记性（恩/给/怒）、七情、银两、欠账、伤势、业报；原有 NPC 对话树保留在「言谈 → 说说话」。
- 测试：新增 `wm30.js`（主菜单六类、门槛禁用与提示、赠礼扣物涨人情、借银/还银/欠账、赔罪消怨、威胁降人情破业报、求医、切磋门槛）；全套 37 个 harness 通过。
- 部署 sha256 见文末。
5b9070a7308ccc2088f7e97b

## M32 · 互动/奇遇/赠礼修订 — 2026-12-23
- **撤掉 J 键攻击**：`KeyJ` 绑定与探索栏「出手」按钮一并移除（八法即攻击，握剑 TAB）。
- **撤掉交互提示里的「与其交手」**：`computePrompt` 不再加 `type:'attack'` 条目；
  交手改走互动菜单：`武艺切磋 → 约他切磋一场`（先礼，tell）；`非常手段 → 突起发难（偷袭）`（sneak）。
- **奇遇要有依据**：`maybeEncounter` 支持 `onlyIf(life, App)`；新增两条「歧途」奇遇：
  - `xinmo`（心魔低语）：仅当入魔≥35 或 业报≤-10；选择「循声而去」→ 入魔+4、修为+20、业报-2、记 `flags.tempted`；
  - `darkbook`（破庙残页）：仅当入魔≥55 或 已 `tempted`；照练 → 入魔+6、修为+30、业报-2。
  - 选了歧途之后，互动菜单「非常手段」里解锁 **顺水推舟（误入歧途）**：借此人信任成事，修为+24、入魔+5、业报-3、人情-5、记「不义」；每人对每人只一次。
- **赠礼改为鬼谷式三栏弹窗**：左人物（玉印圆徽/名/身份/神态）、中行囊物品格（选中高亮）、右物品详情 + 「赠出这一件」；走 `UI.openModal('raw', cls:'wide giftm')` 与 `data-qy="gift:sel:<id>"` / `gift:do`。
- 测试：`wm30.js` 扩到 50 条（J 键已移除、探索栏无出手按钮、提示无交手、偷袭门槛、歧途未起邪念时锁着/解锁后生效、赠礼弹窗三栏/换选/赠出/回对话）；`wm7.js` 改为验证互动菜单的偷袭与切磋流程。全套通过。
- **美化（子代理 ui-polish）**：赠礼弹窗补上 `.giftm` 专属样式（宣纸/木匣/玉印/金线角标/响应式），互动对话框重做（宣纸、金线内框、序号印徽、禁用态与 focus 态），仅改 `<style>`，非样式部分与备份逐字节一致。备份 `qingya.backup-m32ui.html`。
- 部署 sha256 见文末。
b83bbb12dc9157d907c0a231

## M33 · 修订（隐藏歧途 / 离线时长 / 商人买卖 / 偷袭即挥剑）— 2026-12-23
- **歧途选项隐藏**：`TALK_OPTS` 支持 `hide(n)`；`tempt`（顺水推舟）未起邪念时整个不显示，起过才出现。
- **离线报告时长带日/时/分**：新增 `QY.fmtGameSpan(days)`（例：半日 → 「12 时」，一日半 → 「1 日 12 时」，1 分 → 「1 分」），`showOfflineReport` 改用它，不再只写「走过 0 日」。
- **商人买卖**：`Talk.open(peddler)` 主菜单第一位直接给「货 · 买卖货物」，点开即原 `peddlerDialog` 面板（买/卖/打听/买消息）。
- **偷袭改为直接动手**：移除互动菜单里的「突起发难（偷袭）」选项；探索中（未交互、未约战）**握剑以八法挥向近前 NPC**，即直接进入世界交手并带 `ambush` 措手不及窗口，且这一剑立即结算伤害；至亲/亲近仍被挡。约战仍走「武艺切磋 → 约他切磋一场」。
- 测试：`wm30.js` 扩充（歧途隐藏/显示、商人入口、离线时长格式）；`wm7.js` 改为「握剑一剑砍上去 → 直接偷袭交手且掉血」。全套 37 个 harness 通过。
- 部署 sha256 `5350ed26184fbc715eaa123f`（833,395 B）。

## M34 · 桌面端界面整体优化（子代理 ui-desktop）— 2026-12-24
- **互动/对话（鬼谷八荒式）**：`.dlg-box` 宽 `min(720px,92vw)`、高受控可滚；选项改**两列网格**（奇数末项通栏），多选项在 292px 内滚动；人物小牌（青玉「言」印+名+身份）；底部粘性键位提示（1–9 选 / Enter 确认 / Esc 关）。
- **弹窗提示（鸣潮式）**：toast 移到 `top:106px`、小号深色毛玻璃条+菱形色点；banner 缩到 31px 更克制；上限 520px 长文可换行。
- **去手机化**：`#topbtns` 收成纸色工具条（38px 键，286×45）；时钟 178×45；`#logPanel` 上限 172 可滚；`#keyhint` 从左下（招式栏上方）不再与招式栏重叠；`#swordBar` 收小到 42px 格（616 宽）且战斗态不再上抬；`#playerBars` 战斗态 bottom:88；`#prompt` bottom:82 毛玻璃方键帽；modal 与内部网格 max-height+滚动；全局 `:focus-visible` 与 hover 反馈；触屏规则保留兜底。
- **修既有 bug**：新开档 `enterWorld` 没有创建招式栏（`ensureSwordBar` 在另一模块、`typeof` 为 undefined 被静默跳过）——改经 `App.ensureSwordBar/refreshSwordBar` 调用。
- 验证：只改 `<style>`，非样式部分与备份逐字节一致；`node --check` 通过；全套 37 个 harness 通过。备份 `qingya.backup-m34ui.html`。
- 部署 sha256 `…`（见下）。
ce03f16792cc2bbd1123f4dc

## M34b · 界面三处修正 — 2026-12-24
- **只做电脑端**：`UI` 初始化强制 `PC_ONLY=true`，不再因设备带触控而进入触屏模式（不切 `.touch`、不装触屏键/摇杆），避免“触屏本被当手机”导致决斗时右下角出现触屏键、招式栏被抬高。触屏 CSS 保留但不再触发。
- **招式栏落底**：`body.touch #swordBar` 由 `bottom:96px` 改为 `16px`（并 `body.touch.in-combat #playerBars{bottom:88px}` 防叠）。
- **TAB 只握剑/收剑**：招式栏「编」按钮标签由 Tab 改 **K**（标题同步）；TAB=X=握剑/收剑，K=武学·剑位编排。
- 部署 sha256 `83a282d8bca07c3045a9d713`。

## M35 · 山外世界骨架（静态）— 2026-12-24
- 新增 `QY.Outside`：6 处山外去处（青崖宗/临溪镇/青溪渡/威远镖局/回春药行/云安郡城），各有方位里程、简述、人物（名+身份+一句注脚）、营生、风闻（各 2 条）。
- `QY.Outside.open()` 总览；`detail(id)` 细看（人、营生、风闻）；明说“眼下路远，去不得”（后续演化/出行接口留待下一步）。
- 舆图（M）里加「山外去处」入口；暂歇菜单加「山外去处」按钮；货郎买消息偶数日会带入山外去处风闻。
- 新增 `wm35.js` 12 条断言；全套 38 个 harness 通过。
- 部署 sha256 `99a9f89d1499523a530fc199`（852,368 B）。

## M36 · 空格＝轻功 + B案（人心驱动行动）+ 剑位上限 — 2026-12-24
- **空格＝轻功**（按用户定稿）：探索/交战 `Space` → `useSwordMove('qinggong')`（提气前跃、滞空 20、耗气力 20 + 真气 10）；`exploreJump` 改为兼容壳；补 `9`＝归元、`0`＝身法；招式栏轻功格标「空格」；键位提示与卷首说明同步。
- **B案·人心驱动行动**（`QY.Heart.acts` / `QY.Heart.confrontVoices`）：
  - 每日（隔日）按立场秤做事：`搭把手` 且你有压力（入魔≥30 / 业报≤-8 / 有伤）→ 阿蘅送药来问、石伯/货郎把闲话岔开、其余照旧招呼（记「恩」、人情+）；`落井下石` 且你有压力 → 背后添话、人情−、记「怒」、`heartHarm` 累加；`不吭声/两难` → 真的不做事。
  - 村正问话时按秤表态：`搭把手` 者替你分说，`落井下石` 者添一句（人情 ±2），`不吭声` 者不出声。
  - 日志只报“谁做了什么”，不露数值；`heartActsDay` 防同日重复。
- **剑位上限**改为按气力＋真气上限一起推：`clamp(floor(气力上限/16) + floor(真气上限/30), 3, 10)`（原为 `floor(气力/26)` 上限 6，通常只有 3）。武学面板头部显示气力与真气上限。
- 测试：新增 `wm36.js` 12 条；`wm19/wm25/wm26/wk2` 同步更新；全套 39 个 harness 通过。
- 部署 sha256 `3f345a500c0ba24b34837e4d`（857,538 B）。

## M37 · 境界/道/玄气/气力/连招 重写（依三份用户文档） — 2026-12-24
- 由子代理 realm-rework 落地，规格 `_realm_spec.md`（含 §10 自检）。
- **九境十层**：`realmLayer` 1..9 大境 + 新增 `realmSub` 1..10；`subNeed` 按递增权重分摊 `cultNeed`（十层合计严格等于旧总需求）；旧档 `realmLayer` 语义/`cultNeed(1)=100/cultNeed(9)=580` 保留；`QY.Realm.ensureLife` 迁移旧卷。
- **晋升确定性**：灵玄需灵魂（≥10×小境，满 100 入地玄）；地玄需大地之力（席地/地气处）；天玄需天空之力（露天）；王玄十层需属性 ≥65（上等）入霸玄；霸玄十层需空间感悟 ≥60 + 天地 100 入君玄；君玄十层为普通终点；神元改条件达成（道心≥400 且道成、灵魂100、空间≥80、属性上等、入魔<70、无内腑震荡），不足不扣修为。
- **真气→玄气**：全文 0 处「真气」；回气丹→回玄丹；初玄/入玄环境因子（听泉石 1.35 等）。
- **道心** 0~1000（旧道悟×10），五道（守护/杀戮/生存/帝王/逍遥）；150/300/400 档；每日上限 40；合道/不合道；400 锁定行为亲和最高之道；道名只在人物卷显示；行为挂点（叙话/赠礼/置地/气息/偷袭/约战/睡醒/闭关/奇遇）。
- **新资源**：灵魂（锤炼耗 30% 玄气，入魔≥70 反噬）、大地/天空之力（各 0~100）、空间感悟（王玄，耗 35% 玄气，受天赋/玄关影响；王玄修为不靠空间）、玄气属性（五行+阴阳，强度六等 下下~上上）、王玄短暂凌空/君玄穿梭与天地异象。
- **气力/连招**：`swordStaminaMax` 随根骨/心性/大境/小境/灵魂增长；未附玄气上限＝气力上限；`~` 附玄后每式另耗 `max(2, round(stam×0.15))` 玄气、气力不足玄气虚补，预算＝气力+玄气上限；八法发剑气/刀气/枪芒/拳罡/棒罡（`Fx` 新 `qi` 弹道）；招式栏/武学面板可切附玄。
- **UI**：HUD / 战斗条 / 人物卷（道心·修行新区块及全部新资源）/ 闭关面板 / 突破面板 / 武学面板 / 卷首同步。
- 测试：新增 `wrealm2.js`（160 条）；`wm19`/`wfix` 按新规则更新；既有 39 harness + wrealm2 全过。
- 部署 sha256 `183661ff…`（923,187 B；部署副本与工作副本一致）。

## M38 · 道统扩展：11 大道 × 42 小道（依用户 CSV） — 2026-12-24
- 子代理 dao-expand 实施；规格 `_dao_spec.md`；新增 `wdao.js`（134 条）。
- **11 大道**：命运(4:天机/改命/气运/借运)、因果(3:种因/结算/转嫁)、轮回(3:往生/转劫/循环)、造化(4:回春/造物/灵枢/生发)、杀伐(4:破军/蚀骨/血怒/连斩)、守护(4:磐岳/镜返/庇护/守诺)、寂灭(4:凋零/绝息/归墟/寂照)、阴阳五行(4:五行/阴阳/混元/化形)、生存(4:惜身/避险/蛰伏/长生)、帝王(4:立威/置产/掌人/开疆)、逍遥(4:悟道/听雨/游历/随性)。共 42 小道；CSV 示例 24 条全保留；旧守护/杀戮并入守护/杀伐。
- **择道**：真玄起可择；先大道→再小道；未成道可改；400 道成锁定（小道亲和最高胜出）；道名只在人物卷。
- **亲和倍率**：合道 100% / 同道 50% / 不合 25% / 未择 35%；日限 40；11 类行为挂点。
- **效果入 derived/Combat**：减伤/护盾/反震/往生/增伤/斩杀/因果标记/腐蚀真伤/会心/疗愈/回复/上限/寿元/气运/采药/闪避/修炼/道心增益/气息/置地折扣等；近似项见 spec §6.4。
- **旧档兼容**：旧 daoPath（guard/kill/survive/king/free/中文旧名）→ 对应大道+默认小道（bihu/pojun/xishen/liwei/wudao）；旧道悟×10；旧 daoAff 迁移；旧亲和另记 daoOldAff。
- 全套 39 旧 harness + wrealm2 + wdao 全过。部署 sha256 `403bfcfd27326aca…`（966,700 B）。

## M39（2026-12-25）C1 山外世界演化（状态/事件/消息/面板/物价）
- `QY.Outside` 扩展：`compute(App,absMinutes)` 纯函数由世界种子+时刻+worldEvents2 推出山外状态；`ensure/sync/tick/news/localLines/talkLines/rumor/factorOf`；`recruitPhase/isRecruitYear/nextRecruitYear`（青崖宗每 3 年开山门）、`tidePhase/isTideYear/tidePlace`（每 6 年灵潮大会）、`isMarketDay`（逢五成集）。
- 六处状态：青崖宗（山门/弟子/声望）、临溪镇（集期/行市）、青溪渡（船期/水位）、威远镖局（镖单/镖银）、回春药行（药价/缺药/收药）、云安郡城（加征/征兵/开仓）；与旱/涝/兵祸/疫/加征/丰年联动，全部确定性无骰子。
- 消息流转：货郎买消息优先取山外状态/近期事件；`localNews`、Talk「打听山外的事」、山外面板显示当前动态；事件记入 rumors/journal/worldNews。
- 物价：`QY.Effect.factor` 接入 `Outside.factorOf`（price/medicinePrice/escortPay）。
- 不做：收徒使来村、报名、出行、山外地图（留 C2）。
- 测试：新增 `woutside.js`（全部通过）；旧 harness 全绿（wshop 偶发随机杂物提示波动，复跑通过）。
- 部署 sha256 见下。

## M39/M40（2026-12-25）C2 山外机缘 + 3D Phase 0 上线
- **C2（子代理 outside-c2）**：收徒使柳照野（收徒年三月十五~廿九，老槐下）来村；报名 7 条硬门槛；放榜评分 + 闻人朔按人心秤竞争；中榜得「青崖名帖」+ 约期；灵潮大会使者（灵潮年七月十五~八月廿一，村口）：观礼/赴会（8 两盘缠、八月十一结算上/中/下档）。测试 `woutside2.js` 195 条。部署 sha `7cf870d1…`（1,077,865 B）。
- **3D Phase 0（子代理 phase3d，收尾中断但代码完整）**：`/data/user/0/com.deepseek.harness/files/DeepSeek/qingya3d/`，three.js r149 本地化（vendor/three.min.js），程序化栖云坞、低模剑客、越肩相机、键鼠+触屏、砍/刺两式。模块加载冒烟 `tools/loadcheck.mjs`：14 模块语法/引用 OK（真 Math 桩的 dir.length() 报错是桩问题，非代码问题）。
- **GitHub**：公共仓库 `jianzhong533/gonggyoux`；Pages 已启用（main / root）：首页 https://jianzhong533.github.io/gonggyoux/ · 2.5D https://jianzhong533.github.io/gonggyoux/2d/qingya.html · 3D https://jianzhong533.github.io/gonggyoux/3d/ 。提交：C2 `4545f97`、3D `44bb067`+`0cd4f2d`。

## M41（2026-12-25）3D 运行时 bug 修复 + 本地直连
- **修复**：`main.js` 4 处 `camera.addShake(...)` 误调在 THREE.PerspectiveCamera 上 → 改为 `rig.addShake(...)`（CameraRig 实例）。用户实机报的 `TypeError: camera.addShake is not a function`（main.js:643 simulate）。
- 新增 `qingya3d/tools/simcheck.mjs`：真 three.js + 假 WebGLRenderer/DOM，跑通 boot→start→动作(attack/sword/dodge/qinggong)→移动→传送地标→交互，**0 errors**（r149，场景 70,650 三角、4,014 角色三角、98 collider）。
- 用户要求仓库改私有、改走本机 `http://127.0.0.1:8902/`；令牌无 Administration 权限，私有开关需用户在 Settings 点一下。3D 服务 8902 已在本机运行（node serve.js，0.0.0.0）。

## M42（2026-12-25）3D 手感与 HUD 调整（用户手机实测反馈）
- 用户：X200 Pro 实机跑 3D 原型「最高 120、稳 90 帧」；iQOO 15 连不上（因 127.0.0.1 只通本机）。
- **气力消耗过快**（config.js）：runDrain 9.5→2.2/s、qinggongCost 18→9、dodgeCost 13→7、attackCost 4→2（COMBAT 两式 cost 也 4→2）、staminaRegen 21→30/s、staminaRegenDelay 0.65→0.45s。
- **弹层挡视野**（style.css 末尾 M42 段）：toast 缩小上移；招式读条压成小横条、触屏移到左下摇杆上方；见闻卡缩小、触屏停靠左上状态栏下；交互提示收紧并下移。
- 仓库 `gonggyoux` 已由用户设为**私有**（Pages 随之关闭）；3D 改走本机 `http://127.0.0.1:8902/`。iQOO 15 若要连，需 X200 Pro 开热点同网段（当前仅 ccmni1 10.52.12.224，无 wlan/热点网卡）。
- 提交：`2f289f3`（tune 3d 气力+弹层）；simcheck 0 errors。3D 服务 8902 运行中。

## 2026-12-25 · 3D Phase 0（qinya3d / 仓库 3d/）
- 修复 addShake 调错对象；GLTFLoader r147 本地化，接入 Blender demo 剑 GLB（assets/sword.glb）。
- 交互提示改鸣潮式贴底小胶囊（触屏只留圆徽+名字，--prompt-bottom 16px）；INTERACTABLES 半径收紧（老槐 3.2 / 问剑台 5.5 等）。
- 空格：无方向=原地起跳（+跃 0.97m、不位移、耗 2、冷却 0.35s）；有方向=朝该方向轻功（约 6.4m、耗 9、冷却 1.8s）。
- Shift：按住疾跑（2.2/s）；轻点（≤0.2s）=闪避（有方向朝该方向、无方向向后不转身）；C=闪避；触屏摇杆推满疾跑。
- 气力：疾跑 2.2/s、轻功 9、闪避 7、出招 2、回气 30/s（停 0.45s 起）。simcheck 增补起跳/轻功/Shift 断言，errors 0。
- Blender 主角脚本 make_hero.py（3774 三、24 关节、身高 1.91m）已放 Download/青崖问道_blender，待 iQOO 运行出图。
- 仓库提交：264dae9（3d 控制 + blender 主角脚本）。

## 2026-12-25 · 3D 鼠标视角中心 + 主角 GLB 收到
- 鼠标：进入即尝试 pointer lock；未锁定时点画面也锁定；锁定后移动鼠标转视角/左键出招/Esc 解锁；失败回退拖动。触屏不变。
- run_hero.py 修复：Blender 文本编辑器里 __file__ 为相对名，改多路径查找 make_hero.py；建议直接跑 make_hero.py。
- 收到 hero.glb（3774 三、24 关节、22 网格、225,916 B），已存 3d/assets/hero.glb；待接入 Character。
- 仓库 a5b073d。

## M43（2026-12-26）Tripo Studio MCP 接入 + 3D 村人系统

- **Tripo Studio MCP 授权**：官方 `https://msapi.tripo3d.ai/mcp`（Streamable HTTP + OAuth 2.1 DCR，`oauth.tripo3d.ai`）。DSH 原生 `dsh-mcp-client` 只支持静态 header、无 OAuth，故写桥接 `tools/tripo_mcp.mjs`（DCR + PKCE + 本地回调 127.0.0.1:8765 + refresh token 自动续期；`tools`/`call`/`serve` 子命令），OAuth 由用户浏览器点一次授权完成；令牌在 `art/tripo_mcp/tokens.json`（不入库）。MCP 共 40 个工具；**3200 Studio 订阅积分只有这条通道能用**（与 API 的 1000 积分是两个钱包）。
- **NPC 流水线** `tools/tripo_npc.mjs`：裁三视图（`art/npc_views/`）→ `tripo_create_image_upload_grant` + PUT → `tripo_multiview_to_model`（HD v3.5, pbr, 2K, face_limit=30000）→ `tripo_rig_model`(biped/mixamo) → `tripo_retarget_model`(idle/walk/turn[/slash]) → `tripo_export_model`(glb, 烘动画) → 下载；state 存 `art/tripo_mcp/npc_state.json` 可断点续跑。
- **教训**：① 不传 `face_limit` 时 HD v3.5 默认 200 万面 → 石伯 v1 为 167 万面/10.34MB，手机带不动，作废重做（30+20+30=80 积分）；② `ensureViews` 曾把视图存在根 state，导致阿蘅 v1 误复用石伯视图（又花 80 积分），已改为按 NPC 存并换 `f30k-v2` 幂等键；③ Tripo 导出 GLB 带 `EXT_meshopt_compression`，3D 端新增 `vendor/meshopt_decoder.module.js`（three r149 本地）并在 `makeLoader()` 里 `setMeshoptDecoder`。
- **3D 村人**：新增 `js/npcs.js` + `main.js` 接线 + `index.html`/`style.css` 搭话面板 + `hud.js` 话头/继续按钮。石伯（古井旁，站桩，走近转身看你）、阿蘅（药圃，走走停停）、闻人朔（问剑台，站桩，若带 slash 会不时练剑）；名字牌用 Canvas Sprite；玩家可 `F` 搭话、`1-3` 选话头、`F/空格` 继续、`Esc` 告辞；对话无任务、无主线（台词取 2.5D 人设：世道是人的世道 / 药性先看种药人 / 剑走的是线不是招）。
- **测试**：`qingya3d/tools/simcheck.mjs` 增加真 GLTFLoader + Meshopt 解码加载 `assets/npc_shibo.glb`、`_setup`、靠近提示、搭话、话头、继续、回话头、告辞、走远全流程；临时用石伯 v1（167 万面）跑通，**0 errors**。
- **网络**：13:07 起 VPN 掉线，`*.tripo3d.ai` 被 DNS 污染（解析成 Facebook/Twitter IP），`msapi.tripo3d.com` 返回 `mcp_disabled`；阿蘅 v2 多视图任务已提交（30 积分），rig/retarget/export 待续；石伯 f30k、闻人朔、闻人朔 slash 待跑。**恢复 VPN 后顺序续跑**：`node tools/tripo_npc.mjs aheng` → `shibo --regen` → `wenren` → `wenren --presets idle,walk,turn,slash --reset-export`。
- 设计底线与长期约定另见 `qingya/DESIGN_PRINCIPLES.md`（压缩上下文后先读它）。

## M44（2026-12-26）MCP 批量生产：7 位村人 + 场景道具

- **7 位村人全部进 3D**（`qingya3d/assets/npc_*.glb`，3 万面左右、1.0~1.3MB、idle/walk/turn；闻人朔另有 slash 练剑）：石伯（古井旁）、阿蘅（药圃，巡走）、闻人朔（问剑台，站桩+练剑）、骆货郎（溪桥这头，挑担巡走）、沈婆婆（药庐外）、许先生（村塾廊下）、阿禾（村塾/老槐间跑动）。每人 3 个话头 + 4 句闲话 + 随机迎客话，无任务无主线；Canvas 名字牌；`F` 搭话 / `1-3` 话头 / `F`·空格 继续 / `Esc` 告辞；说话时停步面向来人、玩家被定住、指针锁定自动释放并在告辞后恢复。`?npc=0` 可关。
- **侧视图映射教训**：三视图的侧面朝向不固定——石伯侧脸朝右（=人物右侧，传 `right`），阿蘅/闻人朔/骆货郎/沈婆婆/许先生/阿禾侧脸朝左（=人物左侧，传 `left`）。阿蘅 v2 因把左侧图当 `right` 传，头发糊到脸上，作废重做（30 积分）；v3 正确后脸清爽。脚本已按 NPC 配置 `left/right` 并在 `mvArgs` 里按存在键传。
- **道具文生 3D 管线** `tools/tripo_props.mjs`（text_to_model HD v3.5, delight, pbr, 2K, face_limit 8k~30k → export glb texture_size 1024/2048 → 下载到 `art/tripo_mcp/out/prop_*.glb`）；state 存 `art/tripo_mcp/prop_state.json`。已出：石灯笼（11,776 面）、土地庙（21,202 面）、茶摊（21,468 面）、晒药架、小舟…（批次进行中：石桌石凳、告示牌、柴垛、酒坛、稻草人、灯笼柱、茶幡、水车、石磨、狗窝、山门牌坊）。Tripo 道具归一化到「最长边 = 1.0m」，且正面朝 +X（与角色一致），加载时按目标尺寸缩放并转 +90°。
- **积分账**：作废 190（石伯 v1 80、阿蘅 v1 80、阿蘅 v2 30）；成品 7 人 570（石伯/阿蘅 80×2 + 闻人朔 90 + 骆/沈/许/禾 80×4）；道具批次 16 件约 600~700；**剩余约 1700~1800**（以 Studio 页面为准）。
- 测试：`simcheck` 已改为逐个解析 7 个真 GLB（GLTFLoader+Meshopt）→ `_setup` → 靠近出现「搭话」→ F 开面板（4 个话头）→ 选话头 → 下一句 → 告辞；**0 errors**。


## M45（2026-12-26）3D 集成收口：9 位村人 + 大黄/鸡、22 个道具实例、动画与对话 UI、清理与积分

- **9 位村人全部就位**：在 M44 的 7 位（石伯/阿蘅/闻人朔/骆货郎/沈婆婆/许先生/阿禾）基础上，补齐 **柳照野**（青崖宗外门执事·收徒使，山门内土路东侧、告示牌旁小范围踱步）与 **顾长白**（青崖宗内门剑师，问剑台西北角站桩 + 不定时练剑 slash）。各 3 个话头 + 4 句闲话，无任务/无主线；`F` 搭话、`1-3` 话头、`F/空格` 继续、`Esc` 告辞；`?npc=0` 时村人与动物一起关。9 个 GLB 合计 264,764 三角（约 2.84~2.98 万/位）。
- **大黄狗（ambient，`assets/npc_dog.glb`，17,300 三角，仅 walk 一个 clip）**：沿村路 10 个路点巡走——狗窝前(-9.0,2.9) → 家东侧(-7.55,7.85) → 山门内(-9.9,11.3) → 家东回程口(-7.9,8.5) → 老槐(-5.65,-3.6) → 井边路口(-4.55,-0.5) → 村塾前(-0.3,-0.7) → 茶坊路(1.0,3.0) → 茶坊前(2.45,4.9) → 回程路口(-2.3,0.6)；速度 1.28 m/s，timeScale = speed/walkRef(1.2) ≈ 1.07；`world.moveWithCollision` 分段位移，路点均已 `blockReason` 校验；被临时挡住累计 1.1s 自动跳过当前点；到狗窝停 2.4~3.8s（walk 冻在 0.5s 相位、面向狗窝、轻微上下呼吸）。不写碰撞体、不进 `list`/`nearest`、不挡玩家；名字牌「大黄」；朝向沿用 Npc 约定（raw +X → 组 -Z，`model.rotation.y=π/2`）。
- **5 只鸡（ambient，1 公鸡 + 4 母鸡）**：公鸡 9,810 三角（`prop_rooster.glb`）、母鸡 9,802×4（`prop_hen.glb`）；落点：狗窝旁（公鸡 -8.75,1.15；母鸡 -10.6,1.05）、家东侧（-7.05,6.8）、村塾前（0.4,0.25）、茶摊西侧（1.05,6.2）；缩放后高 0.35~0.44m，离村路 1.4~3.9m，均过 `blockReason` 且距 NPC ≥3.2m；不加碰撞；偶发啄食（绕 Y 微转 + 前倾点头 + 上下小幅点动），玩家贴近时幅度收敛。与大黄同一 NpcManager 生命周期（`loadAmbient`/`ambientSummary`），未改 `js/props.js`。动物合计 66,318 三角（狗投影、鸡不投影；M45 收尾补入牛/羊/猪 45,334 三角后共 111,652 三角，见下）。
- **22 个道具实例**（`js/props.js`，16 件 Tripo GLB）：石灯笼×6、灯笼柱×2，土地庙、茶摊、晒药架、小舟、石桌石凳、告示牌、柴垛、酒坛、稻草人、茶幡、水车、石磨、狗窝、山门牌坊各 1；16 件唯一模型合计 221,965 三角；Props 侧登记碰撞 22 个（21 处摆位，牌坊 2 盒；小舟不设碰撞；world 总 collider 98）；小舟随波轻晃、灯具暖光；`?props=0` 整组关闭（摆位与碰撞一起撤）。
- **动画优化**（`js/tripohero.js` 顶部「动作手感 2026-12 优化」）：jump 原片 2.23s 实为 5 次小跳 → 只取 0.42~1.04s 单次起跳并按实际滞空时间映射；slash 原片 6.6s → 只取 1.30~3.36s 有效挥砍段并对齐 hitAt，收招残段快速回位；刺改为 idle 底 + 程序化蓄势/前刺/回位；闪避取 run 低姿段叠下压/前倾/侧倾；进动作 0.05~0.07s 快切、收招回 idle 0.14~0.20s；各 clip 根位移按权重扣除、剑尖不穿地。狗按步速调 timeScale、停步冻结 0.5s 相位；鸡为程序化轻啄食（不加载动画）。
- **对话 UI 左下小卡**（`css/style.css`，`hud.js` 流程不变）：搭话面板由居中大卡改左下 440px 小卡（桌面 ≤30vh；触屏底部 ≤92vw/≤38vh，竖屏 2 列话头），对话时收起左上状态/右上按钮/罗盘/读条/交互提示，只留小卡与场景；`body.talking` 同时禁用触屏操控，告辞后恢复。
- **清理/归档结果**：动工前状态快照与既有 NPC/道具 md5 存 `art/tripo_mcp/archive/wave_d_*`；wave_d 候选图、校验脚本与 3 个原始导出（`dog_orig_presetname.glb`、`prop_rooster_orig_z.glb`、`prop_hen_orig_z.glb`）归到 `art/_wave_d_cand/`（约 31MB），不删既有素材。归一：大黄 clip 名 `preset:quadruped:walk` → `walk`；鸡正面由 +Z 归一为 +X（根节点 ±90° 旋转），与道具/角色 +X 约定一致。`qingya3d/assets/` 31 个 GLB 全部被运行时引用（1 主角 + 1 低模回退 + 1 剑 + 9 村人 + 1 狗 + 16 道具 + 2 鸡；M45 收尾补入牛/羊/猪后 34 个，全部被运行时引用）；本轮自检临时脚本放 `$TMPDIR`（`cache/tmp/`），不入库；动物接入只改 `js/npcs.js` 并给 `js/main.js` 加一处 `ambient` 调试字段，未改 `tools/simcheck.mjs`、`js/props.js`、`js/tripohero.js`、`js/character.js`、`js/config.js`、`js/hud.js`、`css/`、`index.html`、`tools/`。
- **MCP 积分**：wave_d 新增 300——柳照野 80（多视图 30 + 绑骨 20 + idle/walk/turn 30）、顾长白 90（30 + 20 + 4 动作 40，含 slash）、大黄 60（多视图 30 + 四足绑骨 20 + walk 10）、公鸡/母鸡各 35（文生 3D，共 70）；无作废。另 wave_e 三兽（羊/猪/牛）已花 180（30+20+10 各，见 `art/tripo_mcp/wave_e/spend.log`），收尾时仍在 rig/export、未进 3D 场景。M44 末余额约 1700~1800（以 Studio 页面为准），扣 wave_d 300 后约 1400~1500；若把 wave_e 180 计入则约 1200~1300——准确余额以 Studio 页面为准。
- **测试**：① `node tools/simcheck.mjs` **0 errors**：9 位村人真 GLB 解码 + 站位/搭话/话头/继续/告辞/走远断言全过。② 临时自检 `ambientcheck.mjs`（真 GLTFLoader+Meshopt，注入 loader 走 `loadAmbient`）：大黄 ready、17,300 三角；5 只鸡 ready（9,810 / 9,802×4）、高度 0.35~0.44m、落点 `blockReason=null`、离路 1.40~3.85m、距 NPC 3.21~7.02m；狗跑 62s：累计 74.81m、约 40~42s 在狗窝停约 3.5s、0 次跳过、0 次出界、卡住帧仅 1、采样点 `blockReason` 全 null、`nearest(dog.x,dog.z,0.01)=null`；动物不增碰撞（world colliders 保持 98）；鸡啄食最大幅度 0.24 rad、窗口内 1,792 帧有动作；`?npc=0` 检查：`npcs=null`、`ambient=null`、场景无 `QY_Ambient*`/`QY_NPC_*` 节点、80 帧 0 errors。③ URL 组合冒烟：`?debug=1`、`?debug=1&npc=0`、`?props=0` 各跑 100 帧均 0 errors（debug 面板 ambient 行正常；`npc=0` 时 npcs=0/ambient=null）。未改 `tools/simcheck.mjs`。
- **实机需看**：① 大黄步幅与 timeScale 是否合脚（若滑步，调 `DOG_DEF.walkRef` 或 `speed`）；② 大黄在「家东侧 z≈8」窄口及山门柳照野、茶坊骆货郎巡走时的会车——临时挡住会 1.1s 后跳点，看是否自然；③ 大黄/鸡朝向（+X 归一）与鸡的缩放/贴地；④ 5 鸡 + 狗约 6.6 万三角对手机帧率的影响；⑤ 左下小卡在触屏竖屏/横屏的遮挡；⑥ 22 个道具碰撞在村路/门口是否仍好走（本轮未改摆放，仅统计）。
- 本轮 animal 子任务（wave-d-animals）改动文件：`qingya3d/js/npcs.js`（ambient 动物 + NpcManager 接线）、`qingya3d/js/main.js`（`getState().ambient` + 调试面板一行）、`qingya3d/README.md`、`qingya/PROJECT_STATUS.md`；其余 3D 改动见上文及 M43/M44。
- **黄牛 / 山羊 / 花猪（ambient，M45 收尾补入）**：`assets/npc_ox.glb` 15,568 / `npc_goat.glb` 14,928 / `npc_pig.glb` 14,838 三角（四足绑骨，仅 `preset:quadruped:walk`，加载按 clip 名含 walk 兜底）；与大黄共用泛化后的 `AmbientQuad`（`AmbientDog` 对外不变），各走 3 点小环线、每个路点停 3~6s（walk 冻在 0.5s 相位 + 轻呼吸，分别望向稻草人/问剑台/狗窝）：黄牛 (0.9,13.3)→(2.8,14.3)→(1.6,16.1)、0.84 m/s、timeScale 0.58；山羊 (-2.4,-20.7)→(-0.4,-21.2)→(1.2,-20.3)、1.02 m/s、0.78；花猪 (-4.2,4.4)→(-5.5,6.0)→(-4.3,6.7)、0.72 m/s、0.72（原拟的 -8.5~-6.5,3~5 实为狗路/家路穿过，故落在土路东岸草地，离路 ≥2.9m、离狗路 ≥1.9m、离母鸡 ≥1.7m、离 simcheck 传送点 ≥1.6m）；带「黄牛」「山羊」「花猪」名字牌，不写碰撞、不进 `nearest`、`?npc=0` 同关；`farmcheck.mjs`（真 GLTFLoader+Meshopt）跑 62s：三只全 ready、累计移动 19.84 / 20.86 / 15.52m、各停 9 次（单次 3.15~5.89s）、0 跳点/0 出界/0 卡死/0 穿碰撞、`nearest` 不含动物、world colliders 不变；`simcheck` 0 errors。实机需看三只的步幅与 timeScale 是否合脚、花猪与大黄/母鸡错身是否自然、名字牌高度与遮挡。

## M46（2026-12-26）Wave E 道具接入：+18 种乡村道具 + 3 只小动物（37 种 / 55 实例）

- **资产**：`art/tripo_mcp/out/prop_{stele,stone_lion,incense_burner,fence,handcart,water_bucket,fish_basket,bamboo_tray,bench,desk,herb_cabinet,wine_flag,stone_trough,millstone,straw_stack,tool_rack,lantern_string,wooden_gate,duck,goose,cat}.glb` 共 21 件（18 道具 + 3 小动物，21 件全过真 GLTFLoader+Meshopt）已复制到 `qingya3d/assets/`（md5 一致；assets 55 个 GLB 全被运行时引用），21 件唯一模型合计 210,628 三角（每件 9.3k~11.2k、单 mesh）。
- **`js/props.js` 接入**：`PROP_MODELS` 16→37 种；`PROP_PLACEMENTS` 22→55 实例（新增 29 道具实例 + 4 小动物实例）：石碑(-7.05,14.35)、石狮×2(-12.75,11.25 / -6.5,11.75，山门外对望)、香炉(-8.0,-9.25，土地庙前)、篱笆×6（药圃南北(-18.5,1.35/-18.5,-5.0)、家后院(-17.45,10.75/-14.15,11.0)、村塾西(-0.5,-7.5)、田边(5.5,15.0)）、板车(-5.0,12.0)、水桶(-1.8,-6.7，井南石凳旁)、鱼篓×2(4.5,1.25 / 13.75,5.75，桥两头)、竹匾×3(-12.5,-6.25 / -14.0,-0.5 / -1.5,9.0，无碰撞)、长凳×2(-6.25,-7.0 老槐下 / 0.5,10.0 茶坊北侧)、书案(4.0,0.0，村塾东墙外)、药柜(-17.8,-5.8，药庐门西檐下)、酒旗(-3.95,8.2，酒坛旁)、石槽(4.55,14.55，牛环线旁)、磨刀石(-9.4,-11.8，兵器架旁)、稻草堆(-5.15,14.55，稻草人西侧)、农具架(4.0,13.0，田边)、灯笼串×2（山门(-9.8,11.2) 挂下梁底 / 茶坊檐枋前(2.15,5.83)，绳顶距地 2.80~2.82m、流苏下沿 1.72~1.74m、灯身 2.1~2.6m，无碰撞）、柴门(-15.9,10.75，家后院) + 麻鸭×2(7.2,10.5 茶坊北岸 / 13.55,8.35 溪东岸)、白鹅(13.3,6.65 溪东岸)、橘猫(-3.0,6.5 石桌旁)。大件带圆/盒碰撞（盒碰撞均显式带 z/yaw），新增 24 个、props 共 46、world colliders 98→144；竹匾/灯笼串/小动物无碰撞；castShadow 新 13 种/15 实例（阴影 11→26）。props 实例三角 290,487→617,219（+326,732），唯一模型 221,965→432,593（+210,628）；场景总三角 1,103,913（world 70,664 + props 617,219 + NPC 264,764 + 动物 111,652 + 主角 39,614）≤1.15M。
- **摆位校验**（临时 `check.mjs`，真 GLTFLoader+Meshopt，真 World + 旧 22 道具碰撞）：37/37 模型、55/55 实例、0 失败；新 33 实例逐件过（主路中心线 840 点 0.1m、动物环线 922 点 8cm 按各自半径、NPC home/wander 24 点 ≥1.5m 且 240 个 1.4~2m 偏移与 35 个 NPC_PROBE scan 点全不挡、7 个传送点/轻功点/出生点及 0.6m 邻域、桥面、4 门阶+1.4m 环、8 条通路 328 点、山门 108 点、牌坊门洞 210 点、5 鸡≥0.8m）；新碰撞间最小净距 0.06m（篱笆↔柴门设计相接），新↔旧道具 0.26m（板车↔稻草人），新↔场景 0.26m（后院篱笆↔家）；失败兜底（fence+duck / stone_lion+stele 模拟 404 碰撞撤净）与 `?props=0` 通过；**0 errors / 0 warnings**。`node tools/simcheck.mjs` **0 errors**（含 `NPC_PROBE=1`：9 位 NPC home/wander 全 ok，5 组 scan 与基线一致）；`?props=0`、`?debug=1` 各跑完整 simcheck 均 0 errors（`?debug=1` 时 colliders 153 = 98 + 9 NPC + 46 道具）。
- **落点修正（原建议坐标经实测不可用）**：① 西岸 (7.4,6.6) 在茶坊建筑内、(8.2,8.6) 被台基/水线夹住 → 溪禽改落溪东岸（桥东—水车之间）与茶坊北侧树荫岸（离茶坊实墙 1.0m、水线 0.7~0.9m）；② 村塾「廊下」被校舍碰撞盒/母鸡(0.4,0.25)/许先生/土路占住 → 书案外移到东山墙外 (4.0,0.0)（离墙 0.53m、许先生 2.25m、母鸡 2.71m）；③ 药柜 (-16.2,-9.0) 在药庐碰撞盒内、(-17.5,-6.0) 挡门阶 1.4m 环 → 定 (-17.8,-5.8)（离门阶 2.05m、沈婆婆 2.32m）；④ 石狮西侧 (-12.2,11.9) 被树(-13.0,12.6)+石灯(-11.75,12.7) 占住 → 西狮 (-12.75,11.25)，东狮 (-6.5,11.75) 受柳照野踱步区约束，改为「山门外两侧对望土路」；⑤ 石碑 (-11.6,9.0) 压树(-11.16,9.03) → 落牌坊外东侧 (-7.05,14.35)；⑥ 水桶/竹匾/香炉按可行域微调至井南石凳旁/晒药架旁/土地庙前。
- **文档/美术**：`wave_e_props_lineup.jpg` 复制到 `/sdcard/Download/青崖问道美术/`；麻鸭/白鹅/橘猫预览转 jpg 为 `鸭子_tripo_preview.jpg`/`白鹅_tripo_preview.jpg`/`橘猫_tripo_preview.jpg`；18 件新道具预览转 jpg 放 `props2/`（村口石碑/石狮/石香炉/竹篱笆/木板车/木水桶扁担/竹鱼篓/竹匾/长条木凳/村塾书案/药柜/酒旗/石槽/磨刀石/稻草堆/农具架/灯笼串/柴门_tripo_preview.jpg）。`README.md` 道具数量/资产/归一约定已更新。本轮改动仅：`js/props.js`、`js/main.js`（1 行注释）、`README.md`、`PROJECT_STATUS.md`、`assets/prop_*.glb`（+21）、`/sdcard` 美术；未改 `js/npcs.js`/`tripohero.js`/`character.js`/`config.js`/`hud.js`/`css/`/`index.html`/`tools/`；未联网、未 git commit。
- **实机需看**：① 3 只小动物实际朝向（按「头朝 -Z」设置；西岸鸭朝东、东岸鸭/鹅朝西）与岸坡贴地/是否半只入水；② 茶坊檐下灯笼串绳顶是否贴住檐枋（下沿 1.72m，灯身 2.1~2.6m 高过人头）；③ 山门灯笼串绳端 (-10.89,11.09)/(-8.71,11.31) 是否自然挂在门楣下梁（下梁底 2.97m，绳顶 2.96m）；④ 书案在村塾东山墙外是否像「廊下书案」（廊下确实放不下）；⑤ 家后院柴门+两侧篱笆（z≈10.8）与家后墙 3m 间距是否协调；⑥ 石狮/石碑在牌坊—山门段的视觉对称与是否挡镜头；⑦ 新增 15 个投影实例 + 33 实例 ~32.7 万三角对手机帧率的影响（总 1.104M）。


## M47（2026-12-27）观景相机 + PC 优先 UI + 游方道人与 Wave F 部分道具
- **相机**：默认越肩机位降低（dist 4.8 / pitch 0.12 / pivotHeight 1.5 / shoulder 0.48，视距 3.6~7.0m、俯仰 -0.22~0.92）；新增 **观景/自由镜头（V）**：绕主角 360° 环绕、滚轮 0.45~9m 看脸、俯仰 -0.35~+1.10rad、`Shift+滚轮` 调 FOV；进入时角色定身、常规 HUD 隐藏只留顶部胶囊（可点击退出）、场景/NPC/动物照常；退出 blend 回越肩；`main.js` 里 2.85 机位硬编码清除（teleport/reset 统一由 rig 推导）；帮助/开场/按键表加入 V 观景。自检 90/90（临时脚本，不入库）。
- **PC 优先 UI**：`detectTouch()` 默认 false，触屏仅 `?touch=1` 启用（`?touch=0` 强制关）；提示条 `F 搭话/细看`；对话 `1–4` 选话头（含告辞）、`F`/`空格`/`回车` 继续、`Esc` 告辞，鼠标点击仍可用；PC 对话卡加宽到 ≥480px（保持左下、不挡中央）；开场/帮助文案改键鼠为主，触屏说明收进 `?touch=1` 提示；intro 不再称“全程序化美术”。
- **游方道人**：第 10 位可搭话村人（东岸林间空地南缘/听泉小潭旁，2 点轻踱步）；`npc_daoren.glb` 28,754 三角，idle/walk/turn；话头「道长从何处来 / 这村子如何 / 修行的事」+4 闲话+2 迎客，只作传闻、不派任务；`simcheck` 10 人搭话全过、0 errors。
- **Wave F 道具（部分）**：兵器架（问剑台西侧）、练功木人桩（问剑台北）、铜钟木架（村塾前廊东端）、泥炉铜壶（茶摊西南）、茶具×2（茶摊前/石桌北）、石棋盘（石桌桌面，y≈0.838 无碰撞）、木犁（稻草人东侧田头）；道具累计 **44 种 / 63 实例**，唯一模型 499,007 三角、实例 692,621 三角；总场景约 1.2M 三角；`simcheck` 0 errors。
- **积分耗尽**：Wave F 成功花费约 375 分（游方道人 80、青崖宗弟子多视图 30+绑骨 20、7 件道具 245）；**青崖宗弟子**（已绑骨、缺 idle/walk/turn+导出）与 5 件道具（粮袋、药罐药碾、石锁、花盆、竹篮）待下月 25,000 分续做；以上均按价目估算，以 Studio 页面为准。
- 待办：下月续费后先补青崖宗弟子 + 5 道具；改走 **3D 国漫年番风**（年番风渲染实验：轮廓光/柔补光/调色/轻描边；主角 4K+detailed 面部升级；关键角色 2D 立绘）；然后“青崖宗山门 + 临溪镇”模板。

## M48（2026-12-27）3D 栖云坞扩建：可行走范围 ×3.35 + 村南/村西/村北/东岸四区

- **范围与地形**：`BOUNDS` 51×40（2040㎡）→ **90×76（6840㎡，3.35×）**：`minX=-48,maxX=42,minZ=-40,maxZ=36`。`TERRAIN_SIZE` 84→156、`TERRAIN_SEGMENTS` 88→150（约 1.04m/格，地形三角 15,488→45,000）。rim 山势因子按 `|x|/54、|z|/45、hypot(x*.82,z*.9)/60` 外推，垫层/土路处 `rim*(1-flat*.88)` 压平；边界处高度：西 1.48m / 东 0.65m / 北 1.79m / 南 0.22m（可行走，界外才抬升）。水面 z -76..76，覆盖新边界并留 36~40m 余量；雾 34~132→42~190，天空穹顶 190→230m，远山两圈外推至 100~128m / 146~178m，三座青崖外推至 104~116m（高 42~48m），云环 105~185m（相机 far 270 不变）。新增 `BRIDGES`：原溪桥(9.75,3.3) + **松风桥(10.65,-25.8)**；`isOnBridge/bridgeDeckY/groundHeightAt/inStream`、`buildBridge(ctx,bridge)`、world 溪石/芦苇/桥头排布全部参数化兼容双桥，旧桥与牌坊门洞不变。
- **新区建筑/地标**（`ANCHORS` 新增；`buildStructures` 统一装配；旧 4 屋与旧地标坐标未动）：
  - 村南：南坡农舍(-22.5,24.4,yaw1.42)、溪南农舍(-13.8,32.2,yawπ)、西坡农舍(-39.0,22.8,yaw1.25) —— `buildHouse` 新 `platform:'farm'`（茅草顶+烟囱炊烟+檐下水缸+屋侧柴垛+碰撞）；**陆氏宗祠**(-0.5,29.8,yawπ,w7.0×d5.2,h3.15，瓦顶加大；`buildAncestralCourt` 加石铺前庭/石灯，配石狮×2/石香炉/长凳/石碑等 Tripo 道具)；**打谷场**(-9.5,23.8,r4.2，夯土圆场+石碾轨道+碌碡/木框/拖辕+拴牛桩，2 碰撞)。
  - 村西：**竹屋**(-40.0,-12.0,yaw1.25，`platform:'bamboo'` 茅草顶+烟囱+柴垛+檐下葫芦/竹篓)；青崖果园(-39.5,4.2，9 棵桃/李/杏分 3 行，环园土路)；百草坡/西坡菜园。
  - 村北：**听风亭**(-8.8,-32.4，四柱攒尖瓦亭，石基/石阶/木凳×3/匾额“听风亭”/红灯笼/亭前石灯，可走入)；**松林练功场**(-14.0,-26.4，夯土场+石锁×2+石灯，配木人桩/兵器架道具)；**后山云台**(-14.6,-36.6，青石铺地+短石栏柱×5+“登高望远”石碑+石灯×2，配长凳)；松林新增 38 棵 + 山脊外圈 26 棵。
  - 东岸：**听泉潭**(29.0,-12.8,r3.0，大水面/潭底/涟漪×4/睡莲/卵石/观景木栈桥+石灯，潭碰撞 r3.12)；**竹庐**(33.2,8.4,yaw0.12，`platform:'bamboo'`)；东岸茶田/药田；竹林扩至 71 丛/376 竿（含竹屋旁竹丛与东岸竹海）。
- **田块（`FIELDS` 8 块，程序化起垄/浅水/作物+田埂碰撞）**：村南稻田(-18.0,18.3,8.0×3.2)、西坡稻田(-33.0,31.0,9.8×4.8)（水层+稻秧，2 碰撞）；村南菜畦(-3.8,19.4,4.8×3.2)、西坡菜园(-30.4,6.5,5.2×4.4)（菜棵）；百草坡(-29.6,-7.6,7.4×4.8)、东岸药田(26.2,4.8,4.6×3.8)（药草）；东岸茶田(27.8,18.8,8.6×5.6)（茶棵 60 株）；青崖果园(-39.5,4.2,9.5×8.5，9 果树，无整块碰撞可穿行）。田块内缩 0.12m 加盒碰撞；`heightAt` 以田块外接圆整平，`terrainMasks` 增 `field/thresh` 刷田土色。
- **道路**：`PATHS` 11→**29 条**。旧 11 条坐标保留；`south` 自牌坊外延至陆氏宗祠（旧段不动）；新增 18 条：`southFarmA/B`、`southVeg`、`southPaddy`、`southPaddyB`、`southWest`（西坡农舍→南坡农舍→打谷场）、`west`（药庐岔路绕药圃/家南→百草坡→竹屋）、`westHerb`、`westOrchard`（环果园）、`westVeg`、`westOrchardSouth`（果园→西坡农舍）、`north`（药圃路岔口→药庐西侧→松风桥西头，原走问剑台东侧/村塾口方案因校舍+竹篱阻挡已废弃）、`northPavilion`、`northTrain`、`northView`、`northE`（松风桥东→听泉潭→竹海→旧 east2 尽头）、`eastSouth`（旧 east2 岔口→竹庐→茶田北）、`eastTea`（茶田环线）。全部中心线 r=0.34 自检 0 阻挡；新路最大纵坡 0.1%~4.2%（仅松风桥头下桥 0.2m 台阶，与旧桥同）。
- **见闻点/区域名**：`INTERACTABLES` 11→**23**，新增 12 处（名称+desc+lore，均青崖口吻）：打谷场、陆氏宗祠、村南稻田、百草坡、青崖果园、竹屋、听风亭、后山云台、听泉潭、竹庐、东岸茶田、竹海；新增 `areaR` 控制区域名半径。`main.js` 新增 `zoneName(x,z)` 兜底：南坡/溪南/西坡农舍、松林练功场、村南稻田/田畴、村西药田/果园、村北松林、东岸竹海/茶田/竹林；`updateNearby` 先取见闻点（旧 arena/glade/garden 半径保持，glade 5.6→6.4 配合扩建），无见闻点再兜底；旧核心区仍“栖云坞”。`R` 出生点(-6.9,2.2)与 `?tp=` 不变；`mainprobe` 实测 12 个新见闻点 prompt/area 全对、旧 5 点（老槐/井/听泉石/问剑台/木人桩）仍正常。
- **道具（`PROP_MODELS` 不变 44 种；`PROP_PLACEMENTS` 63→93 实例）**：新增 30 实例（+303,121 三角、+27 碰撞、+17 投影）：村南/农舍 20（灯笼×2、告示牌、稻草人×2、稻草堆、板车、木犁、竹匾×2、水桶、农具架、柴垛、石狮×2、石香炉、长凳、菜畦竹篱、溪南农舍侧院竹篱+柴门）；村西 2（果园/百草坡石碑）；村北 2（练功木人桩、兵器架）；东岸 6（竹鱼篓、水桶、长凳、竹匾、茶田竹篱×2）。旧 63 实例坐标/ID/三角完全未动。道具合计：唯一模型 499,007 三角；实例 692,621+303,121=**995,742**；碰撞 51+27=**78**；投影 31+17=48。新道具全部真 GLTFLoader+Meshopt 加载成功（44/44 模型、93/93 实例、0 失败）；落点 bottom-ground -0.03~-0.10m（贴地微沉）、0 悬空、0 入水、新↔新碰撞最小 0.20m、新↔旧 0.99m、新↔场景/植被最小 -0.02m（0 穿透）、旧↔场景最小 0.26m（0 穿透）。`?props=0` 实测可整组关闭（colliders 255→无道具，新区可走、见闻点正常）。
- **植被/避让**：`_treeBlocked/_pineBlocked/_bambooBlocked` 增田块、新区地标、双桥、`nearKeepout`（旧/新 NPC 家与巡走路线、狗/牛/羊/猪环线、鸡、旧道具、23 见闻点）。树 32→75（含果园 9 棵）、松 34→98（含北松林/外圈山脊）、竹 37→71 丛（376 竿）、山石 110→202、芦苇 61→100、草 1800→3300、野花 230→400；落花/流萤新增果园/后山红枫/东岸竹海/听泉潭/茶田源，炊烟新增 5 座新屋烟囱。所有旧 NPC/动物路线 0 阻挡（含新树/新石/新道具/新屋/新田碰撞）。
- **三角账**：world **154,302**（地形 45,000 + 草 19,800 + 竹竿 15,040 + 树 7,500 + 松 5,880 + 石 4,040 + 竹叶 3,899 + 田块 3,814 + 旧建筑/地标等）+ props **995,742** + NPC **293,518**（10 人不变）+ 动物 **111,652**（不变）+ 主角 **29,404**（simcheck 实测）= **1,584,618**（≈1.585M，≤1.6M；较 M47 约 +386,759）。若按 M46 的保守主角口径 39,614 计为 1,594,828。掉帧可关项：`?props=0`（-99.6 万三角/78 碰撞）最有效；其次 `?npc=0`（-40.5 万）；或后续调低草 3300/竹 376/松 98。
- **测试**：① `node tools/simcheck.mjs` **0 errors**（10 位村人真 GLB 解码/搭话/话头/继续/告辞、hero 接入、动作/轻功/闪避、传送地标全部通过）；`NPC_PROBE=1` 仍 0 errors。② 临时 `check.mjs`（真 GLTFLoader+Meshopt + 真 World/Props）：新 18 条路中心线 0 阻挡；旧路仅保留既有紧点（家碰撞盒/路口指路牌/旧告示牌/老槐/井/茶坊，均非新碰撞，且无新道具挡旧路）；NPC home/wander + 狗 10 点 + 牛/羊/猪环线 8cm 采样 + 5 鸡 + 出生点/传送点 0 阻挡；全图 0.4m 网格 BFS 从出生点可达 31,020/31,048 开放格（99.9%），30 个新区目标点（打谷场/宗祠/三农舍/稻田/药田/果园/竹屋/听风亭/练功场/后山云台/听泉潭/竹庐/茶田/松风桥两端/旧溪桥两端等）全部可达；新见闻点均能在提示半径内触达。③ `collidecheck.mjs`：新道具 0 重叠/0 悬空/0 入水；旧道具 0 穿透。④ `mainprobe.mjs`：12 新见闻点 prompt/area + 新区区域名 + 旧 5 点回归 + `?props=0` 冒烟全通过。⑤ 坡度/高度：新区建筑地坪 0.13~0.28m，新路 0.1%~4.2%，边界 0.22~1.79m；BFS 99.9% 开放格可达（游戏无坡度限制，仅按可视/落脚检查）。
- **视觉自检（数值/代码层）**：地形外扩后山脊、远山、青崖、天空、雾、水面覆盖全部新边界（地形边距 30~42m；远山内缘≈77m 与地形边缘 78m 衔接；天空 230m > 最远山 210m；雾远 190m）；新屋舍沿用同一 `buildHouse` 材质/屋顶/门窗/匾额体系，农舍茅草、宗祠青瓦加大、竹屋竹庐带柴垛葫芦；路网在 PADS/田块/桥头/屋前连续整平并铺飘带；田块有土垄/水层/作物，亭/台/潭有石基/石灯/栏杆/涟漪/栈桥；旧区与新区以 18 条土路+双桥成环，无孤岛（BFS 99.9%）。**无头环境无法截图**：需实机看远山/雾比例、田块作物与 Tripo 道具的质感差、攒尖瓦顶 UV、栈桥不可走、新村舍与旧村屋的尺度/光影一致。
- **实机需看**：① 新远山环/雾 42~190m 下，从村口/后山/东岸看边界是否自然、是否露出地形边缘；② 田块（稻秧/茶棵/菜棵/药草）规模与密度是否“像田”、田埂碰撞是否挡路；③ 三座农舍+宗祠+竹屋/竹庐的比例/屋顶/烟囱/柴垛/水缸与旧屋是否统一；④ 听风亭可走入的柱/凳碰撞、匾额/瓦顶 UV、灯笼位置；⑤ 听泉潭水面/涟漪/栈桥/睡莲/卵石/芦苇与“听泉潭”提示；⑥ 松风桥宽度（2.1m）会车/与山羊路线（z≈-20.7）间距；⑦ 新路与田埂/打谷场/屋阶衔接处有无悬空或压草；⑧ 总 1.585M 三角在手机上的帧率（关 props 对比），以及 98 棵松/376 竿竹/3300 草的实际观感；⑨ 新区见闻点文案与区域名切换是否顺口；⑩ 旧路径紧点（家东/路牌/茶坊）是否仍好走（本轮未新增阻挡）。
- **改动文件**：`js/config.js`、`js/terrain.js`、`js/world.js`、`js/landmarks.js`、`js/buildings.js`、`js/props.js`、`js/main.js`、`README.md`、`qingya/PROJECT_STATUS.md`；未改 `index.html`/`css/style.css`/`js/hud.js`/`js/camera.js`/`js/controls.js`/`js/tripohero.js`/`js/character.js`/`tools/`；`js/npcs.js` 未改（坐标/路线/台词全保留）；未联网、未引入新素材、未 git commit。临时探测脚本放 `$TMPDIR/expand/`（`check.mjs`、`collidecheck.mjs`、`mainprobe.mjs`、`props0.mjs`），不入库。

## M49（2026-12-27）建筑尺度放大收尾 + 匾额整体加大挂高 + 放大后冲突清零

> 承接：前一子代理只把 `config.js` 10 栋屋尺寸改大后中断；本轮核对后**不再改屋尺寸**（仅按冲突微调项全部落在路径/道具/地形/落点），完成牌匾、PADS/溪岸、冲突修复、全量验证与文档。改动文件：`js/config.js`、`js/buildings.js`、`js/landmarks.js`、`js/terrain.js`、`js/props.js`、`js/npcs.js`、`README.md`、`qingya/PROJECT_STATUS.md`；未改 `index.html`/`css/style.css`/`js/hud.js`/`js/camera.js`/`js/controls.js`/`js/tripohero.js`/`js/character.js`/`js/world.js`/`tools/`；未联网、未 git commit。临时探针放 `$TMPDIR/expand/`（`check.mjs`、`collidecheck.mjs`、`mainprobe.mjs`、`plaque_probe2/3.mjs`、`pads_probe2.mjs`）。

- **10 栋屋最终尺度（冻结；檐口=0.12+0.34+墙高）**：家 6.9×5.5、墙 3.10+瓦顶 2.40（檐口 3.56m）；药庐 6.2×5.0、2.80+2.10（3.26m）；村塾 7.1×5.5、3.20+2.50（3.66m）；青崖茶坊 6.6×5.2、2.95+2.30（3.41m）；陆氏宗祠 8.0×6.0、3.60+2.85（4.06m）；南坡/溪南/西坡农舍 6.3×5.1、2.95+2.20（3.41m）；竹屋/竹庐 6.1×5.0、2.80+2.10（3.26m）。`buildHouse` 门/窗/廊柱硬编码复核：**门洞净高 2.155m（≥2.1）、净宽 1.40m（≥1.15）、门扇 1.20×2.02m**（门柱 ±0.78 宽 0.16、门楣底 F+2.155）；前窗 1.00×0.92m（窗台约 1.42m、窗顶约 2.38m）、侧窗 0.84×0.84m；台基 w+1.08 / d+1.08、门阶随 w 同比；廊柱高 wallH-0.12。结论：门/窗/廊柱无小门矮窗，无需再放大。
- **匾额全表（`makePlaque` 保留，板=面+0.16；底/顶为世界坐标，实测自网格顶点）**：
  - 家 1.90×0.88（板 2.06×1.04，底 2.60 / 顶 3.64m，瓦面 3.70，净空 0.06）；药庐 2.20×0.82（底 2.40 / 顶 3.38，瓦面 3.40，净空 0.02）；村塾 2.20×0.88（底 2.60 / 顶 3.64，瓦面 3.81，净空 0.17）；青崖茶坊 3.00×0.88（底 2.42 / 顶 3.46，瓦面 3.56，净空 0.10）；南坡/溪南/西坡 2.20×0.88（底 2.42 / 顶 3.46，净空 0.10）；陆氏宗祠 3.00×0.90（底 2.80 / 顶 3.86，瓦面 4.21，净空 0.35）；竹屋/竹庐 2.20×0.82（底 2.40 / 顶 3.38，瓦面 3.40，净空 0.02）。
  - 规则：字宽 1/2/3/4 字 = 1.9/2.2/2.6/3.0m；高 0.82~0.90（矮檐三屋 0.82，其余 0.88/0.90）；底边 ≥2.40m；`buildHouse` 用「匾面处瓦高 − 0.02m」做安全钳制，故药庐/竹屋/竹庐底边正好 2.40m、顶 3.38m（瓦面 3.40m，2cm 净空，不穿屋檐）；家/村塾底 2.60，茶坊/农舍 2.42，宗祠 2.80。檐下灯笼改挂「匾半宽+0.40m」外侧（且不越廊柱），不再压住匾面。
  - 问剑台 2.60×0.95（板 2.76×1.11，底 3.14 / 顶 4.26m；门楼柱 3.3→3.65、梁 +0.35、瓦顶 +0.35，并**修正门楼小瓦顶两坡旋转方向**——原 `side*-0.36` 把屋面装成中间凹/两端翘的 V 形、脊梁悬空且匾顶穿瓦；改 `side*+0.36` 后瓦面下沿在匾处 4.34m、净空 0.08m）；听泉 1.80×0.75（板 1.96×0.91，底 1.56 / 顶 2.47m；双柱 2.5m、横梁 2.48m ≥2.0m；木牌由 (17.15,-2.72) 南移 1.08m 到 (17.2,-3.8)——原落点放大的 1.8m 匾右缘距听泉石岩体仅 0.05m、右柱 0.12m，移后板缘 0.33~0.36m、柱 0.51m，离 northE 路 1.50m、离 medit 见闻点 1.96m，碰撞仍 r=0.32）；听风亭 2.00×0.80（板 2.16×0.96，底 2.67 / 顶 3.63m，亭瓦面 4.16，净空 0.53）；登高望远 1.80×0.72（板 1.96×0.88，底 1.27 / 顶 2.15m；碑身 2.02×1.85、碑帽 2.2m、碑身顶 2.42 / 碑帽顶 2.63，碰撞 r 0.62→0.82）；栖云坞山门 2.80×1.00（板 2.96×1.16，底 3.06 / 顶 4.22m；山门加高约 10%：柱 3.45→3.80、梁 +0.38、瓦顶 +0.38，檐口 4.28 / 瓦面 4.67 / 脊顶约 5.11m；灯笼外移到柱外侧 ±2.08、挂主梁两端；灯笼串 y 1.89→2.25 跟下梁同步 +0.36m）；指路牌三块 1.35×0.55（板 1.51×0.71，杆 2.35→2.95m，三层 2.50/1.98/1.46m、臂长 0.84m、取消原 0.9/0.85 压扁缩放）。`buildMisc` 仅此一处指路牌，已核对。
- **药圃入口（用户重点）**：两柱 3.0m（0.24 粗 + 0.40 石础）+ 2.82m 横梁 + 小瓦檐（檐口 2.96 / 脊 3.41 / 脊木顶 3.49m）+ 脊木；**「药圃」匾 1.80×0.90m（板 1.96×1.06）**，网格实测**匾底离地 1.86m、匾顶 2.92m**（阿蘅 1.58m：底高过她 0.28m、顶高过她 1.34m）；门架脊顶世界 3.64m、柱顶 3.56m。柱碰撞 0.16→0.19；石灯经实测不挡路（离 west 路中心 0.68m）**留在原位**（曾试移 0.35m 到东侧，反而压到 west 路中心 0.40m，已回退）。阿蘅 home/wander、沈婆婆、garden 土路端、动物路线、药圃见闻点全部 0 阻挡。
- **冲突修复**：① 许先生 home (-0.6,-3.4)→**(0.15,-0.9)**、yaw 2.3→0.5（放大后村塾前廊东侧台阶外、右前窗下；离土路端 1.44m、离母鸡 1.17m、离石伯 2.78m；`simcheck` 搭话/`NPC_PROBE` home ok）；② 大黄路线：(-7.55,7.85)/(-9.9,11.3)/(-7.9,8.5) → **(-6.9,7.9)/(-9.7,10.15)/(-7.4,8.3)**（贴着告示牌西侧绕新家山墙，8cm 采样最小净空 0.23m；并在 (-9.7,10.15) 折返，仍算「山门内」），(2.45,4.9)→**(2.1,4.65)**（离茶坊路端 0.25m）；③ eastSouth 末两点 (29.6,12.2)/(32.0,13.0)→**(29.0,12.8)/(31.8,13.35)**（绕放大后竹庐前左角；清障后中心线最小净空 0.65m）；④ 旧道具 4 件（均 ≤0.6m）：水桶 (-1.80,-6.70)→**(-2.00,-7.00)**（0.36m，避村塾盒）、家后院东篱 (-14.15,11.00)→**(-14.20,11.40)**（0.40m，避家盒 0.12m、离柴门 0.22m；东移会撞山门西石狮，故北移）、农具架 (4.00,13.00)→**(3.60,13.40)**（0.57m，避茶坊放大后的酒坛 0.18m、离石槽 0.33m）、铜钟 (1.10,-0.30)→**(0.80,0.00)**（0.42m，移到前廊东端窗下，离墙 0.32m）；⑤ 宗祠新道具：石狮 (-3.80/3.20,26.00)→**(-2.75/1.75,25.45)**（新阶前对望、距新盒 0.13m、离南大道 0.90m）、石香炉 (4.00,28.80)→**(4.60,28.80)**（距新盒 0.20m）；⑥ **听泉木牌** (17.15,-2.72)→**(17.2,-3.8)**（放大后的 1.8m 匾右缘原距听泉石岩体仅 0.05m、右柱 0.12m；南移 1.08m 后板缘 0.33~0.36m、柱 0.51m，仍离 northE 路 1.50m、离 medit 见闻点 1.96m）；⑦ 见闻半径：家 3.8→4.2、药庐 3.7→4.0、村塾 3.9→4.5、茶坊 3.7→4.2（其余 19 处不变；23 处全在提示半径内触达、0 边缘警告）。
- **PADS 与临溪屋基（新增 `hardPadAt`）**：10 栋屋垫层 r0/r1 放大 0.8~1.4m（家 5.8/9.2、药庐 5.4/8.6、村塾 6.0/9.4、茶坊 5.6/9.0、农舍 5.8/9.2、宗祠 6.6/10.5、竹屋/竹庐 5.6/9.0）。实测发现：放大后的村塾后角、茶坊后角、宗祠东南角落在溪岸坡脚，`heightAt` 的溪流下切最后执行会把台基四角切到水面以下（**村塾后角 -0.69m、茶坊后角 -0.66m、宗祠东南角 -0.27m**；旧版屋小时也有类似但更轻），台基悬空/溪水从屋角下穿过。新增 `HARD_PADS`+`hardPadAt`：10 栋屋台基矩形（外扩 0.25m）内溪流不下切、向外 0.85m 平滑过渡；溪水改贴台基外侧流（村塾后 z=-7..-3 剩 2.2~2.6m 宽、茶坊后 2.5m 宽，仍连续；未改 world.js 水面，靠地形抬高自然遮住水下部分）。**实测台基角+门前+廊柱地面高差：家 0.036 / 药庐 0.044 / 村塾 0.035 / 茶坊 0.020 / 南坡 0.056 / 溪南 0.046 / 西坡 0.081 / 宗祠 0.027 / 竹屋 0.091 / 竹庐 0.038m（全部 ≤0.12m；站面 0.12~0.26m）**；墙脚高差 0.017~0.076m。
- **测试结果（合并态全量复跑；`guoman-look` 的 LOOKS 年番风落盘后 12:56–12:58 复跑，运行前后文件 mtime 未变）**：① `node tools/simcheck.mjs` → **0 errors**（10 位村人真 GLB 解码/搭话/话头/继续/告辞全过，10 个 talk ok）；`NPC_PROBE=1` → **0 errors**，`xuxiansheng home (0.15,-0.9) ok`，旧 7 点 scan 仅作旧位对照。② `check.mjs` → **0 errors / 0 warnings**：18 条新路中心线 0 阻挡、旧路无新道具阻挡、NPC/动物/鸡/传送点 0 阻挡、BFS 30519/43166 开放格可达 30483（99.9%）、30 个目标点全达、23 见闻点全触达无边缘警告、新↔新最小 0.20m、新↔旧 0.99m、旧 63 道具三角不变。③ `collidecheck.mjs` → **new↔base 0 / old↔base 0 overlaps**（base 249 + props 78 碰撞；new 最小 0.00 为 fish-basket-pond 贴 eastPond 边、old 最小 0.01 为 mill 贴药庐盒，均合法贴边）；新道具 bottom-ground -0.03~-0.10m。④ `mainprobe.mjs` → **28 ✓ / 1 ✗**：12 新见闻点 + 旧 5 点（老槐/井/听泉石/问剑台/木人桩）全部 ✓；仅「村南田畴 (-30,29.6)」为 **M48 既有**探针点落在西坡稻田碰撞盒内（已用 `backup_pre_m49` 复跑基线确认同样 ✗，非本轮回归；不改 tools/ 与本轮范围外的田块）。⑤ 三角：world 153,639 + props 995,742 + NPC 293,518 + 动物 111,652 + 主角 39,614 = **1,594,165（≈1.594M）**≤1.6M；旧 63 道具 692,621 / 新 30 道具 303,121 不变。⑥ 8902：`GET /` → **200**（本轮收尾时 16,372 B，index.html 由并行 UI 线更新）。⑦ 合并态期间 `js/world.js`/`textures.js`/`main.js`/`controls.js`/`index.html` 由 `guoman-look` 等并行线改动，非本轮改动；本轮只动上述 8 个文件。
- **文档**：`README.md` 增 M49 建筑尺度/匾额全表/药圃门架/冲突修复段；对话描述按要求改为「**对话为底部居中透明渐变（鸣潮式，PC 宽约 880px、高约 18~28vh；触屏同款贴底）**」（本轮按约束未改 css/hud/index，UI 实装以并行 M49-UI 为准）；已知限制更新总三角 1.594M。
- **实机需看**：① 10 栋屋新比例在村道/田畴里的观感，家门口 6.9m 面阔是否与院墙/桃树/山门挤；② 新匾额字号清晰度（尤其 1.9m 单字「家」、3.0m 四字「青崖茶坊/陆氏宗祠」），以及矮檐三屋匾顶离瓦面仅 2cm 是否显挤、是否与檐下灯笼/春联相压；③ 问剑台门楼加高 0.35m + 瓦顶改正常两坡后的剪影、布幡/灯笼/匾比例；④ 栖云坞山门加高 10% 后与牌坊/石狮/灯笼串（已随下梁抬高 0.36m）的协调，山门两柱外侧灯笼挂法；⑤ 药圃门架 3.64m 高、匾底 1.86m：站在门前/阿蘅旁看是否「高过阿蘅」且不压小瓦檐，石灯贴檐角是否挤；⑥ 听泉木牌/听风亭/登高望远石碑放大后与周边石头/石栏/松枝的遮挡；⑦ 临溪硬垫层：村塾后、茶坊后溪水贴台基外侧流是否自然（溪面变窄 2.2~2.6m、台基边是否出现陡坎/露石），以及 pad 边缘斜坡与芦苇/卵石是否穿插；⑧ 许先生新位置（前廊东侧台阶外）是否像「坐在廊下批字」、与母鸡/书案/茶坊路的距离；⑨ 大黄在新家山墙—告示牌夹道会车、茶坊前折返是否自然；⑩ 水桶/东篱/农具架/铜钟 0.4~0.6m 微移后是否仍像原位；⑪ 宗祠石狮/香炉贴着新墙根是否协调；⑫ 1.594M 三角与 249 个基础碰撞（树/石避让微调后 -3）在手机上的帧率。

## M50（2026-12-27）国漫年番风观感 + 主角年番 v2 + 对话立绘 + 青崖宗弟子 + 5 件道具

> 新账号（约 25,000 分）本轮把「3D 国漫年番风」落地，并补齐第四批资产：**主角·年番 v2**、**第 11 位村人「青崖宗弟子」**、**5 件乡村道具**与**对话卡立绘头像**；场景/建筑/旧 NPC/旧道具坐标均未动。并行子代理分别负责年番风观感（LOOKS/灯光/天空/材质/`G` 切换）与立绘（12 张 `portrait_*.jpg` + 对话卡/帮助卷首/开场 UI）；本集成线负责主角 v2 替换与实测、青崖宗弟子与 5 道具落位/接入、全部验证与文档（`js/npcs.js`、`js/props.js`、`assets/`、`README.md`、本文件）。

- **年番风观感（`G` / `?look=guoman`，默认仍写实武侠）**：`js/config.js` 新增 `LOOKS`（`wuxia` 基线 / `guoman` 年番风），`js/world.js` `applyLook` 一次切换曝光（1.04→1.10）、`#game-canvas` CSS 滤镜（`saturate(1.12) contrast(1.04) brightness(1.02)`）、半球/太阳/环境光、雾（42~190→40~172m）、青蓝+暖云天空（懒烘焙第二张天空贴图）、水面清亮度、远山冷色自发光、Tripo 材质粗糙度（×0.86）与 `body.look-guoman`；`js/main.js` 加 `G`（`controls.js` KeyG→`onAction('look')`）/`?look=guoman`/`?look=wuxia` 与 toast（观景中 `toast.look-switch` 仍可见）；新增 2 盏不投影灯：冷色轮廓光（`rim`，仅 guoman 入场景、随镜头绕主角侧后上方勾边）与观景面光（`photoFill`，仅 `guoman + V 观景` 生效、从镜头侧上方打向面部），wuxia 时两灯移出、灯数/曝光/雾/滤镜与 M49 基线一致。**实测**（真 main boot + tick）：`?look=guoman` 启动 → look=guoman、exposure=1.10、filter 生效、lights=4、rim=true、photoFill=false、body.look-guoman=true；`toggleLook()` → wuxia、exposure=1.04、filter 清空、lights=3、rim=false；`setLook('guoman')` 回年番；进入观景后 photoFill=true。无头环境无法截图，观感需实机确认。
- **主角·年番 v2（`assets/hero_tripo.glb`，旧 v1 备份 `art/tripo/hero_tripo_v1.glb`，不留在 assets；`assets/hero.glb` 低模回退未动）**：`art/tripo_mcp/out/hero2.glb`（2.29MB，md5 `c5c86fb7…`）替换；**79,558 三角**（旧 v1 39,614）、**3 张 2048×2048 PBR 贴图**（basecolor 589,990B / normal 290,953B / RM 599,911B，共约 1.48MB）、Mixamo **65 骨**、五动作 **idle 15.33s / walk 2.33s / run 1.27s / jump 2.23s / slash 6.60s**（clip 名与旧版一致，`js/tripohero.js` 原样沿用未改）。**身高**：原始 bbox 高 0.9805m × 1.88 缩放 = **1.843m**（旧 v1 约 1.84~1.88m，未再调到 1.90，与村人 1.72~1.82m 协调）。
  - **直测**（真 GLTFLoader+Meshopt → `TripoHero`，`cache/tmp/wave_g/hero2_check.mjs`）：clips/actions 五段全读到、triangles=79,558、`QY_TripoHero` 入场景、Mixamo 骨 20 根（Hips/RightHand…）、`attachSwordModel` 返回 true 且 `QY_TripoSword.parent = mixamorigRightHand`、收剑隐藏/握剑显示；状态切换 idle→walk→run→jump→落地 idle→chop(slash clip@3.36)→idle→thrust(idle 底+程序化)→dodge(run 底) 全部正常；剑尖不穿地（idle 90 帧剑 bbox 最低 y=0.04，与 v1 0.05 一致；chop 命中帧剑世界 y 0.05~1.26、xz 0.89×1.54m）。
  - **真 main boot**（`?npc=0&hero=tripo`，`cache/tmp/wave_g/hero_boot.mjs`）：`[青崖3D] Tripo hero ready { tris: 79558, clips: [idle,walk,run,jump,slash] }`，characterTriangles=79,558；跑帧 idle/walk/run/jump→land/chop 全过，sword.glb 异步挂到 RightHand、armed 时可见。**回退**：`?npc=0&hero=lowpoly` → 无 QY_TripoHero、`assets/hero.glb` 接入（29,462 三角，`QY_HeroRoot`），游戏可跑。
- **对话卡立绘头像**：`assets/portrait_<id>.jpg` 12 张（hero + 11 村人，含 `portrait_dizi.jpg`，每张约 20~30KB）；`index.html` 加 `#talk-avatar` 圆形金环与帮助卷首主角小圆像；`js/hud.js` `TALK_PORTRAIT_IDS` 白名单 + 无图/加载失败 `hidden` 兜底；`css/style.css` 配套样式；对话流程/HUD 其余不变。青崖宗弟子立绘随其接入自动生效（预埋）。
- **青崖宗弟子（第 11 位村人，`assets/npc_dizi.glb`，md5 `6329899a…`，29,206 三角 / 1.15MB / 3 贴图 / idle·walk·turn）**：Tripo 外门弟子（面朝 +X、底 y=0），height 1.72m；`js/npcs.js` 新增 `id:'dizi'`、`name:'青崖宗弟子'`、`role:'青崖宗外门弟子 · 随执事出行'`，名字牌自动生成。**位置**：山门内东侧、柳照野旁（东石狮内侧 / 告示牌东侧草地）——home `(-6.35,10.55)`，yaw 1.50，2 点小踱步 `(-6.35,10.55) ↔ (-6.05,10.35)`（0.36m，pause 8~14s、speed 0.45）。净空：离柳照野 **2.00m**（最近 NPC）；东石狮/告示牌/手推车碰撞边 0.69~1.01m；狗路 2.41m；土路缘约 1.6m；home/wander 均 `blockReason(0.34)=null`、不在溪中、地面 0.19~0.22m。**台词**：3 话头「你是青崖宗的？/ 跟着柳执事做什么 / 收徒的事你知道吗」+ 4 句闲话 + 2 句迎客；入门两年、随执事支案磨墨理名册，青涩恭谨、崇拜柳执事/宗门但说实话（“我也才入门两年”“执事说名册看心性——遇事慌不慌，见利让不让，答应过的话记不记得”“宗门不是许愿的地方。收徒不收礼，也不看门第”）；无任务、无主线、不替执事拿主意，不写死日期。`simcheck` 11 人搭话/话头/继续/告辞全过；`NPC_PROBE=1` dizi home/wander 全 ok。
- **M50 新道具 5 种 / 7 实例（`js/props.js`：`PROP_MODELS` 44→49、`PROP_PLACEMENTS` 93→100、碰撞 78→85、投影 48→51）**：新模型 5 件合计 49,228 三角（粮袋堆 9,772 / 药罐药碾 9,808 / 石锁一对 9,984 / 陶花盆 9,944 / 竹篮 9,720），7 实例合计 68,892 三角。落位（实测底-地 -0.04~-0.06m、高 0.45~0.97m；均 `blockReason` + 土路中心线/路缘 + 狗/猪/牛/羊/鸡路线 + NPC/旧道具净距校验）：
  - `rice-sack-thresh` 粮袋堆 `(-10.20,26.00)` scale 1.25 yaw 1.30 sink 0.06，圆碰撞 r0.64、投影、高 0.97m——**打谷场南缘**（石碾边 1.03m、水桶 1.70m、土路缘 0.48m）。
  - `medicine-jar-hut` 药罐药碾 `(-13.00,-7.50)` scale 0.85 yaw 0.15 sink 0.05，圆碰撞 r0.46、投影、高 0.57m——**药庐东侧檐外、晒药架南**（药庐台基 1.28m、晒药架 1.86m、沈婆婆约 1.8~2.2m、土路缘 0.62m；药庐门前 1.4m 环被药柜/土路/沈婆婆占满，故落东侧檐外）。
  - `stone-lock-train` 石锁一对 `(-13.70,-25.20)` scale 1.05 yaw 1.72 sink 0.05，盒碰撞 hw0.19×hd0.54、投影、高 0.49m——**松林练功场东北、练功木人桩北 1.7m / 兵器架东 2.2m**（土路缘 0.85m；与西南角程序化石锁 (-15.0,-27.8)/(-14.55,-28.35) 错开 2.9~3.4m）。
  - `flower-pot-ancestral` 陶花盆 `(1.90,24.00)` scale 0.80 yaw 2.50 sink 0.04，小圆碰撞 r0.30、不投影、高 0.56m——**宗祠前庭入口东侧石灯旁**（石灯 1.1m、东石狮 1.46m、土路缘 1.34m）。
  - `flower-pot-tea` 陶花盆 `(-3.40,6.40)` scale 0.80 yaw -0.70 sink 0.04，小圆碰撞 r0.30、不投影、高 0.56m——**茶坊西侧石桌茶座旁**（石桌 2.2m、酒旗 2.6m、土路缘 3.17m、猪环线 0.89m；茶坊门前被母鸡/茶摊/骆货郎/狗路占满，故落西侧茶座）。
  - `bamboo-basket-garden` 竹篮 `(-13.40,-3.50)` scale 0.45 yaw 1.50 sink 0.05，小圆碰撞 r0.24、不投影、高 0.45m——**药圃入口外路肩**（药圃路南侧、晒药架北 1.3m/边 0.28m；离药圃路中心约 1.0m、离药用门架 2.5m）。
  - `bamboo-basket-veg` 竹篮 `(-6.90,18.60)` scale 0.45 yaw -0.30 sink 0.05，小圆碰撞 r0.24、不投影、高 0.45m——**村南菜畦西北角、菜畦路旁**（菜畦西缘 0.82m、告示牌 1.46m、土路缘 0.34m）。
- **资产与美术归档**：`hero2.glb`→`assets/hero_tripo.glb`（md5 一致）、`dizi.glb`→`assets/npc_dizi.glb`、5 件道具→`assets/prop_*.glb`；旧主角 `assets/hero_tripo.glb` 备份 `art/tripo/hero_tripo_v1.glb`（7.2MB，md5 `36f8c4e2…`）。预览：`hero2_preview.jpg`→`/sdcard/Download/青崖问道美术/主角年番v2_tripo_preview.jpg`、`dizi_preview.jpg`→`青崖宗弟子_tripo_preview.jpg`、5 件→`props3/`（粮袋堆/药罐药碾/石锁一对/陶花盆/竹篮_tripo_preview.jpg）。assets 现 81 文件 = 69 GLB（hero_tripo/hero/sword + 15 npc_* + 51 prop_*）+ 12 立绘，全部被运行时引用。
- **三角账（M50 后）**：world **153,639** + props **1,064,634**（唯一模型 548,235 / 49 种；旧 995,742 + 新 68,892）+ NPC **322,724**（旧 10 人 293,518 + dizi 29,206）+ 动物 **111,652**（不变）+ 主角 **79,558**（v2） = **1,732,207（≈1.732M）**；较 M49 的 1,594,165 增 138,042（主角 +39,944、NPC +29,206、新道具 +68,892）。colliders：基础 249 + NPC 11 + props 85 = **345**（`?props=0` 260、`?npc=0` 334）。若手机掉帧优先 `?props=0`（-106.5 万三角/85 碰撞）。
- **测试结果（M50 合并态）**：
  - ① `node tools/simcheck.mjs` → **0 errors**：11 位村人（含 dizi）真 GLB 解码/站位/搭话/4 话头/继续/告辞全过（`npc setup: dizi tris=29206 h=1.72 clips=idle,walk,turn`，`talk ok: dizi prompt=青崖宗弟子`）；`NPC_PROBE=1` → 0 errors，dizi home/wander 全 ok。`?look=guoman`、`?props=0`、`?npc=0` 各跑完整 simcheck 均 **0 errors**。
  - ② `check50.mjs`（`check.mjs` 适配 M50 计数，临时脚本不入库）→ **0 errors / 0 warnings**：49/49 模型、100/100 实例、0 失败；props 三角 1,064,634、唯一 548,235、碰撞 85、投影 51；18 条新路中心线 0 阻挡；NPC/动物/鸡/传送点 0 阻挡；BFS 30,404/30,455 开放格可达（99.8%）；30 个目标点与 23 见闻点全过；新 7 实例底-地 -0.04~-0.06m；新↔新最小 3.32m、新↔旧最小 0.33m（bamboo-basket-garden↔herbrack）、新↔场景最小 0.39m（rice-sack↔石碾）；旧 93 实例/995,742 三角完全不变；dizi home/wander ok、离柳照野 2.00m。
  - ③ `collide50.mjs`（`collidecheck.mjs` 适配）→ base 249 + props 85；**new↔base 0 overlap**（最小 0.39）、**old↔base 0 overlap**（最小 0.00：fish-basket-pond 贴听泉潭边，既有）；新道具底-地 -0.04~-0.06、高 0.97/0.57/0.49/0.56/0.45。
  - ④ `mainprobe.mjs` → **28 ✓ / 1 ✗**：仅「村南田畴 (-30,29.6)」为 M48 既有基线失败（落西坡稻田碰撞盒内，非本轮回归）；12 新见闻点 + 旧 5 点 + 区域名全过；打谷场/宗祠/松林练功场等邻近新道具的探针点均正常。
  - ⑤ 8902：`GET /` **200**（17,130 B）；`/assets/hero_tripo.glb`、`npc_dizi.glb`、5 件 `prop_*` 均 **200**（字节与磁盘一致）。
  - ⑥ 主角 v2 直测 + 真 main boot（三路径：trim、lowpoly 回退）与观感切换探针见上；`tools/tripotest.mjs` 逻辑未改（`TripoHero` 未改）。
- **积分账（新账号）**：本轮消费 **365 分**（`art/tripo_mcp/wave_f/spend.log` 2026-12-27 记录）：hero2 110（多视图 30 + 绑骨 20 + idle/walk/run/jump/slash 各 10，其中 run 重试 1 次 +10）；青崖宗弟子 80（多视图 30 + 绑骨 20 + idle/walk/turn 各 10）；5 件道具 35×5=175；**余额约 24,600**（25,000-365≈24,635，以 Studio 页面为准）。
- **改动文件**：本集成线只改 `js/npcs.js`（+dizi 与头注）、`js/props.js`（+5 模型/7 摆位/统计注释）、`assets/`（6 个 GLB 替换/新增）、`README.md`、`qingya/PROJECT_STATUS.md`；旧主角备份 `art/tripo/hero_tripo_v1.glb`；`/sdcard/Download/青崖问道美术/` 7 张预览。**未改** `index.html`、`css/style.css`、`js/hud.js`、`js/main.js`、`js/tripohero.js`、`js/character.js`、`js/config.js`、`js/world.js`、`js/controls.js`、`tools/`（其中观感/立绘相关改动由并行子代理完成，本线只做验证与文档）；未联网、未 git commit。临时脚本放 `/data/user/0/com.deepseek.harness/cache/tmp/wave_g/`（`hero2_check.mjs`、`hero_boot.mjs`、`hero2_info.mjs`、`check50.mjs`、`collide50.mjs`、`look_probe.mjs`、`prop_scan.mjs` 等），不入库。
- **实机需看**：① 年番风观感：轮廓光在正面/侧面/背面镜头的勾边强度与是否过曝，观景面光下主角面部/发丝是否自然，青蓝天空+暖云+雾 40~172m 的远景层次，`G` 切换时曝光/色调跳变是否顺（toast 提示）；② 主角 v2：1.843m 与村人/门洞/剑长比例，五动作的步幅/脚滑/挥剑锚点/剑尖与衣摆穿模（沿用 v1 锚点未重调）、面部近景与 2K 贴图质感、旧 v1 与新 v2 的观感差异；③ 立绘：12 张在 PC/触屏/竖屏对话卡与帮助卷首的裁切、圆环、遮挡，无图/破图兜底；④ 青崖宗弟子：站在柳照野旁是否像随行、2 点小踱步与随机转头是否自然、名字牌/立绘/台词是否对得上、与东石狮/告示牌/手推车的视觉间距；⑤ 5 件新道具：粮袋堆在打谷场南缘、药罐药碾在药庐东侧檐外（离药庐门 3m、是否显偏）、石锁在木人桩旁（与西南角程序化石锁并存是否重复）、两花盆（宗祠石灯旁/茶坊西侧石桌旁）、两竹篮（药圃入口路肩/菜畦西北角）的近景手绘质感、比例、朝向与贴地；⑥ 新道具 7 个小半径碰撞（花盆 r0.30/竹篮 r0.24）是否绊脚或挡镜头；⑦ 1.732M 三角、85 道具碰撞在手机上的帧率（对比 `?props=0`）；⑧ 石锁/花盆/竹篮在小半径碰撞下玩家贴身走过是否穿模。
