/**
 * 5장 메인 2 「흐려진 샘」의 중간 보스 「거듭 피어나는 수련 어미」 (docs/story-chapter5.md "5장의 싸움과 싸움 특징").
 * 아우레아 계열 상급 권속(일반 상급, 네임드 아님). 샘물이 고인 자리에 뿌리를 내린 거대한 수련이라 한 걸음도 움직이지 않는다.
 * 이 싸움의 물음은 「꽃을 열 수 있나」다: 꽃잎을 오므린 동안에는 칼이 들지 않고, 둘레에 맺힌 봉오리를 모두 베어야
 * 꽃이 벌어져 한동안 무방비가 된다. 그사이 어미의 공격을 피하며 봉오리 사이를 뛰어다닌다.
 * 한 번에 기술 하나만 쓴다. 꽃잎 고리도 끝까지 퍼진 뒤에야 다음 기술로 넘어간다.
 *
 *  - 봉오리 맺기(buds): 둘레의 정해진 자리에 봉오리를 맺는다. 모두 베면 하던 기술이 끊기고 꽃이 열린다(open).
 *  - 덩굴 내리치기(vine): 상대 쪽으로 부채꼴이 번지고 큰 덩굴이 바닥을 친다. 2페이즈에는 다시 겨눠 한 번 더 친다. 회피·범위 밖.
 *  - 꽃잎 고리(ring): 꽃잎이 몸에서 고리로 퍼져 나간다. 틈이 하나 있어 그리로 빠지거나 고리를 굴러서 넘는다. 2페이즈에는 틈이 돈다.
 *  - 꽃가루 화살(pollen): 세 갈래로 쏜다. 패링으로 막고, 완벽 패링이면 되돌린다. 되돌린 화살은 오므린 꽃잎도 뚫는다.
 *  - 2페이즈 거두기(harvest): 맺힌 지 ripenMs가 지나도록 남은 봉오리를 거둬 하나에 최대 체력의 perBud만큼 되찾는다.
 *    거두는 동안에라도 마지막 봉오리를 베면 되찾지 못하고 꽃이 열린다. 체력을 되찾아도 2페이즈는 끝까지 이어진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/lotus-mother.test.mjs가 직접 불러 검사한다.
 */

export interface Point { x: number; y: number }

export const LOTUS = {
  name: '거듭 피어나는 수련 어미',
  /** 바닥 범위의 세로 눌림 (가로 1에 세로 이만큼) */
  squash: 0.56,
  /** 나타난 뒤 첫 기술까지, 기술과 기술 사이 (1페이즈, 2페이즈) */
  firstSkillMs: 750,
  restMs: [840, 620],
  buds: {
    castMs: 820,
    recoverMs: 400,
    /** 한 번에 맺는 봉오리 */
    count: [3, 4],
  },
  open: {
    /** 꽃이 열려 있는 시간 */
    ms: [5800, 5200],
    /** 벌어지고 오므라드는 데 걸리는 시간 (그림만) */
    unfoldMs: 320,
  },
  vine: {
    /** 겨누는 동안 상대를 따라 돈다 */
    castMs: 420,
    /** 겨눔이 굳고 부채꼴이 다 번질 때까지: 첫 번째, 이어 치는 두 번째 */
    telegraphMs: [900, 640],
    strikes: [1, 2],
    reach: 640,
    halfAngle: 0.44,
    damageScale: 1.35,
    /** 내리친 덩굴이 바닥에 박혀 있는 시간 */
    burstMs: 420,
    recoverMs: 450,
    push: 1.4,
  },
  ring: {
    castMs: 380,
    /** 틈이 보인 뒤 고리가 떠날 때까지 */
    telegraphMs: 1000,
    speed: 330,
    /** 고리가 퍼지는 끝 (결계를 다 덮는다) */
    reach: 900,
    /** 틈의 반쪽 각도 */
    gap: 0.46,
    /** 틈은 상대가 선 쪽에서 이만큼 비켜 열린다 (좌우는 그때그때) */
    offset: [0.8, 1.35],
    /** 2페이즈에 틈이 도는 빠르기 (라디안/초) */
    spin: 0.42,
    damageScale: 1.15,
    recoverMs: 200,
    push: 1.5,
  },
  pollen: {
    windupMs: 1050,
    /** 2페이즈 2연발 꽃가루 두 번째 발사 준비 시간 */
    secondWindupMs: 620,
    count: 3,
    spreadDeg: 22,
    speed: 600,
    range: 900,
    radiusX: 30,
    radiusY: 34,
    damageScale: 0.85,
    recoverMs: 420,
    /** 이보다 가까우면 쏘지 않는다 */
    minDistance: 200,
  },
  /** 2페이즈 체력 50% 개화 폭풍: 회전 꽃잎 고리 3파 + 반사 가능한 꽃가루 화살 동반 (반사 적중 시 즉시 꽃 개방) */
  bloom: {
    at: 0.5,
    castMs: 420,
    waves: 3,
    telegraphMs: 780,
    waveAdvanceDist: 440,
    recoverMs: 520,
  },
  harvest: {
    /** 맺힌 뒤 거둘 만큼 여물기까지 */
    ripenMs: 13000,
    channelMs: 2600,
    recoverMs: 500,
    /** 봉오리 하나에 되찾는 최대 체력 비율 */
    perBud: 0.04,
    /** 싸움에서 거둘 수 있는 횟수 (끝없이 되찾지는 못한다) */
    times: 3,
  },
} as const;

export type LotusSkill = 'buds' | 'open' | 'vine' | 'ring' | 'pollen' | 'harvest' | 'bloom';

/** 봉오리를 맺고 나면 이 차례로 되풀이한다 */
const ROTATION = ['vine', 'ring', 'pollen'] as const;

export interface LotusChoice {
  now: number;
  /** 다음 기술을 쓸 수 있는 때 */
  readyAt: number;
  /** 주인공까지의 거리 */
  distance: number;
  /** 봉오리를 맺어 둔 차례인지 (다 베이거나 거두면 다시 맺는다) */
  planted: boolean;
  /** 거둘 봉오리가 여물었는지 */
  ripe: boolean;
  /** 바로 앞에 쓴 공격 */
  last?: LotusSkill;
}

/** 다음에 쓸 기술. 쉴 차례면 undefined */
export function nextLotusSkill(o: LotusChoice): LotusSkill | undefined {
  if (o.now < o.readyAt) return undefined;
  if (!o.planted) return 'buds';
  if (o.ripe) return 'harvest';
  const next = ROTATION[(ROTATION.findIndex(s => s === o.last) + 1) % ROTATION.length]!;
  return next === 'pollen' && o.distance < LOTUS.pollen.minDistance ? 'vine' : next;
}

/**
 * 봉오리를 맺을 자리: 정해진 자리(points)를 start부터 돌아가며, 서로 뭉치지 않게 고르게 띄워 count개.
 * 자리가 모자라면 있는 만큼만.
 */
export function budPoints(points: readonly Point[], count: number, start = 0): Point[] {
  const n = Math.min(count, points.length);
  return Array.from({ length: n }, (_, i) => ({ ...points[(start + Math.floor(i * points.length / n)) % points.length]! }));
}

/** 거둬서 되찾는 체력: 남은 봉오리 하나에 최대 체력의 perBud, 봉오리가 없으면 0 */
export function harvestHeal(maxHp: number, budsAlive: number): number {
  return budsAlive > 0 ? Math.round(maxHp * LOTUS.harvest.perBud * budsAlive) : 0;
}

/** 바닥에 누운 원으로 본 거리와 방향 (세로를 펴서 잰다) */
export function flatPolar(center: Point, x: number, y: number): { r: number; angle: number } {
  const dx = x - center.x, dy = (y - center.y) / LOTUS.squash;
  return { r: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
}

/** 두 방향의 차이 (0 이상 π 이하) */
export function angleBetween(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/** (x, y)가 aim 쪽 덩굴 부채꼴 안인지 */
export function insideVine(center: Point, aim: number, x: number, y: number): boolean {
  const { r, angle } = flatPolar(center, x, y);
  return r <= LOTUS.vine.reach && (r < 60 || angleBetween(angle, aim) <= LOTUS.vine.halfAngle);
}

/** 꽃잎 고리 하나: 가운데와, 떠날 때의 틈 방향, 틈이 도는 빠르기 */
export interface PetalRing { center: Point; gap: number; spin: number }

/** 이번 고리: 상대가 선 쪽(toward)에서 비켜 틈을 연다. rand는 0 이상 1 미만을 돌려준다 */
export function openRing(center: Point, toward: number, phase: 1 | 2, rand: () => number): PetalRing {
  const { offset: [near, far], spin } = LOTUS.ring;
  const side = rand() < 0.5 ? -1 : 1;
  // 틈은 주인공이 달려가는 쪽으로 도망가지 않고 마주 온다(따라잡을 수 있게).
  return { center: { ...center }, gap: toward + side * (near + (far - near) * rand()), spin: phase === 2 ? -side * spin : 0 };
}

/** 떠난 지 elapsedMs 뒤 고리의 반지름과 틈의 방향 */
export function ringAt(ring: PetalRing, elapsedMs: number): { radius: number; gap: number } {
  const t = Math.max(0, elapsedMs) / 1000;
  return { radius: LOTUS.ring.speed * t, gap: ring.gap + ring.spin * t };
}

/** 고리가 지나갔는지: 'gap'은 틈으로 빠졌다, 'hit'은 꽃잎에 쓸렸다. 아직이면 undefined */
export function ringPasses(ring: PetalRing, elapsedMs: number, x: number, y: number): 'gap' | 'hit' | undefined {
  const { r, angle } = flatPolar(ring.center, x, y);
  const { radius, gap } = ringAt(ring, elapsedMs);
  if (radius < r) return undefined;
  return angleBetween(angle, gap) <= LOTUS.ring.gap ? 'gap' : 'hit';
}
