import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 눈보라 고개 (4장 메인 3 「서리 수레」, docs/story-chapter4.md).
 * 재너미 역참 동쪽, 행렬이 북쪽으로 넘어가는 마지막 고개. 전용 바닥 원화 위에 눈사태와 여울의 상태별 소품을 얹는다.
 *
 *  - 서쪽: 재너미 역참에서 들어오는 어귀와 눈사태 길. 북쪽 비탈에서 눈더미가 무너져 내리는 자리 셋(AVALANCHE_ZONES),
 *    그 길 남쪽에 수레를 숨길 바위 그늘 셋.
 *  - 가운데: 남북으로 흐르는 얼어붙은 개울(FROZEN_STREAM). 가운데 여울(FORD)만 건널 수 있고, 브람이 밧줄을 걸기 전에는
 *    얇은 얼음이라 건너지 못한다(연출이 막는다).
 *  - 동쪽 아래: 하겔이 막아서는 눈밭(HAGEL_ARENA). 서리 수레가 결계 오른쪽 안에 선다.
 *  - 동쪽 위: 고개 마루의 모닥불(PASS_FIRE). 그 오른쪽 끝에서 하얀 샘 갈림길로 내려간다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 재너미 역참에서 들어와 서는 자리 (서쪽) */
export const BLIZZARD_ENTRY: Point = { x: 260, y: 1200 };

/** 눈사태 길에서 수레가 처음 서는 자리 (어귀 바로 뒤) */
export const AVALANCHE_CART_START: Point = { x: 330, y: 1290 };

/**
 * 눈사태 자리 하나: 눈더미가 쏟아지는 길 위 타원, 그 남쪽 가장자리에 선 큰 바위(북쪽 비탈에서 오는 눈을 막는다)와
 * 바위 바로 뒤(남쪽)의 바위 그늘(수레를 숨기는 타원)
 */
export interface AvalancheZone {
  readonly fall: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
  readonly shelter: { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
  readonly rock: { readonly x: number; readonly y: number; readonly width: number };
}

const zone = (x: number): AvalancheZone => ({
  fall: { x, y: 1170, rx: 220, ry: 160 },
  shelter: { x: x + 40, y: 1500, rx: 150, ry: 75 },
  rock: { x: x + 40, y: 1395, width: 270 },
});

/** 눈사태 길의 세 자리 (서쪽부터) */
export const AVALANCHE_ZONES: readonly AvalancheZone[] = [zone(640), zone(1120), zone(1600)];

/** 얼어붙은 개울 (가운데, 남북). 여울만 열려 있다. */
export const FROZEN_STREAM = { left: 1960, right: 2140 } as const;
/** 여울: 개울에서 건널 수 있는 얕은 자리 (밧줄을 걸기 전에는 얇은 얼음이라 막힌다) */
export const FORD = { top: 1100, bottom: 1380 } as const;
/** 브람이 밧줄을 거는 여울 서쪽 기슭 */
export const FORD_ROPE: Point = { x: 1860, y: 1290 };
/** 여울을 막는 얇은 얼음 (밧줄을 걸기 전까지 연출이 더한다) */
export const FORD_THIN_ICE: Obstacle = {
  x: (FROZEN_STREAM.left + FROZEN_STREAM.right) / 2, y: (FORD.top + FORD.bottom) / 2,
  rx: (FROZEN_STREAM.right - FROZEN_STREAM.left) / 2, ry: (FORD.bottom - FORD.top) / 2, shape: 'rect',
};

/** 개울 둑: 여울 위아래는 걸어서 건널 수 없다 */
const STREAM_BANKS: Obstacle[] = [
  { x: FORD_THIN_ICE.x, y: (80 + FORD.top) / 2, rx: FORD_THIN_ICE.rx, ry: (FORD.top - 80) / 2, shape: 'rect' },
  { x: FORD_THIN_ICE.x, y: (FORD.bottom + 2250) / 2, rx: FORD_THIN_ICE.rx, ry: (2250 - FORD.bottom) / 2, shape: 'rect' },
];

/** 하겔이 막아서는 눈밭 (결계). 다른 소품이 들지 않게 비워 둔다. */
export const HAGEL_ARENA = { x: 2800, y: 1380, rx: 560, ry: 310 } as const;
/** 서리 수레 (발 위치): 결계 오른쪽 안 */
export const FROST_CART = { x: 3020, y: 1330, width: 280 } as const;
/** 하겔이 눈보라 속에서 걸어 나오는 자리 (결계 왼쪽, 수레와 마주 본다) */
export const HAGEL_RISE: Point = { x: HAGEL_ARENA.x - 300, y: HAGEL_ARENA.y + 60 };
/** 마지막 일격 앞에서 시온이 서야 하는 자리: 수레 바로 앞(하겔 쪽) */
export const CART_GUARD_MARK: Point = { x: FROST_CART.x - 190, y: FROST_CART.y + 40 };

/** 고개 마루의 모닥불 (하겔이 물러간 그날 밤) */
export const PASS_FIRE: Point = { x: 2900, y: 640 };

/** 처진 오르사의 수레 (여울 동쪽 기슭, 바퀴가 눈에 빠졌다) */
export const ORSA_STUCK_CART = { x: 2330, y: 1640, width: 260 } as const;

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 눈사태 길 북쪽 비탈: 드문드문 선 침엽수 (눈더미가 내려오는 자리는 비운다)
  tree('pine', 160, 420, 230), tree('pine', 380, 260, 240), tree('pine', 900, 240, 230), tree('pine', 1360, 260, 240),
  tree('pine', 1840, 330, 230),
  // 바위 그늘을 만드는 큰 바위 셋
  ...AVALANCHE_ZONES.map(z => rock('boulders', z.rock.x, z.rock.y, z.rock.width)),
  // 남쪽 비탈
  tree('pine', 200, 1900, 240), tree('pine', 760, 2150, 230), tree('pine', 1300, 2100, 250), tree('pine', 1800, 2150, 230),
  rock('rock', 1050, 1900, 110),
  // 여울 동쪽: 고개 마루로 오르는 비탈 (결계 자리는 비운다)
  tree('pine', 2350, 260, 240), tree('pine', 2700, 220, 230), tree('pine', 3330, 300, 220),
  tree('pine', 2300, 2120, 240), tree('pine', 3000, 2150, 230), tree('pine', 3340, 1900, 220),
  rock('boulders', 2480, 900, 170), rock('rock', 3300, 1000, 100),
  // 이정표
  { frame: 'sign', x: 420, y: 1080, width: 80, label: '재너미 역참', footprint: { rx: 14, ry: 10 } },
  { frame: 'sign', x: 3150, y: 520, width: 80, label: '하얀 샘 갈림길', footprint: { rx: 14, ry: 10 } },
  // 근원의 울림(37장) 이중 봉인 문
  { id: 'blizzard-origin-seal', frame: 'cracked-wall', texture: 'blizzard-origin-seal-closed', x: 640, y: 310, width: 220, footprint: { rx: 90, ry: 34 } },
];

export const BLIZZARD_PASS: GameMap = {
  id: 'blizzard-pass',
  name: '눈보라 고개',
  hint: '눈보라 고개 · 행렬이 넘는 마지막 고개',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: STREAM_BANKS,
  npcs: [],
  spawn: BLIZZARD_ENTRY,
  enemies: [
    // 서리 늑대와 바위 등딱지 (눈사태 길과 여울, 결계 자리는 비운다)
    { key: 'frost-wolf', x: 1000, y: 1900 }, { key: 'frost-wolf', x: 1500, y: 1950 },
    { key: 'rock-shell', x: 520, y: 1780 },
    { key: 'frost-wolf', x: 2600, y: 460 }, { key: 'rock-shell', x: 2950, y: 1900 },
  ],
  exits: [
    { to: 'jaeneomi-station', zone: { left: 0, top: 1050, right: 70, bottom: 1350 }, arrive: { x: 3200, y: 760 },
      label: '◀ 재너미 역참', labelAt: { x: 230, y: 1020 } },
    { to: 'white-spring-fork', zone: { left: 3362, top: 480, right: 3432, bottom: 780 }, arrive: { x: 260, y: 1300 },
      label: '하얀 샘 갈림길 ▶', labelAt: { x: 3200, y: 450 } },
  ],
  interactables: [
    {
      id: 'blizzard-origin-seal',
      x: 640,
      y: 365,
      radius: 115,
      markerHeight: 130,
      inspect: {
        label: '이중 문양의 설벽 문',
        text: '서리 낀 돌문에 밝은 문양과 검붉은 금이 맞물려 잠겨 있다. 한쪽 힘만으로는 꿈쩍도 않을 듯하다.',
      },
    },
  ],
};
