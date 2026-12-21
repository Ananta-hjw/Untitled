import { ATTACK_FEEL, BLOCK, JUST_DODGE, PLAYER, STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { counterLungeDistance } from '../../../combat/attackFeel.ts';
import { lungeProgress } from '../../../entities/movement.ts';
import { attackFacingFor, attackVector, movementFacing, type AttackFacing, type Facing } from '../../../entities/heroFrames.ts';

/** 공격 한 번의 전진(돌진) 상태. 화면 테스트가 같은 객체인지 본다. */
export interface AttackLunge {
  startedAt: number;
  stage: number;
  direction: { x: number; y: number };
  progress: number;
  distance: number;
  counter: boolean;
  dash?: boolean;
  breakFinisher?: boolean;
  nextGhostAt: number;
}

/** 이번 공격이 어떤 칼질인지: 콤보 단계, 저스트 회피 뒤 일섬(counter), 정밀 패링 뒤 발도(riposte), 대시 공격(dash), 브레이크 일섬(breakFinisher) */
export interface AttackStart {
  stage: number;
  counter: boolean;
  riposte: boolean;
  dash?: boolean;
  breakFinisher?: boolean;
}

/** 전진 한 걸음: 몸 간격·벽을 보기 전의 이동량과, 남길 잔상 */
export interface LungeStep {
  moveX: number;
  moveY: number;
  ghost?: 'counter' | 'finisher' | 'dash' | 'breakFinisher';
}

interface Spot {
  x: number;
  y: number;
}

/** 자동 조준에 넘기는 것 */
export interface AimInput {
  hero: Spot;
  /** 주인공이 지금 바라보는 8방향 */
  look: Facing;
  /** 좌우 바라봄(1 오른쪽, -1 왼쪽) */
  side: number;
  /** 조이스틱 입력 */
  input: Spot;
  counter: boolean;
  /** 방금 패링·회피한 적(살아 있고 칠 수 있을 때만) */
  counterTarget?: Spot;
  /** 안개 실이 붙잡은 대상(주인공이 아닐 때만) */
  held?: Spot;
  /** 조준할 수 있는 적(살아 있고, 칠 수 있고, 안개를 잣는 자의 본체가 아닌 적) */
  aimable: readonly Spot[];
  /** 반격 일섬이 앞쪽에서 찾을 적(살아 있고 칠 수 있는 적) */
  rushable: readonly Spot[];
}

export interface Aim {
  facing: AttackFacing;
  direction: { x: number; y: number };
  /** 반격 일섬이 꽂힐 적까지의 거리(땅 위) */
  targetDist?: number;
}

/** 땅 위 거리(세로는 VERTICAL_SPEED_RATIO로 늘려 잰다) */
function groundDistance(dx: number, dy: number): number {
  return Math.hypot(dx, dy / VERTICAL_SPEED_RATIO);
}

/**
 * 칼질 방향 고르기(11단계 ③, 순수). 조이스틱 입력이 이긴다. 입력이 없으면 바라보던 쪽을 두되,
 * 가까이 조준할 적이 있으면 그쪽으로 돈다: 반격 일섬은 방금 패링·회피한 적이 먼저, 그다음 안개 실에 붙잡힌 대상, 그다음 가장 가까운 적.
 * 입력으로 방향을 정한 반격 일섬은 그 앞쪽에서 가장 가까운 적까지 돌진한다.
 */
export function aimAttack(aim: AimInput): Aim {
  const { hero, look, counter } = aim;
  let facing = attackFacingFor(look, aim.side);
  let targetDist: number | undefined;
  const manualInput = Math.hypot(aim.input.x, aim.input.y) > 0.25;
  if (manualInput) {
    facing = attackFacingFor(movementFacing(aim.input.x, aim.input.y, look, false), aim.side);
  } else {
    let nearest: number = counter ? ATTACK_FEEL.counterRushRange : PLAYER.autoFaceRange;
    if (counter && aim.counterTarget) {
      const rawDx = aim.counterTarget.x - hero.x, rawDy = aim.counterTarget.y - hero.y;
      const dist = groundDistance(rawDx, rawDy);
      if (dist <= ATTACK_FEEL.counterRushRange) {
        nearest = dist;
        targetDist = dist;
        // 8방향 막기·적 조준과 같은 화면 각도(rawDx, rawDy)로 방향을 맞춰 자동 조준 직후 막기가 어긋나지 않게 한다.
        facing = movementFacing(rawDx, rawDy, look, false);
      }
    }
    if (aim.held && targetDist === undefined) {
      const rawDx = aim.held.x - hero.x, rawDy = aim.held.y - hero.y;
      const distance = groundDistance(rawDx, rawDy);
      if (distance < nearest) {
        nearest = distance;
        facing = movementFacing(rawDx, rawDy, look, false);
      }
    }
    if (targetDist === undefined) {
      for (const enemy of aim.aimable) {
        const rawDx = enemy.x - hero.x, rawDy = enemy.y - hero.y;
        const candidate = movementFacing(rawDx, rawDy, look, false);
        const distance = groundDistance(rawDx, rawDy);
        if (distance < nearest) {
          nearest = distance;
          if (counter) targetDist = distance;
          facing = candidate;
        }
      }
    }
  }
  const direction = attackVector(facing);
  if (counter && manualInput && targetDist === undefined) {
    let best: number = ATTACK_FEEL.counterRushRange;
    for (const enemy of aim.rushable) {
      const dx = enemy.x - hero.x, dy = (enemy.y - hero.y) / VERTICAL_SPEED_RATIO;
      const dist = Math.hypot(dx, dy);
      if (dist < best && (dx * direction.x + dy * direction.y) > 0) {
        best = dist;
        targetDist = dist;
      }
    }
  }
  return { facing, direction, targetDist };
}

/** 이번 칼질의 전진 거리: 반격/브레이크 일섬은 목표 앞까지, 발도 반격·대시 공격은 추가 전진 */
export function lungeDistanceFor(start: AttackStart, targetDist: number | undefined): number {
  const rush = start.counter || !!start.breakFinisher;
  return counterLungeDistance(PLAYER.combo[start.stage].lungeDistance, targetDist, rush)
    + (start.riposte ? BLOCK.riposteLungeBonus : 0)
    + (start.dash ? STYLE_COMBAT.dashStrikeLungeBonus : 0);
}

/**
 * 주인공 칼질의 시간 상태(11단계 ③, Phaser 없음): 콤보 단계와 이어 칠 수 있는 기한, 다음 칼질을 시작할 수 있는 시각,
 * 지금 칼질의 단계와 시작 시각(이동 취소 판정), 저스트 회피가 연 일섬 기한, 칼질의 전진.
 * 칼날 쓸기 판정·피해·효과는 장면이 맡는다.
 */
export class HeroAttack {
  /** 다음 칼질의 콤보 단계(0~2) */
  comboStage = 0;
  /** 이 시각이 지나면 콤보가 처음부터 다시 시작한다 */
  comboExpiresAt = 0;
  /** 다음 칼질을 시작할 수 있는 시각 */
  nextAttackAt = 0;
  /** 지금 칼질을 시작한 시각과 단계(이동으로 취소할 수 있는지 판정) */
  startedAt = -Infinity;
  stageActive = 0;
  /** 이 시각(게임 시계)까지 시작한 공격 한 번은 저스트 회피 반격 일섬으로 나간다 */
  counterUntil = 0;
  lunge: AttackLunge | undefined = undefined;

  /** 다음 칼질을 시작할 수 있는지 */
  ready(time: number): boolean {
    return time + 1e-6 >= this.nextAttackAt;
  }

  /**
   * 칼질을 시작한다. 우선순위: 태세 붕괴 브레이크 일섬 > 저스트 회피 반격 일섬 > 패링 발도 반격 > 대시 공격 > 일반 콤보.
   */
  begin(time: number, riposteActive: boolean, opts?: { dash?: boolean; breakFinisher?: boolean }): AttackStart {
    const breakFinisher = !!opts?.breakFinisher;
    const counter = !breakFinisher && time <= this.counterUntil;
    if (counter || breakFinisher) this.counterUntil = 0;
    const riposte = !counter && !breakFinisher && riposteActive;
    const dash = !counter && !breakFinisher && !riposte && !!opts?.dash;
    if (time > this.comboExpiresAt || riposte || dash) this.comboStage = 0;
    const last = PLAYER.combo.length - 1;
    const stage = (counter || breakFinisher) ? last : (riposte || dash) ? 0 : this.comboStage;
    this.startedAt = time;
    this.stageActive = stage;
    this.nextAttackAt = time + PLAYER.combo[stage].intervalMs;
    this.comboExpiresAt = this.nextAttackAt + PLAYER.comboWindowMs;
    this.comboStage = (counter || breakFinisher) ? 0 : (stage + 1) % PLAYER.combo.length;
    return { stage, counter, riposte, ...(dash ? { dash: true } : {}), ...(breakFinisher ? { breakFinisher: true } : {}) };
  }

  /** 저스트 회피가 일섬 기한을 연다 */
  openCounter(now: number): void {
    this.counterUntil = now + JUST_DODGE.counterMs;
  }

  /** 다음 칼질을 이 시각보다 일찍 시작하지 못하게 한다(회피·패링·차지 패링) */
  holdUntil(time: number): void {
    this.nextAttackAt = Math.max(this.nextAttackAt, time);
  }

  /** 다음 칼질을 늦어도 이 시각에는 시작할 수 있게 한다(패링 성공) */
  allowBy(time: number): void {
    this.nextAttackAt = Math.min(this.nextAttackAt, time);
  }

  /** 지금 칼질이 끝났다(맞음·막기·이동 취소) */
  clearStage(): void {
    this.startedAt = -Infinity;
    this.stageActive = 0;
  }

  /** 콤보를 처음으로 돌린다 */
  resetCombo(): void {
    this.comboStage = 0;
    this.comboExpiresAt = 0;
  }

  /** 칼질의 전진을 시작한다(잔상은 24ms 뒤부터) */
  startLunge(time: number, start: AttackStart, direction: { x: number; y: number }, distance: number): AttackLunge {
    this.lunge = {
      startedAt: time,
      stage: start.stage,
      direction,
      progress: 0,
      distance,
      counter: start.counter,
      dash: start.dash,
      breakFinisher: start.breakFinisher,
      nextGhostAt: time + 24,
    };
    return this.lunge;
  }

  /**
   * 전진 한 걸음. 적분된 진행 곡선(lungeProgress)의 차이만큼 움직여 프레임 길이와 상관없이 같은 거리를 간다.
   * 다 갔으면 전진을 끝낸다. canGhost가 false면 잔상 시각을 미루지 않는다.
   */
  stepLunge(time: number, canGhost = true): LungeStep | undefined {
    const lunge = this.lunge;
    if (!lunge) return undefined;
    const combo = PLAYER.combo[lunge.stage];
    const progress = lungeProgress(time - lunge.startedAt, combo.lungeStartMs, combo.lungeEndMs);
    const distance = (progress - lunge.progress) * lunge.distance;
    lunge.progress = progress;
    const step: LungeStep = { moveX: distance * lunge.direction.x, moveY: distance * lunge.direction.y * VERTICAL_SPEED_RATIO };
    if (progress > 0.05 && progress < 0.95 && time >= lunge.nextGhostAt && canGhost) {
      if (lunge.breakFinisher) {
        lunge.nextGhostAt = time + 22;
        step.ghost = 'breakFinisher';
      } else if (lunge.counter) {
        lunge.nextGhostAt = time + 26;
        step.ghost = 'counter';
      } else if (lunge.dash) {
        lunge.nextGhostAt = time + 24;
        step.ghost = 'dash';
      } else if (lunge.stage >= 2) {
        lunge.nextGhostAt = time + 44;
        step.ghost = 'finisher';
      }
    }
    if (progress === 1) this.lunge = undefined;
    return step;
  }
}
