import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';
import { willowTexture } from './willowVillage.ts';

/**
 * 버들밭 (3장 메인 1 「꽃 자국」, docs/story-chapter3.md "3장 맵 구성").
 * 버들목 북쪽의 강가 풀밭 사냥터. 3072×2048 바닥(src/assets/maps/willow-field/ground.webp)을 원본 크기로 놓는다.
 * 고리 모양 흙길이 풀밭을 돌고, 동쪽은 자갈 둑과 강물(들어갈 수 없다), 왼쪽 위 가운데의 잿빛으로 바랜 풀밭이
 * 아린이 부식 권속에게 다친 자리다. 남쪽 길로 버들목에 돌아간다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

const WIDTH = 3072;
const HEIGHT = 2048;

/** 버들목에서 들어와 서는 자리 (남쪽 길) */
export const WILLOW_FIELD_ENTRY: Point = { x: 1250, y: 1880 };
/** 아린이 다친 잿빛 풀밭 */
export const ASHEN_PATCH: Point = { x: 1100, y: 900 };
export const ASHEN_WILLOW_STUMP = 'willow-field-ashen-willow-stump';

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const willowTree = (x: number, y: number, width: number): VillageProp =>
  ({ frame: 'willow-tree', texture: willowTexture('willow-tree'), x, y, width, footprint: { rx: Math.round(width * .12), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  // 강가 버드나무와 숲 가장자리
  willowTree(1400, 760, 320), willowTree(760, 1220, 300), willowTree(2140, 1500, 320),
  tree('pine', 300, 400, 220), tree('pine', 2000, 250, 220), tree('oak', 520, 1820, 260),
  { frame: 'ashen-willow-stump', texture: ASHEN_WILLOW_STUMP, x: ASHEN_PATCH.x + 90, y: ASHEN_PATCH.y + 40, width: 110, footprint: { rx: 40, ry: 18 } },
  { frame: 'sign', x: 1490, y: 1880, width: 78, label: '버들목', footprint: { rx: 14, ry: 10 } },
  // 시간 감속(43장) 시간제한 석문
  { id: 'willow-time-gate', frame: 'cracked-wall', texture: 'willow-time-gate-closed', x: 1150, y: 185, width: 220, footprint: { rx: 90, ry: 34 } },
];

export const WILLOW_FIELD: GameMap = {
  id: 'willow-field',
  name: '버들밭',
  hint: '버들밭 · 강가의 축축한 풀밭',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 190, top: 100, right: 2500, bottom: 2048 },
  // 북쪽·서쪽 숲 가장자리 안쪽, 동쪽 자갈 둑까지. 남쪽은 버들목으로 가는 길만 열려 있다.
  walkPolygon: [
    200, 110, 2380, 110, 2260, 500, 2200, 900, 2240, 1300, 2400, 1700, 2480, 1960,
    1400, 1960, 1400, 2048, 1110, 2048, 1110, 1960, 600, 1960, 200, 1700,
  ],
  props: PROPS,
  buildings: [],
  npcs: [],
  spawn: WILLOW_FIELD_ENTRY,
  enemies: [
    { key: 'shoal-glider', x: 700, y: 700 }, { key: 'shoal-glider', x: 1800, y: 1100 },
    { key: 'shoal-toad', x: 1900, y: 500 }, { key: 'shoal-toad', x: 600, y: 1500 },
    { key: 'spring-snail', x: 1900, y: 1450 },
  ],
  exits: [
    { to: 'willow-village', zone: { left: 1110, top: 1990, right: 1400, bottom: 2048 }, arrive: { x: 1770, y: 210 },
      label: '▼ 버들목', labelAt: { x: 1250, y: 1960 } },
  ],
  interactables: [
    {
      id: 'willow-time-gate',
      x: 1150,
      y: 240,
      radius: 115,
      markerHeight: 130,
      inspect: {
        label: '빠르게 닫히는 옛 석문',
        text: '발판이 밟히자마자 눈 깜짝할 새 돌문이 닫혀 버린다. 주변 흐름을 늦출 수 있어야 안으로 들어갈 수 있겠다.',
      },
    },
  ],
};
