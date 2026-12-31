/* ============================================================
 * 青崖问道 · 3D —— 道具真形碰撞（自动生成，勿手改！）
 *   生成器：art/props_collision/footprints.mjs
 *   口径：玩家身高≈1.88m、半径0.30m；碰撞体=实体在离地 0.08–1.90m 高度带内
 *   的真实水平占地（由模型三角面裁切→投影→连通块→最小外接旋转矩形）。
 *   屋顶/檐口/高空灯笼/匾额不算；整件 <0.28m 的可跨物与棋盘等台面物不算。
 *   数值由 GLB 实际几何量出：不要手调；改摆位/模型后重跑生成器。
 *   cam:true = 高大建筑（相机防穿模）；其余不挡相机，避免镜头被矮物拉起。
 *   当前：189 个摆位 → 166 个有碰撞 / 172 个碰撞体
 *         （跳过：boat, lantern-string-gate, lantern-string-tea, duck-creek-w, duck-creek-e, goose-creek-e, cat-table, chess-board, town-boat-a, town-boat-b；高度带内无实体：13 件）
 * ============================================================ */
export const PROP_COLLIDERS = {
  'lantern-gate-w': [
    { type: 'box', x: -11.75, z: 12.7, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-gate-e': [
    { type: 'box', x: -8.25, z: 12.7, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-bridge-w': [
    { type: 'box', x: 5.4, z: 0.9, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-bridge-e': [
    { type: 'box', x: 13.6, z: 0.9, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-home': [
    { type: 'box', x: -22.89, z: 7.96, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-tea': [
    { type: 'box', x: 14.6, z: 9.7, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lanternpost-w': [
    { type: 'box', x: -11.85, z: 13.68, hw: 0.49, hd: 0.17, yaw: 3.05, cam: false },
  ],
  'lanternpost-e': [
    { type: 'box', x: -8.55, z: 13.62, hw: 0.49, hd: 0.17, yaw: 3.05, cam: false },
  ],
  'shrine': [
    { type: 'box', x: -8.14, z: -7.64, hw: 0.79, hd: 0.72, yaw: 2.166, cam: false },
  ],
  'teastall': [
    { type: 'box', x: 16.13, z: 11, hw: 1.13, hd: 0.53, yaw: 1.65, cam: false },
  ],
  'herbrack': [
    { type: 'box', x: -12.99, z: -4.8, hw: 0.89, hd: 0.8, yaw: 0.39, cam: false },
  ],
  'waterwheel': [
    { type: 'box', x: 12.27, z: 8.99, hw: 1.47, hd: 0.58, yaw: 1.591, cam: false },
  ],
  'stonetable': [
    { type: 'box', x: 20.96, z: 11.33, hw: 0.81, hd: 0.86, yaw: 1.682, cam: false },
  ],
  'notice': [
    { type: 'box', x: -7.3, z: 9.7, hw: 0.76, hd: 0.31, yaw: 1.442, cam: false },
  ],
  'firewood': [
    { type: 'box', x: -12.37, z: -10.53, hw: 0.76, hd: 0.49, yaw: 3.045, cam: false },
  ],
  'jars': [
    { type: 'box', x: 13.9, z: 11.2, hw: 0.48, hd: 0.28, yaw: 0.154, cam: false },
  ],
  'scarecrow': [
    { type: 'box', x: -3.79, z: 13.01, hw: 0.59, hd: 0.28, yaw: 1.712, cam: false },
  ],
  'teahouse-sign': [
    { type: 'circle', x: 16.8, z: 9.2, r: 0.12, cam: false },
  ],
  'mill': [
    { type: 'box', x: -13.59, z: -12.1, hw: 0.48, hd: 0.6, yaw: 3.045, cam: false },
  ],
  'doghouse': [
    { type: 'box', x: -22.2, z: 9, hw: 0.58, hd: 0.45, yaw: 1.89, cam: false },
  ],
  'stele': [
    { type: 'box', x: -7.05, z: 14.34, hw: 0.36, hd: 0.16, yaw: 1.813, cam: false },
  ],
  'stone-lion-w': [
    { type: 'box', x: -12.75, z: 11.26, hw: 0.38, hd: 0.31, yaw: 1.565, cam: false },
  ],
  'stone-lion-e': [
    { type: 'box', x: -6.5, z: 11.74, hw: 0.38, hd: 0.31, yaw: 1.565, cam: false },
  ],
  'wine-flag': [
    { type: 'circle', x: 13.6, z: 12.2, r: 0.11, cam: false },
  ],
  'incense-burner': [
    { type: 'box', x: -8.01, z: -9.24, hw: 0.44, hd: 0.43, yaw: 2.926, cam: false },
  ],
  'bench-tree': [
    { type: 'box', x: -6.25, z: -7, hw: 0.82, hd: 0.17, yaw: 2.815, cam: false },
  ],
  'water-bucket': [
    { type: 'box', x: -1.99, z: -6.99, hw: 0.27, hd: 0.15, yaw: 2.699, cam: false },
  ],
  'millstone': [
    { type: 'box', x: -9.39, z: -11.8, hw: 0.62, hd: 0.26, yaw: 1.969, cam: false },
  ],
  'herb-cabinet': [
    { type: 'box', x: -17.8, z: -5.8, hw: 0.51, hd: 0.3, yaw: 0.507, cam: false },
  ],
  'fence-garden-s': [
    { type: 'box', x: -18.5, z: 1.35, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'fence-garden-n': [
    { type: 'box', x: -18.5, z: -5, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'fence-yard-w': [
    { type: 'box', x: -29.65, z: 17.55, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'fence-yard-e': [
    { type: 'box', x: -26.4, z: 18.2, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'wooden-gate': [
    { type: 'box', x: -28.12, z: 17.61, hw: 0.87, hd: 0.38, yaw: 3.114, cam: false },
  ],
  'fence-school-w': [
    { type: 'box', x: -0.5, z: -7.5, hw: 0.53, hd: 0.05, yaw: 0.53, cam: false },
  ],
  'desk': [
    { type: 'box', x: 4, z: 0, hw: 0.75, hd: 0.42, yaw: 0.514, cam: false },
  ],
  'bench-tea': [
    { type: 'box', x: 20.9, z: 12.85, hw: 0.82, hd: 0.17, yaw: 0.003, cam: false },
  ],
  'fish-basket-w': [
    { type: 'box', x: 4.48, z: 1.24, hw: 0.25, hd: 0.2, yaw: 1.942, cam: false },
  ],
  'fish-basket-e': [
    { type: 'box', x: 13.76, z: 5.72, hw: 0.25, hd: 0.2, yaw: 0.742, cam: false },
  ],
  'handcart': [
    { type: 'box', x: -4.95, z: 11.99, hw: 0.81, hd: 0.38, yaw: 2.813, cam: false },
  ],
  'straw-stack': [
    { type: 'box', x: -5.17, z: 14.49, hw: 0.65, hd: 0.64, yaw: 2.002, cam: false },
  ],
  'tool-rack': [
    { type: 'box', x: 3.61, z: 13.4, hw: 0.62, hd: 0.24, yaw: 1.873, cam: false },
  ],
  'stone-trough': [
    { type: 'box', x: 4.55, z: 14.55, hw: 0.67, hd: 0.37, yaw: 1.018, cam: false },
  ],
  'fence-field': [
    { type: 'box', x: 5.5, z: 15, hw: 0.53, hd: 0.05, yaw: 1.78, cam: false },
  ],
  'sword-rack': [
    { type: 'box', x: -7.29, z: -14.2, hw: 0.42, hd: 0.22, yaw: 1.583, cam: false },
  ],
  'training-dummy': [
    { type: 'box', x: -0.8, z: -16.37, hw: 0.38, hd: 0.39, yaw: 1.69, cam: false },
  ],
  'bronze-bell': [
    { type: 'box', x: 0.8, z: -0.01, hw: 0.6, hd: 0.19, yaw: 2.124, cam: false },
  ],
  'tea-stove': [
    { type: 'box', x: 14.84, z: 12.39, hw: 0.15, hd: 0.15, yaw: 1.104, cam: false },
  ],
  'plow': [
    { type: 'box', x: -1.54, z: 13.62, hw: 1, hd: 0.66, yaw: 3.078, cam: false },
  ],
  'lantern-south-w': [
    { type: 'box', x: -12.6, z: 17.7, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'lantern-south-e': [
    { type: 'box', x: -8.4, z: 21.7, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'notice-south': [
    { type: 'box', x: -8.9, z: 18.2, hw: 0.76, hd: 0.31, yaw: 1.502, cam: false },
  ],
  'scarecrow-paddy-a': [
    { type: 'box', x: -13.61, z: 18.69, hw: 0.59, hd: 0.28, yaw: 2.104, cam: false },
  ],
  'scarecrow-paddy-b': [
    { type: 'box', x: -27.21, z: 29.6, hw: 0.59, hd: 0.28, yaw: 2.454, cam: false },
  ],
  'straw-stack-thresh': [
    { type: 'box', x: -7.02, z: 21.74, hw: 0.65, hd: 0.64, yaw: 2.002, cam: false },
  ],
  'handcart-thresh': [
    { type: 'box', x: -4.55, z: 22.79, hw: 0.81, hd: 0.38, yaw: 2.813, cam: false },
  ],
  'water-bucket-thresh': [
    { type: 'box', x: -11.79, z: 24.81, hw: 0.27, hd: 0.15, yaw: 2.699, cam: false },
  ],
  'tool-rack-farmA': [
    { type: 'box', x: -17.49, z: 21.29, hw: 0.62, hd: 0.24, yaw: 1.923, cam: false },
  ],
  'firewood-farmA': [
    { type: 'box', x: -17.8, z: 22.97, hw: 0.76, hd: 0.49, yaw: 2.925, cam: false },
  ],
  'plow-farmA': [
    { type: 'box', x: -14.97, z: 22.16, hw: 1, hd: 0.66, yaw: 2.228, cam: false },
  ],
  'stone-lion-ancestral-w': [
    { type: 'box', x: -2.74, z: 25.45, hw: 0.38, hd: 0.31, yaw: 3.136, cam: false },
  ],
  'stone-lion-ancestral-e': [
    { type: 'box', x: 1.76, z: 25.45, hw: 0.38, hd: 0.31, yaw: 3.136, cam: false },
  ],
  'incense-burner-ancestral': [
    { type: 'box', x: 4.59, z: 28.8, hw: 0.44, hd: 0.43, yaw: 2.776, cam: false },
  ],
  'bench-ancestral': [
    { type: 'box', x: -5.6, z: 29.6, hw: 0.82, hd: 0.17, yaw: 1.574, cam: false },
  ],
  'fence-veg-south': [
    { type: 'box', x: -3.8, z: 17.45, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'stele-orchard': [
    { type: 'box', x: -35.4, z: 0.79, hw: 0.36, hd: 0.16, yaw: 1.813, cam: false },
  ],
  'stele-westherb': [
    { type: 'box', x: -33.41, z: -3, hw: 0.36, hd: 0.16, yaw: 1.121, cam: false },
  ],
  'training-dummy-north': [
    { type: 'box', x: -14.14, z: -26.79, hw: 0.38, hd: 0.39, yaw: 1.69, cam: false },
  ],
  'sword-rack-north': [
    { type: 'box', x: -15.79, z: -25.8, hw: 0.42, hd: 0.22, yaw: 1.583, cam: false },
  ],
  'fence-farmB': [
    { type: 'box', x: -19.8, z: 33.3, hw: 0.53, hd: 0.05, yaw: 1.58, cam: false },
  ],
  'wooden-gate-farmB': [
    { type: 'box', x: -19.86, z: 31.28, hw: 0.87, hd: 0.38, yaw: 1.543, cam: false },
  ],
  'fish-basket-pond': [
    { type: 'box', x: 25.71, z: -11.93, hw: 0.25, hd: 0.2, yaw: 0.742, cam: false },
  ],
  'water-bucket-pond': [
    { type: 'box', x: 24.21, z: -10.29, hw: 0.27, hd: 0.15, yaw: 2.699, cam: false },
  ],
  'bench-pond': [
    { type: 'box', x: 25.4, z: -10.6, hw: 0.82, hd: 0.17, yaw: 1.574, cam: false },
  ],
  'fence-tea-w': [
    { type: 'box', x: 25.1, z: 15.5, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'fence-tea-e': [
    { type: 'box', x: 30.5, z: 15.5, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'rice-sack-thresh': [
    { type: 'box', x: -10.22, z: 25.98, hw: 0.5, hd: 0.42, yaw: 2.436, cam: false },
  ],
  'medicine-jar-hut': [
    { type: 'box', x: -13, z: -7.48, hw: 0.42, hd: 0.41, yaw: 1.791, cam: false },
  ],
  'stone-lock-train': [
    { type: 'box', x: -13.69, z: -25.21, hw: 0.51, hd: 0.17, yaw: 0.093, cam: false },
  ],
  'flower-pot-ancestral': [
    { type: 'box', x: 1.91, z: 23.99, hw: 0.29, hd: 0.29, yaw: 0.009, cam: false },
  ],
  'flower-pot-tea': [
    { type: 'box', x: 13.89, z: 13.31, hw: 0.29, hd: 0.29, yaw: 3.092, cam: false },
  ],
  'bamboo-basket-garden': [
    { type: 'box', x: -13.39, z: -3.5, hw: 0.19, hd: 0.18, yaw: 1.111, cam: false },
  ],
  'bamboo-basket-veg': [
    { type: 'box', x: -6.91, z: 18.61, hw: 0.19, hd: 0.18, yaw: 2.452, cam: false },
  ],
  'sect-paifang': [
    { type: 'box', x: -11.03, z: -55.49, hw: 1.07, hd: 0.4, yaw: 1.571, cam: true },
    { type: 'box', x: -18.4, z: -55.5, hw: 1.08, hd: 0.37, yaw: 1.569, cam: true },
    { type: 'box', x: -16.34, z: -55.5, hw: 1, hd: 0.38, yaw: 1.568, cam: true },
    { type: 'box', x: -13.1, z: -55.49, hw: 0.38, hd: 0.93, yaw: 0.016, cam: true },
  ],
  'sect-hall': [
    { type: 'box', x: -14.67, z: -84.77, hw: 5.04, hd: 3.51, yaw: 0.002, cam: true },
  ],
  'sect-sidehall': [
    { type: 'box', x: -29.97, z: -77.05, hw: 3.54, hd: 3.68, yaw: 0.007, cam: true },
  ],
  'sect-scripture': [
    { type: 'box', x: -1.01, z: -85.76, hw: 4.88, hd: 3.92, yaw: 3.137, cam: true },
  ],
  'sect-dorm': [
    { type: 'box', x: -29.16, z: -88.21, hw: 6.72, hd: 2.65, yaw: 3.14, cam: true },
  ],
  'sect-bell': [
    { type: 'box', x: -30.48, z: -62.53, hw: 2.03, hd: 1.92, yaw: 3.14, cam: true },
  ],
  'sect-stele': [
    { type: 'box', x: -3, z: -59.6, hw: 0.45, hd: 0.32, yaw: 1.912, cam: false },
  ],
  'sect-offering': [
    { type: 'box', x: -18.6, z: -78.2, hw: 1, hd: 0.37, yaw: 3.13, cam: false },
  ],
  'sect-banner-gate-w': [
    { type: 'circle', x: -20.4, z: -54.8, r: 0.13, cam: false },
  ],
  'sect-banner-gate-e': [
    { type: 'circle', x: -8.8, z: -54.8, r: 0.13, cam: false },
  ],
  'sect-cauldron': [
    { type: 'box', x: -14.6, z: -64.51, hw: 0.67, hd: 0.64, yaw: 2.647, cam: false },
  ],
  'sect-sword-stand-hall': [
    { type: 'box', x: -20, z: -79.6, hw: 0.33, hd: 0.16, yaw: 0.217, cam: false },
  ],
  'sect-sword-stand-arena': [
    { type: 'box', x: 2.8, z: -63.4, hw: 0.33, hd: 0.16, yaw: 2.507, cam: false },
  ],
  'sect-lion-w': [
    { type: 'box', x: -18.4, z: -79.99, hw: 0.42, hd: 0.34, yaw: 3.123, cam: false },
  ],
  'sect-lion-e': [
    { type: 'box', x: -10.8, z: -79.99, hw: 0.42, hd: 0.34, yaw: 3.123, cam: false },
  ],
  'sect-lanternpost-w': [
    { type: 'box', x: -20.01, z: -57.27, hw: 0.47, hd: 0.2, yaw: 2.98, cam: false },
  ],
  'sect-lanternpost-e': [
    { type: 'box', x: -9.19, z: -57.33, hw: 0.47, hd: 0.2, yaw: 2.98, cam: false },
  ],
  'sect-lantern-sw': [
    { type: 'box', x: -24.2, z: -55.4, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'sect-lantern-se': [
    { type: 'box', x: -5.4, z: -55.4, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'sect-lantern-nw': [
    { type: 'box', x: -24.3, z: -72.4, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'sect-lantern-ne': [
    { type: 'box', x: -5.2, z: -73.5, hw: 0.35, hd: 0.32, yaw: 0.037, cam: false },
  ],
  'sect-bench-w': [
    { type: 'box', x: -24, z: -66, hw: 0.82, hd: 0.19, yaw: 1.569, cam: false },
  ],
  'sect-bench-e': [
    { type: 'box', x: -5.8, z: -60.6, hw: 0.82, hd: 0.19, yaw: 1.569, cam: false },
  ],
  'sect-notice': [
    { type: 'box', x: -6.9, z: -57, hw: 0.76, hd: 0.31, yaw: 0.812, cam: false },
  ],
  'sect-sword-rack': [
    { type: 'box', x: 0.2, z: -63.09, hw: 0.42, hd: 0.23, yaw: 0.081, cam: false },
  ],
  'sect-dummy-a': [
    { type: 'box', x: 5, z: -65.16, hw: 0.38, hd: 0.4, yaw: 0.04, cam: false },
  ],
  'sect-dummy-b': [
    { type: 'box', x: 5.34, z: -70.89, hw: 0.38, hd: 0.4, yaw: 1.45, cam: false },
  ],
  'sect-stone-lock': [
    { type: 'box', x: -2.29, z: -71.6, hw: 0.52, hd: 0.17, yaw: 0.103, cam: false },
  ],
  'sect-incense-hall': [
    { type: 'box', x: -10.21, z: -78.29, hw: 0.46, hd: 0.48, yaw: 1.721, cam: false },
  ],
  'town-gate': [
    { type: 'box', x: 35.93, z: 44.99, hw: 0.93, hd: 0.37, yaw: 0.001, cam: true },
    { type: 'box', x: 36.05, z: 39.04, hw: 0.32, hd: 0.96, yaw: 1.55, cam: true },
    { type: 'box', x: 35.98, z: 43.39, hw: 0.95, hd: 0.32, yaw: 0.011, cam: true },
    { type: 'box', x: 36.05, z: 40.6, hw: 0.93, hd: 0.27, yaw: 0.01, cam: true },
  ],
  'town-inn': [
    { type: 'box', x: 38.67, z: 55.02, hw: 3.71, hd: 4.18, yaw: 1.549, cam: true },
  ],
  'town-teahouse': [
    { type: 'box', x: 52.96, z: 55.65, hw: 3.23, hd: 4.28, yaw: 1.568, cam: true },
  ],
  'town-pharmacy': [
    { type: 'box', x: 64.98, z: 55.98, hw: 3.09, hd: 3.45, yaw: 1.562, cam: true },
  ],
  'town-grocery': [
    { type: 'box', x: 75.09, z: 55.96, hw: 3.78, hd: 3.07, yaw: 0.14, cam: true },
  ],
  'town-smithy': [
    { type: 'box', x: 44.07, z: 42.16, hw: 2.79, hd: 2.36, yaw: 3.071, cam: true },
  ],
  'town-house-a': [
    { type: 'box', x: 57.5, z: 41.57, hw: 3.69, hd: 2.71, yaw: 0, cam: true },
  ],
  'town-house-b': [
    { type: 'box', x: 69.05, z: 41.66, hw: 4.75, hd: 2.89, yaw: 0.006, cam: true },
  ],
  'town-stall': [
    { type: 'box', x: 45.47, z: 46.74, hw: 0.55, hd: 1.02, yaw: 1.588, cam: false },
  ],
  'town-stall-flower': [
    { type: 'box', x: 49.53, z: 46.54, hw: 0.93, hd: 0.7, yaw: 0.183, cam: false },
  ],
  'town-stele': [
    { type: 'box', x: 39.5, z: 44.49, hw: 0.4, hd: 0.27, yaw: 3.132, cam: false },
  ],
  'town-lantern-a': [
    { type: 'box', x: 42.22, z: 45.5, hw: 0.47, hd: 0.36, yaw: 0.841, cam: false },
  ],
  'town-lantern-b': [
    { type: 'box', x: 60.22, z: 45.7, hw: 0.47, hd: 0.36, yaw: 0.841, cam: false },
  ],
  'town-lantern-c': [
    { type: 'box', x: 72.22, z: 46.3, hw: 0.47, hd: 0.36, yaw: 0.841, cam: false },
  ],
  'town-wine-flag': [
    { type: 'circle', x: 42.5, z: 50.5, r: 0.11, cam: false },
  ],
  'town-tea-flag': [
    { type: 'circle', x: 51, z: 51.5, r: 0.11, cam: false },
  ],
  'town-fish-basket-a': [
    { type: 'box', x: 50.5, z: 38.77, hw: 0.89, hd: 0.29, yaw: 3.066, cam: false },
  ],
  'town-fish-basket-b': [
    { type: 'box', x: 51.8, z: 39.57, hw: 0.89, hd: 0.29, yaw: 3.066, cam: false },
  ],
  'town-back-mill': [
    { type: 'box', x: 32.5, z: 68.73, hw: 3.69, hd: 2.71, yaw: 0, cam: true },
  ],
  'town-back-house-c': [
    { type: 'box', x: 42.7, z: 68.83, hw: 3.69, hd: 2.71, yaw: 0, cam: true },
  ],
  'town-back-house-d': [
    { type: 'box', x: 63.95, z: 69.24, hw: 4.75, hd: 2.89, yaw: 0.006, cam: true },
  ],
  'town-back-millstone': [
    { type: 'box', x: 37.3, z: 64.76, hw: 0.62, hd: 0.5, yaw: 1.45, cam: false },
  ],
  'town-back-rice-sack': [
    { type: 'box', x: 34.58, z: 65.13, hw: 0.5, hd: 0.42, yaw: 2.436, cam: false },
  ],
  'town-back-tool-rack': [
    { type: 'box', x: 29.21, z: 65.09, hw: 0.62, hd: 0.24, yaw: 1.923, cam: false },
  ],
  'town-back-firewood-a': [
    { type: 'box', x: 28.15, z: 66.57, hw: 0.76, hd: 0.49, yaw: 2.925, cam: false },
  ],
  'town-back-firewood-b': [
    { type: 'box', x: 28.15, z: 68.17, hw: 0.76, hd: 0.49, yaw: 2.925, cam: false },
  ],
  'town-back-straw': [
    { type: 'box', x: 37.86, z: 65.88, hw: 0.53, hd: 0.5, yaw: 0.711, cam: false },
  ],
  'town-back-pot-a': [
    { type: 'box', x: 31.21, z: 65.19, hw: 0.29, hd: 0.29, yaw: 0.009, cam: false },
  ],
  'town-back-pot-b': [
    { type: 'box', x: 43.39, z: 65.31, hw: 0.29, hd: 0.29, yaw: 3.092, cam: false },
  ],
  'town-back-pot-c': [
    { type: 'box', x: 65.41, z: 65.7, hw: 0.29, hd: 0.29, yaw: 1.85, cam: false },
  ],
  'town-back-bench': [
    { type: 'box', x: 51.4, z: 65.7, hw: 0.82, hd: 0.17, yaw: 0.003, cam: false },
  ],
  'town-back-fence-a1': [
    { type: 'box', x: 53, z: 67.55, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-a2': [
    { type: 'box', x: 54.2, z: 67.55, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-a3': [
    { type: 'box', x: 55.4, z: 67.55, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-c1': [
    { type: 'box', x: 73.4, z: 66.35, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-c2': [
    { type: 'box', x: 74.5, z: 66.35, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-c3': [
    { type: 'box', x: 75.6, z: 66.35, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-fence-c4': [
    { type: 'box', x: 76.7, z: 66.35, hw: 0.53, hd: 0.05, yaw: 0.01, cam: false },
  ],
  'town-back-firewood-c': [
    { type: 'box', x: 44.6, z: 60.97, hw: 0.76, hd: 0.49, yaw: 2.925, cam: false },
  ],
  'town-back-jars': [
    { type: 'box', x: 47.4, z: 61, hw: 0.48, hd: 0.28, yaw: 0.154, cam: false },
  ],
  'town-back-herbrack': [
    { type: 'box', x: 67.01, z: 60.8, hw: 0.89, hd: 0.8, yaw: 0.39, cam: false },
  ],
  'town-back-bucket': [
    { type: 'box', x: 58.21, z: 61.51, hw: 0.27, hd: 0.15, yaw: 2.699, cam: false },
  ],
  'town-back-handcart': [
    { type: 'box', x: 71.85, z: 61.39, hw: 0.81, hd: 0.38, yaw: 2.813, cam: false },
  ],
  'town-lantern-d': [
    { type: 'box', x: 49.12, z: 51.3, hw: 0.47, hd: 0.36, yaw: 0.841, cam: false },
  ],
  'town-lantern-e': [
    { type: 'box', x: 68.42, z: 50.4, hw: 0.47, hd: 0.36, yaw: 0.841, cam: false },
  ],
  'town-bench-d': [
    { type: 'box', x: 56.2, z: 50.1, hw: 0.82, hd: 0.17, yaw: 0.003, cam: false },
  ],
  'town-bench-e': [
    { type: 'box', x: 62.6, z: 46.4, hw: 0.82, hd: 0.17, yaw: 1.574, cam: false },
  ],
  'town-pot-a': [
    { type: 'box', x: 54.21, z: 45.34, hw: 0.29, hd: 0.29, yaw: 0.009, cam: false },
  ],
  'town-pot-b': [
    { type: 'box', x: 60.79, z: 45.36, hw: 0.29, hd: 0.29, yaw: 3.092, cam: false },
  ],
  'town-pot-c': [
    { type: 'box', x: 65.81, z: 45.35, hw: 0.29, hd: 0.29, yaw: 1.85, cam: false },
  ],
  'town-pot-d': [
    { type: 'box', x: 72, z: 45.36, hw: 0.29, hd: 0.29, yaw: 0.95, cam: false },
  ],
  'town-goods-jars': [
    { type: 'box', x: 44.6, z: 45.55, hw: 0.48, hd: 0.28, yaw: 0.154, cam: false },
  ],
  'town-goods-basket-a': [
    { type: 'box', x: 46.87, z: 45.19, hw: 0.47, hd: 0.62, yaw: 1.195, cam: false },
  ],
  'town-goods-basket-b': [
    { type: 'box', x: 49.87, z: 45.72, hw: 0.47, hd: 0.62, yaw: 2.537, cam: false },
  ],
};
export const PROP_COLLIDER_META = {
  generatedBy: 'art/props_collision/footprints.mjs',
  band: [0.08, 1.9],
  cell: 0.06,
  gap: 0.3,
  placements: 189,
  withColliders: 166,
  shapes: 172,
  skipped: ["boat","lantern-string-gate","lantern-string-tea","duck-creek-w","duck-creek-e","goose-creek-e","cat-table","chess-board","town-boat-a","town-boat-b"]
};
