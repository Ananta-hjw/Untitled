import type { GameMap, Point } from './maps.ts';
import type { Obstacle } from './obstacles.ts';
import type { VillageProp } from './villageLayout.ts';

/**
 * 전령 초소 언덕 (4장 메인 2 「역참의 정보상」 3단락 「정보의 값」, docs/story-chapter4.md).
 * 재너미 역참 뒤 비탈 위, 무너진 전령 초소. 라젠이 찾아오라고 한 전언 상자가 초소 안에 남아 있다.
 * 전용 바닥 위에 초소 벽과 동쪽 틈의 원화를 얹는다. 담의 충돌 범위는 이 맵에서 관리한다.
 *
 *  - 남쪽: 역참으로 내려가는 비탈길.
 *  - 가운데 위: 돌담을 두른 초소 마당(POST_COURT). 정문(남쪽)은 무너진 돌더미가 막았고, 동쪽 담은 두더지가 판 굴 때문에
 *    한 칸 무너져 틈(POST_BREACH)이 났다. 파쇄 일격 없이 이 틈으로 돌아 들어간다(사용자가 파쇄 일격을 지금 배우지 않기로 했다).
 *  - 초소 마당 안: 전언 상자(MESSAGE_BOX). 둘레에 눈더미 두더지와 바위 등딱지가 산다.
 * 이 파일은 Phaser를 쓰지 않아 tools/maps.test.mjs가 직접 불러 검사한다.
 */

/** 역참에서 올라와 서는 자리 (남쪽 비탈길) */
export const POST_ENTRY: Point = { x: 1700, y: 2080 };
/** 돌담을 두른 초소 마당 (담 안쪽 가운데) */
export const POST_COURT = { x: 1700, y: 760, left: 1250, right: 2150, top: 480, bottom: 1040 } as const;
/** 무너진 정문 앞 (돌더미가 막았다) */
export const POST_GATE: Point = { x: 1700, y: 1160 };
/** 동쪽 담의 무너진 틈 (두더지 굴 위로 담이 내려앉았다) */
export const POST_BREACH = { x: POST_COURT.right, top: 700, bottom: 860 } as const;
/** 초소 마당 안의 전언 상자 */
export const MESSAGE_BOX: Point = { x: 1480, y: 640 };

const WALL = 22;
/** 초소의 돌담: 정문 자리(1620~1780)와 동쪽 틈(POST_BREACH)은 비운다. 정문 자리는 돌더미 소품이 막는다. */
export const POST_WALLS: readonly Obstacle[] = [
  { x: POST_COURT.x, y: POST_COURT.top, rx: (POST_COURT.right - POST_COURT.left) / 2 + WALL, ry: WALL, shape: 'rect' },
  { x: POST_COURT.left, y: (POST_COURT.top + POST_COURT.bottom) / 2, rx: WALL, ry: (POST_COURT.bottom - POST_COURT.top) / 2, shape: 'rect' },
  { x: POST_COURT.right, y: (POST_COURT.top + POST_BREACH.top) / 2, rx: WALL, ry: (POST_BREACH.top - POST_COURT.top) / 2, shape: 'rect' },
  { x: POST_COURT.right, y: (POST_BREACH.bottom + POST_COURT.bottom) / 2, rx: WALL, ry: (POST_COURT.bottom - POST_BREACH.bottom) / 2, shape: 'rect' },
  { x: (POST_COURT.left + 1620) / 2, y: POST_COURT.bottom, rx: (1620 - POST_COURT.left) / 2, ry: WALL, shape: 'rect' },
  { x: (1780 + POST_COURT.right) / 2, y: POST_COURT.bottom, rx: (POST_COURT.right - 1780) / 2, ry: WALL, shape: 'rect' },
];

const tree = (frame: 'oak' | 'pine', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .11), ry: Math.round(width * .075) } });
const rock = (frame: 'rock' | 'boulders', x: number, y: number, width: number): VillageProp =>
  ({ frame, x, y, width, footprint: { rx: Math.round(width * .44), ry: Math.round(width * .17) } });

const PROPS: VillageProp[] = [
  // 무너진 정문을 막은 돌더미
  { ...rock('boulders', 1700, 1075, 210), id: 'post-entrance-blocked', texture: 'messenger-outpost-entrance-blocked' },
  { ...rock('rock', 1590, 1110, 100), id: 'post-gate-debris', texture: 'messenger-outpost-stone-debris' },
  // 동쪽 틈 앞의 무너진 담 돌과 두더지 굴 둘레의 흙더미
  rock('rock', 2260, 960, 90), { frame: 'stump', x: 2290, y: 640, width: 70, footprint: { rx: 24, ry: 10 } },
  // 언덕의 소나무와 바위
  tree('pine', 300, 400, 240), tree('pine', 700, 250, 230), tree('pine', 2700, 300, 240), tree('pine', 3150, 600, 230),
  tree('pine', 250, 1700, 230), tree('pine', 3200, 1800, 240), tree('pine', 900, 2150, 220), tree('pine', 2600, 2150, 220),
  rock('boulders', 700, 1150, 170), rock('rock', 2900, 1200, 120), rock('rock', 1100, 1650, 100),
  { frame: 'sign', x: 1900, y: 1950, width: 80, label: '재너미 역참', footprint: { rx: 14, ry: 10 } },
];

export const MESSENGER_POST: GameMap = {
  id: 'messenger-post',
  name: '전령 초소 언덕',
  hint: '전령 초소 언덕 · 무너진 초소가 선 비탈',
  bounds: { left: 0, top: 80, right: 3432, bottom: 2250 },
  props: PROPS,
  buildings: [],
  obstacles: [...POST_WALLS],
  npcs: [],
  spawn: POST_ENTRY,
  enemies: [
    { key: 'snow-mole', x: 800, y: 1500 },
    { key: 'snow-mole', x: 2700, y: 1550 },
    { key: 'rock-shell', x: 2750, y: 900 },
  ],
  exits: [
    { to: 'jaeneomi-station', zone: { left: 1550, top: 2180, right: 1850, bottom: 2250 }, arrive: { x: 2030, y: 300 },
      label: '▼ 재너미 역참', labelAt: { x: 1700, y: 2130 } },
  ],
  interactables: [],
};
