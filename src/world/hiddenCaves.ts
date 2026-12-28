import type { GameMap, MapEnemySpawn, MapId, Point } from './maps.ts';

/**
 * 예전 맵의 금 간 벽 셋 너머에 있는 숨은 굴 (docs/metroidvania-design.md). 13장에서 파쇄 일격을 배우면 벽을 깨고 들어간다(world/gates.ts).
 * 셋 다 바닥 그림 하나(assets/maps/hidden-cave)를 색만 달리해 함께 쓴다. 안쪽 끝의 상자는 world/hiddenCaches.ts.
 */
export type HiddenCaveId = 'forest-cave' | 'pass-cave' | 'foundry-cave';

/** 바닥 그림과 같은 점 (tools/build_chapter_thirteen_ground.py) */
export const CAVE_FLOOR: readonly (readonly [number, number])[] = [
  [640, 990], [600, 880], [380, 830], [210, 690], [170, 520], [260, 350], [470, 240], [750, 200], [1030, 240], [1240, 350],
  [1330, 520], [1290, 690], [1120, 830], [900, 880], [860, 990],
];
export const CAVE_ENTRY: Point = { x: 750, y: 850 };
export const CAVE_CACHE_AT: Point = { x: 750, y: 290 };

interface Cave {
  readonly id: HiddenCaveId;
  /** 이 굴을 막은 금 간 벽 (world/gates.ts의 HIDDEN_GATES) */
  readonly wall: string;
  readonly name: string;
  readonly hint: string;
  readonly outside: { readonly map: MapId; readonly at: Point };
  readonly tint?: number;
  readonly enemies: readonly MapEnemySpawn[];
}
export const HIDDEN_CAVES: readonly Cave[] = [
  { id: 'forest-cave', wall: 'forest-cracked-wall', name: '이끼 굴', hint: '이끼 굴 · 젖은 이끼 냄새가 고여 있다',
    outside: { map: 'west-forest', at: { x: 270, y: 1090 } }, tint: 0xbcd3b0,
    enemies: [{ key: 'moss-statue', x: 400, y: 360 }, { key: 'moss-statue', x: 1100, y: 360 }] },
  { id: 'pass-cave', wall: 'east-pass-cracked-wall', name: '절벽 속 굴', hint: '절벽 속 굴 · 숨을 쉴 때마다 하얗게 김이 난다',
    outside: { map: 'east-pass', at: { x: 3290, y: 1040 } }, tint: 0xb9cfe4,
    enemies: [{ key: 'frost-bat', x: 400, y: 360 }, { key: 'frost-bat', x: 1100, y: 360 }] },
  { id: 'foundry-cave', wall: 'foundry-cracked-wall', name: '가마 뒤 곳간', hint: '가마 뒤 곳간 · 오래된 그을음 냄새가 난다',
    outside: { map: 'abandoned-foundry', at: { x: 2280, y: 600 } }, tint: 0xd9bfa6,
    enemies: [{ key: 'rock-shell', x: 400, y: 360 }, { key: 'ash-roller', x: 1100, y: 360 }] },
];
/** 벽 하나 너머의 굴 */
export const caveBehind = (wall: string): Cave | undefined => HIDDEN_CAVES.find(cave => cave.wall === wall);

const caveMap = ({ id, name, hint, outside, tint, enemies }: Cave): GameMap => ({
  id, name, hint,
  artBounds: { left: 0, top: 0, right: 1500, bottom: 1100 },
  bounds: { left: 170, top: 200, right: 1330, bottom: 990 },
  walkPolygon: CAVE_FLOOR.flat(),
  groundArt: 'hidden-cave', groundTint: tint,
  props: [], buildings: [], npcs: [], obstacles: [],
  spawn: CAVE_ENTRY,
  enemies: [...enemies],
  exits: [],
  interactables: [{ id: `${id}-way-out`, x: 750, y: 965, radius: 78, markerHeight: 90,
    enter: { to: outside.map, at: outside.at, label: '나가기' } }],
});
export const HIDDEN_CAVE_MAPS = Object.fromEntries(HIDDEN_CAVES.map(cave => [cave.id, caveMap(cave)])) as Record<HiddenCaveId, GameMap>;
