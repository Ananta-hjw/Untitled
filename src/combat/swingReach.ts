import { PLAYER, VERTICAL_SPEED_RATIO } from '../config.ts';
import { insideAttackLane, insideMeleeArc, insideSpinCleave, SPIN_CLEAVE, type AttackFacing } from '../entities/heroFrames.ts';
import { bladeHitsEllipse, type BladeSweep } from './blade.ts';

/**
 * 칼질 한 순간이 적의 몸에 닿는지 (순수). 화면에 보이는 칼날이 지나간 자리와, 앞쪽 부채꼴(1·2타·반격)이나
 * 둥근 회전 베기(3타) 가운데 하나라도 닿으면 맞는다.
 */
interface Point {
  x: number;
  y: number;
}

/** 옆으로 휘두를 때의 앞쪽 거리(1·2·3타, 궤적 끝선 172/182/198px와 1:1 일치). 위·아래·대각선은 PLAYER.frontReach에 여유를 더한다. */
const SIDE_REACH = [168, 178, 194];
const FRONT_MARGIN = [16, 16, 16];
/** 칼질이 닿는 폭에 더하는 여유 */
const LANE_MARGIN = [24, 32, 24];

export interface Swing {
  readonly stage: number;
  readonly counter: boolean;
  readonly facing: AttackFacing;
  readonly direction: Point;
  /** 담은 힘과 대시 공격이 늘린 칼끝 거리의 배율 */
  readonly reach: number;
  readonly sweep: BladeSweep;
}

/** 적의 몸: 발 위치와 화면에 보이는 크기 */
export interface SwingBody {
  readonly x: number;
  readonly y: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly width: number;
  readonly height: number;
}

/** 맞은 직후 몸이 납작해져도(hitSquash) 가로 베기가 머리 위로 빗나가지 않게, 키는 원래 신장 밑으로 줄지 않는다. */
export function standingBody(feet: Point, shown: { centerX: number; centerY: number; width: number; height: number }, tall: number): SwingBody {
  const height = Math.max(shown.height, tall);
  return { x: feet.x, y: feet.y, centerX: shown.centerX, width: shown.width, height, centerY: Math.min(shown.centerY, feet.y - height * 0.5) };
}

export function swingTouches(hero: Point, swing: Swing, body: SwingBody): boolean {
  const { stage, counter, facing, direction, reach, sweep } = swing;
  const dx = body.x - hero.x, dy = body.y - hero.y;
  const radius = Math.min(52, Math.max(18, body.width * 0.34));
  if (stage === 2 && !counter) {
    if (insideSpinCleave(dx, dy, direction, SPIN_CLEAVE.radius * reach, radius, VERTICAL_SPEED_RATIO)) return true;
  } else {
    const side = facing === 'left' || facing === 'right';
    const front = side ? SIDE_REACH[stage] : PLAYER.frontReach[stage] + FRONT_MARGIN[stage];
    if (insideMeleeArc(dx, dy, direction, front * reach, PLAYER.attackLane + LANE_MARGIN[stage], radius, VERTICAL_SPEED_RATIO)) return true;
  }
  return insideAttackLane(dx, dy, direction, PLAYER.attackLane + radius * 0.5, VERTICAL_SPEED_RATIO)
    && bladeHitsEllipse(sweep.previous, sweep.current, { x: body.centerX, y: body.centerY },
      body.width * 0.45 + PLAYER.bladeRadius, body.height * 0.45 + PLAYER.bladeRadius);
}
