import type { Point } from '../world/maps.ts';

/**
 * 6장 「바람 쐬는 날」의 손수레 밀기 규칙 (화면은 world/CartRideStage.ts).
 * 누르고 있으면 밀고 떼면 늦춰진다. 고른 길에서는 마음껏 밀어도 되지만, 자갈 구간에서 빠르면 흔들림이 차오르고
 * 가득 차면 수레가 덜컹한다(잠깐 멈추고 센다). 실패는 없다. 정해진 자리에서는 사람들이 말을 걸어 잠시 멈춘다.
 * 길은 거리(px) 하나로 다루고, 시간은 놀이가 받은 걸음(ms)으로 간다. Phaser를 쓰지 않는다(tools/linea-outing.test.mjs).
 */
export const CART = {
  maxSpeed: 170,
  /** 자갈 구간에서 이보다 빠르면 흔들림이 찬다 */
  safeSpeed: 84,
  accel: 105,
  brake: 190,
  /** 가장 빠를 때 1초에 차는 흔들림 (1이면 덜컹) */
  shakePerSec: 1.25,
  calmPerSec: 0.75,
  joltMs: 900,
  greetMs: 3000,
  /** 다 와 가면 저절로 늦춘다 */
  arriveSlow: 110,
} as const;

/** 규칙은 이 시간 단위로 끊어 셈한다: 화면이 끊겨도 같은 손이면 결과가 같다. */
const TICK_MS = 10;

export interface CartRoad {
  readonly path: readonly Point[];
  /** 자갈이 깔린 구간 [처음, 끝] (길을 따라 잰 거리) */
  readonly rough: readonly (readonly [number, number])[];
  /** 사람들이 말을 거는 자리 (길을 따라 잰 거리, 앞에서부터) */
  readonly stops: readonly number[];
}

export interface CartPose extends Point { readonly dx: number; readonly dy: number }

export function roadLength(path: readonly Point[]): number {
  return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y), 0);
}

/** 길을 따라 `at`만큼 온 자리와 나아가는 방향 */
export function poseOnRoad(path: readonly Point[], at: number): CartPose {
  let left = Math.max(0, at);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length || i === path.length - 1) {
      const k = Math.min(1, left / length);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length };
    }
    left -= length;
  }
  return { ...path[0]!, dx: 1, dy: 0 };
}

export type CartEvent = { readonly kind: 'jolt' } | { readonly kind: 'greet'; readonly stop: number } | { readonly kind: 'arrive' };

export class CartRun {
  readonly length: number;
  at = 0;
  speed = 0;
  /** 0(잔잔함)~1(덜컹) */
  shake = 0;
  jolts = 0;
  private stalled = 0;
  private greeting = 0;
  private nextStop = 0;
  private rest = 0;

  private readonly road: CartRoad;

  constructor(road: CartRoad) {
    this.road = road;
    this.length = roadLength(road.path);
  }

  get arrived(): boolean { return this.at >= this.length; }
  get onRough(): boolean { return this.road.rough.some(([from, to]) => this.at >= from && this.at <= to); }
  /** 덜컹해서 멈춰 있다 */
  get jolting(): boolean { return this.stalled > 0; }
  /** 지금 말을 거는 사람의 차례. 없으면 undefined */
  get greetingStop(): number | undefined { return this.greeting > 0 ? this.nextStop - 1 : undefined; }
  get pose(): CartPose { return poseOnRoad(this.road.path, this.at); }

  step(ms: number, push: boolean): CartEvent[] {
    const events: CartEvent[] = [];
    this.rest += ms;
    while (this.rest >= TICK_MS && !this.arrived) {
      this.rest -= TICK_MS;
      const event = this.tick(TICK_MS / 1000, push);
      if (event) events.push(event);
    }
    return events;
  }

  private tick(dt: number, push: boolean): CartEvent | undefined {
    const ms = dt * 1000;
    if (this.greeting > 0) { this.greeting = Math.max(0, this.greeting - ms); return undefined; }
    if (this.stalled > 0) { this.stalled = Math.max(0, this.stalled - ms); return undefined; }
    const nearEnd = this.length - this.at < CART.arriveSlow;
    const top = nearEnd ? CART.safeSpeed : CART.maxSpeed;
    const target = push ? top : 0;
    this.speed += this.speed < target ? Math.min(CART.accel * dt, target - this.speed) : -Math.min(CART.brake * dt, this.speed - target);
    this.at = Math.min(this.length, this.at + this.speed * dt);
    const over = this.onRough ? Math.max(0, this.speed - CART.safeSpeed) / (CART.maxSpeed - CART.safeSpeed) : 0;
    this.shake = over > 0 ? this.shake + over * CART.shakePerSec * dt : Math.max(0, this.shake - CART.calmPerSec * dt);
    if (this.arrived) return { kind: 'arrive' };
    if (this.shake >= 1) {
      this.shake = 0;
      this.speed = 0;
      this.stalled = CART.joltMs;
      this.jolts++;
      return { kind: 'jolt' };
    }
    const stop = this.road.stops[this.nextStop];
    if (stop === undefined || this.at < stop) return undefined;
    this.greeting = CART.greetMs;
    this.speed = 0;
    this.shake = 0;
    return { kind: 'greet', stop: this.nextStop++ };
  }
}
