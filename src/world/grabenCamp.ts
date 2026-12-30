import type { Arena } from '../combat/bossArena.ts';
import { ferryTexture } from './ferryVillage.ts';
import { GRABEN } from './graben.ts';
import type { GameMap, Point } from './maps.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 성벽 밖 야영지 (12장 메인 2 「벽 밖의 명부」, docs/story-part3.md 제12장).
 * 4장의 `refugee-camp`(피난민 야영지)와 ID·이름을 분리했다. 그라벤 성문 밖 동쪽 끝에서 이어진다.
 * 브람과 피난민 행렬은 4부~6부(7부 초입까지) 이곳에 머문다.
 */
export const GRABEN_CAMP = 'graben-camp' as const;

export const CAMP_FROM_GRABEN: Point = { x: 240, y: 1180 };
/** 북동쪽 바위 협곡(13장)으로 나가는 길 */
export const CAMP_TO_GORGE = { left: 3010, top: 700, right: 3100, bottom: 960 } as const;
/** 남동쪽 길로 나가는 해받이 마을(14장) */
export const CAMP_TO_VILLAGE = { left: 2270, top: 1880, right: 2510, bottom: 1960 } as const;
export const GRABEN_FROM_CAMP: Point = { x: 2020, y: 1750 };

/** 야영지 모닥불, 오르사의 명부 탁자, 피오의 대련 자리 */
// 방책 왼쪽의 빈터에 불과 두 사람이 함께 보이도록 둔다.
export const GRABEN_CAMP_FIRE: Point = { x: 760, y: 1115 };
export const GRABEN_CAMP_REST_AT: Point = { x: GRABEN_CAMP_FIRE.x - 76, y: GRABEN_CAMP_FIRE.y + 53 };
export const ROSTER_TABLE: Point = { x: 820, y: 980 };
export const ROSTER_TABLE_ART: Point = { x: ROSTER_TABLE.x, y: ROSTER_TABLE.y - 33 };
export const PIO_SPAR_CENTER: Point = { x: 1460, y: 960 };

/** 메인 2 「두 군데의 틈」 결계와 서쪽 틈(브람)·동쪽 틈(시온). 양쪽 틈 북쪽이 breachY(1180) 너머까지 열려야 돌파 판정이 동작한다. */
export const TWO_GAPS_ARENA: Arena = { x: 1680, y: 1420, rx: 640, ry: 360 };
export const WEST_GAP: Point = { x: TWO_GAPS_ARENA.x - 360, y: TWO_GAPS_ARENA.y - 20 };
export const EAST_GAP: Point = { x: TWO_GAPS_ARENA.x + 360, y: TWO_GAPS_ARENA.y - 20 };
/** 방책 발과 돌파 판정이 같은 선에 있고, 두 틈은 물체를 놓지 않는다. */
export const CAMP_DEFENSE_Y = 1180;
export const CAMP_BARRICADES = [
  { x: 1035, y: CAMP_DEFENSE_Y, width: 232 },
  { x: 1578, y: CAMP_DEFENSE_Y, width: 244 },
  { x: 1813, y: CAMP_DEFENSE_Y, width: 238 },
  { x: 2255, y: CAMP_DEFENSE_Y, width: 182 },
] as const;
export const CAMP_SHELTERS = [
  { at: { x: 478, y: 850 }, frame: 'tent', width: 210, rx: 62, ry: 23 },
  { at: { x: 523, y: 1500 }, frame: 'tent', width: 187, rx: 53, ry: 21 },
  { at: { x: 1155, y: 790 }, frame: 'wagon', width: 194, rx: 67, ry: 24 },
] as const;
/** 야영지 둘레 현상금(5·6번) 마물이 나타나는 동쪽 바위터 */
export const CAMP_BOUNTY_SPOT: Point = { x: 2560, y: 1160 };

const tree = (x: number, y: number): VillageProp => ({ frame: 'pine', x, y, width: 210, footprint: { rx: 31, ry: 21 } });
const crate = (x: number, y: number): VillageProp => ({ frame: 'crates', texture: ferryTexture('crates'), x, y, width: 130, footprint: { rx: 52, ry: 22 } });

const PROPS: VillageProp[] = [
  crate(680, 820), crate(960, 760), crate(1320, 740),
  crate(640, 1460), crate(980, 1520),
  { frame: 'boulders', x: 2220, y: 780, width: 190, footprint: { rx: 76, ry: 32 } },
  { frame: 'boulders', x: 2820, y: 1580, width: 200, footprint: { rx: 80, ry: 34 } },
  tree(320, 760), tree(2600, 720), tree(2940, 1020), tree(420, 1740), tree(2660, 1840),
  // 시간 감속(43장) 기계장치 시간 석문
  { id: 'camp-time-vault', frame: 'cracked-wall', texture: 'camp-time-vault-closed', x: 1760, y: 630, width: 220, footprint: { rx: 90, ry: 34 } },
];

export const GRABEN_CAMP_MAP: GameMap = {
  id: GRABEN_CAMP,
  name: '성벽 밖 야영지',
  hint: '성벽 밖 야영지 · 심사를 기다리는 피난민 수레들이 모여 있다',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2288 },
  bounds: { left: 80, top: 560, right: 3100, bottom: 1960 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [
    ...CAMP_BARRICADES.map(({ x, y, width }) => ({ x, y, rx: width / 2 - 8, ry: 11, shape: 'rect' as const })),
    ...CAMP_SHELTERS.map(({ at, rx, ry }) => ({ x: at.x, y: at.y - 18, rx, ry })),
    { x: ROSTER_TABLE_ART.x, y: ROSTER_TABLE_ART.y - 12, rx: 50, ry: 20 },
  ],
  spawn: CAMP_FROM_GRABEN,
  enemies: [
    { key: 'frost-wolf', x: 2210, y: 990 },
    { key: 'rock-shell', x: 3000, y: 1560 },
    { key: 'ash-roller', x: 2260, y: 660 },
  ],
  exits: [
    { to: GRABEN, zone: { left: 80, top: 1040, right: 170, bottom: 1320 }, arrive: GRABEN_FROM_CAMP,
      label: '◀ 그라벤 성문 밖', labelAt: { x: 290, y: 1020 } },
    { to: 'stone-gorge', zone: { ...CAMP_TO_GORGE }, arrive: { x: 270, y: 1750 },
      label: '바위 협곡 ▶', labelAt: { x: 2960, y: 680 } },
    { to: 'sunlit-village', zone: { ...CAMP_TO_VILLAGE }, arrive: { x: 270, y: 1400 },
      label: '▼ 해받이 마을', labelAt: { x: 2390, y: 1850 } },
  ],
  interactables: [
    {
      id: 'camp-time-vault',
      x: 1760,
      y: 685,
      radius: 115,
      markerHeight: 130,
      inspect: {
        label: '기계장치 시간 석문',
        text: '무거운 돌톱니가 찰칵거리며 순식간에 닫히는 옛 무기고 문이다. 움직임을 붙들어 늦춰야 들어갈 수 있다.',
      },
    },
  ],
};
