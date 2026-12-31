import { BLOCK } from '../../../config.ts';
import { ASH_SLOW, CORROSION_MARK } from '../../../combat/monsterTypes.ts';
import { imperfectGuardDamage, recoverInternal, stepInternalHeal } from '../../../combat/parry.ts';
import { resonanceTaken, type ResonancePower } from '../../../combat/resonance.ts';
import { mitigate, type DerivedStats } from '../../../entities/attributes.ts';
import { blessedTaken } from '../../../entities/npcCombat.ts';
import { CONSUMABLE_BUFFS } from '../../../items/inventory.ts';
import { herbBonus } from '../../../story/restPoints.ts';

/** 받는 피해를 줄이거나 늘리는 것들: 방어력(DEF), 공명, 축복 */
export interface TakenScales {
  derived: DerivedStats;
  resonating: boolean;
  power: ResonancePower;
  blessed: boolean;
}

/** 방어력(DEF) → 공명 → 축복 순서로 줄인 피해 (잿빛 반점은 넣지 않는다: 불완전 막기의 내상은 반점과 상관없다). */
export function mitigatedTaken(damage: number, scales: TakenScales): number {
  return blessedTaken(resonanceTaken(mitigate(Math.round(damage), scales.derived), scales.resonating, scales.power), scales.blessed);
}

/**
 * 주인공이 맞을 때 남는 상태 (11단계 ⑤). Phaser를 모르는 순수 상태라 Node 테스트로 확인한다.
 *  - 내상: 불완전 막기로 줄어든 회복 가능 체력, 회복이 시작되는 시각, 초당 회복의 소수 누적
 *  - 둔화: 끝나는 시각과 이동 속도 배율 (나방 가루·잿빛 반점·부식/진흙 웅덩이·물기둥)
 *  - 잿빛 반점: 받는 피해가 늘어나는 동안
 *  - 약초 기운: 치유소에서 받은 최대 체력 보너스 (처음 정통으로 맞을 때 사라진다)
 * 체력 자체와 그림·알림·밀려남은 장면이 맡는다.
 */
export class HeroHurt {
  internalDamage = 0;
  internalHealAt = 0;
  internalHealCarry = 0;
  /** 장신구 패시브의 내상 회복 효율 배율 (기본 1) */
  rallyBonusScale = 1;
  slowedUntil = 0;
  slowSpeedScale = ASH_SLOW.speedScale;
  corrosionMarkUntil = 0;
  /** 벼림 숫돌 버프 만료 시각 */
  whetstoneUntil = 0;
  /** 부동 연고 둔화 저항 만료 시각 */
  steadyUntil = 0;
  herb = 0;

  whetstoneActive(time: number): boolean {
    return time < this.whetstoneUntil;
  }

  steadyActive(time: number): boolean {
    return time < this.steadyUntil;
  }

  whetstoneDamageScale(time: number): number {
    return this.whetstoneActive(time) ? CONSUMABLE_BUFFS.whetstone.damageScale : 1;
  }

  whetstoneStaggerScale(time: number): number {
    return this.whetstoneActive(time) ? CONSUMABLE_BUFFS.whetstone.staggerScale : 1;
  }

  applyWhetstone(time: number): void {
    this.whetstoneUntil = Math.max(this.whetstoneUntil, time + CONSUMABLE_BUFFS.whetstone.durationMs);
  }

  applySteady(time: number): void {
    this.cure();
    this.steadyUntil = Math.max(this.steadyUntil, time + CONSUMABLE_BUFFS.steady.durationMs);
  }

  slowed(time: number): boolean {
    return time < this.slowedUntil;
  }

  /** 지금 걷는 속도에 곱할 둔화 배율 (둔화가 아니면 1) */
  speedScale(time: number): number {
    return this.slowed(time) ? this.slowSpeedScale : 1;
  }

  marked(time: number): boolean {
    return time < this.corrosionMarkUntil;
  }

  /** 정통으로 맞은 피해: 방어력·공명·축복으로 줄이고, 잿빛 반점이 있으면 늘린다. */
  taken(time: number, damage: number, scales: TakenScales): number {
    const base = mitigatedTaken(damage, scales);
    return this.marked(time) ? Math.round(base * CORROSION_MARK.takenScale) : base;
  }

  clearInternal(): void {
    this.internalDamage = 0;
    this.internalHealCarry = 0;
  }

  /** 불완전 막기: 줄인 피해의 일부를 내상으로 입는다 (쓰러지지는 않는다). 줄어든 체력과 입은 양을 돌려준다. */
  guardInternal(time: number, mitigated: number, hp: number, maxHp: number): { applied: number; nextHp: number } {
    const result = imperfectGuardDamage(mitigated, hp);
    if (result.applied > 0) {
      this.internalDamage = Math.min(maxHp - result.nextHp, this.internalDamage + result.applied);
      this.internalHealAt = time + BLOCK.internalHealDelayMs;
      this.internalHealCarry = 0;
    }
    return result;
  }

  /** 벤 칼·정밀 패링·차지 패링의 보상: 내상 중 amount만큼 곧바로 체력으로 되돌린다. */
  recover(hp: number, maxHp: number, amount: number): { hp: number; recovered: number } {
    if (this.internalDamage <= 0) return { hp, recovered: 0 };
    const healed = recoverInternal(hp, maxHp, this.internalDamage, amount);
    if (healed.recovered <= 0) return { hp, recovered: 0 };
    this.internalDamage = healed.internal;
    return { hp: healed.hp, recovered: healed.recovered };
  }

  /** 대기 시간이 지난 내상을 서서히 체력으로 되돌린다. 체력이나 내상이 바뀌었으면 changed */
  stepHeal(hp: number, maxHp: number, time: number, dtSec: number): { hp: number; changed: boolean } {
    if (this.internalDamage <= 0) return { hp, changed: false };
    const next = stepInternalHeal(hp, maxHp, this.internalDamage, this.internalHealCarry, time, this.internalHealAt, dtSec * this.rallyBonusScale);
    const changed = next.hp !== hp || next.internal !== this.internalDamage;
    this.internalDamage = next.internal;
    this.internalHealCarry = next.carry;
    return { hp: next.hp, changed };
  }

  /** 내상은 잃은 체력보다 클 수 없다 (HUD를 그리기 전에 맞춘다). */
  capInternal(hp: number, maxHp: number): void {
    this.internalDamage = Math.min(this.internalDamage, Math.max(0, maxHp - hp));
  }

  /** 잿빛 나방의 가루: 시간을 새로 잰다. 이번에 새로 느려졌으면 true (부동 연고 저항 중이면 무시) */
  ashDust(time: number): boolean {
    if (this.steadyActive(time)) return false;
    const fresh = !this.slowed(time);
    this.slowSpeedScale = ASH_SLOW.speedScale;
    this.slowedUntil = time + ASH_SLOW.durationMs;
    return fresh;
  }

  /**
   * 잿빛 반점: 받는 피해가 늘고 느려진다(다시 맞으면 시간만 새로 잰다).
   * 이미 더 강한 둔화(나방 가루·진흙)가 걸려 있으면 그쪽을 남긴다. 반점이 이번에 새로 번졌으면 true
   */
  corrode(time: number): boolean {
    const fresh = !this.marked(time);
    this.corrosionMarkUntil = time + CORROSION_MARK.durationMs;
    if (!this.steadyActive(time) && (!this.slowed(time) || this.slowSpeedScale >= CORROSION_MARK.speedScale)) {
      this.slowSpeedScale = CORROSION_MARK.speedScale;
      this.slowedUntil = Math.max(this.slowedUntil, time + CORROSION_MARK.durationMs);
    }
    return fresh;
  }

  /** 웅덩이·물기둥: 배율을 바꾸고 남은 시간은 더 긴 쪽을 남긴다. 이번에 새로 느려졌으면 true */
  slow(time: number, scale: number, ms: number): boolean {
    if (this.steadyActive(time)) return false;
    const fresh = !this.slowed(time);
    this.slowSpeedScale = scale;
    this.slowedUntil = Math.max(this.slowedUntil, time + ms);
    return fresh;
  }

  /** 해독초·치료: 둔화를 푼다. */
  cure(): void {
    this.slowedUntil = 0;
    this.slowSpeedScale = ASH_SLOW.speedScale;
  }

  /** 흰 꽃 정화(미렐): 둔화와 잿빛 반점을 함께 지운다. */
  cleanse(): void {
    this.cure();
    this.corrosionMarkUntil = 0;
  }

  /** 약초 기운을 붙인다(치유소, 맵을 옮겨 이어 받을 때). 보너스 양을 돌려준다. */
  grantHerb(baseMaxHp: number): number {
    this.herb = herbBonus(baseMaxHp);
    return this.herb;
  }

  /** 레벨이 올라 기본 최대 체력이 바뀌면 약초 기운의 양도 다시 잰다(없으면 그대로 0). */
  rescaleHerb(baseMaxHp: number): number {
    if (this.herb) this.herb = herbBonus(baseMaxHp);
    return this.herb;
  }

  /** 정통으로 맞음: 내상이 사라진다. */
  hit(): void {
    this.clearInternal();
  }

  /**
   * 랠리(공격적 회수): 보스전·전투 중 정통 피격 피해의 일부를 회복 가능한 내상으로 남겨
   * 맞았을수록 정밀 패링·반격으로 파고들어 체력을 되찾는 리스크-리턴을 만든다.
   */
  rallyFromHit(time: number, taken: number, hp: number, maxHp: number, ratio = 0.35): number {
    if (taken <= 0 || hp <= 0) {
      this.clearInternal();
      return 0;
    }
    const rally = Math.min(Math.max(0, maxHp - hp), Math.max(1, Math.round(taken * ratio)));
    this.internalDamage = rally;
    this.internalHealAt = time + BLOCK.internalHealDelayMs;
    this.internalHealCarry = 0;
    return rally;
  }

  /** 정밀 패링·반격 일섬·브레이크 일섬 성공 시 되돌려 받을 내상 회수량 */
  rallyRecoverAmount(kind: 'parry' | 'chainBreak' | 'counter' | 'breakFinisher'): number {
    if (this.internalDamage <= 0) return 0;
    const base = kind === 'parry'
      ? Math.max(BLOCK.internalHealOnParry, Math.ceil(this.internalDamage * 0.45))
      : Math.max(BLOCK.internalHealOnHit * 3, Math.ceil(this.internalDamage * 0.7));
    return Math.min(this.internalDamage, Math.ceil(base * this.rallyBonusScale));
  }

  /** 약초 기운을 잃는다. 있었으면 true */
  loseHerb(): boolean {
    if (!this.herb) return false;
    this.herb = 0;
    return true;
  }

  /** 치유소 침대·에일라의 치료: 약초 기운을 붙이고 내상과 둔화를 푼다. */
  clinic(baseMaxHp: number): number {
    this.clearInternal();
    this.cure();
    return this.grantHerb(baseMaxHp);
  }
}
