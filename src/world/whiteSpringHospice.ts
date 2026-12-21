import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp, WhiteSpringPropId } from './villageLayout.ts';

/**
 * 하얀 샘 치유원 마당 (5장, docs/story-chapter5.md).
 * 성읍 북쪽 끝, 종탑이 선 돌 예배당(치유원) 앞 마당. 병실이 모자라 마당에도 침상을 내놓았고,
 * 순례자와 환자가 줄을 서서 흰 옷의 치유사 미렐을 기다린다. 전용 바닥을 쓰고,
 * 치유원 건물과 침상·백합 부조 등은 src/assets/chapter4/white-spring/ 그림을 쓴다(연출이 불러 둔다).
 * 치유원 안(병실·약초실·기도실)은 아직 들어가지 않는다. 메인 2부터 북쪽 길로 샘의 근원에 오른다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 성읍에서 올라와 서는 자리 (남쪽 문) */
export const HOSPICE_FROM_TOWN: Point = { x: 1716, y: 2050 };
/** 치유원 건물 (그림 아래 가운데) */
export const INFIRMARY = { x: 1716, y: 900, width: 860 } as const;
const INFIRMARY_ASPECT = 677 / 880;
/** 환자에게 손을 얹는 미렐 (메인 1, 단계 5 전까지): 무릎을 꿇고 오른쪽 환자를 본다 */
export const MIREL_TREATING: Point = { x: 1450, y: 1250 };
/** 미렐 앞에 앉은 환자 */
export const TREATED_PATIENT: Point = { x: 1575, y: 1262 };
/** 휘청인 뒤 미렐이 서는 자리 (단계 5부터) */
export const MIREL_AFTER: Point = { x: 1480, y: 1320 };
/** 수녀 원장 (미렐 곁) */
export const ABBESS_SPOT: Point = { x: 1250, y: 1180 };
/** 미렐을 기다리는 줄 (서 있는 순례자들) */
export const PATIENT_LINE: readonly Point[] = [{ x: 1220, y: 1500 }, { x: 1060, y: 1560 }, { x: 900, y: 1620 }];
/** 마당 침상 (동쪽) */
export const COURTYARD_BED_WIDTH = 200;
export const COURTYARD_BEDS: readonly Point[] = [
  { x: 2450, y: 1250 }, { x: 2820, y: 1250 }, { x: 2450, y: 1620 }, { x: 2820, y: 1620 },
];
/** 여관에서 하룻밤을 묵은 이튿날 아침 치유원 마당에 서는 자리 (메인 1을 마친 뒤, 메인 2를 마친 뒤) */
export const HOSPICE_MORNING_AT: Point = { x: 1700, y: 1450 };
/** 메인 2 「흐려진 샘」: 샘의 근원에서 돌아와 서는 자리 (북쪽 길), 그 길목에서 기다리는 미렐 */
export const HOSPICE_FROM_SPRING: Point = { x: 2600, y: 300 };
export const MIREL_AT_SPRING_PATH: Point = { x: 2380, y: 380 };
/** 약초실 앞에 내놓은 흐려진 샘물 대야 (살펴보기, 메인 2 단계 1): 치유원 동쪽 벽 곁 */
export const CLOUDED_BASIN: Point = { x: 2240, y: 1020 };
/** 미렐이 환자를 연달아 고치는 모습을 지켜보는 자리 (살펴보기, 단계 4) */
export const HEALING_WATCH: Point = { x: 1640, y: 1500 };

/** 메인 3 「하얀 샘의 약속」: 시온에게 검사를 권하는 수사의 자리 (치유원 동쪽 벽 아래) */
export const EXAMINER_SPOT: Point = { x: 1960, y: 1250 };
/** 메인 3: 구석 병상 (마당 동쪽 끝 침상, 살펴보기) */
export const CORNER_BED: Point = COURTYARD_BEDS[3]!;

/** 소품 그림의 텍스처 이름 (world/stages/whiteSpring.ts가 불러 둔다) */
export const whiteSpringTexture = (id: WhiteSpringPropId): string => id;
/** 텍스처 이름 → 그림 파일 이름 (src/assets/chapter4/white-spring/) */
export const WHITE_SPRING_FILES: Record<WhiteSpringPropId, string> = {
  'white-spring-infirmary': 'infirmary',
  'white-spring-bed': 'objects/bed',
  'white-spring-bedside-table': 'objects/bedside-table',
  'white-spring-lily-relief': 'objects/lily-relief',
  'white-spring-linen-basket': 'objects/linen-basket',
  'white-spring-privacy-screen': 'objects/privacy-screen',
};

const prop = (frame: WhiteSpringPropId, x: number, y: number, width: number, footprint?: VillageProp['footprint'], label?: string): VillageProp =>
  ({ frame, texture: whiteSpringTexture(frame), x, y, width, ...(footprint ? { footprint } : {}), ...(label ? { label } : {}) });
const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });

const infirmaryHeight = INFIRMARY.width * INFIRMARY_ASPECT;
/** 치유원 건물의 벽 (그림 아랫부분 절반) */
const INFIRMARY_WALL: Obstacle = {
  x: INFIRMARY.x, y: INFIRMARY.y - infirmaryHeight * .25 + 3, rx: INFIRMARY.width * .47, ry: infirmaryHeight * .25 + 3, shape: 'rect',
};

const PROPS: VillageProp[] = [
  prop('white-spring-infirmary', INFIRMARY.x, INFIRMARY.y, INFIRMARY.width, undefined, '하얀 샘 치유원'),
  ...COURTYARD_BEDS.map(b => prop('white-spring-bed', b.x, b.y, COURTYARD_BED_WIDTH, { rx: 86, ry: 34 })),
  prop('white-spring-bedside-table', 2630, 1230, 90, { rx: 30, ry: 14 }),
  prop('white-spring-privacy-screen', 2630, 1560, 150, { rx: 58, ry: 14 }),
  prop('white-spring-linen-basket', 2250, 1420, 90, { rx: 32, ry: 14 }),
  prop('white-spring-lily-relief', 900, 1180, 120, { rx: 40, ry: 18 }),
  tree('oak', 350, 600, 300), tree('oak', 3100, 600, 300), tree('pine', 300, 1900, 230), tree('pine', 3150, 1950, 230),
  tree('oak', 700, 2050, 260), tree('oak', 2750, 2050, 260),
  { frame: 'flowers', x: 1300, y: 1000, width: 60 }, { frame: 'flowers', x: 2150, y: 1000, width: 60 },
  { frame: 'flowers', x: 1550, y: 1800, width: 56 }, { frame: 'flowers', x: 1900, y: 1820, width: 56 },
  { frame: 'shrub', x: 1100, y: 920, width: 120 }, { frame: 'shrub', x: 2350, y: 920, width: 120 },
];

export const WHITE_SPRING_HOSPICE: GameMap = {
  id: 'white-spring-hospice',
  name: '하얀 샘 치유원',
  hint: '하얀 샘 치유원 · 흰 옷의 치유사를 기다리는 줄이 길다',
  bounds: { left: 40, top: 80, right: 3392, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [INFIRMARY_WALL],
  npcs: [],
  spawn: HOSPICE_FROM_TOWN,
  enemies: [],
  exits: [
    { to: 'white-spring-town', zone: { left: 1580, top: 2180, right: 1850, bottom: 2250 }, arrive: { x: 1716, y: 330 },
      label: '▼ 하얀 샘 성읍', labelAt: { x: 1716, y: 2150 } },
    // 메인 2 「흐려진 샘」: 치유원 뒤편 샘의 근원으로 오르는 길 (미렐이 함께 가기로 한 뒤에 열린다, world/stages/whiteSpring.ts)
    { to: 'spring-source', zone: { left: 2480, top: 80, right: 2720, bottom: 150 }, arrive: { x: 1716, y: 2050 },
      label: '▲ 샘의 근원', labelAt: { x: 2600, y: 200 } },
  ],
  interactables: [
    {
      id: 'hospice-lily-relief',
      x: 900,
      y: 1205,
      radius: 120,
      markerHeight: 110,
      inspect: {
        label: '백합 부조',
        text: '하얀 돌판에 꽃잎 날개를 펼친 천사 형상과 백합이 정교하게 새겨져 있다. 아래에는 「무너지지 않는 꽃 아래, 지친 이들이 쉬어 가리라」는 짧은 기도문이 적혀 있다.',
      },
    },
  ],
};
