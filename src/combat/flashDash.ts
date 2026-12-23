import { VERTICAL_SPEED_RATIO } from '../config.ts';

/**
 * 일섬·발도가 뚫고 지나가는 길의 순수 규칙 (scenes/game/hero/FlashFinisher.ts가 쓴다).
 * 세로는 화면에서 VERTICAL_SPEED_RATIO만큼 눌려 있으므로, 거리는 바닥 평면으로 펴서 잰다.
 */
export interface FlashPoint {
  x: number;
  y: number;
}

/** 관통 돌진 한 번: 시작과 끝 (발 위치) */
export interface FlashPath {
  readonly from: FlashPoint;
  readonly to: FlashPoint;
}

export interface FlashReach {
  /** 겨눈 적이 있을 때 나아가는 거리의 아래·위 한계 */
  readonly min: number;
  readonly max: number;
  /** 겨눈 적을 지나쳐 더 나아가는 거리 */
  readonly past: number;
  /** 겨눈 적이 없을 때의 거리 */
  readonly free: number;
}

/** 이만큼도 못 나아가면 벽에 막힌 것으로 보고 멈춘다 */
const STUCK_PX = 0.5;

/** 벽을 보며 한 걸음 옮긴 자리를 돌려준다 (WalkArea.move) */
export type StepMove = (x: number, y: number, dx: number, dy: number) => FlashPoint;

export function flashDistance(targetDist: number | undefined, reach: FlashReach): number {
  if (targetDist === undefined) return reach.free;
  return Math.max(reach.min, Math.min(reach.max, targetDist + reach.past));
}

/** 벽을 뚫지 않게 steps걸음으로 나눠 나아간 길 */
export function flashPath(from: FlashPoint, direction: FlashPoint, distance: number, steps: number, move: StepMove): FlashPath {
  const dx = (direction.x * distance) / steps;
  const dy = (direction.y * VERTICAL_SPEED_RATIO * distance) / steps;
  let x = from.x, y = from.y;
  for (let i = 0; i < steps; i++) {
    const next = move(x, y, dx, dy);
    if (Math.hypot(next.x - x, next.y - y) < STUCK_PX) break;
    x = next.x;
    y = next.y;
  }
  return { from: { x: from.x, y: from.y }, to: { x, y } };
}

/** 지나간 길에서 at까지의 바닥 평면 거리 */
export function distanceToFlash(path: FlashPath, at: FlashPoint): number {
  const { from, to } = path;
  const segX = to.x - from.x, segY = (to.y - from.y) / VERTICAL_SPEED_RATIO;
  const lengthSq = segX * segX + segY * segY;
  const ex = at.x - from.x, ey = (at.y - from.y) / VERTICAL_SPEED_RATIO;
  const t = lengthSq > 1 ? Math.max(0, Math.min(1, (ex * segX + ey * segY) / lengthSq)) : 0;
  const nearX = from.x + segX * t, nearY = from.y + segY * t * VERTICAL_SPEED_RATIO;
  return Math.hypot(at.x - nearX, (at.y - nearY) / VERTICAL_SPEED_RATIO);
}

/** 길 위의 한 점 (ratio 0 시작, 1 끝): 잔상을 남기는 자리 */
export const alongFlash = (path: FlashPath, ratio: number): FlashPoint => ({
  x: path.from.x + (path.to.x - path.from.x) * ratio,
  y: path.from.y + (path.to.y - path.from.y) * ratio,
});
