import type { FerryInteriorPropId } from './ferryInteriors.ts';
import type { GameMap, Point } from './maps.ts';
import { CELLAR_FRONT, SUNLIT_VILLAGE } from './sunlitVillage.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 해받이 마을의 지하 창고 (15장 메인 2 「창고 안의 사람들」, docs/story-part3.md 제15장).
 * 마을 사람 스물셋이 하룻밤을 버틴 곳. 바닥 원화는 assets/chapter15/cellar/ground.webp(1536×1024)이고 남쪽 계단이 출입구다.
 * 가구는 나루 실내의 소품을 빌린다. Phaser를 쓰지 않는다 (tools/maps.test.mjs).
 */
export const JORN_CELLAR = 'in-sunlit-cellar' as const;
export type SunlitRoomId = typeof JORN_CELLAR;

export const CELLAR_ENTRY: Point = { x: 768, y: 760 };
/** 천장의 금 (무대가 그린다) */
export const CELLAR_CRACK: Point = { x: 860, y: 175 };

const prop = (type: FerryInteriorPropId, x: number, y: number, width: number, rx: number, ry: number, id = `cellar-${type}`): VillageProp =>
  ({ id, frame: type, texture: `ferry-interior-${type}`, x, y, width, footprint: { rx, ry, shape: 'rect', offsetY: -ry + 6 } });

export const JORN_CELLAR_MAP: GameMap = {
  id: JORN_CELLAR,
  name: '지하 창고',
  hint: '해받이 마을 지하 창고 · 천장에 금이 가 있다',
  artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
  bounds: { left: 175, top: 300, right: 1365, bottom: 950 },
  walkPolygon: [215, 300, 1325, 300, 1365, 765, 905, 765, 905, 950, 620, 950, 620, 765, 175, 765],
  indoorThreshold: { x: 768, y: 950 },
  spawn: CELLAR_ENTRY,
  props: [
    prop('herb-shelf', 380, 372, 193, 82, 22), prop('flour-sacks', 1130, 372, 150, 62, 26),
    prop('barrel', 1270, 420, 96, 36, 24, 'cellar-barrel-1'), prop('barrel', 1300, 520, 96, 36, 24, 'cellar-barrel-2'),
    prop('bench', 330, 690, 157, 67, 21),
  ],
  buildings: [], npcs: [], obstacles: [], enemies: [], exits: [],
  interactables: [
    { id: 'exit-sunlit-cellar', x: 768, y: 912, radius: 75, markerHeight: 108, reach: { rx: 106, up: 59, down: 40 },
      enter: { to: SUNLIT_VILLAGE, at: { x: CELLAR_FRONT.x, y: CELLAR_FRONT.y + 85 }, label: '나가기' } },
  ],
};
