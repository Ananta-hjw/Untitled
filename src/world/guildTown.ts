import type { GameMap, Point } from './maps.ts';
import type { DecorSlotId, GuildFacilityId } from '../story/guild.ts';
import { GUILD_HUNT_ID, GUILD_NIGHT_ID, GUILD_TOWN_ID } from '../story/guild.ts';

/**
 * 혼자 키우는 「별채 길드 터」와 실시간 동행 토벌터 「길드 토벌 터」.
 * - 별채 길드 터(guild-town): south-field의 탁 트인 초원 그림(3432×2288) 위에
 *   아담한 석재 광장·목책 울타리·4개 시설 부스·4개 꾸미기 슬롯을 무대(stages/guildTown.ts)가 직접 그린다.
 * - 길드 토벌 터(guild-hunt): mind-ring의 둥근 터 그림(1536×1024)을 빌려 전투를 벌인다.
 * - Phaser를 쓰지 않아 tools/maps.test.mjs · tools/guild.test.mjs가 직접 불러 검사한다.
 */
export const GUILD_CENTER: Point = { x: 1520, y: 1200 };
export const GUILD_TOWN_BOUNDS = { left: 960, top: 820, right: 2080, bottom: 1580 } as const;
export const GUILD_TOWN_SPAWN: Point = { x: 1520, y: 1410 };

/** 시설 부스 발 위치 (클릭/상호작용 기준점) */
export const GUILD_STATION_POS: Record<GuildFacilityId, Point> = {
  hall: { x: 1520, y: 970 },
  smithy: { x: 1120, y: 1140 },
  quarters: { x: 1920, y: 1140 },
  board: { x: 1520, y: 1500 },
};

/** 꾸미기 슬롯별 연출 위치 */
export const GUILD_DECOR_POS: Record<DecorSlotId, readonly Point[]> = {
  center: [{ x: 1520, y: 1200 }],
  lamps: [
    { x: 1280, y: 1060 },
    { x: 1760, y: 1060 },
    { x: 1280, y: 1360 },
    { x: 1760, y: 1360 },
  ],
  banners: [
    { x: 1370, y: 930 },
    { x: 1670, y: 930 },
  ],
  corner: [{ x: 1890, y: 1410 }],
};

/** 영입한 길드원이 마당에서 거닐며 서 있는 기본 자리 */
export const GUILD_MEMBER_SPOTS: readonly Point[] = [
  { x: 1360, y: 1230 },
  { x: 1680, y: 1230 },
  { x: 1230, y: 1290 },
  { x: 1810, y: 1290 },
  { x: 1400, y: 1090 },
  { x: 1640, y: 1090 },
];

/** 본편으로 돌아가는 출입문(마당 남쪽 오른편) */
export const GUILD_EXIT_SPOT: Point = { x: 1220, y: 1490 };

/** 건물 그리기 기준 좌표 (무대 그림과 충돌 상자가 같은 좌표를 공유한다) */
export const GUILD_BUILDING_POS = {
  hall: { x: GUILD_STATION_POS.hall.x, y: 890 },
  smithy: { x: 1070, y: 1080 },
  quarters: { x: 1970, y: 1080 },
} as const;

/** 시설 부스·중앙 조형물의 최소 충돌 (시온이 겹쳐 서지 않게) */
export const GUILD_TOWN_OBSTACLES = [
  { x: GUILD_DECOR_POS.center[0].x, y: GUILD_DECOR_POS.center[0].y - 15, rx: 56, ry: 32 },
  { x: GUILD_BUILDING_POS.hall.x, y: GUILD_BUILDING_POS.hall.y + 10, rx: 140, ry: 42 },
  { x: GUILD_BUILDING_POS.smithy.x, y: GUILD_BUILDING_POS.smithy.y, rx: 76, ry: 40 },
  { x: GUILD_BUILDING_POS.quarters.x, y: GUILD_BUILDING_POS.quarters.y, rx: 76, ry: 40 },
] as const;

export const GUILD_TOWN_MAP: GameMap = {
  id: GUILD_TOWN_ID,
  name: '별채 길드 터',
  hint: '시설을 올리고 단원들과 토벌에 나서세요',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2288 },
  bounds: { ...GUILD_TOWN_BOUNDS },
  obstacles: GUILD_TOWN_OBSTACLES.map(o => ({ ...o })),
  props: [],
  buildings: [],
  npcs: [],
  spawn: { ...GUILD_TOWN_SPAWN },
  enemies: [],
  exits: [],
  interactables: [],
};

/** 습격의 밤: 같은 마당이지만 시설을 만질 수 없고, 등불 기둥이 길을 막는다 (무대는 stages/guildNight.ts) */
export const GUILD_NIGHT_MAP: GameMap = {
  ...GUILD_TOWN_MAP,
  id: GUILD_NIGHT_ID,
  name: '별채 길드 터 · 밤',
  hint: '등불이 꺼지지 않게 지키세요',
  obstacles: [...GUILD_TOWN_OBSTACLES, ...GUILD_DECOR_POS.lamps.map(({ x, y }) => ({ x, y, rx: 14, ry: 8 }))],
  spawn: { x: GUILD_CENTER.x, y: GUILD_CENTER.y + 90 },
};

// ---------------------------------------------------------------- 길드 토벌 터 (mind-ring 그림 1536×1024 공유)

export const GUILD_HUNT_CENTER: Point = { x: 768, y: 512 };
export const GUILD_HUNT_RING = { rx: 600, ry: 350 } as const;
const HUNT_SIDES = 40;

export const GUILD_HUNT_MAP: GameMap = {
  id: GUILD_HUNT_ID,
  name: '길드 토벌 터',
  hint: '동행한 길드원과 함께 무리를 정리하세요',
  artBounds: { left: 0, top: 0, right: 1536, bottom: 1024 },
  bounds: {
    left: GUILD_HUNT_CENTER.x - GUILD_HUNT_RING.rx,
    top: GUILD_HUNT_CENTER.y - GUILD_HUNT_RING.ry,
    right: GUILD_HUNT_CENTER.x + GUILD_HUNT_RING.rx,
    bottom: GUILD_HUNT_CENTER.y + GUILD_HUNT_RING.ry,
  },
  walkPolygon: Array.from({ length: HUNT_SIDES }, (_, i) => (i / HUNT_SIDES) * Math.PI * 2)
    .flatMap(a => [
      Math.round(GUILD_HUNT_CENTER.x + Math.cos(a) * GUILD_HUNT_RING.rx),
      Math.round(GUILD_HUNT_CENTER.y + Math.sin(a) * GUILD_HUNT_RING.ry),
    ]),
  obstacles: [],
  props: [],
  buildings: [],
  npcs: [],
  spawn: { x: GUILD_HUNT_CENTER.x - 220, y: GUILD_HUNT_CENTER.y },
  enemies: [],
  exits: [],
  interactables: [],
};
