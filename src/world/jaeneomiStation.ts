import { reuseFerryRoomLayout } from './ferryInteriors.ts';
import { ferryTexture } from './ferryVillage.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp, WillowObjectId } from './villageLayout.ts';

/**
 * 재너미 역참 (4장 메인 2 「역참의 정보상」, docs/story-chapter4.md).
 * 피난민 야영지 동쪽, 고개 너머의 역참 마을. 행렬이 며칠 머물며 숨을 고른다.
 * 역참·주막·약방·마구간·민가 모두 전용 바깥 그림을 쓴다. 주막 안과 뒷방은 별도의 바닥과 가구로 구성한다.
 *
 *  - 서쪽: 피난민 야영지로 돌아가는 길, 행렬의 수레가 처음 서는 마당(CART_ARRIVALS).
 *  - 가운데 위: 역참(고드), 그 오른쪽 주막. 둘 사이 뒤쪽 비탈길이 전령 초소 언덕으로 오른다(메인 2의 3단락부터).
 *  - 오른쪽: 눈보라 고개로 나가는 길목의 약방(마그다). 로웬 치유소처럼 치료받을 수 있는 4장의 치료소다.
 *  - 아래: 행렬이 머물 세 자리(CART_SPOTS: 우물가, 마구간 곁, 헛간 처마 밑).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 야영지에서 들어와 서는 자리 (서쪽) */
export const STATION_ENTRY: Point = { x: 260, y: 1500 };
/** 전령 초소 언덕에서 내려와 서는 자리 (북쪽 비탈) */
export const STATION_FROM_POST: Point = { x: 2030, y: 300 };
/** 역참 앞마당 (고드가 서는 곳) */
export const STATION_YARD: Point = { x: 1500, y: 1110 };
/** 마을 우물 */
export const STATION_WELL: Point = { x: 2050, y: 1420 };

/** 행렬의 수레 셋: 처음 서는 자리(서쪽 마당)와 고드가 내준 자리. 순서는 한나네(우물가), 토마네(마구간 곁), 오르사(헛간 처마 밑). */
export const CART_ARRIVALS: readonly Point[] = [{ x: 700, y: 1250 }, { x: 760, y: 1640 }, { x: 560, y: 1950 }];
export const CART_SPOTS: readonly Point[] = [{ x: 2330, y: 1560 }, { x: 2900, y: 1880 }, { x: 950, y: 1930 }];
export const STATION_CART_WIDTH = 270;
/** 수레가 막는 자리 */
export const stationCartFootprint = (p: Point) => ({ x: p.x, y: p.y - 30, rx: Math.round(STATION_CART_WIDTH * .42), ry: 40 });

/** 건물 원화의 세로/가로 비율 */
type StationBuildingId = Extract<WillowObjectId, 'willow-station' | 'willow-inn' | 'willow-store' | 'willow-house'> | 'jaeneomi-apothecary';
const ASPECT: Record<StationBuildingId, number> = {
  'willow-station': 792 / 1210, 'willow-inn': 852 / 1083, 'willow-store': 665 / 1024, 'jaeneomi-apothecary': 745 / 1024, 'willow-house': 735 / 1024,
};
const STATION_BUILDING_TEXTURE: Record<StationBuildingId, string> = {
  'willow-station': 'jaeneomi-station-building',
  'willow-inn': 'jaeneomi-tavern-building',
  'jaeneomi-apothecary': 'jaeneomi-apothecary',
  'willow-store': 'jaeneomi-stable-building',
  'willow-house': 'jaeneomi-cottage-building',
};

interface StationBuilding { id: StationBuildingId; label: string; x: number; y: number; width: number }

export const STATION_BUILDINGS: StationBuilding[] = [
  { id: 'willow-station', label: '재너미 역참', x: 1500, y: 960, width: 760 },
  { id: 'willow-inn', label: '주막', x: 2500, y: 1000, width: 640 },
  { id: 'jaeneomi-apothecary', label: '약방', x: 3000, y: 1150, width: 440 },
  { id: 'willow-store', label: '', x: 1620, y: 2140, width: 520 },
  { id: 'willow-house', label: '', x: 400, y: 900, width: 400 },
];

const FRONT = 6;
function buildingWall(b: StationBuilding): Obstacle {
  const height = b.width * ASPECT[b.id]!;
  const top = b.y - height * .5;
  return { x: b.x, y: (top + b.y + FRONT) / 2, rx: b.width * .45, ry: (b.y + FRONT - top) / 2, shape: 'rect' };
}

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  ...STATION_BUILDINGS.map((b): VillageProp => ({
    frame: b.id,
    texture: STATION_BUILDING_TEXTURE[b.id],
    x: b.x, y: b.y, width: b.width, ...(b.label ? { label: b.label } : {}),
  })),
  tree('pine', 900, 260, 240), tree('pine', 1350, 230, 230), tree('pine', 2750, 250, 240), tree('pine', 3250, 420, 230),
  tree('pine', 160, 2150, 230), tree('pine', 3260, 2150, 240), tree('pine', 2300, 2180, 220), tree('pine', 3300, 1500, 220),
  { frame: 'well', texture: ferryTexture('well'), ...STATION_WELL, width: 150, footprint: { rx: 54, ry: 26 } },
  { frame: 'crates', texture: ferryTexture('crates'), x: 1880, y: 1050, width: 110, footprint: { rx: 44, ry: 18 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1140, y: 1160, width: 66, footprint: { rx: 12, ry: 8 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 2160, y: 1160, width: 66, footprint: { rx: 12, ry: 8 } },
  { frame: 'stump', x: 2700, y: 1600, width: 80, footprint: { rx: 28, ry: 12 } },
  { frame: 'sign', x: 420, y: 1360, width: 80, label: '피난민 야영지', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 1930, y: 470, width: 80, label: '전령 초소', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 3180, y: 960, width: 80, label: '눈보라 고개', footprint: { rx: 14, ry: 10 } },
];

export const JAENEOMI_STATION: GameMap = {
  id: 'jaeneomi-station',
  name: '재너미 역참',
  hint: '재너미 역참 · 고개 너머의 역참 마을',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: STATION_BUILDINGS.map(buildingWall),
  npcs: [],
  spawn: STATION_ENTRY,
  enemies: [],
  exits: [
    { to: 'refugee-camp', zone: { left: 0, top: 1350, right: 70, bottom: 1650 }, arrive: { x: 3200, y: 1520 },
      label: '◀ 피난민 야영지', labelAt: { x: 230, y: 1320 } },
    { to: 'messenger-post', zone: { left: 1880, top: 80, right: 2180, bottom: 150 }, arrive: { x: 1700, y: 2080 },
      label: '▲ 전령 초소 언덕', labelAt: { x: 2030, y: 200 } },
    // 4장 메인 3: 행렬과 함께 눈보라 고개로 (브람과 이야기한 뒤 열린다, world/stages/jaeneomiStation.ts)
    { to: 'blizzard-pass', zone: { left: 3362, top: 620, right: 3432, bottom: 900 }, arrive: { x: 260, y: 1200 },
      label: '눈보라 고개 ▶', labelAt: { x: 3220, y: 590 } },
  ],
  interactables: [],
};

// ---------------------------------------------------------------- 실내 (주막과 뒷방)

export type StationRoomId = 'in-jaeneomi-tavern' | 'in-jaeneomi-backroom';

/** 주막 안, 왼쪽 안벽의 뒷방 문 (주막 주인이 "뒷방. 노크는 세 번"이라고 한 뒤에 열린다) */
export const BACKROOM_DOOR: Point = { x: 995, y: 385 };
/** 뒷방에서 나오면 서는 자리 (뒷방 문에서 조금 앞) */
const FROM_BACKROOM: Point = { x: 995, y: 524 };
/** 주막 주인이 서는 자리 (카운터 오른쪽 끝, 뒷방 문과 멀리) */
export const TAVERN_KEEPER_SPOT: Point = { x: 491, y: 421 };
/** 뒷방에서 라젠이 서는 자리 (지도 탁자 왼쪽) */
export const RAZEN_SPOT: Point = { x: 688, y: 483 };
/** 뒷방 지도 탁자 앞 (라젠이 펼쳐 둔 지도를 살펴보는 자리) */
export const RAZEN_MAP_TABLE: Point = { x: 843, y: 631 };

const HALL_DOOR = { x: 353, y: 917 };
const BACK_EXIT = { x: 736, y: 915 };
const HALL_ARRIVAL = { x: HALL_DOOR.x, y: 798 };
const BACKROOM_ARRIVAL = { x: BACK_EXIT.x, y: 802 };
const outside = { x: 2468, y: 1043 };

export const TAVERN_DOOR: Interactable = {
  id: 'door-jaeneomi-tavern', ...outside, radius: 72, markerHeight: 163, reach: { rx: 85, up: 41, down: 58 },
  enter: { to: 'in-jaeneomi-tavern', at: HALL_ARRIVAL, label: '주막' },
};

interface StationFurniture { name: string; x: number; y: number; width: number; footprint: { rx: number; ry: number } }

export const STATION_FURNITURE: Record<StationRoomId, StationFurniture[]> = {
  'in-jaeneomi-tavern': [
    { name: 'counter', x: 505, y: 479, width: 290, footprint: { rx: 126, ry: 30 } },
    { name: 'round-table', x: 760, y: 659, width: 166, footprint: { rx: 64, ry: 42 } },
    { name: 'bench', x: 1260, y: 560, width: 146, footprint: { rx: 63, ry: 23 } },
  ],
  'in-jaeneomi-backroom': [
    { name: 'map-table', x: 853, y: 555, width: 228, footprint: { rx: 100, ry: 33 } },
    { name: 'chair', x: 1055, y: 559, width: 99, footprint: { rx: 36, ry: 24 } },
    { name: 'shelf', x: 275, y: 419, width: 157, footprint: { rx: 68, ry: 23 } },
  ],
};

function room(id: StationRoomId, name: string, out: Interactable['enter'], extra: Interactable[] = []): GameMap {
  const hall = id === 'in-jaeneomi-tavern';
  const door = hall ? HALL_DOOR : BACK_EXIT;
  const spawn = hall ? HALL_ARRIVAL : BACKROOM_ARRIVAL;
  return {
    id,
    name,
    hint: `${name} · 문 앞에서 나가기를 누르면 밖으로 나가요`,
    artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
    bounds: hall ? { left: 93, top: 382, right: 1435, bottom: 897 } : { left: 108, top: 370, right: 1423, bottom: 897 },
    indoorThreshold: door,
    obstacles: [
      ...STATION_FURNITURE[id].map(p => ({ x: p.x, y: p.y - 12, ...p.footprint })),
      ...(hall ? [{ x: 248, y: 411, rx: 101, ry: 35 }, { x: 1370, y: 425, rx: 56, ry: 65 }] : []),
    ],
    props: [], buildings: [], npcs: [], enemies: [], exits: [],
    spawn,
    interactables: [{
      id: `exit-${id.slice('in-'.length)}`, x: door.x, y: door.y - 47, radius: 75, markerHeight: 108,
      reach: { rx: 120, up: 55, down: 35 }, enter: out,
    }, ...extra],
  };
}

export const STATION_INTERIOR_MAPS: Record<StationRoomId, GameMap> = {
  'in-jaeneomi-tavern': room('in-jaeneomi-tavern', '재너미 주막',
    { to: 'jaeneomi-station', at: { x: outside.x, y: outside.y + 85 }, label: '나가기' },
    [{ id: 'door-jaeneomi-backroom', ...BACKROOM_DOOR, radius: 70, markerHeight: 150, reach: { rx: 80, up: 40, down: 60 },
      enter: { to: 'in-jaeneomi-backroom', at: BACKROOM_ARRIVAL, label: '뒷방' } }]),
  'in-jaeneomi-backroom': room('in-jaeneomi-backroom', '주막 뒷방',
    { to: 'in-jaeneomi-tavern', at: FROM_BACKROOM, label: '나가기' }),
};

// ---------------------------------------------------------------- 역참 본관

export const STATION_OFFICE_ID = 'in-jaeneomi-station';
export type StationOfficeId = typeof STATION_OFFICE_ID;

// 건물 정면 가운데 이중문. 고드는 마당에서 행렬을 맞는다.
const OFFICE_OUTSIDE: Point = { x: 1482, y: 1003 };
const OFFICE_EXIT: Point = { x: 768, y: 892 };
const OFFICE_ARRIVAL: Point = { x: 768, y: 761 };

export const STATION_OFFICE_DOOR: Interactable = {
  id: 'door-jaeneomi-station', ...OFFICE_OUTSIDE, radius: 72, markerHeight: 163,
  reach: { rx: 85, up: 41, down: 58 },
  enter: { to: STATION_OFFICE_ID, at: OFFICE_ARRIVAL, label: '역참 본관' },
};

export const STATION_OFFICE_MAP: GameMap = {
  id: STATION_OFFICE_ID,
  name: '재너미 역참 본관',
  hint: '재너미 역참 본관 · 전령들의 우편 접수실',
  artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
  bounds: { left: 116, top: 400, right: 1420, bottom: OFFICE_EXIT.y },
  walkPolygon: [152, 400, 1384, 400, 1420, 790, 862, 790, 862, 892, 674, 892, 674, 790, 116, 790],
  indoorThreshold: OFFICE_EXIT,
  spawn: OFFICE_ARRIVAL,
  props: [
    { id: 'station-reception-counter', frame: 'table', texture: 'station-reception-counter', x: 563, y: 548, width: 285,
      footprint: { rx: 131, ry: 33, offsetY: -24, shape: 'rect' } },
    { id: 'station-guest-register', frame: 'table', texture: 'station-guest-register', x: 863, y: 549, width: 102,
      footprint: { rx: 41, ry: 21, offsetY: -15, shape: 'rect' } },
    { id: 'station-mail-shelf', frame: 'crates', texture: 'station-mail-shelf', x: 1235, y: 480, width: 246,
      footprint: { rx: 108, ry: 30, offsetY: -24, shape: 'rect' } },
    { id: 'station-mail-satchel', frame: 'crates', texture: 'station-mail-satchel', x: 1284, y: 654, width: 134,
      footprint: { rx: 56, ry: 22, offsetY: -16, shape: 'rect' } },
  ],
  buildings: [], npcs: [], enemies: [], exits: [],
  interactables: [
    { id: 'exit-jaeneomi-station', x: OFFICE_EXIT.x, y: 855, radius: 75, markerHeight: 108,
      reach: { rx: 105, up: 48, down: 42 },
      enter: { to: 'jaeneomi-station', at: { x: OFFICE_OUTSIDE.x - 100, y: OFFICE_OUTSIDE.y + 89 }, label: '마당으로 나가기' } },
    { id: 'station-arrival-register', x: 863, y: 587, radius: 76, markerHeight: 135,
      inspect: { label: '도착 명부', text: '전령과 나그네가 묵은 날을 적어 둔 명부다. 눈이 많이 온 날에는 출발 날짜를 적는 칸을 비워 두었다.' } },
    { id: 'station-mail-sorting', x: 1235, y: 525, radius: 76, markerHeight: 160,
      inspect: { label: '우편물 선반', text: '고개를 넘는 편지들이 행선지별로 꽂혀 있다. 궂은 날을 견디도록 겉봉을 밀랍으로 봉했다.' } },
  ],
};

// ---------------------------------------------------------------- 약방 (4장의 치료소)

export type ApothecaryId = 'in-jaeneomi-apothecary';
export const APOTHECARY_ID: ApothecaryId = 'in-jaeneomi-apothecary';

/** 약방 문 앞 (약방 건물 그림 가운데의 문) */
const APOTHECARY_OUTSIDE: Point = { x: 2996, y: 1193 };
/** 약방 안의 치료 침대 옆 "치료받기" 자리 (안쪽 침대의 발치) */
export const APOTHECARY_BED_SPOT: Interactable = { id: 'heal-jaeneomi', x: 1010, y: 640, radius: 75, markerHeight: 150 };
/** 마그다가 서는 자리 (약재 카운터 뒤) */
export const APOTHECARY_KEEPER_SPOT: Point = { x: 420, y: 495 };
/** 치료 중 마그다가 서는 침대 왼쪽 통로. */
export const APOTHECARY_TREATMENT_SPOT: Point = { x: 910, y: 605 };

/**
 * 재너미 약방: 전용 바닥 원화 위에 약초 가게와 같은 통로와 출입구를 쓴다.
 * 왼쪽은 약재 선반과 카운터, 오른쪽은 치료 침대 둘. 침대 발치에서 치료받을 수 있다.
 */
const apothecary = reuseFerryRoomLayout('herbalist-shop', APOTHECARY_ID, '재너미 약방',
  { to: 'jaeneomi-station', at: { x: APOTHECARY_OUTSIDE.x, y: APOTHECARY_OUTSIDE.y + 85 }, label: '나가기' }, [
    ['herb-shelf', 291, 461, 223, 91, 29], ['herb-counter', 375, 572, 244, 107, 31],
    ['herb-box', 233, 711, 126, 50, 24], ['cupboard', 1290, 458, 172, 67, 25],
    ['bed', 1010, 560, 133, 56, 62], ['bed', 1240, 640, 133, 56, 62],
    ['barrel', 1350, 740, 93, 34, 22], ['rug', 700, 702, 222],
  ]);

/** 침대의 치료받기 자리는 맵 연출(world/stages/jaeneomiStation.ts의 APOTHECARY_BED)이 붙인다. */
export const APOTHECARY_MAP: GameMap = { ...apothecary, hint: '재너미 약방 · 침대 곁에서 치료받을 수 있어요' };

export const APOTHECARY_DOOR: Interactable = {
  id: 'door-jaeneomi-apothecary', ...APOTHECARY_OUTSIDE, radius: 72, markerHeight: 163, reach: { rx: 85, up: 41, down: 58 },
  enter: { to: APOTHECARY_ID, at: APOTHECARY_MAP.spawn, label: '약방' },
};
