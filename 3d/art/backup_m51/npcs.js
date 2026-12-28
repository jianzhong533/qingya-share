/* ============================================================
 * 青崖问道 · 3D —— 栖云坞的人与动物
 *   11 位村人：石伯（村正）、阿蘅（药圃少女）、闻人朔（游方剑客）、
 *   骆货郎（行脚商人）、沈婆婆（药庐老药师）、许先生（村塾先生）、
 *   阿禾（村塾学童）、柳照野（青崖宗收徒使）、顾长白（青崖宗内门剑师）、
 *   游方道人（云游四方的散人，林间空地/听泉石一带）、
 *   青崖宗弟子（M50：第 11 位，山门内东侧/柳照野旁的外门弟子，随执事出行）。
 *   GLB 来自 Tripo Studio MCP（三视图 → 绑骨 → idle/walk/turn[/slash]）。
 *   不是任务发布器：他们有自己的活计、话头与脾气；问什么答什么，
 *   不催你、不派活、不给「主线」。
 *
 *   另有 ambient 动物（不可搭话、不进 NPC 列表）：
 *   大黄狗（只有 walk clip，沿村路巡走，到点停步）、黄牛/山羊/花猪（同 walk clip，
 *   各沿 3 点小环线慢走、到点停 3~6s）与 5 只鸡（1 公鸡 + 4 母鸡）。
 *   全部随 NpcManager 开关：?npc=0 时人与动物一起关。
 * ============================================================ */

import { groundHeightAt } from './terrain.js';
import { clamp, dampAngle } from './utils.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

const TAU = Math.PI * 2;
/** 把角度收进 (-π, π]，避免长跑后 yaw 数值无限累加（视觉等价） */
const wrapYaw = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------ 人物与话 ------------------------------ */
/* 台词取 2.5D 已定的人设与口吻：石伯持重、阿蘅清直、闻人朔冷峻。 */
export const NPC_DEFS = [
  {
    id: 'shibo',
    name: '石伯',
    role: '栖云坞村正 · 见多识广',
    asset: 'assets/npc_shibo.glb',
    height: 1.68,
    home: { x: -2.55, z: -1.55 },
    yaw: Math.PI,
    stationary: true,
    voice: '石伯',
    dialogue: {
      first: '石伯正倚着井栏歇脚。见你走近，他把竹杖往地上轻轻一顿：“来了？先坐会儿。井水凉，喝一口再走。”',
      greet: [
        '石伯抬了抬眼皮：“又转回来了？村里就这么大，慢慢看，不急。”',
        '石伯望着老槐那边：“风要起了，树上的红绸响得厉害。”',
        '石伯把竹杖换了个手：“年轻人脚下别太急。路是走出来的，不是赶出来的。”',
        '石伯呷了口粗茶：“这井水泡山茶，苦味淡，回甘长。你尝尝就晓得。”'
      ],
      topics: [
        {
          label: '问村中旧事',
          lines: [
            '石伯往老槐那边努了努嘴：“那棵树，比我爷爷的爷爷还老。谁家要出远门、谁家添了丁，都往枝上系条红绸。日子久了，红绸比叶子还多。”',
            '“栖云坞原先不叫这名。听老人说，早年间山外兵荒马乱，逃进来的人见这坞里云低崖高，就留了下来。后来人多了，才有了药庐、村塾，才有了这口井。”',
            '“这些事，记在心里的比记在纸上的多。你要真想知道，别光听我说——去井边坐坐，去问剑台看看石上的剑痕。”'
          ]
        },
        {
          label: '问山外世道',
          lines: [
            '石伯望着山门的方向，声音低了些：“我年轻时去过郡城。城头旗子换得比翻书还快，一纸公文就能要人命。”',
            '“后来我想明白了——世道是人的世道。再大的名头，落到具体人头上，也就是一家一户、一饭一茶。”',
            '“你在村里住着，先把人情看明白。山外那些星界、王界、神域的传闻，当茶余饭后的话听就好；真走到跟前，还是人跟人的事。”'
          ]
        },
        {
          label: '问修行从何入手',
          lines: [
            '石伯往溪对岸一指：“听泉石是块养气的好地方。静下心坐一坐，比吃什么丹都强。”',
            '“凡体九境，一境十层。可境界这东西，好比树上的果子——时节不到，你再怎么摇也摇不下来。”',
            '“村里孩子总问怎么一步登天。我劝他们先问问自己的道心：你到底是想要强，还是想要明白？这两样，走出来的路不一样。”'
          ]
        }
      ],
      smalltalk: [
        '石伯忽然道：“看见井栏上那几道绳痕没有？那是几十年、几代人磨出来的。路也一样。”',
        '石伯用竹杖点了点地：“脚底下是实的，比什么都强。”',
        '石伯眯着眼看天：“云脚压得低，怕是要落雨。落雨也不坏，药圃里的草喜欢。”',
        '石伯低声道：“村正这差事，说穿了就是谁家吵架去劝一句、谁家缺粮去匀一斗。没什么威风。”'
      ]
    }
  },
  {
    id: 'aheng',
    name: '阿蘅',
    role: '药圃少女 · 识得百草',
    asset: 'assets/npc_aheng.glb',
    height: 1.58,
    home: { x: -17.1, z: -1.6 },
    yaw: 0.9,
    wander: {
      points: [
        [-17.1, -1.6],
        [-16.35, -2.05],
        [-17.6, -2.5],
        [-18.0, -1.95]
      ],
      pause: [5, 10],
      speed: 0.92
    },
    voice: '阿蘅',
    dialogue: {
      first: '阿蘅正蹲在药圃边，指尖拨开一丛薄荷的叶子。听见脚步，她抬头笑了笑：“你来得正好，帮我看看这株叶背是不是泛白了？”',
      greet: [
        '阿蘅拎着竹篮从药圃那头绕回来：“早上的露水重，采药要趁叶子还硬挺。”',
        '阿蘅把一株草递到你面前：“你闻闻——记住了味道，下次在溪边乱石里也认得出。”',
        '阿蘅数了数篮里的药：“够今天的了。其实药不在多，在对症。”',
        '阿蘅把手在衣角上擦了擦：“你来得巧，我刚把新采的薄荷摊开。”'
      ],
      topics: [
        {
          label: '问药圃里的草',
          lines: [
            '“这株叶背有白霜的是凝露草，那株开小黄花的是金盏。溪边石缝里还长着紫苏，不过得趁日头没出来去采，晒过了就不香了。”',
            '“药性好不好，先看种药的人肯不肯在清晨蹲下来拔草。沈婆婆说的。”',
            '“你别看这些草都差不多。有的清火，有的活血，有的看着不起眼，配错了却会伤人。”'
          ]
        },
        {
          label: '问她的日子',
          lines: [
            '阿蘅把药篮换了只手：“我每天卯时起来，先看一遍药圃，再去溪边转一圈。回来把草摊在竹匾里晾着，日子就这么过去了。”',
            '“有人说在山里蹲一辈子可惜。我倒觉得，能把一株草认熟、把一味药配准，也不容易。”',
            '她笑了笑：“你要是哪天在外头受了伤，别硬撑，回来寻我。金疮药配着水慢慢敷，比乱吞药强。”'
          ]
        },
        {
          label: '问溪那边的听泉石',
          lines: [
            '“听泉石那边竹影好，水声也清。我有时候采药累了，会去那股小潭边洗把脸。”',
            '“不过那地方安静，是给人静心用的。你去了别咋咋呼呼的，免得把来饮水的山雀惊走。”',
            '“对了，溪水急，别图省事淌水过去。走桥。每年都有人不信邪。”'
          ]
        }
      ],
      smalltalk: [
        '阿蘅低头拨了拨药叶：“其实我也说不好哪味药最好。要看人，看时候。”',
        '阿蘅忽然道：“你身上有股剑铁味。是刚从问剑台回来吧？”',
        '“这篮里的药，一半是给沈婆婆的。她眼睛里揉不得沙子，药里差半分她都闻得出来。”',
        '阿蘅小声说：“药庐屋檐下挂的那些干草，你路过时别嫌苦。那味道闻久了，反倒安神。”'
      ]
    }
  },
  {
    id: 'wenren',
    name: '闻人朔',
    role: '游方剑客',
    asset: 'assets/npc_wenren.glb',
    height: 1.82,
    home: { x: -2.05, z: -10.35 },
    yaw: Math.PI,
    stationary: true,
    practice: { clip: 'slash', every: [16, 28], scale: 2.2, start: 0.62, dur: 2.75 },
    voice: '闻人朔',
    dialogue: {
      first: '闻人朔立在问剑台边，剑还未入鞘。听见脚步，他没有回头：“剑拿稳了？”',
      greet: [
        '闻人朔抱着剑靠在一旁：“照面先看肩，出剑先看线。”',
        '闻人朔望着台上的剑痕：“剑痕是死的，用剑的人是活的。”',
        '闻人朔淡淡道：“你每天来，我每天在。不算等你。”',
        '闻人朔把剑鞘扶正：“风声、水声、脚步声——静下来都听得见。你听不见，是心里太吵。”'
      ],
      topics: [
        {
          label: '问剑上的事',
          lines: [
            '闻人朔以剑尖虚点地面：“剑走的是线，不是招。砍得再重，线断了，也是白费。”',
            '“你出剑时肩先起，手才到。这个毛病，十个新手里有八个。”',
            '“等你把起手收干净了，再来找我。现在说多了，你记不住。”'
          ]
        },
        {
          label: '问他从哪来',
          lines: [
            '闻人朔望向山门：“山外来的。走过几个郡，也见过几座所谓名门。牌匾挂得再大，底下的人还是要吃饭睡觉。”',
            '“为什么留在这？这村子小，问剑台也旧，可挥剑时听得见风声、水声，不必先想给谁看。”',
            '“山外那些传闻，我也听过一些。神域、王界……离这里远得很。真到了跟前，大概也就是个更热闹的江湖。”'
          ]
        },
        {
          label: '问能否切磋',
          lines: [
            '闻人朔终于侧过头看了你一眼：“现在？你的剑还没稳到能让人认真。”',
            '“问剑台就在这儿，我一时不走。等你能一剑不偏，我自会拔剑。”',
            '“记住：试剑点到为止。真伤了人，输赢就都不好看了。”'
          ]
        }
      ],
      smalltalk: [
        '闻人朔忽然道：“听泉石的水声，适合练收势。你可以在那里坐坐。”',
        '闻人朔把剑鞘扶正：“刀剑无眼，别在人多的地方乱挥。”',
        '“剑上的锈能磨，心里的锈难。”',
        '闻人朔看了一眼你的手：“握剑别攥死。攥死了，变招就慢。”'
      ]
    }
  },
  {
    id: 'luo',
    name: '骆货郎',
    role: '行脚商人 · 走南闯北',
    asset: 'assets/npc_luo.glb',
    height: 1.66,
    home: { x: 2.2, z: 3.2 },
    yaw: 0.6,
    wander: {
      points: [
        [2.2, 3.2],
        [2.6, 4.2],
        [1.4, 3.6],
        [1.8, 2.2]
      ],
      pause: [7, 13],
      speed: 1.05
    },
    voice: '骆货郎',
    dialogue: {
      first: '骆货郎把扁担往肩上一换，竹筐里的针线糖块叮当作响。他抹了把汗，笑道：“哎哟，小郎君！来看看？不买也成，听我说道说道山外的稀奇。”',
      greet: [
        '骆货郎在担子边歇脚，用草帽扇着风：“这趟从临溪镇过来，路上又添了两道新税卡。”',
        '骆货郎笑道：“货是死的，人是活的。你要什么，我下回给你捎。”',
        '骆货郎掂了掂筐里的糖块：“村里娃儿老远就闻着甜味追过来，比狗还灵。”',
        '骆货郎道：“走南闯北，最怕的不是路远，是白走一趟。”'
      ],
      topics: [
        {
          label: '问山外的行情',
          lines: [
            '“临溪镇逢五成集，那日人挤人。青崖宗的弟子下山采买，出手比谁都阔；回春药行的掌柜却总嫌城里药价压得低。”',
            '“如今山外头，青崖宗、威远镖局、回春药行、云安商会，几家各占一头。税卡一多，路上东西就贵；东西一贵，村里人就得掂量着买。”',
            '“你问我哪样最好卖？实话讲，是盐、铁、药、布。可这四样，也最容易被官府和宗门口子卡住。”'
          ]
        },
        {
          label: '问路上的见闻',
          lines: [
            '骆货郎压低了点声音：“前月走青溪渡，船家说上游山洪冲了老渡口，绕了半日才过河。”',
            '“再往前，在云安城外见过一队青崖宗的人马，押着几车东西，不让人近。咱也不问，问多了惹祸。”',
            '“山外那些星界、王界、神域的事，我听过一耳朵，也跟你们一样，当个故事听。真跟我有关的，是今晚宿哪儿、明早吃什么。”'
          ]
        },
        {
          label: '问他的货',
          lines: [
            '骆货郎拍了拍扁担：“筐里有针线、粗盐、糖块、伤药，还有几本旧字帖。你要什么，报个名，我看看底下的。”',
            '“价钱好商量。不过丑话说前头——我走一趟不容易，太亏本的买卖，下回就不捎了。”',
            '“你要真缺什么稀罕物，跟我说，我下回从郡城给你带。捎不捎得来，两说；先应下，别空等。”'
          ]
        }
      ],
      smalltalk: [
        '骆货郎拢了拢扁担上的围绳：“路走多了，人就晓得：天大的热闹，落到自己头上，也就是柴米油盐。”',
        '骆货郎忽然道：“你们村口那棵老槐，比我走过半数的驿站都有年头。”',
        '骆货郎叹了口气：“这趟走完，我打算在临溪镇歇两天。脚底板都磨薄了。”',
        '骆货郎眨眨眼：“小郎君，你要是哪天出远门，记得多带双草鞋。脚比嘴重要。”'
      ]
    }
  },
  {
    id: 'shenpo',
    name: '沈婆婆',
    role: '药庐老药师 · 炮制药材',
    asset: 'assets/npc_shenpo.glb',
    height: 1.55,
    home: { x: -15.2, z: -7.0 },
    yaw: -2.4,
    stationary: true,
    voice: '沈婆婆',
    dialogue: {
      first: '沈婆婆正坐在药庐檐下拣药，竹匾里摊着切好的根茎。她抬眼看你，手上没停：“新来的？站着别挡光。”',
      greet: [
        '沈婆婆头也不抬：“药要晒足日头，人要睡足时辰。你们年轻人，两样都欠。”',
        '沈婆婆把一片黄芪举到光下看了看：“这茬不如去年。雨水多了，药性就淡。”',
        '沈婆婆道：“阿蘅那丫头心细，就是还太软。药是救人的，也是要命的，手软不得。”',
        '沈婆婆闻了闻你身上的味道：“没带伤？没带伤就好。别小看我这儿熬的药。”'
      ],
      topics: [
        {
          label: '问药庐的规矩',
          lines: [
            '“药庐有三不医：不信药的不医，不肯忌口的不医，拿药当饭吃的也不医。”',
            '“抓药先看人。同样的风寒，壮汉和娃娃用量不同；同样的刀伤，新伤和陈伤下药也不同。只按方子抓，那是柜上的伙计，不是大夫。”',
            '“沈家在这坞里熬了三代药。到我这一辈，就剩我和阿蘅两个人。她认草，我认火候。”'
          ]
        },
        {
          label: '问阿蘅',
          lines: [
            '沈婆婆嘴角松了些：“那丫头心静，认草比我快。就是见人受伤就急，急起来手会抖。”',
            '“我让她先在药圃里蹲两年。连一株草的脾气都没摸透，就想着开方子，那是害人。”',
            '“你们若是朋友，就多担待她些。她嘴上不说，心里装的事不比谁少。”'
          ]
        },
        {
          label: '问山里的药',
          lines: [
            '“后山上有几味好药，却不是谁都能采的。陡坡上那点紫芝，我年轻时爬过；现在腿脚不成了。”',
            '“采药有三忌：不认的不采，赶尽的不采，别人先看上的不采。山里人靠山吃山，得给山留种。”',
            '“你要是碰上不认得的草，别往嘴里放。拿来我看看，或者问阿蘅。省得省了一副药钱，赔上一条命。”'
          ]
        }
      ],
      smalltalk: [
        '沈婆婆把竹匾往檐下挪了挪：“日头要偏了，再晒一刻就收。”',
        '沈婆婆忽然道：“你们练剑的，跌打药我这儿有。别逞强，伤了骨头不是玩的。”',
        '沈婆婆叹了口气：“这药庐的瓦，今年又漏了两处。得叫石伯找人看看。”',
        '沈婆婆看了你一眼：“身上没病，就是有点火。少熬夜。”'
      ]
    }
  },
  {
    id: 'xuxiansheng',
    name: '许先生',
    role: '栖云坞村塾先生 · 教书为生',
    asset: 'assets/npc_xuxiansheng.glb',
    height: 1.76,
    // M49：村塾放大到 7.1×5.5 后原落点 (-0.6,-3.4) 被新碰撞盒压住（差 0.06m）；
    // 移到新塾前廊东侧台阶外（右前窗下，距廊檐 0.56m、离土路端 1.44m、离母鸡 1.17m），仍朝来路
    home: { x: 0.15, z: -0.9 },
    yaw: 0.5,
    stationary: true,
    voice: '许先生',
    dialogue: {
      first: '许先生坐在廊下批字，膝上摊着一卷旧书。听见脚步，他抬头笑了笑：“稍等，让我把这一行圈完。”',
      greet: [
        '许先生放下笔，揉了揉手腕：“今日教他们写‘人’字。一撇一捺，看着容易，写正了难。”',
        '许先生望着廊外：“孩子们的心比纸还干净，写坏了可以换一张；人要走歪了，换不了。”',
        '许先生把书卷合上：“山外的事，我也只是从旧书和货郎嘴里听来的。教孩子认字，是先让他们能自己看、自己想。”',
        '许先生笑道：“你要是闲，进来坐坐。案上有茶，凉了也能喝。”'
      ],
      topics: [
        {
          label: '问村塾',
          lines: [
            '“栖云坞就这么大，能识字的不到三成。我把村塾撑起来，不指望他们个个考功名，只求看得懂契约、算得清账、写得了信。”',
            '“来上学的孩子，束脩有什么给什么：几升米、一把菜、两捆柴。实在没有，我也不赶。”',
            '“檐下那口小铜钟，是前年石伯找人铸的。钟一响，孩子们就知道该回来了。”'
          ]
        },
        {
          label: '问山外的事',
          lines: [
            '许先生叹了一声：“前些年郡城加征，村里好几户把田押了出去。朝廷的公文写得冠冕堂皇，落到纸上，就是谁家多交几斗粮。”',
            '“青崖宗收徒，是这方圆百里穷人家孩子的一条路。可路窄，门坎高；进了门，也未必就是一步登天。”',
            '“我教他们读书，不是教他们做官。是教他们——别人说什么，自己心里能过一遍。”'
          ]
        },
        {
          label: '问他自己',
          lines: [
            '许先生笑了笑：“我年轻时也想去山外闯闯，后来在郡城考了两回，没中。回来路上病了一场，是沈婆婆的药把我拉回来的。”',
            '“后来我想，在哪儿不是过日子？村里缺个教书的，我就留下了。”',
            '“人这一辈子，未必都能走到想去的地方。可把手边的事做好，也不算白活。”'
          ]
        }
      ],
      smalltalk: [
        '许先生把批好的字帖摞齐：“阿禾那丫头，字写得比男娃还野，心思却细。”',
        '许先生忽然道：“你们练剑的，也读点书。剑能护身，书能护心。”',
        '许先生望着老槐的方向：“树挪死，人挪活。可根扎在哪儿，自己心里要有数。”',
        '许先生轻声道：“石伯常说‘世道是人的世道’。这话，我越教越觉得对。”'
      ]
    }
  },
  {
    id: 'ahe',
    name: '阿禾',
    role: '村塾学童',
    asset: 'assets/npc_ahe.glb',
    height: 1.22,
    home: { x: -4.6, z: -4.0 },
    yaw: 0.9,
    wander: {
      points: [
        [-4.6, -4.0],
        [-5.0, -4.2],
        [-4.2, -3.4],
        [-4.4, -2.8]
      ],
      pause: [3, 8],
      speed: 1.15
    },
    voice: '阿禾',
    dialogue: {
      first: '阿禾抱着布书包从廊下探出头，见是生人，先眨了眨眼，随后脆生生开口：“你是从山外来的吗？山外有糖人吗？”',
      greet: [
        '阿禾蹲在地上拿树枝画字：“许先生让写十个‘人’字，我才写了七个。”',
        '阿禾神秘兮兮地凑近：“我告诉你，石伯的竹杖里藏着一截空的，能装酒。你别告诉他是我说的！”',
        '阿禾掰着手指：“阿蘅姐姐认得一百多种草！我只认得三种：能吃的、不能吃的、还有苦的。”',
        '阿禾仰头看你：“你的剑是真的吗？能借我摸一下吗？就一下！”'
      ],
      topics: [
        {
          label: '问村塾的功课',
          lines: [
            '阿禾苦着脸：“许先生今天教‘之乎者也’，我背了半日，舌头都打结了。他说长大了写状纸、写契约都要用。”',
            '“不过许先生讲故事好听！他讲山外有座城，城墙比咱老槐还高，城门口有兵。”',
            '“他有时候讲着讲着就不讲了，望着外头叹气。我猜他也想山外。”'
          ]
        },
        {
          label: '问村里的人',
          lines: [
            '“石伯最好，每次我帮他打井水，他都会从袖子里摸出一块麦芽糖。”',
            '“阿蘅姐姐会给我敷药。上回我爬树摔了，她一边骂我一边给我上药，可轻了。”',
            '“闻人朔大哥哥最凶，不说话，只站在问剑台那边。我上回问他剑快不快，他说‘你先跑得过我再说’。”'
          ]
        },
        {
          label: '问山外',
          lines: [
            '“我没去过山外。货郎伯伯说，山外有糖人、有戏台、还有会转的风车！我长大了要去看看。”',
            '“许先生说，山外也有挨饿的人。我不信——山外那么多好玩的，怎么会有人挨饿呢？”',
            '“你要是去山外，能给我带个糖人吗？我拿这个跟你换。”她摊开手心，是一颗磨得发亮的石子。'
          ]
        }
      ],
      smalltalk: [
        '阿禾踮脚往你肩上看：“你肩膀上落了一片槐叶。”',
        '阿禾忽然压低声音：“我昨天听见石伯和许先生说，山里今年雨水大，药圃的草长得格外疯。”',
        '阿禾拿树枝在地上画了个歪歪扭扭的“剑”字：“你看，像不像？许先生说不像。”',
        '阿禾数着书包里的东西：“一块石头、两截粉笔、半块糖……还有许先生罚我抄的字。”'
      ]
    }
  },
  {
    /* 柳照野：山门内土路东侧、告示牌旁。公事公办、不傲慢，说话像在念名册。
     * 只提「青崖宗 / 山门 / 收徒期」，不写死日期，也不派任务。 */
    id: 'liu',
    name: '柳照野',
    role: '青崖宗外门执事 · 收徒使',
    asset: 'assets/npc_liu.glb',
    height: 1.78,
    home: { x: -8.35, z: 10.45 },
    yaw: 2.05,
    wander: {
      // 告示牌与山门之间的小范围踱步：不踩土路中心，也不挡牌坊门洞
      points: [
        [-8.35, 10.45],
        [-8.6, 9.9],
        [-8.6, 10.8]
      ],
      pause: [8, 15],
      speed: 0.7
    },
    voice: '柳照野',
    dialogue: {
      first: '柳照野在告示牌旁支着一张旧木案，案上摊着一册名册。他听见脚步，也不抬头，只把笔尖在砚边轻轻一搁：“青崖宗收徒。要问什么，快问；名册天黑前要封。”',
      greet: [
        '柳照野把名册翻过一页：“又来一个问路的？山门就在身后，路在脚下，别的我不管。”',
        '柳照野抬眼把你从头到脚看了一遍：“站得直，眼神不飘。先别急着报名，先把来意想清楚。”',
        '柳照野把笔杆在指间转了半圈：“村里人见我支案，总以为我在等谁。其实我是在等该来的人。”',
        '柳照野朝山门那边偏了偏头：“山门三年一开，开的时候比关的时候短。你若真想走那条路，别只挑好天气来问。”'
      ],
      topics: [
        {
          label: '问青崖宗收徒的事',
          lines: [
            '柳照野把名册往你面前一推，照着册上的条目念道：“青崖宗收徒，三年一开山门。到了日子，我下山在村口支个案，收帖、记名、看人。”',
            '“名册上要写的，不只是根骨、悟性。还有心性——遇事慌不慌，见利让不让，答应过的话记不记得。”',
            '“收徒不看出身。山外的、村里的、家里有田的还是没田的，到了案前都一样。名册只认人，不认门第。”',
            '“至于收几个、几时放榜，自有宗里的规矩。我在这里只是收帖的人，不是许愿的人。你把该做的做了，剩下的等信。”'
          ]
        },
        {
          label: '问山外的世道',
          lines: [
            '柳照野搁下笔：“山外比村里热闹，也比村里凉薄。临溪镇逢五成集，云安郡城说变就变，青崖宗夹在中间，也得吃饭、也得盘算。”',
            '“宗门不是神仙洞府。外门弟子要挑水、要守山、要下山采买；熬得住的人留下，熬不住的，三年后又是一张新面孔。”',
            '“近来灵潮将起的风声传得凶，说什么大会、说什么机缘。我要劝你一句：风声传得越响，越要先想明白自己图什么。”'
          ]
        },
        {
          label: '问你为何来栖云坞',
          lines: [
            '柳照野把册页合上一半，像是想了想才开口：“收徒使这差事，说体面也体面，说枯燥也枯燥。宗里派我来，我就来。”',
            '“栖云坞地方小，可它离山门近，风气也正。村里出的孩子，肯吃苦，也少些油滑。宗里愿意把名册摊在这儿。”',
            '“收徒期到了，我随宗里安排下山；支案、收帖、封册，过了日子便背册回山。别问我明年几时到——山门开时，我自会来。”'
          ]
        }
      ],
      smalltalk: [
        '柳照野头也不抬：“名册上的字，写得再花哨也没用。人站在案前，我自会看。”',
        '“三年一开山门。听着长，其实一眨眼。多少人还没想明白，日子就过了。”',
        '柳照野把笔在砚里蘸了蘸：“山门里熬的是长功夫，不是一两日的聪明。你要来，先问自己耐不耐得住。”',
        '“灵潮大会的传闻？听过。可这种事，得等风起了才知道真假。眼下先把眼前的路走稳。”'
      ]
    }
  },
  {
    /* 顾长白：问剑台西北侧台面（闻人朔在东南、木人桩在东，隔开）。
     * 冷峻寡言，话都落在剑上；站桩 + 不定时练剑（slash，参考闻人朔）。 */
    id: 'gu',
    name: '顾长白',
    role: '青崖宗内门剑师 · 隐居问剑台',
    asset: 'assets/npc_gu.glb',
    height: 1.8,
    home: { x: -5.05, z: -16.1 },
    yaw: -2.77,
    stationary: true,
    practice: { clip: 'slash', every: [13, 25], scale: 2.0, start: 0.62, dur: 2.75 },
    voice: '顾长白',
    dialogue: {
      first: '顾长白立在问剑台西北角，剑尖斜指地面，迟迟没有收势。听见脚步，他只侧了侧脸：“站远些。剑没长眼。”',
      greet: [
        '顾长白收剑入鞘，声音很淡：“看剑的人多，练剑的人少。你是哪一种？”',
        '顾长白用鞋尖在台面上一道旧剑痕边点了点：“这一道，是有人收势没收住。剑上的事，骗不了人。”',
        '顾长白望了一眼闻人朔那边：“他的剑有野气。野气不是坏事，只是要有根。”',
        '顾长白把剑横在臂前：“今日不教人。你要看，就安静看。”'
      ],
      topics: [
        {
          label: '问剑怎么练',
          lines: [
            '顾长白没有立刻答，先把剑缓缓递出半尺，又原样收回：“剑走的是线，不是招。招是给人看的，线是拿来赢的。”',
            '“出剑前先看自己的肩、肘、腕，是不是一条线。线断了，力气再大，也到不了剑尖。”',
            '“一天挥三百下，不如把起手收势做对三十下。练剑先练站，站不稳，什么都是虚的。”',
            '“你要真想学，明早来。先站一个时辰，站得住，再谈剑。”'
          ]
        },
        {
          label: '问问剑台旧事',
          lines: [
            '顾长白顺着你的目光望向闻人朔，沉默片刻：“他是有天分的人。剑里有一股不肯服输的野气，只是还没收进线里。”',
            '“闻人朔的剑，我看过。快，狠，也肯下苦功。只是心里的事太多，剑就跟着乱。”',
            '“我离了山门，到这儿来看着这方旧台子，不是来争高下的。台沿这些剑痕，比山门里的名次经得住看。”'
          ]
        },
        {
          label: '问青崖宗的事',
          lines: [
            '“青崖宗是座老宗门。山门立了不知多少年，规矩比人老，剑谱比规矩还老。”',
            '“内门修的是剑，也是性子。有人练到三十岁才明白，剑不是拿来压人的。”',
            '“宗里的事，我不多嘴。你若真有心，自己去山门看。看完了，再决定要不要把一辈子押进去。”'
          ]
        }
      ],
      smalltalk: [
        '顾长白忽然道：“剑走线不走招。你方才看的那一下，线是歪的。”',
        '顾长白望着闻人朔的剑：“他的剑有野气。野气能成事，也能坏事，看他自己怎么收。”',
        '顾长白把剑鞘往地上一顿：“练剑先练站。站不住，剑就是一根烧火棍。”',
        '“有人问我为何离了山门，到这村塾里来教剑。”顾长白顿了顿，“山门里的剑是给人看的，这里的剑，是给人用的。”'
      ]
    }
  },
  {
    /* 游方道人：东岸林间空地南缘、听泉小潭旁（glade 16.2,0.6 / 听泉石 18.4,-2.2 一带）。
     * 一步之遥轻踱两步；不挡桥、不挡听泉石交互半径（离 18.4,-2.2 约 6.4m）、
     * 不压土路/动物路点/既有道具/传送点。散淡通透、话里有话，不装神弄鬼；
     * 不报固定地名/日期，不给数值、不派任务、不碰主线。3 话头 + 4 闲话 + 2 迎客。 */
    id: 'daoren',
    name: '游方道人',
    role: '云游四方的散人',
    asset: 'assets/npc_daoren.glb',
    height: 1.76,
    home: { x: 17.0, z: 4.0 },
    yaw: -0.33,
    wander: {
      // 潭南空地（glade 东南 3.5m）两步轻踱；离土路中心线 ≥2.8m、离潭缘 ≥1.9m
      points: [
        [17.0, 4.0],
        [17.55, 4.25]
      ],
      pause: [10, 18],
      speed: 0.5
    },
    voice: '游方道人',
    dialogue: {
      first: '潭水南边立着一位青衫道人，拂尘搭在臂上，正低头看水里游鱼。听见脚步，他抬眼笑道：“来得巧。这水声听久了，人会舍不得走。贫道云游路过，借这方空地歇歇脚——你要问路、问事，还是只想站一会儿？”',
      greet: [
        '道人正望着潭水出神，听见脚步，回头一笑：“来了？这潭水清，站一会儿，心里就静了。”',
        '道人把拂尘换了只手：“又见面了。山不转水转，人肯停下来，哪儿都是好地方。”'
      ],
      topics: [
        {
          label: '道长从何处来',
          lines: [
            '道人把拂尘往臂弯里一搭，笑道：“从路那头来，往路那头去。山外大得很，说个地名你也没听过，倒不如说——走了多少座山、淋了多少场雨。”',
            '“我这一路，住过破庙，也借过人家的柴房；饿过肚子，也被人塞过两个热馍。地名记不全，人情倒记得清。”',
            '“你要问我走了多久？我也说不准。只记得出门时栽的柳树，如今该有碗口粗了。日子这东西，在山上慢，在脚下快。”'
          ]
        },
        {
          label: '这村子如何',
          lines: [
            '道人朝溪对岸望了一眼：“栖云坞清静。清静不是没人，是人心有秤——谁勤谁懒、谁厚道谁刻薄，不用挂牌子，住上三天就看得出来。”',
            '“石伯那样的村正，难得。话不多，可办事有分寸；他往井边一站，村里人心里就踏实。”',
            '“再往那边，村塾里有读书声。这声音比什么符咒都养人——一个地方肯让孩子念书，就不会坏到哪儿去。”'
          ]
        },
        {
          label: '修行的事',
          lines: [
            '道人摆了摆手：“修行修行，修的是心，不是术。术是手里的家伙，心是拿家伙的人。人若歪了，家伙越趁手，越坏事。”',
            '“常有人问我要练多久、能到什么境界。我说，别把玄关看成一堵墙，它更像脚下的路——有人走得快，有人走得慢，可路没有尽头，快慢也不是上限。”',
            '“真要说个法门，就一句：吃饭时吃饭，睡觉时睡觉。心里那点念头来了，看见它，别跟着它跑。”'
          ]
        }
      ],
      smalltalk: [
        '道人指了指天：“山外有人说，天上有四神域，各有各的规矩。我走了半辈子，也没见着。许是路还不够远，许是它不在天上，在人心里。”',
        '“大道三千，走到头都是自己的路。学别人的法子，是为了有一天能忘了它，走自己的。”',
        '道人从袖里摸出半块干饼，掰了一角递过来：“尝尝？粗粮，嚼久了有甜味。山里的东西，都不急。”',
        '“你身上有溪水的凉气，也有铁器味。刚从桥上过来，在问剑台站过？”'
      ]
    }
  },
  {
    /* 青崖宗弟子（M50）：山门内东侧、柳照野旁（告示牌与东石狮之间，离柳照野约 2.0m、狗路 2.4m、
     * 土路缘 1.65m；2 点小踱步 0.36m）。外门弟子，入门两年，随柳执事下山收帖打杂。
     * 青涩恭谨、崇拜执事与宗门，但会说实话（“我也才入门两年”“执事说名册看心性”）；
     * 3 话头 + 4 句闲话 + 2 句迎客，无任务、无主线、不替执事拿主意。 */
    id: 'dizi',
    name: '青崖宗弟子',
    role: '青崖宗外门弟子 · 随执事出行',
    asset: 'assets/npc_dizi.glb',
    height: 1.72,
    home: { x: -6.35, z: 10.55 },
    yaw: 1.50,
    wander: {
      // 山门内东侧草地（东石狮内侧、告示牌旁）：不踩土路、不挡柳照野/狗路/石狮/告示牌
      points: [
        [-6.35, 10.55],
        [-6.05, 10.35]
      ],
      pause: [8, 14],
      speed: 0.45
    },
    voice: '青崖宗弟子',
    dialogue: {
      first: '山门内东侧立着个青衫少年，腰间别着一块外门木牌，双手交叠在身前，站得笔直。见你走近，他先是一怔，随即端端正正行了一礼：“这位……兄台？我是青崖宗外门弟子，随柳执事下山收帖。执事在那边支案，您若问收徒的事，我、我尽量答。”',
      greet: [
        '那弟子见你回来，忙又拱了拱手：“兄台是还有事要问？执事在那边，我若答得不好，您别见怪。”',
        '那弟子偷偷往柳照野那边看了一眼，压低声音：“执事没让我多嘴。您问，我捡能说的说。”'
      ],
      topics: [
        {
          label: '你是青崖宗的？',
          lines: [
            '那弟子挺了挺胸，又很快放松下来，老实道：“是。青崖宗外门弟子，入门才两年，还在挑水、守山、抄规矩的年纪。这回是头一回跟着执事下山，见笑了。”',
            '“宗门……很大。山门进去，石阶一级一级往上，晨课的时候，满山都是念诀的声音。我刚上山那会儿，连剑都提不稳，是执事把着我的手腕，一遍一遍教。”',
            '“不过我也不瞒您：外门的日子不轻省。天不亮就得起，挑水、扫阶、看药圃，轮着来。熬得住的留下，熬不住的，过两年也就下山了。我……我想留下。”'
          ]
        },
        {
          label: '跟着柳执事做什么',
          lines: [
            '“执事是收徒使，我是跟着打杂的。支案、磨墨、理名册、递茶，收帖的时候在旁记个名，天黑前帮着封册。”',
            '“执事看着冷，话也硬，其实心细。路上有人摔了，他嘴上说‘走路看脚下’，手却先把人扶起来。我敬他，也……有点怕他。”',
            '“执事说，名册上写的不是字，是人。根骨、悟性要写，心性更要写——遇事慌不慌，见利让不让，答应过的话记不记得。我在旁边听着，比在山上抄十遍规矩都管用。”',
            '“收徒的事我知道得不多，也不敢替执事拿主意。您真要问，还是去案前问执事。”'
          ]
        },
        {
          label: '收徒的事你知道吗',
          lines: [
            '“青崖宗收徒，三年一开山门。到了日子，执事下山在村口支案，收帖、记名、看人。听说日子快近了……哦，我不该乱说，您还是问执事。”',
            '“名册看心性。执事说，根骨好的人难找，心性稳的人更难找。有人一上来就问能学什么绝学，执事连笔都不抬；有人话不多，却先问村里收徒要不要缴粮，执事倒把他记下了。”',
            '“我也说实话：宗门不是许愿的地方。收徒不收礼，也不看门第；可上去了，就得守规矩、下苦功。您若真想去，先把‘为什么去’想明白。我头一年没想明白，吃了不少苦头。”'
          ]
        }
      ],
      smalltalk: [
        '那弟子搓了搓手，有点不好意思：“站了一上午，腿有点麻……可执事没歇，我也不敢先坐。”',
        '“兄台您看山门那两盏灯，夜里亮起来可好看了。我头一回从外门值夜回来，远远看见灯，心里就踏实。”',
        '“宗门里饭菜清淡，早晨是粥和咸菜，可我总觉得比家里的香。许是……真是饿了吧。”',
        '那弟子望了一眼柳照野，小声道：“执事说，话要说实在，事要做干净。我记到现在，就是做得还不够好。”'
      ]
    }
  }
];

/* ------------------------------ 名字牌 ------------------------------ */
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function makeNameplateTexture(npc) {
  const W = 560, H = 176;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 底板：墨绿半透明 + 金边
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 30);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(14, 24, 21, 0.82)');
  g.addColorStop(1, 'rgba(7, 13, 11, 0.86)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(217, 184, 120, 0.62)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 姓名
  ctx.font = '600 60px "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", serif';
  ctx.fillStyle = '#f6e8c6';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 8;
  ctx.fillText(npc.name, W / 2, 72);
  // 身份
  ctx.font = '400 30px "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", serif';
  ctx.fillStyle = '#d3c29d';
  ctx.shadowBlur = 5;
  ctx.fillText(npc.role, W / 2, 130);
  // 两侧小饰线
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(217, 184, 120, 0.5)';
  ctx.lineWidth = 2;
  for (const sx of [34, W - 34]) {
    ctx.beginPath();
    ctx.moveTo(sx, 26);
    ctx.lineTo(sx, H - 26);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/* ------------------------------ NPC ------------------------------ */
class Npc {
  constructor(scene, tex, def, world) {
    this.scene = scene;
    this.tex = tex;
    this.def = def;
    this.world = world;
    this.id = def.id;
    this.name = def.name;
    this.role = def.role;
    this.x = def.home.x;
    this.z = def.home.z;
    this.y = groundHeightAt(this.x, this.z);
    this.yaw = def.yaw || 0;
    this.homeYaw = this.yaw;
    this.talking = false;
    this.ready = false;
    this.triangles = 0;
    this.speed = 0;
    this.walkPhase = 0;

    this.group = new THREE.Group();
    this.group.name = 'QY_NPC_' + def.id;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);

    this.model = null;
    this.mixer = null;
    this.clips = {};
    this.actions = {};
    this.current = null;
    this._mode = '';
    this.nameplate = null;

    // 行为
    const w = def.wander;
    this.wander = w ? {
      points: w.points.map(([px, pz]) => ({ x: px, z: pz })),
      idx: 0,
      pause: w.pause || [4, 9],
      speed: w.speed || 1.0,
      waitT: (w.pause ? w.pause[0] : 4) * (0.4 + Math.random() * 0.5)
    } : null;
    this.practice = def.practice ? { ...def.practice, timer: 4 + Math.random() * 6, playing: false } : null;

    // 玩家碰撞（站定时也占位，避免从人身上穿过去）
    this.collider = { type: 'circle', x: this.x, z: this.z, r: 0.36 };
    if (world && world.colliders) world.colliders.push(this.collider);

    this._buildShadow();
  }

  _buildShadow() {
    if (!this.tex || !this.tex.shadow) { this.shadow = null; return; }
    const geo = new THREE.PlaneGeometry(1.45, 0.95);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex.shadow, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.name = 'npc-shadow-' + this.id;
    this.scene.add(m);
    this.shadow = m;
  }

  load() {
    if (!THREE.GLTFLoader) { console.warn('[青崖3D] npc ' + this.id + ': GLTFLoader 未加载'); return; }
    const loader = new THREE.GLTFLoader();
    try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧版 loader 无此方法时忽略 */ }
    loader.load(this.def.asset, (gltf) => {
      try { this._setup(gltf); } catch (e) { console.warn('[青崖3D] npc ' + this.id + ' setup failed', e); }
    }, undefined, (e) => {
      console.warn('[青崖3D] npc ' + this.id + ' load failed', e);
      this._dropCollider();
    });
  }

  _dropCollider() {
    if (!this.collider || !this.world || !this.world.colliders) return;
    const i = this.world.colliders.indexOf(this.collider);
    if (i >= 0) this.world.colliders.splice(i, 1);
    this.collider = null;
  }

  _setup(gltf) {
    this.model = gltf.scene;
    this.model.rotation.y = Math.PI / 2; // Tripo 模型面向 +X、左手在 -Z 侧；转成面向 -Z
    this.model.updateMatrixWorld(true);
    // 按目标身高缩放，并把脚底对齐到 y=0
    const box = new THREE.Box3().setFromObject(this.model);
    const rawH = Math.max(0.2, box.max.y - box.min.y);
    const s = (this.def.height || 1.7) / rawH;
    this.model.scale.setScalar(s);
    this.model.position.y = -box.min.y * s;
    this.group.add(this.model);

    // 材质 & 统计
    this.triangles = 0;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.min(1, (m.roughness == null ? 0.72 : m.roughness) * 0.9 + 0.14);
          m.metalness = Math.min(m.metalness || 0, 0.3);
          m.needsUpdate = true;
        }
      }
      const g = o.geometry;
      if (g) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    this.triangles = Math.round(this.triangles);

    // 动画
    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    for (const c of gltf.animations || []) this.clips[c.name] = c;
    for (const name of Object.keys(this.clips)) {
      const a = this.mixer.clipAction(this.clips[name]);
      a.enabled = true;
      a.setEffectiveWeight(0);
      a.play();
      this.actions[name] = a;
    }
    for (const name of ['turn', 'slash', 'hurt']) {
      if (this.actions[name]) {
        this.actions[name].setLoop(THREE.LoopOnce, 1);
        this.actions[name].clampWhenFinished = true;
      }
    }

    // 名字牌
    try {
      const ntex = makeNameplateTexture(this.def);
      if (ntex) {
        const mat = new THREE.SpriteMaterial({ map: ntex, transparent: true, depthWrite: false, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.name = 'npc-nameplate-' + this.id;
        sp.scale.set(2.05, 0.645, 1);
        sp.position.set(0, (this.def.height || 1.7) + 0.52, 0);
        sp.renderOrder = 6;
        this.group.add(sp);
        this.nameplate = sp;
      }
    } catch (e) { /* 名字牌失败不影响人物 */ }

    this.ready = true;
    // 开场先站定
    this._play('idle', { fade: 0.01 });
    if (this.mixer) this.mixer.update(0);
    this._syncTransform();
    console.info('[青崖3D] NPC 就位', {
      id: this.id, name: this.name, tris: this.triangles,
      clips: Object.keys(this.clips), y: +this.y.toFixed(2)
    });
  }

  _play(name, o = {}) {
    const next = this.actions[name];
    if (!next) {
      // 缺少指定动画时退回 idle
      if (name !== 'idle' && this.actions.idle) return this._play('idle', o);
      return;
    }
    const prev = this.current;
    const fade = o.fade == null ? 0.22 : o.fade;
    next.reset();
    next.time = o.time || 0;
    next.setEffectiveTimeScale(o.scale || 1);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.fadeOut(fade);
      next.fadeIn(fade);
    } else if (!prev) {
      next.fadeIn(0.01);
    }
    this.current = next;
    this._mode = name;
  }

  /* 转向某点（角色正面 = -Z） */
  _facePoint(tx, tz, dt, rate = 6) {
    const dx = tx - this.x, dz = tz - this.z;
    if (Math.hypot(dx, dz) < 1e-4) return;
    const target = Math.atan2(-dx, -dz);
    this.yaw = dampAngle(this.yaw, target, rate, dt);
  }

  _syncTransform() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    if (this.collider) { this.collider.x = this.x; this.collider.z = this.z; }
    if (this.shadow) {
      this.shadow.position.set(this.x, this.y + 0.035, this.z);
      const d = this.shadow.material;
      if (d) d.opacity = 0.62;
    }
  }

  update(dt, time, player) {
    if (!this.ready) return;
    const dxp = player.x - this.x;
    const dzp = player.z - this.z;
    const dPlayer = Math.hypot(dxp, dzp);
    let walking = false;
    let speed = 0;

    const near = dPlayer < 4.6;
    const w = this.wander;

    if (this.talking) {
      // 说话时停下手里的活，面向来人
      this._facePoint(player.x, player.z, dt, 9);
      this._setIdle();
      if (this.practice) this.practice.playing = false;
    } else if (w) {
      if (dPlayer < 2.9) {
        // 有人走近：停步、抬头、面向来人
        this._facePoint(player.x, player.z, dt, 5.5);
        this._setIdle();
        w.waitT = Math.max(w.waitT, 2.2);
      } else {
        // 自己在药圃里忙：走走停停
        const target = w.points[w.idx];
        const dx = target.x - this.x, dz = target.z - this.z;
        const dist = Math.hypot(dx, dz);
        if (w.waitT > 0) {
          w.waitT -= dt;
          this._setIdle();
          // 歇息时偶尔转向药圃/来人方向
          w.idleYawT = (w.idleYawT || 0) + dt;
          if (w.idleYawT > 2.4) {
            w.idleYawT = 0;
            this.idleYaw = this.yaw + (Math.random() - 0.5) * 1.8;
          }
          if (this.idleYaw !== undefined) this.yaw = dampAngle(this.yaw, this.idleYaw, 1.8, dt);
          if (w.waitT <= 0) {
            w.idx = (w.idx + 1 + Math.floor(Math.random() * (w.points.length - 1))) % w.points.length;
            w.idleYaw = undefined;
          }
        } else if (dist < 0.12) {
          w.waitT = w.pause[0] + Math.random() * Math.max(0, w.pause[1] - w.pause[0]);
          w.idleYawT = 0;
          this._setIdle();
        } else {
          const step = Math.min(dist, w.speed * dt);
          this.x += (dx / dist) * step;
          this.z += (dz / dist) * step;
          this._facePoint(target.x, target.z, dt, 5);
          walking = true;
          speed = w.speed;
          this._setWalk(speed);
        }
      }
      this.y = groundHeightAt(this.x, this.z);
    } else {
      // 站桩的人：有人靠近就慢慢转过来看着你；练剑的偶尔挥两式
      if (near) this._facePoint(player.x, player.z, dt, 3.2);
      else this.yaw = dampAngle(this.yaw, this.homeYaw, 1.4, dt);
      if (this.practice && this.actions[this.practice.clip] && !this.practice.playing && dPlayer > 3.6) {
        this.practice.timer -= dt;
        if (this.practice.timer <= 0) {
          this.practice.playing = true;
          this.practice.timer = this.practice.every[0] + Math.random() * Math.max(0, this.practice.every[1] - this.practice.every[0]);
          this._play(this.practice.clip, { fade: 0.08, time: this.practice.start || 0, scale: this.practice.scale || 1.5 });
          // 收招后自己回到 idle
          const act = this.actions[this.practice.clip];
          const dur = (this.practice.dur || 2.2);
          this._practiceUntil = time + dur;
        }
      }
      if (this.practice && this.practice.playing && time >= (this._practiceUntil || 0)) {
        this.practice.playing = false;
        this._play('idle', { fade: 0.35 });
        this.practice.timer = (this.practice.every ? this.practice.every[0] : 14) * (0.7 + Math.random() * 0.6);
      }
      if (!this.practice?.playing) this._setIdleIfNeeded();
    }

    // 更新碰撞占位（站定时在原点）
    if (this.collider) { this.collider.x = this.x; this.collider.z = this.z; }
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;

    // 名字牌：近处清晰，远处淡出；说话/极近时更亮
    if (this.nameplate) {
      const op = clamp(1.18 - (dPlayer - 12) / 8, 0.0, 1.0);
      this.nameplate.material.opacity = dPlayer < 30 ? Math.max(0.0, Math.min(1, op)) : 0;
      this.nameplate.visible = this.nameplate.material.opacity > 0.02;
      const sc = dPlayer < 6 ? 1.0 : 1.0 + clamp((dPlayer - 6) / 30, 0, 0.25);
      this.nameplate.scale.set(2.05 * sc, 0.645 * sc, 1);
    }

    if (this.shadow) {
      this.shadow.position.set(this.x, this.y + 0.035, this.z);
    }
    if (this.mixer) this.mixer.update(Math.min(dt, 0.06));
  }

  _setIdle() {
    if (this._mode !== 'idle') this._play('idle', { fade: 0.28 });
  }

  _setIdleIfNeeded() {
    if (this._mode !== 'idle' && !this.practice?.playing) this._play('idle', { fade: 0.28 });
  }

  _setWalk(speed) {
    const ts = clamp(speed / 1.35, 0.65, 1.4);
    if (this._mode !== 'walk') this._play('walk', { fade: 0.2, scale: ts });
    else if (this.current) this.current.setEffectiveTimeScale(ts);
  }

  dispose() {
    try {
      if (this.mixer) this.mixer.stopAllAction();
      this.scene.remove(this.group);
      if (this.shadow) this.scene.remove(this.shadow);
    } catch (e) { /* ignore */ }
    this._dropCollider();
  }
}

/* ------------------------------ 巡走四足动物（ambient） ------------------------------ */
/* 大黄狗、黄牛、山羊、花猪共用一套巡走逻辑（AmbientQuad）：
 * 只有 walk 一个 clip（Tripo quadruped walk，2.57s）：走路时 timeScale = speed / walkRef；
 * 到点停 rest 秒，把 walk 冻在 0.5s 相位、面向 lookAt，并加一点上下呼吸。
 * 不搭话、不进 list/nearest、不写 world.colliders（玩家可直接穿过）。
 * 路点均已用 world.blockReason(自身半径) 校验；被临时挡住累计 1.1s 自动跳过当前点。
 * 大黄狗沿用原 10 点村路巡走与狗窝歇脚（DOG_DEF / AmbientDog 对外不变）；
 * 黄牛/山羊/花猪用 FARM_DEFS：各 3 点小环线，每个路点都停 3~6s。 */

/* 大黄狗：沿村路 10 点巡走，到狗窝停 2.4~3.8s，面向狗窝。 */
export const DOG_DEF = {
  name: '大黄',
  role: '栖云坞的老狗',
  asset: 'assets/npc_dog.glb',
  height: 0.85,        // 站姿头顶约 0.85m（原始包围盒高 0.94m）
  speed: 1.28,         // m/s
  walkRef: 1.2,        // 步幅参考速度：timescale = speed / walkRef ≈ 1.07
  radius: 0.34,        // 寻路避障半径（与玩家一致；不加碰撞体）
  restIdx: 0,
  rest: [2.4, 3.8],
  lookAt: { x: -10.0, z: 2.2 },  // 歇脚时望向狗窝
  // 狗窝 → 家东侧 → 山门内 → 家东回程口 → 老槐 → 井边路口 → 村塾前 → 茶坊路 → 茶坊前 → 回程路口
  // 注：家东侧 z≈8.0~9.2 是村路被家山墙与告示牌夹窄的一段（放大的家把原路点压进碰撞盒 0.2m），
  // 去/回程改为贴着告示牌西侧绕：(-6.9,7.9)→(-9.7,10.15)→(-7.4,8.3)，最小净空 = 犬半径 0.34 + 0.23m 余量；
  // 茶坊前 (2.45,4.9) 被放大后的茶坊前左角压住 0.21m，外移到 (2.1,4.65)（离茶坊路端 0.25m）。
  route: [
    [-9.0, 2.9], [-6.9, 7.9], [-9.7, 10.15], [-7.4, 8.3], [-5.65, -3.6],
    [-4.55, -0.5], [-0.3, -0.7], [1.0, 3.0], [2.1, 4.65], [-2.3, 0.6]
  ]
};

/* 黄牛 / 山羊 / 花猪：3 点小环线（每个路点都停 3~6s）。
 * 路点均过 world.blockReason(自身半径) 与间距校验（离土路 ≥1.1m、离狗路/鸡/NPC/传送点 ≥1.5m、
 * 不压现有道具碰撞），详见 PROJECT_STATUS.md M45。
 *   speed  : 牛 0.84（0.75~0.9）、羊 1.02（0.95~1.1）、猪 0.72（0.6~0.8）m/s。
 *   walkRef: 步幅参考速度，按体型/腿长给：牛 1.45（步幅最长、步频最慢）、羊 1.30、猪 1.00（短腿小步）；
 *            timescale = speed / walkRef → 牛 0.58、羊 0.78、猪 0.72（狗 1.28/1.2≈1.07 为基准）。
 *   height : 缩放后头顶高（原始 GLB 均 1.0m 长、面向 +X、底 y=0）；牛 1.38 / 羊 0.92 / 猪 0.72。
 *   radius : 寻路避障半径（只用于 moveWithCollision / blockReason，不写 world.colliders）。
 *   lookAt : 停步时望向的方向（稻草人 / 问剑台 / 狗窝）。 */
export const FARM_DEFS = [
  {
    key: 'ox', name: '黄牛', role: '村东南田埂的老黄牛',
    asset: 'assets/npc_ox.glb',
    height: 1.38,
    speed: 0.84, walkRef: 1.45,
    radius: 0.50,
    restIdx: 'all', rest: [3.0, 6.0],
    lookAt: { x: -3.8, z: 13.0 },        // 歇脚时望向稻草人/村口
    shadow: [2.00, 0.95, 0.58], plate: [1.90, 0.60], plateY: 0.42, breath: 0.015,
    // 村东南稻草人东侧空地：绕开 (0.28,14.28) 的小石与 (-2.46,15.67) 的树，离土路 ≥7.9m
    route: [[0.9, 13.3], [2.8, 14.3], [1.6, 16.1]]
  },
  {
    key: 'goat', name: '山羊', role: '问剑台边的山羊',
    asset: 'assets/npc_goat.glb',
    height: 0.92,
    speed: 1.02, walkRef: 1.30,
    radius: 0.38,
    restIdx: 'all', rest: [3.0, 5.8],
    lookAt: { x: -2.86, z: -14.52 },     // 歇脚时望向问剑台
    shadow: [1.05, 0.62, 0.52], plate: [1.55, 0.49], plateY: 0.40, breath: 0.011,
    // 村北问剑台外（台沿外 0.9~1.8m）：绕开北侧 (-3.50,-20.80) 的树，离顾长白 ≥5.3m
    route: [[-2.4, -20.7], [-0.4, -21.2], [1.2, -20.3]]
  },
  {
    key: 'pig', name: '花猪', role: '家东草地的土猪',
    asset: 'assets/npc_pig.glb',
    height: 0.72,
    speed: 0.72, walkRef: 1.00,
    radius: 0.42,
    restIdx: 'all', rest: [3.2, 6.0],
    lookAt: { x: -10.0, z: 2.2 },        // 歇脚时望向狗窝/家
    shadow: [1.30, 0.82, 0.56], plate: [1.45, 0.46], plateY: 0.38, breath: 0.012,
    // 狗窝/家东侧、土路东岸的草地（-8.5~-6.5, 3~5 已让给狗路与村路，故东移到路东空地）：
    // 离路 ≥2.9m、离狗路 ≥1.9m、离母鸡 ≥1.7m、离 test 传送点 ≥1.6m
    route: [[-4.2, 4.4], [-5.5, 6.0], [-4.3, 6.7]]
  }
];

class AmbientQuad {
  constructor(scene, tex, world, def) {
    this.scene = scene;
    this.tex = tex;
    this.world = world;
    this.def = def;
    this.key = def.key || 'dog';
    this.name = def.name;
    this.ready = false;
    this.triangles = 0;
    this.route = def.route.map(([x, z]) => ({ x, z }));
    this.idx = 1;                 // 从起点出发，先走向下一个路点
    this.x = this.route[0].x;
    this.z = this.route[0].z;
    this.y = groundHeightAt(this.x, this.z);
    this.yaw = Math.atan2(-(this.route[1].x - this.x), -(this.route[1].z - this.z));
    this.waitT = 0;
    this.restCount = 0;
    this.skips = 0;
    this.stuckT = 0;
    this.travelled = 0;

    this.group = new THREE.Group();
    this.group.name = 'QY_Ambient' + this.key[0].toUpperCase() + this.key.slice(1);
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);

    this.model = null;
    this.mixer = null;
    this.clips = {};
    this.walkAction = null;
    this.nameplate = null;

    this._buildShadow();
  }

  _buildShadow() {
    if (!this.tex || !this.tex.shadow) { this.shadow = null; return; }
    const [w, d, op] = this.def.shadow || [1.22, 0.72, 0.56];
    const geo = new THREE.PlaneGeometry(w, d);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex.shadow, transparent: true, opacity: op, depthWrite: false, toneMapped: false
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.name = 'ambient-' + this.key + '-shadow';
    this.scene.add(m);
    this.shadow = m;
  }

  load(loader) {
    return new Promise((resolve) => {
      if (!loader) { resolve(false); return; }
      try {
        loader.load(this.def.asset, (gltf) => {
          try { this._setup(gltf); } catch (e) { console.warn('[青崖3D] ' + this.def.name + ' setup failed', e); }
          resolve(this.ready);
        }, undefined, (e) => {
          console.warn('[青崖3D] ' + this.def.name + ' load failed', e && (e.message || e));
          resolve(false);
        });
      } catch (e) {
        console.warn('[青崖3D] ' + this.def.name + ' load failed', e);
        resolve(false);
      }
    });
  }

  _setup(gltf) {
    const model = gltf.scene;
    // 回到原始姿态再量尺寸（同一 GLB 若被复用/克隆过也不会叠变换）
    model.rotation.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.position.set(0, 0, 0);
    model.rotation.y = Math.PI / 2; // Tripo 面向 +X → 本组正面 -Z（与 Npc 一致）
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const rawH = Math.max(0.2, box.max.y - box.min.y);
    const s = this.def.height / rawH;
    model.scale.setScalar(s);
    // 脚底贴地 + 水平居中（以身体中心为旋转轴）
    model.position.set(
      -((box.min.x + box.max.x) / 2) * s,
      -box.min.y * s,
      -((box.min.z + box.max.z) / 2) * s
    );
    this.model = model;
    this.group.add(model);

    this.triangles = 0;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.min(1, (m.roughness == null ? 0.72 : m.roughness) * 0.9 + 0.14);
          m.metalness = Math.min(m.metalness || 0, 0.3);
          m.needsUpdate = true;
        }
      }
      const g = o.geometry;
      if (g) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    this.triangles = Math.round(this.triangles);

    // 只有 walk 一个 clip（没有 idle）：直接循环播放，靠 timeScale 跟步速。
    // 牛/羊/猪的 clip 名是 preset:quadruped:walk（狗已被归一为 walk），按名字含 walk 兜底。
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = {};
    for (const c of gltf.animations || []) this.clips[c.name] = c;
    const clip = this.clips.walk
      || Object.values(this.clips).find((c) => /walk/i.test(c.name || ''))
      || Object.values(this.clips)[0];
    if (clip) {
      const a = this.mixer.clipAction(clip);
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(1);
      a.setEffectiveTimeScale(this._walkScale());
      a.play();
      this.walkAction = a;
    } else {
      console.warn('[青崖3D] ' + this.def.name + ': 未找到 walk 动画（仅位移）');
    }

    // 名字牌（黄牛 / 山羊 / 花猪；大黄沿用「大黄」）
    try {
      const ntex = makeNameplateTexture({ name: this.def.name, role: this.def.role });
      if (ntex) {
        const mat = new THREE.SpriteMaterial({ map: ntex, transparent: true, depthWrite: false, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.name = 'ambient-' + this.key + '-nameplate';
        const [pw, ph] = this.def.plate || [1.55, 0.49];
        sp.scale.set(pw, ph, 1);
        sp.position.set(0, this.def.height + (this.def.plateY == null ? 0.44 : this.def.plateY), 0);
        sp.renderOrder = 6;
        this.group.add(sp);
        this.nameplate = sp;
      }
    } catch (e) { /* 名字牌失败不影响巡走 */ }

    this.ready = true;
    if (this.mixer) this.mixer.update(0);
    this._sync();
    console.info('[青崖3D] ' + this.def.name + '就位', {
      tris: this.triangles, clips: Object.keys(this.clips), h: this.def.height,
      route: this.route.length, speed: this.def.speed, timeScale: +this._walkScale().toFixed(2)
    });
  }

  _walkScale() {
    return clamp(this.def.speed / this.def.walkRef, 0.55, 1.45);
  }

  _faceTo(tx, tz, dt, rate = 6) {
    const dx = tx - this.x, dz = tz - this.z;
    if (Math.hypot(dx, dz) < 1e-4) return;
    this.yaw = wrapYaw(dampAngle(this.yaw, Math.atan2(-dx, -dz), rate, dt));
  }

  _sync() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    if (this.shadow) this.shadow.position.set(this.x, this.y + 0.03, this.z);
  }

  _arrive() {
    const target = this.route[this.idx];
    this.x = target.x;
    this.z = target.z;
    // restIdx 为数字：只在该路点停（狗在狗窝）；为 'all'：每个路点都停（牛/羊/猪）
    const stopHere = this.def.restIdx === 'all' || this.idx === this.def.restIdx;
    if (stopHere) {
      // 到点歇脚：停 rest 秒；walk 冻在 0.5s 相位（update 里加呼吸）
      this.restCount++;
      this.waitT = this.def.rest[0] + Math.random() * Math.max(0, this.def.rest[1] - this.def.rest[0]);
      if (this.walkAction) {
        this.walkAction.time = 0.5;
        this.walkAction.paused = true;
      }
    }
    this.idx = (this.idx + 1) % this.route.length;
    this.stuckT = 0;
    this.y = groundHeightAt(this.x, this.z);
    this._sync();
  }

  update(dt, time, player) {
    if (!this.ready) return;
    const dPlayer = Math.hypot(player.x - this.x, player.z - this.z);
    const breath = this.def.breath == null ? 0.012 : this.def.breath;

    if (this.waitT > 0) {
      // 停步歇脚：面向 lookAt、冻结 walk、轻微呼吸
      this.waitT -= dt;
      if (this.def.lookAt) this._faceTo(this.def.lookAt.x, this.def.lookAt.z, dt, 3.2);
      this.y = groundHeightAt(this.x, this.z);
      this.group.position.set(this.x, this.y + Math.sin(time * 2.1) * breath, this.z);
      this.group.rotation.y = this.yaw;
      if (this.waitT <= 0) {
        this.waitT = 0;
        if (this.walkAction) this.walkAction.paused = false;
        this.stuckT = 0;
      }
    } else {
      const target = this.route[this.idx];
      const dx = target.x - this.x, dz = target.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.2) {
        this._arrive();
      } else {
        const step = Math.min(dist, this.def.speed * dt);
        const ux = dx / dist, uz = dz / dist;
        const ox = this.x, oz = this.z;
        let nx = ox + ux * step, nz = oz + uz * step;
        if (this.world && this.world.moveWithCollision) {
          const res = this.world.moveWithCollision(ox, oz, ux * step, uz * step, this.def.radius);
          nx = res.x; nz = res.z;
        }
        const moved = Math.hypot(nx - ox, nz - oz);
        this.x = nx; this.z = nz;
        this.travelled += moved;
        if (moved < step * 0.4) {
          // 被挡住：累加卡住时间，超过 1.1s 就跳过当前路点（下帧转向下一点）
          this.stuckT += dt;
          if (this.stuckT > 1.1) {
            this.skips++;
            this.stuckT = 0;
            this.idx = (this.idx + 1) % this.route.length;
          }
          this._faceTo(target.x, target.z, dt, 5);
        } else {
          this.stuckT = Math.max(0, this.stuckT - dt * 2);
          this.yaw = wrapYaw(dampAngle(this.yaw, Math.atan2(-(nx - ox), -(nz - oz)), 8, dt));
        }
        if (this.walkAction && this.walkAction.paused) this.walkAction.paused = false;
        this.y = groundHeightAt(this.x, this.z);
        this._sync();
      }
      if (this.waitT > 0) {
        // 刚到达歇脚点：本帧已设好姿态，保留呼吸前的基准位置
        this.group.position.set(this.x, this.y, this.z);
        this.group.rotation.y = this.yaw;
      }
    }

    if (this.nameplate) {
      const op = clamp(1.15 - (dPlayer - 9) / 8, 0, 1);
      this.nameplate.material.opacity = op;
      this.nameplate.visible = op > 0.02;
    }
    if (this.mixer) this.mixer.update(Math.min(dt, 0.06));
  }

  dispose() {
    try {
      if (this.mixer) this.mixer.stopAllAction();
      this.scene.remove(this.group);
      if (this.shadow) this.scene.remove(this.shadow);
    } catch (e) { /* ignore */ }
  }
}

/* 大黄狗：对外仍是原来的 AmbientDog（构造签名、字段、路点、歇脚规则均不变） */
class AmbientDog extends AmbientQuad {
  constructor(scene, tex, world) {
    super(scene, tex, world, DOG_DEF);
  }
}

/* ------------------------------ 鸡（ambient，静态 + 轻啄食） ------------------------------ */
/* 1 公鸡 + 4 母鸡：GLB 来自 Tripo（静态，最长边 1m，正面 +X），按目标高度缩放；
 * 不加载动画、不加碰撞体、不搭话；偶发啄食（绕 Y 微转 + 前倾点头 + 上下小幅点动）。 */
export const CHICKEN_DEFS = [
  // 狗窝旁：公鸡 + 一只母鸡
  { id: 'rooster',      label: '公鸡', file: 'assets/prop_rooster.glb', x: -8.75, z: 1.15, yaw: -2.44, height: 0.44 },
  { id: 'hen-doghouse', label: '母鸡', file: 'assets/prop_hen.glb',     x: -10.6, z: 1.05, yaw: -1.09, height: 0.36 },
  // 家东侧草地（离村路约 1.6m）
  { id: 'hen-home',     label: '母鸡', file: 'assets/prop_hen.glb',     x: -7.05, z: 6.8,  yaw: 2.85,  height: 0.38 },
  // 村塾前空地（离路约 1.8m）
  { id: 'hen-school',   label: '母鸡', file: 'assets/prop_hen.glb',     x: 0.4,   z: 0.25, yaw: 1.11,  height: 0.35 },
  // 茶摊西侧草地（离茶坊路约 1.6m）
  { id: 'hen-tea',      label: '母鸡', file: 'assets/prop_hen.glb',     x: 1.05,  z: 6.2,  yaw: 2.97,  height: 0.40 }
];

class AmbientChicken {
  constructor(scene, world, def) {
    this.scene = scene;
    this.world = world;
    this.def = def;
    this.ready = false;
    this.triangles = 0;
    this.x = def.x;
    this.z = def.z;
    this.baseY = groundHeightAt(this.x, this.z);
    this.y = this.baseY;
    this.yaw = def.yaw || 0;

    this.group = new THREE.Group();
    this.group.name = 'QY_AmbientChicken_' + def.id;
    this.group.position.set(this.x, this.baseY, this.z);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);

    this.model = null;
    // 轻啄食节拍
    this.phase = Math.random() * TAU;
    this.peckT = 0;
    this.peckDur = 0.95;
    this.peckDir = 1;
    this.nextPeck = 2.5 + Math.random() * 6.0;

    this._buildShadow();
  }

  _buildShadow() {
    const tex = this.world && this.world.tex;
    if (!tex || !tex.shadow) { this.shadow = null; return; }
    const geo = new THREE.PlaneGeometry(0.62, 0.46);
    const mat = new THREE.MeshBasicMaterial({
      map: tex.shadow, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    m.name = 'ambient-chicken-shadow-' + this.def.id;
    this.scene.add(m);
    this.shadow = m;
  }

  _setup(gltf) {
    const model = gltf.scene;
    model.rotation.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const rawH = Math.max(0.2, box.max.y - box.min.y);
    const s = this.def.height / rawH;
    model.scale.setScalar(s);
    model.position.set(
      -((box.min.x + box.max.x) / 2) * s,
      -box.min.y * s,
      -((box.min.z + box.max.z) / 2) * s
    );
    this.model = model;
    this.group.add(model);

    this.triangles = 0;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;      // 鸡很小：只留贴地软影，省阴影 pass
      o.receiveShadow = false;
      o.frustumCulled = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshStandardMaterial) {
          m.roughness = Math.min(1, (m.roughness == null ? 0.72 : m.roughness) * 0.9 + 0.14);
          m.metalness = Math.min(m.metalness || 0, 0.3);
          m.needsUpdate = true;
        }
      }
      const g = o.geometry;
      if (g) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    this.triangles = Math.round(this.triangles);
    this.ready = true;
    console.info('[青崖3D] 鸡就位', { id: this.def.id, label: this.def.label, tris: this.triangles, h: this.def.height });
  }

  update(dt, time, player) {
    if (!this.ready) return;
    // 偶发啄食：peck 0→1→0 的钟形包络；其余时间缓慢转头张望
    let peck = 0;
    if (this.peckT > 0) {
      this.peckT = Math.max(0, this.peckT - dt);
      const u = 1 - this.peckT / this.peckDur;
      peck = Math.sin(Math.PI * clamp(u, 0, 1));
      if (this.peckT <= 0) this.nextPeck = 4.5 + Math.random() * 7.0;
    } else {
      this.nextPeck -= dt;
      if (this.nextPeck <= 0) {
        this.peckT = this.peckDur;
        this.peckDir = Math.random() < 0.5 ? -1 : 1;
      }
    }
    const dPlayer = Math.hypot(player.x - this.x, player.z - this.z);
    // 玩家贴近时收敛动作幅度，免得啄到脚边
    const amp = dPlayer < 1.2 ? 0.35 : 1;
    const sway = Math.sin(time * 0.65 + this.phase) * 0.055;
    const turn = peck * 0.14 * this.peckDir * amp;
    this.group.rotation.y = this.yaw + sway + turn;
    this.group.rotation.z = -peck * 0.24 * amp;      // 前倾点头（正面 +X → 绕 Z 低头）
    this.group.position.y = this.baseY - peck * 0.028 * amp;
    if (this.shadow) this.shadow.position.set(this.x, this.baseY + 0.025, this.z);
  }

  dispose() {
    try {
      this.scene.remove(this.group);
      if (this.shadow) this.scene.remove(this.shadow);
    } catch (e) { /* ignore */ }
  }
}

/* ------------------------------ 管理器 ------------------------------ */
export class NpcManager {
  constructor(scene, tex, world) {
    this.scene = scene;
    this.tex = tex;
    this.world = world;
    this.list = NPC_DEFS.map((def) => new Npc(scene, tex, def, world));
    this.byId = {};
    for (const n of this.list) this.byId[n.id] = n;
    // ambient 动物：与 NPC 同一生命周期，但不进 list / nearest、不写 world.colliders
    this.dog = new AmbientDog(scene, tex, world);
    this.animals = FARM_DEFS.map((def) => new AmbientQuad(scene, tex, world, def)); // 黄牛/山羊/花猪
    this.chickens = CHICKEN_DEFS.map((def) => new AmbientChicken(scene, world, def));
    this._ambientPromise = null;
  }

  _makeLoader() {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) return null;
    const loader = new THREE.GLTFLoader();
    try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧版 loader 忽略 */ }
    return loader;
  }

  load() {
    for (const n of this.list) n.load();
    this.loadAmbient();
  }

  /** 加载大黄、黄牛/山羊/花猪与 5 只鸡；可注入 loader（Node 自检用）。返回 summary Promise。 */
  loadAmbient(loader) {
    if (this._ambientPromise) return this._ambientPromise;
    const L = loader || this._makeLoader();
    if (!L) {
      // 没 GLTFLoader（如 Node 冒烟未注入）：不缓存，允许之后注入 loader 重试
      console.warn('[青崖3D] ambient: GLTFLoader 未加载，跳过 大黄、' + this.animals.length + ' 只家畜与 ' + this.chickens.length + ' 只鸡');
      return Promise.resolve(this.ambientSummary());
    }
    const jobs = [this.dog.load(L)];
    for (const a of this.animals) jobs.push(a.load(L));
    const files = [];
    for (const c of this.chickens) if (!files.includes(c.def.file)) files.push(c.def.file);
    for (const file of files) {
      jobs.push(new Promise((resolve) => {
        L.load(file, (gltf) => {
          let first = true;
          for (const c of this.chickens) {
            if (c.def.file !== file) continue;
            try {
              c._setup(first ? gltf : { scene: gltf.scene.clone(true), animations: [] });
              first = false;
            } catch (e) {
              console.warn('[青崖3D] 鸡 ' + c.def.id + ' setup failed', e);
            }
          }
          resolve();
        }, undefined, (e) => {
          console.warn('[青崖3D] 鸡模型加载失败 (' + file + ')', e && (e.message || e));
          resolve();
        });
      }));
    }
    this._ambientPromise = Promise.all(jobs).then(() => {
      const sum = this.ambientSummary();
      console.info('[青崖3D] ambient ready', sum);
      return sum;
    });
    return this._ambientPromise;
  }

  update(dt, time, player) {
    for (const n of this.list) n.update(dt, time, player);
    this.dog.update(dt, time, player);
    for (const a of this.animals) a.update(dt, time, player);
    for (const c of this.chickens) c.update(dt, time, player);
  }

  /** 最近的可搭话之人（未加载完成的不算；动物不在 list 里，永不返回） */
  nearest(x, z, r = 2.55) {
    let best = null, bestD = r;
    for (const n of this.list) {
      if (!n.ready) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  /** 动物状态摘要（调试/自检） */
  ambientSummary() {
    const farm = this.animals.map((a) => ({
      key: a.def.key, label: a.def.name, ready: a.ready,
      x: +a.x.toFixed(2), z: +a.z.toFixed(2), yaw: +a.yaw.toFixed(2),
      tris: a.triangles, speed: a.def.speed,
      travelled: +a.travelled.toFixed(2), restCount: a.restCount,
      skips: a.skips, waiting: a.waitT > 0
    }));
    return {
      enabled: true,
      dog: {
        ready: this.dog.ready, x: +this.dog.x.toFixed(2), z: +this.dog.z.toFixed(2),
        yaw: +this.dog.yaw.toFixed(2), tris: this.dog.triangles,
        travelled: +this.dog.travelled.toFixed(2), restCount: this.dog.restCount,
        skips: this.dog.skips, waiting: this.dog.waitT > 0
      },
      animals: farm,
      chickens: this.chickens.map((c) => ({
        id: c.def.id, label: c.def.label, ready: c.ready,
        x: c.x, z: c.z, tris: c.triangles
      })),
      loaded: (this.dog.ready ? 1 : 0) + farm.filter((a) => a.ready).length + this.chickens.filter((c) => c.ready).length,
      total: 1 + this.animals.length + this.chickens.length
    };
  }

  get loaded() { return this.list.filter((n) => n.ready).length; }
}

/** 供 main.js 读取对话内容 */
export function dialogueOf(npc) {
  return (npc && npc.def && npc.def.dialogue) || null;
}
