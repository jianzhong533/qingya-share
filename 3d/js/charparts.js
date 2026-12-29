/* ============================================================
 * 青崖问道 · 3D —— NPC 通用分件装配（W3，2026-12-28）
 *
 * 一套通用运行时：身体件（rigged：mixamo 65 骨 + idle/walk/turn）继续走 Npc/AnimationMixer；
 * 头 / 发 / 配饰（静态 GLB，无骨无动画）按 align 数据挂到 `mixamorigHead` / `mixamorigSpine` /
 * `mixamorigHips` 等骨：本地矩阵 = `inv(R_bind) · T_rest_raw`（与 js/heroparts.js 同一方法；
 * R_bind = inv(身体件 matrixWorld) · 骨 matrixWorld（rest 姿态）），因此静态件不随动画变形、
 * 但随骨刚性运动（转头/点头/身体起伏/转向全部跟随）。
 *
 * 输入形态（task-19 约定）：
 *   { body: {file,bone:'(self)',tris},
 *     head: {file,bone,offset:[x,y,z],rot:[rx,ry,rz],scale},
 *     hair: {file,bone,offset,rot,scale},
 *     acc: [{name,file,bone,offset,rot,scale}],
 *     align: {key,bodyK,targetHeightM,...,parts} }
 *   由 `specFor(key)` 从内嵌 `ALIGN[key]` 生成；`planAssembly(spec)` 做纯数据校验；
 *   `partRawMatrix(entry, bodyK)` = T(offsetM/bodyK) · Ry(rotY)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK)
 *   （raw = 身体件模型空间：+X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米）。
 *
 * 对齐数据：内嵌 `ALIGN`（8 人，由 `art/parts_pipeline/align/<key>.json` 生成，脚本
 * `art/parts_pipeline/scripts/sync_charparts_align.py` 同步；离线对位/预览见 `scripts/npc_align.py`、
 * `previews/npc_<key>_{front,side,back,close}.png`；文档 `art/parts_pipeline/NPC_ASSEMBLY.md`）。
 *   leizhenshan / xiaoman / zhouzhanggui / axiu / shendafu / azhi / hesan / shitou
 *   其余旧 14 人不在 ALIGN → 自动走整身 `assets/npc_<key>.glb`（不改 NPC_DEFS 名单）。
 *
 * 开关与回退：
 *   - 默认启用分件；`?npcparts=0` → 整身 `assets/npc_<key>.glb` 回退（不下载任何分件）。
 *   - 任何件缺失/加载失败/超时/挂骨异常 → 静默回退整身（warn，不 throw、不 fatal）；整身也没有时
 *     保持 Npc 原有行为（load failed → 丢碰撞占位，不影响其它 NPC/主循环）。
 *   - `?npc=0`（main.js 不建 NPC）/ 低模 / 无 THREE.GLTFLoader：本模块不参与，安全。
 *   - `?npcpartsBase=assets/npc_parts_missing/` 可改分件根路径（探针/调试缺件回退用）。
 *   - 8 人资源：`assets/npc_parts/<key>/{body,head,hair,acc_*}.glb`（4K 源；见 NPC_ASSEMBLY.md 的 LOD 建议）。
 * ============================================================ */

import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

const DEG = Math.PI / 180;

export const CHARPARTS = {
  enabled: true,
  base: 'assets/npc_parts/',
  /** 分件文件名：body/head/hair + align 里 acc_* 同名 */
  files: { body: 'body.glb', head: 'head.glb', hair: 'hair.glb' },
  /** 等 THREE.GLTFLoader 就绪的最长时间（Node 桩/慢启动） */
  loaderWaitMs: 2500,
  /** 单角色分件总加载超时（失败即回退整身） */
  loadTimeoutMs: 30000
};

/* ============================================================
 * ALIGN（8 人；由 align/<key>.json 生成；勿手改，改脚本/离线参数后重跑同步）
 * 字段：parts.<name> = { file, bone, posM:[x,y,z] 模型原点在角色空间(米), rotDeg:[rx,ry,rz],
 *                        scaleM 模型单位→米, tris, ... }；bodyK = 身体件 raw→米；1 raw = bodyK 米。
 * ============================================================ */
// <ALIGN:BEGIN>
export const ALIGN = {
 "leizhenshan": {
  "key": "leizhenshan",
  "name": "雷震山",
  "targetHeightM": 1.86,
  "bodyK": 1.59,
  "bodyKTask": 1.86,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/leizhenshan/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.59,
    "tris": 51820,
    "sourceK": 1.59,
    "bboxM": {
     "min": [
      -0.198,
      0.0,
      -0.4029
     ],
     "max": [
      0.198,
      1.5596,
      0.4029
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/leizhenshan/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.0001,
     1.50963,
     -2e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.326198,
    "tris": 50740,
    "targetHeightM": 0.32,
    "bboxM": {
     "min": [
      -0.1067,
      1.5096,
      -0.0929
     ],
     "max": [
      0.1067,
      1.8296,
      0.0929
     ]
    },
    "sourceK": 0.326198,
    "note": "底对齐 body 颈桩顶 1.560m − 颈重叠 0.05m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/leizhenshan/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -5e-05,
     1.55,
     3e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.316069,
    "tris": 38508,
    "clip": null,
    "targetHeightM": 0.31,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.103,
      1.55,
      -0.1016
     ],
     "max": [
      0.103,
      1.86,
      0.1016
     ]
    },
    "sourceK": 0.316069,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   },
   "acc_saber": {
    "part": "acc_saber",
    "file": "assets/npc_parts/leizhenshan/acc_saber.glb",
    "bone": "Hips",
    "kind": "static",
    "posM": [
     -0.07824,
     0.16989,
     -0.1824
    ],
    "rotDeg": [
     -4,
     0,
     -9
    ],
    "scaleM": 0.866463,
    "tris": 9748,
    "lengthM": 0.85,
    "bboxM": {
     "min": [
      -0.0571,
      0.0871,
      0.17
     ],
     "max": [
      0.0871,
      1.0087,
      -0.1018
     ]
    },
    "sourceK": 0.866463,
    "note": "左腰（-Z）挂刀；刀柄前上、刀尖向后下；离腰带/短披留 2–3cm"
   },
   "acc_flag": {
    "part": "acc_flag",
    "file": "assets/npc_parts/leizhenshan/acc_flag.glb",
    "bone": "Spine",
    "kind": "static",
    "posM": [
     -0.13343,
     0.60092,
     0.05134
    ],
    "rotDeg": [
     -16,
     0,
     12
    ],
    "scaleM": 1.0699,
    "tris": 11796,
    "lengthM": 1.05,
    "bboxM": {
     "min": [
      -0.3599,
      -0.1101,
      0.6
     ],
     "max": [
      -0.1101,
      1.5919,
      0.0785
     ]
    },
    "sourceK": 1.0699,
    "note": "背后（-X）斜出；上端偏角色左肩后（高出左肩可见）；绕 Z 后倾、绕 X 向左肩倾"
   }
  },
  "assembled": {
   "heightM": 1.86,
   "deltaCm": 0.0,
   "bodyTopM": 1.5596,
   "headBottomM": 1.5096,
   "headTopM": 1.8296,
   "hairTopM": 1.86,
   "totalTris": 162612,
   "bodyTris": 51820,
   "headTris": 50740,
   "hairTris": 38508
  }
 },
 "xiaoman": {
  "key": "xiaoman",
  "name": "小满",
  "targetHeightM": 1.68,
  "bodyK": 1.473,
  "bodyKTask": 1.68,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/xiaoman/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.473,
    "tris": 46880,
    "sourceK": 1.473,
    "bboxM": {
     "min": [
      -0.1307,
      0.0,
      -0.3189
     ],
     "max": [
      0.1307,
      1.4446,
      0.3189
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/xiaoman/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.0,
     1.40457,
     -4e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.253833,
    "tris": 47850,
    "targetHeightM": 0.25,
    "bboxM": {
     "min": [
      -0.082,
      1.4046,
      -0.0702
     ],
     "max": [
      0.082,
      1.6546,
      0.0702
     ]
    },
    "sourceK": 0.253833,
    "note": "底对齐 body 颈桩顶 1.445m − 颈重叠 0.04m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/xiaoman/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -8e-05,
     1.43,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.255545,
    "tris": 38464,
    "clip": null,
    "targetHeightM": 0.25,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.1108,
      1.43,
      -0.0954
     ],
     "max": [
      0.1108,
      1.68,
      0.0954
     ]
    },
    "sourceK": 0.255545,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   },
   "acc_flag": {
    "part": "acc_flag",
    "file": "assets/npc_parts/xiaoman/acc_flag.glb",
    "bone": "Spine",
    "kind": "static",
    "posM": [
     -0.11968,
     0.70296,
     0.05665
    ],
    "rotDeg": [
     -14,
     0,
     13
    ],
    "scaleM": 0.733795,
    "tris": 9726,
    "lengthM": 0.72,
    "bboxM": {
     "min": [
      -0.3048,
      -0.0952,
      0.7
     ],
     "max": [
      -0.0952,
      1.3832,
      0.0504
     ]
    },
    "sourceK": 0.733795,
    "note": "背后（-X）小卷旗；上端偏左肩后（略微露出左肩）"
   },
   "acc_bell": {
    "part": "acc_bell",
    "file": "assets/npc_parts/xiaoman/acc_bell.glb",
    "bone": "Hips",
    "kind": "static",
    "posM": [
     0.02499,
     0.86,
     -0.16509
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.10711,
    "tris": 8794,
    "lengthM": 0.105,
    "bboxM": {
     "min": [
      -0.0041,
      0.0541,
      0.86
     ],
     "max": [
      0.0541,
      0.965,
      -0.135
     ]
    },
    "sourceK": 0.10711,
    "note": "左腰腰带下缘挂铃；铃环（模型顶）贴腰带"
   }
  },
  "assembled": {
   "heightM": 1.68,
   "deltaCm": 0.0,
   "bodyTopM": 1.4446,
   "headBottomM": 1.4046,
   "headTopM": 1.6546,
   "hairTopM": 1.68,
   "totalTris": 151714,
   "bodyTris": 46880,
   "headTris": 47850,
   "hairTris": 38464
  }
 },
 "zhouzhanggui": {
  "key": "zhouzhanggui",
  "name": "周掌柜",
  "targetHeightM": 1.7,
  "bodyK": 1.473,
  "bodyKTask": 1.7,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/zhouzhanggui/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.473,
    "tris": 49164,
    "sourceK": 1.473,
    "bboxM": {
     "min": [
      -0.1981,
      0.0,
      -0.3756
     ],
     "max": [
      0.1981,
      1.4446,
      0.3756
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/zhouzhanggui/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.01997,
     1.40457,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.275679,
    "tris": 47206,
    "targetHeightM": 0.27,
    "bboxM": {
     "min": [
      -0.0821,
      1.4046,
      -0.0915
     ],
     "max": [
      0.1221,
      1.6746,
      0.0915
     ]
    },
    "sourceK": 0.275679,
    "note": "底对齐 body 颈桩顶 1.445m − 颈重叠 0.04m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/zhouzhanggui/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.01999,
     1.43,
     -3e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.274949,
    "tris": 35066,
    "clip": null,
    "targetHeightM": 0.27,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.0786,
      1.43,
      -0.1047
     ],
     "max": [
      0.1186,
      1.7,
      0.1047
     ]
    },
    "sourceK": 0.274949,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   }
  },
  "assembled": {
   "heightM": 1.7,
   "deltaCm": 0.0,
   "bodyTopM": 1.4446,
   "headBottomM": 1.4046,
   "headTopM": 1.6746,
   "hairTopM": 1.7,
   "totalTris": 131436,
   "bodyTris": 49164,
   "headTris": 47206,
   "hairTris": 35066
  }
 },
 "axiu": {
  "key": "axiu",
  "name": "阿绣",
  "targetHeightM": 1.62,
  "bodyK": 1.402,
  "bodyKTask": 1.62,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/axiu/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.402,
    "tris": 47260,
    "sourceK": 1.402,
    "bboxM": {
     "min": [
      -0.1987,
      0.0,
      -0.2975
     ],
     "max": [
      0.1987,
      1.3751,
      0.2975
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/axiu/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -5e-05,
     1.33508,
     -3e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.264874,
    "tris": 49484,
    "targetHeightM": 0.26,
    "bboxM": {
     "min": [
      -0.0867,
      1.3351,
      -0.0731
     ],
     "max": [
      0.0867,
      1.5951,
      0.0731
     ]
    },
    "sourceK": 0.264874,
    "note": "底对齐 body 颈桩顶 1.375m − 颈重叠 0.04m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/axiu/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -5e-05,
     1.36,
     0.00028
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.265903,
    "tris": 39442,
    "targetHeightM": 0.26,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.0549,
      1.36,
      -0.0725
     ],
     "max": [
      0.0549,
      1.62,
      0.0725
     ]
    },
    "sourceK": 0.265903,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   }
  },
  "assembled": {
   "heightM": 1.62,
   "deltaCm": 0.0,
   "bodyTopM": 1.3751,
   "headBottomM": 1.3351,
   "headTopM": 1.5951,
   "hairTopM": 1.62,
   "totalTris": 136186,
   "bodyTris": 47260,
   "headTris": 49484,
   "hairTris": 39442
  }
 },
 "shendafu": {
  "key": "shendafu",
  "name": "沈大夫",
  "targetHeightM": 1.72,
  "bodyK": 1.483,
  "bodyKTask": 1.72,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/shendafu/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.483,
    "tris": 48200,
    "sourceK": 1.483,
    "bboxM": {
     "min": [
      -0.1486,
      0.0,
      -0.3633
     ],
     "max": [
      0.1486,
      1.455,
      0.3633
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/shendafu/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.02989,
     1.39497,
     -4e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.28519,
    "tris": 46322,
    "targetHeightM": 0.28,
    "bboxM": {
     "min": [
      -0.0611,
      1.395,
      -0.0768
     ],
     "max": [
      0.1211,
      1.675,
      0.0768
     ]
    },
    "sourceK": 0.28519,
    "note": "底对齐 body 颈桩顶 1.455m − 颈重叠 0.06m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/shendafu/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.0299,
     1.44,
     7e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.285889,
    "tris": 40182,
    "clip": null,
    "targetHeightM": 0.28,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.0784,
      1.44,
      -0.0959
     ],
     "max": [
      0.1384,
      1.72,
      0.0959
     ]
    },
    "sourceK": 0.285889,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   }
  },
  "assembled": {
   "heightM": 1.72,
   "deltaCm": 0.0,
   "bodyTopM": 1.455,
   "headBottomM": 1.395,
   "headTopM": 1.675,
   "hairTopM": 1.72,
   "totalTris": 134704,
   "bodyTris": 48200,
   "headTris": 46322,
   "hairTris": 40182
  }
 },
 "azhi": {
  "key": "azhi",
  "name": "阿芷",
  "targetHeightM": 1.58,
  "bodyK": 1.371,
  "bodyKTask": 1.58,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/azhi/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.371,
    "tris": 46890,
    "sourceK": 1.371,
    "bboxM": {
     "min": [
      -0.1987,
      0.0,
      -0.3178
     ],
     "max": [
      0.1987,
      1.345,
      0.3178
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/azhi/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.02997,
     1.27995,
     4e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.254816,
    "tris": 45814,
    "targetHeightM": 0.25,
    "bboxM": {
     "min": [
      -0.0589,
      1.28,
      -0.0764
     ],
     "max": [
      0.1189,
      1.53,
      0.0764
     ]
    },
    "sourceK": 0.254816,
    "note": "底对齐 body 颈桩顶 1.345m − 颈重叠 0.07m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/azhi/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     0.03,
     1.33,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.254686,
    "tris": 40100,
    "clip": null,
    "targetHeightM": 0.25,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.0487,
      1.33,
      -0.1051
     ],
     "max": [
      0.1087,
      1.58,
      0.1051
     ]
    },
    "sourceK": 0.254686,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   }
  },
  "assembled": {
   "heightM": 1.58,
   "deltaCm": 0.0,
   "bodyTopM": 1.345,
   "headBottomM": 1.28,
   "headTopM": 1.53,
   "hairTopM": 1.58,
   "totalTris": 132804,
   "bodyTris": 46890,
   "headTris": 45814,
   "hairTris": 40100
  }
 },
 "hesan": {
  "key": "hesan",
  "name": "何三",
  "targetHeightM": 1.66,
  "bodyK": 1.433,
  "bodyKTask": 1.66,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/hesan/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.433,
    "tris": 45686,
    "sourceK": 1.433,
    "bboxM": {
     "min": [
      -0.131,
      0.0,
      -0.3216
     ],
     "max": [
      0.131,
      1.4052,
      0.3216
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/hesan/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -7e-05,
     1.3652,
     -8e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.275201,
    "tris": 45586,
    "targetHeightM": 0.27,
    "bboxM": {
     "min": [
      -0.0918,
      1.3652,
      -0.0806
     ],
     "max": [
      0.0918,
      1.6352,
      0.0806
     ]
    },
    "sourceK": 0.275201,
    "note": "底对齐 body 颈桩顶 1.405m − 颈重叠 0.04m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/hesan/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -0.00028,
     1.30583,
     7e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.509326,
    "tris": 31852,
    "clip": {
     "yMin": 0.2
    },
    "targetHeightM": 0.2603,
    "targetBrimM": 0.5,
    "bboxM": {
     "min": [
      -0.2306,
      1.3997,
      -0.25
     ],
     "max": [
      0.2306,
      1.66,
      0.25
     ]
    },
    "sourceK": 0.509326,
    "note": "何三：按斗笠檐宽 0.50m 定标（勿按高度）"
   }
  },
  "assembled": {
   "heightM": 1.66,
   "deltaCm": 0.0,
   "bodyTopM": 1.4052,
   "headBottomM": 1.3652,
   "headTopM": 1.6352,
   "hairTopM": 1.66,
   "totalTris": 123124,
   "bodyTris": 45686,
   "headTris": 45586,
   "hairTris": 31852
  }
 },
 "shitou": {
  "key": "shitou",
  "name": "石头",
  "targetHeightM": 1.85,
  "bodyK": 1.595,
  "bodyKTask": 1.85,
  "kSource": "audit.assembly_check.body_scale_calibrated_k（以总高为准；非任务 k）",
  "units": "body raw +X 前 / +Y 上 / +Z 角色右 / -Z 角色左；1 raw = bodyK 米",
  "formula": "p_raw(part) = T(posM/bodyK) · Ry(yaw)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model",
  "source": "W3 offline align（scripts/npc_align.py + _offline/<key>_*.json）；离线软光栅复核 previews/npc_<key>_*.png",
  "parts": {
   "body": {
    "part": "body",
    "file": "assets/npc_parts/shitou/body.glb",
    "bone": "(self)",
    "kind": "body",
    "posM": [
     0.0,
     0.0,
     0.0
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 1.595,
    "tris": 48718,
    "sourceK": 1.595,
    "bboxM": {
     "min": [
      -0.1555,
      0.0,
      -0.3871
     ],
     "max": [
      0.1555,
      1.5647,
      0.3871
     ]
    },
    "note": "rigged：mixamo 65 骨 + idle/walk/turn；模型 raw 1 单位 = bodyK 米；脚底 y=0"
   },
   "head": {
    "part": "head",
    "file": "assets/npc_parts/shitou/head.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     -2e-05,
     1.52469,
     3e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.305468,
    "tris": 45444,
    "targetHeightM": 0.3,
    "bboxM": {
     "min": [
      -0.1036,
      1.5247,
      -0.0931
     ],
     "max": [
      0.1036,
      1.8247,
      0.0931
     ]
    },
    "sourceK": 0.305468,
    "note": "底对齐 body 颈桩顶 1.565m − 颈重叠 0.04m；挂 mixamorigHead；不随动画变形、随骨刚性运动"
   },
   "hair": {
    "part": "hair",
    "file": "assets/npc_parts/shitou/hair.glb",
    "bone": "mixamorigHead",
    "kind": "static",
    "posM": [
     1e-05,
     1.59,
     -1e-05
    ],
    "rotDeg": [
     0,
     0,
     0
    ],
    "scaleM": 0.264874,
    "tris": 36558,
    "targetHeightM": 0.26,
    "targetBrimM": null,
    "bboxM": {
     "min": [
      -0.1088,
      1.59,
      -0.0952
     ],
     "max": [
      0.1088,
      1.85,
      0.0952
     ]
    },
    "sourceK": 0.264874,
    "note": "顶对齐目标总高，发际线/帽沿覆盖头件；挂 mixamorigHead"
   }
  },
  "assembled": {
   "heightM": 1.85,
   "deltaCm": 0.0,
   "bodyTopM": 1.5647,
   "headBottomM": 1.5247,
   "headTopM": 1.8247,
   "hairTopM": 1.85,
   "totalTris": 130720,
   "bodyTris": 48718,
   "headTris": 45444,
   "hairTris": 36558
  }
 }
};
// <ALIGN:END>

/* ------------------------------ URL 参数 ------------------------------ */
export function parsePartsParams(search) {
  const qs = new URLSearchParams(search == null ? '' : String(search));
  const raw = qs.get('npcparts');
  // 手机/精简模式自动回退整身（省 141MB 4K 分件加载，避免手机浏览器卡崩）；?npcparts=1 可强制分件
  let autoOff = false;
  if (raw !== '0' && raw !== '1') {
    if (qs.get('lite') === '1') autoOff = true;
    else {
      try {
        if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) autoOff = true;
        else if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) autoOff = true;
      } catch (_) { /* ignore */ }
    }
  }
  const enabled = CHARPARTS.enabled && raw !== '0' && !autoOff;
  let base = qs.get('npcpartsBase') || CHARPARTS.base;
  if (!/\/$/.test(base)) base += '/';
  const fromUrl = {};
  for (const k of ['npcparts', 'npcpartsBase']) if (qs.has(k)) fromUrl[k] = qs.get(k);
  return { enabled, base, mode: enabled ? 'parts' : 'wholebody', fromUrl };
}

/** 当前 URL 是否启用分件（`?npcparts=0` → false） */
export function partsEnabled(search) {
  return parsePartsParams(search == null ? ((globalThis.location && globalThis.location.search) || '') : search).enabled;
}

/** 该角色是否有 align（8 人）；没有 → 走整身 */
export function hasParts(key) {
  return !!(key && ALIGN[key]);
}

export function alignFor(key) {
  return (key && ALIGN[key]) || null;
}

export function fileFor(key, part, base) {
  const b = base || CHARPARTS.base;
  return (b.endsWith('/') ? b : b + '/') + key + '/' + part + '.glb';
}

/* ------------------------------ 装配规格（输入形态） ------------------------------ */
/**
 * 把 align 数据摊成 task 约定的装配输入：
 *   { body:{file,bone,tris}, head:{file,bone,offset,rot,scale}, hair:{...},
 *     acc:[{name,file,bone,offset,rot,scale}], align }
 * acc 顺序 = align.parts 里的 acc_* 顺序（head, hair, body, acc_*）。
 */
export function specFor(key, opts = {}) {
  const align = opts.align || ALIGN[key];
  if (!align) return null;
  const base = opts.base || ((globalThis.location && globalThis.location.search) ? parsePartsParams(globalThis.location.search).base : CHARPARTS.base);
  const P = align.parts || {};
  const b = base.endsWith('/') ? base : base + '/';
  const mk = (name, p) => ({
    name,
    file: `${b}${key}/${name}.glb`,
    bone: p.bone,
    offset: (p.posM || [0, 0, 0]).slice(),
    rot: (p.rotDeg || [0, 0, 0]).slice(),
    scale: p.scaleM,
    tris: p.tris || 0,
    clip: p.clip || null
  });
  const acc = Object.keys(P).filter((n) => n.startsWith('acc_')).map((n) => mk(n, P[n]));
  return {
    key,
    align,
    base,
    body: { name: 'body', file: `${b}${key}/body.glb`, bone: '(self)', offset: [0, 0, 0], rot: [0, 0, 0], scale: align.bodyK, tris: (P.body && P.body.tris) || 0 },
    head: mk('head', P.head || {}),
    hair: mk('hair', P.hair || {}),
    acc
  };
}

/** 纯数据校验：返回 {ok, entries:[{name,file,bone,offset,rot,scale}], problems:[]}（不依赖 THREE，Node 可直接测） */
export function planAssembly(spec) {
  const problems = [];
  const entries = [];
  if (!spec) return { ok: false, entries, problems: ['empty spec'] };
  const add = (e, kind) => {
    if (!e) { problems.push(kind + ': missing'); return; }
    if (!e.file) problems.push(kind + ': no file');
    if (!e.bone) problems.push(kind + ': no bone');
    const off = e.offset || e.posM;
    if (!Array.isArray(off) || off.length !== 3 || off.some((v) => !Number.isFinite(v))) problems.push(kind + ': bad offset');
    const rot = e.rot || e.rotDeg || [0, 0, 0];
    if (!Array.isArray(rot) || rot.length !== 3 || rot.some((v) => !Number.isFinite(v))) problems.push(kind + ': bad rot');
    const sc = e.scale != null ? e.scale : e.scaleM;
    if (!Number.isFinite(sc) || sc <= 0) problems.push(kind + ': bad scale');
    entries.push({ name: e.name || kind, kind, file: e.file, bone: e.bone, offset: off, rot, scale: sc, tris: e.tris || 0, clip: e.clip || null });
  };
  add(spec.body, 'body');
  add(spec.head, 'head');
  add(spec.hair, 'hair');
  for (const a of spec.acc || []) add(a, a.name || 'acc');
  return { ok: problems.length === 0, entries, problems };
}

/* ------------------------------ 矩阵 ------------------------------ */
/**
 * 部件 raw 变换：p_raw = T(offsetM/bodyK) · Ry(rotY)·Rx(rotX)·Rz(rotZ) · S(scaleM/bodyK) · p_model
 * 与 art/parts_pipeline/scripts/npc_align.py 的 mat_euler / render 完全一致。
 */
export function partRawMatrix(entry, bodyK) {
  const THREE = globalThis.THREE;
  const off = entry.offset || entry.posM || [0, 0, 0];
  const rot = entry.rot || entry.rotDeg || [0, 0, 0];
  const sc = entry.scale != null ? entry.scale : entry.scaleM;
  const raw = sc / bodyK;
  const qY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot[1] * DEG);
  const qX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rot[0] * DEG);
  const qZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot[2] * DEG);
  const q = qY.multiply(qX).multiply(qZ);
  return new THREE.Matrix4()
    .makeTranslation(off[0] / bodyK, off[1] / bodyK, off[2] / bodyK)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
    .multiply(new THREE.Matrix4().makeScale(raw, raw, raw));
}

const shortBone = (name) => String(name || '').replace(/^mixamorig:?/, '');

function makeLoader() {
  const THREE = globalThis.THREE;
  if (!THREE || !THREE.GLTFLoader) return null;
  const loader = new THREE.GLTFLoader();
  try { loader.setMeshoptDecoder(MeshoptDecoder); } catch (e) { /* 旧 loader 忽略 */ }
  return loader;
}

function loadOne(loader, file) {
  return new Promise((res, rej) => {
    try {
      loader.load(file, (gltf) => res(gltf), undefined, (e) => rej(e || new Error(file + ' load error')));
    } catch (e) { rej(e); }
  });
}

/** 与 Npc 对整身模型一致的材质/阴影/视锥设置 */
function preparePartScene(root) {
  root.traverse((o) => {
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
  });
}

/** 统计 root 下所有 mesh 三角数 */
export function countTris(root) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    n += Math.round((g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3);
  });
  return n;
}

/**
 * 按模型空间三角形质心 y 裁掉一段（如悬空胡茬环下缘）：只改 index，不改顶点/贴图/源文件。
 * clip = { yMin }；与离线 scripts/npc_align.py 的 clip_idx 同规则（质心 y < yMin 的三角形丢弃）。
 * @returns {{removed:number, kept:number}} 三角数
 */
export function clipMeshByY(root, clip) {
  const THREE = globalThis.THREE;
  const res = { removed: 0, kept: 0, meshes: 0 };
  if (!clip || clip.yMin == null) return res;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    if (!g.index || !g.attributes || !g.attributes.position) return;
    const P = g.attributes.position;
    const arr = g.index.array;
    const out = new Uint32Array(arr.length);
    let w = 0;
    for (let t = 0; t + 2 < arr.length; t += 3) {
      const a = arr[t], b = arr[t + 1], c = arr[t + 2];
      const y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3;
      if (y < clip.yMin) { res.removed++; continue; }
      out[w++] = a; out[w++] = b; out[w++] = c;
    }
    g.setIndex(new THREE.BufferAttribute(out.subarray(0, w), 1));
    g.index.needsUpdate = true;
    if (Array.isArray(g.groups) && g.groups.length) g.clearGroups();
    res.kept += w / 3;
    res.meshes++;
  });
  return res;
}

/**
 * 纯几何：把静态件 root 挂到 bone 下（本地矩阵 inv(R_bind)·T_raw）。
 * @param {THREE.Bone} bone
 * @param {THREE.Matrix4} restRaw  R_bind = inv(body.matrixWorld) · bone.matrixWorld（rest）
 * @param {object} entry  {offset,rot,scale} 或 align part
 * @param {THREE.Object3D} root  gltf.scene
 * @param {string} name
 * @param {number} bodyK
 * @returns {THREE.Group} rig
 */
export function attachStaticPart(bone, restRaw, entry, root, name, bodyK) {
  const THREE = globalThis.THREE;
  const rawM = partRawMatrix(entry, bodyK);
  const rig = new THREE.Group();
  rig.name = name;
  rig.matrixAutoUpdate = false;
  rig.matrix.copy(new THREE.Matrix4().copy(restRaw).invert().multiply(rawM));
  rig.matrixWorldNeedsUpdate = true;
  rig.add(root);
  bone.add(rig);
  return rig;
}

/** 收集骨架 rest 矩阵（raw 空间） */
function captureRest(npc, boneNames) {
  const THREE = globalThis.THREE;
  const model = npc.model;
  model.updateMatrixWorld(true);
  const invW = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const out = {};
  for (const bn of boneNames) {
    const b = npc.bones && npc.bones[shortBone(bn)];
    if (!b) throw new Error('missing bone ' + bn);
    out[bn] = invW.clone().multiply(b.matrixWorld);
  }
  return out;
}

function makeState(key, align, mode) {
  return {
    key,
    mode,
    enabled: true,
    status: mode === 'parts' ? 'loading' : 'wholebody',
    fallback: mode !== 'parts',
    error: null,
    warnings: [],
    body: null,
    parts: [],
    rigs: [],
    tris: { body: 0, head: 0, hair: 0, acc: 0, total: 0 },
    heightM: null,
    bbox: null,
    loadMs: null
  };
}

/** 清理已挂的分件（回退前） */
function cleanupParts(npc) {
  for (const rig of npc._partRigs || []) {
    try { if (rig.parent) rig.parent.remove(rig); } catch (e) { /* ignore */ }
  }
  npc._partRigs = [];
  npc.partRigs = {};
}

/**
 * 低层：加载某角色全部分件 GLB（不挂骨）。失败 throw，由 attachCharParts 统一回退。
 * @returns {{gltfs:Object<string,object>, spec:object, ms:number}}
 */
export async function loadCharacterParts(key, opts = {}) {
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const search = opts.search != null ? opts.search : ((globalThis.location && globalThis.location.search) || '');
  const params = parsePartsParams(search);
  const align = opts.align || ALIGN[key];
  if (!align) throw new Error('no align for ' + key);
  const base = opts.base || params.base;
  const spec = specFor(key, { align, base });
  const plan = planAssembly(spec);
  if (!plan.ok) throw new Error('bad assembly plan: ' + plan.problems.join('; '));
  let loader = opts.loader || null;
  if (!loader) {
    const tWait = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    while (!loader) {
      loader = makeLoader();
      if (loader) break;
      const waited = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tWait;
      if (waited >= CHARPARTS.loaderWaitMs) throw new Error('THREE.GLTFLoader unavailable');
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  const names = plan.entries.map((e) => e.name);
  const jobs = plan.entries.map((e) => loadOne(loader, e.file).then((g) => [e.name, g], (err) => { throw new Error('load ' + e.name + ' (' + e.file + ') failed: ' + (err && (err.message || err))); }));
  const timeout = new Promise((_, rej) => {
    const t = setTimeout(() => rej(new Error('npc parts load timeout ' + CHARPARTS.loadTimeoutMs + 'ms')), CHARPARTS.loadTimeoutMs);
    if (t && t.unref) t.unref();
  });
  let pairs;
  try {
    pairs = await Promise.race([Promise.all(jobs), timeout]);
  } finally {
    // 注意：Promise.race 不会取消慢加载；超时后它们 resolve 也被丢弃
  }
  const gltfs = {};
  for (const [n, g] of pairs) gltfs[n] = g;
  return { gltfs, spec, align, base, bodyK: align.bodyK, names, ms: Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0) };
}

/**
 * 低层：把已加载的分件挂到 npc（身体件已由 npc._setupBody 装好，处于 rest 姿态）。
 * 任何一步失败 throw（调用方 cleanup 后回退整身）。
 * @returns {object} parts state（同时挂 npc.parts / npc.partRigs / npc._partRigs，更新 npc.triangles）
 */
export function attachLoadedParts(npc, loaded, opts = {}) {
  const THREE = globalThis.THREE;
  const { gltfs, spec, align } = loaded;
  const key = align.key;
  const bodyK = align.bodyK;
  const state = makeState(key, align, 'parts');
  state.body = { file: spec.body.file, tris: 0, k: bodyK, kTask: align.bodyKTask, targetHeightM: align.targetHeightM };
  const bonesWanted = [];
  for (const e of spec.acc) if (e.bone && !bonesWanted.includes(e.bone)) bonesWanted.push(e.bone);
  if (spec.head.bone && !bonesWanted.includes(spec.head.bone)) bonesWanted.push(spec.head.bone);
  if (spec.hair.bone && !bonesWanted.includes(spec.hair.bone)) bonesWanted.push(spec.hair.bone);
  const rest = captureRest(npc, bonesWanted);
  const boneOf = (bn) => npc.bones[shortBone(bn)];
  npc._partRigs = [];
  npc.partRigs = {};

  const attachOne = (name, entry, root, boneName) => {
    const bone = boneOf(boneName);
    if (!bone) throw new Error('missing bone ' + boneName);
    preparePartScene(root);
    let clipRes = null;
    if (entry.clip) clipRes = clipMeshByY(root, entry.clip);
    const rig = attachStaticPart(bone, rest[boneName], entry, root, 'QY_NpcPart_' + key + '_' + name, bodyK);
    npc._partRigs.push(rig);
    npc.partRigs[name] = rig;
    const tris = countTris(root);
    return { name, bone: boneName, file: entry.file, tris, offset: entry.offset.slice(), rot: entry.rot.slice(), scale: entry.scale, clip: entry.clip || null, clipRes, rig };
  };

  // 顺序：head → hair → acc_*；全部成功才算 parts（任何异常 throw → 调用方 cleanup/回退）
  const headRoot = gltfs.head && gltfs.head.scene;
  if (!headRoot) throw new Error('empty head gltf');
  state.parts.push(attachOne('head', spec.head, headRoot, spec.head.bone));
  state.tris.head = state.parts[state.parts.length - 1].tris;

  const hairRoot = gltfs.hair && gltfs.hair.scene;
  if (!hairRoot) throw new Error('empty hair gltf');
  state.parts.push(attachOne('hair', spec.hair, hairRoot, spec.hair.bone));
  state.tris.hair = state.parts[state.parts.length - 1].tris;

  for (const e of spec.acc) {
    const root = gltfs[e.name] && gltfs[e.name].scene;
    if (!root) throw new Error('empty ' + e.name + ' gltf');
    const rec = attachOne(e.name, e, root, e.bone);
    state.parts.push(rec);
    state.tris.acc += rec.tris;
  }

  // 身体三角：body 件已由 npc._setupBody 统计在 npc._bodyTris
  state.tris.body = npc._bodyTris != null ? npc._bodyTris : countTris(npc.model);
  state.tris.total = state.tris.body + state.tris.head + state.tris.hair + state.tris.acc;
  npc.triangles = state.tris.total;

  // 世界 bbox / 总高（不含名字牌：名字牌在 group 上，不在 model 下）
  try {
    npc.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(npc.model, true);
    const g = npc.group.position;
    const finite = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every((v) => Number.isFinite(v));
    if (!finite) throw new Error('assembled bbox has NaN');
    state.bbox = {
      min: [+(box.min.x - g.x).toFixed(4), +(box.min.y - g.y).toFixed(4), +(box.min.z - g.z).toFixed(4)],
      max: [+(box.max.x - g.x).toFixed(4), +(box.max.y - g.y).toFixed(4), +(box.max.z - g.z).toFixed(4)]
    };
    state.heightM = +(box.max.y - box.min.y).toFixed(4);
    state.bboxWorld = { min: box.min.toArray().map((v) => +v.toFixed(4)), max: box.max.toArray().map((v) => +v.toFixed(4)) };
  } catch (e) {
    state.warnings.push('bbox failed: ' + (e && (e.message || e)));
  }
  state.loadMs = loaded.ms != null ? loaded.ms : null;
  state.status = 'loaded';
  state.fallback = false;
  state.error = null;
  return state;
}

/**
 * NPC 分件装配入口（由 Npc.load → charparts 调用）。
 * 成功：body 走 npc._setupBody({bodyK})，头/发/配饰挂骨，npc.parts=state，ready；返回 {ok:true,mode:'parts',state}。
 * 失败：cleanup 已挂件、记录 warn、**不抛错**；返回 {ok:false, mode:'fallback'}，由 Npc 调 `_loadWhole()` 整身回退。
 * opts: { key, base, align, search, loader, loadTimeoutMs, onBeforeBody? }（loader 供 Node 探针注入）
 */
export async function attachCharParts(npc, opts = {}) {
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const key = opts.key || npc.id;
  const search = opts.search != null ? opts.search : ((globalThis.location && globalThis.location.search) || '');
  const params = parsePartsParams(search);
  const warn = (...a) => { try { console.warn('[青崖3D] npcparts ' + key + ':', ...a); } catch (e) { /* ignore */ } };
  if (!params.enabled) return { ok: false, mode: 'wholebody', reason: 'npcparts=0' };
  const align = opts.align || ALIGN[key];
  if (!align) return { ok: false, mode: 'wholebody', reason: 'no align' };
  if (typeof npc._setupBody !== 'function') return { ok: false, mode: 'wholebody', reason: 'npc has no _setupBody' };
  if (!globalThis.THREE || !globalThis.THREE.GLTFLoader) {
    warn('THREE.GLTFLoader 未就绪，回退整身');
    return { ok: false, mode: 'wholebody', reason: 'no GLTFLoader' };
  }
  let loaded;
  try {
    loaded = await loadCharacterParts(key, Object.assign({}, opts, { align, search }));
  } catch (e) {
    warn('分件加载失败，回退整身 ——', e && (e.message || e));
    return { ok: false, mode: 'wholebody', reason: 'load failed', error: String((e && (e.message || e)) || e) };
  }
  // 加载期间 NPC 可能已被销毁/切换（本工程无此路径，仍做防御）
  if (opts.isCancelled && opts.isCancelled()) return { ok: false, mode: 'wholebody', reason: 'cancelled' };
  try {
    // 1) 身体件按 align 校准 k 装配（rest 姿态；动画照旧由 Npc/AnimationMixer 驱动）
    npc._setupBody(loaded.gltfs.body, { bodyK: loaded.bodyK, partsKey: key });
    // 2) 头/发/配饰挂骨
    const state = attachLoadedParts(npc, loaded, opts);
    state.loadMs = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0);
    npc.parts = state;
    npc.partsMode = true;
    npc.partsState = state;
    // 3) 名字牌/开场 idle/日志（Npc 原有收尾）
    npc._finishSetup({ mode: 'parts', state });
    try {
      console.info('[青崖3D] NPC 分件装配就绪', {
        id: npc.id, key, parts: state.parts.map((p) => p.name + '@' + p.bone + ':' + p.tris),
        tris: state.tris, heightM: state.heightM, targetH: align.targetHeightM, loadMs: state.loadMs
      });
    } catch (e) { /* ignore */ }
    return { ok: true, mode: 'parts', state };
  } catch (e) {
    // 挂骨/装配异常：清掉已挂件与身体件，回退整身
    warn('分件装配失败（挂骨/对齐），回退整身 ——', e && (e.message || e));
    cleanupParts(npc);
    try { npc._discardModel(); } catch (e2) { /* ignore */ }
    npc.parts = null;
    npc.partsMode = false;
    return { ok: false, mode: 'wholebody', reason: 'attach failed', error: String((e && (e.message || e)) || e) };
  }
}

/**
 * 独立组装（不依赖 NpcManager / NPC_DEFS）：给「未进 NPC_DEFS 的角色」（雷震山/小满）与探针用。
 * 用同一套 align / loadCharacterParts / attachLoadedParts（R_bind⁻¹·T_raw）把 body+head+hair+acc 装成一个
 * THREE.Group（面向 -Z、脚底 y=0、1 raw = bodyK 米），并带 idle/walk/turn 的 AnimationMixer。
 * 返回 { key, align, group, model, bones, mixer, clips, actions, state, parts, setClip, update, bbox, heightM }。
 * 注意：这是「探针/预览用轻量宿主」，运行时仍以 npcs.js + Npc 为准（6 镇民走真 Npc 路径）。
 */
export async function assembleStandalone(key, opts = {}) {
  const THREE = globalThis.THREE;
  if (!THREE) throw new Error('THREE unavailable');
  const search = opts.search != null ? opts.search : ((globalThis.location && globalThis.location.search) || '');
  const loaded = await loadCharacterParts(key, Object.assign({}, opts, { search }));
  const align = loaded.align, bodyK = loaded.bodyK;
  const group = new THREE.Group();
  group.name = 'QY_Standalone_' + key;
  const scene = new THREE.Scene();
  scene.add(group);
  const model = loaded.gltfs.body.scene;
  model.rotation.y = Math.PI / 2; // Tripo +X 前 → 面向 -Z
  model.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(model);
  const rawH = Math.max(0.2, box0.max.y - box0.min.y);
  model.scale.setScalar(bodyK);
  model.position.y = -box0.min.y * bodyK;
  model.updateMatrixWorld(true);
  group.add(model);
  const bones = {};
  model.traverse((o) => {
    if (!o.isBone) return;
    const nm = o.name || '';
    const short = nm.replace(/^mixamorig:?/, '');
    if (short && short !== nm) bones[short] = o;
  });
  const mixer = new THREE.AnimationMixer(model);
  const clips = {}, actions = {};
  for (const c of (loaded.gltfs.body.animations || [])) {
    clips[c.name] = c;
    const a = mixer.clipAction(c);
    a.enabled = true; a.setEffectiveWeight(0); a.play();
    actions[c.name] = a;
  }
  const host = { id: key, group, model, bones, mixer, clips, actions, _partRigs: [], partRigs: {}, _bodyTris: 0 };
  // body 三角
  const st0 = countTris(model);
  host._bodyTris = st0;
  host.triangles = st0;
  const state = attachLoadedParts(host, loaded, opts);
  host.parts = state;
  host.partsState = state;
  host.partsMode = true;
  const setClip = (name, time = 0) => {
    for (const k of Object.keys(actions)) actions[k].setEffectiveWeight(0);
    const a = actions[name];
    if (a) {
      a.reset(); a.setEffectiveTimeScale(1); a.setEffectiveWeight(1); a.play(); a.time = time;
    }
    mixer.update(0);
    group.updateMatrixWorld(true);
    return !!a;
  };
  const update = (dt) => { mixer.update(dt); group.updateMatrixWorld(true); };
  const bbox = () => {
    group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(model, true);
  };
  return {
    key, align, group, model, bones, mixer, clips, actions, state, parts: state.parts,
    bodyK, setClip, update, bbox,
    get heightM() { const b = bbox(); return +(b.max.y - b.min.y).toFixed(4); }
  };
}

/** 供探针/调试：当前 NPC 分件状态摘要 */
export function partsSummary(npc) {
  const st = npc && (npc.parts || npc.partsState);
  if (!st) return null;
  return {
    key: st.key, mode: st.mode, status: st.status, fallback: st.fallback, error: st.error,
    parts: (st.parts || []).map((p) => ({ name: p.name, bone: p.bone, tris: p.tris, file: p.file })),
    tris: st.tris, heightM: st.heightM, bbox: st.bbox, loadMs: st.loadMs
  };
}

/** 复位模块状态（仅测试用；清空 ALIGN 以外无状态） */
export function _testOnlyReset() { /* 无全局可变状态 */ }
