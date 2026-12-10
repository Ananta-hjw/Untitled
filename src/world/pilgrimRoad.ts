import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 순례자 길 (3장 메인 3 「시들지 않는 정원」, docs/story-chapter3.md "3장 맵 구성").
 * 버들목 남동쪽에서 연못골까지 이어지는 옛 순례 길. 3432×2288 바닥(src/assets/maps/pilgrim-road/ground*.webp)을
 * 원본 크기로 놓고, 옛 역참 터에는 무너진 돌담과 역참 흔적 소품을 배치한다.
 * 왼쪽 위에서 버들목으로, 오른쪽 가운데에서 연못골로 이어진다. 가운데 아래의 옛 역참 터는 돌 파수꾼이 지켜,
 * 순례자들은 북쪽으로 돌아가는 새 길을 걷는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

const WIDTH = 3432;
const HEIGHT = 2288;

export const PILGRIM_WALL_A_TEXTURE = 'pilgrim-ruined-wall-a';
export const PILGRIM_WALL_B_TEXTURE = 'pilgrim-ruined-wall-b';
export const PILGRIM_REMNANT_TEXTURE = 'pilgrim-station-remnant';

/** 버들목에서 들어와 서는 자리 (왼쪽 위 길 입구) */
export const PILGRIM_ROAD_FROM_WILLOW: Point = { x: 330, y: 210 };
/** 연못골에서 돌아와 서는 자리 (오른쪽 길 끝) */
export const PILGRIM_ROAD_FROM_POND: Point = { x: 3240, y: 1150 };
/** 바닥에 그리는 흙길 (버들목 → 연못골) */
export const PILGRIM_PATH: readonly Point[] = [
  { x: 320, y: 0 }, { x: 400, y: 380 }, { x: 860, y: 700 }, { x: 1480, y: 860 }, { x: 2100, y: 960 },
  { x: 2700, y: 1080 }, { x: 3432, y: 1150 },
];
/** 돌 파수꾼이 지키는 옛 역참 터 (무너진 돌 테두리) */
export const OLD_STATION_RUIN: Point = { x: 1800, y: 1600 };

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 길 양옆의 숲 가장자리 (길과 옛 역참 터는 비운다)
  tree('pine', 120, 520, 230), tree('oak', 160, 1100, 300), tree('pine', 260, 1700, 220), tree('oak', 520, 2150, 300),
  tree('pine', 760, 250, 220), tree('oak', 1150, 330, 280), tree('pine', 1700, 300, 230), tree('oak', 2250, 420, 300),
  tree('pine', 2900, 350, 220), tree('oak', 3250, 560, 280), tree('pine', 3300, 1750, 230), tree('oak', 2950, 2150, 300),
  tree('pine', 1150, 1400, 220), tree('oak', 2600, 1500, 280), tree('pine', 1250, 2150, 220),
  rock('boulders', 680, 1050, 170), rock('rock', 2400, 760, 100), rock('rock', 3000, 1380, 90),
  // 옛 역참 터: 무너진 돌담·기둥, 역참 흔적, 이정표
  { frame: 'pilgrim-ruined-wall-a', texture: PILGRIM_WALL_A_TEXTURE, x: 1490, y: 1480, width: 250, footprint: { rx: 105, ry: 24, shape: 'rect' } },
  { frame: 'pilgrim-station-remnant', texture: PILGRIM_REMNANT_TEXTURE, x: 2040, y: 1495, width: 260, footprint: { rx: 104, ry: 28, shape: 'rect' } },
  { frame: 'pilgrim-ruined-wall-b', texture: PILGRIM_WALL_B_TEXTURE, x: 1360, y: 1920, width: 220, footprint: { rx: 84, ry: 26, shape: 'rect' } },
  { frame: 'pilgrim-ruined-wall-a', texture: PILGRIM_WALL_A_TEXTURE, x: 2010, y: 1960, width: 230, footprint: { rx: 96, ry: 24, shape: 'rect' } },
  { frame: 'sign', x: OLD_STATION_RUIN.x, y: OLD_STATION_RUIN.y - 230, width: 84, label: '옛 역참 길', footprint: { rx: 15, ry: 11 } },
  { frame: 'flowers', x: 1980, y: 1000, width: 64 }, { frame: 'flowers', x: 2860, y: 1160, width: 60 },
  // 길 끝의 안내판
  { frame: 'sign', x: 520, y: 200, width: 78, label: '버들목', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 3200, y: 1000, width: 78, label: '연못골', footprint: { rx: 14, ry: 10 } },
];

export const PILGRIM_ROAD: GameMap = {
  id: 'pilgrim-road',
  name: '순례자 길',
  hint: '순례자 길 · 흰 꽃을 단 이들이 걷는 옛 길',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 40, top: 0, right: WIDTH, bottom: 2250 },
  props: PROPS,
  buildings: [],
  npcs: [],
  spawn: PILGRIM_ROAD_FROM_WILLOW,
  enemies: [
    // 길가: 물빛 까치와 샘물 달팽이
    { key: 'water-magpie', x: 1250, y: 560 }, { key: 'water-magpie', x: 2700, y: 480 },
    { key: 'spring-snail', x: 900, y: 1250 }, { key: 'spring-snail', x: 2350, y: 1250 },
    // 옛 역참 터: 돌 파수꾼과 떠돌이 추
    { key: 'stone-sentry', x: OLD_STATION_RUIN.x - 120, y: OLD_STATION_RUIN.y }, { key: 'stone-sentry', x: OLD_STATION_RUIN.x + 160, y: OLD_STATION_RUIN.y + 60 },
    { key: 'drifting-weight', x: 2150, y: 680 }, { key: 'drifting-weight', x: 2400, y: 1900 },
  ],
  exits: [
    { to: 'willow-village', zone: { left: 160, top: 0, right: 480, bottom: 70 }, arrive: { x: 3200, y: 2990 },
      label: '▲ 버들목', labelAt: { x: 330, y: 110 } },
    { to: 'pond-village', zone: { left: 3370, top: 980, right: 3432, bottom: 1320 }, arrive: { x: 230, y: 1540 },
      label: '연못골 ▶', labelAt: { x: 3230, y: 1310 } },
  ],
  interactables: [],
};
