/**
 * 3장 메인 3 "시들지 않는 정원"의 보스 "시들지 않는 정원지기" (docs/story-chapter3.md "3장의 싸움과 싸움 특징").
 * 아우레아 계열 중급 네임드. 연못 물과 물풀이 엉겨 굳은 몸이라 칼이 닿는다. 말을 하지 않고, 기술은 모두 부 원소인 물이다.
 * 한 번에 기술 하나만 쓴다(채찍 연타 중에는 다른 기술을 쓰지 않고, 기술을 쓰는 동안에는 채찍을 휘두르지 않는다).
 * 기술이 끝난 뒤 땅에 남는 효과(비 장막의 젖은 땅·비)는 다른 기술과 겹쳐도 된다.
 *
 *  - 물줄기 채찍: 두세 번 이어 치는 근접 연타(enemyCombo.ts). 막기·패링·저스트 회피 가능.
 *  - 물방울 비(rain): 연못 물을 하늘로 쏘아 올리면 주인공 둘레에 물빛 원이 먼저 번지고, 그 자리에 물방울이 떨어진다. 바닥 범위 공격이라 회피로만 빠진다.
 *  - 회복 시도(heal): 처음 상처를 입으면 연못 가장자리로 물러나 물을 부른다. 물길 셋을 막아 두었으므로
 *    수로에서는 진흙과 물풀만 떨어지고 체력은 차지 않는다. 한 번만 한다(이때 물풀 덩굴이가 기어 올라온다).
 *  - 2페이즈(체력 절반 아래) 비 장막(downpour): 굵은 비가 쏟아져 앞이 흐려지고 몸이 흐려진다. 얼굴의 물방울 속 흰 꽃잎만 빛난다.
 *    젖은 땅(얕은 물웅덩이)은 기술이 끝난 뒤에도 잠깐 남아 걸음을 늦춘다.
 *  - 2페이즈 솟구치는 물기둥(pillar): 앞쪽 땅에 물빛이 넓게 번지다가 굵은 물기둥이 터져 오른다. 바닥 범위 공격이라 붉은 경고가 없고
 *    패링·차지 패링을 받지 않는다: 범위 밖으로 회피해 피한다. 휘말리면 흠뻑 젖어 잠시 느려진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/undying-gardener.test.mjs가 직접 불러 검사한다.
 */

export interface Point { x: number; y: number }

export const GARDENER = {
  name: '시들지 않는 정원지기',
  /** 채찍이 닿는 거리 (가로·세로). 이 안이면 채찍 연타를 시작한다. */
  whip: { rangeX: 200, rangeY: 92, standOff: 150 },
  /** 나타난 뒤 첫 기술까지, 기술을 마친 뒤 다음 기술까지 (그 사이에는 채찍으로 붙는다) */
  firstSkillMs: 3400,
  skillEveryMs: 5200,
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
    retreatSpeed: 280,
    maxRetreatMs: 1800,
    channelMs: 2300,
    recoverMs: 500,
    /** 연못 가장자리에서 기어 올라오는 물풀 덩굴이 */
    creepers: 2,
  },
  downpour: {
    castMs: 820,
    durationMs: 7000,
    cooldownMs: 17000,
    /** 비 장막 동안 몸의 투명도 (얼굴의 꽃잎만 빛난다) */
    bodyAlpha: 0.3,
    /** 처음 고이는 웅덩이 수, 비가 오는 동안 웅덩이가 하나씩 더 고이는 간격 */
    puddles: 3,
    puddleEveryMs: 1500,
    recoverMs: 300,
  },
  pillar: {
    castMs: 460,
    telegraphMs: 1250,
    /** 몸에서 물기둥 범위 가운데까지 */
    reach: 230,
    rx: 165,
    ry: 92,
    damageScale: 1.5,
    slowMs: 1600,
    slowScale: 0.6,
    recoverMs: 800,
    /** 이보다 멀면 물기둥 대신 물방울 비를 쓴다 */
    maxDistance: 470,
  },
  /** 2페이즈에 새로 기어 올라오는 물풀 덩굴이 */
  phaseTwoCreepers: 2,
  /** 결계 안에 함께 있는 물풀 덩굴이의 최대 수 */
  maxCreepers: 3,
} as const;

export type GardenSkill = 'rain' | 'heal' | 'downpour' | 'pillar';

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
  /** 비 장막이 끝나는 때, 다시 쓸 수 있는 때 */
  downpourUntil: number;
  downpourReadyAt: number;
  /** 바로 앞에 쓴 기술 */
  last?: GardenSkill;
}

/**
 * 다음에 쓸 기술. 쉴 차례면 undefined(채찍으로 붙는다).
 * 회복 시도는 첫 상처 때 한 번, 기다리지 않고 곧바로(하던 채찍이 끝난 뒤). 2페이즈에는 비 장막을 먼저 깔고,
 * 가까우면 물기둥과 물방울 비를 번갈아, 멀면 물방울 비를 쓴다.
 */
export function nextGardenSkill(o: GardenChoice): GardenSkill | undefined {
  if (!o.healUsed && o.hpRatio < GARDENER.heal.below) return 'heal';
  if (o.now < o.readyAt) return undefined;
  if (o.phase === 2 && o.now >= o.downpourReadyAt && o.now >= o.downpourUntil) return 'downpour';
  if (o.phase === 2 && o.last !== 'pillar' && o.distance <= GARDENER.pillar.maxDistance) return 'pillar';
  return 'rain';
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

/** 물기둥 범위의 가운데: 몸에서 겨눈 방향으로 reach만큼 */
export function pillarCenter(from: Point, aim: Point): Point {
  const length = Math.hypot(aim.x, aim.y) || 1;
  return { x: from.x + aim.x / length * GARDENER.pillar.reach, y: from.y + aim.y / length * GARDENER.pillar.reach * 0.6 };
}

/** (x, y)가 물기둥 범위(가운데 center) 안인지 */
export function insidePillar(center: Point, x: number, y: number): boolean {
  const nx = (x - center.x) / GARDENER.pillar.rx, ny = (y - center.y) / GARDENER.pillar.ry;
  return nx * nx + ny * ny <= 1;
}

/** 회복 시도 때 물러나는 걸음을 끝낼지: 연못 가장자리에 닿았거나 물러날 시간이 다 됐다 */
export function retreatDone(elapsedMs: number, distanceToHome: number): boolean {
  return elapsedMs >= GARDENER.heal.maxRetreatMs || distanceToHome <= 30;
}

/** 회복 시도의 결과: 물길 셋을 모두 막았으면 체력이 그대로다(막지 않았다면 이만큼 찼을 양, 연출 문구용). */
export function healAmount(maxHp: number, channelsSealed: number): number {
  return channelsSealed >= 3 ? 0 : Math.round(maxHp * 0.15 * (3 - channelsSealed));
}

/** 새로 기어 올라올 물풀 덩굴이 수: 이미 있는 수를 빼고 maxCreepers를 넘지 않게 */
export function creepersToSpawn(wanted: number, alive: number): number {
  return Math.max(0, Math.min(wanted, GARDENER.maxCreepers - alive));
}
