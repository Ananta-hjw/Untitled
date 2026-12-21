import { ferryTexture } from './ferryVillage.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp, WillowObjectId } from './villageLayout.ts';

/**
 * 하얀 샘 성읍 (5장, docs/story-chapter5.md).
 * 치유원을 둘러싸고 선 교단의 성읍. 서문으로 백합 순례길이 들어오고, 북쪽 끝의 치유원 문(문지기)으로
 * 치유원 마당(white-spring-hospice)에 오른다. 동문 밖은 수도회 약초밭(lily-herb-garden, 5장 서브 2)이다.
 * 바닥과 건물 다섯 채(순례자 여관·순례 용품점·성읍 관청·민가 둘)는 전용 그림을 쓰고,
 * 우물과 등잔 기둥은 물안개 나루 그림을 빌린다. 순례자 여관 앞의 여관 주인에게서 쉬어 간다.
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
/** 순례자 여관 문 앞 (여관 주인이 선다) */
export const TOWN_INN_FRONT: Point = { x: 960, y: 1060 };
/** 순례 용품점 문 앞 (용품점 장인이 선다) */
export const TOWN_OUTFITTER_FRONT: Point = { x: 2500, y: 1060 };
/** 순례자 여관 앞 화톳불 (쉬어 가는 자리, 연출이 그린다) */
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
