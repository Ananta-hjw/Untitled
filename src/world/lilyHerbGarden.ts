import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';
import { willowTexture } from './willowVillage.ts';
import { whiteSpringTexture } from './whiteSpringHospice.ts';

/**
 * 백합 수도회 약초밭 (5장 서브 2 「백합 수도회의 약초밭」, docs/story-chapter5.md).
 * 하얀 샘 성읍 동문 밖, 수도회 수녀들이 약초를 기르는 밭. 가운데에 약초 이랑이 줄지어 있고, 북서쪽에 약초 헛간,
 * 동쪽 밭둑에 백합이 새겨진 옛 돌등이 서 있다. 서브 2를 받은 뒤에 성읍 동문이 열린다(world/stages/whiteSpring.ts).
 * 전용 그림이 아직 없어 공용 바닥을 물들이고, 이랑은 연출이 코드로 그리며, 헛간은 버들목 집, 돌등은 치유원의 백합 부조 그림을 빌린다.
 * 들판에 원래 사는 짐승은 없다. 밭을 갉는 권속은 이야기 적이라 한 번 쫓으면 다시 오지 않는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 성읍에서 들어와 서는 자리 (서쪽) */
export const HERB_FROM_TOWN: Point = { x: 260, y: 1300 };
/** 약초 이랑: 왼쪽 끝 x, 길이, 첫 이랑의 y, 이랑 사이, 개수. 땅에 그리기만 하고 걸어 다닐 수 있다 */
export const HERB_ROWS = { left: 1250, width: 1100, top: 900, gap: 100, count: 7, height: 56 } as const;
/** 시든 이랑 (아래에서 둘째·셋째 이랑의 동쪽 절반) */
export const WITHERED_ROWS: readonly number[] = [4, 5];
/** 시든 이랑을 살펴보는 자리 (단계 1) */
export const WITHERED_SPOT: Point = { x: 2150, y: 1360 };
/** 백합이 새겨진 옛 돌등 (동쪽 밭둑) */
export const OLD_LILY_LAMP: Point = { x: 2950, y: 820 };
/** 밭을 갉는 권속 셋 (단계 0): 이랑 사이 */
export const GARDEN_PESTS: readonly Point[] = [{ x: 1500, y: 1050 }, { x: 2150, y: 1250 }, { x: 1800, y: 1450 }];
/** 약초 헛간 (버들목의 작은 집 그림) */
const SHED = { x: 900, y: 700, width: 430 } as const;
const SHED_ASPECT = 736 / 1024;

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  { frame: 'willow-house', texture: willowTexture('willow-house'), x: SHED.x, y: SHED.y, width: SHED.width, label: '약초 헛간' },
  { frame: 'white-spring-lily-relief', texture: whiteSpringTexture('white-spring-lily-relief'), x: OLD_LILY_LAMP.x, y: OLD_LILY_LAMP.y, width: 110,
    footprint: { rx: 40, ry: 18 } },
  { frame: 'sign', x: 520, y: 1180, width: 80, label: '백합 수도회 약초밭', footprint: { rx: 15, ry: 11 } },
  tree('oak', 300, 450, 280), tree('pine', 1700, 380, 220), tree('oak', 2400, 400, 290), tree('pine', 3200, 500, 230),
  tree('oak', 3200, 1600, 270), tree('pine', 2800, 2050, 230), tree('oak', 1900, 2100, 280), tree('pine', 900, 2050, 220),
  tree('oak', 250, 1950, 260),
  { frame: 'flowers', x: 1100, y: 1100, width: 60 }, { frame: 'flowers', x: 2600, y: 1150, width: 60 },
  { frame: 'flowers', x: 1150, y: 1650, width: 56 }, { frame: 'flowers', x: 2650, y: 1600, width: 56 },
  { frame: 'shrub', x: 2700, y: 700, width: 120 }, { frame: 'shrub', x: 600, y: 1700, width: 120 },
];

/** 헛간의 벽 (그림 아랫부분 절반) */
const SHED_WALL: Obstacle = (() => {
  const height = SHED.width * SHED_ASPECT;
  const top = SHED.y - height * .5;
  return { x: SHED.x, y: (top + SHED.y + 6) / 2, rx: SHED.width * .45, ry: (SHED.y + 6 - top) / 2, shape: 'rect' };
})();

export const LILY_HERB_GARDEN: GameMap = {
  id: 'lily-herb-garden',
  name: '백합 약초밭',
  hint: '백합 약초밭 · 수도회 수녀들이 약초를 기르는 성읍 동문 밖의 밭',
  bounds: { left: 40, top: 80, right: 3392, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [SHED_WALL],
  npcs: [],
  groundTint: 0xe4ecd2,
  spawn: HERB_FROM_TOWN,
  enemies: [],
  exits: [
    { to: 'white-spring-town', zone: { left: 40, top: 1150, right: 110, bottom: 1450 }, arrive: { x: 3150, y: 1300 },
      label: '◀ 하얀 샘 성읍', labelAt: { x: 260, y: 1140 } },
  ],
  interactables: [],
};
