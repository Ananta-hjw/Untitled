import { ABSORB } from '../../../combat/absorb.ts';
import { addResonanceParts } from '../../../combat/parry.ts';
import { chargeOnParry, maxCharge, type ResonancePower } from '../../../combat/resonance.ts';
import type { MonsterKind } from '../../../combat/monsterTypes';
import type { HeroCombat, Spot } from './HeroCombat';

export interface HeroGainsHost extends Pick<HeroCombat, 'player' | 'hurt' | 'absorb' | 'passives'> {
  /** 잔광을 되찾기 전: 공명 구슬에 금이 가 있어 차지 않는다 (story/afterglow.ts) */
  readonly cracked: boolean;
  /** 담을 수 있는 흡수 단수의 한계 (잔광을 되찾기 전에는 낮다) */
  absorbCap(max: number): number;
  readonly resonancePower: ResonancePower;
  resonanceCharge(): number;
  setResonanceCharge(charge: number): void;
  /** 싸운 자리(월드 좌표)에서 HUD의 구슬로 빨려 드는 조각을 띄운다 */
  showOrb(at: Spot, charge: number): void;
}

/** 잘 싸워서 얻는 것: 공명 조각, 칼에 담는 힘, 내상 회수. 막기·칼질·일섬이 함께 쓴다. */
export class HeroGains {
  private readonly host: HeroGainsHost;

  constructor(host: HeroGainsHost) {
    this.host = host;
  }

  /** 정밀 패링: 정해진 만큼 차고, 더 얹는 조각(bonus + 장신구 패시브)이 있으면 함께 찬다 */
  resonanceOnParry(at: Spot, bonus = 0): void {
    const extra = bonus + (this.host.passives?.resonanceGainBonus ?? 0);
    this.charge(at, chargeOnParry(this.host.resonanceCharge(), this.host.resonancePower), extra);
  }

  /** 공명 조각을 parts개 얻는다 */
  resonance(at: Spot, parts: number): void {
    this.charge(at, this.host.resonanceCharge(), parts);
  }

  /** 막아 낸 적의 힘(속성)을 칼에 tiers단 담는다 */
  power(kind: MonsterKind | undefined, tiers: number): void {
    this.host.absorb.gain(kind, tiers, this.host.absorbCap(ABSORB.maxTier));
  }

  /** 쌓인 내상 중 amount만큼 체력으로 되돌린다. 되돌린 양을 돌려준다. */
  rally(amount: number): number {
    const { player, hurt } = this.host;
    const healed = hurt.recover(player.hp, player.maxHp, amount);
    player.hp = healed.hp;
    return healed.recovered;
  }

  /** 쌓인 내상을 모두 되돌린다 (차지 패링) */
  rallyAll(): number {
    const { player, hurt } = this.host;
    const recovered = this.rally(hurt.internalDamage);
    hurt.capInternal(player.hp, player.maxHp);
    return recovered;
  }

  private charge(at: Spot, base: number, parts: number): void {
    const { host } = this;
    if (host.cracked) return;
    const before = host.resonanceCharge();
    const after = addResonanceParts(base, parts, maxCharge(host.resonancePower));
    host.setResonanceCharge(after);
    if (after > before) host.showOrb(at, after);
  }
}
