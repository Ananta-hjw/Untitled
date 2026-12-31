/**
 * 15장 메인 3의 보스 「벽을 내려온 자」의 규칙 (docs/story-part3.md 제15장). 자이레스 계열의 상급 권속(바람은 얕게, 환영은 깊게).
 * 이 싸움이 묻는 것은 하나다: 벽에 붙은 놈을 어떻게 떨어뜨릴 것인가.
 *  - 기술 하나는 타(WallBeat) 몇 개를 정해진 박자로 잇는다. 벽에서 하는 타면 먼저 벽으로 뛰어오른다. 벽에 붙은 동안에는 칼이 닿지 않는다.
 *  - 떨어뜨리는 길은 셋이다: 뿌린 돌을 되돌려 맞히기, 벽을 박찬 돌진을 차지 패링으로 세우기, 내리꽂히는 순간 굴러서 땅에 처박히게 하기.
 *  - 그때마다 카이렌이 무게로 한 번 눌러 틈을 늘린다. 싸움 하나에 정한 횟수(presses)뿐이고, 다 쓴 뒤에도 짧은 틈은 난다.
 *  - 체력이 문턱(lamp.at)을 넘으면 절벽 위로 달아난다. 신호대에 불이 켜지면 불빛으로 뛰어내려 눈이 부셔 비틀거린다.
 *  - 2페이즈의 아지랑이(haze)는 세 몸 가운데 하나만 진짜다. 진짜에게서만 돌가루가 떨어진다.
 * 기술은 한 번에 하나. Phaser를 쓰지 않는다 (tools/wall-descender.test.mjs).
 */
import type { Arena } from './bossArena.ts';

export type WallSkill = 'claws' | 'rush' | 'plunge' | 'gravel' | 'haze' | 'lamp';
export type WallBeatKind = 'claw' | 'rush' | 'plunge' | 'gravel' | 'haze' | 'lamp';
export interface WallBeat { readonly kind: WallBeatKind; readonly windupMs: number }
export interface Spot { x: number; y: number }
/** 왜 무너졌는지: 앞발을 모두 받아 냄, 돌을 되돌려 맞힘, 돌진을 세움, 땅에 처박힘, 불빛에 눈이 부심 */
export type WallFall = 'parried' | 'returned' | 'stopped' | 'buried' | 'dazzled';

/** 중력 바닥 효과와 카이렌의 손이 함께 풀리는 시간 (ms) */
export const GRAVITY_RELEASE_MS = 260;

export const WALL_DESCENDER = {
  name: '벽을 내려온 자',
  level: 33,
  firstSkillMs: 900,
  /** 기술이 끝난 뒤 숨을 고르는 틈(반격할 때)과, 그 뒤 다음 기술까지 */
  recoverMs: [920, 780],
  restMs: [360, 280],
  walkStop: 190,
  damageTaken: { ground: 0.8, open: 1.35 },
  /** 카이렌이 눌러 주는 횟수와, 한 번에 늘어나는 틈 */
  presses: 6,
  pressMs: 1500,
  openMs: { parried: 1300, returned: 1500, stopped: 1700, buried: 2600, dazzled: 1800 },
  /** 벽에 붙기: 몸이 뜬 높이(벽의 줄이 정해져 있으면 그 줄까지), 결계 위쪽 테에서 안으로 들인 몫, 좌우로 기는 몫과 빠르기, 뛰어오르고 내려서는 시간, 올려다볼 몸의 높이 */
  wall: { up: 90, inset: 0.93, reach: 0.72, crawlSpeed: 300, climbMs: 380, dropMs: 300, stand: 230, look: 150 },
  /** 앞발 연타: 다 받아 내면 휘청인다. 마지막 타는 반 박자 늦다 */
  claw: { strikeMs: 170, closeSpeed: 600, stopAt: 128, lunge: 70, reach: 88, rx: 108, ry: 72, damageScale: 0.62 },
  /** 벽 박차기 돌진: 결계 끝까지 가로지른다. 차지 패링으로 세우거나 회피로 흘린다 */
  rush: { speed: 1500, lockMs: 240, rx: 96, ry: 62, damageScale: 0.85, push: 1.4, edge: 0.93, descendShare: 0.3 },
  /** 내리꽂기: 그림자가 쫓다가 마지막 lockMs 동안 굳는다. 그림자는 시온의 걸음보다 느리다 */
  plunge: { hopMs: 230, up: 460, lockMs: 460, fallMs: 130, strikeMs: 170, followSpeed: 250, rx: 132, ry: 80, damageScale: 0.85, push: 1.3 },
  /** 긁어 뿌리는 돌: returns개를 되돌려 맞히면 떨어진다. 마지막 돌을 던진 뒤 lingerMs 동안 벽에 남아 반사탄을 받는다 */
  gravel: { strikeMs: 70, lingerMs: 560, speed: 620, range: 1100, rx: 40, ry: 32, damageScale: 0.42, returns: 2, returnMs: 650 },
  /** 아지랑이: 세 몸이 벌어져 붙는 간격과, 가짜가 달려 나가는 길이 */
  haze: { spread: 0.44, fakeMs: 460 },
  /** 신호대의 불빛: 이 체력 비율을 넘을 때마다 한 번. litMs가 지나면 불이 켜진다 */
  lamp: { at: [0.5, 0.25], litMs: 900 },
} as const;

const beat = (kind: WallBeatKind, windupMs: number): WallBeat => ({ kind, windupMs });
const same = (kind: WallBeatKind, ...windups: number[]): WallBeat[] => windups.map(ms => beat(kind, ms));

/** 기술의 박자: 페이즈마다 고를 수 있는 박자표들 */
export const WALL_PHRASES: Readonly<Record<WallSkill, readonly [readonly (readonly WallBeat[])[], readonly (readonly WallBeat[])[]]>> = {
  claws: [
    [same('claw', 720, 520, 780)],
    [same('claw', 660, 480, 480, 760), [...same('claw', 660, 480), beat('claw', 800)]],
  ],
  rush: [[same('rush', 1000)], [same('rush', 940, 860)]],
  plunge: [[same('plunge', 1180)], [same('plunge', 1080, 940, 940)]],
  gravel: [[same('gravel', 660, 480, 480)], [[...same('gravel', 620, 450, 450), beat('plunge', 1000)]]],
  haze: [[same('haze', 1100, 900, 900)], [same('haze', 1100, 900, 900)]],
  lamp: [[same('lamp', 2300)], [same('lamp', 2300)]],
};

/** 페이즈마다 섞어 쓰는 기술. 신호대의 불빛은 패에 넣지 않고 체력으로 부른다 */
export const WALL_DECKS: readonly [readonly WallSkill[], readonly WallSkill[]] = [
  ['gravel', 'claws', 'rush', 'plunge'],
  ['gravel', 'claws', 'rush', 'plunge', 'haze'],
];

/** 벽에 붙어서 시작하는 타 */
export const isWallBeat = (kind: WallBeatKind): boolean => kind !== 'claw';
/** 카이렌이 눌러 주는 무너짐 */
export const isPressed = (why: WallFall): boolean => why === 'returned' || why === 'stopped' || why === 'buried';

/** 체력 비율이 넘어선 불빛의 문턱 수 */
export const lampsDue = (hpRatio: number): number => WALL_DESCENDER.lamp.at.filter(at => hpRatio <= at).length;

/** 벽에 붙는 자리: 결계 위쪽 테의 바로 안쪽. x는 결계 폭의 몫 안으로 당긴다 */
export function wallSpot(arena: Arena, x: number): Spot {
  const { inset, reach } = WALL_DESCENDER.wall;
  const nx = Math.max(-reach, Math.min(reach, (x - arena.x) / arena.rx));
  return { x: arena.x + nx * arena.rx, y: arena.y - arena.ry * inset * Math.sqrt(1 - nx * nx) };
}

/** from에서 dir로 달려 결계 끝(edge)에 닿을 때까지의 거리. 이미 밖이거나 밖으로 나가는 길이면 0 */
export function runToEdge(arena: Arena, from: Spot, dir: Spot, edge: number = WALL_DESCENDER.rush.edge): number {
  const ox = (from.x - arena.x) / arena.rx, oy = (from.y - arena.y) / arena.ry, dx = dir.x / arena.rx, dy = dir.y / arena.ry;
  const a = dx * dx + dy * dy, b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - edge * edge, root = b * b - 4 * a * c;
  if (!a || root < 0) return 0;
  return Math.max(0, (-b + Math.sqrt(root)) / (2 * a));
}

/** 아지랑이의 세 몸이 붙는 자리: 시온의 위를 가운데로 벌어진다 */
export function hazeSpots(arena: Arena, heroX: number): Spot[] {
  const reach = WALL_DESCENDER.wall.reach - WALL_DESCENDER.haze.spread;
  const middle = Math.max(-reach, Math.min(reach, (heroX - arena.x) / arena.rx));
  return [-1, 0, 1].map(side => wallSpot(arena, arena.x + (middle + side * WALL_DESCENDER.haze.spread) * arena.rx));
}

/** 세 몸이 달려드는 차례. 진짜는 real번 몸이고, 진짜가 달리면 거기서 끝난다 */
export function hazeOrder(roll: () => number): { readonly order: readonly number[]; readonly real: number } {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(roll() * (i + 1)));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  // 첫 몸이 진짜이면 가짜를 볼 새가 없으니, 진짜는 둘째나 셋째에 달려든다.
  return { order, real: order[roll() < 0.5 ? 1 : 2]! };
}

/** 내리꽂힌 자리 안인지 */
export function underPlunge(at: Spot, hero: Spot): boolean {
  const { rx, ry } = WALL_DESCENDER.plunge;
  return ((hero.x - at.x) / rx) ** 2 + ((hero.y - at.y) / ry) ** 2 <= 1;
}

/** 내리꽂기의 몸 높이: 벽(from)에서 튀어 올랐다가 마지막 fallMs에 떨어진다 */
export function plungeHeight(from: number, elapsed: number, windupMs: number): number {
  const { hopMs, up, fallMs } = WALL_DESCENDER.plunge, left = windupMs - elapsed;
  if (left < fallMs) return up * (1 - (1 - Math.max(0, left) / fallMs) ** 2);
  const t = Math.min(1, elapsed / hopMs);
  return from + (up - from) * (1 - (1 - t) ** 2);
}

/** 다음 기술을 뽑는다. 비면 새로 섞되, 방금 쓴 기술이 곧바로 또 나오지 않게 한다 */
export function drawWallSkill(deck: WallSkill[], pool: readonly WallSkill[], last: WallSkill | undefined, roll: () => number): WallSkill {
  if (!deck.length) {
    deck.push(...pool);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(roll() * (i + 1)));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop()!);
  }
  return deck.pop()!;
}
