// 4장 메인 1 「행렬의 뒤」 단계 6의 중간 보스 서리갈기 곰 (docs/story-chapter4.md "서리갈기 곰").
// 행렬의 앞(결계 안에 식량 수레가 든다)에 들어서면 곰이 솟아오른다. 손님 동료 브람이 함께 싸운다.
// 이 사건이 맡는 것: 깨어나기, 수레를 먹은 회복, 포효로 부르는 서리 늑대(다시 나오지 않고 곰과 함께 흩어진다),
// 내려찍기가 브람에게 닿는 일. 기술 규칙은 combat/frostMane.ts와 적(Enemy)의 bear 상태,
// 주인공이 맞는 내려찍기는 장면의 onBossHazard.
import { withinApproach } from '../../../combat/encounterFlow.ts';
import { FROST_MANE, feastHeal, insideSlam, insideSlamOuterRing } from '../../../combat/frostMane.ts';
import { insideArena } from '../../../combat/bossArena.ts';
import { frostManeActive } from '../../../story/chapterFour.ts';
import { BEAR_ARENA, BEAR_RISE, FOOD_CART } from '../../../world/frostRidgeRoad.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 포효에 달려오는 서리 늑대의 레벨과, 곰 둘레에서 나타나는 자리 */
export const BEAR_WOLF_LEVEL = 19;
const WOLF_OFFSETS = [{ x: -260, y: -120 }, { x: 240, y: 130 }, { x: -200, y: 160 }, { x: 260, y: -110 }] as const;

export class FrostMane implements Encounter<Enemy> {
  /** 포효에 달려온 서리 늑대 */
  readonly wolves = new Set<Enemy>();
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
    return enemy === this.bear || this.wolves.has(enemy);
  }

  update(): void {
    const host = this.host;
    const hero = host.hero();
    if (this.bear || !hero || host.bossWarning() || host.bossPresent() || !host.heroAlive() || host.cutscene() || host.talking()
      || host.midBossAlive() || !frostManeActive(host.quests(), host.mapId) || !withinApproach(hero, BEAR_ARENA)) return;
    host.warnBoss([{ key: 'frost-mane', ...BEAR_RISE, level: FROST_MANE.level, boss: true, midBoss: 'frost-mane' }], FROST_MANE.name, {
      arena: BEAR_ARENA,
      rise: true,
      entrance: () => `${FROST_MANE.name}이 눈을 털며 일어선다! 갈기에 서리가 엉겨 있다`,
      spawned: enemy => {
        this.bear = enemy;
        enemy.skillsOf('frost-mane')?.aimCart(FOOD_CART);
      },
    });
    host.clearMapFoes();
    host.callout(host.companionId() === 'companion-bram'
      ? '브람: 짐승이 식량 수레 냄새를 맡았다. 앞을 막아라. 뒤는 내가 본다.'
      : '눈밭 너머에서 큰 짐승이 식량 수레 쪽으로 코를 킁킁댄다…');
  }

  /**
   * 수레를 먹은 회복과 포효(늑대 부르기)는 여기서 다 맡는다. 내려찍기는 브람만 여기서 보고,
   * 주인공이 맞았는지는 장면이 본다(false).
   */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy.midBoss !== 'frost-mane') return false;
    const host = this.host;
    const c = enemy.character;
    if (kind === 'feast') {
      const heal = feastHeal(c.maxHp);
      c.hp = Math.min(c.maxHp, c.hp + heal);
      host.callout(`${FROST_MANE.name}이 식량 수레에 머리를 박고 먹는다! (체력 +${heal}) 수레 앞을 막아야 한다`);
      host.dust(FOOD_CART.x, FOOD_CART.y, 10, now, 90);
      return true;
    }
    if (kind === 'bear-roar') {
      host.callout(`${FROST_MANE.name}이 포효한다! 눈보라 속에서 서리 늑대가 달려온다`);
      host.shake(320, 0.01);
      host.sound?.('roar');
      this.callWolves(enemy, now);
      if (host.companionId() === 'companion-bram') host.callout('브람: 늑대는 내가 맡는다! 넌 곰만 봐라!');
      return true;
    }
    if (kind === 'slam') {
      const cast = enemy.skillsOf('frost-mane')?.casting;
      const center = cast?.center;
      const outer = !!cast?.outerFired;
      host.shake(outer ? 210 : 260, outer ? 0.008 : 0.011);
      host.sound?.('heavy');
      if (center) {
        host.dust(center.x, center.y, outer ? 10 : 14, now, outer ? FROST_MANE.slam.outerRx * 0.72 : FROST_MANE.slam.rx * 0.7);
        host.hurtCompanionIn(
          (x, y) => (outer ? insideSlamOuterRing(center, x, y) : insideSlam(center, x, y)),
          center,
          enemy.stats.damage * (outer ? FROST_MANE.slam.outerDamageScale : FROST_MANE.slam.damageScale),
        );
      }
      return false;
    }
    return false;
  }

  defeated(enemy: Enemy): void {
    if (enemy !== this.bear) return;
    // 곰이 쓰러지면 포효에 달려온 늑대는 꼬리를 말고 흩어진다.
    for (const wolf of this.wolves) if (wolf.character.alive) wolf.kill();
    this.wolves.clear();
    this.bear = undefined;
  }

  /** 포효: 곰 둘레(결계 안, 걸을 수 있는 자리)에 서리 늑대 wolves마리 */
  private callWolves(bear: Enemy, now: number): void {
    const host = this.host;
    const arena = host.arena() ?? BEAR_ARENA;
    const c = bear.character;
    let made = 0;
    for (const offset of WOLF_OFFSETS) {
      if (made >= FROST_MANE.roar.wolves) break;
      const x = c.x + offset.x, y = c.y + offset.y;
      if (!insideArena(arena, x, y) || !host.walkable(x, y)) continue;
      this.wolves.add(host.spawnStory('frost-wolf', x, y, BEAR_WOLF_LEVEL, 0.7));
      host.dust(x, y, 8, now, 70);
      made++;
    }
  }
}

export const FROST_MANE_ENCOUNTER: EncounterDefinition<Enemy, FrostMane> = {
  id: 'frost-mane',
  // 결투 뒤 같은 방문에서 단계 6이 되기도 하므로, 고갯길이면 언제나 미리 불러 둔다(그림은 고갯길 늑대와 같다).
  preloadSpawns: (_quests, map) => map === 'frost-ridge-road' ? [{ key: 'frost-mane' }, { key: 'frost-wolf' }] : [],
  create: host => new FrostMane(host),
};
