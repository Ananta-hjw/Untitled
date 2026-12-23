import { DODGE, STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { dodgeDistanceRatio } from '../../../entities/movement.ts';

/** 잔상을 남기는 간격(게임 시계 ms) */
export const DODGE_GHOST_MS = 45;

/**
 * 회피 재사용 대기(11단계 ②). 마을에서 싸우지 않을 때는 DODGE.townCooldownMs,
 * 그 밖(마을의 전투 포함)에는 민첩이 줄인 기본 대기다.
 */
export function dodgeCooldownMs(town: boolean, fighting: boolean, dexScale: number): number {
  return town && !fighting ? DODGE.townCooldownMs : DODGE.cooldownMs * dexScale;
}

/**
 * 주인공의 회피 상태(11단계 ②, Phaser 없음). 진행·무적이 끝나는 시각·재사용 대기·저스트 회피 판정에 쓸
 * 시작 자리, 그리고 잔상 간격을 가진다. 이동량은 적분된 진행 곡선(entities/movement.ts)의 차이로 내므로
 * 프레임 길이와 상관없이 같은 거리를 간다. 걸어가는 길(벽)과 그림·먼지는 장면이 맡는다.
 */
export class HeroDodge {
  /** 회피가 끝나는 시각(게임 시계) */
  until = 0;
  /** 마지막 정상 회피가 끝난 시각(대시 공격 창 판정용) */
  lastEndedAt = -Infinity;
  /** 진행(0~1). 1이면 회피 중이 아니다. */
  progress = 1;
  /** 다음 회피를 쓸 수 있는 시각 */
  readyAt = 0;
  /** 이번 회피를 시작한 시각과 자리. 저스트 회피는 "피하지 않았으면 맞았을 자리"로 판정한다. */
  startedAt: number | undefined = undefined;
  readonly origin = { x: 0, y: 0 };
  /** 이번 회피로 이미 저스트 회피가 났는지(한 번의 회피에 한 번만) */
  justDodged = false;
  /** 미끄러지는 방향(땅 위 단위 벡터) */
  readonly direction = { x: 0, y: 0 };
  /** 다음 잔상을 남길 시각 */
  nextGhostAt = 0;
  private distance = DODGE.distance;

  /** 미끄러지는 중인지 */
  get active(): boolean {
    return this.progress < 1;
  }

  /** 미끄러지는 중이거나 끝난 뒤 유예(DODGE.graceMs) 안인지 */
  dodging(time: number): boolean {
    return this.progress < 1 || time <= this.until + DODGE.graceMs;
  }

  ready(time: number): boolean {
    return time >= this.readyAt;
  }

  /** 회피를 시작한다. 무적이 끝나는 시각(until + graceMs)을 돌려준다. */
  start(time: number, from: { x: number; y: number }, direction: { x: number; y: number }, cooldownMs: number, distanceScale = 1): number {
    this.direction.x = direction.x;
    this.direction.y = direction.y;
    this.until = time + DODGE.durationMs;
    this.lastEndedAt = this.until;
    this.progress = 0;
    // 밟은 바닥이 도중에 마르거나 사라져도 시작할 때 정한 거리로 끝까지 간다.
    this.distance = DODGE.distance * distanceScale;
    this.startedAt = time;
    this.origin.x = from.x;
    this.origin.y = from.y;
    this.justDodged = false;
    this.readyAt = time + cooldownMs;
    this.nextGhostAt = 0;
    return this.until + DODGE.graceMs;
  }

  /** 이번 걸음에 미끄러질 거리(땅 위 dx, 세로는 VERTICAL_SPEED_RATIO를 곱한 dy). 진행을 함께 올린다. */
  step(time: number): { dx: number; dy: number } {
    const elapsed = time + 1e-6 >= this.until
      ? DODGE.durationMs : time - (this.until - DODGE.durationMs);
    const progress = dodgeDistanceRatio(elapsed / DODGE.durationMs);
    const distance = (progress - this.progress) * this.distance;
    this.progress = progress;
    return { dx: this.direction.x * distance, dy: this.direction.y * distance * VERTICAL_SPEED_RATIO };
  }

  /** 잔상을 남길 때인지. 그렇다면 다음 잔상 시각을 미룬다. */
  ghostDue(time: number): boolean {
    if (time < this.nextGhostAt) return false;
    this.nextGhostAt = time + DODGE_GHOST_MS;
    return true;
  }

  /** 회피 끝자락에서 공격 입력으로 즉시 대시 공격에 이어 갈 수 있는지 */
  canCancelToStrike(): boolean {
    return this.active && this.progress >= STYLE_COMBAT.dashCancelProgress;
  }

  /** 대시 공격으로 회피를 매끄럽게 마무리한다(대시 공격 창 시각은 현재로 유지). */
  finishForStrike(time: number): void {
    this.progress = 1;
    this.until = time;
    this.lastEndedAt = time;
  }

  /** 대시 공격을 소모해 같은 회피에서 두 번 발동하지 않게 한다. */
  consumeDashStrike(): void {
    this.lastEndedAt = -Infinity;
  }

  /** 회피를 바로 끝낸다(실에 묶임·죽음·보스 포효). */
  stop(): void {
    this.progress = 1;
    this.until = 0;
    this.lastEndedAt = -Infinity;
  }

  /** 재사용 대기를 ms만큼 줄인다(지금보다 앞당기지는 않는다). */
  refund(now: number, ms: number): void {
    this.readyAt = Math.max(now, this.readyAt - ms);
  }

  /** 회피 재사용 대기를 즉시 초기화해 곧바로 다시 쓸 수 있게 한다(차지 패링 보상). */
  resetCooldown(now: number): void {
    this.readyAt = Math.min(this.readyAt, now);
  }

  /** 저스트 회피가 났다: 이번 회피에서 다시 나지 않게 하고, 재사용 대기를 ratio만큼 줄인다. */
  markJust(now: number, cooldownMs: number, ratio: number): void {
    this.justDodged = true;
    this.refund(now, cooldownMs * ratio);
  }

  /** 남은 대기가 cooldownMs보다 길면 줄인다(마을에서 전투가 끝났을 때). */
  capCooldown(time: number, cooldownMs: number): void {
    if (this.readyAt - time > cooldownMs) this.readyAt = time + cooldownMs;
  }
}
