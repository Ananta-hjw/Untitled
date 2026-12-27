import { ferryTexture } from './ferryVillage.ts';
import { GRABEN, GRABEN_ART } from './graben.ts';
import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 그라벤 종탑 거리 (12장 「벽 안쪽의 하루」, docs/story-part3.md 제12장).
 * 성문 광장(graben) 북쪽에서 이어지는 시가지: 잡화 상점, 대장간, 의무실, 현상금 게시판, 종탑과 성벽 전망.
 * 월드맵 권역은 graben과 같은 칸을 쓴다. Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 검사한다.
 */
export const GRABEN_STREET = 'graben-street' as const;

export const STREET_FROM_GRABEN: Point = { x: 1144, y: 1980 };
export const GRABEN_FROM_STREET: Point = { x: 1144, y: 440 };

/** 종탑 거리의 주요 자리 */
export const STREET_BOARD: Point = { x: 760, y: 1480 };
export const STREET_FOUNTAIN: Point = { x: 1144, y: 1220 };
export const STREET_SMITHY: Point = { x: 1620, y: 1460 };
export const STREET_LANTERN: Point = { x: 760, y: 780 };
export const STREET_SIDE_GATE: Point = { x: 1620, y: 740 };
export const STREET_WALL_OVERLOOK: Point = { x: 1560, y: 460 };
export const STREET_BELL_TOWER: Point = { x: 1144, y: 540 };

/** 낮과 통금 밤에 달라지는 다섯 곳 (메인 1 낮 안내 → 메인 3 달라진 것 찾기) */
export type StreetLandmarkId = 'fountain' | 'board' | 'smithy' | 'lantern' | 'side-gate';
export const STREET_LANDMARK_AT: Readonly<Record<StreetLandmarkId, Point>> = {
  fountain: { x: STREET_FOUNTAIN.x, y: STREET_FOUNTAIN.y + 82 },
  board: { x: STREET_BOARD.x, y: STREET_BOARD.y + 62 },
  smithy: { x: STREET_SMITHY.x, y: STREET_SMITHY.y + 72 },
  lantern: { x: STREET_LANTERN.x, y: STREET_LANTERN.y + 52 },
  'side-gate': { x: STREET_SIDE_GATE.x, y: STREET_SIDE_GATE.y + 66 },
};

const house = (frame: 'village-house-a' | 'village-house-b' | 'watchtower', x: number, y: number, width: number, label?: string): VillageProp =>
  ({ frame, texture: ferryTexture(frame), x, y, width, ...(label ? { label } : {}), footprint: { rx: width * 0.42, ry: width * 0.18, shape: 'rect', offsetY: -width * 0.18 + 6 } });

const PROPS: VillageProp[] = [
  // 북쪽 중앙의 종탑과 좌우 건물
  house('watchtower', STREET_BELL_TOWER.x, STREET_BELL_TOWER.y - 40, 210, '그라벤 종탑'),
  { frame: 'crates', texture: GRABEN_ART.barracks, x: 460, y: 640, width: 520, label: '서기관 청사',
    footprint: { rx: 230, ry: 88, shape: 'rect', offsetY: -82 } },
  house('village-house-a', 1840, 620, 440, '기사단 의무실'),
  house('village-house-b', 420, 1440, 400, '종탑 잡화점'),
  house('village-house-a', 1860, 1420, 430, '종탑 대장간'),
  // 가운데 분수(우물), 가로등, 상자
  { frame: 'well', texture: ferryTexture('well'), x: STREET_FOUNTAIN.x, y: STREET_FOUNTAIN.y, width: 170, footprint: { rx: 66, ry: 28 } },
  { frame: 'crates', texture: ferryTexture('crates'), x: STREET_SMITHY.x, y: STREET_SMITHY.y, width: 120, footprint: { rx: 48, ry: 20 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: STREET_LANTERN.x, y: STREET_LANTERN.y, width: 64, footprint: { rx: 14, ry: 10 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1460, y: 1180, width: 64, footprint: { rx: 14, ry: 10 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 860, y: 1840, width: 64, footprint: { rx: 14, ry: 10 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1440, y: 1840, width: 64, footprint: { rx: 14, ry: 10 } },
];

export const GRABEN_STREET_MAP: GameMap = {
  id: GRABEN_STREET,
  name: '그라벤 종탑 거리',
  hint: '종탑 거리 · 낮에는 상점과 대장간이 열리고, 밤에는 종이 열 번 울린다',
  artBounds: { left: 0, top: 0, right: 2288, bottom: 2288 },
  bounds: { left: 100, top: 360, right: 2188, bottom: 2180 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [],
  spawn: STREET_FROM_GRABEN,
  enemies: [],
  exits: [
    { to: GRABEN, zone: { left: 960, top: 2090, right: 1328, bottom: 2180 }, arrive: GRABEN_FROM_STREET,
      label: '▼ 성문 광장', labelAt: { x: 1144, y: 2050 } },
  ],
  interactables: [],
};
