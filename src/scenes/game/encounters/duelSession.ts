// 비살상 결투(브람·루안)가 함께 쓰는 체력 바닥과 승패 판정 도우미.
// Phaser에 의존하지 않아 Node 테스트에서 직접 검증한다.
import { duelFloor, duelOutcome, heroDuelFloor, type DuelOutcome } from '../../../combat/bramDuel.ts';
import type { EncounterHost } from './Encounter';

export interface DuelFighter {
  readonly character: {
    readonly hp: number;
    readonly maxHp: number;
    hpFloor?: number;
  };
}

export class DuelSession<E extends DuelFighter> {
  private foe?: E;
  private heroFloor = 0;
  private foeFloor = 0;

  get active(): E | undefined {
    return this.foe;
  }

  owns(enemy: E): boolean {
    return enemy === this.foe;
  }

  /** 상대가 일어섰을 때 양쪽의 체력 바닥을 함께 건다 */
  begin(host: EncounterHost<E>, enemy: E): void {
    this.foe = enemy;
    this.foeFloor = duelFloor(enemy.character.maxHp);
    enemy.character.hpFloor = this.foeFloor;
    const hero = host.heroHealth();
    this.heroFloor = heroDuelFloor(hero.hp, hero.maxHp);
    host.setHeroFloor(this.heroFloor);
  }

  /** 한쪽이라도 바닥에 닿았으면 승패를 돌려준다 */
  check(host: EncounterHost<E>): DuelOutcome | undefined {
    if (!this.foe) return undefined;
    const hero = host.heroHealth();
    return duelOutcome({ hp: hero.hp, floor: this.heroFloor }, { hp: this.foe.character.hp, floor: this.foeFloor });
  }

  /** 결투를 끝내고 바닥을 푼다. 이전에 걸려 있던 상대를 돌려준다(없으면 undefined) */
  end(host: EncounterHost<E>): E | undefined {
    const foe = this.foe;
    if (!foe) return undefined;
    this.foe = undefined;
    this.heroFloor = 0;
    this.foeFloor = 0;
    host.setHeroFloor(0);
    return foe;
  }

  /** 주인공이 쓰러졌거나 장면이 파괴될 때 바닥을 푼다 */
  clear(host: EncounterHost<E>, forceFloorReset = false): void {
    if (this.foe || forceFloorReset) host.setHeroFloor(0);
    this.foe = undefined;
    this.heroFloor = 0;
    this.foeFloor = 0;
  }
}
