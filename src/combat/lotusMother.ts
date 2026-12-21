/**
 * 5장 메인 2 「흐려진 샘」의 중간 보스 「거듭 피어나는 수련 어미」 (docs/story-chapter5.md "5장의 싸움과 싸움 특징").
 * 아우레아 계열 상급 권속(일반 상급, 네임드 아님). 샘의 근원 연못에 뿌리를 내린 거대한 수련 꽃과 그 아래 물에 잠긴 몸으로,
 * 상급 권속답게 부 원소(물)와 함께 주 원소(생명: 덩굴·봉오리·꽃가루·꽃잎)를 얕게 다루며 짧게 말을 읊조린다.
 * 한 번에 기술 하나만 쓴다(덩굴 채찍 연계 중에는 다른 기술을 쓰지 않고, 기술을 쓰는 동안에는 채찍을 휘두르지 않는다).
 * 기술이 끝난 뒤 남는 것(심어 둔 봉오리, 피어난 덩굴이)은 다른 기술과 겹쳐도 된다.
 *
 *  - 덩굴 채찍: 보스 연계(combat/bossMoves.ts)로 다가오며 친다. 붙어서 두들기면 꽃잎으로 몸 둘레를 휩쓴다(응징).
 *  - 봉오리 낳기(buds): 연못가 여러 곳에 봉오리를 심는다. bloomMs가 지나도록 베지 않으면 피어 물풀 덩굴이가 기어 나온다.
 *  - 꽃가루 화살(pollen): 세 갈래로 쏜다. 패링으로 막고, 완벽 패링이면 되돌린다.
 *  - 꽃잎 회오리(whirl): 몸 둘레 땅에 꽃잎이 번지다가 휘몰아친다. 바닥 범위 공격이라 회피나 범위 밖으로만 피한다.
 *  - 2페이즈 거듭 피어나기(rebloom, 체력 절반 아래 한 번): 연못 가운데로 물러나 가라앉아, 아직 살아 있는 봉오리를 거둬
 *    봉오리 하나에 최대 체력의 perBud만큼 되찾는다. 봉오리를 다 베어 두었으면 되찾지 못한다(3장 정원지기의 실패한 회복과 짝).
 *    체력을 되찾아 절반 위로 올라가도 2페이즈는 끝까지 이어진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/lotus-mother.test.mjs가 직접 불러 검사한다.
 */

export interface Point { x: number; y: number }

export const LOTUS = {
  name: '거듭 피어나는 수련 어미',
  /** 나타난 뒤 첫 기술까지, 기술을 마친 뒤 다음 기술까지 (그 사이에는 덩굴 채찍 연계로 붙는다) */
  firstSkillMs: 3000,
  skillEveryMs: 5200,
  buds: {
    castMs: 820,
    /** 한 번에 심는 봉오리 (1페이즈, 2페이즈) */
    count: [2, 3] as const,
    /** 연못가에 함께 있는 봉오리의 최대 수 */
    max: 5,
    /** 심은 뒤 피어 덩굴이가 기어 나오기까지 */
    bloomMs: 9000,
    recoverMs: 500,
  },
  pollen: {
    windupMs: 900,
    count: 3,
    spreadDeg: 22,
    speed: 600,
    range: 900,
    radiusX: 30,
    radiusY: 34,
    damageScale: 0.85,
    recoverMs: 520,
    /** 이보다 가까우면 쏘지 않는다 */
    minDistance: 240,
  },
  whirl: {
    castMs: 480,
    telegraphMs: 1150,
    rx: 300,
    ry: 170,
    damageScale: 1.4,
    recoverMs: 760,
    /** 이보다 멀면 회오리를 쓰지 않는다 */
    maxDistance: 330,
  },
  rebloom: {
    /** 체력이 이 비율 아래로 처음 떨어지면 */
    below: 0.5,
    retreatSpeed: 260,
    maxRetreatMs: 1600,
    /** 가라앉아 봉오리를 거두는 시간 */
    sinkMs: 2600,
    recoverMs: 600,
    /** 살아 있는 봉오리 하나에 되찾는 최대 체력 비율 */
    perBud: 0.06,
    /** 가라앉은 동안 몸의 투명도 */
    sinkAlpha: 0.35,
  },
} as const;

export type LotusSkill = 'buds' | 'pollen' | 'whirl' | 'rebloom';

/**
 * 페이즈: 체력이 절반 이하가 되면 2페이즈. 한 번 2페이즈에 들어가면(current) 거듭 피어나기로 체력을 되찾아도
 * 끝까지 2페이즈로 남는다.
 */
export function lotusPhase(hp: number, maxHp: number, current: 1 | 2 = 1): 1 | 2 {
  return current === 2 || hp <= maxHp / 2 ? 2 : 1;
}

export interface LotusChoice {
  phase: 1 | 2;
  /** 주인공까지의 거리 */
  distance: number;
  now: number;
  /** 다음 기술을 쓸 수 있는 때 */
  readyAt: number;
  rebloomUsed: boolean;
  hpRatio: number;
  /** 연못가에 살아 있는 봉오리 수 */
  budsAlive: number;
  /** 바로 앞에 쓴 기술 */
  last?: LotusSkill;
}

/**
 * 다음에 쓸 기술. 쉴 차례면 undefined(덩굴 채찍 연계로 붙는다).
 * 거듭 피어나기는 체력이 절반 아래로 처음 떨어지면 기다리지 않고 곧바로(하던 연계가 끝난 뒤) 한 번.
 * 가까우면 꽃잎 회오리, 봉오리를 심을 자리가 남았으면 봉오리, 멀면 꽃가루 화살. 같은 기술은 잇달아 쓰지 않는다.
 */
export function nextLotusSkill(o: LotusChoice): LotusSkill | undefined {
  if (!o.rebloomUsed && o.hpRatio <= LOTUS.rebloom.below) return 'rebloom';
  if (o.now < o.readyAt) return undefined;
  if (o.last !== 'whirl' && o.distance <= LOTUS.whirl.maxDistance) return 'whirl';
  if (o.last !== 'buds' && o.budsAlive < LOTUS.buds.max) return 'buds';
  if (o.last !== 'pollen' && o.distance >= LOTUS.pollen.minDistance) return 'pollen';
  if (o.last !== 'buds' && o.budsAlive < LOTUS.buds.max) return 'buds';
  return o.last === 'whirl' ? 'pollen' : 'whirl';
}

/** 이번에 심을 봉오리 수: 페이즈마다 정한 수를, 최대 수를 넘지 않게 */
export function budsToPlant(phase: 1 | 2, alive: number): number {
  return Math.max(0, Math.min(LOTUS.buds.count[phase - 1], LOTUS.buds.max - alive));
}

/**
 * 봉오리를 심을 자리: 연못가 자리(points) 가운데 이미 봉오리가 있는 자리(occupied, 60px 안)를 빼고,
 * start부터 돌아가며 count개. 자리가 모자라면 있는 만큼만.
 */
export function budPoints(points: readonly Point[], occupied: readonly Point[], count: number, start = 0): Point[] {
  const free = points.filter(p => !occupied.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 60));
  const picked: Point[] = [];
  for (let i = 0; i < free.length && picked.length < count; i++) picked.push({ ...free[(start + i) % free.length]! });
  return picked;
}

/** 봉오리가 필 때인지 (심은 때 plantedAt) */
export function budBlooms(plantedAt: number, now: number): boolean {
  return now - plantedAt >= LOTUS.buds.bloomMs;
}

/** 거듭 피어나기로 되찾는 체력: 살아 있는 봉오리 하나에 최대 체력의 perBud, 봉오리가 없으면 0 */
export function rebloomHeal(maxHp: number, budsAlive: number): number {
  return budsAlive > 0 ? Math.round(maxHp * LOTUS.rebloom.perBud * budsAlive) : 0;
}

/** (x, y)가 꽃잎 회오리(몸 둘레, 가운데 center) 안인지 */
export function insideWhirl(center: Point, x: number, y: number): boolean {
  const nx = (x - center.x) / LOTUS.whirl.rx, ny = (y - center.y) / LOTUS.whirl.ry;
  return nx * nx + ny * ny <= 1;
}

/** 거듭 피어나기 때 물러나는 걸음을 끝낼지: 연못 가운데에 닿았거나 물러날 시간이 다 됐다 */
export function rebloomRetreatDone(elapsedMs: number, distanceToHome: number): boolean {
  return elapsedMs >= LOTUS.rebloom.maxRetreatMs || distanceToHome <= 30;
}
