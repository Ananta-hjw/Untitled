import { ferryTexture } from './ferryVillage.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp, WillowObjectId, WillowStorePropId } from './villageLayout.ts';

/**
 * 버들목 (3장 메인 1·2, docs/story-chapter3.md "3장 맵 구성").
 * 강가 마을. 4800×3200 바닥(src/assets/maps/willow-village/ground*.webp)을 원본 크기로 놓고, 빈 집터 위에 건물 그림을 얹는다
 * (물안개 나루와 같은 방식). 서쪽은 강가 길, 북쪽은 버들밭, 동쪽 강가에는 강길 끝 작은 나루터(메인 2)가 있다.
 * 남동쪽 아래 흙길은 순례자 길(메인 3)로 이어진다. 메인 3 "시들지 않는 정원"을 받기 전에는 장면이 출구를 막는다.
 * 역참·여관·잡화점은 들어갈 수 있다. 잡화점 가구는 바닥 위에 별도 소품으로 배치한다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

const WIDTH = 4800;
const HEIGHT = 3200;

/** 강가 길에서 들어와 서는 자리 (서쪽 흙길) */
export const WILLOW_FROM_ROAD: Point = { x: 220, y: 1600 };
/** 강길 끝 작은 나루터 (메인 2에서 조안과 헤어지는 곳) */
export const WILLOW_DOCK_END: Point = { x: 4050, y: 1600 };
/** 마을 한가운데 우물 (서브 「아린의 화분」에서 물을 긷는다) */
export const WILLOW_WELL: Point = { x: 1850, y: 1980 };
/** 도나의 집 앞, 아린의 화분을 놓는 자리 (서브 「아린의 화분」) */
export const ARIN_POT: Point = { x: 2820, y: 2700 };

export const willowTexture = (id: WillowObjectId): string => `willow-${id.slice('willow-'.length)}`;

/** 그림의 세로/가로 비율 (src/assets/maps/willow-village/objects.json) */
const ASPECT: Record<WillowObjectId, number> = {
  'willow-station': 680 / 1024, 'willow-inn': 755 / 1024, 'willow-store': 742 / 1024,
  'willow-dona-house': 745 / 1024, 'willow-house': 736 / 1024, 'willow-tree': 499 / 512,
};

interface WillowBuilding {
  id: WillowObjectId;
  label: string;
  /** 그림 아래 가운데(땅에 닿는 곳) */
  x: number; y: number;
  width: number;
}

/** 건물은 바닥 그림의 빈 집터 위에 앉힌다. */
export const WILLOW_BUILDINGS: WillowBuilding[] = [
  { id: 'willow-station', label: '버들목 역참', x: 855, y: 960, width: 860 },
  { id: 'willow-inn', label: '버들목 여관', x: 2610, y: 1110, width: 720 },
  { id: 'willow-store', label: '잡화점', x: 1230, y: 2720, width: 660 },
  { id: 'willow-dona-house', label: '도나의 집', x: 2805, y: 2440, width: 580 },
  { id: 'willow-house', label: '', x: 345, y: 3040, width: 450 },
];

const aspectOf = (b: WillowBuilding) => ASPECT[b.id];

const FRONT = 6;
function buildingWall(b: WillowBuilding): Obstacle {
  const height = b.width * aspectOf(b);
  const top = b.y - height * .5;
  return { x: b.x, y: (top + b.y + FRONT) / 2, rx: b.width * .45, ry: (b.y + FRONT - top) / 2, shape: 'rect' };
}

function buildingProp(b: WillowBuilding): VillageProp {
  return { frame: b.id, texture: willowTexture(b.id), x: b.x, y: b.y, width: b.width, ...(b.label ? { label: b.label } : {}) };
}

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const willowTree = (x: number, y: number, width: number): VillageProp =>
  ({ frame: 'willow-tree', texture: willowTexture('willow-tree'), x, y, width, footprint: { rx: Math.round(width * .12), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  ...WILLOW_BUILDINGS.map(buildingProp),
  // 강가의 버드나무와 마을 둘레의 나무
  willowTree(3300, 620, 320), willowTree(3200, 2150, 320), willowTree(2000, 1050, 280),
  tree('pine', 150, 700, 220), tree('oak', 160, 2250, 280), tree('pine', 2250, 3000, 220),
  { frame: 'mooring-post', texture: ferryTexture('mooring-post'), x: 4160, y: 1500, width: 42, footprint: { rx: 12, ry: 8 } },
  { frame: 'rowboat', texture: ferryTexture('rowboat'), x: 4420, y: 1880, width: 150 },
  { frame: 'crates', texture: ferryTexture('crates'), x: 1420, y: 1010, width: 120, footprint: { rx: 48, ry: 20 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1980, y: 1380, width: 70, footprint: { rx: 12, ry: 8 } },
  { frame: 'well', texture: ferryTexture('well'), ...WILLOW_WELL, width: 160, footprint: { rx: 58, ry: 28 } },
  { frame: 'sign', x: 3160, y: 2900, width: 80, label: '순례자 길', footprint: { rx: 14, ry: 10 } },
];

export const WILLOW_VILLAGE: GameMap = {
  id: 'willow-village',
  name: '버들목',
  hint: '버들목 · 강가의 마을',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 0, top: 0, right: 4200, bottom: 3170 },
  // 마을 땅과 강가 자갈, 동쪽의 나무 잔교. 강물은 밖이다.
  walkPolygon: [
    0, 30, 3690, 30, 3560, 600, 3420, 1200, 3330, 1490, 4180, 1490, 4180, 1720, 3360, 1720,
    3420, 2400, 3560, 2850, 3780, 3170, 0, 3170,
  ],
  props: PROPS,
  buildings: [],
  obstacles: WILLOW_BUILDINGS.map(buildingWall),
  npcs: [],
  spawn: WILLOW_FROM_ROAD,
  enemies: [],
  exits: [
    { to: 'river-road', zone: { left: 0, top: 1410, right: 70, bottom: 1800 }, arrive: { x: 4560, y: 1440 },
      label: '◀ 강가 길', labelAt: { x: 210, y: 1390 } },
    { to: 'willow-field', zone: { left: 1600, top: 0, right: 1940, bottom: 80 }, arrive: { x: 1250, y: 1880 },
      label: '▲ 버들밭', labelAt: { x: 1770, y: 120 } },
    // 남동쪽 흙길 (바닥 그림에서 길이 아래로 빠지는 곳)
    { to: 'pilgrim-road', zone: { left: 3060, top: 3110, right: 3360, bottom: 3170 }, arrive: { x: 330, y: 210 },
      label: '▼ 순례자 길', labelAt: { x: 3210, y: 3060 } },
  ],
  interactables: [],
};

// ---------------------------------------------------------------- 실내

export type WillowRoomId = 'in-willow-inn' | 'in-willow-station' | 'in-willow-store';

interface Room {
  name: string;
  building: WillowObjectId;
  /** 바깥 건물 그림의 왼쪽을 0, 오른쪽을 1로 잰 문 가운데 */
  doorFraction: number;
  /** 실내 원화(1536×1024)에서 잰 걸을 수 있는 바닥 (문 앞 깔개까지) */
  floor: number[];
  /** 문턱 가운데 (원화 좌표) */
  door: Point;
  /** 그림에 그려진 가구: 보이지 않는 장애물 */
  furniture?: Obstacle[];
  props?: VillageProp[];
}

const rect = (x: number, y: number, rx: number, ry: number): Obstacle => ({ x, y, rx, ry, shape: 'rect' });

function storeFurniture(frame: WillowStorePropId, x: number, y: number, width: number, rx: number, ry: number): VillageProp {
  return { frame, texture: `willow-interior-${frame}`, x, y, width, footprint: { rx, ry, offsetY: 4 - ry, shape: 'rect' } };
}

export const WILLOW_STORE_PROPS = [
  storeFurniture('store-counter', 963, 610, 350, 160, 40),
  storeFurniture('store-shelf', 1194, 488, 295, 134, 22),
  storeFurniture('store-display', 360, 640, 250, 111, 51),
  storeFurniture('store-stock', 1265, 768, 190, 82, 37),
];

export const WILLOW_ROOMS: Record<WillowRoomId, Room> = {
  // 벽난로·카운터·2층 계단, 왼쪽 탁자 둘과 오른쪽 탁자·긴 의자
  'in-willow-inn': {
    name: '버들목 여관', building: 'willow-inn', doorFraction: .51,
    floor: [120, 430, 1440, 430, 1460, 850, 930, 850, 930, 900, 560, 900, 560, 850, 70, 850],
    door: { x: 745, y: 892 },
    furniture: [rect(910, 418, 190, 52), rect(240, 520, 120, 95), rect(230, 725, 135, 105), rect(1255, 535, 90, 80), rect(1400, 545, 45, 85)],
  },
  // 편지 선반·바스크의 카운터, 오른쪽 렌의 지도 탁자, 왼쪽 아래 상자와 자루
  'in-willow-station': {
    name: '버들목 역참', building: 'willow-station', doorFraction: .24,
    floor: [110, 580, 300, 480, 1420, 480, 1450, 850, 900, 850, 900, 900, 605, 900, 605, 850, 80, 850],
    door: { x: 752, y: 892 },
    furniture: [rect(955, 478, 290, 88), rect(240, 745, 170, 105), rect(1250, 675, 205, 118), rect(1360, 805, 95, 45)],
  },
  'in-willow-store': {
    name: '버들목 잡화점', building: 'willow-store', doorFraction: .666,
    floor: [306, 463, 1407, 463, 1452, 832, 882, 832, 882, 897, 615, 897, 615, 832, 83, 832, 115, 613, 292, 519],
    door: { x: 750, y: 889 },
    props: WILLOW_STORE_PROPS,
  },
};

function exteriorDoor(room: Room): Point {
  const b = WILLOW_BUILDINGS.find(w => w.id === room.building)!;
  return { x: Math.round(b.x + b.width * (room.doorFraction - .5)), y: b.y + 43 };
}

const arrival = (room: Room): Point => ({ x: room.door.x, y: room.door.y - 160 });

export const WILLOW_DOORS: Interactable[] = (Object.entries(WILLOW_ROOMS) as [WillowRoomId, Room][]).map(([id, room]) => ({
  id: `door-${id.slice('in-'.length)}`, ...exteriorDoor(room), radius: 72, markerHeight: 163,
  reach: { rx: 85, up: 41, down: 58 },
  enter: { to: id, at: arrival(room), label: room.name },
}));

function interiorMap(id: WillowRoomId, room: Room): GameMap {
  const door = exteriorDoor(room);
  return {
    id,
    name: room.name,
    hint: `${room.name} · 문 앞에서 나가기를 누르면 밖으로 나가요`,
    artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
    bounds: { left: 60, top: 400, right: 1470, bottom: room.door.y + 10 },
    walkPolygon: room.floor,
    indoorThreshold: room.door,
    obstacles: room.furniture ?? [],
    props: room.props ?? [], buildings: [], npcs: [], enemies: [], exits: [],
    spawn: arrival(room),
    interactables: [{
      id: `exit-${id.slice('in-'.length)}`, x: room.door.x, y: room.door.y - 20, radius: 75, markerHeight: 108,
      reach: { rx: 120, up: 55, down: 35 },
      enter: { to: 'willow-village', at: { x: door.x, y: door.y + 85 }, label: '나가기' },
    }],
  };
}

export const WILLOW_INTERIOR_MAPS = Object.fromEntries((Object.entries(WILLOW_ROOMS) as [WillowRoomId, Room][])
  .map(([id, room]) => [id, interiorMap(id, room)])) as Record<WillowRoomId, GameMap>;
