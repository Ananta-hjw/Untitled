import type { GameMap } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { Interactable } from './interactables.ts';
import type { MistIslandPropId, VillageProp } from './villageLayout.ts';

/**
 * 안개섬 (2장 퀘스트 13~15, docs/story-chapter2.md "안개섬과 보스").
 * 강 한가운데의 작은 섬이다. 남서쪽 모래톱에 배를 대고, 갈림길에서 왼쪽(북서쪽) 길을 따라 올라가면 북쪽 사당 마당,
 * 오른쪽(동쪽) 길은 물가의 막다른 곳으로 이어진다(환영 표지석이 가리키는 길, 안개 환영이 모여 있다).
 * 3072×2048 바닥을 원본 크기로 배치하고 아래 좌표는 그 위의 월드 픽셀에 대응한다.
 * 걸을 수 있는 곳은 풀밭과 모래톱의 바깥 가장자리를 따라 잰 다각형이다.
 * 걸어서 나가는 출구는 없다. 섬에서는 모래톱의 배로 나루와 오간다(island-boat).
 */

const WIDTH = 3072;
const HEIGHT = 2048;

export const islandTexture = (name: MistIslandPropId): string => `mist-island-${name}`;

/** 배에서 내려 서는 자리 (남서쪽 모래톱) */
export const ISLAND_LANDING = { x: 520, y: 1700 };
/** 모래톱에 댄 밀수선 (물 위, 걸을 수 있는 곳 밖) */
export const ISLAND_BOAT = { x: 390, y: 1990 };
/** 갈림길: 왼쪽 길 입구의 진짜 표지석과, 오른쪽(막다른) 길 입구의 환영 표지석 */
export const FORK = { x: 1470, y: 1330 };
export const REAL_WAYMARKER = { x: 1290, y: 1250 };
export const ILLUSION_WAYMARKER = { x: 1640, y: 1380 };
/** 왼쪽 길 중턱에서 손을 흔드는 시아의 환영, 그 곁의 실제 나무(등불에 그림자가 진다) */
export const SIA_ILLUSION = { x: 930, y: 840 };
export const ILLUSION_TREE = { x: 760, y: 780 };
/** 사당 마당: 사당, 종을 매다는 들보, 도르래 줄을 묶는 기둥, 등불을 거는 기둥 */
export const SHRINE = { x: 1640, y: 420 };
export const GANTRY = { x: 2010, y: 500, width: 300 };
/** 사당 안쪽 마루의 등잔 (서브 10 "사당의 등불"이 밝힌다): 사당 그림의 문 안쪽, 그 앞 계단 아래가 살펴보는 자리 */
export const SHRINE_LAMP = { x: SHRINE.x + 19, y: SHRINE.y - 150 };
export const SHRINE_LAMP_SPOT = { x: SHRINE.x + 10, y: SHRINE.y + 80 };
/** 들보 두 기둥 사이(종이 매달리는 자리)와 고리: 종의 발이 땅(GANTRY.y)에서 hungY까지 올라간다. */
export const BELL_HANG = { x: GANTRY.x, groundY: GANTRY.y - 6, hungY: GANTRY.y - 92 };
export const ROPE_POST = { x: 2330, y: 640 };
export const LANTERN_POST = { x: 1330, y: 600 };
/** 등불이 매달린 높이 (기둥 발에서 위로) */
export const LANTERN_LIGHT = { x: LANTERN_POST.x + 34, y: LANTERN_POST.y - 205 };

/** 사당 둘레의 안개 고치 여섯 (cocoons.webp의 칸 이름) */
export type CocoonId = 'missing-fisher' | 'herbalist-husband' | 'millers-brother' | 'martas-son-in-law' | 'joan' | 'toby';
export const COCOONS: ReadonlyArray<{ id: CocoonId; x: number; y: number }> = [
  { id: 'missing-fisher', x: 1220, y: 380 },
  { id: 'herbalist-husband', x: 1150, y: 560 },
  { id: 'millers-brother', x: 1420, y: 740 },
  { id: 'martas-son-in-law', x: 2250, y: 400 },
  { id: 'joan', x: 2160, y: 830 },
  { id: 'toby', x: 1880, y: 790 },
];
export const cocoonAt = (id: CocoonId) => COCOONS.find(c => c.id === id)!;
/** 조안의 고치 곁: 에반이 무릎 꿇는(고치를 지키는) 자리와 모르간이 서는 자리 */
export const EVAN_AT_JOAN = { x: cocoonAt('joan').x - 120, y: cocoonAt('joan').y + 30 };
export const MORGAN_AT_JOAN = { x: cocoonAt('joan').x + 150, y: cocoonAt('joan').y + 70 };
/** 버티기 동안 사람들이 서는 자리: 에반은 들보와 매듭 기둥 사이에서 줄을 당기고, 모르간은 들보 곁에서 고리를 고정한다. */
export const EVAN_PULL = { x: 2190, y: 560 };
export const MORGAN_GANTRY = { x: 1880, y: 530 };
/** 종을 들고 올라오는 길: 갈림길 → 가운데 풀밭 → 들보 앞 */
export const BELL_CARRY_PATH = [{ x: 1430, y: 1330 }, { x: 1560, y: 1060 }, { x: 1790, y: 800 }, { x: GANTRY.x - 20, y: GANTRY.y + 110 }];
/** 버티기 결계: 사당 마당과 가운데 풀밭을 덮는다. */
export const HOLDOUT_ARENA = { x: 1720, y: 830, rx: 860, ry: 580 };
/** 버티기를 시작하는 자리: 결계 안, 조안의 고치와 들보 사이 */
export const HOLDOUT_START = { x: 1800, y: 900 };

const art = (name: MistIslandPropId, x: number, y: number, width: number, extra: Partial<VillageProp> = {}): VillageProp =>
  ({ frame: name, texture: islandTexture(name), x, y, width, ...extra });

const props: VillageProp[] = [
  art('shrine', SHRINE.x, SHRINE.y, 360, { footprint: { rx: 150, ry: 46, shape: 'rect', offsetY: -30 } }),
  art('bell-gantry', GANTRY.x, GANTRY.y, GANTRY.width),
  art('rope-post', ROPE_POST.x, ROPE_POST.y, 120, { footprint: { rx: 34, ry: 16 } }),
  art('lantern-post', LANTERN_POST.x, LANTERN_POST.y, 96, { footprint: { rx: 16, ry: 10 } }),
  art('waymarker', REAL_WAYMARKER.x, REAL_WAYMARKER.y, 120, { id: 'real-waymarker', footprint: { rx: 46, ry: 18 } }),
  // 환영 표지석: 같은 그림이지만 몸이 없다(지나갈 수 있고, 등불에 그림자가 지지 않는다).
  art('waymarker', ILLUSION_WAYMARKER.x, ILLUSION_WAYMARKER.y, 120, { id: 'illusion-waymarker' }),
  art('smuggler-boat', ISLAND_BOAT.x, ISLAND_BOAT.y, 640),
  // 시아의 환영 곁의 실제 나무, 섬 가장자리의 덤불과 바위
  { frame: 'dead-tree', texture: 'east-pass-dead-tree', x: ILLUSION_TREE.x, y: ILLUSION_TREE.y, width: 230, footprint: { rx: 26, ry: 16 } },
  { frame: 'pine', x: 2600, y: 1300, width: 240, footprint: { rx: 28, ry: 18 } },
  { frame: 'pine', x: 420, y: 1230, width: 230, footprint: { rx: 28, ry: 18 } },
  { frame: 'boulders', x: 2560, y: 760, width: 170, footprint: { rx: 70, ry: 28 } },
  { frame: 'shrub', x: 980, y: 1500, width: 110, footprint: { rx: 40, ry: 18 } },
  { frame: 'shrub', x: 2250, y: 1520, width: 120, footprint: { rx: 42, ry: 18 } },
  // 23장 희미한 빛으로 여는 사당 뒤편 봉인석
  { id: 'island-light-seal', frame: 'cracked-wall', texture: 'island-light-seal-closed', x: 850, y: 405, width: 230,
    footprint: { rx: 88, ry: 30, offsetY: -16, shape: 'rect' } },
];

/** 들보의 두 기둥 밑동. 기둥 사이(종이 매달리는 자리)는 지나갈 수 있다. */
const GANTRY_POSTS: Obstacle[] = [-1, 1].map(side => ({ x: GANTRY.x + side * GANTRY.width * 0.31, y: GANTRY.y - 10, rx: 26, ry: 14 }));
/** 고치는 사람 크기의 단단한 안개 덩어리라 지나갈 수 없다. 고치가 있는 동안에만 장면이 충돌체에 넣는다. */
export const COCOON_BODIES: Obstacle[] = COCOONS.map(c => ({ x: c.x, y: c.y - 8, rx: 40, ry: 18 }));

/** 모래톱의 배: 나루로 돌아간다(퀘스트 중에는 장면이 막는다). */
export const ISLAND_BOAT_SPOT: Interactable = {
  id: 'island-boat', x: ISLAND_LANDING.x - 60, y: ISLAND_LANDING.y + 140, radius: 120, markerHeight: 120,
  enter: { to: 'ferry-village', at: { x: 2960, y: 2630 }, label: '배를 타고 나루로', boat: true },
};

export const MIST_ISLAND: GameMap = {
  id: 'mist-island',
  name: '안개섬',
  hint: '안개섬 · 그림자가 없는 것은 따라가지 마세요',
  artBounds: { left: 0, top: 0, right: WIDTH, bottom: HEIGHT },
  bounds: { left: 100, top: 100, right: WIDTH - 100, bottom: HEIGHT - 100 },
  walkPolygon: [
    2880, 1040, 2806, 1124, 2762, 1204, 2796, 1294, 2738, 1366, 2656, 1426, 2628, 1500, 2572, 1558, 2486, 1598, 2382, 1616,
    2282, 1624, 2226, 1660, 2176, 1696, 2118, 1722, 2046, 1726, 1978, 1726, 1908, 1712, 1850, 1710, 1806, 1732, 1764, 1760,
    1722, 1798, 1674, 1812, 1624, 1830, 1572, 1826, 1520, 1820, 1470, 1806, 1422, 1790, 1374, 1778, 1324, 1774, 1270, 1778,
    1202, 1808, 1114, 1862, 1034, 1882, 956, 1884, 882, 1872, 794, 1868, 662, 1898, 554, 1886, 456, 1856, 362, 1814,
    272, 1760, 190, 1696, 164, 1602, 224, 1480, 242, 1382, 210, 1300, 132, 1222, 122, 1132, 148, 1040, 170, 952,
    246, 872, 304, 798, 306, 714, 350, 642, 418, 584, 476, 526, 498, 450, 558, 398, 634, 360, 730, 346,
    798, 318, 876, 306, 976, 332, 1046, 332, 1102, 316, 1154, 298, 1198, 264, 1244, 230, 1292, 190, 1346, 162,
    1402, 148, 1462, 142, 1520, 140, 1578, 150, 1636, 160, 1696, 154, 1758, 152, 1830, 128, 1902, 120, 1972, 126,
    2036, 146, 2100, 172, 2156, 212, 2192, 274, 2228, 332, 2302, 354, 2368, 390, 2412, 444, 2456, 500, 2568, 524,
    2688, 556, 2752, 622, 2788, 700, 2796, 786, 2864, 864, 2906, 950,
  ],
  props,
  buildings: [],
  npcs: [],
  obstacles: [...GANTRY_POSTS],
  spawn: ISLAND_LANDING,
  // 환영 표지석이 가리키는 동쪽 막다른 물가에 모여 있는 안개 환영
  enemies: [
    { key: 'mist-phantom', x: 2560, y: 1060 },
    { key: 'mist-phantom', x: 2700, y: 960 },
    { key: 'mist-phantom', x: 2470, y: 1230 },
  ],
  exits: [],
  interactables: [ISLAND_BOAT_SPOT, {
    id: 'island-light-seal', x: 850, y: 460, radius: 95, markerHeight: 110,
    inspect: { label: '사당 뒤편 봉인석', text: '안개가 유독 짙게 감도는 오래된 돌기둥이다. 안쪽에서 희미한 빛결이 스치는 듯하다.' },
  }],
};
