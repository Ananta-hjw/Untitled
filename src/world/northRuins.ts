import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 북쪽 유적 · 외곽 회랑 (7장 「북쪽 유적의 문」, docs/story-part2.md 제7장). 로웬 마을 북쪽 문 밖, 숲이 삼킨 옛 유적의 바깥 채.
 *
 *  - 남쪽: 숲 사이의 앞뜰(COURT). 표식이 새겨진 석비와, 나중에 베르넬이 모닥불을 피우는 자리.
 *  - 가운데: 서쪽·가운데·동쪽 회랑 셋이 나란히 있다. 석판이 하나씩 있다. 서쪽 회랑은 앞뜰에서 바로 들어가고,
 *    서쪽과 가운데 사이의 길(BEETLE_PASS)은 딱정벌레가 쌓은 돌더미가 막는다(메인 2에서 치운다).
 *    동쪽 회랑과 앞뜰 사이의 쇠창살 문(PULLEY_GATE)은 안쪽 도르래로 한 번 열면 지름길이 된다.
 *  - 북쪽: 돌문(STONE_DOOR)이 선 단. 돌문 앞에 돌아가는 석상 셋이 있고, 서쪽 끝에 우물 돋을새김, 동쪽 끝에 산길이 있다.
 *
 * 바닥 원화는 3432×2288, 벽과 퀘스트 소품은 독립 원화로 놓는다(world/stages/northRuins.ts).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const NORTH_RUINS = 'north-ruins-outer' as const;

/** 마을 북쪽 문에서 올라와 서는 자리 */
export const RUINS_ENTRY: Point = { x: 1716, y: 2070 };

// ---------------------------------------------------------------- 돌벽

/** 벽 두께의 절반 */
const HALF = 22;
/** 세로 벽 옆에 선 사람의 몸이 벽에 파묻히지 않게 두는 여유 */
const SIDE_ROOM = 44;

/** 회랑의 테두리: 앞뜰과 회랑의 경계(south), 회랑과 북쪽 단의 경계(middle), 북쪽 단의 끝(north) */
export const RUINS_FRAME = { left: 150, right: 3290, north: 260, middle: 860, south: 1560 } as const;
/** 회랑 사이의 세로 벽 */
export const HALL_DIVIDERS = { west: 1120, east: 2280 } as const;
/** 앞뜰에서 서쪽 회랑으로 들어가는 무너진 입구 */
export const WEST_OPENING = { left: 480, right: 740 } as const;
/** 가운데 회랑에서 북쪽 단으로 오르는 입구 */
export const TERRACE_OPENING = { left: 1560, right: 1870 } as const;
/** 서쪽 회랑과 가운데 회랑 사이의 길. 돌더미가 막고 있다가 메인 2에서 치운다. */
export const BEETLE_PASS = { x: HALL_DIVIDERS.west, top: 1080, bottom: 1300 } as const;
/** 가운데 회랑과 동쪽 회랑 사이의 길 */
export const EAST_PASSAGE = { x: HALL_DIVIDERS.east, top: 1080, bottom: 1300 } as const;
/** 동쪽 회랑과 앞뜰 사이의 쇠창살 문 (안쪽 도르래로 연다) */
export const PULLEY_GATE = { left: 2620, right: 2840, y: RUINS_FRAME.south } as const;

export interface HorizontalWall { readonly y: number; readonly from: number; readonly to: number }
export interface VerticalWall { readonly x: number; readonly from: number; readonly to: number }

const { left, right, north, middle, south } = RUINS_FRAME;
export const HORIZONTAL_WALLS: readonly HorizontalWall[] = [
  { y: south, from: left, to: WEST_OPENING.left },
  { y: south, from: WEST_OPENING.right, to: PULLEY_GATE.left },
  { y: south, from: PULLEY_GATE.right, to: right },
  { y: middle, from: left, to: TERRACE_OPENING.left },
  { y: middle, from: TERRACE_OPENING.right, to: right },
  { y: north, from: left, to: right },
];
export const VERTICAL_WALLS: readonly VerticalWall[] = [
  { x: left, from: north, to: south },
  // 동쪽 벽은 북쪽 단에서 산길 쪽으로 무너져 있다(돌더미가 막는다).
  { x: right, from: north, to: south },
  { x: HALL_DIVIDERS.west, from: middle, to: BEETLE_PASS.top },
  { x: HALL_DIVIDERS.west, from: BEETLE_PASS.bottom, to: south },
  { x: HALL_DIVIDERS.east, from: middle, to: EAST_PASSAGE.top },
  { x: HALL_DIVIDERS.east, from: EAST_PASSAGE.bottom, to: south },
];

const span = (x: number, y: number, rx: number, ry: number): Obstacle => ({ x, y, rx, ry, shape: 'rect' });
const across = ({ y, from, to }: HorizontalWall): Obstacle => span((from + to) / 2, y, (to - from) / 2 + HALF, HALF);
const along = ({ x, from, to }: VerticalWall): Obstacle => span(x, (from + to) / 2, HALF + SIDE_ROOM, (to - from) / 2 + HALF);

/** 닫힌 동안만 막는 것들 (world/stages/northRuins.ts가 단계에 맞춰 놓는다) */
export const PASS_RUBBLE_FOOTPRINT: Obstacle =
  span(BEETLE_PASS.x, (BEETLE_PASS.top + BEETLE_PASS.bottom) / 2, HALF + SIDE_ROOM, (BEETLE_PASS.bottom - BEETLE_PASS.top) / 2);
export const PULLEY_GATE_FOOTPRINT: Obstacle =
  span((PULLEY_GATE.left + PULLEY_GATE.right) / 2, PULLEY_GATE.y, (PULLEY_GATE.right - PULLEY_GATE.left) / 2, HALF);

// ---------------------------------------------------------------- 이야기의 자리

/** 앞뜰의 석비 */
export const ENTRANCE_STELE: Point = { x: 1480, y: 1800 };
/** 서쪽 회랑에 나란히 선 석상들. 뒤의 둘이 메인 1에서 깨어난다(그 자리에 석상 병사가 선다). */
export const STATUE_ROW: readonly Point[] = [{ x: 380, y: 1130 }, { x: 560, y: 1130 }, { x: 740, y: 1130 }, { x: 920, y: 1130 }];
export const WAKING_STATUES: readonly number[] = [1, 2];
/** 회랑마다 하나씩, 북쪽 벽에 기댄 석판 셋 */
export const TABLETS: readonly Point[] = [{ x: 640, y: 925 }, { x: 1380, y: 925 }, { x: 2780, y: 925 }];
/** 도르래 (쇠창살 문 안쪽) */
export const PULLEY: Point = { x: 2920, y: 1450 };
/** 베르넬의 모닥불 (앞뜰, 쇠창살 문 앞) */
export const RUINS_CAMPFIRE: Point = { x: 2560, y: 1820 };
/** 북쪽 단의 돌문 */
export const STONE_DOOR: Point = { x: 1716, y: north + HALF };
/** 돌문 앞의 돌아가는 석상 셋 */
export const DOOR_STATUES: readonly Point[] = [{ x: 1180, y: 600 }, { x: 1716, y: 560 }, { x: 2250, y: 600 }];
/** 서쪽 끝의 우물 돋을새김과 동쪽 끝의 산길 (석상이 바라볼 곳) */
export const WELL_RELIEF: Point = { x: 420, y: north + HALF };
export const MOUNTAIN_ROAD: Point = { x: 3060, y: 470 };
export const CRACKED_WALL_LOOK = { x: 3190, y: 1180 } as const;
export const FAINT_WALL_LOOK = { x: 260, y: 640 } as const;
/** 도란이 부탁한 고대 광석 셋 (서브 「도란의 새 벼림」) */
export const ANCIENT_ORES: readonly Point[] = [{ x: 330, y: 1440 }, { x: 2060, y: 1450 }, { x: 3120, y: 1020 }];

// ---------------------------------------------------------------- 소품

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 앞뜰을 둘러싼 숲
  tree('oak', 190, 1880, 290), tree('pine', 470, 2130, 240), tree('oak', 820, 1960, 280), tree('pine', 1130, 2180, 230),
  tree('pine', 2170, 2170, 240), tree('oak', 2900, 2120, 290), tree('pine', 3180, 1860, 240), tree('oak', 2230, 1800, 250),
  { frame: 'sign', x: 1900, y: 2010, width: 80, label: '로웬 마을', footprint: { rx: 14, ry: 10 } },
  { frame: 'shrub', x: 1240, y: 1700, width: 120 }, { frame: 'shrub', x: 330, y: 1690, width: 120 },
  { frame: 'flowers', x: 1980, y: 1720, width: 60 }, { frame: 'flowers', x: 1040, y: 1800, width: 56 },
  // 무너진 벽의 돌과 회랑 안으로 자란 나무
  rock('rock', 800, 1640, 100), rock('boulders', 1010, 1450, 150), rock('rock', 1250, 1480, 90),
  tree('pine', 1960, 1010, 210), rock('rock', 2420, 1480, 100),
  { frame: 'shrub', x: 860, y: 1500, width: 110 }, { frame: 'shrub', x: 1530, y: 1500, width: 110 }, { frame: 'shrub', x: 3130, y: 1500, width: 110 },
  // 북쪽 단: 산길 어귀를 막은 돌더미와 비탈의 나무
  { ...rock('boulders', 3160, 420, 200), id: 'ruins-mountain-road' }, rock('rock', 3040, 380, 100),
  tree('pine', 760, 420, 220), tree('oak', 2640, 430, 260), rock('boulders', 920, 760, 150), rock('rock', 2480, 760, 100),
];

const look = (id: string, at: Point, label: string, text: string) =>
  ({ id, x: at.x, y: at.y, radius: 110, markerHeight: 130, inspect: { label, text } });

export const NORTH_RUINS_OUTER: GameMap = {
  id: NORTH_RUINS,
  name: '북쪽 유적 · 외곽 회랑',
  hint: '북쪽 유적 · 숲이 삼킨 옛 회랑',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [
    ...HORIZONTAL_WALLS.map(across), ...VERTICAL_WALLS.map(along),
    // 석비, 돌문, 석상과 도르래의 받침
    { x: ENTRANCE_STELE.x, y: ENTRANCE_STELE.y - 8, rx: 52, ry: 16 },
    ...STATUE_ROW.filter((_, i) => !WAKING_STATUES.includes(i)).map(p => ({ x: p.x, y: p.y - 6, rx: 36, ry: 15 })),
    ...DOOR_STATUES.map(p => ({ x: p.x, y: p.y - 6, rx: 40, ry: 16 })),
    { x: PULLEY.x, y: PULLEY.y - 6, rx: 36, ry: 13 },
  ],
  npcs: [],
  spawn: RUINS_ENTRY,
  enemies: [
    { key: 'frost-bat', x: 860, y: 1380 },
    { key: 'moss-statue', x: 1420, y: 1330 },
    { key: 'frost-bat', x: 2080, y: 1240 },
    { key: 'moss-statue', x: 3080, y: 1280 },
    { key: 'frost-bat', x: 700, y: 620 },
    { key: 'ward-beetle', x: 2700, y: 620 },
  ],
  exits: [
    { to: 'village-north', zone: { left: 1566, top: 2180, right: 1866, bottom: 2250 }, arrive: { x: 3076, y: 440 },
      label: '▼ 로웬 마을 북쪽', labelAt: { x: 1716, y: 2130 } },
  ],
  interactables: [
    look('ruins-cracked-wall', CRACKED_WALL_LOOK, '금이 간 돌벽',
      '벽 한가운데가 거미줄처럼 갈라져 있다. 틈으로 찬 바람이 새어 나온다. 칼로 두드려 봐도 끄떡없다. 한 번에 크게 내리칠 수 있다면 모를까.'),
    look('ruins-faint-wall', FAINT_WALL_LOOK, '희미한 문양의 벽',
      '벽에 문양이 있는 것 같은데, 눈을 가까이 대면 사라진다. 등불을 비춰도 보이지 않는다. 다른 빛이 필요한 것 같다.'),
  ],
};
