import type { Arena } from '../combat/bossArena.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import { GORGE_CLIFF_TEXTURES, PILGRIM_GORGE } from './pilgrimGorge.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 바위 고원의 벽 밑 길 (11장 메인 2 「벽 밑의 순찰병」, docs/story-part3.md 제11장).
 * 순례 협곡 북동쪽 비탈을 올라 사흘, 고개를 젖혀도 끝이 보이지 않는 벽을 따라 동쪽 그라벤까지 이어진다.
 *
 *  - 서쪽: 협곡에서 올라온 길, 벽 앞에서 끊긴 짐승의 발자국(TRACKS_END), 이리스 순찰조의 모닥불(PATROL_FIRE)
 *  - 가운데: 거울 셋을 세운 신호대(MIRROR_FIELD). 규칙은 story/mirrorSignal.ts
 *  - 남쪽 빈터: 카이렌의 방패선이 서는 자리(SHIELD_ARENA). 규칙은 combat/shieldLine.ts
 *
 * 바닥은 tools/build_chapter_eleven_art.py가 고원 전용 원화를 1:1로 잘라 조합한다(길 좌표를 맞춘다). 벽은 협곡의 절벽 그림을 겹쳐 세운다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const PLATEAU_FOOT = 'plateau-foot' as const;

/** 협곡 비탈로 돌아가 서는 자리 */
export const GORGE_FROM_PLATEAU: Point = { x: 2920, y: 560 };
export const PLATEAU_ENTRY: Point = { x: 280, y: 1350 };
/** 그라벤에서 돌아와 서는 자리 */
export const PLATEAU_FROM_GRABEN: Point = { x: 3150, y: 1350 };

/** 이 위로는 벽이다 */
export const WALL_FOOT = 478;
export const TRACKS_END: Point = { x: 860, y: 600 };
export const PATROL_FIRE: Point = { x: 1330, y: 950 };
/** 신호대의 칸 판: 왼쪽 위와 한 칸의 크기 (story/mirrorSignal.ts의 칸 수와 맞춘다) */
export const MIRROR_FIELD = { left: 1880, top: 600, width: 100, height: 72 } as const;
/** 도움을 청하는 신호대의 깃대 */
export const SIGNAL_POST: Point = { x: 1800, y: 800 };
export const SHIELD_ARENA: Arena = { x: 2400, y: 1610, rx: 640, ry: 355 };

const cliffRow = (y: number, shift: number): VillageProp[] => Array.from({ length: 6 }, (_, i) =>
  ({ frame: 'cliff-straight', texture: GORGE_CLIFF_TEXTURES[(i + shift) % 2]!, x: 180 + shift * 320 + i * 660, y, width: 740 }));
const pine = (x: number, y: number, width = 210): VillageProp => ({ frame: 'pine', x, y, width, footprint: { rx: 31, ry: 21 } });
const rocks = (x: number, y: number, width = 190): VillageProp => ({ frame: 'boulders', x, y, width, footprint: { rx: Math.round(width * 0.4), ry: Math.round(width * 0.17) } });

const PROPS: VillageProp[] = [
  ...cliffRow(212, 0), ...cliffRow(340, 1), ...cliffRow(468, 0),
  rocks(470, 760), rocks(1650, 640, 170), rocks(3120, 860), rocks(560, 1700), rocks(1230, 1650, 220), rocks(3180, 1690, 200), rocks(1560, 2080), rocks(420, 2120, 170),
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 300, y: 1010, width: 210, footprint: { rx: 46, ry: 25 } },
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 3050, y: 2130, width: 220, footprint: { rx: 48, ry: 26 } },
  pine(860, 1960), pine(1180, 2160), pine(2050, 2170), pine(2680, 2190), pine(180, 1840), pine(3290, 2010),
  { frame: 'sign', x: 3080, y: 1230, width: 90, label: '그라벤', footprint: { rx: 16, ry: 12 } },
  // 근원의 울림(37장) 절벽 속 이중 봉인 문
  { id: 'plateau-origin-gate', frame: 'cracked-wall', texture: 'plateau-origin-gate-closed', x: 2780, y: 525, width: 220, footprint: { rx: 90, ry: 34 } },
];

export const PLATEAU_FOOT_MAP: GameMap = {
  id: PLATEAU_FOOT,
  name: '벽 밑 길',
  hint: '바위 고원의 벽 밑 · 고개를 젖혀도 끝이 보이지 않는다',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2288 },
  bounds: { left: 50, top: WALL_FOOT + 22, right: 3382, bottom: 2230 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [],
  spawn: PLATEAU_ENTRY,
  enemies: [
    { key: 'ash-roller', x: 960, y: 1500 }, { key: 'cliff-hawk', x: 1290, y: 1320 },
    { key: 'ash-roller', x: 1500, y: 1820 }, { key: 'cliff-hawk', x: 760, y: 2060 },
    { key: 'ash-roller', x: 2470, y: 1180 }, { key: 'cliff-hawk', x: 2520, y: 1760 },
  ],
  exits: [
    { to: PILGRIM_GORGE, zone: { left: 0, top: 1200, right: 110, bottom: 1500 }, arrive: GORGE_FROM_PLATEAU,
      label: '◀ 순례 협곡', labelAt: { x: 230, y: 1180 } },
    { to: 'graben', zone: { left: 3322, top: 1200, right: 3432, bottom: 1500 }, arrive: { x: 270, y: 1800 },
      label: '그라벤 ▶', labelAt: { x: 3210, y: 1520 } },
  ],
  interactables: [
    {
      id: 'plateau-origin-gate',
      x: 2780,
      y: 580,
      radius: 115,
      markerHeight: 130,
      inspect: {
        label: '절벽 속 이중 봉인문',
        text: '거대한 바위 절벽 아래에 흰 빛과 검붉은 금이 얽힌 문이 숨어 있다. 두 힘이 한꺼번에 부딪혀야 열릴 것 같다.',
      },
    },
  ],
};

/** 협곡 비탈 (글은 이야기에 따라 바뀌어 world/stages/pilgrimGorge.ts가 붙인다) */
export const PLATEAU_PATH: Interactable = { id: 'gorge-plateau-path', x: 3060, y: 420, radius: 115, markerHeight: 90 };
