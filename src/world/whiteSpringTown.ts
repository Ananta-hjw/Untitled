import { ferryTexture } from './ferryVillage.ts';
import { reuseFerryRoomLayout } from './ferryInteriors.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp, WillowObjectId } from './villageLayout.ts';

/**
 * 하얀 샘 성읍 (5장, docs/story-chapter5.md).
 * 치유원을 둘러싸고 선 교단의 성읍. 서문으로 백합 순례길이 들어오고, 북쪽 끝의 치유원 문(문지기)으로
 * 치유원 마당(white-spring-hospice)에 오른다. 동문 밖은 수도회 약초밭(lily-herb-garden, 5장 서브 2)이다.
 * 바닥과 건물 다섯 채(순례자 여관·순례 용품점·성읍 관청·민가 둘)는 전용 그림을 쓰고,
 * 우물과 등잔 기둥은 물안개 나루 그림을 빌린다. 순례자 여관(in-white-spring-inn)에 들어가 카운터의 여관 안주인에게서 쉬어 가고,
 * 순례 용품점의 열린 진열대에서 용품점 주인이 해독초를 팔며, 용품점 동쪽 노천 모루의 성읍 대장장이가 강화·승급을 맡는다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 순례길에서 들어와 서는 자리 (서문) */
export const TOWN_FROM_ROAD: Point = { x: 260, y: 1300 };
/** 치유원 마당에서 내려와 서는 자리 (북쪽 치유원 문 아래) */
export const TOWN_FROM_HOSPICE: Point = { x: 1716, y: 330 };
/** 치유원 문지기의 자리 (치유원 문 앞) */
export const HOSPICE_GATEKEEPER_SPOT: Point = { x: 1880, y: 300 };
/** 성읍 광장의 우물 */
export const TOWN_WELL: Point = { x: 1716, y: 1300 };
/** 순례자 여관 문 앞 (문 그림 가운데 바로 아래) */
export const TOWN_INN_FRONT: Point = { x: 946, y: 1043 };
/** 순례 용품점의 열린 진열대 앞 (용품점 주인이 선다) */
export const OUTFITTER_SPOT: Point = { x: 2585, y: 1040 };
/** 용품점 동쪽의 노천 모루 (그림 아래 가운데) */
export const TOWN_ANVIL: Point = { x: 2960, y: 1110 };
/** 성읍 대장장이가 서는 자리 (모루 오른쪽) */
export const TOWN_SMITH_SPOT: Point = { x: 3060, y: 1090 };
/** 순례자 여관 앞 화톳불 (연출이 그린다. 쉬어 가기는 여관 안에서 한다) */
export const TOWN_INN_FIRE: Point = { x: 700, y: 1180 };
/** 광장의 사제 자리 (단계 3부터: 먼저 성읍에 들어와 있다) */
export const PRIEST_IN_TOWN: Point = { x: 1500, y: 1380 };
/** 메인 3 「하얀 샘의 약속」: 서문에서 시온을 배웅하는 미렐 (해 질 녘) */
export const MIREL_AT_TOWN_GATE: Point = { x: 480, y: 1250 };
/** 메인 3을 마친 뒤 서문에서 북서쪽을 바라보며 서는 자리 */
export const TOWN_GATE_DUSK: Point = { x: 330, y: 1330 };

const ASPECT: Partial<Record<WillowObjectId, number>> = {
  'willow-station': 826 / 959, 'willow-inn': 1000 / 960, 'willow-store': 979 / 833,
  'willow-dona-house': 866 / 819, 'willow-house': 900 / 822,
};

interface TownBuilding { id: WillowObjectId; label: string; x: number; y: number; width: number; texture: string }

/** 건물 (그림 아래 가운데가 땅에 닿는 곳) */
export const TOWN_BUILDINGS: readonly TownBuilding[] = [
  { id: 'willow-inn', texture: 'white-spring-pilgrim-inn', label: '순례자 여관', x: 960, y: 1000, width: 700 },
  { id: 'willow-store', texture: 'white-spring-pilgrim-outfitter', label: '순례 용품점', x: 2500, y: 1000, width: 620 },
  { id: 'willow-station', texture: 'white-spring-town-hall', label: '성읍 관청', x: 2750, y: 2050, width: 760 },
  { id: 'willow-dona-house', texture: 'white-spring-town-house-a', label: '', x: 1050, y: 2060, width: 540 },
  { id: 'willow-house', texture: 'white-spring-town-house-b', label: '', x: 1900, y: 2110, width: 430 },
];

const FRONT = 6;
function buildingWall(b: TownBuilding): Obstacle {
  const height = b.width * (ASPECT[b.id] ?? .74);
  const top = b.y - height * .5;
  return { x: b.x, y: (top + b.y + FRONT) / 2, rx: b.width * .45, ry: (b.y + FRONT - top) / 2, shape: 'rect' };
}

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  ...TOWN_BUILDINGS.map((b): VillageProp => ({
    frame: b.id, texture: b.texture, x: b.x, y: b.y, width: b.width, ...(b.label ? { label: b.label } : {}),
  })),
  { frame: 'well', texture: ferryTexture('well'), x: TOWN_WELL.x, y: TOWN_WELL.y, width: 170, footprint: { rx: 66, ry: 28 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1560, y: 600, width: 60, footprint: { rx: 12, ry: 8 } },
  { frame: 'lamp-post', texture: ferryTexture('lamp-post'), x: 1880, y: 600, width: 60, footprint: { rx: 12, ry: 8 } },
  { frame: 'crates', texture: ferryTexture('crates'), x: 2150, y: 1080, width: 120, footprint: { rx: 48, ry: 20 } },
  // 성읍 대장장이의 노천 작업터: 모루와 물통 (물안개 나루 실내 소품 그림, world/stages/whiteSpring.ts가 불러 둔다)
  { frame: 'anvil', texture: 'ferry-interior-anvil', x: TOWN_ANVIL.x, y: TOWN_ANVIL.y, width: 125, footprint: { rx: 48, ry: 22 } },
  { frame: 'barrel', texture: 'ferry-interior-barrel', x: TOWN_ANVIL.x - 120, y: TOWN_ANVIL.y - 20, width: 93, footprint: { rx: 34, ry: 20 } },
  tree('oak', 220, 500, 280), tree('pine', 3250, 500, 230), tree('oak', 3200, 1450, 260), tree('pine', 200, 2100, 230),
  tree('oak', 600, 1650, 240), tree('pine', 1300, 520, 200), tree('pine', 2150, 520, 200),
  { frame: 'flowers', x: 1550, y: 1450, width: 60 }, { frame: 'flowers', x: 1900, y: 1460, width: 60 },
  { frame: 'flowers', x: 1560, y: 820, width: 56 }, { frame: 'flowers', x: 1880, y: 820, width: 56 },
  { frame: 'sign', x: 1560, y: 330, width: 84, label: '하얀 샘 치유원', footprint: { rx: 15, ry: 11 } },
];

export const WHITE_SPRING_TOWN: GameMap = {
  id: 'white-spring-town',
  name: '하얀 샘 성읍',
  hint: '하얀 샘 성읍 · 치유원을 둘러싸고 선 순례자의 성읍',
  bounds: { left: 40, top: 80, right: 3392, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: TOWN_BUILDINGS.map(buildingWall),
  npcs: [],
  spawn: TOWN_FROM_ROAD,
  enemies: [],
  exits: [
    { to: 'lily-pilgrim-road', zone: { left: 40, top: 1150, right: 110, bottom: 1450 }, arrive: { x: 3180, y: 1050 },
      label: '◀ 백합 순례길', labelAt: { x: 260, y: 1140 } },
    { to: 'white-spring-hospice', zone: { left: 1580, top: 80, right: 1850, bottom: 150 }, arrive: { x: 1716, y: 2050 },
      label: '▲ 하얀 샘 치유원', labelAt: { x: 1716, y: 200 } },
    // 서브 2 「백합 수도회의 약초밭」: 동문 밖 약초밭 (원장에게서 서브를 받은 뒤에 열린다, world/stages/whiteSpring.ts)
    { to: 'lily-herb-garden', zone: { left: 3330, top: 1150, right: 3392, bottom: 1450 }, arrive: { x: 260, y: 1300 },
      label: '약초밭 ▶', labelAt: { x: 3180, y: 1140 } },
  ],
  interactables: [],
};

// ---------------------------------------------------------------- 순례자 여관 실내

export type WhiteSpringRoomId = 'in-white-spring-inn';
export const WHITE_SPRING_INN_ID: WhiteSpringRoomId = 'in-white-spring-inn';

/**
 * 순례자 여관 안: 전용 실내 원화가 아직 없어 물안개 나루 여관의 바닥 그림(roomArt)과 걷는 범위·출입구를 빌리고,
 * 가구는 나루의 개별 소품을 다르게 놓는다. 왼쪽 안쪽 카운터 뒤에 여관 안주인, 오른쪽은 화덕과 순례자들의 식탁.
 * 전용 원화가 나오면 roomArt만 바꾼다 (docs/story-chapter5.md 실내 예정).
 */
const innRoom = reuseFerryRoomLayout('inn', WHITE_SPRING_INN_ID, '순례자 여관',
  { to: 'white-spring-town', at: { x: TOWN_INN_FRONT.x, y: TOWN_INN_FRONT.y + 85 }, label: '나가기' }, [
    ['bottle-shelf', 285, 426, 210, 92, 24], ['inn-counter', 302, 541, 301, 138, 30],
    ['hearth', 1240, 463, 200, 89, 36], ['table', 1010, 575, 177, 75, 31],
    ['bench', 1000, 640, 124, 55, 16], ['bench', 1020, 510, 124, 55, 16],
    ['table', 420, 735, 154, 63, 28], ['chair', 311, 741, 62, 25, 18], ['chair', 530, 748, 62, 25, 18],
    ['rug', 760, 674, 238], ['cloth-rolls', 1320, 700, 128, 55, 23],
  ]);

export const WHITE_SPRING_INN_MAP: GameMap = {
  ...innRoom, roomArt: 'in-ferry-inn', hint: '순례자 여관 · 카운터의 안주인에게서 쉬어 갈 수 있어요',
};
/** 여관 안주인이 서는 자리 (카운터 뒤) */
export const INN_KEEPER_SPOT: Point = { x: 300, y: 470 };

export const WHITE_SPRING_INN_DOOR: Interactable = {
  id: 'door-white-spring-inn', ...TOWN_INN_FRONT, radius: 72, markerHeight: 163, reach: { rx: 85, up: 41, down: 58 },
  enter: { to: WHITE_SPRING_INN_ID, at: WHITE_SPRING_INN_MAP.spawn, label: '순례자 여관' },
};
