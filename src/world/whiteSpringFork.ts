import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 하얀 샘 갈림길 (4장 메인 3 「서리 수레」의 끝, docs/story-chapter4.md).
 * 눈보라 고개를 넘어 내려선 갈림길. 행렬은 북동쪽 길로, 시온은 남동쪽 하얀 샘 길로 갈라진다.
 * 북동쪽 길 너머는 아직 맵이 없어 이정표만 서고, 남동쪽 하얀 샘 길은 5장의 백합 순례길로 이어진다. 갈림길 쉼터(모닥불)는 메인 3을 마친 뒤 쉬어 가는 자리다.
 * 눈 덮인 들과 길을 그린 전용 바닥 위에 나무·바위·이정표를 얹는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 눈보라 고개에서 내려와 서는 자리 (서쪽) */
export const FORK_ENTRY: Point = { x: 260, y: 1300 };
/** 갈림길 한가운데 (이정표) */
export const FORK_CENTER: Point = { x: 1700, y: 1180 };
/** 하겔이 물러간 다음 날 아침, 갈림길에 닿은 시온의 자리 */
export const FORK_MORNING_AT: Point = { x: 1250, y: 1260 };
/** 남동쪽 하얀 샘 이정표 (5장 메인 1 단계 0에서 살펴본다) */
export const WHITE_SPRING_SIGN: Point = { x: 3050, y: 1980 };
/** 갈림길 쉼터의 모닥불 (메인 3을 마친 뒤 쉬어 가는 자리) */
export const FORK_SHELTER: Point = { x: 1300, y: 1650 };
/** 행렬의 수레 둘: 북동쪽 길 어귀 */
export const FORK_CARTS = [
  { x: 2350, y: 830, width: 270 },
  { x: 2700, y: 660, width: 270, flip: true },
] as const;
export const forkCartFootprint = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - 30, rx: 113, ry: 40 });

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  tree('pine', 180, 400, 240), tree('pine', 620, 260, 230), tree('pine', 1100, 300, 250), tree('pine', 1600, 240, 230),
  tree('pine', 160, 2050, 240), tree('pine', 700, 2150, 230), tree('pine', 2200, 2150, 240), tree('pine', 3300, 1300, 220),
  tree('pine', 2100, 1500, 220), tree('oak', 800, 1800, 250),
  rock('boulders', 900, 700, 180), rock('rock', 2900, 1700, 110), rock('rock', 3200, 2050, 100),
  { frame: 'sign', x: FORK_CENTER.x, y: FORK_CENTER.y, width: 90, label: '갈림길', footprint: { rx: 16, ry: 11 } },
  { frame: 'sign', x: 3050, y: 420, width: 80, label: '북동쪽 길', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: WHITE_SPRING_SIGN.x, y: WHITE_SPRING_SIGN.y, width: 80, label: '하얀 샘', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 420, y: 1180, width: 80, label: '눈보라 고개', footprint: { rx: 14, ry: 10 } },
];

export const WHITE_SPRING_FORK: GameMap = {
  id: 'white-spring-fork',
  name: '하얀 샘 갈림길',
  hint: '하얀 샘 갈림길 · 고개 아래에서 길이 둘로 갈라진다',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  // 행렬의 수레는 행렬이 떠나기 전까지만 서 있어 연출(world/stages/blizzardPass.ts)이 장애물로 더한다.
  obstacles: [],
  npcs: [],
  spawn: FORK_ENTRY,
  enemies: [],
  exits: [
    { to: 'blizzard-pass', zone: { left: 0, top: 1150, right: 70, bottom: 1450 }, arrive: { x: 3200, y: 640 },
      label: '◀ 눈보라 고개', labelAt: { x: 230, y: 1120 } },
    // 5장: 하얀 샘 이정표를 살펴본 뒤(메인 1 「백합의 문」 단계 0) 연출이 연다.
    { to: 'lily-pilgrim-road', zone: { left: 3370, top: 1820, right: 3432, bottom: 2120 }, arrive: { x: 260, y: 1150 },
      label: '백합 순례길 ▶', labelAt: { x: 3230, y: 1800 } },
  ],
  interactables: [],
};
