import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 연못골 뒷숲 (3장 서브 「카야의 덫」, docs/story-chapter3.md "서브 2").
 * 연못골 북쪽 끝에서 이어지는 작은 숲. 정원지기가 쓰러질 때 넘친 물이 숲 아래 옛 샘터로 빠져 고였다.
 * 3432×2288 바닥 원화를 원본 크기로 놓고 기존 나무와 바위를 소품으로 얹는다.
 * 덩굴이 자국, 물풀에 막힌 샘과 물꼬 둘, 물꼬를 튼 뒤의 개울은 전용 원화로 world/SideQuestStage.ts가 올린다.
 *
 *  - 남쪽 가운데 왼쪽: 연못골로 돌아가는 숲길 입구.
 *  - 숲길은 북동쪽으로 올라가 옛 샘터에 닿는다. 길가에 물풀 덩굴이가 끌고 간 젖은 자국이 이어진다.
 *  - 북쪽 가운데: 물풀에 막힌 옛 샘. 샘 앞마당이 덩굴이 무리를 버티는 자리(SPRING_ARENA)이고, 샘의 서쪽·동쪽에 막힌 물꼬가 있다.
 *  - 이 샘물은 연못으로 흘러들지 않는 아랫물이다(정원지기의 물길 셋과 이어지지 않는다).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 연못골에서 들어와 서는 자리 (남쪽 숲길 입구) */
export const BACKWOOD_ENTRY: Point = { x: 1150, y: 2040 };
/** 덩굴이 자국이 이어지는 숲길 (입구 → 샘터) */
export const BACKWOOD_TRAIL: readonly Point[] = [
  { x: 1150, y: 2250 }, { x: 1200, y: 1900 }, { x: 1520, y: 1520 }, { x: 1900, y: 1250 }, { x: 2150, y: 1060 },
];
/** 덩굴이 자국을 살펴보는 자리 (숲길 가운데) */
export const CREEPER_TRAIL: Point = { x: 1560, y: 1490 };
/** 물풀에 막힌 옛 샘 (그리는 크기). 들어갈 수 없는 물은 조금 안쪽까지만 막는다. */
export const SPRING = { x: 2150, y: 690, rx: 250, ry: 115 } as const;
const SPRING_BODY: Obstacle = { x: SPRING.x, y: SPRING.y, rx: 225, ry: 98 };
/** 샘을 살펴보는 자리 (남쪽 기슭) */
export const SPRING_SHORE: Point = { x: SPRING.x, y: SPRING.y + SPRING.ry + 60 };
/** 덩굴이 무리를 버티는 결계: 샘 앞마당. 위쪽 끝이 샘 기슭에 닿는다. */
export const SPRING_ARENA = { x: 2150, y: 960, rx: 520, ry: 290 } as const;
/** 샘에서 넘친 물을 개울로 흘려보내는 물꼬 둘 (서쪽 · 동쪽). 물풀이 막고 있다. */
export const SPRING_OUTLETS = {
  west: { x: SPRING.x - SPRING.rx - 70, y: SPRING.y + 60 },
  east: { x: SPRING.x + SPRING.rx + 70, y: SPRING.y + 60 },
} as const;
export type OutletId = keyof typeof SPRING_OUTLETS;
/** 물꼬를 튼 뒤 물이 흘러 나가는 개울 (물꼬 → 맵 가장자리, 장식) */
export const OUTLET_STREAMS: Record<OutletId, readonly Point[]> = {
  west: [SPRING_OUTLETS.west, { x: 1500, y: 820 }, { x: 900, y: 760 }, { x: 0, y: 820 }],
  east: [SPRING_OUTLETS.east, { x: 2900, y: 860 }, { x: 3200, y: 1100 }, { x: 3432, y: 1180 }],
};

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 숲 (숲길과 샘터, 개울이 지날 자리는 비운다)
  tree('pine', 150, 320, 240), tree('oak', 560, 420, 300), tree('pine', 1050, 250, 230), tree('oak', 1500, 380, 280),
  tree('pine', 2800, 300, 230), tree('oak', 3200, 480, 300), tree('pine', 3300, 1500, 230), tree('oak', 2950, 1900, 300),
  tree('pine', 2400, 2050, 230), tree('oak', 1900, 2150, 280), tree('pine', 300, 1300, 230), tree('oak', 520, 1800, 300),
  tree('pine', 160, 2150, 220), tree('oak', 900, 1150, 280), tree('pine', 2650, 1500, 230), tree('oak', 3000, 1300, 260),
  rock('boulders', 760, 1500, 170), rock('rock', 2550, 1750, 100), rock('rock', 1700, 1850, 90),
  // 샘터 둘레의 옛 돌 테두리
  rock('rock', SPRING.x - 140, SPRING.y - SPRING.ry - 30, 100), rock('rock', SPRING.x + 170, SPRING.y - SPRING.ry - 20, 110),
  { frame: 'shrub', x: 1450, y: 1150, width: 110, footprint: { rx: 44, ry: 19 } },
  { frame: 'shrub', x: 2800, y: 1150, width: 110, footprint: { rx: 44, ry: 19 } },
  { frame: 'stump', x: 1800, y: 1650, width: 100, footprint: { rx: 36, ry: 16 } },
  { frame: 'sign', x: SPRING.x - 360, y: SPRING.y + 230, width: 80, label: '옛 샘터', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 1330, y: 2150, width: 78, label: '연못골', footprint: { rx: 14, ry: 10 } },
  // 23장 희미한 빛으로 여는 물안개 속 흐릿한 돌문
  { id: 'backwood-light-arch', frame: 'cracked-wall', texture: 'backwood-light-arch-closed', x: 1900, y: 220, width: 240,
    footprint: { rx: 94, ry: 32, offsetY: -16, shape: 'rect' } },
];

export const POND_BACKWOOD: GameMap = {
  id: 'pond-backwood',
  waterPuddles: true,
  name: '연못골 뒷숲',
  hint: '연못골 뒷숲 · 옛 샘터로 가는 숲길',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [SPRING_BODY],
  npcs: [],
  spawn: BACKWOOD_ENTRY,
  enemies: [
    // 숲길 둘레: 물풀 덩굴이와 샘물 달팽이 (샘터 결계 자리는 비운다)
    { key: 'pondweed-creeper', x: 700, y: 900 }, { key: 'pondweed-creeper', x: 2900, y: 1650 },
    { key: 'spring-snail', x: 600, y: 1550 }, { key: 'spring-snail', x: 3000, y: 700 },
    { key: 'shoal-toad', x: 2100, y: 1800 },
  ],
  exits: [
    { to: 'pond-village', zone: { left: 1000, top: 2180, right: 1300, bottom: 2250 }, arrive: { x: 980, y: 270 },
      label: '▼ 연못골', labelAt: { x: 1150, y: 2140 } },
  ],
  interactables: [{
    id: 'backwood-light-arch', x: 1900, y: 275, radius: 95, markerHeight: 110,
    inspect: { label: '물안개 속 흐릿한 돌문', text: '물안개 사이로 오래된 돌문 윤곽이 흐릿하게 비친다. 손을 대면 바위처럼 막혀 있다.' },
  }],
};
