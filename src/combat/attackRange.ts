import { BLOCK, PLAYER, VERTICAL_SPEED_RATIO } from '../config.ts';
import { attackVector, type Facing } from '../entities/heroFrames.ts';

/**
 * 전투 가이드가 땅 위에 그려 보여 주는 공격·막기 범위 (숫자 대신 그림으로 알려 준다).
 * 그리는 모양은 실제 판정과 맞춘다.
 *  - 공격: 공격 방향의 판정 띠(PLAYER.attackLane) 안에서, 적(슬라임)의 발이 이 거리 안이면 맞는다.
 *    거리는 실제 게임에서 방향·콤보 단계마다 칼이 닿은 가장 먼 거리를 재어 넣었다(tools/gameplay-browser.mjs가 다시 확인한다).
 *    combo는 1·2타가 모두 닿는 거리, finisher는 3타(마무리)가 닿는 거리다. 공격 전진 거리까지 포함한다.
 *  - 막기: 바라보는 방향 기준 BLOCK.guardAngleDeg 부채꼴(combat/parry.ts isAttackInGuardDirection과 같은 화면 각도).
 *    거리 제한은 없으므로 부채꼴은 방향만 보여 준다.
 * 지면 거리 d는 화면에서 가로 d, 세로 d × VERTICAL_SPEED_RATIO로 그려진다.
 * 이 파일은 Phaser를 쓰지 않아 tools/attack-range.test.mjs가 직접 불러 검사한다.
 */

export type ReachKind = 'side' | 'down-diagonal' | 'down' | 'up-diagonal' | 'up';

export const ATTACK_REACH: Record<ReachKind, { combo: number; finisher: number }> = {
  side: { combo: 160, finisher: 250 },
  'down-diagonal': { combo: 140, finisher: 220 },
  down: { combo: 140, finisher: 220 },
  'up-diagonal': { combo: 170, finisher: 220 },
  up: { combo: 150, finisher: 280 },
};

export function reachKind(facing: Facing): ReachKind {
  if (facing === 'left' || facing === 'right') return 'side';
  if (facing === 'down' || facing === 'up') return facing;
  return facing.startsWith('down') ? 'down-diagonal' : 'up-diagonal';
}

export function attackReach(facing: Facing): { combo: number; finisher: number } {
  return ATTACK_REACH[reachKind(facing)];
}

export interface Point { x: number; y: number }

/** 지면 방향의 단위 벡터 (화면 방향 attackVector의 세로를 지면 거리로 되돌린 것) */
function groundDirection(facing: Facing): Point {
  const v = attackVector(facing);
  const sx = Math.sign(v.x), sy = Math.sign(v.y), length = Math.hypot(sx, sy) || 1;
  return { x: sx / length, y: sy / length };
}

/**
 * 공격 범위 띠: 발에서 공격 방향으로 from~to(지면 거리)까지, 끝은 둥글다. 발을 원점으로 한 화면 좌표 다각형을 돌려준다.
 * 실제 판정(heroFrames.ts insideAttackLane)처럼 폭 ±halfWidth는 화면에서 공격 방향에 수직으로 잰다.
 */
export function attackLanePolygon(facing: Facing, from: number, to: number,
  halfWidth: number = PLAYER.attackLane, verticalRatio: number = VERTICAL_SPEED_RATIO, capSteps = 8): Point[] {
  const u = groundDirection(facing);
  // 지면 거리 1이 화면에서 차지하는 길이와 화면 방향
  const scale = Math.hypot(u.x, u.y * verticalRatio);
  const d = { x: u.x / scale, y: u.y * verticalRatio / scale }, n = { x: -d.y, y: d.x };
  const screen = (a: number, b: number): Point => ({ x: d.x * a + n.x * b, y: d.y * a + n.y * b });
  const start = from * scale, end = Math.max(start, to * scale - halfWidth);
  const points: Point[] = [screen(start, halfWidth), screen(start, -halfWidth)];
  for (let i = 0; i <= capSteps; i++) {
    const t = -Math.PI / 2 + (Math.PI * i) / capSteps;
    points.push(screen(end + Math.cos(t) * halfWidth, Math.sin(t) * halfWidth));
  }
  return points;
}

/** 막기 부채꼴: 바라보는 방향 ±guardAngleDeg/2. 반지름 radius(지면 거리)인 땅 위의 부채꼴, 발을 원점으로 한 화면 좌표 */
export function guardFanPolygon(facing: Facing, radius: number,
  angleDeg: number = BLOCK.guardAngleDeg, verticalRatio: number = VERTICAL_SPEED_RATIO, steps = 24): Point[] {
  const v = attackVector(facing), center = Math.atan2(v.y, v.x), half = (angleDeg / 2) * Math.PI / 180;
  const points: Point[] = [{ x: 0, y: 0 }];
  for (let i = 0; i <= steps; i++) {
    const t = center - half + (2 * half * i) / steps;
    points.push(groundEllipsePoint(t, radius, verticalRatio));
  }
  return points;
}

/** 화면 각도 t 방향으로 땅 위 타원(가로 radius, 세로 radius × verticalRatio)에 닿는 점. 각도는 그대로 유지된다. */
export function groundEllipsePoint(t: number, radius: number, verticalRatio: number = VERTICAL_SPEED_RATIO): Point {
  const c = Math.cos(t), s = Math.sin(t);
  const rho = 1 / Math.hypot(c / radius, s / (radius * verticalRatio));
  return { x: c * rho, y: s * rho };
}
