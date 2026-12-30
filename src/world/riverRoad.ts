import { foundryTexture } from './abandonedFoundry.ts';
import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 강가 길 (3장 메인 1 「흰 꽃 표식」, docs/story-chapter3.md "3장 맵 구성").
 * 동쪽 강변의 숲길에서 이어져, 동쪽 지류를 거슬러 버들목까지 가는 동서로 긴 길이다.
 * 4800×2400 바닥(src/assets/maps/river-road/ground*.webp)을 원본 크기로 놓고, 아래 좌표는 그 위의 월드 픽셀이다.
 * 서쪽은 숲, 북쪽 가운데는 지류와 바위 여울(건너편은 오를 수 없는 바위 고원), 남쪽 가운데는 넓은 풀밭(순례자 무리),
 * 동쪽은 자갈 둑(물빛 까치)과 남동쪽의 옛 이정표 공터(떠돌이 추)다. 물과 고원에는 들어갈 수 없다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

const WIDTH = 4800;
const HEIGHT = 2400;

/** 동쪽 강변에서 들어와 서는 자리 (서쪽 흙길 끝) */
export const RIVER_ROAD_FROM_BANK: Point = { x: 220, y: 1240 };
/** 발자국이 물속으로 사라지는 바위 여울 가장자리 */
export const FORD_FOOTPRINTS: Point = { x: 2480, y: 1060 };
export const WHITE_FLOWER_STONE_TEXTURE = 'river-road-white-flower-stone';
export const WHITE_FLOWER_STAFF_TEXTURE = 'river-road-white-flower-staff';
/** 여울가 이끼 바위의 바닥 접점 */
export const WHITE_FLOWER_STONE: Point = { x: 3260, y: 1050 };
/** 마물에게 둘러싸인 순례자 무리가 모인 풀밭 가운데 */
export const PILGRIM_CAMP: Point = { x: 2700, y: 1900 };
/** 옛 이정표가 서 있는 돌 테두리 공터 */
export const OLD_WAYMARKER: Point = { x: 3930, y: 2060 };

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: frame === 'oak' ? { rx: Math.round(width * .11), ry: Math.round(width * .07) } : { rx: Math.round(width * .12), ry: Math.round(width * .085) } });
const bush = (x: number, y: number, width = 110): VillageProp => ({ frame: 'shrub', x, y, width, footprint: { rx: Math.round(width * .4), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 서쪽 숲 가장자리 (흙길 입구는 비운다)
  tree('pine', 430, 360, 220), tree('oak', 520, 820, 300), tree('pine', 430, 1010, 200),
  tree('oak', 470, 1620, 320), tree('pine', 520, 2060, 230), tree('pine', 860, 2290, 220),
  bush(700, 1050), bush(760, 1500, 120),
  // 숲에서 지류로 넘어가는 언덕
  tree('oak', 1180, 380, 280), tree('pine', 1500, 2250, 220), tree('oak', 2050, 2300, 300),
  // 동쪽 강변에서 본 자국이 강가 길 여울까지 이어진다.
  { frame: 'ford-beast-tracks', texture: foundryTexture('ford-beast-tracks'), x: 2300, y: 1250, width: 215, depth: -50 },
  { frame: 'ford-beast-tracks', texture: foundryTexture('ford-beast-tracks'), x: FORD_FOOTPRINTS.x, y: 1155, width: 270, depth: -50 },
  // 여울가 바위와 이끼 바위(흰 꽃 표식)
  { frame: 'white-flower-stone', texture: WHITE_FLOWER_STONE_TEXTURE, ...WHITE_FLOWER_STONE, width: 170, footprint: { rx: 74, ry: 28 } },
  { frame: 'rock', x: 2180, y: 1070, width: 90, footprint: { rx: 34, ry: 15 } },
  // 남쪽 풀밭 둘레와 옛 이정표 공터
  tree('oak', 3300, 2290, 300), bush(3460, 1640, 120), tree('pine', 4600, 2250, 230), tree('oak', 4620, 1820, 280),
  { frame: 'sign', x: OLD_WAYMARKER.x, y: OLD_WAYMARKER.y - 40, width: 84, label: '옛 이정표', footprint: { rx: 15, ry: 11 } },
  // 길 끝의 안내판
  { frame: 'sign', x: 360, y: 1070, width: 78, label: '동쪽 강변', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 4560, y: 1300, width: 78, label: '버들목', footprint: { rx: 14, ry: 10 } },
  // 18장 도약 점프로 건너는 끊긴 옛 돌다리
  { id: 'river-broken-span', frame: 'cracked-wall', texture: 'river-broken-span-closed', x: 2650, y: 990, width: 270,
    footprint: { rx: 106, ry: 34, offsetY: -16, shape: 'rect' } },
];

export const RIVER_ROAD: GameMap = {
  id: 'river-road',
  name: '강가 길',
  hint: '강가 길 · 지류를 거슬러 오르면 버들목이에요',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 0, top: 60, right: 4780, bottom: 2370 },
  // 서쪽 숲 가장자리 → 지류의 남쪽 강둑(여울 바위 앞) → 동쪽 자갈 둑 → 남쪽 끝. 물·고원은 밖이다.
  walkPolygon: [
    390, 60, 1290, 60, 1410, 270, 1620, 600, 1920, 810, 2150, 950, 2350, 1010, 3000, 1010, 3300, 1000,
    3480, 960, 3900, 960, 4300, 880, 4780, 810, 4780, 2370, 390, 2370, 390, 1380, 0, 1380, 0, 1100, 390, 1100,
  ],
  props: PROPS,
  buildings: [],
  npcs: [],
  spawn: RIVER_ROAD_FROM_BANK,
  enemies: [
    // 서쪽 숲: 여울 두꺼비와 물방울 버섯
    { key: 'shoal-toad', x: 900, y: 600 }, { key: 'shoal-toad', x: 1150, y: 1800 }, { key: 'waterdrop-mushroom', x: 760, y: 1900 },
    // 지류와 길: 여울 미끄럼이
    { key: 'shoal-glider', x: 1900, y: 1300 }, { key: 'shoal-glider', x: 3500, y: 1500 },
    // 동쪽 자갈 둑: 물빛 까치 (순례자의 지팡이를 물고 갔다)
    { key: 'water-magpie', x: 3450, y: 1130 }, { key: 'water-magpie', x: 3700, y: 1060 }, { key: 'water-magpie', x: 3880, y: 1190 },
    // 옛 이정표 공터: 떠돌이 추
    { key: 'drifting-weight', x: 3780, y: 2000 }, { key: 'drifting-weight', x: 4120, y: 2160 },
  ],
  exits: [
    { to: 'east-bank', zone: { left: 0, top: 1100, right: 70, bottom: 1380 }, arrive: { x: 1330, y: 480 },
      label: '◀ 동쪽 강변', labelAt: { x: 200, y: 1080 } },
    { to: 'willow-village', zone: { left: 4720, top: 1330, right: 4780, bottom: 1540 }, arrive: { x: 220, y: 1600 },
      label: '버들목 ▶', labelAt: { x: 4560, y: 1560 } },
  ],
  interactables: [
    {
      id: 'river-broken-span',
      x: 2650,
      y: 1050,
      radius: 110,
      markerHeight: 100,
      inspect: {
        label: '끊긴 옛 돌다리',
        text: '지류 건너편으로 이어지던 옛 돌다리가 중간부터 무너져 있다. 강 너머 숲에 무언가 보이지만, 지금 걸음으로는 뛰어넘기엔 너무 멀다.',
      },
    },
  ],
};
