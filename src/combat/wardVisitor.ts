import type { Point } from '../world/maps.ts';

/**
 * 「리네아를 깨우지 말 것」 (11장 메인 1 「잠든 병실의 손님」, docs/story-part3.md 제11장). 쓰러뜨리는 싸움이 아니라 다가가는 싸움이다.
 *
 *  - 낯선 이는 때리지 않는다. 꽃잎 벽을 일으켜 병실 오른쪽으로 밀어낼 뿐이다. 벽은 세 줄 가운데 한 줄이 비어 있고, 그리로 지나면 된다.
 *    벽에 닿으면 뒤로 밀려난다. 칼로 베면 제 앞의 줄이 뚫린다.
 *  - 침상 곁까지 가면 큰 꽃바람이 시온을 처음 자리로 돌려보내고 다음 판(ROUNDS)으로 넘어간다. 마지막 판에서 닿으면 끝난다.
 *  - 구석 자리의 아저씨가 코를 고는 동안에는 웬만한 소리가 묻힌다. 코 고는 소리가 멎은 동안(SNORE) 휘두르거나 구르면, 또는 침상
 *    바로 곁에서 휘두르면 리네아가 뒤척인다. stirsToWake번이면 처음부터 다시 한다. 잃는 것은 없다.
 *
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/ward-visitor.test.mjs가 직접 불러 검사한다. 장면과 잇는 것은 encounters/WardVisitor.ts,
 * 그림은 world/stages/wardVisitor.ts.
 */
export const WARD = {
  /** 꽃잎 벽이 가로지르는 바닥: 세 줄의 위아래 끝과, 벽이 서고 사라지는 자리 */
  top: 575, bottom: 838, lanes: 3, wallFrom: 760, wallTo: 1370,
  visitor: { x: 668, y: 612 } as Point,
  /** 밀려나 다시 시작하는 자리 */
  start: { x: 1190, y: 705 } as Point,
  /** 이만큼 다가서면 닿은 것이다 (낯선 이까지의 가로 거리) */
  touch: 132,
  /** 벽에 닿았을 때 밀려나는 거리 */
  push: 190,
  /** 벽의 두께의 절반, 칼이 벽에 닿는 거리 */
  wallHalf: 24, cutReach: 150,
  gatherMs: 620,
  /** 마지막 판의 벽은 이만큼 다가왔을 때 빈 줄을 옮긴다 (한 줄을 옮겨 갈 틈이 남는다) */
  shiftAt: 270,
  /** 발소리를 죽여 걷는다 */
  walkScale: 0.56,
  stirsToWake: 3,
  /** 침상 곁: 이 안에서 휘두르면 소리가 묻히지 않는다 */
  bedside: { rx: 92, up: 120 },
  /** 처음부터 다시 하기 전의 틈, 판과 판 사이의 틈 */
  wakeMs: 1900, gustMs: 1100,
} as const;

/** 코 고는 소리: 고는 동안, 멎기 직전의 머뭇거림, 멎은 동안 */
export const SNORE = { loudMs: 5200, falterMs: 700, hushMs: 2100 } as const;
const SNORE_CYCLE = SNORE.loudMs + SNORE.falterMs + SNORE.hushMs;
export type Snore = 'loud' | 'falter' | 'hush';

export function snoreAt(sinceStart: number): Snore {
  const t = ((sinceStart % SNORE_CYCLE) + SNORE_CYCLE) % SNORE_CYCLE;
  return t < SNORE.loudMs ? 'loud' : t < SNORE.loudMs + SNORE.falterMs ? 'falter' : 'hush';
}

/** 판마다 벽의 빠르기와 간격, 벽마다 비는 줄(0이 위). shift가 있으면 벽이 가까이 와서 빈 줄이 한 번 옮겨 간다. */
export interface WardRound { readonly speed: number; readonly everyMs: number; readonly gaps: readonly number[]; readonly shift?: boolean }
export const ROUNDS: readonly WardRound[] = [
  { speed: 190, everyMs: 2000, gaps: [1, 0, 1, 2] },
  { speed: 230, everyMs: 1650, gaps: [2, 0, 1, 0, 2] },
  { speed: 250, everyMs: 1700, gaps: [0, 1, 2, 1], shift: true },
];

export interface PetalWall {
  x: number;
  gap: number;
  /** 칼이 뚫은 줄 */
  cut: number | undefined;
  readonly round: WardRound;
  shifted: boolean;
  passed: boolean;
}

export type WardPhase = 'play' | 'gust' | 'woke' | 'done';
export type WardEvent = { kind: 'gather'; gap: number } | { kind: 'wall' } | { kind: 'cut'; at: Point } | { kind: 'pushed'; to: Point }
  | { kind: 'stir'; count: number; why: 'hush' | 'bedside' } | { kind: 'gust'; round: number; to: Point } | { kind: 'woke' } | { kind: 'restart' } | { kind: 'done' };

const LANE = (WARD.bottom - WARD.top) / WARD.lanes;
export const laneOf = (y: number): number => Math.max(0, Math.min(WARD.lanes - 1, Math.floor((y - WARD.top) / LANE)));
export const laneCenter = (lane: number): number => WARD.top + (lane + 0.5) * LANE;

/** 이 침상들 곁에서는 칼을 휘두르지 않는다 (발치의 바닥 기준) */
export function besideBed(at: Point, beds: readonly Point[]): boolean {
  return beds.some(bed => Math.abs(at.x - bed.x) <= WARD.bedside.rx && at.y - bed.y <= WARD.bedside.up);
}

export interface WardHero extends Point {
  /** 이번 틱에 칼을 휘두르기 시작했는지, 구르기 시작했는지 */
  readonly swung: boolean;
  readonly rolled: boolean;
}

export class WardVisitorRun {
  phase: WardPhase = 'play';
  round = 0;
  stirs = 0;
  readonly walls: PetalWall[] = [];
  /** 막 피어나는 벽이 비울 줄과 다 피는 때 */
  gathering?: { readonly gap: number; readonly until: number };
  private readonly beds: readonly Point[];
  private startedAt: number;
  private nextWallAt: number;
  private phaseUntil = 0;
  private count = 0;

  constructor(now: number, beds: readonly Point[]) {
    this.startedAt = now;
    this.nextWallAt = now + 700;
    this.beds = beds;
  }

  snore(now: number): Snore { return snoreAt(now - this.startedAt); }
  /** 침상까지 온 만큼 (0~1). 세 판을 이어서 센다. */
  progress(hero: Point): number {
    const run = WARD.start.x - (WARD.visitor.x + WARD.touch);
    return Math.max(0, Math.min(1, (this.round + Math.max(0, Math.min(1, (WARD.start.x - hero.x) / run))) / ROUNDS.length));
  }

  step(now: number, dt: number, hero: WardHero): WardEvent[] {
    if (this.phase === 'done') return [];
    if (this.phase !== 'play') return now >= this.phaseUntil ? this.resume(now) : [];
    const events: WardEvent[] = [];
    this.listen(now, hero, events);
    if (this.stirs >= WARD.stirsToWake) {
      this.pause('woke', now + WARD.wakeMs);
      return [...events, { kind: 'woke' }];
    }
    this.raise(now, events);
    const pushed = this.sweep(dt, hero, events);
    if (!pushed && hero.x - WARD.visitor.x <= WARD.touch) this.reach(now, events);
    return events;
  }

  /** 소리: 묻히지 않는 소리는 리네아를 뒤척이게 한다 */
  private listen(now: number, hero: WardHero, events: WardEvent[]): void {
    const hush = this.snore(now) === 'hush';
    const bedside = hero.swung && besideBed(hero, this.beds);
    if ((hush && (hero.swung || hero.rolled)) || bedside) {
      this.stirs++;
      events.push({ kind: 'stir', count: this.stirs, why: hush ? 'hush' : 'bedside' });
    }
    if (!hero.swung) return;
    const wall = this.walls.find(w => !w.passed && w.cut === undefined && hero.x - w.x >= -WARD.wallHalf && hero.x - w.x <= WARD.cutReach);
    if (!wall || laneOf(hero.y) === wall.gap) return;
    wall.cut = laneOf(hero.y);
    events.push({ kind: 'cut', at: { x: wall.x, y: laneCenter(wall.cut) } });
  }

  private raise(now: number, events: WardEvent[]): void {
    const round = ROUNDS[this.round]!;
    if (!this.gathering && now >= this.nextWallAt) {
      const gap = round.gaps[this.count++ % round.gaps.length]!;
      this.gathering = { gap, until: now + WARD.gatherMs };
      events.push({ kind: 'gather', gap });
    }
    if (!this.gathering || now < this.gathering.until) return;
    this.walls.push({ x: WARD.wallFrom, gap: this.gathering.gap, cut: undefined, round, shifted: false, passed: false });
    this.gathering = undefined;
    this.nextWallAt = now + round.everyMs - WARD.gatherMs;
    events.push({ kind: 'wall' });
  }

  private sweep(dt: number, hero: Point, events: WardEvent[]): boolean {
    let pushed = false;
    for (const wall of this.walls) {
      const from = wall.x;
      wall.x += wall.round.speed * dt;
      if (wall.round.shift && !wall.shifted && hero.x - wall.x <= WARD.shiftAt) {
        // 코앞에서 피어난 벽은 옮길 틈이 없으니 그대로 온다
        wall.shifted = true;
        if (hero.x - wall.x > WARD.shiftAt - 30) wall.gap = wall.gap === 1 ? 2 : 1;
      }
      if (wall.passed || hero.x < from - WARD.wallHalf) { wall.passed ||= hero.x < from - WARD.wallHalf; continue; }
      if (hero.x > wall.x + WARD.wallHalf) continue;
      const lane = laneOf(hero.y);
      if (lane === wall.gap || lane === wall.cut) continue;
      wall.passed = pushed = true;
      events.push({ kind: 'pushed', to: { x: Math.min(WARD.start.x, hero.x + WARD.push), y: hero.y } });
    }
    for (let i = this.walls.length - 1; i >= 0; i--) if (this.walls[i]!.x >= WARD.wallTo) this.walls.splice(i, 1);
    return pushed;
  }

  private reach(now: number, events: WardEvent[]): void {
    if (this.round === ROUNDS.length - 1) {
      this.pause('done', Infinity);
      events.push({ kind: 'done' });
      return;
    }
    this.round++;
    this.count = 0;
    this.pause('gust', now + WARD.gustMs);
    events.push({ kind: 'gust', round: this.round, to: { ...WARD.start } });
  }

  private pause(phase: WardPhase, until: number): void {
    this.phase = phase;
    this.phaseUntil = until;
    this.walls.length = 0;
    this.gathering = undefined;
  }

  /** 깨어난 뒤 대화가 끝나면 기다리지 않고 바로 첫 판으로 돌린다 */
  restartNow(now: number): void {
    this.phase = 'play';
    this.phaseUntil = 0;
    this.walls.length = 0;
    this.gathering = undefined;
    this.round = this.stirs = this.count = 0;
    this.startedAt = now;
    this.nextWallAt = now + 300;
  }

  private resume(now: number): WardEvent[] {
    const woke = this.phase === 'woke';
    this.phase = 'play';
    this.nextWallAt = now + 300;
    if (!woke) return [];
    this.round = this.stirs = this.count = 0;
    this.startedAt = now;
    return [{ kind: 'restart' }];
  }
}
