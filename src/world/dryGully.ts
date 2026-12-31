import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import { GORGE_CLIFF_TEXTURES } from './pilgrimGorge.ts';
import { PLATEAU_FOOT } from './plateauFoot.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 마른 물골 (16장 메인 3 「막힘」, docs/story-part4.md 제16장). 벽 밑 길의 돌 더미 뒤에 숨어 있던 좁은 골짜기.
 * 옛날에 물이 깎은 길이라 지금은 물이 없고, 벽 틈으로 바람이 내려온다.
 *
 *  - 아래: 돌 더미 쪽 입구(GULLY_ENTRY)
 *  - 가운데: 몸을 숨길 바위 다섯(SHELTERS). 검은 떼를 따라 걷는 길은 story/gullyFollow.ts
 *  - 위: 떼가 벽을 타고 사라진 자리(FOOTPRINT_AT), 구르는 비탈(SLOPE_FIELD), 사람이 깎은 끊긴 계단(STAIRS_AT)
 *
 * 걷는 넓이(GULLY_FLOOR)는 tools/build_chapter_sixteen_ground.py의 바닥 그림과 같은 점을 쓴다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const DRY_GULLY = 'dry-gully' as const;

/** 벽 밑 길에서 이리스가 등을 기대던 돌 더미와, 그 앞에 서는 자리 */
export const GULLY_ROCKS: Point = { x: 1650, y: 640 };
export const GULLY_ROCKS_FRONT: Point = { x: 1650, y: 690 };
export const PLATEAU_FROM_GULLY: Point = { x: 1650, y: 850 };

export const GULLY_FLOOR: readonly (readonly [number, number])[] = [
  [420, 3320], [380, 2960], [560, 2600], [780, 2360], [760, 2060], [600, 1800], [560, 1500], [620, 1300], [620, 700], [780, 560],
  [1980, 560], [2070, 720], [2060, 1180], [1800, 1360], [1480, 1470], [1360, 1640], [1460, 1850], [1590, 2150], [1540, 2480], [1300, 2760],
  [1060, 2940], [900, 3120], [880, 3320],
];
export const GULLY_ENTRY: Point = { x: 640, y: 3080 };

/** 몸을 숨길 바위와, 그 그늘에 서는 자리 (따라 걷는 차례대로) */
export interface Shelter { readonly rock: Point; readonly shade: Point }
export const SHELTERS: readonly Shelter[] = [
  { rock: { x: 800, y: 2720 }, shade: { x: 736, y: 2780 } },
  { rock: { x: 980, y: 2470 }, shade: { x: 960, y: 2540 } },
  { rock: { x: 1260, y: 2150 }, shade: { x: 1311, y: 2210 } },
  { rock: { x: 820, y: 1880 }, shade: { x: 803, y: 1951 } },
  { rock: { x: 1100, y: 1640 }, shade: { x: 1163, y: 1690 } },
];
const ROCK_WIDTH = 230;
export const shelterObstacle = ({ rock }: Shelter): Obstacle => ({ ...rock, rx: 92, ry: 40 });

/** 떼가 벽을 타기 시작하는 자리와, 사라지는 벽 위 */
export const CLIMB_FROM: Point = { x: 700, y: 1340 };
export const CLIMB_TO: Point = { x: 590, y: 940 };
/** 굳은 진흙 위의 발자국 */
export const FOOTPRINT_AT: Point = { x: 790, y: 1450 };

/** 구르는 비탈: 이 안에 들어서면 싸움이 시작된다. 쓰러지면 SLOPE_RETRY에서 다시 선다 */
export const SLOPE_FIELD = { x: 1340, y: 930, rx: 640, ry: 330 } as const;
export const SLOPE_RETRY: Point = { x: 1060, y: 1400 };
/** 파쇄 일격으로 깎아 턱을 세우는 자리 */
export const LEDGES: readonly Point[] = [{ x: 1080, y: 1000 }, { x: 1620, y: 1040 }];
export const ledgeObstacle = ({ x, y }: Point): Obstacle => ({ x, y, rx: 84, ry: 26, shape: 'rect' });
/** 마물이 깨어나는 자리 (비탈 위쪽) */
export const ROLLER_POINTS: readonly Point[] = [{ x: 1240, y: 680 }, { x: 1720, y: 700 }, { x: 900, y: 720 }, { x: 1480, y: 640 }];
export const HAWK_POINTS: readonly Point[] = [{ x: 1560, y: 780 }, { x: 1040, y: 760 }];

/** 벽을 깎아 만든 돌계단. 중간이 무너져 있다 (18장의 도약 점프로 오른다) */
export const STAIRS_AT: Point = { x: 1700, y: 610 };

const EXIT: Interactable = {
  id: 'gully-way-out', x: 640, y: 3270, radius: 90, markerHeight: 110,
  enter: { to: PLATEAU_FOOT, at: PLATEAU_FROM_GULLY, label: '벽 밑 길' },
};

const PROPS: VillageProp[] = [
  // 비탈 위로는 사람이 오르지 못하는 고원의 벽이 선다.
  ...[700, 1330, 1960].map((x, i): VillageProp => ({ frame: 'cliff-straight', texture: GORGE_CLIFF_TEXTURES[i % 2]!, x, y: 540, width: 740 })),
  ...SHELTERS.map((shelter): VillageProp => {
    const { x, y, rx, ry } = shelterObstacle(shelter);
    return { frame: 'boulders', x, y: y + 24, width: ROCK_WIDTH, footprint: { rx, ry, offsetY: -24 } };
  }),
];

export const DRY_GULLY_MAP: GameMap = {
  id: DRY_GULLY,
  name: '마른 물골',
  hint: '마른 물골 · 물은 없고 바람만 내려온다',
  artBounds: { left: 0, top: 0, right: 2400, bottom: 3400 },
  bounds: { left: 380, top: 560, right: 2070, bottom: 3320 },
  walkPolygon: GULLY_FLOOR.flat(),
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [],
  spawn: GULLY_ENTRY,
  enemies: [
    { key: 'ash-roller', x: 1250, y: 2520 }, { key: 'cliff-hawk', x: 1000, y: 2000 },
    { key: 'ash-roller', x: 1240, y: 1040 }, { key: 'cliff-hawk', x: 1540, y: 820 }, { key: 'ash-roller', x: 1820, y: 940 },
  ],
  exits: [],
  interactables: [EXIT],
};

/** 벽 밑 길의 열린 돌 더미 (world/stages/plateauFoot.ts가 내놓는다) */
export const GULLY_DOOR: Interactable = {
  id: 'plateau-gully-door', ...GULLY_ROCKS_FRONT, radius: 105, markerHeight: 170,
  enter: { to: DRY_GULLY, at: GULLY_ENTRY, label: '마른 물골', inward: true },
};
