import type { Direction8 } from './npcs.ts';
import { insideObstacle, type Obstacle } from './obstacles.ts';

/**
 * 숨어들기 (퀘스트 11 "사라진 청동"에서 처음 쓴다. 나중의 잠입에도 그대로 쓴다).
 *
 * - 지키는 사람(감시자)은 바라보는 쪽으로 부채꼴 시야를 가진다(range, halfAngle).
 * - 상자·자루 같은 가구(바닥 접점, Obstacle)가 시선을 가린다. 시야 그림도 같은 판정으로 잘라 그린다(visionFan):
 *   보이는 부채꼴 안에 들어가면 들키기 시작하고, 가구 뒤에 숨으면 보이지 않는다.
 * - 들킴 게이지(alert)는 보이는 동안 차고(가까울수록 빨리), 안 보이면 천천히 빠진다. 다 차면 붙잡힌다.
 * - 칼을 휘두르거나 구르면 소리가 난다(noiseRadius): 그 안의 감시자는 소리 난 쪽을 잠시 돌아본다.
 * 이 파일은 Phaser를 쓰지 않아 tools/stealth.test.mjs가 직접 불러 검사한다.
 */

export const STEALTH = {
  /** 시야 거리(px, 바닥) */
  range: 420,
  /** 시야 반각(도). 정면에서 좌우로 이만큼 본다. */
  halfAngleDeg: 30,
  /** 바로 앞(거리 0)에서 게이지가 다 차는 시간(ms) */
  fillNearMs: 380,
  /** 시야 끝에서 게이지가 다 차는 시간(ms) */
  fillFarMs: 1500,
  /** 안 보일 때 다 찬 게이지가 비는 시간(ms) */
  drainMs: 2200,
  /** 이만큼 차면 감시자 머리 위에 "?"가 뜨고 시야가 노랗게 바뀐다 */
  suspectAt: 0.05,
  /** 칼질·구르기 소리가 들리는 거리 */
  noiseRadius: 300,
  /** 소리 난 쪽을 돌아보는 시간(ms) */
  investigateMs: 2200,
  /** 가구가 시선을 가리는 크기 배율(바닥 접점보다 조금 크게: 쌓인 상자는 위로도 높다) */
  coverScale: 1.15,
  /** 시야 그림의 광선 수 */
  rays: 28,
} as const;

export interface Watcher {
  x: number;
  y: number;
  /** 바라보는 방향 (단위 벡터일 필요는 없다) */
  facing: { x: number; y: number };
}

const DIRS: Record<Direction8, { x: number; y: number }> = {
  right: { x: 1, y: 0 }, 'down-right': { x: Math.SQRT1_2, y: Math.SQRT1_2 }, down: { x: 0, y: 1 },
  'down-left': { x: -Math.SQRT1_2, y: Math.SQRT1_2 }, left: { x: -1, y: 0 }, 'up-left': { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
  up: { x: 0, y: -1 }, 'up-right': { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
};

/** 8방향을 바닥의 단위 벡터로 */
export function facingOf(direction: Direction8): { x: number; y: number } {
  return DIRS[direction];
}

/** 시선을 가리는 가구: 바닥 접점을 coverScale만큼 키운다. */
export function coverOf(obstacles: readonly Obstacle[], scale: number = STEALTH.coverScale): Obstacle[] {
  return obstacles.map(o => ({ ...o, rx: o.rx * scale, ry: o.ry * scale }));
}

/** (ax, ay)에서 (bx, by)로 가는 선이 처음 가구에 닿는 비율(0~1). 닿지 않으면 1. 시작점이 가구 안이면 그 가구는 무시한다. */
export function sightReach(ax: number, ay: number, bx: number, by: number, blockers: readonly Obstacle[], step = 8): number {
  const length = Math.hypot(bx - ax, by - ay);
  if (length === 0) return 1;
  const active = blockers.filter(o => !insideObstacle(o, ax, ay));
  const steps = Math.max(1, Math.ceil(length / step));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (active.some(o => insideObstacle(o, x, y))) return (i - 1) / steps;
  }
  return 1;
}

/** 감시자가 (x, y)를 보는지: 시야 거리와 각도 안이고, 가구에 가리지 않았다. 보이면 거리, 아니면 undefined. */
export function seenDistance(watcher: Watcher, x: number, y: number, blockers: readonly Obstacle[],
  range: number = STEALTH.range, halfAngleDeg: number = STEALTH.halfAngleDeg): number | undefined {
  const dx = x - watcher.x, dy = y - watcher.y;
  const distance = Math.hypot(dx, dy);
  if (distance > range) return undefined;
  if (distance > 1) {
    const f = Math.hypot(watcher.facing.x, watcher.facing.y) || 1;
    const cos = (dx * watcher.facing.x + dy * watcher.facing.y) / (distance * f);
    if (cos < Math.cos(halfAngleDeg * Math.PI / 180)) return undefined;
  }
  return sightReach(watcher.x, watcher.y, x, y, blockers) >= 1 ? distance : undefined;
}

/**
 * 시야 그림: 감시자 자리에서 부채꼴로 rays개 광선을 쏘아 가구에 닿는 곳에서 자른 다각형.
 * [감시자, 광선 끝 …] 순서의 점들이다.
 */
export function visionFan(watcher: Watcher, blockers: readonly Obstacle[], rays: number = STEALTH.rays,
  range: number = STEALTH.range, halfAngleDeg: number = STEALTH.halfAngleDeg): Array<{ x: number; y: number }> {
  const base = Math.atan2(watcher.facing.y, watcher.facing.x);
  const half = halfAngleDeg * Math.PI / 180;
  const points = [{ x: watcher.x, y: watcher.y }];
  for (let i = 0; i <= rays; i++) {
    const a = base - half + (2 * half * i) / rays;
    const ex = watcher.x + Math.cos(a) * range, ey = watcher.y + Math.sin(a) * range;
    const t = sightReach(watcher.x, watcher.y, ex, ey, blockers);
    points.push({ x: watcher.x + (ex - watcher.x) * t, y: watcher.y + (ey - watcher.y) * t });
  }
  return points;
}

/**
 * 들킴 게이지를 dtMs만큼 진행한다. distance는 보이는 감시자 중 가장 가까운 거리(안 보이면 undefined).
 * 가까울수록 빨리 차고, 안 보이면 천천히 빠진다. 0~1 사이 값을 돌려준다.
 */
export function stepAlert(alert: number, distance: number | undefined, dtMs: number, range: number = STEALTH.range): number {
  if (distance === undefined) return Math.max(0, alert - dtMs / STEALTH.drainMs);
  const near = Math.min(1, Math.max(0, distance / range));
  const fillMs = STEALTH.fillNearMs + (STEALTH.fillFarMs - STEALTH.fillNearMs) * near;
  return Math.min(1, alert + dtMs / fillMs);
}

export type AlertLevel = 'calm' | 'suspect' | 'caught';

export function alertLevel(alert: number): AlertLevel {
  return alert >= 1 ? 'caught' : alert >= STEALTH.suspectAt ? 'suspect' : 'calm';
}

/** 소리가 들리는 감시자인지 */
export function hearsNoise(watcher: { x: number; y: number }, x: number, y: number, radius: number = STEALTH.noiseRadius): boolean {
  return Math.hypot(x - watcher.x, y - watcher.y) <= radius;
}

/**
 * 제자리에서 고개를 돌려 가며 지키는 감시자: turns를 차례로 돌며 각 방향을 ms 동안 본다(끝나면 처음부터).
 * 걷지 않으므로 숨어들 길을 시간으로 읽을 수 있다.
 */
export interface Sentry {
  id: string;
  x: number;
  y: number;
  turns: ReadonlyArray<{ facing: Direction8; ms: number }>;
}

/** 감시자가 t(ms, 0부터)에 보는 방향 */
export function sentryFacing(sentry: Sentry, t: number): Direction8 {
  const cycle = sentry.turns.reduce((sum, turn) => sum + turn.ms, 0);
  let left = ((t % cycle) + cycle) % cycle;
  for (const turn of sentry.turns) {
    if (left < turn.ms) return turn.facing;
    left -= turn.ms;
  }
  return sentry.turns[0].facing;
}

/** (x, y)를 보는 감시자 중 가장 가까운 거리 (t 시점). 아무도 못 보면 undefined. */
export function nearestSeen(sentries: readonly Sentry[], t: number, x: number, y: number, blockers: readonly Obstacle[]): number | undefined {
  let best: number | undefined;
  for (const s of sentries) {
    const d = seenDistance({ x: s.x, y: s.y, facing: facingOf(sentryFacing(s, t)) }, x, y, blockers);
    if (d !== undefined && (best === undefined || d < best)) best = d;
  }
  return best;
}

/**
 * 감시자가 서거나 걷는 방식. 화면(world/StealthStage.ts)은 이것만 알고 그린다:
 * 제자리에서 고개를 돌리는 사람(standingPost)과, 길을 따라 걷다가 가끔 뒤를 돌아보는 사람(Sneaker).
 */
export interface StealthPost {
  readonly x: number;
  readonly y: number;
  /** 지금 바라보는 쪽 (화면이 시작한 뒤 t ms) */
  facing(t: number): { x: number; y: number };
  /** 곧 돌아보려고 멈칫한 참인지 (머리 위에 ?를 띄워 미리 알린다) */
  readonly warning?: boolean;
  /** 이번 프레임에 걷고 있는지 (걷는 그림) */
  readonly walking?: boolean;
  /** 보이는 거리 (없으면 STEALTH.range) */
  readonly range?: number;
  /** 한 프레임 걷는다. hero는 뒤쫓는 사람의 자리 */
  step?(dtMs: number, hero: { x: number; y: number }): void;
}

export function standingPost(sentry: Sentry): StealthPost {
  return { x: sentry.x, y: sentry.y, facing: t => facingOf(sentryFacing(sentry, t)) };
}

/** 걷는 길의 한 점. looks가 있으면 거기서 멈칫한 뒤 그 쪽들을 차례로 돌아본다. */
export interface SneakPoint {
  readonly x: number;
  readonly y: number;
  readonly looks?: readonly Direction8[];
}

export const SNEAKER = {
  /** 걷는 빠르기(px/s) */
  speed: 150,
  /** 돌아보기 전에 멈칫하는 시간(ms): 이 사이에 숨거나 물러난다 */
  warnMs: 700,
  /** 한 쪽을 돌아보는 시간(ms) */
  lookMs: 1300,
  /** 뒤쫓는 사람이 이보다 멀어지면 멈춰 숨을 고른다: 놓쳐서 다시 하는 일은 없다 */
  waitBeyond: 820,
} as const;

/**
 * 뒤쫓기의 상대: 길을 따라 걷다가 정해진 곳에서 멈칫하고 뒤를 돌아본다.
 * 언제 돌아보는지는 자리로 정해져 있어 몇 번 하면 외울 수 있고, 돌아보기 전에는 늘 멈칫한다.
 */
export class Sneaker implements StealthPost {
  x: number;
  y: number;
  readonly range?: number;
  private readonly path: readonly SneakPoint[];
  private next = 1;
  private heading: { x: number; y: number } = { x: 0, y: 1 };
  /** 지금 점에서 멈춘 뒤 지난 시간(ms). 걷는 중이면 undefined */
  private stopped: number | undefined;
  private moving = false;

  constructor(path: readonly SneakPoint[], range?: number) {
    this.path = path;
    this.range = range;
    this.x = path[0]!.x;
    this.y = path[0]!.y;
    this.aim();
  }

  /** 길 끝에 닿아 다 돌아봤는지 */
  get arrived(): boolean { return this.next >= this.path.length; }
  get walking(): boolean { return this.moving; }
  /** 지금 향하는 점의 차례 */
  get toward(): number { return this.next; }
  get warning(): boolean { return this.stopped !== undefined && this.stopped < SNEAKER.warnMs; }

  facing(): { x: number; y: number } {
    if (this.stopped === undefined || this.warning) return this.heading;
    const looks = this.path[this.next]?.looks ?? [];
    const look = looks[Math.min(looks.length - 1, Math.floor((this.stopped - SNEAKER.warnMs) / SNEAKER.lookMs))];
    return look ? facingOf(look) : this.heading;
  }

  step(dtMs: number, hero: { x: number; y: number }): void {
    this.moving = false;
    const target = this.path[this.next];
    if (!target) return;
    if (this.stopped !== undefined) {
      this.stopped += dtMs;
      if (this.stopped < SNEAKER.warnMs + SNEAKER.lookMs * target.looks!.length) return;
      this.pass();
      return;
    }
    if (Math.hypot(hero.x - this.x, hero.y - this.y) > SNEAKER.waitBeyond) return;
    const dx = target.x - this.x, dy = target.y - this.y, left = Math.hypot(dx, dy);
    const travel = SNEAKER.speed * dtMs / 1000;
    this.moving = true;
    if (left > travel) {
      this.x += dx / left * travel;
      this.y += dy / left * travel;
      return;
    }
    this.x = target.x;
    this.y = target.y;
    if (target.looks?.length) this.stopped = 0;
    else this.pass();
  }

  private pass(): void {
    this.stopped = undefined;
    this.next++;
    this.aim();
  }

  private aim(): void {
    const target = this.path[this.next];
    if (target) this.heading = { x: target.x - this.x, y: target.y - this.y };
  }
}
