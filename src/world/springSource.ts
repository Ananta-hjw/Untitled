import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { Arena } from '../combat/bossArena.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 샘의 근원 (5장 메인 2 「흐려진 샘」, docs/story-chapter5.md).
 * 치유원 마당 북쪽 뒤편, 하얀 샘 물이 솟는 근원의 연못. 연못에서 물길 셋이 서쪽·동쪽·남동쪽으로 흘러 치유원으로 내려가는데,
 * 물이 흐려지며 물길마다 검은 뿌리가 박혔다. 연못 한가운데 뿌리를 내린 것이 중간 보스 「거듭 피어나는 수련 어미」다.
 * 전용 바닥 그림이 아직 없어 공용 바닥을 옅은 물풀빛으로 물들이고, 연못·물길·뿌리·맑아진 샘은 연출(world/stages/whiteSpring.ts)이 코드로 그린다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 치유원 마당에서 올라와 서는 자리 (남쪽) */
export const SPRING_FROM_HOSPICE: Point = { x: 1716, y: 2050 };
/** 근원의 연못 (바닥 타원, 들어갈 수 없다) */
export const SOURCE_POND = { x: 1716, y: 640, rx: 360, ry: 170 } as const;
/** 수련 어미의 결계 (연못 남쪽 기슭 앞마당, 위쪽 끝이 연못 기슭에 닿는다) */
export const LOTUS_ARENA: Arena = { x: 1716, y: 1130, rx: 728, ry: 403 };
/** 수련 어미가 솟아오르는 연못 남쪽 기슭 (거듭 피어나기 때 이 자리로 물러나 가라앉는다) */
export const LOTUS_RISE: Point = { x: 1716, y: 870 };
/** 봉오리가 심기는 연못가 자리 (결계 안) */
export const BUD_POINTS: readonly Point[] = [
  { x: 1240, y: 920 }, { x: 2190, y: 920 }, { x: 1460, y: 1010 }, { x: 1970, y: 1010 },
  { x: 1150, y: 1180 }, { x: 2280, y: 1180 }, { x: 1560, y: 1300 }, { x: 1880, y: 1300 },
];
/** 물길 셋에 박힌 검은 뿌리 (살펴보기, 단계 4~6): 서쪽, 동쪽, 남동쪽 */
export const SPRING_ROOTS: readonly Point[] = [{ x: 520, y: 1250 }, { x: 2950, y: 1150 }, { x: 2700, y: 1850 }];
/** 물길: 연못 기슭에서 뿌리까지 (그림만, 걸어 다닐 수 있다) */
export const SPRING_CHANNELS: readonly (readonly Point[])[] = [
  [{ x: 1380, y: 700 }, { x: 1000, y: 820 }, { x: 700, y: 1050 }, SPRING_ROOTS[0]!],
  [{ x: 2060, y: 690 }, { x: 2450, y: 780 }, { x: 2780, y: 960 }, SPRING_ROOTS[1]!],
  [{ x: 1990, y: 770 }, { x: 2300, y: 1250 }, { x: 2520, y: 1600 }, SPRING_ROOTS[2]!],
];
/** 흐려진 물에서 자라난 권속 셋 (단계 3): 근원으로 가는 길목 */
export const CLOUDED_FOES: readonly Point[] = [{ x: 800, y: 1550 }, { x: 2650, y: 1500 }, { x: 1716, y: 1750 }];
/** 수련 어미가 쓰러진 뒤 미렐이 샘가에 주저앉아 숨을 고르는 자리 (단계 8) */
export const MIREL_AT_SPRING: Point = { x: 1560, y: 900 };

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 연못 뒤(북쪽) 숲과 바위 벼랑, 가장자리 숲 (결계와 물길 끝은 비운다)
  tree('pine', 300, 380, 230), tree('oak', 900, 300, 290), tree('pine', 1250, 260, 220), tree('pine', 2200, 260, 220),
  tree('oak', 2600, 300, 290), tree('pine', 3150, 420, 230), tree('oak', 200, 1700, 280), tree('pine', 3250, 1700, 230),
  tree('oak', 800, 2100, 270), tree('pine', 2600, 2120, 230), tree('oak', 3050, 2050, 260),
  rock('boulders', 1716, 330, 260), rock('rock', 330, 900, 110), rock('rock', 3150, 900, 100), rock('rock', 1150, 1950, 90),
  { frame: 'flowers', x: 1000, y: 1500, width: 60 }, { frame: 'flowers', x: 2450, y: 1650, width: 60 },
  { frame: 'shrub', x: 600, y: 700, width: 120 }, { frame: 'shrub', x: 2900, y: 680, width: 120 },
];

const POND: Obstacle = { x: SOURCE_POND.x, y: SOURCE_POND.y, rx: SOURCE_POND.rx, ry: SOURCE_POND.ry };

export const SPRING_SOURCE: GameMap = {
  id: 'spring-source',
  name: '샘의 근원',
  hint: '샘의 근원 · 하얀 샘 물이 솟는 연못, 물이 흐리다',
  bounds: { left: 40, top: 80, right: 3392, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [POND],
  npcs: [],
  groundTint: 0xdfeadf,
  spawn: SPRING_FROM_HOSPICE,
  enemies: [
    { key: 'spring-snail', x: 600, y: 1400 }, { key: 'pondweed-creeper', x: 2950, y: 1450 },
    { key: 'shoal-toad', x: 500, y: 1900 }, { key: 'spring-snail', x: 3000, y: 1900 },
    { key: 'pondweed-creeper', x: 700, y: 560 }, { key: 'shoal-toad', x: 2800, y: 560 },
  ],
  exits: [
    { to: 'white-spring-hospice', zone: { left: 1580, top: 2180, right: 1850, bottom: 2250 }, arrive: { x: 2600, y: 300 },
      label: '▼ 하얀 샘 치유원', labelAt: { x: 1716, y: 2150 } },
  ],
  interactables: [],
};
