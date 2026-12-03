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
