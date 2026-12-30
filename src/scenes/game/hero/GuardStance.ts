import { attackVector, movementFacing } from '../../../entities/heroFrames.ts';
import { VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { HeroCombat, Spot } from './HeroCombat';

export interface GuardStanceHost extends Pick<HeroCombat, 'player' | 'rig' | 'feedback' | 'input' | 'attack' | 'guard' | 'blade' | 'dismissHint'> {
  /** 아직 처리하지 않은 공격·막기·기술 누름을 버린다 */
  clearPresses(): void;
  /** 피격 깜박임 무적이 아닌 잔여 회피·패링 유예 무적을 정리해 새 패링 창이 무적에 삼켜지지 않게 한다 */
  trimGraceInvulnerability?(time: number): void;
  /** 방향키 없이 막기를 올릴 때 앞이나 옆에서 공격해 오는 적 쪽으로 시선을 맞춘다. 등 뒤의 적은 맞춰 주지 않는다 (combat/guardAim.ts) */
  aimGuardThreat?(fromAttack: boolean): void;
}

export interface GuardPress {
  /** 이번 프레임에 막기를 새로 눌렀는지 / 아직 누르고 있는지 */
  readonly pressed: boolean;
  readonly held: boolean;
  /** 조이스틱 방향 (길이 0~1) */
  readonly move: Spot;
  /** 차지 패링을 배웠는지 */
  readonly canCharge: boolean;
}

/**
 * 막기 버튼을 누르고, 누르고 있고, 떼는 일. 짧게 누르면 패링, 길게 눌러 모았다가 떼면 차지 패링이다.
 * 시간은 HeroGuard가 재고, 막아 낸 뒤의 일은 HeroParry가 한다.
 */
export class GuardStance {
  private readonly host: GuardStanceHost;
  private chargeBuildCued = false;

  constructor(host: GuardStanceHost) {
    this.host = host;
  }

  /** 차지 패링을 모으는 중이면 true */
  update(time: number, press: GuardPress): boolean {
    const { player, feedback, input, guard } = this.host;
    if (input.wantsParry(press.pressed) && guard.ready(time)) {
      this.raise(time, press);
    } else if (press.held && press.canCharge && !input.blockNeedsRelease && !guard.charging && guard.ready(time) && !player.isAttacking) {
      feedback.audio.unlock();
      guard.beginCharge(time);
    }
    if (press.held && guard.charging && !player.isAttacking) {
      if (!this.chargeBuildCued && guard.chargeHoldStart !== undefined && time - guard.chargeHoldStart >= 110) {
        this.chargeBuildCued = true;
        feedback.audio.playChargeBuild?.();
      }
      if (guard.holdCharge(time)) this.showCharged(time);
    } else if (!press.held && guard.charging) {
      this.chargeBuildCued = false;
      if (guard.releaseCharge(time, player.isAttacking) === 'unbound') this.releaseCharge(time, press.move);
    } else if (!guard.charging) {
      this.chargeBuildCued = false;
    }
    // 아무 공격도 막지 못하고 창이 끝났으면 헛막기로 적는다.
    return guard.settle(time, press.held, player.isAttacking);
  }

  /** 칼을 세운다: 하던 칼질을 거두고, 방향을 누르고 있으면 그쪽을 보며 막는다 (벽에 막히거나 묶여 있어도) */
  private raise(time: number, { move, canCharge }: GuardPress): void {
    const { player, rig, feedback, input, attack, guard, blade, clearPresses, dismissHint } = this.host;
    const wasAttacking = player.isAttacking;
    input.takeParry();
    feedback.audio.unlock();
    clearPresses();
    player.endAttack();
    if (Math.hypot(move.x, move.y) > 0.15) {
      if (rig) {
        rig.setAttackFacing(movementFacing(move.x, move.y, rig.lookDirection, false));
        if (Math.abs(move.x) > 0.05) player.face(move.x);
      }
    } else {
      this.host.aimGuardThreat?.(wasAttacking);
    }
    blade.drop(time);
    attack.resetCombo();
    input.blockReleased();
    this.host.trimGraceInvulnerability?.(time);
    attack.holdUntil(guard.startParry(time, canCharge));
    feedback.audio.playGuardRaise?.(wasAttacking);
    dismissHint();
    this.snap(time);
  }

  /** 세우는 순간의 정밀 패링 자세와, 칼날 앞의 짧은 빛 */
  private snap(time: number): void {
    const { player, rig, feedback } = this.host;
    if (!rig) return;
    rig.setGuarding(true);
    rig.setGuardMode('guard');
    rig.setGuardWindowPhase('perfect');
    const { base, tip } = rig.getBlade();
    const dx = tip.x - base.x, dy = tip.y - base.y;
    if (Math.hypot(dx, dy) <= 10) return;
    const facing = attackVector(rig.lookDirection);
    feedback.impacts.guardSnap(base.x + dx * 0.52, base.y + dy * 0.52, Math.atan2(dy, dx), Math.atan2(facing.y, facing.x), time, player.y + 8.5);
  }

  private showCharged(time: number): void {
    const { player, feedback } = this.host;
    feedback.audio.playChargeReady();
    player.flash(0xffe482);
    feedback.impacts.chargeReadyPulse(player.x, player.y - 84, time);
    feedback.impacts.dust(player.x, player.y, 6, time, 56);
  }

  private releaseCharge(time: number, move: Spot): void {
    const { player, rig, feedback, attack, guard } = this.host;
    if (Math.hypot(move.x, move.y) > 0.15) {
      if (rig) {
        rig.setAttackFacing(movementFacing(move.x, move.y, rig.lookDirection, false));
        if (Math.abs(move.x) > 0.05) player.face(move.x);
      }
    } else {
      this.host.aimGuardThreat?.(false);
    }
    this.host.trimGraceInvulnerability?.(time);
    attack.holdUntil(guard.unboundUntil);
    feedback.audio.playUnboundRelease();
    const facing = rig ? attackVector(rig.lookDirection) : { x: player.facing, y: 0 };
    feedback.impacts.unboundReleasePulse(player.x, player.y - 85, time, Math.atan2(facing.y, facing.x));
    rig?.triggerGuardRecoil();
  }
}
