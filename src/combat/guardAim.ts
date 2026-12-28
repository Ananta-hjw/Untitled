import { VERTICAL_SPEED_RATIO } from '../config.ts';
import type { Facing } from '../entities/heroFrames.ts';
import { isAttackInGuardDirection } from './parry.ts';

/**
 * 방향키 없이 막기를 올릴 때 저절로 맞춰 볼 쪽을 고른다 (Phaser 없음, tools/guard-aim.test.mjs).
 * 앞과 옆의 적만 맞춰 준다. 등 뒤(막기 부채꼴의 정반대 부채꼴)의 적은 플레이어가 직접 돌아서야 막을 수 있다.
 */
export const GUARD_AIM = {
  /** 공격 중인 적을 찾는 거리 (바닥 기준) */
  threatRange: 480,
  /** 칼질을 거두며 막을 때, 아직 공격하지 않는 적까지 찾는 거리 */
  nearRange: 260,
} as const;

/** 주인공에서 적까지, 그리고 그 적이 지금 공격 중인지 */
export interface GuardAimFoe {
  readonly dx: number;
  readonly dy: number;
  readonly attacking: boolean;
}

/** 맞춰 볼 적: 공격 중인 가장 가까운 적, 칼질을 거두는 중이면 그다음으로 가까이 선 적. 없으면 보던 쪽 그대로다. */
export function pickGuardAim<T extends GuardAimFoe>(facing: Facing, foes: Iterable<T>, fromAttack: boolean): T | undefined {
  let threat: T | undefined, near: T | undefined;
  let threatDist: number = GUARD_AIM.threatRange, nearDist = fromAttack ? GUARD_AIM.nearRange : 0;
  for (const foe of foes) {
    if (isAttackInGuardDirection(facing, -foe.dx, -foe.dy)) continue;
    const dist = Math.hypot(foe.dx, foe.dy / VERTICAL_SPEED_RATIO);
    if (foe.attacking) {
      if (dist < threatDist) { threatDist = dist; threat = foe; }
    } else if (dist < nearDist) { nearDist = dist; near = foe; }
  }
  return threat ?? near;
}
