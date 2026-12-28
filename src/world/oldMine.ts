import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import { GORGE_FROM_MINE, MINE_ENTRY, OLD_MINE, STONE_GORGE } from './stoneGorge.ts';

/**
 * 옛 갱도 (13장 메인 3, docs/story-part3.md 제13장). 금이 가서 막아 두었던 갱도로, 무너진 채석장 갱도의 안쪽과 이어진다.
 *
 *   [ 어귀 ]─ 더미 ─[ 둘째 칸 ]─ 더미 ─[ 셋째 칸 ]─ 더미 ─[ 갇힌 석공들 ]
 *      └ 곁굴 (오래된 상자, world/hiddenCaches.ts)
 *
 * 걷는 넓이(MINE_FLOOR)는 tools/build_chapter_thirteen_ground.py의 바닥 그림과 같은 점을 쓴다. 더미와 셈의 규칙은 combat/ceilingHold.ts.
 */
export const MINE_FLOOR: readonly (readonly [number, number])[] = [
  [140, 610], [280, 540], [310, 330], [400, 250], [560, 250], [640, 330], [650, 530], [820, 580], [980, 500], [1180, 500],
  [1330, 580], [1480, 500], [1680, 500], [1820, 580], [1950, 470], [2130, 450], [2250, 560], [2290, 720], [2230, 880], [2100, 960],
  [1950, 940], [1820, 860], [1680, 940], [1480, 940], [1330, 860], [1180, 940], [980, 940], [820, 860], [650, 940], [420, 930], [240, 880], [140, 790],
];

/** 갱도를 막은 더미 셋 (서쪽에서 동쪽으로) */
export const HEAP_SPOTS: readonly Point[] = [{ x: 830, y: 720 }, { x: 1340, y: 720 }, { x: 1830, y: 720 }];
export const heapObstacle = ({ x, y }: Point): Obstacle => ({ x, y, rx: 62, ry: 156, shape: 'rect' });
/** 더미의 서쪽 면에 드러난 돌. count개를 위에서 아래로 고르게 놓는다. */
export const heapStone = ({ x, y }: Point, index: number, count: number): Point =>
  ({ x: x - 104, y: Math.round(y + (index - (count - 1) / 2) * (count === 2 ? 130 : 104)) });

/** 카이렌이 천장을 받치고 서는 자리와, 갇힌 석공들이 모여 있는 자리 */
export const KAIREN_HOLDS_AT: Point = { x: 560, y: 690 };
export const TRAPPED_MASONS_AT: Point = { x: 2090, y: 700 };
/** 되돌아올 때 서는 자리: 연 더미의 수마다 */
export const HOLD_RETRY_AT: readonly Point[] = [{ x: 480, y: 800 }, { x: 990, y: 780 }, { x: 1490, y: 780 }];

const EXIT: Interactable = {
  id: 'mine-way-out', x: 205, y: 690, radius: 72, markerHeight: 110,
  enter: { to: STONE_GORGE, at: GORGE_FROM_MINE, label: '나가기' },
};

export const OLD_MINE_MAP: GameMap = {
  id: OLD_MINE,
  name: '옛 갱도',
  hint: '옛 갱도 · 천장에서 돌가루가 떨어진다',
  artBounds: { left: 0, top: 0, right: 2432, bottom: 1300 },
  bounds: { left: 140, top: 250, right: 2290, bottom: 960 },
  walkPolygon: MINE_FLOOR.flat(),
  props: [],
  buildings: [],
  npcs: [],
  obstacles: [],
  spawn: MINE_ENTRY,
  enemies: [],
  exits: [],
  interactables: [EXIT],
};
