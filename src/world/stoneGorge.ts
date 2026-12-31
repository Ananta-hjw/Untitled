import type { Arena } from '../combat/bossArena.ts';
import { KNOCK_GAPS, TRAPPED_AT } from '../story/stoneKnock.ts';
import { GRABEN_CAMP } from './grabenCamp.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import { GORGE_CLIFF_TEXTURES } from './pilgrimGorge.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 바위 협곡 (13장 「받침돌 하나」, docs/story-part3.md 제13장). 성벽 밖 야영지에서 북동쪽으로 두어 시간, 그라벤의 석공들이 돌을 떠 오는 채석장.
 *
 *  - 북쪽 절벽: 서쪽에 막아 둔 옛 갱도(MINE_WALL), 가운데에 무너진 갱도 입구의 돌 더미(두드림 퍼즐, story/stoneKnock.ts)
 *  - 서남쪽: 떠 놓은 돌들이 놓인 석공의 일터(결 읽기 GRAIN_STONE_SPOTS, 돌탑 TOWER_SPOT)
 *  - 동쪽 빈터: 웅크린 돌 언덕(HILL)과, 돌을 껴입는 자의 결계(STONE_CLAD_ARENA)
 *
 * 바닥은 tools/build_chapter_thirteen_ground.py가 협곡 전용 질감 원화를 1:1로 조합한다(길 좌표를 맞춘다).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const STONE_GORGE = 'stone-gorge' as const;
export const OLD_MINE = 'old-mine' as const;

export const GORGE_FROM_CAMP: Point = { x: 270, y: 1750 };
/** 야영지로 돌아가 서는 자리 */
export const CAMP_FROM_GORGE: Point = { x: 2860, y: 860 };

/** 이 위로는 절벽이다 */
export const CLIFF_FOOT = 478;
/** 막아 둔 옛 갱도의 금 간 벽 */
export const MINE_WALL: Point = { x: 700, y: 540 };
export const MINE_WALL_FRONT: Point = { x: 700, y: 578 };
/** 금 간 벽을 연 뒤 안으로 들어가는 자리와, 나와서 서는 자리 */
export const GORGE_FROM_MINE: Point = { x: 700, y: 760 };

/** 무너진 갱도 입구: 갇힌 사람들과 말이 통하는 틈 */
export const NARROW_GAP: Point = { x: TRAPPED_AT.x, y: TRAPPED_AT.y };
/** 떠 놓은 돌 셋 (결 읽기) */
export const GRAIN_STONE_SPOTS: readonly Point[] = [{ x: 760, y: 1130 }, { x: 1090, y: 1210 }, { x: 820, y: 1430 }];
/** 받침돌과 똑같이 속까지 성한 통돌 (결 읽기의 끝에 쳐 본다) */
export const WHOLE_STONE: Point = { x: 1080, y: 1390 };
/** 돌탑 내기를 하는 자리 */
export const TOWER_SPOT: Point = { x: 1180, y: 1560 };

/** 웅크린 돌 언덕 */
export const HILL: Point = { x: 2480, y: 1430 };
export const STONE_CLAD_ARENA: Arena = { x: 2380, y: 1560, rx: 728, ry: 403 };
/** 싸움이 끝나고 돌을 다 잃은 놈이 쓰러진 자리 */
export const FALLEN_AT: Point = { x: 2480, y: 1470 };

const cliffRow = (y: number, shift: number): VillageProp[] => Array.from({ length: 6 }, (_, i) =>
  ({ frame: 'cliff-straight', texture: GORGE_CLIFF_TEXTURES[(i + shift) % 2]!, x: 180 + shift * 320 + i * 660, y, width: 740 }));
const pine = (x: number, y: number): VillageProp => ({ frame: 'pine', x, y, width: 210, footprint: { rx: 31, ry: 21 } });
const rocks = (x: number, y: number, width = 190): VillageProp => ({ frame: 'boulders', x, y, width, footprint: { rx: Math.round(width * 0.4), ry: Math.round(width * 0.17) } });

const PROPS: VillageProp[] = [
  ...cliffRow(212, 1), ...cliffRow(340, 0), ...cliffRow(468, 1),
  rocks(330, 760), rocks(1040, 600, 170), rocks(2420, 700, 210), rocks(2950, 640), rocks(3210, 1040, 170), rocks(480, 2080, 220),
  rocks(1420, 2110), rocks(3230, 1980, 210), rocks(1560, 1420, 170),
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 3120, y: 860, width: 210, footprint: { rx: 46, ry: 25 } },
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 430, y: 1370, width: 200, footprint: { rx: 44, ry: 24 } },
  pine(170, 1180), pine(860, 2160), pine(2020, 2190), pine(2700, 2180), pine(3290, 1420), pine(200, 2140),
  { frame: 'sign', x: 360, y: 1580, width: 90, label: '채석장', footprint: { rx: 16, ry: 12 } },
  // 29장 허무로 여는 채석장 끝 잿빛 균열
  { id: 'gorge-void-rift', frame: 'cracked-wall', texture: 'gorge-void-rift-closed', x: 2700, y: 525, width: 240,
    footprint: { rx: 94, ry: 32, offsetY: -16, shape: 'rect' } },
];

export const STONE_GORGE_MAP: GameMap = {
  id: STONE_GORGE,
  name: '바위 협곡',
  hint: '바위 협곡 · 그라벤 석공들의 채석장',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2288 },
  bounds: { left: 50, top: CLIFF_FOOT + 22, right: 3382, bottom: 2230 },
  props: PROPS,
  buildings: [],
  npcs: [],
  // 틈 앞에 쌓인 돌 더미. 틈마다 바로 앞까지는 다가갈 수 있다.
  obstacles: KNOCK_GAPS.map(({ x, y }) => ({ x, y: y - 40, rx: 58, ry: 26 })),
  spawn: GORGE_FROM_CAMP,
  enemies: [
    // 서쪽 절반은 석공의 일터와 두드리는 자리라 비워 둔다.
    { key: 'ash-roller', x: 1500, y: 1960 }, { key: 'rock-shell', x: 1860, y: 1800 }, { key: 'cliff-hawk', x: 2280, y: 1270 },
    { key: 'ash-roller', x: 2740, y: 980 }, { key: 'cliff-hawk', x: 3000, y: 1280 }, { key: 'rock-shell', x: 2960, y: 1840 },
  ],
  exits: [
    { to: GRABEN_CAMP, zone: { left: 0, top: 1600, right: 110, bottom: 1900 }, arrive: CAMP_FROM_GORGE,
      label: '◀ 성벽 밖 야영지', labelAt: { x: 250, y: 1930 } },
  ],
  interactables: [{
    id: 'gorge-void-rift', x: 2700, y: 580, radius: 95, markerHeight: 110,
    inspect: { label: '채석장 끝 잿빛 틈', text: '절벽 끝에 검붉게 일렁이는 금이 길게 벌어져 있다. 보통 힘으로는 열 수 없는 낯선 결계다.' },
  }],
};

/** 금 간 벽을 깬 뒤 옛 갱도로 들어가는 자리 (13장이 열리면 world/stages/stoneGorge.ts가 내놓는다) */
export const MINE_ENTRY: Point = { x: 330, y: 760 };
export const MINE_DOOR: Interactable = {
  id: 'gorge-mine-door', ...MINE_WALL_FRONT, radius: 100, markerHeight: 200,
  enter: { to: OLD_MINE, at: MINE_ENTRY, label: '옛 갱도', inward: true },
};
