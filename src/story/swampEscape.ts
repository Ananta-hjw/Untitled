import type { Point } from '../world/maps.ts';

/**
 * 2장 퀘스트 12 「종의 혀」 단계 4: 종의 추를 메고 갈대밭 늪을 빠져나간다 (docs/story-chapter2.md).
 * 싸우는 자리가 아니라 도망치는 자리다. 쇠 냄새를 쫓는 진흙 아가리는 베이지 않는다.
 *
 *  - 추를 메면 걸음이 무겁다(carryScale). 깊은 진흙(DEEP_MUD)에 들어가면 훨씬 더 느려지므로 사이로 난 길을 따라 돈다.
 *  - 아가리는 진흙 밑을 헤엄쳐 와(swim) 주인공이 가려는 쪽에 물결을 띄우고(mark) 튀어 오른다(rise). 물결 밖으로
 *    벗어나거나 굴러서 피한다. 늪 서쪽(doubleWestOf)부터는 한 번 더 이어 솟구친다.
 *  - 단단한 풀더미(FIRM_GROUND) 위에서는 물리지 않지만, 오래 서 있으면 가라앉는다.
 *  - catches번 물리면 추를 놓친다: 추가 있던 자리에서 다시 한다 (쓰러지지 않는다).
 *  - 마른 땅(dryX보다 서쪽)에 닿으면 빠져나간 것이다.
 *
 * 게임 시계(ms)로만 움직이고 Phaser를 쓰지 않는다. tools/swamp-escape.test.mjs가 검사한다.
 */
export const SWAMP_ESCAPE = {
  /** 이만큼 다가가면 추를 다시 멘다 */
  pickupRadius: 110,
  carryScale: 0.74,
  deepScale: 0.45,
  catches: 3,
  dryX: 560,
  /** 추를 멘 뒤 아가리가 움직이기 시작할 때까지 */
  graceMs: 1300,
  firm: { holdMs: 2200, sunkMs: 4500 },
  maw: {
    /** 헤엄치는 빠르기(px/초). 멀리 떨어지면 farSwim으로 따라붙는다 */
    swim: 300, farSwim: 520, farDistance: 420,
    /** 이만큼 다가오거나 이만큼 헤엄치면 물결을 띄운다 */
    arrive: 150, maxSwimMs: 1700,
    /** 지금 걸음으로 이만큼 뒤에 있을 자리를 노린다 */
    leadMs: 420,
    telegraphMs: 780, secondTelegraphMs: 560,
    rx: 128, ry: 72,
    riseMs: 620, restMs: 520,
  },
  doubleWestOf: 1200,
  hit: { damage: 26, push: 1.5, slowScale: 0.6, slowMs: 700 },
} as const;

/** 다시 할 때 서는 자리 (추에서 한 걸음 떨어진 동쪽) */
export const ESCAPE_RETRY: Point = { x: 1910, y: 920 };

export interface MudPatch extends Point { readonly rx: number; readonly ry: number }

const inside = (p: MudPatch, at: Point): boolean => ((at.x - p.x) / p.rx) ** 2 + ((at.y - p.y) / p.ry) ** 2 <= 1;

/** 세로로 이어진 깊은 진흙 띠 */
const band = (x: number, from: number, to: number): MudPatch[] => {
  const count = Math.max(2, Math.round((to - from) / 72) + 1);
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % 2 === 0 ? -12 : 12), y: from + (to - from) * i / (count - 1), rx: 116, ry: 62,
  }));
};

/** 깊은 진흙: 동쪽 띠는 아래로, 서쪽 띠는 위로 돌아가야 한다 */
export const DEEP_MUD: readonly MudPatch[] = [...band(1480, 480, 1060), ...band(1120, 790, 1330)];
/** 단단한 풀더미 */
export const FIRM_GROUND: readonly MudPatch[] = [
  { x: 1690, y: 1090, rx: 84, ry: 44 }, { x: 1300, y: 1010, rx: 84, ry: 44 },
  { x: 1190, y: 610, rx: 84, ry: 44 }, { x: 860, y: 640, rx: 84, ry: 44 },
];

export type MawPhase = 'lurk' | 'swim' | 'mark' | 'rise' | 'rest';

export type EscapeEvent =
  /** 물결이 번진다 (second: 이어 솟구치는 두 번째) */
  | { kind: 'mark'; second: boolean }
  /** 튀어 올랐다 (at: 자리, inside: 주인공이 그 안에 있다) */
  | { kind: 'burst'; at: Point; inside: boolean }
  /** 딛고 있던 풀더미가 가라앉았다 */
  | { kind: 'sunk' }
  | { kind: 'escaped' };

/** 추를 멘 때부터 마른 땅에 닿거나 추를 놓칠 때까지의 한 판 */
export class SwampEscapeRun {
  phase: MawPhase = 'lurk';
  readonly maw: { x: number; y: number };
  caught = 0;
  over = false;
  private since: number;
  private telegraphMs: number = SWAMP_ESCAPE.maw.telegraphMs;
  private second = false;
  private last?: Point;
  private readonly velocity = { x: 0, y: 0 };
  /** 풀더미마다 눌린 시간과 가라앉은 때 */
  private readonly ground = FIRM_GROUND.map(() => ({ load: 0, sunkAt: undefined as number | undefined }));

  constructor(now: number, from: Point) {
    this.since = now;
    this.maw = { x: from.x, y: from.y };
  }

  /** 한 걸음. hero는 이번 프레임에 움직인 뒤의 발 위치, dt는 초 */
  step(now: number, dt: number, hero: Point): EscapeEvent[] {
    const events: EscapeEvent[] = [];
    if (this.over) return events;
    this.track(hero, dt);
    if (hero.x <= SWAMP_ESCAPE.dryX) {
      this.over = true;
      return [{ kind: 'escaped' }];
    }
    if (this.settle(now, dt, hero)) events.push({ kind: 'sunk' });
    const M = SWAMP_ESCAPE.maw, elapsed = now - this.since;
    switch (this.phase) {
      case 'lurk':
        if (elapsed >= SWAMP_ESCAPE.graceMs) this.enter('swim', now);
        break;
      case 'swim':
        this.swim(dt, hero, now);
        if (!this.safe(hero) && (elapsed >= M.maxSwimMs || Math.hypot(hero.x - this.maw.x, hero.y - this.maw.y) <= M.arrive)) {
          this.mark(now, hero, false);
          events.push({ kind: 'mark', second: false });
        }
        break;
      case 'mark':
        if (elapsed >= this.telegraphMs) {
          this.enter('rise', now);
          events.push({ kind: 'burst', at: { ...this.maw }, inside: !this.safe(hero) && inside({ ...this.maw, rx: M.rx, ry: M.ry }, hero) });
        }
        break;
      case 'rise':
        if (elapsed < M.riseMs) break;
        if (!this.second && hero.x < SWAMP_ESCAPE.doubleWestOf && !this.safe(hero)) {
          this.mark(now, hero, true);
          events.push({ kind: 'mark', second: true });
        } else this.enter('rest', now);
        break;
      case 'rest':
        if (elapsed >= M.restMs) this.enter('swim', now);
        break;
    }
    return events;
  }

  /** 물렸다. 추를 놓쳤으면 true */
  bite(): boolean {
    this.caught++;
    this.over ||= this.caught >= SWAMP_ESCAPE.catches;
    return this.over;
  }

  /** 지금 걸음에 곱할 배율 */
  walkScale(hero: Point): number {
    return SWAMP_ESCAPE.carryScale * (DEEP_MUD.some(p => inside(p, hero)) ? SWAMP_ESCAPE.deepScale : 1);
  }

  /** 가라앉지 않은 풀더미 위인지 */
  safe(hero: Point): boolean {
    return FIRM_GROUND.some((p, i) => this.ground[i]!.sunkAt === undefined && inside(p, hero));
  }

  /** 풀더미가 눌린 정도 (0~1, 1이면 가라앉았다) */
  load(i: number): number {
    const g = this.ground[i]!;
    return g.sunkAt === undefined ? g.load / SWAMP_ESCAPE.firm.holdMs : 1;
  }

  /** 지금 모습이 흐른 정도 (0~1) */
  progress(now: number): number {
    const M = SWAMP_ESCAPE.maw;
    const span = this.phase === 'mark' ? this.telegraphMs : this.phase === 'rise' ? M.riseMs : this.phase === 'rest' ? M.restMs : 0;
    return span ? Math.min(1, (now - this.since) / span) : 0;
  }

  private enter(phase: MawPhase, now: number): void {
    this.phase = phase;
    this.since = now;
  }

  private mark(now: number, hero: Point, second: boolean): void {
    const M = SWAMP_ESCAPE.maw;
    this.second = second;
    this.telegraphMs = second ? M.secondTelegraphMs : M.telegraphMs;
    this.maw.x = hero.x + this.velocity.x * M.leadMs / 1000;
    this.maw.y = hero.y + this.velocity.y * M.leadMs / 1000;
    this.enter('mark', now);
  }

  /** 걷는 빠르기 (구르기나 밀려남이 겨눔을 멀리 던지지 않게 걸음 빠르기로 자른다) */
  private track(hero: Point, dt: number): void {
    if (this.last && dt > 0) {
      const vx = (hero.x - this.last.x) / dt, vy = (hero.y - this.last.y) / dt;
      const cut = Math.min(1, 240 / (Math.hypot(vx, vy) || 1));
      const k = 1 - Math.exp(-dt / 0.12);
      this.velocity.x += (vx * cut - this.velocity.x) * k;
      this.velocity.y += (vy * cut - this.velocity.y) * k;
    }
    this.last = { x: hero.x, y: hero.y };
  }

  /** 진흙 밑을 헤엄친다. 풀더미 위의 주인공은 둘레를 맴돌며 기다린다. */
  private swim(dt: number, hero: Point, now: number): void {
    const M = SWAMP_ESCAPE.maw;
    const waiting = this.safe(hero);
    const target = waiting ? { x: hero.x + Math.cos(now / 520) * 150, y: hero.y + Math.sin(now / 520) * 84 } : hero;
    const dx = target.x - this.maw.x, dy = target.y - this.maw.y, distance = Math.hypot(dx, dy);
    if (distance < 1) return;
    const reach = Math.min(distance, (distance > M.farDistance ? M.farSwim : M.swim) * dt);
    this.maw.x += dx / distance * reach;
    this.maw.y += dy / distance * reach;
  }

  /** 풀더미의 눌림. 이번에 딛던 것이 가라앉았으면 true */
  private settle(now: number, dt: number, hero: Point): boolean {
    let sank = false;
    this.ground.forEach((g, i) => {
      if (g.sunkAt !== undefined) {
        if (now - g.sunkAt >= SWAMP_ESCAPE.firm.sunkMs) { g.sunkAt = undefined; g.load = 0; }
        return;
      }
      const pressed = inside(FIRM_GROUND[i]!, hero);
      g.load = Math.max(0, g.load + (pressed ? dt : -dt) * 1000);
      if (g.load >= SWAMP_ESCAPE.firm.holdMs) { g.sunkAt = now; sank = true; }
    });
    return sank;
  }
}
