import type { GameMap } from './maps.ts';
import type { Interactable } from './interactables.ts';
import { foundryTexture } from './abandonedFoundry.ts';
import { ferryTexture } from './ferryVillage.ts';
import { GORGE_ENTRY } from './pilgrimGorge.ts';

export const EAST_BANK_ARRIVAL = { x: 660, y: 575 };
export const EAST_BANK_TRAIL: Interactable = {
  id: 'east-bank-trail', x: 1195, y: 467, radius: 100, markerHeight: 108,
  inspect: { label: '동쪽 숲길', text: '북쪽 여울 쪽 강둑을 따라 내려오다 숲 안으로 꺾어 들어간 큰 짐승 발자국에 깊은 발톱 자국이 남아 있다.' },
  dialogue: 'east-bank-trail',
};
export const FERRY_EAST_BANK_BOAT: Interactable = {
  id: 'ferry-east-bank-boat', x: 3410, y: 2150, radius: 105, markerHeight: 115,
  enter: { to: 'east-bank', at: EAST_BANK_ARRIVAL, label: '동쪽 강변으로', boat: true },
};

export const EAST_BANK: GameMap = {
  id: 'east-bank',
  name: '동쪽 강변',
  hint: '동쪽 강변 · 조안과 동쪽 숲길에 남은 흔적을 따라가 보세요',
  artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
  bounds: { left: 510, top: 225, right: 1450, bottom: 885 },
  walkPolygon: [610, 225, 1360, 225, 1450, 350, 1450, 775, 1290, 885, 640, 885, 530, 790, 510, 620, 540, 400],
  props: [
    { frame: 'ferry-boat', texture: ferryTexture('ferry-boat'), x: 345, y: 700, width: 248 },
    { frame: 'mooring-post', texture: ferryTexture('mooring-post'), x: 466, y: 640, width: 42 },
    { frame: 'ford-beast-tracks', texture: foundryTexture('ford-beast-tracks'), x: 1070, y: 540, width: 180, depth: -50 },
    { frame: 'ford-beast-tracks', texture: foundryTexture('ford-beast-tracks'), x: 1240, y: 466, width: 177, depth: -50 },
    { frame: 'sign', x: EAST_BANK_TRAIL.x, y: EAST_BANK_TRAIL.y - 37, width: 78,
      label: '동쪽 숲길', footprint: { rx: 14, ry: 10 } },
  ],
  buildings: [],
  npcs: [],
  spawn: EAST_BANK_ARRIVAL,
  enemies: [],
  // 동쪽 숲길: 지류를 거슬러 오르는 강가 길 (3장)
  exits: [
    { to: 'river-road', zone: { left: 1400, top: 400, right: 1450, bottom: 600 }, arrive: { x: 220, y: 1240 },
      label: '강가 길 ▶', labelAt: { x: 1330, y: 380 } },
    // 남쪽 낮은 땅으로 돌아가는 순례 수레의 길 (9장 메인 2가 열기 전에는 world/stages/eastBank.ts가 막는다)
    { to: 'pilgrim-gorge', zone: { left: 820, top: 845, right: 1060, bottom: 885 }, arrive: GORGE_ENTRY,
      label: '▼ 순례 협곡', labelAt: { x: 940, y: 815 } },
  ],
  interactables: [EAST_BANK_TRAIL, {
    id: 'east-bank-ferry-boat', x: 558, y: 641, radius: 105, markerHeight: 115,
    enter: { to: 'ferry-village', at: { x: 3250, y: 2120 }, label: '물안개 나루로', boat: true },
  }],
};
