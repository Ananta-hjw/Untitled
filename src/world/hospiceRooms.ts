import type { FerryInteriorPropId } from './ferryInteriors.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap, MapId, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';
import { INFIRMARY } from './whiteSpringHospice.ts';

export const HOSPICE_WARD = 'in-white-spring-hospice-ward';
export const HOSPICE_HERB_ROOM = 'in-white-spring-hospice-herb';
export const HOSPICE_PRAYER_ROOM = 'in-white-spring-hospice-prayer';
export type HospiceRoomId = typeof HOSPICE_WARD | typeof HOSPICE_HERB_ROOM | typeof HOSPICE_PRAYER_ROOM;

export const CORNER_BED = { x: 1185, y: 540 };
export const WARD_BED_WIDTH = 180;
export const CLOUDED_BASIN = { x: 1100, y: 568 };
const WARD_ENTRANCE = { x: INFIRMARY.x, y: INFIRMARY.y + 43 };
const HERB_DOOR = { x: 362, y: 442 };
const PRAYER_DOOR = { x: 770, y: 442 };
const WARD_SPAWN = { x: 770, y: 714 };
const SIDE_ROOM_SPAWN = { x: 768, y: 714 };

function door(id: string, at: Point, to: MapId, arrival: Point, label: string, guideToInspection = false): Interactable {
  return { id, ...at, radius: 78, markerHeight: 150, reach: { rx: 100, up: 47, down: 61 }, enter: { to, at: arrival, label, guideToInspection } };
}

export const HOSPICE_WARD_DOOR = door('door-hospice-ward', WARD_ENTRANCE, HOSPICE_WARD, WARD_SPAWN, '치유원 병실', true);

function furniture(texture: string, x: number, y: number, width: number, rx: number, ry: number, id = texture): VillageProp {
  const frame = texture.startsWith('ferry-interior-') ? texture.slice('ferry-interior-'.length) as FerryInteriorPropId : 'bed';
  return { id, frame, texture, x, y, width, footprint: { rx, ry, offsetY: -ry + 6, shape: 'rect' } };
}

function room(id: HospiceRoomId, name: string, spawn: Point, props: VillageProp[],
  out: { to: MapId; at: Point; label: string }, others: Interactable[] = []): GameMap {
  const threshold = { x: spawn.x, y: 891 };
  return {
    id, name, hint: `하얀 샘 치유원 · ${name}`,
    artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
    bounds: { left: 124, top: 410, right: 1412, bottom: threshold.y },
    walkPolygon: [165, 410, 1370, 410, 1390, 772, threshold.x + 93, 838,
      threshold.x + 93, 891, threshold.x - 93, 891, threshold.x - 93, 838, 124, 838],
    indoorThreshold: threshold,
    spawn, props, buildings: [], npcs: [], enemies: [], exits: [],
    interactables: [
      door(`exit-${id.slice(3)}`, { x: threshold.x, y: 860 }, out.to, out.at, out.label), ...others,
    ],
  };
}

export const HOSPICE_ROOMS: Record<HospiceRoomId, GameMap> = {
  [HOSPICE_WARD]: room(HOSPICE_WARD, '치유원 병실', WARD_SPAWN, [
    ...[{ x: 225, y: 530 }, { x: 563, y: 530 }, { x: 974, y: 530 }, CORNER_BED]
      .map((bed, i) => furniture('white-spring-bed', bed.x, bed.y, WARD_BED_WIDTH, 76, 32, `hospice-ward-bed-${i + 1}`)),
    furniture('white-spring-bedside-table', 1080, 493, 68, 26, 14),
    furniture('white-spring-privacy-screen', 1325, 559, 111, 46, 13),
    furniture('white-spring-linen-basket', 233, 704, 74, 30, 15),
    furniture('white-spring-supply-cupboard', 1292, 724, 126, 53, 24),
    { frame: 'sign', texture: 'hospice-herb-door', x: HERB_DOOR.x, y: HERB_DOOR.y - 104, width: 148, depth: -95 },
  ], { to: 'white-spring-hospice', at: { x: WARD_ENTRANCE.x, y: WARD_ENTRANCE.y + 85 }, label: '마당으로 나가기' }, [
    door('door-hospice-herb', HERB_DOOR, HOSPICE_HERB_ROOM, SIDE_ROOM_SPAWN, '미렐의 약초실', true),
    door('door-hospice-prayer', PRAYER_DOOR, HOSPICE_PRAYER_ROOM, SIDE_ROOM_SPAWN, '기도실'),
  ]),
  [HOSPICE_HERB_ROOM]: room(HOSPICE_HERB_ROOM, '미렐의 약초실', SIDE_ROOM_SPAWN, [
    furniture('white-spring-supply-cupboard', 314, 526, 145, 57, 25),
    furniture('hospice-herb-workbench', 542, 559, 230, 101, 35),
    furniture('ferry-interior-herb-shelf', 1180, 475, 193, 82, 22),
    furniture('ferry-interior-herb-box', 346, 636, 117, 46, 24),
    furniture('ferry-interior-barrel', 1253, 677, 96, 36, 24),
  ], { to: HOSPICE_WARD, at: { x: HERB_DOOR.x, y: 570 }, label: '병실로 돌아가기' }),
  [HOSPICE_PRAYER_ROOM]: room(HOSPICE_PRAYER_ROOM, '백합 기도실', SIDE_ROOM_SPAWN, [
    furniture('hospice-petal-angel', 559, 494, 171, 56, 23),
    furniture('hospice-prayer-altar', 768, 497, 229, 99, 38),
    furniture('ferry-interior-bench', 400, 635, 157, 67, 21, 'prayer-bench-left'),
    furniture('ferry-interior-bench', 1130, 635, 157, 67, 21, 'prayer-bench-right'),
  ], { to: HOSPICE_WARD, at: { x: PRAYER_DOOR.x, y: 569 }, label: '병실로 돌아가기' }, [{
    id: 'hospice-prayer-altar', x: 768, y: 557, radius: 112, markerHeight: 130,
    inspect: { label: '백합 제단', text: '백합이 새겨진 작은 제단이다. 곁의 돌 천사는 꽃잎으로 된 날개를 접고 있다. 기도문 아래에 환자들의 이름을 적은 종이가 놓여 있다.' },
  }]),
};
