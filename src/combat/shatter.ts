/**
 * 시온의 첫 기술 「파쇄 일격」 (docs/story-chapter4.md 시온의 첫 기술, docs/metroidvania-design.md 능력 2).
 * 13장 메인 2 「받침돌 하나」에서 브람에게 배운다(docs/story-part3.md 제13장). 권능이 아니라 발에서 허리, 칼끝으로 몸무게를 싣는 몸의 기술이다.
 *
 *  - 짧게 모았다(chargeMs) 내려치는 무거운 한 방. 모으는 동안은 움직이지 못하고, 맞으면 끊긴다.
 *  - 내려친 자리(주인공 앞의 바닥 타원) 안의 적에게 큰 피해를 주고, 정면을 막는 등딱지도 뚫어 한동안 깨 둔다.
 *  - 정예·보스는 휘청이지 않는 대신 노란 게이지(자세)를 크게 깎는다.
 *  - 금 간 바위벽, 낡은 나무 바리케이드처럼 "파쇄 일격으로 쳐야 하는" 자리를 깬다.
 *
 * Phaser를 쓰지 않아 tools/shatter.test.mjs가 직접 불러 검사한다. 시계는 장면의 게임 시계(ms)다.
 */
import { VERTICAL_SPEED_RATIO } from '../config.ts';

export const SHATTER = {
  name: '파쇄 일격',
  /** 모으는 시간: 이동·공격·막기를 하지 못한다 */
  chargeMs: 420,
  /** 정밀 패링 직후 캔슬 파쇄 시 모으는 시간 배율 (40% 단축 → 252ms) */
  cancelChargeScale: 0.6,
  /** 정밀 패링 직후 캔슬 파쇄 시 추가 피해 배율 (+15%) */
  cancelDamageScale: 1.15,
  /** 내려친 뒤 다시 움직일 때까지 */
  recoverMs: 360,
  /** 다시 쓸 수 있을 때까지 (내려친 순간부터) */
  cooldownMs: 6000,
  /** 주인공 최대 피해에 곱하는 최소 배율 (흡수 단수 × tierMult가 더 크면 그쪽을 쓴다) */
  damageScale: 3.6,
  /** 현재 흡수 단수 배수에 곱하는 파쇄 일격 배율 */
  tierMult: 2.4,
  /** 내려치는 자리: 주인공 발에서 바라보는 쪽으로 forward만큼 앞, 바닥 타원 rx × ry */
  forward: 95,
  rx: 150,
  ry: 85,
  /** 보통 적을 밀어내는 힘 */
  push: 520,
  /** 정예·보스의 노란 게이지를 깎는 양 */
  staggerDamage: 1,
  /** 등딱지를 깨 두는 시간 */
  shellBreakMs: 4000,
  /** 깨는 자리까지 닿는 거리 (자리의 반지름에 더한다) */
  breakReach: 120,
} as const;

export interface Point { x: number; y: number }

/** 내려치는 바닥 타원의 가운데. dir은 바라보는 쪽(길이 1). 바닥 원근에 맞춰 세로는 줄인다. */
export function shatterCenter(hero: Point, dir: Point): Point {
  return { x: hero.x + dir.x * SHATTER.forward, y: hero.y + dir.y * SHATTER.forward * VERTICAL_SPEED_RATIO };
}

/** (x, y)가 내려치는 타원 안인가 */
export function insideShatter(center: Point, x: number, y: number): boolean {
  const nx = (x - center.x) / SHATTER.rx, ny = (y - center.y) / SHATTER.ry;
  return nx * nx + ny * ny <= 1;
}

/** 깰 자리에 닿는가: 내려친 타원의 가운데에서 자리까지가 자리 반지름 + breakReach 안이면 닿는다. */
export function reachesBreakable(center: Point, spot: Point & { radius: number }): boolean {
  return Math.hypot(spot.x - center.x, (spot.y - center.y) / VERTICAL_SPEED_RATIO) <= spot.radius + SHATTER.breakReach;
}

/** 닿는 자리 가운데 가장 가까운 것 */
export function nearestBreakable<T extends Point & { radius: number }>(center: Point, spots: readonly T[]): T | undefined {
  const far = (s: Point) => Math.hypot(s.x - center.x, (s.y - center.y) / VERTICAL_SPEED_RATIO);
  return spots.filter(s => reachesBreakable(center, s)).sort((a, b) => far(a) - far(b))[0];
}

/** 피해: 주인공 최대 피해 × max(최소 배율 3.6, 흡수 단수 배수 × 2.4) × 그 밖의 배율(공명·축복). 1 아래로 내려가지 않는다. */
export function shatterDamage(heroDamageMax: number, scale = 1, absorbScale = 1): number {
  const mult = Math.max(SHATTER.damageScale, absorbScale * SHATTER.tierMult);
  return Math.max(1, Math.round(heroDamageMax * mult * scale));
}

export type ShatterEvent = 'strike' | 'end';

/**
 * 한 번의 파쇄 일격: 모으기 → 내려치기(한 번) → 되돌아오기. 대기 시간은 내려친 순간부터 센다.
 * 모으는 중에 끊기면(맞음) 대기 시간 없이 바로 다시 쓸 수 있다.
 */
export class ShatterSwing {
  private startedAt = -Infinity;
  private struck = false;
  private dirValue: Point = { x: 1, y: 0 };
  private chargeMs: number = SHATTER.chargeMs;
  private quickCancel = false;
  /** 다시 쓸 수 있는 시각 */
  readyAt = 0;
  active = false;

  get dir(): Point { return this.dirValue; }

  /** 정밀 패링 직후 캔슬 파쇄(빠른 차지)로 나갔는지 */
  get isQuickCancel(): boolean { return this.quickCancel; }

  /** 이번 파쇄 일격의 모으기 시간(ms) */
  get activeChargeMs(): number { return this.chargeMs; }

  /** 모으는 중인가 (아직 내려치지 않았다) */
  get charging(): boolean { return this.active && !this.struck; }

  /** 내려친 뒤 후딜 후반부인지 (회피·막기 캔슬 허용 구간) */
  canCancel(time: number): boolean {
    return this.active && this.struck && time - this.startedAt >= this.chargeMs + SHATTER.recoverMs * 0.5;
  }

  ready(time: number): boolean { return !this.active && time >= this.readyAt; }

  /** 모으기를 시작한다. quickCancel=true(정밀 패링 직후)면 차지 시간이 40% 줄어든다. 쓸 수 없으면 false. */
  start(time: number, dir: Point, quickCancel = false): boolean {
    if (!this.ready(time)) return false;
    const length = Math.hypot(dir.x, dir.y) || 1;
    this.dirValue = { x: dir.x / length, y: dir.y / length };
    this.quickCancel = quickCancel;
    this.chargeMs = quickCancel ? Math.round(SHATTER.chargeMs * SHATTER.cancelChargeScale) : SHATTER.chargeMs;
    this.startedAt = time;
    this.struck = false;
    this.active = true;
    return true;
  }

  /** 모으기를 시작한 뒤 지난 시간 */
  elapsed(time: number): number {
    return this.active ? time - this.startedAt : 0;
  }

  /** 모은 정도 0..1 (모으는 그림에 쓴다) */
  progress(time: number): number {
    if (!this.active) return 0;
    return Math.min(1, Math.max(0, (time - this.startedAt) / this.chargeMs));
  }

  /** 이번 프레임에 일어난 일: 내려친 순간 'strike' 한 번, 다 끝나면 'end' 한 번 */
  step(time: number): ShatterEvent | undefined {
    if (!this.active) return undefined;
    const elapsed = time - this.startedAt;
    if (!this.struck && elapsed >= this.chargeMs) {
      this.struck = true;
      this.readyAt = this.startedAt + this.chargeMs + SHATTER.cooldownMs;
      return 'strike';
    }
    if (this.struck && elapsed >= this.chargeMs + SHATTER.recoverMs) {
      this.active = false;
      return 'end';
    }
    return undefined;
  }

  /** 맞거나 쓰러져 끊긴다. 모으던 중이면 대기 없이 다시 쓸 수 있다. */
  cancel(): void {
    this.active = false;
  }

  cooldownLeft(time: number): number {
    return this.active && !this.struck ? 0 : Math.max(0, this.readyAt - time);
  }
}
