import type { Arena } from '../combat/bossArena.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import { NORTH_RUINS, STONE_DOOR } from './northRuins.ts';
import { WALL_HALF, block, wallObstacles, wallWithGap, type HorizontalWall, type VerticalWall } from './ruinsWalls.ts';

/**
 * 북쪽 유적 · 안쪽 성소 (8장 「천 년을 지킨 자」, docs/story-part2.md 제8장). 외곽 회랑의 돌문을 지나 계단을 내려온 지하의 방들.
 *
 *            [ 성소 ]  닫힌 문 · 노기사 · 석주 파수꾼의 결계
 *               │
 *           [ 등불의 방 ]  마을 사람들이 두고 간 등불
 *               │ 네 홈의 문
 *  [ 무게의 방 ]─[ 가운데 방 ]─[ 불의 방 ]
 *               │
 *            [ 계단 ]  ← 외곽 회랑
 *
 * 떠도는 몬스터는 없다. 퍼즐 규칙은 story/weightRoom.ts·fireRoom.ts·fourSockets.ts, 그림은 world/stages/northSanctum.ts에 있다.
 * 성소 바닥은 방마다 다른 돌 원화를 맵 크기에 맞춰 확대 없이 조합한다(tools/build_sanctum_art.py). 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const NORTH_SANCTUM = 'north-ruins-sanctum' as const;

export interface Room { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
export const SANCTUM_ROOMS = {
  stairs: { left: 1316, right: 2116, top: 2560, bottom: 2940 },
  hub: { left: 1116, right: 2316, top: 1760, bottom: 2560 },
  weight: { left: 150, right: 1116, top: 1760, bottom: 2560 },
  fire: { left: 2316, right: 3282, top: 1760, bottom: 2560 },
  lanterns: { left: 1016, right: 2416, top: 1180, bottom: 1760 },
  sanctum: { left: 716, right: 2716, top: 160, bottom: 1180 },
} as const satisfies Record<string, Room>;
const R = SANCTUM_ROOMS;

/** 방 안에 들어와 있는지 (벽 줄 안쪽) */
export const insideRoom = (room: Room, { x, y }: Point): boolean => x > room.left && x < room.right && y > room.top && y < room.bottom;

const MIDDLE = 1716;
const gap = (left: number, right: number) => ({ left, right });
/** 가운데 방 좌우로 난 옆방 입구 */
export const SIDE_DOORWAY = { top: 2080, bottom: 2280 } as const;
export const SOCKET_DOOR = { ...gap(1616, 1816), y: R.hub.top } as const;
const STAIR_GAP = gap(1616, 1816);

/** 새김돌이 놓인 벽감: 쇠창살이 막고 있다가 그 방의 퍼즐을 풀면 올라간다 */
export interface Niche { readonly left: number; readonly right: number; readonly gateY: number; readonly stone: Point }
const niche = (left: number, right: number): Niche => ({ left, right, gateY: 1960, stone: { x: (left + right) / 2, y: 1862 } });
export const EYE_NICHE = niche(480, 780);
export const LANTERN_NICHE = niche(2480, 2780);
export const nicheGate = ({ left, right, gateY }: Niche): Obstacle => block((left + right) / 2, gateY, (right - left) / 2, WALL_HALF);
export const SOCKET_DOOR_FOOTPRINT: Obstacle = block(MIDDLE, SOCKET_DOOR.y, (SOCKET_DOOR.right - SOCKET_DOOR.left) / 2, WALL_HALF);

export const SANCTUM_HORIZONTAL: readonly HorizontalWall[] = [
  { y: R.sanctum.top, from: R.sanctum.left, to: R.sanctum.right },
  ...wallWithGap(R.lanterns.top, R.sanctum.left, R.sanctum.right, gap(1600, 1832)),
  ...wallWithGap(R.hub.top, R.weight.left, R.fire.right, SOCKET_DOOR),
  ...wallWithGap(R.hub.bottom, R.weight.left, R.fire.right, STAIR_GAP),
  ...wallWithGap(R.stairs.bottom, R.stairs.left, R.stairs.right, STAIR_GAP),
];
const nicheSides = ({ left, right, gateY }: Niche): VerticalWall[] => [left, right].map(x => ({ x, from: R.hub.top, to: gateY }));
export const SANCTUM_VERTICAL: readonly VerticalWall[] = [
  ...[R.sanctum.left, R.sanctum.right].map(x => ({ x, from: R.sanctum.top, to: R.sanctum.bottom })),
  ...[R.lanterns.left, R.lanterns.right].map(x => ({ x, from: R.lanterns.top, to: R.lanterns.bottom })),
  ...[R.weight.left, R.fire.right].map(x => ({ x, from: R.hub.top, to: R.hub.bottom })),
  ...[R.hub.left, R.hub.right].flatMap(x => [{ x, from: R.hub.top, to: SIDE_DOORWAY.top }, { x, from: SIDE_DOORWAY.bottom, to: R.hub.bottom }]),
  ...[R.stairs.left, R.stairs.right].map(x => ({ x, from: R.stairs.top, to: R.stairs.bottom })),
  ...nicheSides(EYE_NICHE), ...nicheSides(LANTERN_NICHE),
];

// ---------------------------------------------------------------- 이야기의 자리

/** 외곽 회랑의 돌문에서 내려와 서는 자리 */
export const SANCTUM_ENTRY: Point = { x: MIDDLE, y: 2800 };
/** 외곽 회랑의 돌문에서 안으로 들어가는 자리 (8장이 열리면 world/stages/northRuins.ts가 내놓는다) */
export const SANCTUM_DOOR: Interactable = {
  id: 'ruins-stone-door', x: STONE_DOOR.x, y: STONE_DOOR.y + 55, radius: 120, markerHeight: 200,
  enter: { to: NORTH_SANCTUM, at: SANCTUM_ENTRY, label: '안쪽 성소', inward: true },
};
/** 벽에 새긴 빗금 (계단 방 북쪽 벽) */
export const STAIR_MARKS: Point = { x: 1460, y: R.hub.bottom + WALL_HALF };
/** 가운데 방 북쪽 벽의 벽화 둘 */
export const MURAL: Point = { x: 1290, y: R.hub.top + WALL_HALF };
/** 네 홈의 문: 문 옆 기둥 넷에 하나씩 */
export const SOCKETS: readonly Point[] = [1500, 1580, 1852, 1932].map(x => ({ x, y: SOCKET_DOOR.y + WALL_HALF }));

/** 등불의 방에 두고 간 등불들. 통로 양옆에 있고, 가장 안쪽(북쪽) 줄은 다 차지 않았다. */
export const LANTERN_FIELDS: readonly Room[] = [
  { left: 1100, right: 1560, top: 1270, bottom: 1690 },
  { left: 1872, right: 2332, top: 1270, bottom: 1690 },
];
/** 가장 안쪽 줄 끝의 빈자리 (메인 3에서 리네아의 등불을 놓는다) */
export const EMPTY_LANTERN_PLACE: Point = { x: 1540, y: 1312 };
export const VERNEL_IN_LANTERNS: Point = { x: 1770, y: 1600 };

/** 성소 가운데의 돌기둥: 웅크린 석주 파수꾼 */
export const SANCTUM_CENTER: Point = { x: MIDDLE, y: 700 };
export const WARDEN_ARENA: Arena = { x: MIDDLE, y: 690, rx: 728, ry: 403 };
/** 북쪽 벽의 닫힌 문과, 그 곁에 기대앉은 노기사 */
export const DEEP_DOOR: Point = { x: MIDDLE, y: R.sanctum.top + WALL_HALF };
export const ORWEN_SEAT: Point = { x: 1990, y: 236 };
/** 싸움이 끝난 파수꾼이 무릎을 꿇는 자리: 노기사에게 드는 바람을 막아선다 */
export const WARDEN_KNEEL: Point = { x: 2200, y: 330 };

const lanternFloor = ({ left, right, top, bottom }: Room): Obstacle => block((left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2);

export const NORTH_RUINS_SANCTUM: GameMap = {
  id: NORTH_SANCTUM,
  name: '북쪽 유적 · 안쪽 성소',
  hint: '안쪽 성소 · 차고 마른 공기가 고여 있습니다',
  bounds: { left: R.weight.left, top: R.sanctum.top, right: R.fire.right, bottom: 3000 },
  artBounds: { left: 0, top: 0, right: 3432, bottom: 3000 },
  props: [{
    id: 'sanctum-light-door', frame: 'cracked-wall', texture: 'sanctum-light-door-closed',
    x: 900, y: 310, width: 230, footprint: { rx: 88, ry: 30, offsetY: -16, shape: 'rect' },
  }],
  buildings: [],
  obstacles: [
    ...wallObstacles(SANCTUM_HORIZONTAL, SANCTUM_VERTICAL),
    ...LANTERN_FIELDS.map(lanternFloor),
    { x: ORWEN_SEAT.x, y: ORWEN_SEAT.y - 6, rx: 46, ry: 18 },
  ],
  npcs: [],
  spawn: SANCTUM_ENTRY,
  enemies: [],
  exits: [
    { to: NORTH_RUINS, zone: { left: STAIR_GAP.left, top: 2920, right: STAIR_GAP.right, bottom: 3000 }, arrive: { x: STONE_DOOR.x, y: STONE_DOOR.y + 150 },
      label: '▼ 외곽 회랑', labelAt: { x: MIDDLE, y: 2905 } },
  ],
  interactables: [{
    id: 'sanctum-light-door', x: 900, y: 375, radius: 95, markerHeight: 110,
    inspect: { label: '희미한 문양 석문', text: '성소 한쪽에 오래된 문양이 새겨진 석문이 닫혀 있다. 빛으로 비추어 읽어야 할 것 같다.' },
  }],
};
