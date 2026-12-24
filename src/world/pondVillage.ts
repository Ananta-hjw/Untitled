import { FERRY_ASPECT, ferryTexture } from './ferryVillage.ts';
import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { FerryObjectId, VillageProp } from './villageLayout.ts';

/**
 * 연못골 (3장 메인 3 「시들지 않는 정원」, docs/story-chapter3.md "3장 맵 구성").
 * 순례자 길 끝의 연못 마을. 하룻밤 사이 우물물이 넘쳐 골목마다 얕게 고이고, 물이 닿은 자리마다 꽃과 덩굴이 피었다.
 * 3432×2288 전용 바닥 위에 연못골 전용 집 다섯 채, 사당, 수문, 덩굴, 모닥불을 얹는다(world/PondStage.ts).
 *
 *  - 서쪽: 순례자 길에서 들어오는 역참 길 어귀. 어귀의 우물가에 에녹 일행이 묶여 있고, 역참 상자가 있다.
 *  - 가운데 위: 연못과, 그 북동쪽 기슭의 연못 사당. 사당 앞마당에 맞닿은 중심 우물가에 치유사가 심은 흰 꽃이 시들어 있다.
 *  - 연못으로 드는 큰 물길 셋(서·북·동). 물길마다 수문이 있고, 정원지기의 수로지기가 하나씩 지킨다. 물길은 얕아 걸어서 건넌다.
 *  - 연못 남쪽 앞마당이 정원지기와 싸우는 자리(GARDEN_ARENA). 남쪽은 밭고랑, 남동쪽 끝은 교단의 땅으로 꺾는 갈림길(막다른 곳).
 *  - 촌장 오델의 집 앞 모닥불: 사건 뒤 바깥 휴식 지점.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 순례자 길에서 들어와 서는 자리 (서쪽 역참 길 어귀) */
export const POND_ENTRY: Point = { x: 230, y: 1540 };
/** 연못 (그리는 크기). 들어갈 수 없는 물은 조금 안쪽까지만 막는다(POND_BODY). */
export const POND = { x: 1720, y: 760, rx: 360, ry: 180 } as const;
const POND_BODY: Obstacle = { x: POND.x, y: POND.y, rx: 335, ry: 160 };
/** 연못 사당 (그림 아래 가운데) */
export const POND_SHRINE: Point = { x: 2160, y: 640 };
const SHRINE_BODY: Obstacle = { x: POND_SHRINE.x, y: POND_SHRINE.y - 50, rx: 120, ry: 56, shape: 'rect' };
/** 사당 앞마당에 맞닿은 중심 우물 (연못 물을 끌어 쓴다) */
export const SHRINE_WELL: Point = { x: 2210, y: 900 };
/** 치유사가 심고 간 흰 꽃 (우물가, 시들어 있다) */
export const WILTED_FLOWER: Point = { x: 2130, y: 940 };
/** 역참 길 어귀의 우물: 에녹과 순례자 둘이 묶여 있고, 흰 꽃 지팡이 셋이 기대어 있다 */
export const STATION_WELL: Point = { x: 620, y: 1330 };
/** 연못골 역참 상자 (사건 뒤 다시 열린다) */
export const ODEL_HOUSE_TEXTURE = 'pond-odel-house';
export const POND_HOUSE_TEXTURES: Partial<Record<FerryObjectId, string>> = {
  'village-house-a': ODEL_HOUSE_TEXTURE,
  'fisherman-house': 'pond-house-east',
  'herbalist-shop': 'pond-house-small',
  'village-house-b': 'pond-house-south',
  'evan-cottage': 'pond-house-west',
};
const POND_HOUSE_ASPECT: Partial<Record<FerryObjectId, number>> = {
  'village-house-a': 594 / 900,
  'fisherman-house': 640 / 900,
  'herbalist-shop': 760 / 820,
  'village-house-b': 612 / 900,
  'evan-cottage': 603 / 920,
};
export const RELAY_BOX_TEXTURE = 'pond-relay-box';
export const RELAY_BOX: Point = { x: 430, y: 1250 };
/** 넘친 우물물이 고인 골목 (처음 살펴보는 자리) */
export const FLOODED_LANE: Point = { x: 640, y: 1640 };
/** 촌장 오델의 집 앞 모닥불 (사건 뒤 휴식 지점) */
export const POND_FIRE: Point = { x: 1010, y: 1290 };
/** 교단의 땅으로 꺾어 드는 남동쪽 첫 갈림길 (3장의 끝) */
export const SOUTHEAST_FORK: Point = { x: 3150, y: 2060 };
/** 정원지기와 싸우는 결계: 연못 남쪽 앞마당. 위쪽 끝이 연못 기슭에 닿는다. */
export const GARDEN_ARENA = { x: 1900, y: 1280, rx: 728, ry: 403 } as const;
/** 정원지기가 연못에서 솟아오르는 자리 (연못 남동쪽 기슭) */
export const GARDENER_RISE: Point = { x: 1900, y: 1010 };
/** 앞마당에 고인 물 여섯: 정원지기가 녹아들어 옮겨 다닌다 (첫째는 솟아오른 기슭).
 * 결계 안 어디에 서 있든 다른 물 하나는 화면에 보이게 놓았다(tools/undying-gardener.test.mjs). */
export const GARDEN_POOLS: readonly Point[] = [
  GARDENER_RISE, { x: 1660, y: 1190 }, { x: 2140, y: 1190 }, { x: 1450, y: 1360 }, { x: 2350, y: 1360 }, { x: 1900, y: 1420 },
];

// ---- 서브 「카야의 덫」 (docs/story-chapter3.md 서브 2)
/** 뒷숲에서 돌아와 서는 자리 (북쪽 끝 숲길 입구) */
export const POND_FROM_BACKWOOD: Point = { x: 980, y: 270 };
/** 카야가 마을 북쪽 숲 가장자리에 쳐 둔 덫줄 (끊긴 덫 둘) */
export const SNARE_LINE: Point = { x: 1000, y: 560 };
/** 카야가 밭고랑에 놓은 덫 자리 셋: 물풀 덩굴이를 몰아 묶는다 */
export const SNARE_SPOTS: readonly Point[] = [{ x: 1750, y: 1580 }, { x: 2060, y: 1660 }, { x: 2370, y: 1580 }];
/** 밤마다 밭고랑으로 기어드는 물풀 덩굴이 자리 (덫 자리 둘레) */
export const FURROW_CREEPERS: readonly Point[] = [{ x: 1580, y: 1780 }, { x: 2250, y: 1800 }, { x: 2560, y: 1450 }];

export type ChannelId = 'west' | 'north' | 'east';
export interface PondChannel {
  name: string;
  /** 물길 가운데 선 (바깥 → 연못) */
  path: readonly Point[];
  /** 수문 (막는 자리) */
  sluice: Point;
  /** 물길을 지키는 수로지기가 서 있는 자리 */
  keeper: Point;
}

/** 연못으로 물을 대는 큰 물길 셋 (막는 순서: 서 → 북 → 동) */
export const CHANNELS: Record<ChannelId, PondChannel> = {
  west: { name: '서쪽 물길', path: [{ x: 0, y: 770 }, { x: 700, y: 782 }, { x: POND.x - POND.rx + 30, y: 770 }],
    sluice: { x: 330, y: 775 }, keeper: { x: 560, y: 900 } },
  north: { name: '북쪽 물길', path: [{ x: 1700, y: 80 }, { x: 1690, y: 360 }, { x: 1700, y: POND.y - POND.ry + 20 }],
    sluice: { x: 1695, y: 250 }, keeper: { x: 1860, y: 390 } },
  east: { name: '동쪽 물길', path: [{ x: 3432, y: 790 }, { x: 2700, y: 800 }, { x: POND.x + POND.rx - 26, y: 790 }],
    sluice: { x: 3080, y: 795 }, keeper: { x: 2900, y: 930 } },
};
export const CHANNEL_ORDER: readonly ChannelId[] = ['west', 'north', 'east'];

interface PondHouse { id: FerryObjectId; label: string; x: number; y: number; width: number }

/** 연못골 전용 민가 다섯 채 (src/assets/maps/pond-village/) */
export const POND_HOUSES: readonly PondHouse[] = [
  { id: 'village-house-a', label: '촌장 오델의 집', x: 880, y: 1120, width: 520 },
  { id: 'fisherman-house', label: '', x: 2800, y: 1340, width: 470 },
  { id: 'herbalist-shop', label: '', x: 2520, y: 1980, width: 400 },
  { id: 'village-house-b', label: '', x: 1350, y: 1990, width: 460 },
  { id: 'evan-cottage', label: '', x: 560, y: 2090, width: 500 },
];

const FRONT = 6;
function houseWall(b: PondHouse): Obstacle {
  const height = b.width * (POND_HOUSE_ASPECT[b.id] ?? FERRY_ASPECT[b.id]);
  const top = b.y - height * .5;
  return { x: b.x, y: (top + b.y + FRONT) / 2, rx: b.width * .45, ry: (b.y + FRONT - top) / 2, shape: 'rect' };
}

const ferry = (id: FerryObjectId, x: number, y: number, width: number, footprint?: { rx: number; ry: number }, label?: string): VillageProp =>
  ({ frame: id, texture: ferryTexture(id), x, y, width, ...(footprint ? { footprint } : {}), ...(label ? { label } : {}) });
const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });

const PROPS: VillageProp[] = [
  ...POND_HOUSES.map(h => ({ ...ferry(h.id, h.x, h.y, h.width, undefined, h.label || undefined),
    ...(POND_HOUSE_TEXTURES[h.id] ? { texture: POND_HOUSE_TEXTURES[h.id] } : {}),
  })),
  ferry('well', STATION_WELL.x, STATION_WELL.y, 160, { rx: 58, ry: 28 }),
  ferry('well', SHRINE_WELL.x, SHRINE_WELL.y, 150, { rx: 54, ry: 26 }),
  { ...ferry('crates', RELAY_BOX.x, RELAY_BOX.y, 82, { rx: 40, ry: 17 }, '역참 상자'), texture: RELAY_BOX_TEXTURE },
  ferry('lamp-post', 1180, 1180, 66, { rx: 12, ry: 8 }),
  // 마을 둘레의 나무
  tree('pine', 140, 300, 220), tree('oak', 620, 420, 300), tree('pine', 1180, 260, 220), tree('oak', 2600, 330, 300),
  tree('pine', 3220, 420, 230), tree('oak', 3260, 1300, 280), tree('pine', 120, 1950, 210), tree('oak', 1900, 2200, 260),
  { frame: 'shrub', x: 2420, y: 1180, width: 110, footprint: { rx: 44, ry: 19 } },
  { frame: 'flowers', x: 900, y: 1500, width: 70 }, { frame: 'flowers', x: 1480, y: 1240, width: 66 },
  { frame: 'flowers', x: 2600, y: 1080, width: 70 }, { frame: 'flowers', x: 1780, y: 1640, width: 64 },
  // 길 끝의 안내판
  { frame: 'sign', x: 330, y: 1400, width: 78, label: '순례자 길', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: SOUTHEAST_FORK.x + 110, y: SOUTHEAST_FORK.y - 60, width: 84, label: '하얀 샘', footprint: { rx: 15, ry: 11 } },
];

export const POND_VILLAGE: GameMap = {
  id: 'pond-village',
  waterPuddles: true,
  name: '연못골',
  hint: '연못골 · 꽃이 너무 핀 마을',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [POND_BODY, SHRINE_BODY, ...POND_HOUSES.map(houseWall), { x: POND_FIRE.x, y: POND_FIRE.y, rx: 40, ry: 18 }],
  npcs: [],
  groundTint: 0xc8e6b4,
  spawn: POND_ENTRY,
  enemies: [],
  exits: [
    { to: 'pilgrim-road', zone: { left: 0, top: 1380, right: 70, bottom: 1700 }, arrive: { x: 3240, y: 1150 },
      label: '◀ 순례자 길', labelAt: { x: 210, y: 1360 } },
    // 서브 「카야의 덫」을 받기 전에는 닫혀 있다(GameScene.exitBlockReason, chapterThreeSides.ts backwoodOpen).
    { to: 'pond-backwood', zone: { left: 860, top: 80, right: 1100, bottom: 150 }, arrive: { x: 1150, y: 2040 },
      label: '▲ 뒷숲', labelAt: { x: 980, y: 190 } },
    // 4장: 남동쪽 갈림길에서 서릿재 고갯길로. 4장 메인 1을 받기 전에는 닫혀 있다(world/stages/pondVillage.ts).
    { to: 'frost-ridge-road', zone: { left: 3362, top: 1900, right: 3432, bottom: 2250 }, arrive: { x: 260, y: 420 },
      label: '서릿재 고갯길 ▶', labelAt: { x: 3250, y: 1880 } },
  ],
  interactables: [],
};
