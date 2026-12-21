import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 서릿재 고갯길 (4장 메인 1 「행렬의 뒤」, docs/story-chapter4.md).
 * 연못골 남동쪽 갈림길에서 이어지는 눈 덮인 고갯길. 피난민 행렬이 이 길로 올라온다.
 * 전용 바닥(3432×2288)에 나무와 바위를 소품으로 얹는다.
 *
 *  - 서쪽 위: 연못골로 돌아가는 갈림길 어귀.
 *  - 가운데 위: 뒤집힌 수레(world/stages/frostRidge.ts가 그린다)와 흩어진 짐. 그 아래 마당이 브람과 맞서는 자리(DUEL_ARENA).
 *  - 동쪽: 행렬의 앞, 식량 수레를 노린 짐승이 길을 막는 자리(BEAR_ARENA, 수레가 결계 안에 든다). 동쪽 끝에서 피난민 야영지로 이어진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 연못골에서 들어와 서는 자리 (서쪽 위 갈림길 어귀) */
export const RIDGE_ENTRY: Point = { x: 260, y: 420 };
/** 갈림길 어귀의 겹친 바퀴 자국과 흩어진 짐 */
export const CART_TRACKS: Point = { x: 760, y: 600 };
/** 뒤집힌 수레 (발 위치). 피오가 그 곁에 웅크리고 있다. */
export const OVERTURNED_CART = { x: 1500, y: 780, width: 300 } as const;
/** 뒤집힌 수레가 막는 자리 */
export const OVERTURNED_CART_FOOTPRINT = { x: OVERTURNED_CART.x, y: OVERTURNED_CART.y - 30, rx: 130, ry: 42 } as const;
/** 브람과 맞서는 결계: 뒤집힌 수레 아래 눈밭. 맵의 다른 소품이 들지 않게 비워 둔다. */
export const DUEL_ARENA = { x: 1500, y: 1210, rx: 728, ry: 403 } as const;
/**
 * 식량 수레를 노린 짐승과 싸우는 결계: 행렬의 앞(동쪽). 식량 수레(FOOD_CART)가 결계의 오른쪽 위 안쪽에 든다:
 * 곰이 수레로 달려들면 시온이나 브람이 그 앞을 막아야 한다(combat/frostMane.ts).
 */
export const BEAR_ARENA = { x: 2660, y: 1360, rx: 728, ry: 403 } as const;
/** 곰이 솟아오르는 자리: 결계의 왼쪽 아래 (수레와 마주 본다) */
export const BEAR_RISE: Point = { x: BEAR_ARENA.x - 250, y: BEAR_ARENA.y + 170 };
/** 행렬의 식량 수레 (짐승이 노린다) */
export const FOOD_CART = { x: 3000, y: 1270, width: 280 } as const;
export const FOOD_CART_FOOTPRINT = { x: FOOD_CART.x, y: FOOD_CART.y - 30, rx: 120, ry: 40 } as const;
/** 피난민 야영지로 넘어가는 동쪽 끝 */
export const RIDGE_TO_CAMP: Point = { x: 3240, y: 1960 };

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 고갯길 북쪽 비탈의 침엽수
  tree('pine', 140, 170, 230), tree('pine', 620, 200, 250), tree('pine', 1080, 170, 230), tree('pine', 2050, 220, 260),
  tree('pine', 2500, 180, 240), tree('pine', 2950, 240, 250), tree('pine', 3330, 520, 230),
  // 남쪽 비탈
  tree('pine', 160, 1350, 240), tree('pine', 420, 1900, 260), tree('pine', 1500, 2180, 250),
  tree('pine', 3320, 1050, 220),
  { frame: 'oak', id: 'dry-ash', texture: 'side-dry-ash', x: 700, y: 1650, width: 184, footprint: { rx: 29, ry: 19 } },
  { frame: 'pine', id: 'hollow-pine', texture: 'side-hollow-pine', x: 960, y: 2150, width: 176, footprint: { rx: 29, ry: 17 } },
  // 길가의 바위
  rock('boulders', 2250, 720, 190), rock('rock', 1950, 2050, 100),
  { frame: 'boulders', id: 'blocked-ravine', texture: 'side-blocked-ravine', x: 420, y: 907, width: 204, footprint: { rx: 79, ry: 31 } },
  rock('boulders', 3330, 1580, 170), rock('rock', 2700, 820, 100),
  { frame: 'stump', x: 960, y: 1450, width: 100, footprint: { rx: 36, ry: 16 } },
  { frame: 'shrub', x: 2350, y: 2120, width: 110, footprint: { rx: 44, ry: 19 } },
  // 갈림길 어귀와 야영지 쪽 이정표
  { frame: 'sign', x: 420, y: 300, width: 80, label: '연못골', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 3060, y: 1880, width: 80, label: '피난민 야영지', footprint: { rx: 14, ry: 10 } },
];

export const FROST_RIDGE_ROAD: GameMap = {
  id: 'frost-ridge-road',
  name: '서릿재 고갯길',
  hint: '서릿재 고갯길 · 눈 덮인 고개를 넘는 길',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  // 식량 수레는 행렬이 야영지로 넘어가기 전까지만 길 위에 서 있어 world/stages/frostRidge.ts가 그리고 막는다.
  obstacles: [{ ...OVERTURNED_CART_FOOTPRINT }],
  npcs: [],
  spawn: RIDGE_ENTRY,
  enemies: [
    // 고갯길의 서리 늑대 무리 (수레 둘레와 두 결계 자리는 비운다)
    { key: 'frost-wolf', x: 2300, y: 450 }, { key: 'frost-wolf', x: 2480, y: 520 },
    { key: 'frost-wolf', x: 600, y: 1300 }, { key: 'frost-wolf', x: 3000, y: 700 },
    { key: 'frost-wolf', x: 1200, y: 1900 },
  ],
  exits: [
    { to: 'pond-village', zone: { left: 0, top: 260, right: 70, bottom: 580 }, arrive: { x: 3160, y: 2130 },
      label: '◀ 연못골', labelAt: { x: 200, y: 260 } },
    { to: 'refugee-camp', zone: { left: 3362, top: 1820, right: 3432, bottom: 2150 }, arrive: { x: 260, y: 1650 },
      label: '피난민 야영지 ▶', labelAt: { x: 3200, y: 1800 } },
  ],
  interactables: [
    {
      id: 'ridge-cracked-boulder',
      x: 1620,
      y: 310,
      radius: 110,
      markerHeight: 100,
      inspect: {
        label: '금이 간 설벽 바위',
        text: '고갯길 북쪽 절벽에 깊은 금이 간 바위가 박혀 있다. 안쪽에 좁은 틈이 비어 있지만 보통 칼질로는 깨뜨리기 어렵다.',
      },
    },
  ],
};
