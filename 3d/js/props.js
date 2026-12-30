/* ============================================================
 * 青崖问道 · 3D —— Tripo 手绘风道具（60 种 GLB / 129 个实例）
 *   prop_*.glb 来自 Tripo（最长边 1.0m、底部 y=0、正面朝 +X，PBR）。
 *   本模块负责：按清单加载 → 克隆/缩放/朝向/落地 → 加入场景 →
 *   简单碰撞（大件）→ 灯笼暖光 → 小舟随波起伏。
 *
 *   M52 收尾（propswalk_check）：用户反馈「地上的道具这些太过卡脚」→ 碰撞瘦身（只改碰撞字段，坐标/模型/scale 未动）：
 *   129 实例中带碰撞 113 → 85 件，碰撞体 115 → 87 个；去碰撞 28 件（晒药架/告示牌×3/柴垛×2/酒坛/水桶×3/
 *   竹鱼篓×3/稻草堆×2/农具架×2/木犁×2/泥炉/粮袋/药罐/石锁×2/花盆×2/竹篮×2），
 *   收小 68 个（石灯 0.32→0.15、灯笼柱 0.28→0.12、土地庙 0.80→0.68、茶摊盒 0.58×1.10→0.44×0.84、
 *   石狮 0.48→0.38、石桌 0.80→0.72、水车 0.70→0.56、石磨 0.62→0.50、长凳/书案/推车/石槽/兵器架/木人桩等收紧）。
 *   保留大件：建筑/牌坊/篱笆/柴门/供桌/香炉/石碑/石桌/水车/木人桩/兵器架/长凳等；A/B 数字见 art/props_collision/README.md。
 *   原则：r ≤ 0.15 的纯细杆（石灯/灯笼柱/旗幡/稻草人）可擦过不卡脚；≥ 0.3 的按可视半径 + 玩家半径 0.30 保留净空。
 *
 *   M50（2026-12-27）新增 5 种乡村生活道具 / 7 实例：
 *   粮袋堆（打谷场南缘）、药罐药碾（药庐东侧檐外）、石锁一对（松林练功场木人桩旁）、
 *   陶花盆×2（宗祠前庭东侧石灯旁 / 茶坊西侧石桌茶座旁）、竹篮×2（药圃入口外路肩 / 村南菜畦西北角）。
 *   粮袋/药罐/石锁 3 个大件带碰撞（+3），花盆/竹篮 4 个小件带小半径碰撞（r0.30/r0.24，+4）；
 *   投影 3 个（粮袋/药罐/石锁）。M50 之前为 44 种 / 93 实例 / 78 碰撞 / 48 投影。
 *
 *   Wave E（2026-12-26）新增 18 件乡村道具（石碑/石狮/香炉/篱笆/板车/水桶/
 *   鱼篓/竹匾/长凳/书案/药柜/酒旗/石槽/磨刀石/稻草堆/农具架/灯笼串/柴门）
 *   与 3 件静态小动物（麻鸭/白鹅/橘猫），共 +29 道具实例 + 4 小动物实例。
 *   小动物、竹匾、灯笼串不设碰撞（灯笼串悬空、灯身约 2.1~2.6m）；其余大件按尺寸给圆/盒碰撞。
 *   注意：3 件小动物 GLB 实测为侧身像、头朝 -Z（不是 +X），yaw 已按此设置。
 *
 *   Wave F（2026-12-27）新增 7 件游方道人配套道具（兵器架/练功木人桩/铜钟木架/
 *   泥炉铜壶/茶盘茶具/石棋盘/木犁），共 8 实例：大件 5 个碰撞；茶具×2、棋盘无碰撞，
 *   棋盘按实测桌面高（石桌顶面 y≈0.840）放在同一 x,z 的桌面上。
 *
 *   M48（2026-12-27）地图扩建 3.35 倍：沿用既有 44 种模型，在村南/村西/村北/东岸
 *   新增 30 个实例（+303,121 三角、+27 碰撞、+17 投影）：灯笼×2、告示牌、稻草人×2、
 *   稻草堆、木板车、木犁、竹匾×3、水桶×2、农具架、柴垛、石狮×2、石香炉、长凳×2、
 *   竹篱×4、柴门、石碑×2、练功木人桩、兵器架、竹鱼篓。旧 63 个实例坐标/三角完全未动。
 *
 *   M69（2026-12-30）真形碰撞：道具碰撞不再用摆位里的手填 collider/colliders 字段，
 *   改由 art/props_collision/footprints.mjs 从 GLB 真实几何（离地 0.08–1.90m 高度带）自动生成
 *   js/prop_colliders.js（189 摆位 → 166 有碰撞 / 172 个盒）；本文件 _addColliders() 只读该表。
 *   摆位里残留的 collider/colliders 字段已不参与运行时（历史注释；改摆位请重跑生成器）。
 *   详见 art/props_collision/TIGHT_COLLISION_M69.md。
 *
 *   M67（2026-12-29）地图第一批改造（详见 art/MAP_AUDIT_M67.md）：
 *   TOWN_PLACEMENTS 20→61 实例（新增 41：3 栋后巷民居复用 house_a×2/house_b + 38 件后巷/街面道具）：
 *   后巷碾房/民居/水井/菜畦/竹篱/石磨/柴垛/竹匾/粮袋/长凳/花盆，长街南侧灯笼×2/石凳×2/花盆×4/酒坛/货担；
 *   新增摆位碰撞 17（镇区 19→36 摆位碰撞；+桥栏 2 + 后巷井 1）；新增实例 ≈450k 三角（零新 GLB）；
 *   后巷三栋盒沿用 M57 口径（深/宽一半 +0.25、门面朝北 yaw=π/2），与旧 8 栋净距 ≥1.2m、AABB 不重叠。
 *   旧 129 实例 PROP_PLACEMENTS 坐标/碰撞/模型未动（propswalk 30/30）。
 *
 *   约定：
 *   - 每件 GLB 只 load 一次，多实例 clone（共享 geometry/material）。
 *   - 每个摆位 1 个 mesh；朝向 yaw 是「原始模型」绕 Y 的绝对旋转：
 *       yaw = π/2 → 正面朝 -Z（默认，面向镜头/村道）；
 *       具体摆位按朝向微调（见 PROP_PLACEMENTS）。
 *   - 碰撞写进 world.colliders（与玩家/相机共用）；GLB 加载失败时
 *     只撤掉该件的碰撞并 console.warn，不影响其它道具与场景。
 *   - 预算：49 种 GLB 各一次合计 548,235 三角（M50 前 499,007 + 新 5 种 49,228）；
 *     全量 100 个实例合计 1,064,634 三角（M50 前 995,742 + 新 7 实例 68,892），
 *     道具碰撞 87 个碰撞体 / 85 件实例（M52 收尾瘦身前 115 / 113），投影实例 51（M50 前 48 + 新 3）；详见 Props.summary()。
 *   - ?props=0 可整体关闭（main.js 不再构造；Props 自身也会识别）。
 * ============================================================ */

import { groundHeightAt } from './terrain.js';
import { PROP_COLLIDERS } from './prop_colliders.js';
import { addGlow } from './materials.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

/* ------------------------------ 模型表 ------------------------------ */
/* 原始尺寸（Tripo 归一化：最长边 1.0m；单位 m）用于缩放核对：
 *   lantern 0.384×1.000×0.423 | lanternpost 0.196×1.000×0.445
 *   shrine 0.954×0.999×1.000  | teastall 0.518×0.783×1.000
 *   herbrack 1.000×0.692×0.892| boat 0.236×0.204×1.000
 *   stonetable 0.992×0.409×1.000 | notice 0.348×1.000×0.850
 *   firewood 0.834×0.425×1.000 | jars 0.599×0.994×1.000
 *   scarecrow 0.380×1.000×0.783 | teahouse_sign 0.068×1.000×0.300
 *   waterwheel 0.405×1.000×0.983 | mill 0.803×0.786×1.000
 *   doghouse 0.793×0.663×1.000 | paifang 0.198×0.484×1.000
 * 其中 x = 前后（+X 正面）、y = 高、z = 宽（默认旋转 π/2 后宽沿世界 X）。 */
export const PROP_MODELS = {
  lantern:       { label: '石灯笼',   file: 'assets/prop_lantern.glb',       castShadow: false },
  lanternpost:   { label: '灯笼柱',   file: 'assets/prop_lanternpost.glb',   castShadow: true },
  shrine:        { label: '土地庙',   file: 'assets/prop_shrine.glb',        castShadow: true },
  teastall:      { label: '茶摊',     file: 'assets/prop_teastall.glb',      castShadow: true },
  herbrack:      { label: '晒药架',   file: 'assets/prop_herbrack.glb',      castShadow: false },
  boat:          { label: '小舟',     file: 'assets/prop_boat.glb',          castShadow: true },
  stonetable:    { label: '石桌石凳', file: 'assets/prop_stonetable.glb',    castShadow: true },
  notice:        { label: '告示木牌', file: 'assets/prop_notice.glb',        castShadow: true },
  firewood:      { label: '柴垛',     file: 'assets/prop_firewood.glb',      castShadow: false },
  jars:          { label: '酒坛陶罐', file: 'assets/prop_jars.glb',          castShadow: false },
  scarecrow:     { label: '稻草人',   file: 'assets/prop_scarecrow.glb',     castShadow: true },
  teahouseSign:  { label: '茶坊旗幡', file: 'assets/prop_teahouse_sign.glb', castShadow: true },
  waterwheel:    { label: '水车',     file: 'assets/prop_waterwheel.glb',    castShadow: true },
  mill:          { label: '石磨',     file: 'assets/prop_mill.glb',          castShadow: false },
  doghouse:      { label: '狗窝',     file: 'assets/prop_doghouse.glb',      castShadow: false },
  paifang:       { label: '山门牌坊', file: 'assets/prop_paifang.glb',       castShadow: true },

  /* ---- Wave E 新道具（18 种；原始 bbox：x 深 / y 高 / z 宽，最长边 1m） ----
   *   stele 0.168×1.000×0.370 | stone_lion 0.474×1.000×0.584
   *   incense_burner 0.944×0.942×1.000 | fence 0.112×0.900×1.000
   *   handcart 0.450×0.422×1.000 | water_bucket 0.504×0.825×1.000
   *   fish_basket 0.732×0.985×1.000 | bamboo_tray 0.998×0.129×1.000
   *   bench 0.244×0.322×1.000 | desk 0.574×0.739×1.000
   *   herb_cabinet 0.320×1.000×0.536 | wine_flag 0.090×1.000×0.350
   *   stone_trough 0.564×0.439×1.000 | millstone 0.430×0.538×1.000
   *   straw_stack 0.902×0.696×1.000 | tool_rack 0.324×1.000×0.750
   *   lantern_string 0.164×0.488×1.000 | wooden_gate 0.484×0.861×1.000
   * 小动物（侧身像、头朝 -Z）：duck 0.338×1.000×0.938 | goose 0.374×1.000×0.844 | cat 0.642×1.000×0.904 */
  stele:          { label: '村口石碑', file: 'assets/prop_stele.glb',          castShadow: true },
  stone_lion:     { label: '石狮',     file: 'assets/prop_stone_lion.glb',     castShadow: true },
  incense_burner: { label: '石香炉',   file: 'assets/prop_incense_burner.glb', castShadow: true },
  fence:          { label: '竹篱笆',   file: 'assets/prop_fence.glb',          castShadow: false },
  handcart:       { label: '木板车',   file: 'assets/prop_handcart.glb',       castShadow: true },
  water_bucket:   { label: '木水桶',   file: 'assets/prop_water_bucket.glb',   castShadow: false },
  fish_basket:    { label: '竹鱼篓',   file: 'assets/prop_fish_basket.glb',    castShadow: false },
  bamboo_tray:    { label: '竹匾',     file: 'assets/prop_bamboo_tray.glb',    castShadow: false },
  bench:          { label: '长条木凳', file: 'assets/prop_bench.glb',          castShadow: true },
  desk:           { label: '村塾书案', file: 'assets/prop_desk.glb',           castShadow: true },
  herb_cabinet:   { label: '药柜',     file: 'assets/prop_herb_cabinet.glb',   castShadow: true },
  wine_flag:      { label: '酒旗',     file: 'assets/prop_wine_flag.glb',      castShadow: true },
  stone_trough:   { label: '石槽',     file: 'assets/prop_stone_trough.glb',   castShadow: true },
  millstone:      { label: '磨刀石',   file: 'assets/prop_millstone.glb',      castShadow: true },
  straw_stack:    { label: '稻草堆',   file: 'assets/prop_straw_stack.glb',    castShadow: true },
  tool_rack:      { label: '农具架',   file: 'assets/prop_tool_rack.glb',      castShadow: true },
  lantern_string: { label: '灯笼串',   file: 'assets/prop_lantern_string.glb', castShadow: false },
  wooden_gate:    { label: '柴门',     file: 'assets/prop_wooden_gate.glb',    castShadow: true },
  duck:           { label: '麻鸭',     file: 'assets/prop_duck.glb',           castShadow: false },
  goose:          { label: '白鹅',     file: 'assets/prop_goose.glb',          castShadow: false },
  cat:            { label: '橘猫',     file: 'assets/prop_cat.glb',            castShadow: false },

  /* ---- Wave F 新道具（7 种；原始 bbox：x 深 / y 高 / z 宽，最长边 1m） ----
   *   sword_rack 0.424×1.000×0.266 | training_dummy 0.538×1.000×0.520
   *   bronze_bell 0.346×0.929×1.000 | tea_stove 0.636×1.000×0.828
   *   tea_set 1.000×0.354×0.648 | chess_board 1.000×0.223×0.994
   *   plow 0.902×0.634×1.000
   * 走向备注：sword_rack 宽面在原始 X（宽 0.42 / 深 0.27）；training_dummy 前臂朝 +Z；
   *   bronze_bell 宽面在原始 Z（宽 1.0 / 深 0.35）；plow 长辕沿原始 Z（长 1.0）。 */
  sword_rack:     { label: '兵器架',   file: 'assets/prop_sword_rack.glb',     castShadow: true },
  training_dummy: { label: '练功木人桩', file: 'assets/prop_training_dummy.glb', castShadow: true },
  bronze_bell:    { label: '铜钟木架', file: 'assets/prop_bronze_bell.glb',    castShadow: true },
  tea_stove:      { label: '泥炉铜壶', file: 'assets/prop_tea_stove.glb',      castShadow: true },
  tea_set:        { label: '茶盘茶具', file: 'assets/prop_tea_set.glb',        castShadow: false },
  chess_board:    { label: '石棋盘',   file: 'assets/prop_chess_board.glb',    castShadow: false },
  plow:           { label: '木犁',     file: 'assets/prop_plow.glb',           castShadow: true },

  /* ---- M50 新道具（5 种 / 7 实例；原始 bbox：x 深 / y 高 / z 宽，最长边 1m） ----
   *   rice_sack 0.842×0.775×1.000 | medicine_jar 0.958×0.671×1.000
   *   stone_lock 0.360×0.465×1.000 | flower_pot 0.667×0.702×1.000
   *   bamboo_basket 0.860×1.000×0.897
   * 粮袋/药罐/石锁为大件（带碰撞 + 投影）；花盆/竹篮为小件（小半径碰撞、不投影）。 */
  rice_sack:      { label: '粮袋堆',   file: 'assets/prop_rice_sack.glb',      castShadow: true },
  medicine_jar:   { label: '药罐药碾', file: 'assets/prop_medicine_jar.glb',   castShadow: true },
  stone_lock:     { label: '石锁一对', file: 'assets/prop_stone_lock.glb',     castShadow: true },
  flower_pot:     { label: '陶花盆',   file: 'assets/prop_flower_pot.glb',     castShadow: false },
  bamboo_basket:  { label: '竹篮',     file: 'assets/prop_bamboo_basket.glb',  castShadow: false },

  /* ---- A 阶段（M51）青崖宗山门 / 外门 新道具（11 种；原始 bbox：x 深 / y 高 / z 宽，最长边 1m） ----
   *   sect_paifang 0.303×0.817×1.000 | sect_hall 0.629×0.538×1.000
   *   sect_sidehall 0.948×0.746×1.000 | sect_scripture 0.870×0.730×1.000
   *   sect_dorm 0.386×0.261×1.000 | sect_bell_tower 0.596×1.000×0.610
   *   sect_stele 0.245×1.000×0.343 | sect_offering 0.382×0.834×1.000
   *   sect_banner 0.173×1.000×0.239 | sect_cauldron 0.801×1.000×0.785
   *   sect_sword_stand 0.253×1.000×0.439
   * 轴向：原始 +X 为正面（建筑正面/门阶在 +X），y 高、z 宽；底 y=0。
   * 建筑摆放：yaw=-π/2 → 正面朝 +Z（南，朝登山来路）；yaw=0 → 正面朝东（执事堂朝广场、钟楼朝东）。
   * 尺寸（按最长边缩放）：牌坊 9.0（宽 9.0/深 2.73/高 7.35，中央门洞净宽约 2.70m）；
   *   正殿 12.0（12.0/7.55/6.46）；执事堂 8.0（8.0/7.58/5.97）；藏经阁 9.8（9.8/8.53/7.15，
   *   按 README 建议抬高，二层重檐才压得住正殿）；弟子居 14.0（14.0/5.4/3.65，README 建议高 3.6~4.2）；
   *   钟楼 7.0（4.27/4.17/7.0）；石碑 2.6（0.89/0.64/2.6）；供桌 2.0（2.0/0.76/1.67）；
   *   旗幡 3.0（0.72/0.52/3.0）；香炉 1.7（1.87/1.90/1.7，广场主炉放大）；剑架 1.5（0.92/0.52/1.5）。
   * 模型来自 art/tripo_mcp/out/（Wave H），已复制至 assets/；匾额/碑身/幡面留白由后续主线加字。 */
  sect_paifang:     { label: '青崖宗山门', file: 'assets/prop_sect_paifang.glb',     castShadow: true },
  sect_hall:        { label: '外门正殿',   file: 'assets/prop_sect_hall.glb',        castShadow: true },
  sect_sidehall:    { label: '执事堂',     file: 'assets/prop_sect_sidehall.glb',    castShadow: true },
  sect_scripture:   { label: '藏经阁',     file: 'assets/prop_sect_scripture.glb',   castShadow: true },
  sect_dorm:        { label: '弟子居',     file: 'assets/prop_sect_dorm.glb',        castShadow: true },
  sect_bell_tower:  { label: '钟楼',       file: 'assets/prop_sect_bell_tower.glb',  castShadow: true },
  sect_stele:       { label: '青崖宗石碑', file: 'assets/prop_sect_stele.glb',       castShadow: true },
  sect_offering:    { label: '供桌香案',   file: 'assets/prop_sect_offering.glb',    castShadow: true },
  sect_banner:      { label: '青崖宗旗幡', file: 'assets/prop_sect_banner.glb',      castShadow: true },
  sect_cauldron:    { label: '青铜大香炉', file: 'assets/prop_sect_cauldron.glb',    castShadow: true },
  sect_sword_stand: { label: '剑架',       file: 'assets/prop_sect_sword_stand.glb', castShadow: true },

  /* ---- M57 临溪镇（Wave I；源 art/tripo_mcp/out/prop_town_*.glb → assets/town/town_*.glb） ----
   * 建筑 8 件：+X 正面、底 y=0、最长边归一 1.0；接入按 LAYOUT 建议尺寸缩放（town_gate 7.5 / town_inn 9.4 /
   * town_teahouse 9.0 / town_pharmacy 8.0 / town_grocery 7.5 / town_smithy 5.6·Y×0.96 / town_house_a 7.4 / town_house_b 10.0）。
   * 道具 7 件：town_stall 2.30 / town_stall_flower 2.24 / town_boat 5.0 / town_stele 2.4 / town_lantern 3.0 /
   * town_wine_flag 3.2（酒旗/茶旗共用模型，2 实例）/ town_fish_basket 1.8（货担，2 实例）。 */
  town_gate:          { label: '临溪镇牌坊', file: 'assets/town/town_gate.glb',          castShadow: true },
  town_inn:           { label: '临溪客栈',   file: 'assets/town/town_inn.glb',           castShadow: true },
  town_teahouse:      { label: '临溪茶楼',   file: 'assets/town/town_teahouse.glb',      castShadow: true },
  town_pharmacy:      { label: '回春药行',   file: 'assets/town/town_pharmacy.glb',      castShadow: true },
  town_grocery:       { label: '杂货铺·牙行', file: 'assets/town/town_grocery.glb',       castShadow: true },
  town_smithy:        { label: '铁匠铺',     file: 'assets/town/town_smithy.glb',        castShadow: true },
  town_house_a:       { label: '临溪民居A',  file: 'assets/town/town_house_a.glb',       castShadow: true },
  town_house_b:       { label: '临溪民居B',  file: 'assets/town/town_house_b.glb',       castShadow: true },
  town_stall:         { label: '市集摊位',   file: 'assets/town/town_stall.glb',         castShadow: true },
  town_stall_flower:  { label: '花摊',       file: 'assets/town/town_stall_flower.glb',  castShadow: true },
  town_boat:          { label: '乌篷木船',   file: 'assets/town/town_boat.glb',          castShadow: true },
  town_stele:         { label: '镇碑',       file: 'assets/town/town_stele.glb',         castShadow: true },
  town_lantern:       { label: '灯笼架',     file: 'assets/town/town_lantern.glb',       castShadow: true },
  town_wine_flag:     { label: '酒旗/茶旗',  file: 'assets/town/town_wine_flag.glb',     castShadow: true },
  town_fish_basket:   { label: '鱼篓货担',   file: 'assets/town/town_fish_basket.glb',   castShadow: true }
};

/*
 * 摆放清单（世界坐标，+X 东 / -Z 北）。
 *   scale : 以「原始模型最长边 1.0」为基准的倍率；yaw = 原始模型的绝对朝向。
 *   sink  : 相对 groundHeightAt 的下沉量（草/石/木底部埋一点，避免悬空）。
 *   collider(s)：圆 {r}（默认落在 x,z）或盒 {x,z,hw,hd,yaw}；
 *                hw 沿旋转后的原始 X（前后/正面轴），hd 沿旋转后的原始 Z（左右/宽轴）。
 *   glow  : 灯笼暖光晕（本地偏移；x 沿世界 X）；仅装饰，不参与碰撞。
 * 位置依据：tools 探测 + 避让 NPC(≥1.5m)/主路/门口/桥头；详见 README 之外的交付说明。
 */
export const PROP_PLACEMENTS = [
  /* ---------------- 石灯笼 ×6（高 1.68m） ---------------- */
  // 山门 2 + 溪桥 2 + 家门前 1 + 茶坊前 1；问剑台入口已有 buildArena 自带的两盏程序化石灯 + 四角灯，不重复摆。
  // 山门外土路两侧（在程序化木牌楼与灯笼柱之间）
  { id: 'lantern-gate-w', key: 'lantern', x: -11.75, z: 12.70, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'lantern-gate-e', key: 'lantern', x: -8.25, z: 12.70, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  // 溪桥两端北侧（南侧已有程序化桥头灯，四角成对）；选在岸上较平处
  { id: 'lantern-bridge-w', key: 'lantern', x: 5.40, z: 0.90, scale: 1.68, yaw: Math.PI / 2, sink: 0.06,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'lantern-bridge-e', key: 'lantern', x: 13.60, z: 0.90, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  // 家门前（门阶南侧、狗窝北侧）
  { id: 'lantern-home', key: 'lantern', x: -22.89, z: 7.96, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,   // M70：旧位落在门阶第2级上（半埋）；挪到台阶西侧地面（狗窝旁 1.25m）
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  // 茶坊前（茶坊小路与村道岔口西侧，离骆货郎巡走点 2.7m）
  { id: 'lantern-tea', key: 'lantern', x: -1.30, z: 3.20, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },

  /* ---------------- 灯笼柱 ×2（高 2.2m，红灯） ---------------- */
  // 进村土路两侧：灯臂向路中挑出（西柱臂朝东、东柱臂朝西）
  { id: 'lanternpost-w', key: 'lanternpost', x: -11.85, z: 13.65, scale: 2.20, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.12 }, glow: { x: 0.22, y: 1.43, size: 1.40, opacity: 0.36, color: 0xff9b5a } },
  { id: 'lanternpost-e', key: 'lanternpost', x: -8.55, z: 13.65, scale: 2.20, yaw: -Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.12 }, glow: { x: -0.22, y: 1.43, size: 1.40, opacity: 0.36, color: 0xff9b5a } },

  /* ---------------- 土地庙 ×1（高 1.6m，面朝东南） ---------------- */
  // 老槐西南侧、石凳与问剑台角灯之间；离树干 2.7m、石凳 2.1m，不挡老槐/问剑台/药圃路
  { id: 'shrine', key: 'shrine', x: -8.10, z: -7.60, scale: 1.60, yaw: -0.78, sink: 0.05,
    collider: { type: 'circle', r: 0.68 } },

  /* ---------------- 茶摊 ×1（宽 2.3m × 高 1.8m，面向茶坊门前小路） ---------------- */
  { id: 'teastall', key: 'teastall', x: -0.70, z: 5.90, scale: 2.30, yaw: 0.55, sink: 0.02,
    colliders: [{ type: 'box', x: -0.70, z: 5.90, hw: 0.44, hd: 0.84, yaw: 0.55 }] },

  /* ---------------- 晒药架 ×1（宽 1.6m × 深 1.8m × 高 1.25m） ---------------- */
  // 药圃→药庐小路东侧，正面朝路；离沈婆婆 3.1m
  { id: 'herbrack', key: 'herbrack', x: -13.00, z: -4.80, scale: 1.80, yaw: -2.75, sink: 0.04 },

  /* ---------------- 小舟 ×1（长 3m，半入水；无碰撞，水面本身不可走） ---------------- */
  // 溪桥南侧、溪心偏西；桥缘 0.4m 净距，与原有程序化小舟（z≈8.6）错开
  { id: 'boat', key: 'boat', x: 9.75, z: 6.35, scale: 3.00, yaw: Math.PI + 0.08, y: -0.34, bob: true },

  /* ---------------- 水车 ×1（高 3m，东岸水边，轮面朝西/茶坊） ---------------- */
  // z≈9 东岸：下半轮浸水、基座半埋河岸；避开溪石/芦苇；只挡东岸一小段
  { id: 'waterwheel', key: 'waterwheel', x: 12.25, z: 9.00, scale: 3.00, yaw: Math.PI, sink: 0.02,
    collider: { type: 'circle', r: 0.56 } },

  /* ---------------- 石桌石凳 ×1（直径 1.7m × 高 0.7m） ---------------- */
  // 茶坊西侧空地（茶摊后侧、地势较平处）；不占老槐/石伯交互半径
  { id: 'stonetable', key: 'stonetable', x: -2.00, z: 7.60, scale: 1.70, yaw: 1.82, sink: 0.04,
    collider: { type: 'circle', r: 0.72 } },

  /* ---------------- 告示木牌 ×1（高 1.8m × 宽 1.53m，面朝村路） ---------------- */
  // 山门内侧东侧路旁，牌面朝西对着土路
  { id: 'notice', key: 'notice', x: -7.30, z: 9.70, scale: 1.80, yaw: 3.02, sink: 0.04 },

  /* ---------------- 柴垛 ×1（宽 1.75m × 深 1.46m × 高 0.74m） ---------------- */
  // 药庐东侧山墙旁，正面朝北（园路/问剑台方向）
  { id: 'firewood', key: 'firewood', x: -12.35, z: -10.30, scale: 1.75, yaw: 1.47, sink: 0.03 },

  /* ---------------- 酒坛陶罐 ×1（宽 0.95m × 高 0.94m） ---------------- */
  // 石桌旁（茶坊西侧空地北缘），坛口朝南对着茶摊/茶坊门前
  { id: 'jars', key: 'jars', x: -2.90, z: 8.90, scale: 0.95, yaw: -1.40, sink: 0.03 },

  /* ---------------- 稻草人 ×1（高 1.6m × 臂展 1.25m） ---------------- */
  // 村口东南空地（南土路东侧、茶坊南侧田埂），面朝山门/进村土路
  { id: 'scarecrow', key: 'scarecrow', x: -3.80, z: 13.00, scale: 1.60, yaw: 3.00, sink: 0.06,
    collider: { type: 'circle', r: 0.15 } },

  /* ---------------- 茶坊旗幡 ×1（高 2.2m，面朝南偏东） ---------------- */
  // 茶坊门前左侧、茶摊与门阶之间，茶壶图案朝向来路
  { id: 'teahouse-sign', key: 'teahouseSign', x: 0.55, z: 7.20, scale: 2.20, yaw: -1.15, sink: 0.03,
    collider: { type: 'circle', r: 0.12 } },

  /* ---------------- 石磨 ×1（宽 1.2m × 高 0.94m） ---------------- */
  // 药庐东南侧、柴垛南边，面朝问剑台方向的开阔地
  { id: 'mill', key: 'mill', x: -13.60, z: -12.10, scale: 1.20, yaw: -0.20, sink: 0.04,
    collider: { type: 'circle', r: 0.50 } },

  /* ---------------- 狗窝 ×1（宽 1.15m × 高 0.76m） ---------------- */
  // 家南侧墙角、家门前石灯南边，窝口朝东对着进村路
  { id: 'doghouse', key: 'doghouse', x: -22.2, z: 9.0, scale: 1.15, yaw: 0.30, sink: 0.04,
    collider: { type: 'circle', r: 0.46 } },

  /* M68b：原「山门牌坊」paifang 与程序化山门(z=11.2)只隔 4.5m → 两道牌楼并排很怪，已移除；只留程序化山门（栖云坞匾+灯笼）。 */

  /* ============================================================
   * Wave E 新增（2026-12-26）：18 种乡村道具 29 实例 + 3 种小动物 4 实例
   * 摆位均经真 World/旧道具碰撞 + 土路/桥/门口/牌坊门洞/9 动物 8cm 采样/
   * 5 鸡/NPC≥1.5m 与 1.4~2m 偏移/simcheck 传送点校验；新碰撞 24 个。
   * 碰撞盒的 yaw 必须与摆位 yaw 一致（_addColliders 读 collider.yaw）。
   * ============================================================ */

  /* ---------------- 山门 / 村口 ---------------- */
  // 石碑：牌坊外东侧路旁（面向进村土路），高 2.0m；离牌坊东石墙 0.64m、土路缘 1.76m
  { id: 'stele', key: 'stele', x: -7.05, z: 14.35, scale: 2.00, yaw: -2.90, sink: 0.08,
    collider: { type: 'circle', r: 0.34 } },
  // 石狮 ×2：山门外两侧对望土路（西狮朝东、东狮朝西）；避开石灯(-11.75/-8.25,12.7)、
  // 石灯(-11.2,9.9)、树(-13.0,12.6)/(-8.09,11.37) 与柳照野踱步区(-8.35~-8.6,9.9~10.8)
  { id: 'stone-lion-w', key: 'stone_lion', x: -12.75, z: 11.25, scale: 1.35, yaw: 0.0, sink: 0.05,
    collider: { type: 'circle', r: 0.38 } },
  { id: 'stone-lion-e', key: 'stone_lion', x: -6.50, z: 11.75, scale: 1.35, yaw: Math.PI, sink: 0.05,
    collider: { type: 'circle', r: 0.38 } },
  // 酒旗：茶坊西侧酒坛旁（离酒坛 0.60m、驴/猪环线 0.9m），旗面朝东对石桌/茶坊
  { id: 'wine-flag', key: 'wine_flag', x: -3.95, z: 8.20, scale: 2.50, yaw: -0.15, sink: 0.05,
    collider: { type: 'circle', r: 0.12 } },

  /* ---------------- 老槐 / 土地庙 / 问剑台西 ---------------- */
  // 石香炉：土地庙南侧（庙前），面向东南来路；离庙 0.33m、老槐 3.6m、台角灯 2.0m
  { id: 'incense-burner', key: 'incense_burner', x: -8.00, z: -9.25, scale: 0.95, yaw: -1.05, sink: 0.05,
    collider: { type: 'circle', r: 0.42 } },
  // 长条木凳：老槐北侧（面向老槐），离树干 0.32m、arena 土路缘 0.65m；可坐 2~3 人
  { id: 'bench-tree', key: 'bench', x: -6.25, z: -7.00, scale: 1.65, yaw: -1.90, sink: 0.05,
    collider: { type: 'box', x: -6.25, z: -7.00, hw: 0.17, hd: 0.64, yaw: -1.90 } },
  // 木水桶+扁担：井南石凳旁（M49：村塾放大后原 (-1.80,-6.70) 压进新碰撞盒 0.12m → 西南挪 0.36m 到 (-2.00,-7.00)，
  // 离村塾盒 0.24m、离 arena 路中心 1.27m、仍在井南石凳旁）
  { id: 'water-bucket', key: 'water_bucket', x: -2.00, z: -7.00, scale: 0.62, yaw: 0.50, sink: 0.05 },
  // 磨刀石（millstone）：问剑台西侧、兵器架旁（离兵器架 2.1m、台角灯 1.6m），面向台外空地
  { id: 'millstone', key: 'millstone', x: -9.40, z: -11.80, scale: 1.25, yaw: 0.40, sink: 0.06,
    collider: { type: 'box', x: -9.40, z: -11.80, hw: 0.22, hd: 0.46, yaw: 0.40 } },

  /* ---------------- 药庐 / 药圃 ---------------- */
  // 药柜：药庐门西侧檐下（背靠药庐前墙，面向东南，与屋同向）；离门阶 2.05m、沈婆婆 2.32m、
  // 门前 1.4m 环无阻挡；离土路缘 0.51m
  { id: 'herb-cabinet', key: 'herb_cabinet', x: -17.80, z: -5.80, scale: 1.90, yaw: -1.07, sink: 0.04,
    collider: { type: 'box', x: -17.80, z: -5.80, hw: 0.26, hd: 0.42, yaw: -1.07 } },
  // 竹匾 ×3（无碰撞，平放）：晒药架旁 / 药圃入口竹灯旁 / 茶坊西侧石桌旁
  { id: 'bamboo-tray-herbrack', key: 'bamboo_tray', x: -12.50, z: -6.25, scale: 0.74, yaw: 0.40, sink: 0.04 },
  { id: 'bamboo-tray-garden', key: 'bamboo_tray', x: -14.00, z: -0.50, scale: 0.74, yaw: 1.20, sink: 0.04 },
  { id: 'bamboo-tray-tea', key: 'bamboo_tray', x: -1.50, z: 9.00, scale: 0.74, yaw: 0.50, sink: 0.04 },
  // 竹篱笆 ×6：药圃南北外侧（把药圃围栏向外延一截）、家后院柴门两侧、村塾西侧山墙、田边
  { id: 'fence-garden-s', key: 'fence', x: -18.50, z: 1.35, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: -18.50, z: 1.35, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  { id: 'fence-garden-n', key: 'fence', x: -18.50, z: -5.00, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: -18.50, z: -5.00, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  // 家后院柴门 + 两侧篱笆（家后院 z≈10.8 一线，距家后墙约 3m；避桃树(-15.8,8.8)）
  { id: 'fence-yard-w', key: 'fence', x: -29.65, z: 17.55, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: -17.45, z: 10.75, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  // M49：家放大后原 (-14.15,11.00) 压进新碰撞盒 0.15m → 向北挪 0.40m 到 (-14.20,11.40)，离柴门 0.22m
  { id: 'fence-yard-e', key: 'fence', x: -26.4, z: 18.2, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: -14.20, z: 11.40, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  { id: 'wooden-gate', key: 'wooden_gate', x: -28.1, z: 17.55, scale: 1.80, yaw: Math.PI / 2, sink: 0.07,
    collider: { type: 'box', x: -15.90, z: 10.75, hw: 0.42, hd: 0.88, yaw: Math.PI / 2 } },
  // 村塾西侧竹篱（沿山墙，1.1m 长；离校舍碰撞盒 0.56m、arena 土路缘 0.87m）
  { id: 'fence-school-w', key: 'fence', x: -0.50, z: -7.50, scale: 1.05, yaw: -1.05, sink: 0.06,
    collider: { type: 'box', x: -0.50, z: -7.50, hw: 0.09, hd: 0.54, yaw: -1.05 } },

  /* ---------------- 村塾 / 茶坊 / 溪桥 ---------------- */
  // 书案：村塾东侧墙外（沿山墙、面朝东侧空地）；原「廊下」被校舍碰撞盒/鸡(0.4,0.25)/许先生占位，
  // 落点外移到东山墙旁：离墙 0.53m、土路缘 1.71m、许先生 2.25m、母鸡 2.71m、Luo 巡点 2.25m
  { id: 'desk', key: 'desk', x: 4.00, z: 0.00, scale: 1.50, yaw: -1.05, sink: 0.05,
    collider: { type: 'box', x: 4.00, z: 0.00, hw: 0.34, hd: 0.60, yaw: -1.05 } },
  // 长条木凳：茶坊北侧小树下（面向茶坊/石桌），离树 0.37m、茶坊建筑 1.5m
  { id: 'bench-tea', key: 'bench', x: 0.50, z: 10.00, scale: 1.65, yaw: -Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 0.50, z: 10.00, hw: 0.17, hd: 0.64, yaw: -Math.PI / 2 } },
  // 竹鱼篓 ×2：溪桥西桥头北侧草地 / 东桥头南侧岸边；离桥面 0.84m / 0.65m、不压桥头
  { id: 'fish-basket-w', key: 'fish_basket', x: 4.50, z: 1.25, scale: 0.58, yaw: 0.40, sink: 0.06 },
  { id: 'fish-basket-e', key: 'fish_basket', x: 13.75, z: 5.75, scale: 0.58, yaw: -0.80, sink: 0.06 },
  // 灯笼串 ×2（悬空、无碰撞；绳顶齐门楣/檐枋下沿；灯身 2.1~2.6m、流苏下沿距地约 1.74m）：
  // 山门下梁下（M49：山门加高 10% 后下梁底 2.97→3.33m，整串 y 1.89→2.25 跟着抬高 0.36m；绳端 (-10.90,11.09)~(-8.71,11.31)）
  // 茶坊檐枋前（绳端 (1.50,6.72)~(2.80,4.94) 贴檐枋 2.86~3.03m）
  { id: 'lantern-string-gate', key: 'lantern_string', x: -9.80, z: 11.20, scale: 2.20, yaw: 1.471, y: 2.25 },
  { id: 'lantern-string-tea', key: 'lantern_string', x: 2.15, z: 5.83, scale: 2.20, yaw: -0.63, y: 1.89 },

  /* ---------------- 村口 / 田边（稻草人—黄牛环线） ---------------- */
  // 木板车：村口东南（土路东侧 2.8m、稻草人北侧 2.6m），车辕朝东南
  { id: 'handcart', key: 'handcart', x: -5.00, z: 12.00, scale: 1.70, yaw: 1.10, sink: 0.07,
    collider: { type: 'box', x: -5.00, z: 12.00, hw: 0.34, hd: 0.72, yaw: 1.10 } },
  // 稻草堆：稻草人西侧空地（离稻草人 0.62m、牌坊东石墙 0.62m、土路缘 3.26m）
  { id: 'straw-stack', key: 'straw_stack', x: -5.15, z: 14.55, scale: 1.65, yaw: 0.35, sink: 0.10 },
  // 农具架：黄牛环线东侧田边（M49：茶坊放大后酒坛 (4.16,12.06)/(3.57,12.19) 压住原 (4.00,13.00) → 西南挪 0.57m 到 (3.60,13.40)，
  // 离酒坛 0.13m、离石槽 0.33m、离牛环线 1.2m）
  { id: 'tool-rack', key: 'tool_rack', x: 3.60, z: 13.40, scale: 1.65, yaw: 0.30, sink: 0.06 },
  // 石槽：黄牛环线东侧（长边顺环线、槽口朝环线；离环线 0.72m、农具架 1.6m）
  { id: 'stone-trough', key: 'stone_trough', x: 4.55, z: 14.55, scale: 1.35, yaw: -0.55, sink: 0.08,
    collider: { type: 'box', x: 4.55, z: 14.55, hw: 0.32, hd: 0.58, yaw: -0.55 } },
  // 田边竹篱：黄牛环线东侧，与石槽/农具架围出田角（离环线 2.0m、石槽 0.55m）
  { id: 'fence-field', key: 'fence', x: 5.50, z: 15.00, scale: 1.05, yaw: 0.20, sink: 0.05,
    collider: { type: 'box', x: 5.50, z: 15.00, hw: 0.09, hd: 0.54, yaw: 0.20 } },

  /* ---------------- 小动物（静态、无碰撞；侧身像头朝 -Z） ---------------- */
  // 麻鸭 ×2、白鹅 ×1：溪岸（西岸茶坊北侧树荫下 1 只 / 溪东岸桥东—水车之间 1 鸭 1 鹅，头朝溪水）
  // 注：西岸 (7.4,6.6)/(8.2,8.6) 实测被茶坊台基/碰撞盒与水体占住（7.4,6.6 在茶坊建筑内），
  // 故改落：茶坊北侧树荫岸（离茶坊实墙 1.0m）+ 溪东岸桥东—水车之间。
  { id: 'duck-creek-w', key: 'duck', x: 7.20, z: 10.50, scale: 0.42, yaw: -1.50, sink: 0.03 },
  { id: 'duck-creek-e', key: 'duck', x: 13.55, z: 8.35, scale: 0.42, yaw: 1.40, sink: 0.03 },
  { id: 'goose-creek-e', key: 'goose', x: 13.30, z: 6.65, scale: 0.55, yaw: 1.65, sink: 0.03 },
  // 橘猫：茶坊西侧石桌旁空地（离石桌 0.39m，面向石桌/茶坊方向）
  { id: 'cat-table', key: 'cat', x: -3.00, z: 6.50, scale: 0.38, yaw: -0.83, sink: 0.02 },

  /* ============================================================
   * Wave F 新增（2026-12-27）：7 种道具 / 8 实例
   *   兵器架 ×1 / 练功木人桩 ×1 / 铜钟木架 ×1 / 泥炉铜壶 ×1 /
   *   茶盘茶具 ×2 / 石棋盘 ×1（石桌桌面）/ 木犁 ×1
   * 摆位经真 World + 旧 37 种道具 46 碰撞 + 10 位 NPC 站位/偏移 + 土路/桥/
   * 门口/9 动物环线/5 鸡/simcheck 传送点/新↔旧最小间距校验（详见 PROJECT_STATUS M47）。
   * 碰撞 5 个（兵架/木人桩/铜钟/茶炉/木犁）；茶具×2、棋盘无碰撞；
   * 棋盘与石桌同 x,z、y 取实测桌面高（0.838m），不落地、不投影。
   * ============================================================ */

  /* ---------------- 问剑台：兵器架 + 练功木人桩 ---------------- */
  // 兵器架：旧兵器架 (-7.3,-12.2) 正北 2.0m（同一列西侧台沿，面向台心/东）；
  // 高 2.0m、宽 0.84m、深 0.53m；离旧架 2.0m、顾长白 2.94m、闻人朔 6.5m、台面西沿 0.7m
  { id: 'sword-rack', key: 'sword_rack', x: -7.30, z: -14.20, scale: 2.00, yaw: Math.PI / 2, sink: 0.03,
    collider: { type: 'box', x: -7.30, z: -14.20, hw: 0.34, hd: 0.22, yaw: Math.PI / 2 } },
  // 练功木人桩：台面北侧居中（面向台心/南入口，前臂朝西南）；高 1.85m、底座 0.89m；
  // 离旧木人桩 (0.8,-13.2) 3.59m、顾长白 4.20m、闻人朔 6.15m、东北角灯 3.3m；台面 r=2.73 处
  { id: 'training-dummy', key: 'training_dummy', x: -0.86, z: -16.38, scale: 1.85, yaw: -0.60, sink: 0.04,
    collider: { type: 'circle', r: 0.35 } },

  /* ---------------- 村塾：铜钟木架（前廊东端墙角） ---------------- */
  // 村塾前廊东端、东南墙角：背靠前墙（离碰撞盒面 0.47m、离实墙约 1.2m），正面朝西南院心；
  // 高 1.11m、宽 1.20m、深 0.42m（与许先生说的「檐下那口小铜钟」呼应）；离许先生 2.94m、
  // 书案 2.92m、母鸡(0.4,0.25) 0.67m、土路缘 0.74m；门阶 1.4m 环内无阻挡（最近环点 0.90m）
  // M49：村塾放大后原 (1.10,-0.30) 压进新碰撞盒 0.09m → 挪到前廊东端窗下 (0.80,0.00)（离墙 0.32m、离路 1.83m）
  { id: 'bronze-bell', key: 'bronze_bell', x: 0.80, z: 0.00, scale: 1.20, yaw: -2.62, sink: 0.03,
    collider: { type: 'box', x: 0.80, z: 0.00, hw: 0.16, hd: 0.46, yaw: -2.62 } },

  /* ---------------- 茶坊 / 茶摊：泥炉铜壶 + 茶盘茶具 ×2 ---------------- */
  // 泥炉铜壶：茶摊西南角外 0.7m 草地（扇/火钳朝南），面向茶摊与茶路；高 0.74m、footprint 0.47×0.61m；
  // 离茶摊 0.37m（碰撞面）、石桌 2.20m、酒坛 3.5m、猫 2.1m、骆货郎巡点 3.3m
  { id: 'tea-stove', key: 'tea_stove', x: -2.05, z: 4.60, scale: 0.74, yaw: 0.40, sink: 0.03 },
  // 茶盘茶具①：茶摊摊前东南侧（离茶摊 0.58m、土路缘 1.19m），壶嘴朝茶路/来客；0.52×0.34m、高 0.18m；无碰撞
  { id: 'tea-set-stall', key: 'tea_set', x: -0.05, z: 4.75, scale: 0.52, yaw: 0.25, sink: 0.015 },
  // 茶盘茶具②：石桌北侧草地（离石桌 0.71m、离茶摊 1.3m、离竹匾 0.93m），面向石桌棋局；无碰撞
  { id: 'tea-set-table', key: 'tea_set', x: -0.75, z: 8.45, scale: 0.52, yaw: 2.55, sink: 0.015 },

  /* ---------------- 石桌桌面：石棋盘 ---------------- */
  // 与石桌（-2.0,7.6，yaw 1.82，scale 1.7）同 x,z；实测桌面高 0.840m（石桌 group y=0.145 + 顶面 0.695），
  // 棋盘底取 0.838m（微嵌 2mm）；0.52m 见方、厚 0.116m，四角半径 0.37m < 桌面半径 0.58m；无碰撞、不投影
  { id: 'chess-board', key: 'chess_board', x: -2.00, z: 7.60, y: 0.838, scale: 0.52, yaw: 1.92 },

  /* ---------------- 村口东南田边：木犁 ---------------- */
  // 木犁：稻草人 (-3.8,13.0) 东侧 2.3m、黄牛环线西侧田头（离环线 0.90m 净空），长辕顺田垄斜放（ESE）；
  // 长 1.8m、宽 1.62m、高 1.14m；离田边小树 (0.28,14.28) 0.82m、稻草人 2.3m、手推车 3.7m、石槽 6.2m
  { id: 'plow', key: 'plow', x: -1.60, z: 13.60, scale: 1.80, yaw: 1.20, sink: 0.07 },

  /* ============================================================
   * M48 扩建新区：+30 个实例（沿用既有 44 种 Tripo 模型，不引入新素材）
   *   村南/农舍 20：灯笼×2、告示牌、稻草人×2、稻草堆、板车、木犁、竹匾×2、
   *            水桶、农具架、柴垛、石狮×2、石香炉、长凳、竹篱（菜畦）、
   *            竹篱+柴门（溪南农舍侧院）
   *   村西 2：果园石碑、百草坡石碑
   *   村北 2：练功木人桩、兵器架
   *   东岸 6：竹鱼篓、水桶、长凳（听泉潭）、竹匾（茶田）、竹篱×2（茶田北缘）
   * 摆位经真 World + 全部旧/新碰撞 + 土路/桥/NPC 路线/动物环线/旧道具净距校验；
   * 具体坐标/朝向见各条注释；石狮/香炉/长凳/石碑等为宗祠与云台配套。
   * ============================================================ */

  /* ---------------- 村南：牌坊外大道 & 打谷场 ---------------- */
  // 牌坊外大道两侧石灯（西灯在稻田东缘外、东灯在菜畦西侧）
  { id: 'lantern-south-w', key: 'lantern', x: -12.60, z: 17.70, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'lantern-south-e', key: 'lantern', x: -8.40, z: 21.70, scale: 1.68, yaw: Math.PI / 2, sink: 0.04,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  // 村南告示牌：大道东侧、朝西对着来路（离牌坊 2.6m、土路缘 1.0m）
  { id: 'notice-south', key: 'notice', x: -8.90, z: 18.20, scale: 1.80, yaw: 3.08, sink: 0.04 },
  // 稻草人 ×2：村南稻田东缘 / 西坡稻田东缘（田埂边，不压田块碰撞）
  { id: 'scarecrow-paddy-a', key: 'scarecrow', x: -13.60, z: 18.70, scale: 1.60, yaw: 0.25, sink: 0.06,
    collider: { type: 'circle', r: 0.15 } },
  { id: 'scarecrow-paddy-b', key: 'scarecrow', x: -27.20, z: 29.60, scale: 1.60, yaw: 0.60, sink: 0.06,
    collider: { type: 'circle', r: 0.15 } },
  // 打谷场：稻草堆（东北）、板车（东缘）、竹匾×2（北侧摊谷）、水桶（西南）
  { id: 'straw-stack-thresh', key: 'straw_stack', x: -7.00, z: 21.80, scale: 1.65, yaw: 0.35, sink: 0.10 },
  { id: 'handcart-thresh', key: 'handcart', x: -4.60, z: 22.80, scale: 1.70, yaw: 1.10, sink: 0.07,
    collider: { type: 'box', x: -4.60, z: 22.80, hw: 0.34, hd: 0.72, yaw: 1.10 } },
  { id: 'bamboo-tray-thresh-a', key: 'bamboo_tray', x: -9.15, z: 22.00, scale: 0.74, yaw: 0.40, sink: 0.04 },   // M69：旧位 (-8.7,21.9) 与石灯 (-8.4,21.7) 实体重叠，稍移开
  { id: 'bamboo-tray-thresh-b', key: 'bamboo_tray', x: -10.00, z: 21.60, scale: 0.74, yaw: 1.05, sink: 0.04 },
  { id: 'water-bucket-thresh', key: 'water_bucket', x: -11.80, z: 24.80, scale: 0.62, yaw: 0.50, sink: 0.05 },
  // 南坡农舍前院：农具架、柴垛、木犁（屋门东侧空地，避开 southFarmA 土路）
  { id: 'tool-rack-farmA', key: 'tool_rack', x: -17.50, z: 21.30, scale: 1.65, yaw: 0.35, sink: 0.06 },
  { id: 'firewood-farmA', key: 'firewood', x: -17.80, z: 23.20, scale: 1.75, yaw: 1.35, sink: 0.03 },
  { id: 'plow-farmA', key: 'plow', x: -15.00, z: 22.10, scale: 1.80, yaw: 0.35, sink: 0.07 },
  // 陆氏宗祠前：石狮×2（阶前对望）、石香炉（东侧院）、长凳（西侧院）
  // M49：宗祠放大到 8.0×6.0 后原 (-3.80/3.20, 26.00) 与香炉 (4.00,28.80) 落进新碰撞盒 → 狮移到新阶前外侧
  // (-2.75/1.75, 25.45)（距盒 0.13m、离南大道 0.90m，对望门阶），香炉东移 0.60m 到 (4.60,28.80)（距盒 0.20m）
  { id: 'stone-lion-ancestral-w', key: 'stone_lion', x: -2.75, z: 25.45, scale: 1.35, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'circle', r: 0.38 } },
  { id: 'stone-lion-ancestral-e', key: 'stone_lion', x: 1.75, z: 25.45, scale: 1.35, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'circle', r: 0.38 } },
  { id: 'incense-burner-ancestral', key: 'incense_burner', x: 4.60, z: 28.80, scale: 0.95, yaw: -1.20, sink: 0.05,
    collider: { type: 'circle', r: 0.42 } },
  { id: 'bench-ancestral', key: 'bench', x: -5.60, z: 29.60, scale: 1.65, yaw: 0.0, sink: 0.05,
    collider: { type: 'box', x: -5.60, z: 29.60, hw: 0.17, hd: 0.64, yaw: 0.0 } },
  // 村南菜畦北缘竹篱（面朝大道，不挡菜畦入口）
  { id: 'fence-veg-south', key: 'fence', x: -3.80, z: 17.45, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: -3.80, z: 17.45, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },

  /* ---------------- 村西：果园 / 百草坡 ---------------- */
  // 青崖果园入口石碑：环园土路外侧、面向果园/来路（离路缘 0.7m、离最近果树 3.2m）
  { id: 'stele-orchard', key: 'stele', x: -35.40, z: 0.80, scale: 2.00, yaw: -2.90, sink: 0.08,
    collider: { type: 'circle', r: 0.34 } },
  // 百草坡石碑：西行土路北侧、药田西北角外（面向土路）
  { id: 'stele-westherb', key: 'stele', x: -33.40, z: -3.00, scale: 2.00, yaw: -0.45, sink: 0.08,
    collider: { type: 'circle', r: 0.34 } },

  /* ---------------- 村北：松林练功场 / 听风亭 / 后山 ---------------- */
  // 练功木人桩：练功场东南侧，面向土路来向；离土路端 2.3m、石锁 1.3m
  { id: 'training-dummy-north', key: 'training_dummy', x: -14.20, z: -26.80, scale: 1.85, yaw: -0.60, sink: 0.04,
    collider: { type: 'circle', r: 0.35 } },
  // 兵器架：练功场西北侧，面向场心（架面宽沿北南）
  { id: 'sword-rack-north', key: 'sword_rack', x: -15.80, z: -25.80, scale: 2.00, yaw: Math.PI / 2, sink: 0.03,
    collider: { type: 'box', x: -15.80, z: -25.80, hw: 0.34, hd: 0.22, yaw: Math.PI / 2 } },
  // 溪南农舍西侧院：竹篱 + 柴门（沿屋西侧南北向，与屋墙留 1.5m）
  { id: 'fence-farmB', key: 'fence', x: -19.80, z: 33.30, scale: 1.05, yaw: 0.0, sink: 0.05,
    collider: { type: 'box', x: -19.80, z: 33.30, hw: 0.09, hd: 0.54, yaw: 0.0 } },
  { id: 'wooden-gate-farmB', key: 'wooden_gate', x: -19.80, z: 31.30, scale: 1.80, yaw: 0.0, sink: 0.07,
    collider: { type: 'box', x: -19.80, z: 31.30, hw: 0.42, hd: 0.88, yaw: 0.0 } },

  /* ---------------- 东岸：听泉潭 / 茶田 ---------------- */
  // 听泉潭西岸：竹鱼篓、水桶、长凳（面向潭水；离土路 1.6m，栈桥在西侧）
  { id: 'fish-basket-pond', key: 'fish_basket', x: 25.70, z: -11.90, scale: 0.58, yaw: -0.80, sink: 0.06 },
  { id: 'water-bucket-pond', key: 'water_bucket', x: 24.20, z: -10.30, scale: 0.62, yaw: 0.50, sink: 0.05 },
  { id: 'bench-pond', key: 'bench', x: 25.40, z: -10.60, scale: 1.65, yaw: 0.0, sink: 0.05,
    collider: { type: 'box', x: 25.40, z: -10.60, hw: 0.17, hd: 0.64, yaw: 0.0 } },
  // 东岸茶田北缘竹篱 ×2（茶垄与北侧土路之间，留出东端采茶入口）
  { id: 'fence-tea-w', key: 'fence', x: 25.10, z: 15.50, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 25.10, z: 15.50, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  { id: 'fence-tea-e', key: 'fence', x: 30.50, z: 15.50, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 30.50, z: 15.50, hw: 0.09, hd: 0.54, yaw: Math.PI / 2 } },
  // 茶田南缘竹匾（摊晾新采茶叶，平放无碰撞）
  { id: 'bamboo-tray-teafield', key: 'bamboo_tray', x: 30.20, z: 22.50, scale: 0.74, yaw: 0.65, sink: 0.04 },

  /* ============================================================
   * M50（2026-12-27）：5 种新道具 / 7 实例
   *   粮袋堆×1：打谷场南缘（石碾南 2.3m、土路北侧 1.9m、水桶 2.5m）；
   *   药罐药碾×1：药庐东侧檐外、晒药架南（离药庐台基 1.28m、晒药架 1.86m、沈婆婆 2.2m、
   *                土路缘 0.62m；药庐门前 1.4m 环被土路/药柜占满，故落东侧檐外）；
   *   石锁一对×1：松林练功场东北、练功木人桩北 1.7m、兵器架东 2.2m（原有程序化石锁在西南角，不重叠）；
   *   陶花盆×2：宗祠前庭入口东侧石灯旁（离石灯 1.1m、东石狮 1.46m、土路缘 1.34m）/
   *              茶坊西侧石桌茶座旁（石桌西 2.2m、土路缘 3.2m、猪环线 0.9m）；
   *   竹篮×2：药圃入口外路肩（药圃路南侧、晒药架北 1.3m、离路中心 1.0m）/
   *            村南菜畦西北角（菜畦西缘 0.8m、菜畦路旁、告示牌 1.7m）。
   *   校准：M50 时粮袋/药罐/石锁（r0.46~0.64）、花盆/竹篮（r0.24~0.30）共 7 件小件曾带碰撞；
   *   M52 收尾按「小件不卡脚」全部去碰撞（保留视觉/摆放净距校验），只在大件上留碰撞。
   *   全部经 blockReason(R) + 土路中心线/路缘 + 狗/猪/牛/羊/鸡路线 + NPC/旧道具净距校验。
   * ============================================================ */
  { id: 'rice-sack-thresh', key: 'rice_sack', x: -10.20, z: 26.00, scale: 1.25, yaw: 1.30, sink: 0.06 },
  { id: 'medicine-jar-hut', key: 'medicine_jar', x: -13.00, z: -7.50, scale: 0.85, yaw: 0.15, sink: 0.05 },
  { id: 'stone-lock-train', key: 'stone_lock', x: -13.70, z: -25.20, scale: 1.05, yaw: 1.72, sink: 0.05 },
  { id: 'flower-pot-ancestral', key: 'flower_pot', x: 1.90, z: 24.00, scale: 0.80, yaw: 2.50, sink: 0.04 },
  { id: 'flower-pot-tea', key: 'flower_pot', x: -3.40, z: 6.40, scale: 0.80, yaw: -0.70, sink: 0.04 },
  { id: 'bamboo-basket-garden', key: 'bamboo_basket', x: -13.40, z: -3.50, scale: 0.45, yaw: 1.50, sink: 0.05 },
  { id: 'bamboo-basket-veg', key: 'bamboo_basket', x: -6.90, z: 18.60, scale: 0.45, yaw: -0.30, sink: 0.05 },

  /* ============================================================
   * A 阶段（M51）：青崖宗山门 / 外门 —— 建筑 8 + 道具 5 + 复用 16 = 29 实例
   *   台地 y=5.0（北面 z -53.8..-94，详见 terrain.SECT_TERRACE）。
   *   石作铺地顶面 y≈5.04：广场/殿前/演武场上的摆位 sink 取 -0.02~-0.03（底座嵌入石面 1~2cm），
   *   草地上的建筑 sink 0.05~0.06（嵌入 5~6cm）。旧 100 个实例坐标/碰撞/三角完全未动。
   *   碰撞：牌坊两侧石柱盒（中央门洞净宽 2.70m，碰撞留 2.74m，玩家可通行 2.06m）；
   *         正殿/执事堂/藏经阁/弟子居/钟楼 大盒（前脸=门前石阶外沿，玩家停在阶前）；
   *         石碑/香炉/供桌/旗幡/剑架/石狮/石灯/长凳/告示牌/木人桩/石锁 小圆或小盒。
   *   预留 NPC 位（不摆物、不设碰撞）：韩长老 (-14.6,-79.0)、守山弟子 (-12.6,-57.5)、演武教习 (1.0,-68.0)。
   * ============================================================ */

  /* ---------------- 建筑 8 ---------------- */
  // 山门牌坊：(-14.7,-55.5)，正面朝南；9m 宽 / 7.35m 高。模型内柱间净宽 2.70m（x -15.96..-13.26），
  // 碰撞盒只挡两侧石柱段（西 -19.20..-15.98 / 东 -13.24..-10.20），门洞留 2.74m；深 2.73m。
  { id: 'sect-paifang', key: 'sect_paifang', x: -14.70, z: -55.50, scale: 9.0, yaw: -Math.PI / 2, sink: -0.02,
    colliders: [
      { type: 'box', x: -17.59, z: -55.50, hw: 1.61, hd: 1.28, yaw: 0 },
      { type: 'box', x: -11.72, z: -55.50, hw: 1.52, hd: 1.28, yaw: 0 }
    ] },
  // 外门正殿：(-14.6,-85.0)，正面朝南；12m 宽 / 7.55 深 / 6.46 高；前脸（五级石阶外沿）z=-81.23，
  // 碰撞盒 x -20.5..-8.7 / z -88.73..-81.23；韩长老位 (-14.6,-79.0) 在阶前 2.2m。
  { id: 'sect-hall', key: 'sect_hall', x: -14.60, z: -85.00, scale: 12.0, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'box', x: -14.60, z: -84.98, hw: 5.90, hd: 3.75, yaw: 0 } },
  // 执事堂：(-30.15,-77.0)，正面朝东（朝广场）；8m 宽 / 7.58 深 / 5.97 高；前脸 x=-26.36，
  // 碰撞盒 x -33.90..-26.40 / z -80.95..-73.05；门前石板路止于 (-25.9,-77.0)。
  { id: 'sect-sidehall', key: 'sect_sidehall', x: -30.15, z: -77.00, scale: 8.0, yaw: 0, sink: 0.05,
    collider: { type: 'box', x: -30.15, z: -77.00, hw: 3.75, hd: 3.95, yaw: 0 } },
  // 藏经阁：(-1.0,-86.0)，正面朝南；按宽 9.8 接入（9.8 宽 / 8.53 深 / 7.15 高，二层重檐高于正殿）；
  // 前脸 z=-81.73；碰撞盒 x -5.85..3.85 / z -90.05..-81.75；门前石板路止于 (-1.0,-80.9)。
  { id: 'sect-scripture', key: 'sect_scripture', x: -1.00, z: -86.00, scale: 9.8, yaw: -Math.PI / 2, sink: 0.06,
    collider: { type: 'box', x: -1.00, z: -85.90, hw: 4.85, hd: 4.15, yaw: 0 } },
  // 弟子居：(-29.2,-88.2)，正面朝南；按高 3.65m 接入（宽 14.0 / 深 5.4 / 高 3.65，README 建议 3.6~4.2）；
  // 一排五间厢房；前脸 z=-85.50；碰撞盒 x -36.05..-22.35 / z -91.10..-85.40；门前石板路止于 (-28.6,-84.9)。
  { id: 'sect-dorm', key: 'sect_dorm', x: -29.20, z: -88.20, scale: 14.0, yaw: -Math.PI / 2, sink: 0.06,
    collider: { type: 'box', x: -29.20, z: -88.25, hw: 6.85, hd: 2.85, yaw: 0 } },
  // 钟楼：(-30.5,-62.5)，正面朝东；4.27 宽（世界 z）× 4.17 深（世界 x）× 7.0 高；
  // 碰撞盒 x -32.60..-28.40 / z -64.64..-60.36；门前石板路止于 (-27.3,-62.6)。
  { id: 'sect-bell', key: 'sect_bell_tower', x: -30.50, z: -62.50, scale: 7.0, yaw: 0, sink: 0.06,
    collider: { type: 'box', x: -30.50, z: -62.50, hw: 2.10, hd: 2.14, yaw: 0 } },
  // 试剑石 / 青崖宗石碑：广场东侧草地（不压广场铺地，独立石座由 buildSect 铺 2.6m 方石台）；
  // 高 2.6m，面向山门来路（西南）；圆碰撞 r 0.46。
  { id: 'sect-stele', key: 'sect_stele', x: -3.00, z: -59.60, scale: 2.6, yaw: -2.80, sink: -0.02,
    collider: { type: 'circle', r: 0.38 } },
  // 供桌香案：正殿前月台西侧（石狮外侧、不挡神道）；2.0 宽 × 0.76 深 × 1.67 高，面向南；
  // 盒 x -19.58..-17.62 / z -78.60..-77.80；离西狮 1.8m、离神道中线 3.0m。
  { id: 'sect-offering', key: 'sect_offering', x: -18.60, z: -78.20, scale: 2.0, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'box', x: -18.60, z: -78.20, hw: 0.70, hd: 0.30, yaw: 0 } },

  /* ---------------- 青崖宗道具 5：旗幡 ×2（牌坊两侧） / 青铜大香炉（广场中心） / 剑架 ×2（殿前 + 演武场） ---------------- */
  // 旗幡：牌坊南侧（登山来路视角）东西各一，高 3.0m；离牌坊 4~5m、离登仙阶顶 3.6m 以上
  { id: 'sect-banner-gate-w', key: 'sect_banner', x: -20.40, z: -54.80, scale: 3.0, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.14 } },
  { id: 'sect-banner-gate-e', key: 'sect_banner', x: -8.80, z: -54.80, scale: 3.0, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.14 } },
  // 青铜大香炉：广场正中 (-14.6,-64.5)，高 1.7m / 口径约 1.9m；广场环道以它为中心绕行 4.7m；圆碰撞 r 0.90
  { id: 'sect-cauldron', key: 'sect_cauldron', x: -14.60, z: -64.50, scale: 1.7, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.72 } },
  // 剑架①：正殿前月台西侧（供桌西、西狮北），高 1.5m，朝东南来路
  { id: 'sect-sword-stand-hall', key: 'sect_sword_stand', x: -20.00, z: -79.60, scale: 1.5, yaw: -1.35, sink: -0.02,
    collider: { type: 'circle', r: 0.29 } },
  // 剑架②：演武场南沿（兵器架东侧 2.8m），朝场心；圆碰撞 r 0.36
  { id: 'sect-sword-stand-arena', key: 'sect_sword_stand', x: 2.80, z: -63.40, scale: 1.5, yaw: -2.20, sink: -0.03,
    collider: { type: 'circle', r: 0.29 } },

  /* ---------------- 复用旧模型 16：石狮 ×2（殿前） / 灯笼柱 ×2（牌坊内） / 石灯 ×4（广场四角） /
   * 长凳 ×2（广场东西） / 告示牌 ×1（广场东南） / 兵器架 ×1 + 木人桩 ×2 + 石锁 ×1（演武场） /
   * 石香炉 ×1（殿前月台东侧） ---------------- */
  // 殿前石狮：正殿石阶两侧，高 1.45m，面朝南（来路）；离石阶外沿约 1.4m、离神道中线 3.8m、韩长老位 3.9m
  { id: 'sect-lion-w', key: 'stone_lion', x: -18.40, z: -80.00, scale: 1.45, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.42 } },
  { id: 'sect-lion-e', key: 'stone_lion', x: -10.80, z: -80.00, scale: 1.45, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.42 } },
  // 牌坊内灯笼柱 ×2：门洞两侧 5.2m 外、牌坊北 1.8m，灯臂向广场中线挑出（与村口山门同一对法）
  { id: 'sect-lanternpost-w', key: 'lanternpost', x: -20.00, z: -57.30, scale: 2.20, yaw: Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.12 }, glow: { x: 0.22, y: 1.43, size: 1.40, opacity: 0.36, color: 0xff9b5a } },
  { id: 'sect-lanternpost-e', key: 'lanternpost', x: -9.20, z: -57.30, scale: 2.20, yaw: -Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.12 }, glow: { x: -0.22, y: 1.43, size: 1.40, opacity: 0.36, color: 0xff9b5a } },
  // 广场四角石灯 ×4（高 1.68m）：SW/SE 靠牌坊内两侧；NW/NE 靠殿前；均留在铺地内 0.7m 以上、避让路径
  { id: 'sect-lantern-sw', key: 'lantern', x: -24.20, z: -55.40, scale: 1.68, yaw: Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'sect-lantern-se', key: 'lantern', x: -5.40, z: -55.40, scale: 1.68, yaw: Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'sect-lantern-nw', key: 'lantern', x: -24.30, z: -72.40, scale: 1.68, yaw: Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  { id: 'sect-lantern-ne', key: 'lantern', x: -5.20, z: -73.50, scale: 1.68, yaw: Math.PI / 2, sink: -0.02,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 1.14, size: 1.12, opacity: 0.34, color: 0xffc378 } },
  // 广场长凳 ×2：西缘朝东（面向香炉/广场）、东缘朝西（面向广场；南侧离演武场 1.2m 以上）
  { id: 'sect-bench-w', key: 'bench', x: -24.00, z: -66.00, scale: 1.65, yaw: 0.0, sink: -0.02,
    collider: { type: 'box', x: -24.00, z: -66.00, hw: 0.18, hd: 0.66, yaw: 0.0 } },
  { id: 'sect-bench-e', key: 'bench', x: -5.80, z: -60.60, scale: 1.65, yaw: Math.PI, sink: -0.02,
    collider: { type: 'box', x: -5.80, z: -60.60, hw: 0.18, hd: 0.66, yaw: Math.PI } },
  // 广场告示牌：广场东南（牌坊内东侧），面朝广场中心/来路；离牌坊东柱 3.3m、离东石灯 2.2m
  { id: 'sect-notice', key: 'notice', x: -6.90, z: -57.00, scale: 1.80, yaw: 2.39, sink: -0.02 },
  // 演武场：兵器架（南沿、宽面沿东西、朝场心）；木人桩 ×2（东沿，前臂朝场心）；石锁一对（西北沿）
  { id: 'sect-sword-rack', key: 'sword_rack', x: 0.20, z: -63.10, scale: 2.00, yaw: 0.08, sink: -0.03,
    collider: { type: 'box', x: 0.20, z: -63.10, hw: 0.34, hd: 0.22, yaw: 0.08 } },
  { id: 'sect-dummy-a', key: 'training_dummy', x: 5.00, z: -65.20, scale: 1.85, yaw: -2.29, sink: -0.03,
    collider: { type: 'circle', r: 0.35 } },
  { id: 'sect-dummy-b', key: 'training_dummy', x: 5.30, z: -70.90, scale: 1.85, yaw: -0.88, sink: -0.03,
    collider: { type: 'circle', r: 0.35 } },
  { id: 'sect-stone-lock', key: 'stone_lock', x: -2.30, z: -71.60, scale: 1.05, yaw: 1.72, sink: -0.03 },
  // 殿前月台东侧石香炉（供桌对面；与东狮 1.8m、与神道中线 4.4m）
  { id: 'sect-incense-hall', key: 'incense_burner', x: -10.20, z: -78.30, scale: 1.05, yaw: -0.60, sink: -0.02,
    collider: { type: 'circle', r: 0.45 } }
];

/* ============================================================
 * M57 临溪镇摆位（独立清单；与旧 129 实例分开，便于 propswalk_check 基线核对）：
 *   - 模型/加载/碰撞/光晕/小舟起伏与 PROP_PLACEMENTS 共用同一套 Props 管线；
 *   - 镇区碰撞体由 world.js 构造时登记为静态场景碰撞（GLB 缺失/加载失败也不丢碰撞，
 *     无 GLB 的 Node 探针/NPC 站位校验照常可站；旧 129 实例仍由 Props 管理、失败即撤）；
 *   - 朝向：+X 正面；yaw=π/2 朝北、yaw=-π/2 朝南、yaw=π 朝西。
 *   - 位置偏差（相对 LAYOUT，均为避让 §4 站位/建筑互不穿插，已报 lead + linxi-npcs）：
 *       grocery (75,54)→(75,56.0) · pharmacy (65,55)→(65,56.0) · house_a (57,41.5)→(57.5,41.5)
 *       smithy (44,42.5)→(44,41.8) · lantern#1 (42,44.8)→(42,45.4) · 花摊 r0.7→0.62
 *       fish_basket#2 (55.5,40.2)→(51.8,39.6)（原坐标落在民居 A 内）
 * ============================================================ */
export const TOWN_PLACEMENTS = [
  /* ============================================================
   * M57 临溪镇（Wave I）：8 建筑 + 15 道具实例（7 模型）
   * 朝向：+X 正面；yaw=π/2 朝北、yaw=-π/2 朝南、yaw=π 朝西。
   * 碰撞：建筑盒 = 实际宽/深/2 + 0.25（hw=前后/深度轴，hd=宽轴，随 yaw 旋转）；
   *   牌坊拆两翼盒留中央门洞（z 40.7..43.3）；门面前均留 ≥1.2m 净空；
   *   §4 六位镇民站位/游走与建筑碰撞净距 ≥1.0m（杂货铺/药行/民居A 已按此北移/东移）。
   * 位置偏差（相对 LAYOUT，均为避让 §4 站位/建筑互不穿插，已报 lead + linxi-npcs）：
   *   town_grocery (75,54)→(75,56.0)；town_pharmacy (65,55)→(65,56.0)；
   *   town_house_a (57,41.5)→(57.5,41.5)；town_smithy (44,42.5)→(44,41.8)；
   *   town_lantern#1 (42,44.8)→(42,45.4)；花摊碰撞 r0.7→0.62（阿绣站位 1.005m）。
   * ============================================================ */
  // 镇口牌坊：三间四柱，7.5 宽(Z)×2.27 深(X)×6.91 高，正面朝西迎官道；两翼碰撞，中央门洞 z 40.7..43.3（净宽 2.6m）
  { id: 'town-gate', key: 'town_gate', x: 36.0, z: 42.0, scale: 7.5, yaw: Math.PI, sink: 0,
    colliders: [
      { type: 'box', x: 36.0, z: 39.45, hw: 0.85, hd: 1.25, yaw: 0 },
      { type: 'box', x: 36.0, z: 44.55, hw: 0.85, hd: 1.25, yaw: 0 }
    ] },
  // 临溪客栈：9.4 宽(X)×7.42 深(Z)×8.16 高，朝北临长街；前脸 z=51.29，盒 x34.05..43.95 / z51.04..58.96
  { id: 'town-inn', key: 'town_inn', x: 39.0, z: 55.0, scale: 9.4, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 39.0, z: 55.0, hw: 3.96, hd: 4.95, yaw: Math.PI / 2 } },
  // 临溪茶楼：9.0 宽×7.16 深×8.25 高，朝北；盒 x48.25..57.75 / z52.17..59.83
  { id: 'town-teahouse', key: 'town_teahouse', x: 53.0, z: 56.0, scale: 9.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 53.0, z: 56.0, hw: 3.825, hd: 4.75, yaw: Math.PI / 2 } },
  // 回春药行：8.0 宽×6.21 深×4.89 高，朝北；前脸 z=52.90，盒 x60.75..69.25 / z52.64..59.36（沈大夫 63.2,51.8 距前缘 0.845m）
  { id: 'town-pharmacy', key: 'town_pharmacy', x: 65.0, z: 56.0, scale: 8.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 65.0, z: 56.0, hw: 3.355, hd: 4.25, yaw: Math.PI / 2 } },
  // 杂货铺·牙行：7.5 宽×6.34 深×5.51 高，朝北微西北（yaw π/2+0.10）；周掌柜 73.2,51.6 距碰撞前缘 ≈1.15m
  { id: 'town-grocery', key: 'town_grocery', x: 75.0, z: 56.0, scale: 7.5, yaw: Math.PI / 2 + 0.10, sink: 0,
    collider: { type: 'box', x: 75.0, z: 56.0, hw: 3.42, hd: 4.0, yaw: Math.PI / 2 + 0.10 } },
  // 铁匠铺：5.6 宽×5.17 深×5.20 高（Y×0.96 压扁），朝南临长街；前脸 z=44.38，盒 x40.95..47.05 / z38.97..44.64
  { id: 'town-smithy', key: 'town_smithy', x: 44.0, z: 41.8, scale: 5.6, sy: 0.96, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 44.0, z: 41.8, hw: 2.835, hd: 3.05, yaw: -Math.PI / 2 } },
  // 民居 A：7.4 宽×5.85 深×5.00 高，朝南；盒 x53.55..61.45 / z38.33..44.68（石头 53.0,40.3 距西缘 0.55m，玩家可从西侧搭话）
  { id: 'town-house-a', key: 'town_house_a', x: 57.5, z: 41.5, scale: 7.4, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 57.5, z: 41.5, hw: 3.177, hd: 3.95, yaw: -Math.PI / 2 } },
  // 民居 B（两层挑廊）：10.0 宽×6.08 深×6.45 高，朝南；盒 x63.75..74.25 / z38.21..44.79
  { id: 'town-house-b', key: 'town_house_b', x: 69.0, z: 41.5, scale: 10.0, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 69.0, z: 41.5, hw: 3.29, hd: 5.25, yaw: -Math.PI / 2 } },

  // 市集摊位：2.20 宽×1.64 深×2.30 高，长街北侧朝南；盒 x44.55..46.45 / z46.18..47.42（不挡街心 z=48）
  { id: 'town-stall', key: 'town_stall', x: 45.5, z: 46.8, scale: 2.30, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 45.5, z: 46.8, hw: 0.95, hd: 0.62, yaw: 0 } },
  // 阿绣花摊：1.80 宽×1.51 深×2.24 高，朝南；碰撞 r0.62（与阿绣 49.6,47.6 中心距 1.005m，0.62+0.36=0.98 不压）
  { id: 'town-stall-flower', key: 'town_stall_flower', x: 49.5, z: 46.6, scale: 2.24, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.62 } },
  // 乌篷船 ×2：长 5.0×宽 1.31×高 1.17；长轴由 Z 转 X（yaw=π/2 船头朝东 / -π/2 朝西，见 README 实机校准）；
  // 船底入水 0.22m（y=-0.49），随波轻晃；无碰撞（运河水面本身不可走）
  { id: 'town-boat-a', key: 'town_boat', x: 54.0, z: 33.2, scale: 5.0, yaw: Math.PI / 2, y: -0.49, bob: true },
  { id: 'town-boat-b', key: 'town_boat', x: 70.0, z: 33.0, scale: 5.0, yaw: -Math.PI / 2, y: -0.49, bob: true },
  // 镇碑：0.80 宽×0.55 深×2.40 高，朝南面向长街；圆碰撞 r0.35
  { id: 'town-stele', key: 'town_stele', x: 39.5, z: 44.5, scale: 2.4, yaw: -Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.35 } },
  // 灯笼架 ×3（单柱双红灯笼，高 3.0m）：街北侧店前；r0.15 可擦过；暖光晕 y2.35
  { id: 'town-lantern-a', key: 'town_lantern', x: 42.0, z: 45.4, scale: 3.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 2.35, size: 1.35, opacity: 0.38, color: 0xffb066 } },
  { id: 'town-lantern-b', key: 'town_lantern', x: 60.0, z: 45.6, scale: 3.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 2.35, size: 1.35, opacity: 0.38, color: 0xffb066 } },
  { id: 'town-lantern-c', key: 'town_lantern', x: 72.0, z: 46.2, scale: 3.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 2.35, size: 1.35, opacity: 0.38, color: 0xffb066 } },
  // 酒旗（客栈前 42.5,50.5）/ 茶旗（茶楼前 51,51.5）：竹竿青布高 3.2m，旗面沿街（yaw=π/2）；r0.12
  { id: 'town-wine-flag', key: 'town_wine_flag', x: 42.5, z: 50.5, scale: 3.2, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.12 } },
  { id: 'town-tea-flag', key: 'town_wine_flag', x: 51.0, z: 51.5, scale: 3.2, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.12 } },
  // 鱼篓货担 ×2：1.80 宽×0.63 深×0.90 高，码头货场（何三/石头旁）；圆碰撞 r0.30
  // 注：LAYOUT 第二担 (55.5,40.2) 落在民居 A（57.5,41.5；盒 x≥53.55 / z38.33..44.68）内，
  //     已移到石头旁 (51.8,39.6)（离民居 A 1.75m、离石头 1.39m、离第一担 1.55m）。
  { id: 'town-fish-basket-a', key: 'town_fish_basket', x: 50.5, z: 38.8, scale: 1.8, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.30 } },
  { id: 'town-fish-basket-b', key: 'town_fish_basket', x: 51.8, z: 39.6, scale: 1.8, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.30 } },

  /* ============================================================
   * M67 临溪镇南后巷（生活带）：镇南 z60..78 原先几乎全空（1080m²），
   * 现以三栋复用民居 + 水井（landmarks.buildWell）+ 菜畦（config FIELDS townVegA/B/C）
   * + 石磨/柴垛/竹匾/粮袋/竹篱/长凳/花盆 + 3 棵桃树，织成一条可逛的后巷。
   * 布局：长街 (46.5,48.8) 经客栈/茶楼夹巷南下 → 后巷横巷 z≈63（x29.8..79.2）；
   *   巷南由西向东：碾房(32.5,68.8) → 民居 C(42.7,68.9) → 水井(49.6,67.4)+菜畦 A+长凳 →
   *   民居 D(64.0,69.4) → 菜园 B(74.8,68.6)+竹篱；菜畦 C(25.2,68.4) 在碾房西侧。
   * 建筑盒沿用 M57 口径（深/宽一半 + 0.25 余量），门面朝北（yaw=π/2）对后巷；
   * 不挡长街/码头支路/22 个定点（25,60 / 40,60 / 50,70 / 78,70 均留空）。
   * ============================================================ */
  // 碾房（复用临溪民居 A）：7.4 宽×5.85 深×5.00 高，朝北；盒 x28.55..36.45 / z65.62..71.98
  { id: 'town-back-mill', key: 'town_house_a', x: 32.5, z: 68.8, scale: 7.4, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 32.5, z: 68.8, hw: 3.177, hd: 3.95, yaw: Math.PI / 2 } },
  // 后巷民居 C（复用民居 A）：朝北；盒 x38.75..46.65 / z65.72..72.08（与碾房净距 2.3m）
  { id: 'town-back-house-c', key: 'town_house_a', x: 42.7, z: 68.9, scale: 7.4, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 42.7, z: 68.9, hw: 3.177, hd: 3.95, yaw: Math.PI / 2 } },
  // 后巷民居 D（复用两层挑廊民居 B）：10.0 宽×6.08 深×6.45 高，朝北；盒 x58.75..69.25 / z66.11..72.69
  { id: 'town-back-house-d', key: 'town_house_b', x: 64.0, z: 69.4, scale: 10.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'box', x: 64.0, z: 69.4, hw: 3.29, hd: 5.25, yaw: Math.PI / 2 } },

  // 碾房前院：石磨（r0.50）+ 竹匾晒谷 ×3 + 粮袋 + 农具架 + 柴垛 + 花盆；石磨离两屋墙 ≥0.35m
  { id: 'town-back-millstone', key: 'mill', x: 37.3, z: 64.75, scale: 1.25, yaw: -0.20, sink: 0.04,
    collider: { type: 'circle', r: 0.50 } },
  { id: 'town-back-tray-a', key: 'bamboo_tray', x: 30.4, z: 64.95, scale: 0.78, yaw: 0.35, sink: 0.04 },
  { id: 'town-back-tray-b', key: 'bamboo_tray', x: 31.8, z: 65.00, scale: 0.78, yaw: 1.10, sink: 0.04 },
  { id: 'town-back-tray-c', key: 'bamboo_tray', x: 33.2, z: 64.95, scale: 0.78, yaw: 0.55, sink: 0.04 },
  { id: 'town-back-rice-sack', key: 'rice_sack', x: 34.6, z: 65.15, scale: 1.25, yaw: 1.30, sink: 0.06 },
  { id: 'town-back-tool-rack', key: 'tool_rack', x: 29.2, z: 65.10, scale: 1.65, yaw: 0.35, sink: 0.06 },
  { id: 'town-back-firewood-a', key: 'firewood', x: 28.15, z: 66.80, scale: 1.75, yaw: 1.35, sink: 0.03 },
  { id: 'town-back-firewood-b', key: 'firewood', x: 28.15, z: 68.40, scale: 1.75, yaw: 1.35, sink: 0.03 },
  { id: 'town-back-straw', key: 'straw_stack', x: 37.9, z: 65.9, scale: 1.40, yaw: 0.35, sink: 0.10 },
  { id: 'town-back-pot-a', key: 'flower_pot', x: 31.2, z: 65.20, scale: 0.80, yaw: 2.50, sink: 0.04 },
  { id: 'town-back-pot-b', key: 'flower_pot', x: 43.4, z: 65.30, scale: 0.80, yaw: -0.70, sink: 0.04 },
  { id: 'town-back-pot-c', key: 'flower_pot', x: 65.4, z: 65.70, scale: 0.80, yaw: 1.20, sink: 0.04 },

  // 水井旁长凳（井在 landmarks：49.6,67.4 r1.38；长凳盒 x50.76..52.04 / z65.53..65.87，与井/菜畦 A 均留 ≥0.15m）
  { id: 'town-back-bench', key: 'bench', x: 51.4, z: 65.7, scale: 1.65, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 51.4, z: 65.7, hw: 0.17, hd: 0.64, yaw: Math.PI / 2 } },
  // 菜畦 A（54.2,69.4）北缘竹篱 ×3：z=67.55，离菜畦碰撞盒 0.18m、离巷边 3.6m
  { id: 'town-back-fence-a1', key: 'fence', x: 53.0, z: 67.55, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 53.0, z: 67.55, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  { id: 'town-back-fence-a2', key: 'fence', x: 54.2, z: 67.55, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 54.2, z: 67.55, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  { id: 'town-back-fence-a3', key: 'fence', x: 55.4, z: 67.55, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 55.4, z: 67.55, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  // 菜园 B（74.8,68.6）北缘竹篱 ×4：z=66.35，离菜园碰撞盒 0.18m
  { id: 'town-back-fence-c1', key: 'fence', x: 73.4, z: 66.35, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 73.4, z: 66.35, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  { id: 'town-back-fence-c2', key: 'fence', x: 74.5, z: 66.35, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 74.5, z: 66.35, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  { id: 'town-back-fence-c3', key: 'fence', x: 75.6, z: 66.35, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 75.6, z: 66.35, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  { id: 'town-back-fence-c4', key: 'fence', x: 76.7, z: 66.35, scale: 1.05, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 76.7, z: 66.35, hw: 0.09, hd: 0.55, yaw: Math.PI / 2 } },
  // 铺面背面杂货：柴垛/酒坛/竹匾/晒药架/水桶/板车（贴后墙，离后巷 ≥1.0m）
  { id: 'town-back-firewood-c', key: 'firewood', x: 44.6, z: 61.2, scale: 1.75, yaw: 1.35, sink: 0.03 },
  { id: 'town-back-jars', key: 'jars', x: 47.4, z: 61.0, scale: 0.95, yaw: -1.40, sink: 0.03 },
  { id: 'town-back-tray-d', key: 'bamboo_tray', x: 59.3, z: 61.0, scale: 0.78, yaw: 0.40, sink: 0.04 },
  { id: 'town-back-tray-e', key: 'bamboo_tray', x: 65.9, z: 60.9, scale: 0.78, yaw: 1.05, sink: 0.04 },
  { id: 'town-back-herbrack', key: 'herbrack', x: 67.0, z: 60.8, scale: 1.80, yaw: -2.75, sink: 0.04 },
  { id: 'town-back-bucket', key: 'water_bucket', x: 58.2, z: 61.5, scale: 0.62, yaw: 0.50, sink: 0.05 },
  { id: 'town-back-handcart', key: 'handcart', x: 71.8, z: 61.4, scale: 1.70, yaw: 1.10, sink: 0.07,
    collider: { type: 'box', x: 71.8, z: 61.4, hw: 0.34, hd: 0.72, yaw: 1.10 } },

  /* ============================================================
   * M67 长街街面细节：南侧补灯笼 ×2（阿绣/阿芷/沈大夫/周掌柜站位均远）、
   * 石凳 ×2（茶楼前 / 民居 A-B 夹巷）、店前陶花盆 ×4（不碰撞）、
   * 摊边酒坛/竹篮/货担（不碰撞；均在长街北缘、码头支路与摊位之外）。
   * ============================================================ */
  { id: 'town-lantern-d', key: 'town_lantern', x: 48.9, z: 51.2, scale: 3.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 2.35, size: 1.35, opacity: 0.38, color: 0xffb066 } },
  { id: 'town-lantern-e', key: 'town_lantern', x: 68.2, z: 50.3, scale: 3.0, yaw: Math.PI / 2, sink: 0,
    collider: { type: 'circle', r: 0.15 }, glow: { y: 2.35, size: 1.35, opacity: 0.38, color: 0xffb066 } },
  { id: 'town-bench-d', key: 'bench', x: 56.2, z: 50.1, scale: 1.65, yaw: Math.PI / 2, sink: 0.05,
    collider: { type: 'box', x: 56.2, z: 50.1, hw: 0.17, hd: 0.64, yaw: Math.PI / 2 } },
  { id: 'town-bench-e', key: 'bench', x: 62.6, z: 46.4, scale: 1.65, yaw: 0.0, sink: 0.05,
    collider: { type: 'box', x: 62.6, z: 46.4, hw: 0.17, hd: 0.64, yaw: 0.0 } },
  { id: 'town-pot-a', key: 'flower_pot', x: 54.2, z: 45.35, scale: 0.80, yaw: 2.50, sink: 0.04 },
  { id: 'town-pot-b', key: 'flower_pot', x: 60.8, z: 45.35, scale: 0.80, yaw: -0.70, sink: 0.04 },
  { id: 'town-pot-c', key: 'flower_pot', x: 65.8, z: 45.35, scale: 0.80, yaw: 1.20, sink: 0.04 },
  { id: 'town-pot-d', key: 'flower_pot', x: 72.0, z: 45.35, scale: 0.80, yaw: 0.30, sink: 0.04 },
  { id: 'town-goods-jars', key: 'jars', x: 44.6, z: 45.55, scale: 0.95, yaw: -1.40, sink: 0.03 },
  { id: 'town-goods-basket-a', key: 'fish_basket', x: 46.9, z: 45.2, scale: 1.30, yaw: 1.20, sink: 0.05 },
  { id: 'town-goods-basket-b', key: 'fish_basket', x: 49.85, z: 45.75, scale: 1.30, yaw: -0.60, sink: 0.05 }
];


/* ============================================================
 * Props：加载、摆放、碰撞、灯笼光晕、小舟起伏
 * ============================================================ */
export class Props {
  /**
   * @param {THREE.Scene} scene
   * @param {World} world 提供 colliders / fx.glows / tex
   * @param {THREE.WebGLRenderer} renderer
   * @param {{ enabled?: boolean }} [opts]
   */
  constructor(scene, world, renderer, opts = {}) {
    this.scene = scene;
    this.world = world;
    this.renderer = renderer;

    // ?props=0 可整体关闭（main.js 通常已提前判断；这里再兜一层）
    let queryOff = false;
    try {
      if (typeof location !== 'undefined' && location.search) {
        queryOff = new URLSearchParams(location.search).get('props') === '0';
      }
    } catch (e) { /* ignore */ }
    this.enabled = opts.enabled !== undefined ? !!opts.enabled : !queryOff;
    // M57：镇区摆位独立清单（TOWN_PLACEMENTS）；模型加载/装配共用，碰撞由 world.js 静态登记
    this.placements = PROP_PLACEMENTS.concat(TOWN_PLACEMENTS);
    this.assetOrder = Object.keys(PROP_MODELS).filter((k) => this.placements.some((p) => p.key === k));

    this.items = [];
    this.templates = new Map();
    this.bobbing = [];
    this.glows = [];
    this.colliderRecords = [];
    this.failedAssets = [];
    this.failedPlacements = [];

    this.assetsLoaded = 0;
    this.uniqueTriangles = 0;
    this.uniqueMeshes = 0;
    this.triangles = 0;
    this.shadowCasters = 0;
    this.pending = 0;
    this.loaderMissing = false;
    this.ready = false;
    this._loadPromise = null;

    if (this.enabled) this._addColliders();
  }

  /* ---------------- 碰撞：构造时同步落位（模型异步加载） ---------------- */
  _addColliders() {
    const world = this.world;
    if (!world || !Array.isArray(world.colliders)) return;
    // M69：真形碰撞表（PROP_COLLIDERS，由 GLB 真实几何自动生成；不再读手填 collider 字段）
    // 只登记 PROP_PLACEMENTS；临溪镇 TOWN_PLACEMENTS 的碰撞由 world.js 构造时静态登记
    for (const def of PROP_PLACEMENTS) {
      for (const spec of PROP_COLLIDERS[def.id] || []) {
        const col = spec.type === 'box'
          ? { type: 'box', x: spec.x, z: spec.z, hw: spec.hw, hd: spec.hd, yaw: spec.yaw || 0, cam: spec.cam }
          : { type: 'circle', x: spec.x, z: spec.z, r: spec.r, cam: spec.cam };
        world.colliders.push(col);
        this.colliderRecords.push({ key: def.key, id: def.id, col, active: true });
      }
    }
  }

  /** 撤掉某件道具（或某模型全部摆位）的碰撞；用于加载/装配失败兜底 */
  _dropColliders(key, id) {
    const world = this.world;
    for (const rec of this.colliderRecords) {
      if (!rec.active || rec.key !== key) continue;
      if (id && rec.id !== id) continue;
      rec.active = false;
      if (world && Array.isArray(world.colliders)) {
        const i = world.colliders.indexOf(rec.col);
        if (i >= 0) world.colliders.splice(i, 1);
      }
    }
  }

  /** 当前生效的碰撞数量 */
  colliderCount() {
    let n = 0;
    for (const rec of this.colliderRecords) if (rec.active) n++;
    return n;
  }

  /* ---------------- 加载器：GLTFLoader + Meshopt ---------------- */
  _makeLoader() {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) return null;
    const loader = new THREE.GLTFLoader();
    try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧版 loader 忽略 */ }
    return loader;
  }

  /**
   * 加载全部模型并实例化。可注入 loader（测试用：node 下用 fs+parse 包一层）。
   * @param {{ load: Function }} [loader]
   * @returns {Promise<object>} summary
   */
  load(loader) {
    if (!this.enabled) {
      this.pending = 0;
      return Promise.resolve(this.summary());
    }
    if (this._loadPromise) return this._loadPromise;

    const L = loader || this._makeLoader();
    if (!L) {
      // Node 冒烟（simcheck）直接 import main.js 时没有 vendor/GLTFLoader；
      // 保留摆放表与碰撞（真机浏览器里 GLTFLoader 由 index.html 提供）。
      this.loaderMissing = true;
      this.pending = 0;
      console.warn('[青崖3D] props: GLTFLoader 未加载，跳过 ' + this.assetOrder.length + ' 件道具模型（摆放表/碰撞仍生效）');
      return Promise.resolve(this.summary());
    }

    this.pending = this.assetOrder.length;
    const jobs = this.assetOrder.map((key) => this._loadKey(L, key));
    this._loadPromise = Promise.all(jobs).then(() => {
      this.ready = true;
      const sum = this.summary();
      console.info('[青崖3D] props ready', sum);
      return sum;
    });
    return this._loadPromise;
  }

  _loadKey(L, key) {
    const model = PROP_MODELS[key];
    const defs = this.placements.filter((p) => p.key === key);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; this.pending = Math.max(0, this.pending - 1); resolve(); };
      const fail = (err) => {
        if (done) return;
        this.failedAssets.push(key);
        this._dropColliders(key);
        console.warn('[青崖3D] prop ' + key + ' load failed (' + model.file + ')', err && (err.message || err));
        finish();
      };
      try {
        L.load(model.file, (gltf) => {
          try {
            const base = gltf && gltf.scene;
            if (!base) throw new Error('empty gltf.scene');
            const stats = this._prepareTemplate(key, base);
            this.templates.set(key, base);
            this.assetsLoaded++;
            this.uniqueTriangles += stats.tris;
            this.uniqueMeshes += stats.meshes;
            if (stats.meshes !== 1) {
              console.warn('[青崖3D] prop ' + key + ': 预期 1 个 mesh，实际 ' + stats.meshes + ' 个（不影响使用）');
            }
            for (const def of defs) {
              try {
                this._attach(def, base);
              } catch (e) {
                this.failedPlacements.push(def.id);
                this._dropColliders(key, def.id);
                console.warn('[青崖3D] prop ' + def.id + ' setup failed', e);
              }
            }
          } catch (e) {
            this.failedAssets.push(key);
            this._dropColliders(key);
            console.warn('[青崖3D] prop ' + key + ' setup failed', e);
          }
          finish();
        }, undefined, fail);
      } catch (e) {
        fail(e);
      }
    });
  }

  /** 材质微调 + 统计（模板只做一次；克隆共享材质/几何） */
  _prepareTemplate(key, base) {
    const model = PROP_MODELS[key];
    let tris = 0;
    let meshes = 0;
    base.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      o.castShadow = !!model.castShadow;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        // 与 js/tripohero.js 一致：无环境贴图时略提粗糙度、压低金属度，避免 PBR 发灰/发黑
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.min(1, (m.roughness == null ? 0.72 : m.roughness) * 0.9 + 0.13);
          m.metalness = Math.min(m.metalness || 0, 0.32);
          m.needsUpdate = true;
        }
      }
      const g = o.geometry;
      if (g && g.attributes && g.attributes.position) {
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
    });
    return { tris: Math.round(tris), meshes };
  }

  /** 按摆位克隆模板、缩放/旋转/落地、加光晕，登记统计 */
  _attach(def, base) {
    const model = PROP_MODELS[def.key];
    const shadow = !!model.castShadow;
    const model3d = base.clone(true);
    model3d.name = 'QY_PropModel_' + def.id;
    model3d.rotation.y = def.yaw;
    // M57：可选 Y 向压扁（sy；铁匠铺 5.6×5.2×5.2 按 0.96 压高；缺省 1 不影响旧摆位）
    model3d.scale.set(def.scale, def.scale * (def.sy === undefined ? 1 : def.sy), def.scale);
    model3d.position.set(0, 0, 0);
    model3d.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = shadow;
      o.receiveShadow = true;
      o.frustumCulled = true;
      o.name = 'QY_PropMesh_' + def.id;
    });

    const gy = def.y !== undefined ? def.y : groundHeightAt(def.x, def.z) - (def.sink || 0);
    const group = new THREE.Group();
    group.name = 'QY_Prop_' + def.id;
    group.position.set(def.x, gy, def.z);
    group.add(model3d);

    // 灯笼暖光（与程序化石灯/红灯笼同一套 addGlow；world.update 会统一呼吸）
    if (def.glow && this.world && this.world.tex && this.world.fx && Array.isArray(this.world.fx.glows)) {
      const g = def.glow;
      const sp = addGlow(
        group, this.world.tex,
        g.x || 0, g.y || 1, g.z || 0,
        g.color || 0xffc378,
        g.size || 1.2,
        g.opacity == null ? 0.36 : g.opacity
      );
      sp.name = 'QY_PropGlow_' + def.id;
      this.world.fx.glows.push(sp);
      this.glows.push(sp);
    }

    this.scene.add(group);

    let tris = 0;
    model3d.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry;
      if (g.attributes && g.attributes.position) {
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
    });
    tris = Math.round(tris);

    const item = {
      id: def.id, key: def.key, label: model.label, group, model: model3d,
      x: def.x, z: def.z, y: gy, scale: def.scale, yaw: def.yaw, tris, shadow,
      baseY: gy, bob: !!def.bob, phase: 0.4
    };
    this.items.push(item);
    this.triangles += tris;
    if (shadow) this.shadowCasters++;
    if (def.bob) this.bobbing.push(item);
    return item;
  }

  /* ---------------- 每帧：小舟随波轻晃（其余为静态） ---------------- */
  update(dt, time) {
    if (!this.bobbing.length) return;
    for (const it of this.bobbing) {
      const g = it.group;
      const t = time || 0;
      g.position.y = it.baseY + Math.sin(t * 1.05 + it.phase) * 0.022;
      g.rotation.z = Math.sin(t * 0.86 + it.phase * 0.7) * 0.02;
      g.rotation.x = Math.sin(t * 0.71 + 1.1) * 0.012;
    }
  }

  /* ---------------- 汇总（调试面板 / 自检 / 交接） ---------------- */
  summary() {
    return {
      enabled: this.enabled,
      assetsLoaded: this.assetsLoaded,
      assetsTotal: this.assetOrder.length,
      instancesLoaded: this.items.length,
      instancesTotal: this.placements.length,
      failedAssets: this.failedAssets.slice(),
      failedPlacements: this.failedPlacements.slice(),
      triangles: this.triangles,                 // 场景内实例合计
      uniqueTriangles: this.uniqueTriangles,     // 49 种 GLB 各一次
      uniqueMeshes: this.uniqueMeshes,
      shadowCasters: this.shadowCasters,
      colliders: this.colliderCount(),
      glowSprites: this.glows.length,
      pending: this.pending,
      loaderMissing: this.loaderMissing,
      ready: this.ready
    };
  }

  /** 调试面板一行摘要 */
  statusLine() {
    if (!this.enabled) return 'off';
    const s = this.summary();
    if (s.loaderMissing) return `GLTFLoader 未加载（摆放表/碰撞 ${s.colliders} 生效）`;
    return `${s.assetsLoaded}/${s.assetsTotal} 模型 · ${s.instancesLoaded}/${s.instancesTotal} 件 · `
      + `实例 ${s.triangles} tris（${s.uniqueMeshes} 种唯一模型 ${s.uniqueTriangles}）· 阴影 ${s.shadowCasters} · 碰撞 ${s.colliders}`;
  }

  dispose() {
    for (const it of this.items) {
      try { this.scene.remove(it.group); } catch (e) { /* ignore */ }
    }
    for (const sp of this.glows) {
      try { if (sp.parent) sp.parent.remove(sp); } catch (e) { /* ignore */ }
      const i = this.world && this.world.fx && this.world.fx.glows ? this.world.fx.glows.indexOf(sp) : -1;
      if (i >= 0) this.world.fx.glows.splice(i, 1);
    }
    for (const rec of this.colliderRecords) {
      if (!rec.active) continue;
      rec.active = false;
      const i = this.world && this.world.colliders ? this.world.colliders.indexOf(rec.col) : -1;
      if (i >= 0) this.world.colliders.splice(i, 1);
    }
    this.items.length = 0;
    this.bobbing.length = 0;
    this.glows.length = 0;
  }
}

/** 便捷工厂：与 class 等价（兼容 createProps(scene, world, renderer) 用法） */
export function createProps(scene, world, renderer, opts) {
  const props = new Props(scene, world, renderer, opts);
  if (props.enabled) props.load();
  return props;
}
