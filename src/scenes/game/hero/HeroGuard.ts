// 주인공의 막기 상태(11단계 ④): 2단 패링 창, 헛막기 연타, 차지 패링 충전과 릴리즈,
// 정밀 패링 체인·발도 반격 기한, 패링 직후 보호 유예·동시 다중 패링, 막기 자세 기한.
// Phaser를 쓰지 않는 순수 모듈이다. 판정(strikeOutcome)과 연출(섬광·소리·화면)은 장면이 한다.
// 장면은 init()에서 새로 만든다.

import { BLOCK } from '../../../config.ts';
import {
  effectivePerfectWindowMs,
  isChargeParryReady,
  nextParryChain,
  recordParryWhiff,
  type ParryChainState,
  type WhiffState,
} from '../../../combat/parry.ts';

/** 충전한 막기를 뗐을 때 일어난 일 */
export type ChargeRelease = 'unbound' | 'whiff' | 'none';

const noWhiff = (): WhiffState => ({ count: 0, lastWhiffAt: -Infinity });
const noChain = (): ParryChainState => ({ count: 0, lastAt: -Infinity });

export class HeroGuard<E = unknown> {
  /** 지금 막고 있는지 (패링 판정 시간 안인지, 매 프레임 settle이 정한다) */
  blocking = false;
  /** 막기를 시작한 시각, 패링 판정이 끝나는 시각, 다시 막을 수 있는 시각 (게임 시계) */
  parryStartedAt = -Infinity;
  parryUntil = 0;
  parryReadyAt = 0;
  /** 헛막기 연타 시 정밀 패링 창 축소 추적(170 → 110 → 80ms) */
  parryWhiff: WhiffState = noWhiff();
  parryPendingWhiff = false;
  parryWhiffDeferred = false;
  activePerfectWindowMs: number = BLOCK.whiffPerfectWindowsMs[0];
  /** 설정의 정밀 패링 접근성 배율 (엄격 0.8 / 보통 1 / 여유 1.35) */
  parryTimingScale = 1;
  /** 장신구 패시브의 정밀 패링 판정 창 연장(ms) */
  parryWindowBonusMs = 0;
  /** 연속 정밀 패링 체인(음정 상승·연출 격상) */
  parryChain: ParryChainState = noChain();
  /** 정밀 패링 직후 발도 반격 기한 */
  parryRiposteUntil = 0;
  /** 패링 직후 피격 보호 전용 유예(새 패링 판정을 막지 않는다) */
  parryGraceUntil = 0;
  /** 정밀 패링 직후 동시 다중 타격 연쇄 패링 유예 */
  parryMultiUntil = 0;
  /** 같은 막기 한 번에 근접 공격이 중복 패링되지 않도록 이미 막은 적 */
  readonly parryMultiHitEnemies = new Set<E>();
  /** 차지 패링 홀드 시작 시각, 충전 완료 여부, 릴리즈 발동 창 기한 */
  chargeHoldStart?: number;
  chargeParryReady = false;
  unboundUntil = 0;
  /** 패링 직후 검 리코일 자세와 능동 튕겨내기(Deflect) 자세를 유지하는 기한 */
  guardPoseUntil = 0;
  guardDeflectUntil = 0;

  /** 막기 대기 시간이 끝났는지 */
  ready(time: number): boolean {
    return time >= this.parryReadyAt;
  }

  /** 막기 버튼을 눌러도 되는지(충전 중이면 대기 중이어도 된다) */
  buttonEnabled(time: number): boolean {
    return time >= this.parryReadyAt || this.chargeHoldStart !== undefined;
  }

  /** 버튼의 대기 고리에 보일 남은 시간(충전 중이면 0) */
  cooldownLeft(time: number): number {
    return this.chargeHoldStart !== undefined ? 0 : Math.max(0, this.parryReadyAt - time);
  }

  get charging(): boolean {
    return this.chargeHoldStart !== undefined;
  }

  /**
   * 막기를 누른 순간: 2단 패링 창을 연다(헛막기 연타면 정밀 창이 줄어든다).
   * 길게 누르면 차지 패링으로 이어지도록 충전도 이 시각부터 잰다(canCharge가 false면, 곧 차지 패링을 아직 배우지 않았으면 재지 않는다).
   * 패링 창이 끝나는 시각을 돌려준다.
   */
  startParry(time: number, canCharge = true): number {
    this.parryMultiUntil = 0;
    this.parryMultiHitEnemies.clear();
    this.dropPose();
    this.unboundUntil = 0;
    this.parryWhiffDeferred = false;
    this.parryStartedAt = time;
    this.activePerfectWindowMs = Math.max(40, Math.round(effectivePerfectWindowMs(this.parryWhiff, time) * this.parryTimingScale) + this.parryWindowBonusMs);
    this.parryPendingWhiff = true;
    this.parryUntil = time + Math.max(BLOCK.windowMs, this.activePerfectWindowMs + 80);
    this.parryReadyAt = time + BLOCK.cooldownMs;
    this.chargeHoldStart = canCharge ? time : undefined;
    this.chargeParryReady = false;
    return this.parryUntil;
  }

  /** 대기 중에 누르고 있던 막기를 대기가 끝난 뒤 충전으로만 시작한다 */
  beginCharge(time: number): void {
    this.chargeHoldStart = time;
    this.chargeParryReady = false;
  }

  /** 누르고 있는 동안: 충전이 이번에 다 찼으면 true */
  holdCharge(time: number): boolean {
    if (this.chargeParryReady || this.chargeHoldStart === undefined) return false;
    if (!isChargeParryReady(time - this.chargeHoldStart)) return false;
    this.chargeParryReady = true;
    this.parryWhiffDeferred = false;
    return true;
  }

  /**
   * 충전 중이던 막기를 뗀 순간. 다 찼으면 차지 패링 창을 열고('unbound'),
   * 짧은 막기 창도 못 살리고 충전도 못 채웠으면 헛막기로 기록한다('whiff').
   */
  releaseCharge(time: number, attacking: boolean): ChargeRelease {
    let result: ChargeRelease = 'none';
    if (this.chargeParryReady && !attacking) {
      this.unboundUntil = time + BLOCK.unboundWindowMs;
      this.parryUntil = 0;
      this.parryPendingWhiff = false;
      this.parryWhiffDeferred = false;
      this.parryReadyAt = time + BLOCK.cooldownMs;
      this.guardPoseUntil = time + BLOCK.unboundWindowMs;
      result = 'unbound';
    } else if (this.parryWhiffDeferred) {
      // 301~379ms 짧게 눌렀다 떼며 차지 패링도 완성하지 못한 경우 헛막기로 기록한다.
      this.parryWhiffDeferred = false;
      this.parryWhiff = recordParryWhiff(this.parryWhiff, time);
      result = 'whiff';
    }
    this.dropCharge();
    return result;
  }

  /**
   * 매 프레임 막기 상태를 정한다: 지금 막는 중인지, 차지 패링을 충전 중인지.
   * 막기 창이 아무 공격도 막지 못하고 끝났으면 헛막기로 기록한다(충전 중이면 뗄 때까지 미룬다).
   * 차지 패링을 충전 중인지를 돌려준다.
   */
  settle(time: number, blockHeld: boolean, attacking: boolean): boolean {
    const chargingParry = blockHeld && this.chargeHoldStart !== undefined && !attacking && time >= this.parryUntil;
    this.blocking = time < this.parryUntil && !attacking;
    if (this.parryPendingWhiff && time >= this.parryUntil) {
      this.parryPendingWhiff = false;
      if (!chargingParry && !this.chargeParryReady) {
        this.parryWhiff = recordParryWhiff(this.parryWhiff, time);
      } else if (chargingParry && !this.chargeParryReady) {
        this.parryWhiffDeferred = true;
      }
    }
    return chargingParry;
  }

  /** 막기 창이 공격을 받아 냈다(정밀·일반·차지 공통): 헛막기 연타가 풀리고 잠깐 피격 보호를 받는다 */
  land(now: number): void {
    this.blocking = false;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryWhiff = noWhiff();
    this.parryGraceUntil = Math.max(this.parryGraceUntil, now + BLOCK.parryGraceMs);
  }

  /**
   * 정밀 패링: 동시 다중 패링 유예를 열고(근접이면 그 적을 기억한다), 체인을 올리고,
   * 발도 반격 기한을 열고, 곧바로 다시 막을 수 있게 한다. 이번 체인 수를 돌려준다.
   */
  perfect(now: number, melee?: E): number {
    this.parryMultiUntil = Math.max(this.parryMultiUntil, now + BLOCK.multiParryGraceMs);
    if (melee !== undefined) this.parryMultiHitEnemies.add(melee);
    this.parryChain = nextParryChain(this.parryChain, now);
    this.parryRiposteUntil = now + BLOCK.riposteWindowMs;
    this.parryUntil = 0;
    this.parryReadyAt = now;
    this.dropCharge();
    return this.parryChain.count;
  }

  /** 튕겨내기 자세를 ms 동안 유지한다 */
  deflect(now: number, ms: number): void {
    this.guardPoseUntil = now + ms;
    this.guardDeflectUntil = now + ms;
  }

  /** 불완전 막기: 체인과 발도 반격이 끊기고, 짧게 리코일한 뒤 조금 늦게 다시 막을 수 있다 */
  imperfect(now: number): void {
    this.parryMultiUntil = 0;
    this.parryChain = noChain();
    this.parryRiposteUntil = 0;
    this.guardPoseUntil = now + 130;
    this.guardDeflectUntil = 0;
    this.parryUntil = 0;
    this.parryReadyAt = now + BLOCK.imperfectCooldownMs;
    this.dropCharge();
  }

  /** 차지 패링이 터졌다: 창을 닫고, 체인을 올리고, 큰 튕겨내기 자세를 잡고, 곧바로 다시 막을 수 있게 한다 */
  unboundCounter(now: number): void {
    this.unboundUntil = 0;
    this.parryUntil = 0;
    this.blocking = false;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryWhiff = noWhiff();
    this.parryReadyAt = now;
    this.dropCharge();
    this.parryChain = nextParryChain(this.parryChain, now);
    this.deflect(now, 225);
  }

  /** 칼질을 시작했다: 발도 반격 기한과 패링 직후의 유예가 끝난다 */
  onSwing(): void {
    this.parryRiposteUntil = 0;
    this.parryMultiUntil = 0;
    this.parryGraceUntil = 0;
    this.parryMultiHitEnemies.clear();
  }

  /** 막기 창을 닫는다(회피 시작, 보스 포효, 맞음) */
  breakBlock(): void {
    this.blocking = false;
    this.parryUntil = 0;
    this.parryMultiUntil = 0;
    this.parryGraceUntil = 0;
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryMultiHitEnemies.clear();
  }

  /** 막기 자세·충전·차지 패링 창을 푼다(회피·칼질 시작, 보스 포효, 맞음) */
  cancelStance(): void {
    this.dropPose();
    this.dropCharge();
    this.unboundUntil = 0;
  }

  /** 정통으로 맞았다: 막기와 자세가 풀리고 체인·발도 반격·헛막기 연타도 끊긴다 */
  hurt(): void {
    this.breakBlock();
    this.cancelStance();
    this.forgetChain();
  }

  /** 쓰러졌다: 체인·유예·충전이 모두 사라진다(막기 창과 자세 기한은 그대로 둔다) */
  down(): void {
    this.forgetChain();
    this.parryPendingWhiff = false;
    this.parryWhiffDeferred = false;
    this.parryGraceUntil = 0;
    this.parryMultiUntil = 0;
    this.parryMultiHitEnemies.clear();
    this.dropCharge();
    this.unboundUntil = 0;
  }

  dropPose(): void {
    this.guardPoseUntil = 0;
    this.guardDeflectUntil = 0;
  }

  dropCharge(): void {
    this.chargeHoldStart = undefined;
    this.chargeParryReady = false;
  }

  private forgetChain(): void {
    this.parryChain = noChain();
    this.parryRiposteUntil = 0;
    this.parryWhiff = noWhiff();
  }
}
