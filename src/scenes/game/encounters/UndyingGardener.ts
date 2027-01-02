// 3장 메인 3 「시들지 않는 정원」의 중간 보스 정원지기 (docs/refactor-plan.md 8단계 ③).
// 사당 앞마당(정해 둔 결계 자리)에 들어서면 연못 기슭에서 솟아오른다. 이 사건이 맡는 것:
// 깨어나기, 2페이즈와 회복 시도 때 기어 올라오는 물풀 덩굴이(다시 나오지 않고 정원지기와 함께 풀어진다),
// 비 장막 동안 고이는 젖은 땅, 기술의 그림(연못골 연출의 GardenSkills), 쓰러질 때의 무너짐.
// 기술 규칙은 combat/undyingGardener.ts와 bosses/UndyingGardenerSkills.ts, 주인공이 받는 피해는 hero/GroundHazards.ts.
import { insideArena } from '../../../combat/bossArena.ts';
import { withParticle } from '../../../core/particle.ts';
import { GARDENER_LEVEL } from '../../../combat/monsterLevel.ts';
import { GARDENER, creepersToSpawn } from '../../../combat/undyingGardener.ts';
import { CREEPER_LEVEL, GARDEN_CREEPER_POINTS, gardenerActive } from '../../../story/chapterThree.ts';
import { CHANNELS, CHANNEL_ORDER, GARDEN_ARENA, GARDEN_POOLS, GARDENER_RISE, SHRINE_WELL, WILTED_FLOWER } from '../../../world/pondVillage.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class UndyingGardener implements Encounter<Enemy> {
  /** 정원지기의 부름으로 올라온 물풀 덩굴이 */
  readonly creepers = new Set<Enemy>();
  /** 싸우는 정원지기 */
  private gardener?: Enemy;
  /** 비 장막 동안 다음 젖은 땅이 고이는 시각 (게임 시계) */
  private downpourPuddleAt = 0;
  private now = 0;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  update(now: number): void {
    this.now = now;
    const host = this.host;
    const hero = host.hero();
    if (hero && !host.bossWarning() && !host.bossPresent() && host.heroAlive() && !host.cutscene() && !host.talking()
      && gardenerActive(host.quests(), host.mapId) && !host.midBossAlive() && insideArena(GARDEN_ARENA, hero.x, hero.y)) {
      // 정원지기의 결계는 연못 남쪽 앞마당에 정해 둔 자리다(위쪽 끝이 연못 기슭에 닿는다).
      // 정원지기는 연못 기슭에서 솟아오르고, 앞마당에 고인 물 사이를 옮겨 다닌다.
      host.warnBoss([{ key: 'undying-gardener', ...GARDENER_RISE, level: GARDENER_LEVEL, boss: true, midBoss: 'undying-gardener' }], GARDENER.name, {
        arena: GARDEN_ARENA,
        rise: true,
        entrance: boss => `${withParticle(boss.stats.name, '이/가')} 연못 물을 끌어올리며 일어선다! 앞마당 여기저기에 물이 고인다`,
        phaseTwo: boss => {
          host.callout(`${boss.stats.name}의 몸이 출렁인다! 연못 기슭에서 물풀 덩굴이가 더 기어 올라온다`);
          this.spawnCreepers(GARDENER.phaseTwoCreepers);
          host.shake(300, 0.008);
        },
        spawned: enemy => {
          this.gardener = enemy;
          const skills = enemy.skillsOf('undying-gardener');
          if (skills) skills.pools = GARDEN_POOLS;
        },
      });
      host.callout('연못 물이 발치로 밀려온다… 묶인 사람들이 웃으며 "아프지 않아… 쉬어…" 하고 속삭인다');
    }
    // 비 장막이 내리는 동안 주인공 둘레에 젖은 땅이 이어서 고인다.
    const gardener = this.gardener;
    if (gardener?.character.alive && now < (gardener.skillsOf('undying-gardener')?.downpourUntil ?? 0) && now >= this.downpourPuddleAt) {
      this.addDownpourPuddle(now);
      this.downpourPuddleAt = now + GARDENER.downpour.puddleEveryMs;
    }
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.gardener || this.creepers.has(enemy);
  }

  /**
   * 회복 시도, 비 장막, 들킴은 여기서 다 맡는다. 물방울 비와 물기둥은 그림만 그리고, 맞은 뒤는 장면이 본다(false).
   */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy.midBoss !== 'undying-gardener') return false;
    const host = this.host;
    const skills = host.stage('gardenSkills');
    const cast = enemy.skillsOf('undying-gardener')?.casting;
    if (kind === 'heal') {
      skills?.failedHeal(CHANNEL_ORDER.map(id => {
        const path = CHANNELS[id].path;
        return { ...path[path.length - 1]! };
      }), now);
      host.callout('정원지기가 연못 물을 부른다… 막힌 물길에서는 진흙과 물풀만 흘러내린다');
      this.spawnCreepers(GARDENER.heal.creepers, now);
      return true;
    }
    if (kind === 'downpour') {
      host.callout('굵은 비가 쏟아진다! 정원지기의 얼굴에서 흰 꽃잎만 빛난다');
      host.shake(260, 0.004);
      for (let i = 0; i < GARDENER.downpour.puddles; i++) this.addDownpourPuddle(now);
      this.downpourPuddleAt = now + GARDENER.downpour.puddleEveryMs;
      return true;
    }
    if (kind === 'rain' && cast?.drops) skills?.splash(cast.lastDrop ? [cast.lastDrop] : cast.drops, now);
    if (kind === 'pillar' && cast?.ripples) {
      skills?.spouts(cast.ripples.decoys, now);
      host.shake(260, 0.009);
    }
    if (kind === 'found') {
      host.callout('찾았다! 솟자마자 들킨 정원지기가 비틀거린다');
      return true;
    }
    return false;
  }

  defeated(enemy: Enemy, now: number): void {
    if (enemy.midBoss !== 'undying-gardener') return;
    // 마지막 물줄기를 우물 쪽으로 뻗다가 흩어지고, 얼굴의 꽃잎이 이제야 시들며 우물가로 떨어진다.
    const c = enemy.character;
    this.host.stage('gardenSkills')?.collapse({ x: c.x, y: c.y }, enemy.stats.height, SHRINE_WELL, WILTED_FLOWER, now);
    // 정원지기의 부름으로 올라온 덩굴이는 물이 빠지며 함께 풀어진다.
    for (const creeper of this.creepers) if (creeper.character.alive) creeper.kill();
    this.creepers.clear();
    this.downpourPuddleAt = 0;
    this.gardener = undefined;
  }

  /** 정원지기의 부름으로 연못 기슭에서 물풀 덩굴이가 기어 올라온다 (결계 안, 다시 나오지 않는다) */
  private spawnCreepers(wanted: number, now = this.now): void {
    const host = this.host;
    const alive = [...this.creepers].filter(e => e.character.alive).length;
    const count = creepersToSpawn(wanted, alive);
    const arena = host.arena();
    const points = GARDEN_CREEPER_POINTS.filter(p => !arena || insideArena(arena, p.x, p.y));
    for (let i = 0; i < count; i++) {
      const p = points[(alive + i) % points.length] ?? GARDEN_CREEPER_POINTS[0]!;
      this.creepers.add(host.spawnStory('pondweed-creeper', p.x, p.y, CREEPER_LEVEL, 0.7));
      host.dust(p.x, p.y, 8, now, 70);
    }
    if (count > 0 && host.companionId() === 'companion-kaya') host.callout('카야: 덩굴이는 내가 맡을게! 넌 저 큰 걸!');
  }

  /** 비 장막: 주인공 둘레에 젖은 땅(조금 큰 물웅덩이)이 하나 고인다 */
  private addDownpourPuddle(now: number): void {
    const hero = this.host.hero();
    if (!hero) return;
    for (let tries = 0; tries < 6; tries++) {
      const angle = Math.random() * Math.PI * 2, r = 60 + Math.random() * 200;
      const x = hero.x + Math.cos(angle) * r, y = hero.y + Math.sin(angle) * r * 0.55;
      if (!this.host.walkable(x, y)) continue;
      this.host.puddle(x, y, now, 1.35, 5200);
      return;
    }
  }
}

export const UNDYING_GARDENER_ENCOUNTER: EncounterDefinition<Enemy, UndyingGardener> = {
  id: 'undying-gardener',
  nextArena: (quests, map) => gardenerActive(quests, map) ? GARDEN_ARENA : undefined,
  create: host => new UndyingGardener(host),
};
