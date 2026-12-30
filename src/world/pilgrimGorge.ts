import type { Arena } from '../combat/bossArena.ts';
import type { GameMap, Point } from './maps.ts';
import type { Interactable } from './interactables.ts';
import type { RopeLadder } from './ropeLadder.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 순례 협곡 (9장 메인 2 「순례자 아랫길」, docs/story-part2.md 제9장·제10장). 동쪽 강변 남쪽, 눈 고개를 피해 낮은 땅으로 돌아가는 순례 수레의 길.
 *
 *  - 아랫길(남쪽 절반): 서쪽 어귀(GORGE_ENTRY)에서 비탈 둘을 넘어 동쪽 끝의 승강대(HOIST)까지 이어진다.
 *  - 절벽 띠(CLIFF): 아래와 위를 가른다. 승강대와, 위에서 내려 여는 밧줄 사다리(GORGE_LADDER)로만 오르내린다.
 *  - 윗길(북쪽 절반): 승강대 위의 야영 자리(GORGE_FIRE)에서 서쪽으로 트인 너른 터를 지나 하얀 샘 쪽으로 나간다(10장).
 *    동쪽 끝의 끊어진 다리는 나중에 다시 올 자리라 살펴보기만 된다. 북동쪽 비탈은 11장에서 벽 밑 길(plateau-foot)로 열린다.
 *
 * 전용 바닥 원화를 3432×2600에서 확대 없이 조합한다. 길 좌표는 tools/build_pilgrim_gorge_ground.py와 맞춘다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const PILGRIM_GORGE = 'pilgrim-gorge' as const;

/** 위아래를 가르는 절벽: 이 사이로는 걸을 수 없다 */
export const CLIFF = { top: 1258, bottom: 1508 } as const;

export const GORGE_ENTRY: Point = { x: 250, y: 2115 };
/** 동쪽 강변의 남쪽 길목으로 돌아가 서는 자리 */
export const EAST_BANK_FROM_GORGE: Point = { x: 940, y: 740 };

/** 윗길 서쪽 끝, 하얀 샘 성읍으로 이어지는 길목 (글은 이야기에 따라 바뀌어 world/stages/pilgrimGorge.ts가 붙인다) */
export const WHITE_SPRING_ROAD: Interactable = { id: 'gorge-white-spring-road', x: 130, y: 640, radius: 120, markerHeight: 90 };

/** 절벽에 붙은 순례 승강대: 아래 발판과 위 발판 */
export const HOIST = { x: 2860, bottom: 1560, top: 1212 } as const;
export const HOIST_TOP: Point = { x: HOIST.x - 40, y: HOIST.top - 90 };
/** 승강대 곁에 쌓인 균형돌 (서쪽부터 무거운 차례) */
export const HOIST_STONES: readonly Point[] = [{ x: 3020, y: 1640 }, { x: 3110, y: 1668 }, { x: 3196, y: 1640 }, { x: 3276, y: 1672 }];
export const HOIST_BASKET: Point = { x: 3040, y: 1560 };
export const HOIST_LEVER: Point = { x: 2690, y: 1640 };

/** 10장: 윗길 서쪽 너른 터. 카르가스와 싸우는 결계와, 바위인 척 웅크린 자리 */
export const KARGAS_ARENA: Arena = { x: 960, y: 820, rx: 728, ry: 403 };
export const KARGAS_RISE: Point = { x: 820, y: 800 };

/** 윗길의 야영 자리 */
export const GORGE_FIRE: Point = { x: 2500, y: 660 };
export const GORGE_REST: Point = { x: 2470, y: 840 };
/** 밤을 지내는 동안 수레가 서는 자리 */
export const CAMP_WAGON: Point = { x: 2720, y: 700 };

export const GORGE_LADDER_TOP: Interactable = { id: 'gorge-ladder-top', x: 420, y: 1220, radius: 105, markerHeight: 76 };
export const GORGE_LADDER_BOTTOM: Interactable = { id: 'gorge-ladder-bottom', x: 420, y: 1552, radius: 105, markerHeight: 90 };
export const GORGE_LADDER: RopeLadder = {
  mapId: PILGRIM_GORGE, key: 'untitled-rpg.gorge-rope-ladder', propId: 'gorge-rope-ladder',
  top: GORGE_LADDER_TOP, bottom: GORGE_LADDER_BOTTOM,
  bottomHint: { ...GORGE_LADDER_BOTTOM, id: 'gorge-ladder-bottom-hint',
    inspect: { label: '절벽 아래', text: '절벽 위에 감아 둔 밧줄 사다리가 보인다. 윗길에서 내릴 수 있을 것 같다.' } },
  footY: 1512, marker: '협곡 사다리', openedText: '사다리를 내렸다 · 순례 협곡 지름길 개통',
};

export const GORGE_CLIFF_TEXTURES = ['gorge-cliff-a', 'gorge-cliff-b'] as const;
export const GORGE_BROKEN_BRIDGE_TEXTURE = 'gorge-broken-bridge';
export const GORGE_SCORCHED_ROCK_TEXTURE = 'gorge-scorched-rock';

const cliffs = (y: number): VillageProp[] => [330, 1000, 1670, 2340, 3010, 3300].map((x, i) =>
  ({ frame: 'cliff-straight', texture: GORGE_CLIFF_TEXTURES[i % 2], x, y, width: 740 }));

const PROPS: VillageProp[] = [
  ...cliffs(252),
  ...cliffs(CLIFF.bottom),
  { id: 'gorge-broken-bridge', frame: 'gorge-broken-bridge', texture: GORGE_BROKEN_BRIDGE_TEXTURE, x: 3318, y: 740, width: 252,
    footprint: { rx: 35, ry: 18 } },
  { frame: 'sign', x: 330, y: 1960, width: 90, label: '순례자 아랫길', footprint: { rx: 16, ry: 12 } },
  ...([[640, 1720], [1130, 1700], [1880, 1720], [2300, 1790], [700, 2440], [1250, 2380], [1980, 2430], [2700, 2380], [3240, 2300], [3330, 2020]] as const).map(([x, y]) =>
    ({ frame: 'pine' as const, x, y, width: 230, footprint: { rx: 33, ry: 22 } })),
  ...([[900, 2250], [1640, 2290], [2430, 2330], [3050, 2080], [1560, 1690]] as const).map(([x, y]) =>
    ({ frame: 'boulders' as const, x, y, width: 190, footprint: { rx: 76, ry: 32 } })),
  ...([[230, 420], [3270, 440], [2380, 420], [3280, 1130]] as const).map(([x, y]) =>
    ({ frame: 'pine' as const, x, y, width: 220, footprint: { rx: 33, ry: 22 } })),
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 2360, y: 1225, width: 210, footprint: { rx: 46, ry: 25 } },
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: 420, y: 2380, width: 220, footprint: { rx: 48, ry: 26 } },
  { frame: 'boulders', x: 2960, y: 470, width: 190, footprint: { rx: 76, ry: 32 } },
  { frame: 'boulders', x: 180, y: 980, width: 180, footprint: { rx: 72, ry: 30 } },
  // 13장 파쇄 일격으로 여는 숨은 굴(뜨거운 잿굴)
  { id: 'gorge-cracked-wall', frame: 'cracked-wall', texture: 'gorge-cracked-wall-closed', x: 1550, y: 330, width: 270,
    footprint: { rx: 108, ry: 36, offsetY: -18, shape: 'rect' } },
];

export const PILGRIM_GORGE_MAP: GameMap = {
  id: PILGRIM_GORGE,
  name: '순례 협곡',
  hint: '순례 협곡 · 하얀 수레와 함께 아랫길을 지나세요',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2600 },
  bounds: { left: 50, top: 285, right: 3382, bottom: 2530 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [
    { x: 1716, y: (CLIFF.top + CLIFF.bottom) / 2, rx: 1716, ry: (CLIFF.bottom - CLIFF.top) / 2, shape: 'rect' },
    { x: GORGE_FIRE.x, y: GORGE_FIRE.y, rx: 36, ry: 22 },
  ],
  spawn: GORGE_ENTRY,
  enemies: [
    { key: 'iron-scale-lizard', x: 1080, y: 2130 }, { key: 'rock-shell', x: 1500, y: 2060 },
    { key: 'iron-scale-lizard', x: 2080, y: 1900 }, { key: 'rock-shell', x: 2480, y: 2190 },
    { key: 'iron-scale-lizard', x: 900, y: 980 }, { key: 'rock-shell', x: 640, y: 480 },
  ],
  exits: [
    { to: 'east-bank', zone: { left: 0, top: 1960, right: 110, bottom: 2270 }, arrive: EAST_BANK_FROM_GORGE,
      label: '◀ 동쪽 강변', labelAt: { x: 230, y: 2290 } },
    // 11장: 바위가 식은 뒤에 오르는 북동쪽 비탈 (world/stages/pilgrimGorge.ts가 그 전에는 막는다)
    { to: 'plateau-foot', zone: { left: 2960, top: 285, right: 3160, bottom: 335 }, arrive: { x: 280, y: 1350 },
      label: '▲ 바위 고원', labelAt: { x: 3060, y: 275 } },
  ],
  interactables: [
    { id: 'gorge-broken-bridge', x: 3300, y: 780, radius: 115, markerHeight: 90,
      inspect: { label: '끊어진 다리', text: '협곡을 건너던 다리가 가운데부터 끊겨 있다. 건너편 바위 틈이 보이지만, 뛰어서 닿을 거리가 아니다.' } },
    { id: 'gorge-cracked-wall', x: 1550, y: 385, radius: 95, markerHeight: 100,
      inspect: { label: '갈라진 화산암 벽', text: '절벽에 검게 그을린 금이 길게 나 있다. 틈 사이로 뜨거운 공기가 새어 나온다.' } },
  ],
};
