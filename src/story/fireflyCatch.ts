/**
 * 축제 놀이 「반딧불이 잡기」의 규칙 (story/festivalGames.ts). 반딧불이는 켜졌다 꺼졌다 하며 자리를 조금씩 옮기고,
 * 켜져 있을 때 다가간 사람이 손에 담는다. 시온과 시아가 60초 동안 함께 잡는다. Phaser를 쓰지 않는다.
 */
export const FIREFLIES = {
  durationMs: 60000,
  count: 4,
  litMs: [1500, 2300],
  darkMs: [2400, 3800],
  /** 잡힌 반딧불이가 다시 나타나기까지 */
  returnMs: 3200,
  /** 꺼진 동안 옮겨 가는 거리 */
  hop: [70, 170],
  /** 손이 닿는 거리 (바닥에서 세로는 조금 짧다) */
  heroReach: 58, siaReach: 44, verticalScale: 1.5,
  /** 걷는 빠르기(px/s)와, 시아가 하나 잡고 자랑하는 시간 */
  heroSpeed: 215, siaSpeed: 145, siaPauseMs: 2000,
} as const;

export interface Spot { x: number; y: number }
export interface FireflyArea { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number }
export interface Firefly extends Spot { lit: boolean; /** 이때 켜지거나 꺼진다 */ nextAt: number }
export type Catcher = 'hero' | 'sia';

export function inFireflyArea(area: FireflyArea, p: Spot): boolean {
  return ((p.x - area.x) / area.rx) ** 2 + ((p.y - area.y) / area.ry) ** 2 <= 1;
}

const reaches = (from: Spot, fly: Spot, reach: number): boolean =>
  Math.hypot(fly.x - from.x, (fly.y - from.y) * FIREFLIES.verticalScale) <= reach;

export class FireflyRun {
  t = 0;
  readonly caught: Record<Catcher, number> = { hero: 0, sia: 0 };
  readonly flies: Firefly[];
  /** 시아가 지금 쫓는 반딧불이. 없으면 서 있는다. */
  siaTarget?: Firefly;
  private siaRestUntil = 0;
  private readonly area: FireflyArea;
  private readonly canRest: (p: Spot) => boolean;
  private readonly rand: () => number;

  /** canRest: 다가갈 수 있는 자리인지(벽·나무 안에는 앉지 않는다) */
  constructor(area: FireflyArea, canRest: (p: Spot) => boolean, rand: () => number = Math.random) {
    this.area = area;
    this.canRest = canRest;
    this.rand = rand;
    // 처음에는 차례로 켜진다.
    this.flies = Array.from({ length: FIREFLIES.count }, (_, i) => ({ ...this.anywhere(), lit: false, nextAt: 300 + i * 420 }));
  }

  get over(): boolean { return this.t >= FIREFLIES.durationMs; }
  get leftMs(): number { return Math.max(0, FIREFLIES.durationMs - this.t); }
  /** 시온이 시아보다 많이 잡았다. */
  get won(): boolean { return this.caught.hero > this.caught.sia; }

  /** ms만큼 흐른다. 이번에 잡은 것을 돌려준다. */
  step(ms: number, hero: Spot, sia: Spot): { by: Catcher; at: Spot }[] {
    this.t = Math.min(FIREFLIES.durationMs, this.t + ms);
    const got: { by: Catcher; at: Spot }[] = [];
    for (const fly of this.flies) {
      if (this.t >= fly.nextAt) this.blink(fly);
      if (!fly.lit) continue;
      const by = reaches(hero, fly, FIREFLIES.heroReach) ? 'hero'
        : this.t >= this.siaRestUntil && reaches(sia, fly, FIREFLIES.siaReach) ? 'sia' : undefined;
      if (!by) continue;
      this.caught[by]++;
      got.push({ by, at: { x: fly.x, y: fly.y } });
      if (by === 'sia') this.siaRestUntil = this.t + FIREFLIES.siaPauseMs;
      Object.assign(fly, this.anywhere(), { lit: false, nextAt: this.t + FIREFLIES.returnMs });
    }
    this.siaTarget = this.t < this.siaRestUntil ? undefined : this.nearestLit(sia);
    return got;
  }

  private blink(fly: Firefly): void {
    fly.lit = !fly.lit;
    const [min, max] = fly.lit ? FIREFLIES.litMs : FIREFLIES.darkMs;
    fly.nextAt = this.t + min + (max - min) * this.rand();
    if (!fly.lit) Object.assign(fly, this.near(fly));
  }

  private nearestLit(from: Spot): Firefly | undefined {
    let best: Firefly | undefined, distance = Infinity;
    for (const fly of this.flies) {
      const d = Math.hypot(fly.x - from.x, fly.y - from.y);
      if (fly.lit && d < distance) { best = fly; distance = d; }
    }
    return best;
  }

  private near(from: Spot): Spot {
    for (let i = 0; i < 12; i++) {
      const angle = this.rand() * Math.PI * 2, d = FIREFLIES.hop[0] + (FIREFLIES.hop[1] - FIREFLIES.hop[0]) * this.rand();
      const p = { x: from.x + Math.cos(angle) * d, y: from.y + Math.sin(angle) * d * 0.6 };
      if (inFireflyArea(this.area, p) && this.canRest(p)) return p;
    }
    return { x: from.x, y: from.y };
  }

  private anywhere(): Spot {
    for (let i = 0; i < 40; i++) {
      const angle = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand());
      const p = { x: this.area.x + Math.cos(angle) * this.area.rx * r, y: this.area.y + Math.sin(angle) * this.area.ry * r };
      if (this.canRest(p)) return p;
    }
    return { x: this.area.x, y: this.area.y };
  }
}
