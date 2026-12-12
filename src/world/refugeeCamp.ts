import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 피난민 야영지 (4장 메인 1 「행렬의 뒤」의 3~5단락, docs/story-chapter4.md).
 * 서릿재 고갯길 동쪽 끝의 눈 덜 쌓인 분지. 피난민 행렬의 수레들이 모닥불을 둘러 하룻밤을 묵는다.
 * 아직 전용 바닥 원화가 없어 공용 바닥(3432×2288)을 물들이고, 수레·모닥불·바리케이드는 world/stages/frostRidge.ts가 그린다.
 *
 *  - 서쪽: 서릿재 고갯길로 돌아가는 길.
 *  - 가운데: 모닥불(CAMP_FIRE)과 둘러선 수레 셋. 브람·한나·오르사·피오가 머문다.
 *  - 북쪽: 야영지 뒤의 수레 자국과, 늑대에게 몰린 탈영병들이 숨은 바위 틈(DESERTER_HOLLOW).
 *  - 동쪽: 재너미 역참으로 가는 길(메인 2). 밤새 무너진 바위와 나무 더미가 행렬이 갈 길을 막는다(ROCKFALL, ROCKFALL_ROCKS; 단계 11~13만). 나무 바리케이드를 풀어
 *    지렛대를 내고, 받침돌을 깨 사내들이 바위를 굴려 낸다(그 뒤로는 그리지도 막지도 않는다).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 고갯길에서 들어와 서는 자리 (서쪽) */
export const CAMP_ENTRY: Point = { x: 260, y: 1650 };
/** 야영지 모닥불 (발 위치) */
export const CAMP_FIRE: Point = { x: 1500, y: 1250 };
/** 모닥불을 둘러싼 수레 셋 (발 위치와 그리는 너비) */
export const CAMP_CARTS: ReadonlyArray<{ x: number; y: number; width: number; flip?: boolean }> = [
  { x: 1120, y: 1000, width: 280 },
  { x: 1900, y: 980, width: 280, flip: true },
  { x: 1150, y: 1620, width: 280 },
];
/** 수레가 막는 자리 */
export const cartFootprint = (cart: { x: number; y: number; width: number }) =>
  ({ x: cart.x, y: cart.y - 30, rx: Math.round(cart.width * .42), ry: 40 });
/** 야영지 뒤(북쪽)로 이어진 낯선 수레 자국 */
export const CAMP_BACK_TRACKS: Point = { x: 2050, y: 560 };
/** 늑대에게 몰린 탈영병들이 숨은 바위 틈 */
export const DESERTER_HOLLOW: Point = { x: 2700, y: 470 };
/** 나무 바리케이드 (야영지에 닿은 밤 늑대를 막으려고 세운 것, 아침에 풀어 지렛대로 쓴다) */
export const PRACTICE_BARRICADE: Point = { x: 2560, y: 1330 };
/** 행렬이 갈 동쪽 길을 막은 무너진 바위와 나무 더미 */
export const ROCKFALL: Point = { x: 3180, y: 1260 };
/** 무너진 바위 더미가 막는 자리 (무너진 아침부터 길을 낼 때까지 동쪽 끝으로 가지 못한다) */
export const ROCKFALL_FOOTPRINT = { x: ROCKFALL.x, y: ROCKFALL.y - 20, rx: 190, ry: 150 } as const;

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

/**
 * 동쪽 길을 막은 무너진 바위 더미 (덩어리마다 따로 막고, 사이 틈은 ROCKFALL_FOOTPRINT가 막는다).
 * 깨면 사라지므로 맵 소품이 아니라 world/stages/frostRidge.ts가 이야기 단계에 맞춰 그리고 막는다.
 */
export const ROCKFALL_ROCKS: readonly VillageProp[] = [
  rock('boulders', ROCKFALL.x - 90, ROCKFALL.y - 90, 210), rock('boulders', ROCKFALL.x + 80, ROCKFALL.y + 20, 230),
  rock('rock', ROCKFALL.x - 120, ROCKFALL.y + 110, 120),
];

const PROPS: VillageProp[] = [
  // 분지를 둘러싼 숲
  tree('pine', 150, 260, 240), tree('pine', 620, 240, 250), tree('pine', 1180, 200, 230), tree('pine', 1600, 260, 240),
  tree('pine', 3300, 300, 240), tree('pine', 3200, 2050, 250), tree('pine', 2500, 2150, 230), tree('pine', 1900, 2200, 240),
  tree('pine', 150, 2150, 230), tree('oak', 520, 1100, 270), tree('pine', 3330, 1750, 220),
  // 야영지 둘레의 짐과 바위
  { frame: 'stump', x: 1700, y: 1500, width: 90, footprint: { rx: 32, ry: 14 } },
  { frame: 'stump', x: 1300, y: 1420, width: 80, footprint: { rx: 28, ry: 12 } },
  rock('rock', 2350, 380, 110), rock('rock', 3000, 360, 120), rock('boulders', 2950, 620, 160),
  { frame: 'sign', x: 420, y: 1500, width: 80, label: '서릿재 고갯길', footprint: { rx: 14, ry: 10 } },
];

export const REFUGEE_CAMP: GameMap = {
  id: 'refugee-camp',
  name: '피난민 야영지',
  hint: '피난민 야영지 · 행렬이 묵어 가는 분지',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  // 수레 셋은 행렬이 야영지에 머무는 동안에만 world/stages/frostRidge.ts가 그리고 막는다(모닥불 돌자리는 남는다).
  obstacles: [{ x: CAMP_FIRE.x, y: CAMP_FIRE.y, rx: 44, ry: 20 }],
  npcs: [],
  groundTint: 0xe8ece6,
  spawn: CAMP_ENTRY,
  enemies: [],
  exits: [
    { to: 'frost-ridge-road', zone: { left: 0, top: 1500, right: 70, bottom: 1800 }, arrive: { x: 3180, y: 1980 },
      label: '◀ 서릿재 고갯길', labelAt: { x: 230, y: 1460 } },
    // 4장 메인 2: 바위 더미를 치운 동쪽 길이 재너미 역참으로 이어진다(「역참의 정보상」을 받기 전에는 연출이 돌려세운다).
    { to: 'jaeneomi-station', zone: { left: 3362, top: 1350, right: 3432, bottom: 1650 }, arrive: { x: 260, y: 1500 },
      label: '재너미 역참 ▶', labelAt: { x: 3200, y: 1660 } },
  ],
  interactables: [],
};
