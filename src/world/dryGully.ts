import type { GameMap, Point } from './maps.ts';
import { PATROL_FIRE } from './plateauFoot.ts';

export const DRY_GULLY = 'dry-gully' as const;
export const GULLY_SIZE = { width: 1024, height: 1536 } as const;
export const GULLY_DOOR = { x: PATROL_FIRE.x + 202, y: 560 };
export const GULLY_ENTRY: Point = { x: 510, y: 1370 };
export const GULLY_STAIR: Point = { x: 605, y: 325 };
export const GULLY_LEDGE: Point = { x: 639, y: 525 };
export const GULLY_LEDGE_ID = 'dry-gully-ledge';

const COVER = [
  { x: 350, y: 1180, width: 150 }, { x: 620, y: 1110, width: 156 },
  { x: 310, y: 940, width: 154 }, { x: 570, y: 850, width: 171 },
  { x: 380, y: 726, width: 160 },
];

export const DRY_GULLY_MAP: GameMap = {
  id: DRY_GULLY,
  name: '마른 물골',
  hint: '마른 물골 · 물이 빠진 골을 따라 위로 올라가 보자',
  artBounds: { left: 0, top: 0, right: GULLY_SIZE.width, bottom: GULLY_SIZE.height },
  bounds: { left: 230, top: 300, right: 766, bottom: 1504 },
  walkPolygon: [380, 1504, 300, 1340, 298, 1200, 253, 1050, 230, 880, 274, 710, 346, 550, 443, 389, 510, 300,
    731, 300, 766, 382, 727, 525, 642, 745, 646, 905, 704, 1075, 733, 1210, 728, 1360, 665, 1504],
  props: COVER.map(at => ({
    frame: 'boulders', ...at, footprint: { rx: at.width * 0.33, ry: at.width * 0.14 },
  })),
  buildings: [], npcs: [], enemies: [], exits: [],
  spawn: GULLY_ENTRY,
  interactables: [
    { id: 'dry-gully-exit', x: 510, y: 1470, radius: 105, markerHeight: 70,
      enter: { to: 'plateau-foot', at: { x: GULLY_DOOR.x - 45, y: GULLY_DOOR.y + 100 }, label: '벽 밑 길' } },
    { id: 'dry-gully-broken-stair', ...GULLY_STAIR, y: GULLY_STAIR.y + 49, radius: 100, markerHeight: 116,
      inspect: { label: '끊긴 돌계단', text: '이끼 밑 첫 단에 그라벤의 도장이 보인다. 계단 중간이 무너져 건널 수 없다.' } },
  ],
};
