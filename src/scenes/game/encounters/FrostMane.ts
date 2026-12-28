// 4장 메인 1 「행렬의 뒤」 단계 6의 정예 서리갈기 곰 (docs/story-chapter4.md "서리갈기 곰").
// 보스전이 아니다: 결계도 보스 막대도 없이, 행렬 앞(식량 수레 곁)에 다가가면 곰이 나타나고 브람과 나란히 싸운다.
// 이 사건이 맡는 것: 나타나기, 수레를 먹은 회복, 내려찍기가 브람에게 닿는 일.
// 기술 규칙은 combat/frostMane.ts, 주인공이 맞는 내려찍기는 바닥 공격 표(hero/GroundHazards.ts).
import { withinApproach } from '../../../combat/encounterFlow.ts';
import { FROST_MANE, feastHeal, insideSlam } from '../../../combat/frostMane.ts';
import { frostManeActive } from '../../../story/chapterFour.ts';
import { BEAR_RISE, FOOD_CART } from '../../../world/frostRidgeRoad.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class FrostMane implements Encounter<Enemy> {
  private bear?: Enemy;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  /** 곰과 싸우는 차례에는 고갯길 늑대가 나오지 않는다 */
  quietMap(): boolean {
    return frostManeActive(this.host.quests(), this.host.mapId);
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.bear;
  }

  update(now: number): void {
    const host = this.host;
    const hero = host.hero();
    if (this.bear || !hero || !host.heroAlive() || host.cutscene() || host.talking()
      || !frostManeActive(host.quests(), host.mapId) || !withinApproach(hero, BEAR_RISE)) return;
    // 결투 뒤 같은 방문이면 고갯길에 남은 늑대가 있을 수 있다.
    host.clearMapFoes();
    const bear = host.spawnStory('frost-mane', BEAR_RISE.x, BEAR_RISE.y, FROST_MANE.level);
    this.bear = bear;
    const skills = bear.skillsOf('frost-mane');
    skills?.start(now);
    skills?.aimCart(FOOD_CART);
    bear.wake(now);
    host.dust(BEAR_RISE.x, BEAR_RISE.y, 12, now, 90);
    host.sound?.('roar');
    host.callout(host.companionId() === 'companion-bram'
      ? '브람: 수레 냄새를 맡았다! 놈이 수레로 달려들면 앞을 막아라!'
      : '큰 짐승이 식량 수레 쪽으로 코를 킁킁댄다…');
  }

  /** 수레를 먹은 회복은 여기서 다 맡는다. 내려찍기는 브람만 여기서 보고, 주인공이 맞았는지는 장면이 본다(false). */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (!this.owns(enemy)) return false;
    if (kind === 'feast') {
      this.feast(enemy, now);
      return true;
    }
    if (kind === 'slam') this.slam(enemy, now);
    return false;
  }

  private feast({ character: c }: Enemy, now: number): void {
    const heal = feastHeal(c.maxHp);
    c.hp = Math.min(c.maxHp, c.hp + heal);
    this.host.callout(`${FROST_MANE.name}이 식량 수레를 뜯어 먹으며 기운을 차린다! 수레 앞을 막아라`);
    this.host.dust(FOOD_CART.x, FOOD_CART.y, 10, now, 90);
  }

  private slam(bear: Enemy, now: number): void {
    const { host } = this;
    const center = bear.skillsOf('frost-mane')?.casting?.center;
    host.shake(260, 0.011);
    host.sound?.('heavy');
    if (!center) return;
    host.dust(center.x, center.y, 14, now, FROST_MANE.slam.rx * 0.7);
    host.hurtCompanionIn((x, y) => insideSlam(center, x, y), center, bear.stats.damage * FROST_MANE.slam.damageScale);
  }
}

export const FROST_MANE_ENCOUNTER: EncounterDefinition<Enemy, FrostMane> = {
  id: 'frost-mane',
  // 결투 뒤 같은 방문에서 단계 6이 되기도 하므로, 고갯길이면 언제나 미리 불러 둔다.
  preloadSpawns: (quests, map) => map === 'frost-ridge-road' && quests['refugee-column']?.status !== 'done' ? [{ key: 'frost-mane' }] : [],
  create: host => new FrostMane(host),
};
