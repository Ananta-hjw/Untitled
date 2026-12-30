import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 백합 순례길 (5장 메인 1 「백합의 문」, docs/story-chapter5.md).
 * 하얀 샘 갈림길 남동쪽에서 하얀 샘 성읍 서문까지 이어지는 교단의 순례길. 전용 바닥 그림이 아직 없어
 * 전용 바닥에 흙길이 있고, 순례 수레와 사람은 연출(world/stages/whiteSpring.ts)이 세운다.
 * 길 한가운데서 권속에게 쫓기는 순례 수레를 지킨다(단계 1~2).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 갈림길에서 들어와 서는 자리 (서쪽) */
export const LILY_ROAD_FROM_FORK: Point = { x: 260, y: 1150 };
/** 권속에게 쫓기는 순례 수레 (단계 1~2): 길 가운데 */
export const PILGRIM_CART = { x: 1760, y: 1300, width: 260 } as const;
export const pilgrimCartFootprint = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - 30, rx: 108, ry: 38 });
/** 수레 곁의 늙은 사제 (단계 1~2) */
export const PRIEST_AT_CART: Point = { x: 1560, y: 1380 };

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 길 양옆 숲 가장자리 (길과 수레 둘레는 비운다)
  tree('pine', 180, 420, 230), tree('oak', 700, 300, 290), tree('pine', 1250, 380, 220), tree('oak', 1900, 330, 300),
  tree('pine', 2500, 420, 230), tree('oak', 3100, 350, 280), tree('pine', 200, 2000, 230), tree('oak', 800, 2120, 290),
  tree('pine', 1500, 2100, 220), tree('oak', 2300, 2050, 300), tree('pine', 3000, 2000, 230), tree('oak', 3300, 1650, 260),
  tree('pine', 1100, 760, 210), tree('oak', 2650, 1650, 270),
  rock('boulders', 600, 1700, 170), rock('rock', 2150, 720, 100), rock('rock', 2900, 1500, 90),
  // 길가의 흰 꽃(백합) 무리
  { frame: 'flowers', x: 900, y: 1050, width: 64 }, { frame: 'flowers', x: 1400, y: 1500, width: 60 },
  { frame: 'flowers', x: 2050, y: 1480, width: 62 }, { frame: 'flowers', x: 2600, y: 960, width: 60 },
  { frame: 'shrub', x: 450, y: 900, width: 110 }, { frame: 'shrub', x: 2450, y: 1450, width: 110 },
  // 길 끝의 안내판
  { frame: 'sign', x: 480, y: 1020, width: 78, label: '하얀 샘 갈림길', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 3050, y: 900, width: 78, label: '하얀 샘 성읍', footprint: { rx: 14, ry: 10 } },
  // 시간 감속(43장) 시간제한 석문
  { id: 'lily-time-arch', frame: 'cracked-wall', texture: 'lily-time-arch-closed', x: 1580, y: 290, width: 220, footprint: { rx: 90, ry: 34 } },
];

export const LILY_PILGRIM_ROAD: GameMap = {
  id: 'lily-pilgrim-road',
  name: '백합 순례길',
  hint: '백합 순례길 · 흰 옷의 순례자들이 하얀 샘으로 걷는 길',
  bounds: { left: 40, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  // 순례 수레는 단계 1~2에만 서 있어 연출(world/stages/whiteSpring.ts)이 장애물로 더한다.
  obstacles: [],
  npcs: [],
  spawn: LILY_ROAD_FROM_FORK,
  enemies: [
    { key: 'water-magpie', x: 900, y: 600 }, { key: 'water-magpie', x: 2450, y: 560 },
    { key: 'spring-snail', x: 900, y: 1620 }, { key: 'spring-snail', x: 2500, y: 1750 },
    { key: 'shoal-toad', x: 1300, y: 1800 }, { key: 'shoal-toad', x: 3050, y: 1900 },
  ],
  exits: [
    { to: 'white-spring-fork', zone: { left: 0, top: 1000, right: 70, bottom: 1300 }, arrive: { x: 3230, y: 1940 },
      label: '◀ 하얀 샘 갈림길', labelAt: { x: 240, y: 990 } },
    { to: 'white-spring-town', zone: { left: 3370, top: 880, right: 3432, bottom: 1200 }, arrive: { x: 260, y: 1300 },
      label: '하얀 샘 성읍 ▶', labelAt: { x: 3200, y: 870 } },
  ],
  interactables: [
    {
      id: 'lily-time-arch',
      x: 1580,
      y: 345,
      radius: 115,
      markerHeight: 130,
      inspect: {
        label: '순식간에 닫히는 백합 석문',
        text: '석문 틈새의 빛이 잠깐 번쩍였다가 찰나 만에 닫힌다. 보통 걸음으로는 문턱에 닿기도 전에 닫혀 버린다.',
      },
    },
  ],
};
