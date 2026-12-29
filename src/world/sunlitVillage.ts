import type { Arena } from '../combat/bossArena.ts';
import type { GameMap, Point } from './maps.ts';
import { GORGE_CLIFF_TEXTURES } from './pilgrimGorge.ts';
import { HERB_SHED_TEXTURE } from './lilyHerbGarden.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 해받이 마을 (14장 메인 2 「해받이 마을」, docs/story-part3.md 제14장). 이리스의 고향.
 * 고원 벽의 그늘에 묻혀 해가 잘 들지 않아, 거울로 햇빛을 받아 밭을 가꾼다. 성벽 밖 야영지의 남동쪽 길에서 이어진다.
 *
 *  - 서쪽: 야영지에서 오는 길. 가운데: 거울 셋(FIELD_MIRRORS)이 햇빛을 내려놓는 밭
 *  - 북동쪽 벽 앞: 신호대(SIGNAL_STAND). 밤에는 등불의 덧문을 여닫아 그라벤 종탑과 말을 주고받는다. 싸움터는 SHUTTER_ARENA
 *  - 남쪽: 요른의 집과 저녁상
 *
 * 바닥은 tools/build_chapter_fourteen_ground.py가 있는 질감을 조합해 만든다(길과 밭 자리를 맞춘다).
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */
export const SUNLIT_VILLAGE = 'sunlit-village' as const;

export const VILLAGE_FROM_CAMP: Point = { x: 270, y: 1400 };
/** 마을에서 돌아와 서는 야영지의 남동쪽 길 */
export const CAMP_FROM_VILLAGE: Point = { x: 2385, y: 1770 };

export const SIGNAL_STAND: Point = { x: 2560, y: 1060 };
export const SHUTTER_ARENA: Arena = { x: 2560, y: 1150, rx: 640, ry: 350 };
/** 멀리 그라벤 종탑의 불이 보이는 하늘 */
export const TOWER_LIGHT: Point = { x: 2210, y: 840 };
export const FIELD_MIRRORS: readonly Point[] = [{ x: 1290, y: 800 }, { x: 1590, y: 740 }, { x: 1880, y: 830 }];
/** 거울이 햇빛을 내려놓는 자리 */
export const SUN_POOLS: readonly Point[] = [{ x: 1250, y: 1090 }, { x: 1560, y: 1060 }, { x: 1800, y: 1120 }];
/** 밭이랑의 자리와 너비 */
export const CROP_ROWS: readonly (Point & { readonly width: number })[] = [
  { x: 1250, y: 1060, width: 300 }, { x: 1250, y: 1130, width: 300 }, { x: 1560, y: 1030, width: 300 },
  { x: 1560, y: 1100, width: 300 }, { x: 1800, y: 1090, width: 250 }, { x: 1800, y: 1160, width: 250 },
];
export const OLD_STONE: Point = { x: 3010, y: 720 };
export const SUPPER_TABLE: Point = { x: 2430, y: 1900 };

const cliffRow = (y: number, shift: number): VillageProp[] => Array.from({ length: 6 }, (_, i) =>
  ({ frame: 'cliff-straight', texture: GORGE_CLIFF_TEXTURES[(i + shift) % 2]!, x: 180 + shift * 320 + i * 660, y, width: 740 }));
const pine = (x: number, y: number, width = 210): VillageProp => ({ frame: 'pine', x, y, width, footprint: { rx: 31, ry: 21 } });
const rocks = (x: number, y: number, width = 180): VillageProp => ({ frame: 'boulders', x, y, width, footprint: { rx: Math.round(width * 0.4), ry: Math.round(width * 0.17) } });
export const HOUSE_TEXTURES = { house: 'willow-house', wide: 'willow-dona-house', shed: HERB_SHED_TEXTURE } as const;
const HOUSE_DEPTH = 78;
const house = (texture: (typeof HOUSE_TEXTURES)[keyof typeof HOUSE_TEXTURES], x: number, y: number, width: number, label?: string): VillageProp => ({
  frame: texture, texture, x, y, width, ...(label ? { label } : {}),
  footprint: { rx: Math.round(width * 0.43), ry: HOUSE_DEPTH, offsetY: 6 - HOUSE_DEPTH, shape: 'rect' },
});

const PROPS: VillageProp[] = [
  ...cliffRow(212, 0), ...cliffRow(340, 1), ...cliffRow(468, 0),
  house(HOUSE_TEXTURES.wide, 1960, 1850, 440, '요른의 집'), house(HOUSE_TEXTURES.house, 1130, 1880, 420),
  house(HOUSE_TEXTURES.house, 700, 980, 400), house(HOUSE_TEXTURES.shed, 1560, 1960, 230, '지하 창고'),
  rocks(420, 700), rocks(980, 620, 150), rocks(3240, 1560), rocks(2900, 1980, 200), rocks(500, 2060),
  pine(270, 1080), pine(480, 1780), pine(840, 2090), pine(2760, 2120), pine(3180, 1880), pine(3290, 1120), pine(330, 2020),
];

export const SUNLIT_VILLAGE_MAP: GameMap = {
  id: SUNLIT_VILLAGE,
  name: '해받이 마을',
  hint: '해받이 마을 · 거울로 햇빛을 받아 밭을 가꾼다',
  artBounds: { left: 0, top: 0, right: 3432, bottom: 2288 },
  bounds: { left: 50, top: 510, right: 3382, bottom: 2210 },
  props: PROPS,
  buildings: [],
  npcs: [],
  obstacles: [
    ...FIELD_MIRRORS.map(at => ({ ...at, rx: 28, ry: 14 })),
    { ...SIGNAL_STAND, rx: 34, ry: 18 },
    { ...OLD_STONE, rx: 60, ry: 22 },
    { x: SUPPER_TABLE.x, y: SUPPER_TABLE.y - 12, rx: 62, ry: 24 },
  ],
  spawn: VILLAGE_FROM_CAMP,
  enemies: [],
  exits: [
    { to: 'graben-camp', zone: { left: 0, top: 1250, right: 110, bottom: 1550 }, arrive: CAMP_FROM_VILLAGE,
      label: '◀ 성벽 밖 야영지', labelAt: { x: 250, y: 1220 } },
  ],
  interactables: [],
};
