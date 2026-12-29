/**
 * 3장 메인 3 "시들지 않는 정원"의 보스 "시들지 않는 정원지기" (docs/story-chapter3.md "3장의 싸움과 싸움 특징").
 * 아우레아 계열 중급 네임드. 연못 물과 물풀이 엉겨 굳은 몸이라 칼이 닿는다. 말을 하지 않고, 기술은 모두 부 원소인 물이다.
 *
 * 걸어 다니지 않는 보스다. 고인 물에 녹아들었다가 다른 물에서 솟는다. 묻는 것은 하나, "어디에 있는지 찾을 수 있나".
 *  - 숨기(melt): 몸이 물로 풀리고 물웅덩이 여럿이 일렁인다. **흰 꽃잎이 뜬 물만 진짜다.** 나머지에서는 물기둥이 솟구친다
 *    (바닥 공격: 회피나 범위 밖). 진짜 물가에서 기다리고 있으면 솟자마자 들켜 한동안 무방비다.
 *  - 낚아채는 채찍(whip): 멀리 있는 상대에게 물줄기를 길게 한 번 뻗는다. 정밀 패링하면 줄기째 물 밖으로 끌려 나와 크게 무너진다.
 *  - 물방울 비(rain): 가깝거나 너무 멀 때, 상대 둘레의 물빛 원에 물방울이 차례로 떨어진다 (회피로만).
 *  - 회복 시도(heal): 첫 상처 때 한 번. 물길 셋을 막아 두었으므로 진흙과 물풀만 떨어지고 체력은 차지 않는다(물풀 덩굴이가 기어 올라온다).
 *  - 2페이즈 비 장막(downpour): 굵은 비가 몸을 가리고 일렁이는 물이 늘어난다. 얼굴의 흰 꽃잎만 빛난다.
 * 한 번에 기술 하나만 쓴다. 비 장막과 젖은 땅처럼 기술이 끝난 뒤 남는 효과는 다른 기술과 겹쳐도 된다.
 * 이 파일은 Phaser를 쓰지 않아 tools/undying-gardener.test.mjs가 직접 불러 검사한다.
 */

export interface Point { x: number; y: number }

/** [1페이즈, 2페이즈] */
type ByPhase = readonly [number, number];

export const GARDENER = {
  name: '시들지 않는 정원지기',
  /** 나타난 뒤 첫 기술까지, 기술과 기술 사이 (몸이 물 밖에 드러나 있는 틈) */
  firstSkillMs: 1900,
  restMs: [1250, 950] as ByPhase,
  /** 늘 고여 있는 물의 크기 (그림) */
  pool: { rx: 104, ry: 56 },
  melt: {
    sinkMs: 420,
    /** 물이 일렁이는 동안: 이 안에 진짜 물을 찾아간다 */
    rippleMs: [2300, 2000] as ByPhase,
    riseMs: 340,
    /** 가짜 물의 수 */
    decoys: [2, 4] as ByPhase,
    /** 다음에 솟을 물은 상대에게서 이만큼은 떨어져 있고, 화면 안(가로·세로)에 보이는 것 가운데 고른다 */
    minHop: 230,
    view: { x: 560, y: 300 },
    /** 진짜 물에서 이 거리 안에 있으면 들킨다. 들킨 뒤 무방비로 있는 시간 */
    catchRange: 170,
    caughtMs: [2700, 2300] as ByPhase,
  },
  /** 가짜 물에서 솟구치는 물기둥 */
  spout: { rx: 128, ry: 72, damageScale: 1.25, push: 1.5, slowMs: 1600, slowScale: 0.6 },
  whip: {
    windupMs: [1200, 1030] as ByPhase,
    /** 뻗기 이만큼 전에 방향이 굳는다 */
    lockMs: 240,
    strikeMs: 210,
    /** 뻗기 시작해 끝이 상대에 닿을 때까지 (strikeMs 안의 비율) */
    contact: 0.6,
    minDistance: 210,
    reach: 660,
    radiusX: 58,
    radiusY: 40,
    damageScale: 1.35,
    recoverMs: 620,
  },
  /** 채찍을 패링당해 물 밖으로 끌려 나왔을 때 */
  dragged: { distance: 170, slideMs: 320, ms: [3900, 3300] as ByPhase },
  rain: {
    castMs: 760,
    /** 떨어지는 물방울 수와, 주인공 둘레로 흩어지는 거리 */
    drops: 5,
    spread: 240,
    telegraphMs: 920,
    /** 도미노 연쇄 낙하 간격: 방울마다 이만큼 늦게 예고되고 떨어진다 (톡-톡-톡-톡-톡) */
    staggerMs: 180,
    rx: 92,
    ry: 50,
    damageScale: 0.9,
    recoverMs: 520,
  },
  heal: {
    /** 체력이 이 비율 아래로 처음 떨어지면 (첫 상처) */
    below: 0.92,
    channelMs: 2300,
    recoverMs: 500,
    /** 연못 가장자리에서 기어 올라오는 물풀 덩굴이 */
    creepers: 2,
  },
  downpour: {
    castMs: 820,
    durationMs: 15000,
    cooldownMs: 19000,
    /** 비 장막 동안 몸의 투명도 (얼굴의 꽃잎만 빛난다) */
    bodyAlpha: 0.26,
    /** 처음 고이는 젖은 땅의 수, 비가 오는 동안 하나씩 더 고이는 간격 */
    puddles: 2,
    puddleEveryMs: 2600,
    recoverMs: 500,
  },
  /** 2페이즈에 새로 기어 올라오는 물풀 덩굴이 */
  phaseTwoCreepers: 2,
  /** 결계 안에 함께 있는 물풀 덩굴이의 최대 수 */
  maxCreepers: 3,
} as const;

export type GardenSkill = 'melt' | 'whip' | 'rain' | 'heal' | 'downpour';

/** 2페이즈인지: 체력이 절반 이하 */
export function gardenerPhase(hp: number, maxHp: number): 1 | 2 {
  return hp <= maxHp / 2 ? 2 : 1;
}

export interface GardenChoice {
  phase: 1 | 2;
  /** 주인공까지의 거리 */
  distance: number;
  now: number;
  /** 다음 기술을 쓸 수 있는 때 */
  readyAt: number;
  healUsed: boolean;
  hpRatio: number;
  /** 비 장막을 다시 쓸 수 있는 때 */
  downpourReadyAt: number;
  /** 녹아들 물이 있는지 */
  pools: boolean;
  /** 바로 앞에 쓴 기술 */
  last?: GardenSkill;
}

/**
 * 다음에 쓸 기술. 쉴 차례면 undefined.
 * 회복 시도는 첫 상처 때 한 번, 2페이즈에는 비 장막부터. 그 밖에는 공격 한 번 → 숨기를 되풀이한다:
 * 채찍이 닿는 거리면 채찍, 코앞이거나 너무 멀면 물방울 비.
 */
export function nextGardenSkill(o: GardenChoice): GardenSkill | undefined {
  if (o.now < o.readyAt) return undefined;
  if (!o.healUsed && o.hpRatio < GARDENER.heal.below) return 'heal';
  if (o.phase === 2 && o.now >= o.downpourReadyAt) return 'downpour';
  if (o.pools && (o.last === 'whip' || o.last === 'rain')) return 'melt';
  return o.distance >= GARDENER.whip.minDistance && o.distance <= GARDENER.whip.reach ? 'whip' : 'rain';
}

/** 숨은 동안 일렁이는 물: 꽃잎이 뜬 진짜 하나와 가짜들 */
export interface Ripples { real: Point; decoys: Point[] }

const flat = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** 다음에 솟을 물과 가짜를 고른다. 진짜는 지금 있는 물이 아니고, 상대의 눈에 보이는 물이다 */
export function chooseRipples(pools: readonly Point[], from: Point, hero: Point, phase: 1 | 2, rand: () => number): Ripples {
  const { minHop, view } = GARDENER.melt;
  const others = pools.filter(p => flat(p, from) > 1);
  const seen = others.filter(p => Math.abs(p.x - hero.x) <= view.x && Math.abs(p.y - hero.y) <= view.y);
  const fair = seen.filter(p => flat(p, hero) >= minHop);
  // 보이면서 떨어진 물이 없으면 보이는 물 가운데, 그것도 없으면 가장 가까운 물에서 솟는다.
  const nearest = [...(others.length > 0 ? others : pools)].sort((p, q) => flat(p, hero) - flat(q, hero)).slice(0, 1);
  const pick = fair.length > 0 ? fair : seen.length > 0 ? seen : nearest;
  const real = pick[Math.min(pick.length - 1, Math.floor(rand() * pick.length))]!;
  const rest = pools.filter(p => p !== real);
  const decoys: Point[] = [];
  while (decoys.length < GARDENER.melt.decoys[phase - 1]! && rest.length > 0) {
    decoys.push(rest.splice(Math.floor(rand() * rest.length), 1)[0]!);
  }
  return { real, decoys };
}

/** 솟는 순간 상대가 물가에서 기다리고 있었는지 */
export function caughtRising(real: Point, hero: Point): boolean {
  return flat(real, hero) <= GARDENER.melt.catchRange;
}

/** (x, y)가 물기둥 하나(center)의 범위 안인지 */
export function insideSpout(center: Point, x: number, y: number): boolean {
  const nx = (x - center.x) / GARDENER.spout.rx, ny = (y - center.y) / GARDENER.spout.ry;
  return nx * nx + ny * ny <= 1;
}

/** 물 밖으로 끌려 나온 거리: 처음에 확 끌리고 멎는다 (경과 시간의 곡선이라 프레임 수와 무관하다) */
export function draggedDistance(elapsedMs: number): number {
  const t = Math.max(0, Math.min(1, elapsedMs / GARDENER.dragged.slideMs));
  return GARDENER.dragged.distance * (1 - (1 - t) ** 3);
}

/**
 * 물방울이 떨어질 자리: 첫 방울은 주인공 발밑, 나머지는 둘레에 고르게(rand로 조금씩 흔든다).
 * rand는 0 이상 1 미만을 돌려주는 함수(시험에서는 정해진 값).
 */
export function rainDrops(hero: Point, rand: () => number, count: number = GARDENER.rain.drops): Point[] {
  const drops: Point[] = [{ x: hero.x, y: hero.y }];
  const turn = rand() * Math.PI * 2;
  for (let i = 1; i < count; i++) {
    const angle = turn + (i - 1) / (count - 1) * Math.PI * 2;
    const r = GARDENER.rain.spread * (0.55 + 0.45 * rand());
    drops.push({ x: hero.x + Math.cos(angle) * r, y: hero.y + Math.sin(angle) * r * 0.55 });
  }
  return drops;
}

/** (x, y)가 물방울 하나(drop)가 떨어지는 원 안인지 */
export function insideDrop(drop: Point, x: number, y: number): boolean {
  const nx = (x - drop.x) / GARDENER.rain.rx, ny = (y - drop.y) / GARDENER.rain.ry;
  return nx * nx + ny * ny <= 1;
}

/** 새로 기어 올라올 물풀 덩굴이 수: 이미 있는 수를 빼고 maxCreepers를 넘지 않게 */
export function creepersToSpawn(wanted: number, alive: number): number {
  return Math.max(0, Math.min(wanted, GARDENER.maxCreepers - alive));
}
