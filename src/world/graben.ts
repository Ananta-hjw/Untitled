import type { FerryInteriorPropId } from './ferryInteriors.ts';
import { ferryTexture } from './ferryVillage.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import { PLATEAU_FOOT, PLATEAU_FROM_GRABEN } from './plateauFoot.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 그라벤, 법이 새겨진 도시 (11장 메인 3 「새겨진 문」, docs/story-part3.md 제11장).
 * 남쪽 절반은 성문 밖, 북쪽 절반은 성문 광장이고, 그 사이를 법을 새긴 성벽(WALL)이 가로지른다.
 * 11장에는 성문과 광장, 광장 곁의 기사단 숙소(in-graben-barracks)만 있다. 도시의 나머지는 12장부터 연다.
 *
 * 성벽·성문·기사단 숙소는 그라벤 원화를 쓰며, 주변 가옥과 숙소의 가구는 기존 소품을 재사용한다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const GRABEN = 'graben' as const;
export const GRABEN_BARRACKS = 'in-graben-barracks' as const;
export type GrabenRoomId = typeof GRABEN_BARRACKS;

export const GRABEN_FROM_PLATEAU: Point = { x: 270, y: 1800 };

/** 새긴 성벽: 걸을 수 없는 띠와 그 가운데의 성문 */
export const WALL = { top: 990, foot: 1240 } as const;
export const GATE = { x: 1144, foot: 1262, width: 420, passage: 86 } as const;
/** 성문 앞 들것과 누운 기사가 같은 위치를 기준으로 그려진다. */
export const GRABEN_STRETCHER = { x: 760, y: 1410, width: 196, height: 68 } as const;
export const GATE_OUTSIDE: Point = { x: 1144, y: 1430 };
export const GRABEN_ART = { wall: 'graben-carved-wall', closed: 'graben-gate-closed', open: 'graben-gate-open', barracks: 'graben-barracks' } as const;

/** 성벽에 새긴 법: 바깥에서 읽는 조항들과, 안쪽 벽의 닳은 끝 줄 */
export const CARVED_LAWS: Point = { x: 1500, y: 1330 };
export const WORN_LINE: Point = { x: 560, y: 940 };

export const BARRACKS_FRONT: Point = { x: 480, y: 668 };
/** 석공의 일터와, 빼낸 돌을 늘어놓은 자리 */
export const MASON_YARD: Point = { x: 1690, y: 800 };
export const LOOSE_STONES: Point = { x: 1880, y: 860 };

const wallSide = (from: number, to: number): Obstacle =>
  ({ x: (from + to) / 2, y: (WALL.top + WALL.foot) / 2, rx: (to - from) / 2, ry: (WALL.foot - WALL.top) / 2, shape: 'rect' });
/** 닫힌 성문이 막는 자리 */
export const GATE_SHUT: Obstacle = { x: GATE.x, y: (WALL.top + WALL.foot) / 2, rx: GATE.passage, ry: (WALL.foot - WALL.top) / 2 + 20, shape: 'rect' };

const house = (frame: 'village-house-a' | 'village-house-b' | 'watchtower', x: number, y: number, width: number): VillageProp =>
  ({ frame, texture: ferryTexture(frame), x, y, width, footprint: { rx: width * 0.45, ry: width * 0.2, shape: 'rect', offsetY: -width * 0.2 + 6 } });
const tree = (x: number, y: number): VillageProp => ({ frame: 'pine', x, y, width: 210, footprint: { rx: 31, ry: 21 } });

const PROPS: VillageProp[] = [
  { id: 'graben-barracks', frame: 'crates', texture: GRABEN_ART.barracks, x: BARRACKS_FRONT.x, y: BARRACKS_FRONT.y - 40, width: 600, label: '기사단 숙소',
    footprint: { rx: 270, ry: 98, shape: 'rect', offsetY: -92 } },
  house('village-house-a', 1690, 600, 460), house('village-house-b', 880, 410, 400), house('watchtower', 2130, 560, 170),
  { frame: 'well', texture: ferryTexture('well'), x: 1144, y: 700, width: 170, footprint: { rx: 66, ry: 28 } },
  { frame: 'crates', texture: ferryTexture('crates'), x: 2010, y: 760, width: 130, footprint: { rx: 52, ry: 22 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 900, y: 860, width: 60, footprint: { rx: 12, ry: 8 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1400, y: 860, width: 60, footprint: { rx: 12, ry: 8 } },
  { frame: 'boulders', x: 1960, y: 1500, width: 190, footprint: { rx: 76, ry: 32 } },
  { frame: 'boulders', x: 420, y: 2110, width: 180, footprint: { rx: 72, ry: 30 } },
  tree(180, 1480), tree(2090, 1980), tree(1650, 2180), tree(860, 2140),
];

/** 11장에서 종탑 거리 앞을 막는 팻말 (12장에서 종탑 거리가 열리면 무대가 치운다) */
export const GRABEN_CITY_ROAD_SPOT: Interactable = {
  id: 'graben-city-road', x: 1144, y: 480, radius: 120, markerHeight: 120,
  inspect: { label: '도시로 가는 길', text: '돌길이 종탑 쪽으로 곧게 뻗어 있다. 길목마다 「허가받은 볼일이 있는 이만」이라는 팻말이 서 있다.' },
};

export const GRABEN_MAP: GameMap = {
  id: GRABEN,
  name: '그라벤',
  hint: '그라벤 · 성벽 가득 법을 새긴 기사단의 도시',
  artBounds: { left: 0, top: 0, right: 2288, bottom: 2288 },
  bounds: { left: 50, top: 300, right: 2238, bottom: 2230 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [wallSide(0, GATE.x - GATE.passage), wallSide(GATE.x + GATE.passage, 2288)],
  spawn: GRABEN_FROM_PLATEAU,
  enemies: [],
  exits: [
    { to: PLATEAU_FOOT, zone: { left: 0, top: 1650, right: 110, bottom: 1950 }, arrive: PLATEAU_FROM_GRABEN,
      label: '◀ 벽 밑 길', labelAt: { x: 230, y: 1630 } },
    { to: 'graben-street', zone: { left: 960, top: 300, right: 1328, bottom: 375 }, arrive: { x: 1144, y: 1980 },
      label: '▲ 종탑 거리', labelAt: { x: 1144, y: 405 } },
    { to: 'graben-camp', zone: { left: 2140, top: 1640, right: 2238, bottom: 1890 }, arrive: { x: 240, y: 1180 },
      label: '▶ 성벽 밖 야영지', labelAt: { x: 2010, y: 1620 } },
  ],
  interactables: [
    { id: 'door-graben-barracks', ...BARRACKS_FRONT, radius: 72, markerHeight: 163, reach: { rx: 85, up: 41, down: 58 },
      enter: { to: GRABEN_BARRACKS, at: { x: 768, y: 724 }, label: '기사단 숙소', guideToInspection: true } },
  ],
};

// ---------------------------------------------------------------- 기사단 숙소

/** 창가의 책상과 침상 */
export const BARRACKS_DESK: Point = { x: 1060, y: 600 };
const furniture = (type: FerryInteriorPropId, x: number, y: number, width: number, rx: number, ry: number, id: string = type): VillageProp =>
  ({ id, frame: type, texture: `ferry-interior-${type}`, x, y, width, ...(rx ? { footprint: { rx, ry, shape: 'rect' as const, offsetY: -ry + 6 } } : { depth: -96 }) });

/** 침상 곁의 "쉬기" (11장을 마친 뒤 무대가 내놓는다) */
export const BARRACKS_REST_SPOT: Interactable = { id: 'rest-graben', x: 420, y: 625, radius: 90, markerHeight: 140 };

/** 숙소 규칙판 (12장 서브 「아홉 번째 양말」 진행 중에는 퀘스트 살펴보기 자리로 대체되고, 확인 뒤에는 아홉 번째 줄 「카이렌」이 반영된다) */
export const BARRACKS_RULES_SPOT: Interactable = {
  id: 'barracks-rules', x: 610, y: 440, radius: 95, markerHeight: 130,
  inspect: { label: '숙소 규칙', text: '「하나, 신발은 가지런히. 둘, 남의 양말을 신지 않는다. 셋, 둘을 어긴 이는 이름을 적는다.」 아래에 같은 이름이 여덟 번 적혀 있다.' },
};
export const BARRACKS_RULES_NINTH_SPOT: Interactable = {
  id: 'barracks-rules', x: 610, y: 440, radius: 95, markerHeight: 130,
  inspect: { label: '숙소 규칙', text: '「하나, 신발은 가지런히. 둘, 남의 양말을 신지 않는다. 셋, 둘을 어긴 이는 이름을 적는다.」 같은 이름이 여덟 번 적혀 있고, 아홉 번째 줄에 반듯한 글씨로 「카이렌」이라 적혀 있다.' },
};

/** 15장을 마친 뒤: 카이렌이 새 줄을 적었다 */
export const BARRACKS_RULES_FOURTH_SPOT: Interactable = {
  id: 'barracks-rules', x: 610, y: 440, radius: 95, markerHeight: 130,
  act: { button: '살펴보기', marker: '◆ 숙소 규칙판' },
  inspect: { label: '숙소 규칙', text: '맨 아래에 새 줄이 있다. 「넷, 불이 꺼진 마을에는 먼저 간다. 명령은 나중에 받는다.」 이름이 셋 적혀 있다. 카이렌, 이리스, 시온.' },
};

const BARRACKS_SPOTS: Interactable[] = [
  { id: 'exit-graben-barracks', x: 768, y: 852, radius: 75, markerHeight: 108, reach: { rx: 106, up: 59, down: 40 },
    enter: { to: GRABEN, at: { x: BARRACKS_FRONT.x, y: BARRACKS_FRONT.y + 85 }, label: '나가기' } },
];

export const GRABEN_BARRACKS_MAP: GameMap = {
  id: GRABEN_BARRACKS,
  name: '기사단 숙소',
  hint: '기사단 숙소 · 순찰조가 묵는 방이다',
  artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
  bounds: { left: 155, top: 421, right: 1381, bottom: 888 },
  walkPolygon: [178, 421, 1358, 421, 1381, 808, 865, 808, 865, 888, 671, 888, 671, 808, 155, 808],
  indoorThreshold: { x: 768, y: 888 },
  spawn: { x: 768, y: 724 },
  props: [
    furniture('bed', 262, 560, 149, 62, 37, 'barracks-bed-1'), furniture('bed', 432, 560, 149, 62, 37, 'barracks-bed-2'),
    furniture('bed', 262, 752, 149, 62, 37, 'barracks-bed-3'), furniture('hearth', 945, 461, 170, 73, 29),
    furniture('table', BARRACKS_DESK.x, BARRACKS_DESK.y - 40, 176, 72, 30, 'barracks-desk'), furniture('chair', 1190, 560, 61, 25, 20),
    furniture('rug', 760, 660, 245, 0, 0),
  ],
  buildings: [], npcs: [], obstacles: [], enemies: [], exits: [],
  interactables: BARRACKS_SPOTS,
};
