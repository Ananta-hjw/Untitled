// 4장 메인 1 「행렬의 뒤」 단계 6의 중간 보스 서리갈기 곰 (docs/story-chapter4.md "서리갈기 곰").
// 피난 행렬의 식량 수레 냄새를 맡고 고갯길을 막은 큰 짐승. 기술은 한 번에 하나씩:
//   내려찍기(slam) · 수레 돌진(cart) · 포효(roar, 체력이 절반 아래로 처음 떨어질 때 한 번)
// 기술 사이에는 앞발로 할퀸다(보통 공격). 브람의 호통에 걸리면 그동안은 브람을 노린다(장면이 정한다).
// 이 모듈은 Phaser를 쓰지 않는다(tools/frost-mane.test.mjs). 기술을 실제로 움직이는 것은 적(Enemy)의 bear 상태,
// 싸움의 흐름(경고, 늑대 부르기, 수레를 먹은 회복)은 scenes/game/encounters/FrostMane.ts.

export type BearSkill = 'slam' | 'cart' | 'roar';

interface Point { x: number; y: number }

export const FROST_MANE = {
  name: '서리갈기 곰',
  /** 시온(Lv. 18~19)보다 조금 위 */
  level: 20,
  /** 나타나서 첫 기술까지 */
  firstSkillMs: 1600,
  /** 기술을 하나 끝내고 다음 기술까지 (그 사이는 앞발로 할퀸다) */
  skillEveryMs: 2400,
  /**
   * 내려찍기: 일어서서 앞발을 들었다가(castMs) 앞쪽 땅을 내리찍는다. 땅이 갈라지는 예고(telegraphMs) 뒤에 터진다.
   * 막을 수 없다: 구르기 무적이나 갈라진 땅 밖으로 빠져 피한다. 맞으면 얼음 조각에 발이 묶여 잠깐 느려진다.
   */
  slam: {
    range: 380,
    castMs: 480,
    telegraphMs: 1050,
    recoverMs: 620,
    /** 갈라짐의 가운데는 몸 앞 forward(바닥 원근으로 세로는 짧게) */
    forward: 150,
    rx: 175,
    ry: 95,
    /** 2중 서리 도넛 파동: 안쪽 원이 터진 뒤 outerDelayMs 후 바깥 도넛 고리가 터진다 (안쪽은 안전 지대!) */
    outerDelayMs: 460,
    outerInnerRx: 155,
    outerInnerRy: 84,
    outerRx: 285,
    outerRy: 155,
    damageScale: 1.6,
    outerDamageScale: 1.15,
    slowScale: 0.7,
    slowMs: 1600,
  },
  /**
   * 수레 돌진: 식량 수레 쪽으로 몸을 낮췄다가(windupMs) 곧장 달린다. 앞을 막아서면(맞든 패링하든, 브람이 받든)
   * 그 자리에서 멈추고 잠깐 휘청인다. 아무도 막지 않으면 수레에 닿아 잠깐 먹고 체력을 조금 채운다.
   */
  cart: {
    windupMs: 1100,
    speed: 620,
    /** 수레 바로 앞(수레 가운데에서 이 거리)에서 멈춘다 */
    stopShort: 150,
    /** 몸이 닿는 범위 (바닥 타원) */
    rx: 95,
    ry: 55,
    damageScale: 1.4,
    /** 막혀 멈춘 뒤 휘청이는 시간 */
    blockedRecoverMs: 1100,
    /** 수레를 먹는 시간과 채우는 체력(최대 체력의 비율) */
    eatMs: 1300,
    healRatio: 0.04,
    /** 나타나서 첫 수레 돌진까지, 그 뒤 다시 쓰기까지 */
    firstMs: 5000,
    cooldownMs: 11000,
    /** 수레가 이보다 가까우면 달리지 않는다 (이미 붙어 있다) */
    minDistance: 260,
  },
  /** 포효: 체력이 below 아래로 처음 떨어지면 한 번. 서리 늑대 wolves마리를 부른다(브람이 맡는다). */
  roar: {
    below: 0.5,
    castMs: 1100,
    wolves: 2,
  },
} as const;

export interface BearChoice {
  now: number;
  /** 다음 기술을 쓸 수 있는 때 */
  readyAt: number;
  hpRatio: number;
  roared: boolean;
  /** 노리는 상대까지의 거리 */
  distance: number;
  /** 수레 돌진을 쓸 수 있는 때 */
  cartReadyAt: number;
  /** 수레까지 곧게 달릴 수 있고 거리가 맞는지 (수레가 없으면 false) */
  cartOpen: boolean;
}

/** 다음 기술: 쉴 차례면 없음. 포효(한 번) → 수레 돌진 → 가까우면 내려찍기. 아니면 다가가 할퀸다(없음). */
export function nextBearSkill(s: BearChoice): BearSkill | undefined {
  if (s.now < s.readyAt) return undefined;
  if (!s.roared && s.hpRatio < FROST_MANE.roar.below) return 'roar';
  if (s.cartOpen && s.now >= s.cartReadyAt) return 'cart';
  if (s.distance <= FROST_MANE.slam.range) return 'slam';
  return undefined;
}

/** 내려찍기의 갈라짐 가운데: 몸 앞 forward (aim은 단위 방향) */
export function slamCenter(body: Point, aim: Point): Point {
  return { x: body.x + aim.x * FROST_MANE.slam.forward, y: body.y + aim.y * FROST_MANE.slam.forward * 0.55 };
}

/** 갈라진 땅(안쪽 바닥 타원) 안인지 */
export function insideSlam(center: Point, x: number, y: number): boolean {
  const dx = (x - center.x) / FROST_MANE.slam.rx, dy = (y - center.y) / FROST_MANE.slam.ry;
  return dx * dx + dy * dy <= 1;
}

/** 2차 바깥 서리 도넛 고리 안인지 (안쪽 원으로 파고들면 안전하다!) */
export function insideSlamOuterRing(center: Point, x: number, y: number): boolean {
  const S = FROST_MANE.slam;
  const ox = (x - center.x) / S.outerRx, oy = (y - center.y) / S.outerRy;
  if (ox * ox + oy * oy > 1) return false;
  const ix = (x - center.x) / S.outerInnerRx, iy = (y - center.y) / S.outerInnerRy;
  return ix * ix + iy * iy >= 1;
}

/** 수레 돌진이 멈출 자리: 곰에서 수레로 가는 곧은 줄 위, 수레 가운데에서 stopShort 앞 */
export function cartStop(from: Point, cart: Point): Point {
  const dx = cart.x - from.x, dy = cart.y - from.y, distance = Math.hypot(dx, dy);
  if (distance <= FROST_MANE.cart.stopShort) return { x: from.x, y: from.y };
  const keep = (distance - FROST_MANE.cart.stopShort) / distance;
  return { x: from.x + dx * keep, y: from.y + dy * keep };
}

/** 수레까지 달릴 만큼 떨어져 있는지 */
export function cartFar(from: Point, cart: Point): boolean {
  return Math.hypot(cart.x - from.x, cart.y - from.y) >= FROST_MANE.cart.minDistance;
}

/** 수레 돌진이 달리는 시간 (거리 ÷ 빠르기) */
export function cartRunMs(from: Point, stop: Point): number {
  return Math.hypot(stop.x - from.x, stop.y - from.y) / FROST_MANE.cart.speed * 1000;
}

/** 수레를 먹고 채우는 체력 (최소 1) */
export function feastHeal(maxHp: number): number {
  return Math.max(1, Math.round(maxHp * FROST_MANE.cart.healRatio));
}
