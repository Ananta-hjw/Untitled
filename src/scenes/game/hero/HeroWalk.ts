import { isUnboundActive } from '../../../combat/parry.ts';
import { HERO_WALK_NATURAL_SPEED, PLAYER_SPEED, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { movementFacing } from '../../../entities/heroFrames.ts';
import { LOCOMOTION, locomotionGait, stepLocomotionVelocity, type LocomotionStepResult, type LocomotionVelocity } from '../../../entities/locomotion.ts';
import { locomotionRate } from '../../../entities/movement.ts';
import type { HeroCombat, Spot } from './HeroCombat';

export type HeroWalkHost = Pick<HeroCombat, 'player' | 'rig' | 'ground' | 'feedback' | 'guard' | 'dismissHint'>;

export interface WalkOrder {
  /** 조이스틱 방향 (길이 0~1) */
  readonly move: Spot;
  /** 안개 실에 묶여 걷지 못한다 */
  readonly bound: boolean;
  /** 막고 있거나 차지 패링을 모으는 중: 누른 쪽을 보며 천천히 걷는다 */
  readonly charging: boolean;
  readonly indoors: boolean;
  /** 둔화·공명·막기까지 반영한 가장 빠른 속도 (px/s) */
  readonly maxSpeed: number;
}

/** 시온의 걸음: 빨라지고 멈추는 속도, 걷기와 달리기의 구분, 발먼지, 바라보는 쪽 */
export class HeroWalk {
  private readonly speed: LocomotionVelocity = { vx: 0, vy: 0 };
  private nextDustAt = 0;
  /** 직전 걸음: 실내나 살짝 민 걷기에서 멈출 때 달리기 자세로 튀지 않게 이어 쓴다 */
  private lastGait: 'walk' | 'run' = 'walk';
  private readonly host: HeroWalkHost;

  constructor(host: HeroWalkHost) {
    this.host = host;
  }

  get velocity(): LocomotionVelocity { return this.speed; }
  /** 지금 걷는 빠르기 (px/s) */
  get pace(): number { return Math.hypot(this.speed.vx, this.speed.vy); }

  halt(): void {
    this.speed.vx = 0;
    this.speed.vy = 0;
    this.nextDustAt = 0;
  }

  update(time: number, dt: number, order: WalkOrder): void {
    const { player, guard } = this.host;
    const { move, bound, charging, indoors } = order;
    const force = Math.hypot(move.x, move.y);
    const from = { x: player.x, y: player.y };
    const braced = guard.blocking || charging;
    const gait = locomotionGait(bound || player.isAttacking ? 0 : force, indoors, false, braced);
    if (gait !== 'idle') this.lastGait = gait;

    let step: LocomotionStepResult | undefined;
    if (bound || player.isAttacking) {
      this.speed.vx = 0;
      this.speed.vy = 0;
    } else {
      if (force > 0 && !braced) guard.dropPose();
      step = this.advance(order, force, dt);
      if (gait === 'run') this.kickDust(step, move, time);
    }

    // 걸음 그림은 실제로 움직인 속도에 맞춘다 (발이 바닥에서 미끄러지지 않게).
    const rate = locomotionRate(player.x - from.x, player.y - from.y, dt, PLAYER_SPEED);
    const lockFacing = guard.blocking || (isUnboundActive(time, guard.unboundUntil) && !player.isAttacking);
    player.setMotion(rate > 0, lockFacing ? 0 : (force > 0 ? move.x : this.speed.vx), rate * PLAYER_SPEED / HERO_WALK_NATURAL_SPEED);
    const { rig } = this.host;
    if (!rig) return;
    const slowing = indoors || braced ? 'walk' : this.lastGait;
    rig.setLocomotion(rate > 0 ? (gait === 'idle' ? slowing : gait) : 'idle', step?.speedRatio ?? 0, step?.started ?? false, step?.stopped ?? false);
    if (braced && force > 0) {
      // 막는 동안에는 벽에 밀리거나 세로 비율에 휘지 않게, 누른 방향 그대로 본다.
      rig.setAttackFacing(movementFacing(move.x, move.y, rig.lookDirection, false));
      if (Math.abs(move.x) > 0.05) player.face(move.x);
    } else if (!lockFacing && !charging) {
      rig.setMovement(player.x - from.x, player.y - from.y);
    }
  }

  private advance({ move, maxSpeed }: WalkOrder, force: number, dt: number): LocomotionStepResult {
    const { player, ground, dismissHint } = this.host;
    const step = stepLocomotionVelocity(this.speed, force > 0 ? move.x * maxSpeed : 0, force > 0 ? move.y * maxSpeed : 0, dt, maxSpeed);
    this.speed.vx = step.vx;
    this.speed.vy = step.vy;
    if (Math.hypot(step.vx, step.vy) > 0.5) {
      const next = ground.move(player.x, player.y, step.vx * dt, step.vy * VERTICAL_SPEED_RATIO * dt);
      player.placeAt(next.x, next.y);
      if (force > 0) dismissHint();
    }
    return step;
  }

  /** 달리기를 시작하거나 급히 돌 때, 그리고 발을 디딜 때마다 이는 발먼지 */
  private kickDust(step: LocomotionStepResult, move: Spot, time: number): void {
    const { player, feedback: { impacts } } = this.host;
    const burst = step.started || step.turned;
    if (!burst && (step.speedRatio <= 0.65 || time < this.nextDustAt)) return;
    if (burst) impacts.mistStep(player.x, player.y, step.vx || move.x, step.vy || move.y, time, true);
    else impacts.mistStep(player.x, player.y, step.vx, step.vy, time, false);
    this.nextDustAt = time + LOCOMOTION.stridePeriodMs * 0.5;
  }
}
