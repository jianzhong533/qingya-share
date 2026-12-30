# M66「止血 + 自动检查」交付说明（README_M66_GUARD）

> 时间：2026-12-29 · 范围：`qingya3d/js/heroparts.js`、`qingya3d/tools/**`、`qingya3d/package.json`。
> 未改：`main/tripohero/char_look/config/charparts/npcs/paths/world/props*.js`、`index.html`、`css/**`、`art/**`、README、git、端口、手机副本。

## 0. 一句话

M63–M65 的「颈套→坐低头→整圈高领」是**以贷养贷**：真实问题只有一个（头件颈底切边太高/太宽），却被三层程序化几何遮。
M66 只做两件事：**把补件默认关掉、头位退回有依据的 0.941**；并补上**不和被测对象共用事实源**的断言 + 一键全测 + 文档口径守卫。
本轮**没有新增任何补丁式几何**；`NECK_FIX` 的几何与参数保持原样，只改默认开关与注释。

## 1. 止血改动（`js/heroparts.js`，3 处）

| 项 | 改前 | 改后 | 依据/备注 |
|---|---|---|---|
| `NECK_FIX.enabled` | `true` | **`false`** | 补件默认关；`?neckFix=1` 仍可手动开（调试），`?neckSleeve=1` 仍开肤色颈套 |
| `neckFixEnabled` 解析 | `NECK_FIX.enabled && qs.get('neckFix') !== '0'` | `qs.get('neckFix') === '1' \|\| (NECK_FIX.enabled && qs.get('neckFix') !== '0')` | 否则默认关后 `?neckFix=1` 打不开；现在 1=强制开、0=显式关、缺省=关 |
| `HERO_PARTS.basePos.y` | `0.931`（M65 为遮颈坐低） | **`0.941`**（M63 之前有离线依据的值） | 1 raw=1.62m → 颈底 1.524m；头位不再为迁就补件而移动；注释写明"补丁引补丁/回到头件对位" |

注释同步：`NECK_FIX` 上方写清「M66 止血：默认关闭」及大白话理由；`basePos` 注释写明退回 0.941 的原因；
M63/M64/M65 的数值结论保留标注为"历史结论，仅 `?neckFix=1` 时生效"。

**数值验证（真 GLB + 真 TripoHero，见 `heroparts_check` 与 `cache/tmp/m66_probe.mjs`）：**
- 默认三角 **108,260**（49,240 衣身 + 59,020 头；补件不计入）✅ 与止血前一致
- `?hair=1` 三角 **126,035**（+17,775 尾件）✅ 不变
- 默认头 raw bbox y = **0.941 .. 1.1226**（退 0.941 前为 0.931..1.1126；物理发顶 1.8186m）
- 默认 `neckFix` 状态：`{enabled:false,status:'disabled',attached:false,tris:0}`，无 `QY_HeroNeckFix` rig
- `?neckFix=1`：高领 1,032 tris；`?neckFix=1&neckSleeve=1`：896+1,032=1,928；两者都不计入 `hero.triangles`
- `?body=0&hair=1`：181,636 不变，补件仍不启用

## 2. 测试共源整改（`tools/heroparts_check.mjs`）

**旧坏味道**：§9 里 `const K = HP.NECK_FIX.collar`，再用 `K.profile` 插值算"高领外半径 vs 切边半径"，期望值由被测常量推出来 → 实现一改，测试自动跟着绿。

**整改**：
1. 新增测试内硬编码常量表 `EXP`（**独立事实源，不读实现**）：三件资产三角、高领/颈套三角（1032/896）、高领 y 范围 0.934~0.976、
   椭圆半径 0.035/0.038、`a0=180/a1=540/seg=36/xScale=0.92/壁厚 0.003`、切边 raw≈0.966 与 r≈0.029、头位 0.941。
2. 覆盖校核改为**从 `buildNeckFixGeometry()` 产出的顶点实测半径**（y∈0.962~0.969 处 rmax=0.0360、y∈0.955~0.962 处 rmax=0.0380），
   与硬编码切边值比较；不再拿 `K.profile` 做期望。半径口径历史记录有 0.029 与 0.043~0.046 两个值，已在断言文案里标注"仅调试路径参考，重新启用前须人工复核"。
3. 断言从"默认开"改为"默认关 + 显式开"：新增 `NECK_FIX.enabled===false`、默认无 rig、`?neckFix=1` 开、`?neckFix=0` 关、
   `?neckSleeve=1` **不隐式开补件**、`?neckFix=1&neckSleeve=1` 才 1,928。
4. 头位相关断言 `0.931→0.941`、`1.1126→1.1226`、`1.802→1.8186`（3 处 + 调参换算 1 处）。
5. 结果：`passed=72 failed=0`（原 70/0；新增止血/默认关/开关解析/双开调试等断言）。

## 3. `tools/docs_rules_check.mjs`（纯静态，秒级，不依赖浏览器/GLB）

口径：**期望值硬编码在检查器里**（端口、白/黑名单、境名、违禁词），只把被测文件当"读数"。每 rule 打印 ✓/✗；文档漂移记为 ⚠（不改退出码，`--strict` 可升级为 fail；`--strict-history` 会把历史文档黑名单数字也升级为 fail）。

| # | 规则 | 判据 | 当前 |
|---|---|---|---|
| 1 | `port-single-source` | 主入口 18902（README+运行说明 ≥3 处）；`serve.js` 默认 8902 且可被 `PORT` 覆盖；8902 每处文档出现都标「旧入口兼容/仍是」；18903 仅下载；其它端口不得当入口（8788 为 PC 桥接调试，单独白名单）；只读核对 `cache/tmp/serve_watch.sh` 同时拉起 18902+8902 | ✓ |
| 2 | `url-switch-real` | 从 `js/*.js` + `index.html` 提取 `.get/.has/num/numQ/flag` 键（79 个）↔ README `?k` 键（含 `a/b/c` 展开；标注"已移除"的 `?pc=1` 不计多记）双向核对 | △ 见下 |
| 3 | `touch-default-policy` | `index.html` 有 `matchMedia(pointer: coarse)` + `q.set('touch','1')` + `location.replace` + `?desktop=1` 旁路；文档不得出现"要手动加 ?touch=1 才能用触屏"这类旧口径；README 须写"触屏自动" | ✓ |
| 4 | `hero-triangle-whitelist` | 白名单 {108260,126035,148674,181636,59020,17775,49240}；黑名单 {170638,175166,178777,162387,204184,55510,29018}。**代码/现行**（`js/**`+`tools/**`+`index.html`+`package.json`，跳过本检查器自身）出现黑名单即 fail；历史/规划/README/art 只列清单 | ✓（历史清单见下） |
| 5 | `no-bodge-default` | `NECK_FIX.enabled===false`；`?neckFix=1`/`?neckSleeve=1` 开关保留；NECK_FIX 注释不再出现"默认开/开启/启用"；`basePos.y===0.941` 且 x/z 未动；注释含止血理由 | ✓ |
| 6 | `no-quest-words` | `npcs.js`/`paths.js` **去注释后**不得出现 任务/接取/奖励/打勾/主线/派任务/领奖/√✓ 等（可用 `QY_QUEST_WHITELIST=a,b` 豁免）；注释里的"不派任务/不派活"不算违规 | ✓ |
| 7 | `realm-constants`（加分） | `paths.js` REALMS 9 境、`MAX_XUAN_GUAN=56`；与 `qingya/DESIGN_PRINCIPLES.md` 九境名逐项 + 玄关上限比对（不一致只报不 fail） | ✓ |

**当前结果**：`rules=7 passed=7 failed=0 warned=1`（退出码 0；本任务未改 README）。
- `url-switch-real`：首跑发现 README **漏记 22** 个仍可用开关（autostart、blink*、charLight、doubleChance/Gap、hair*、headStabPitch/Roll、npcpartsBase、toon、tripo）
  + **多记 1** 个代码不存在的 `?separation`（代码实际读 `eyeSep`）。README 随后由 lead 于 16:12 更新（line 12 补齐细项并注明 `?separation` 已删），复跑该规则 **漏记 0 / 多记 0**。
- `hero-triangle-whitelist`：代码/现行 0 黑名单；历史文档（README/规划/art）仍有 168 处黑名单数字（M55/M56/M62 历史记录），按约定只列清单不 fail。
- 本守卫文档自身也不出现被禁的旧口径例句（否则"守卫文档违反自己的规则"，首跑已踩到并修正）。

## 4. 一键全测：`tools/run_all.mjs` + `package.json`

- 顺序：`simcheck → heroparts_check → char_look_check → movefeel_check → pathscheck → townwalk_check → linxi_npc_check → npcparts_check → propswalk_check → tripotest → docs_rules_check`（10 探针 + 1 静态守卫）。
- 判定以**子进程退出码**为准；同时解析 `passed/failed` 数字展示（取最后一次汇总，避免子进程计数干扰）。失败项自动打印末 30 行输出（`-v` 全量）。
- 选项：`--fast`（跳过 heavy：`npcparts_check`、`char_look_check`）、`--only=xxx`（可多次）、`--list`、`--timeout=ms`（默认 15 分钟/项）、`-v`。
- `package.json`：`"test": "node tools/run_all.mjs"`、`"test:fast": "... --fast"`、`"docs": "node tools/docs_rules_check.mjs"`、`"check": "node tools/simcheck.mjs"`（保留原口径）。

**`npm test` 全跑结果（2026-12-29 16:2x，日志 `cache/tmp/m66_runall_full.log`）：**

| 项 | 结果 | 数字 | 耗时 |
|---|---|---|---|
| simcheck | ✓ | errors=0 | 3.3s |
| heroparts_check | ✓ | 72/72 | 2.9s |
| char_look_check | ✓ | 63/63 | 0.3s |
| movefeel_check | ✓ | 32/32 | 0.5s |
| pathscheck | ✓ | 83/83 | 0.2s |
| townwalk_check | ✓ | 27/27 | 2.4s |
| linxi_npc_check | ✓ | 41/41 | 6.7s |
| npcparts_check | ✗（见 §5.6） | 31/32 | 107.8s |
| propswalk_check | ✓ | 30/30 | 2.4s |
| tripotest | ✓ | all pass | 0.2s |
| docs_rules_check | ✓ | 7/7（2 △ warn） | 0.4s |

汇总（2026-12-29 16:26 复跑，日志 `cache/tmp/m66_runall_full2.log`）：**passed=10 failed=1**，退出码 1；
唯一失败为 `npcparts_check` 的 [5b]「缺件回退」断言（`loaded=14`，期望 20）——**与 M66 止血改动无关**，详见 §5.6，等待写入方（另一路 M66 在改 `js/npcs.js`/`js/main.js`）停手后复跑。
`--fast`：9 项全过、21.6s（跳过 char_look_check / npcparts_check）→ 该路径退出码 0。

## 5. 遗留 / 需要 lead 决策

1. **README 开关表漂移**（见 §3）：补记 22 个 or 在 `?separation` 处改成 `?eyeSep`。本任务 README 只读。
2. **历史文档黑名单数字**（README 3/11/160/215…、`qingya/*.md`、`art/**`）：M55/M56/M62 的历史结论，建议保留；若要"清史"另开任务。
3. **`?neckFix=1` 现在是调试口**：头位回 0.941 后切边回到 raw≈0.966，而历史记录里切边半径有 0.029 与 0.043~0.046 两个口径；本轮未重新人工验收覆盖性，也**不再加几何**。若要重新启用，正路是重做头件颈底或改对位（"回到源"），而不是再叠一层。
4. **`heroparts_fix.js` 仍被 import**：经查不是死代码——`OLD_CUT_RANGES` 仍用于 `?body=0` 旧身回退裁旧头/旧发；本轮按要求**只报告未删**。`heroparts_fix2.js` 是现行 `BARE_CUT_RANGES`/`OLD_BODY_CUT_RANGES`。
5. **`?neckSleeve=1` 单独不再生效**（需配合 `?neckFix=1`）：符合"默认关"语义，已在测试与文档注明。

6. **`npcparts_check` [5b] 失败（当前唯一红项，非本任务引入）**：子进程以 `?hero=lowpoly&npcpartsBase=assets/npc_parts_missing/` 跑真 main.js，
   期望 6 位镇民静默回退整身后 `loaded=20`，实测 `loaded=14 / fallback=6/6 / warn=6 / errors=0`（连续 3 次可复现）。
   证据：`?hero=lowpoly` 时 `main.js:327` 走 `attachFallbackHero()`、不构造 `TripoHero`（`main.js:331` 才有），**完全不经过 `heroparts.js`**；
   且同一时间窗内有另一路 M66 在写 `js/npcs.js`（16:15 新增 `loadFailed`）与 `js/main.js`（16:20），子进程等待窗口固定 ~48s。
   补充证据：整身资产 `assets/npc_{zhouzhanggui,axiu,shendafu,azhi,hesan,shitou}.glb` **都在**（0.9~1.1MB）；
   同一次子进程里动物/道具也报 `network unavailable`（`npc_dog`/`prop_rooster`…），而 `?npcparts=0` 那条子进程 `loaded=20` 正常 →
   问题在"分件失败→回退整身"这条并发加载路径或子进程桩装载器，不在贴图/资产/头位。
   结论：属邻路改动（`js/npcs.js` 16:15、`js/main.js` 16:20）+ 固定等待窗口的时序问题，交 lead 在写入方停手后复跑；
   若仍红，应查 `_loadWhole` 回退路径的 `ready` 置位，**不要**为了变绿而放宽断言。
## 6. 复现

```bash
cd qingya3d
npm test                    # 全跑（10 探针 + docs_rules_check）
npm run test:fast           # 跳过 heavy
npm run docs                # 只跑静态守卫
node tools/run_all.mjs --list
```
