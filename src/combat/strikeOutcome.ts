import { BLOCK } from '../config.ts';
import { attackVector, type Facing } from '../entities/heroFrames.ts';
import { isJustDodge } from './justDodge.ts';
import { hitParryKind, type EnemyHit, type HitParryKind } from './monsterTypes.ts';
import { gradeParry, isAttackInGuardDirection, isUnboundActive } from './parry.ts';

/**
 * 적의 공격 하나가 주인공에게 닿을 때 어떻게 되는지 정하는 순수 판정(11단계, docs/refactor-plan.md).
 * GameScene.onEnemyStrike가 이 결과를 보고 흡수·공명·타격 정지·화면 효과·상태 변경을 한다.
 * 주인공이 쓰러졌거나 대화 중일 때, 공격이 주인공 대신 곁의 아군에게 닿을 때는 장면이 먼저 처리한다.
 */

/** 공격을 친 적에 대해 판정에 필요한 것만. */
export interface StrikeEnemy {
  x: number;
  y: number;
  /** 정예·보스: 돌진을 받아 내면 꺾이지 않고 직진 통과한다. */
  elite: boolean;
  /** 지금 돌진 중인지. */
  charging: boolean;
  /** 이번 공격이 닿은 게임 시각(저스트 회피 판정). */
  lastStrikeAt?: number;
}

/** 주인공의 위치·방향과 막기·회피 상태(모두 게임 시계 ms). */
export interface StrikeHero {
  x: number;
  y: number;
  /** 막기 방향의 기준이 되는 지금 바라보는 8방향. */
  dir: Facing;
  invulnerableUntil: number;
  attacking: boolean;
  /** 회피 진행도(1이면 회피 중이 아니다). */
  dodgeProgress: number;
  dodgeOrigin: { x: number; y: number };
  dodgeStartedAt?: number;
  /** 이번 회피에서 이미 저스트 회피가 났는지. */
  justDodged: boolean;
  justDodgeWindow: number;
  /** 차지 패링 창의 끝. */
  unboundUntil: number;
  blocking: boolean;
  parryStartedAt: number;
  perfectWindowMs: number;
  /** 동시 다중 타격을 연쇄로 받아치는 짧은 창의 끝. */
  parryMultiUntil: number;
  guardDeflectUntil: number;
  guardPoseUntil: number;
  /** 직전 패링 직후 피해만 막아 주는 짧은 보호의 끝. */
  parryGraceUntil: number;
  /** 이 적의 공격을 다중 패링 창 안에서 이미 받아냈는지. */
  parriedBefore: boolean;
}

export interface StrikeInput {
  now: number;
  hit?: EnemyHit;
  enemy: StrikeEnemy;
  hero: StrikeHero;
  /** 이 공격이 (x, y)에 닿는지. 장면의 길막힘 검사를 쓰므로 필요할 때만 부른다. */
  reaches: (x: number, y: number) => boolean;
}

/** 받아 낸 공격의 방향과 밀어낼 방향. */
export interface StrikeGuard {
  parryKind: HitParryKind;
  ranged: boolean;
  /** 몸이 겹쳐 정면에서 온 것으로 친 근접·부채꼴 공격(등 뒤에 선 적은 아니다). */
  overlapping: boolean;
  /** 주인공에서 공격이 온 쪽으로의 벡터. */
  fromX: number;
  fromY: number;
  /** 막기 부채꼴 안에서 왔는지. */
  inFront: boolean;
  /** 주인공이 밀려날 방향. */
  awayX: number;
  awayY: number;
  /** 적을 밀어낼 방향. */
  enemyPushX: number;
  enemyPushY: number;
  /** 정예·보스 돌진은 꺾지 않고 직진 통과시킨다. */
  pass?: 'straight';
}

export type StrikeOutcome =
  /** 회피 무적·닿지 않음·패링 직후 보호: 아무 일도 없다. */
  | { kind: 'miss'; reason: 'invulnerable' | 'out-of-reach' | 'parry-grace' }
  | { kind: 'just-dodge' }
  | { kind: 'charge-parry'; guard: StrikeGuard }
  /** response: 투사체는 되돌려 보내고(reflect), 근접은 적이 받아친 것을 겪고(melee), 부채꼴은 그대로(none). */
  | { kind: 'perfect-parry'; guard: StrikeGuard; response: 'reflect' | 'melee' | 'none'; multi: boolean }
  | { kind: 'guard'; guard: StrikeGuard }
  | { kind: 'hit' };

/** (dx, dy)가 바닥 타원 안인지. */
const insideEllipse = (dx: number, dy: number, radius: { x: number; y: number }): boolean =>
  (dx / radius.x) ** 2 + (dy / radius.y) ** 2 <= 1;

/**
 * 몸이 겹칠 만큼 가까운 근접·부채꼴 공격은 조준 방향이 흔들리므로 정면에서 온 것으로 친다(BLOCK.overlapGuard).
 * 등 뒤(막기 부채꼴의 정반대 부채꼴)에 선 적은 빼되, 스쳐 지나가는 돌진과 앞뒤를 가릴 수 없게 포개진 몸은 그대로 정면이다.
 */
function overlapsFront(enemy: StrikeEnemy, hero: Pick<StrikeHero, 'x' | 'y' | 'dir'>): boolean {
  const dx = enemy.x - hero.x, dy = enemy.y - hero.y;
  if (!insideEllipse(dx, dy, BLOCK.overlapGuard)) return false;
  return enemy.charging || insideEllipse(dx, dy, BLOCK.overlapCore) || !isAttackInGuardDirection(hero.dir, -dx, -dy);
}

/** 공격이 들어온 방향과 막기 부채꼴 판정, 밀어낼 방향. */
export function strikeGuard(hit: EnemyHit | undefined, enemy: StrikeEnemy, hero: Pick<StrikeHero, 'x' | 'y' | 'dir'>): StrikeGuard {
  const sourceX = hit ? hero.x - hit.dx : enemy.x;
  const awayX = sourceX >= hero.x ? -1 : 1;
  const awayY = Math.sign(hero.y - enemy.y) * 0.25;
  const enemyPushX = Math.sign(enemy.x - hero.x) || -awayX;
  const enemyPushY = Math.sign(enemy.y - hero.y) * 0.25;
  const parryKind = hitParryKind(hit);
  const overlapping = parryKind !== 'projectile' && overlapsFront(enemy, hero);
  const front = attackVector(hero.dir);
  const fromX = overlapping ? front.x : hit ? -hit.dx : enemy.x - hero.x;
  const fromY = overlapping ? front.y : hit ? -hit.dy : enemy.y - hero.y;
  return {
    parryKind,
    ranged: parryKind === 'projectile',
    overlapping,
    fromX,
    fromY,
    inFront: isAttackInGuardDirection(hero.dir, fromX, fromY),
    awayX,
    awayY,
    enemyPushX,
    enemyPushY,
    pass: enemy.charging && enemy.elite ? 'straight' : undefined,
  };
}

/**
 * 판정 순서: 저스트 회피 → 회피 무적 → 닿지 않음 → 차지 패링 → 정밀 패링(동시 다중 타격 포함) → 불완전 막기
 * → 패링 직후 보호 → 맞음.
 */
export function strikeOutcome(input: StrikeInput): StrikeOutcome {
  const { now, hit, enemy, hero, reaches } = input;
  // 공격이 닿기 직전에 피했고, 피하지 않았다면 맞았을 자리였으면 저스트 회피다.
  if (!hero.justDodged && enemy.lastStrikeAt !== undefined
    && isJustDodge(hero.dodgeStartedAt, enemy.lastStrikeAt, hero.justDodgeWindow)
    && reaches(hero.dodgeOrigin.x, hero.dodgeOrigin.y)) {
    return { kind: 'just-dodge' };
  }
  if (now < hero.invulnerableUntil) return { kind: 'miss', reason: 'invulnerable' };
  if (!reaches(hero.x, hero.y)) return { kind: 'miss', reason: 'out-of-reach' };

  const guard = strikeGuard(hit, enemy, hero);
  if (isUnboundActive(now, hero.unboundUntil, guard.inFront)) return { kind: 'charge-parry', guard };

  // 진홍 안광 강공격(chargeOnly)은 차지 패링 또는 회피로만 막을 수 있다.
  if (hit?.chargeOnly) {
    if (now < hero.parryGraceUntil) return { kind: 'miss', reason: 'parry-grace' };
    return { kind: 'hit' };
  }

  let grade = gradeParry(hero.blocking, now - hero.parryStartedAt, guard.inFront, hero.perfectWindowMs);
  let multi = false;
  // 같은 프레임·초근접(<=multiParryGraceMs) 동시 다중 타격은 공격·회피로 바꾸지 않고 막기를 유지할 때만 연쇄로 받아친다.
  const sameEnemyRepeat = !guard.ranged && !hit?.remoteParry && hero.parriedBefore;
  const inParryStance = !hero.attacking && hero.dodgeProgress === 1
    && (hero.blocking || now < hero.guardDeflectUntil || now < hero.guardPoseUntil);
  if (grade === 'none' && !sameEnemyRepeat && guard.inFront && inParryStance && now <= hero.parryMultiUntil) {
    grade = 'perfect';
    multi = true;
  }
  if (grade === 'perfect') {
    const response = guard.ranged && hit ? 'reflect' : guard.parryKind === 'melee' ? 'melee' : 'none';
    return { kind: 'perfect-parry', guard, response, multi };
  }
  if (grade === 'imperfect') return { kind: 'guard', guard };
  // 직전 패링 직후 짧은 보호 시간 안의 동시 피격은 피해만 막아 준다(새 패링 입력은 위에서 이미 우선 처리됨).
  if (now < hero.parryGraceUntil) return { kind: 'miss', reason: 'parry-grace' };
  return { kind: 'hit' };
}
