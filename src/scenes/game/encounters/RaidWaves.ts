// 1장 습격 「꺼져 가는 등불」의 무리 (docs/refactor-plan.md 8단계 ①).
// 지금 단계에 이 맵에 나올 권속이 있고 살아 있는 권속이 없으면 다음 떼를 부른다(story/chapterOne.ts raidSpawns).
// 보스(부식의 집행자)는 경고를 띄운 뒤 장면이 부르고, 밖에서 들어온 주인공이 멀리 있으면 다가오기를 기다린다.
import { MONSTERS } from '../../../combat/monsterTypes.ts';
import { withParticle } from '../../../core/particle.ts';
import { bossEntry, withinApproach } from '../../../combat/encounterFlow.ts';
import { raidSpawns, raidSpawnsAnyStep } from '../../../story/chapterOne.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class RaidWaves<E> implements Encounter<E> {
  /** 습격이 부른 권속 (축제 연출에서 넘겨받은 첫 무리와 보스 포함) */
  readonly enemies = new Set<E>();
  /** 보스 차례인데 주인공이 다가오기를 기다리는 중 */
  awaiting = false;
  private readonly host: EncounterHost<E>;

  constructor(host: EncounterHost<E>) {
    this.host = host;
  }

  /** 장면을 만들 때: 밖에서 들어왔으면 보스는 다가오기를 기다린다 */
  built(): void {
    this.sync(false);
  }

  questsChanged(): void {
    if (this.host.hero() && !this.awaiting) this.sync(true);
  }

  update(): void {
    if (!this.awaiting) return;
    const hero = this.host.hero();
    if (!hero || !this.host.heroAlive() || this.host.bossWarning() || this.host.bossPresent()) return;
    const bossPoint = raidSpawns(this.host.quests(), this.host.mapId).find(s => s.boss);
    if (!bossPoint) this.awaiting = false;
    else if (withinApproach(hero, bossPoint)) {
      this.awaiting = false;
      this.sync(true);
    }
  }

  owns(enemy: E): boolean {
    return this.enemies.has(enemy);
  }

  /** 다른 곳(축제 연출, 보스 경고)에서 부른 적을 습격 무리로 넘겨받는다 */
  adopt(enemy: E): void {
    this.enemies.add(enemy);
  }

  /**
   * 습격의 다음 무리. 장면을 만들 때(announce false)와 퀘스트 단계가 바뀔 때(true) 부른다.
   * 살아 있는 권속이 있거나 보스 경고가 도는 중이면 아무것도 하지 않는다.
   */
  sync(announce = true): void {
    const host = this.host;
    // 축제 연출 동안에는 싸울 무리를 내지 않는다(연출이 끝나면 광장을 다시 열면서 나온다).
    if (host.holdSpawns()) return;
    if ([...this.enemies].some(e => host.fighting(e)) || host.bossWarning()) return;
    const spawns = raidSpawns(host.quests(), host.mapId);
    if (spawns.length === 0) {
      this.awaiting = false;
      return;
    }
    const bossPoint = spawns.find(s => s.boss);
    if (bossPoint) {
      const hero = host.hero();
      if (!hero || !host.heroAlive()) return;
      const entry = bossEntry({
        announce,
        awaiting: this.awaiting,
        arrived: host.arrived(),
        distance: Math.hypot(hero.x - bossPoint.x, hero.y - bossPoint.y),
      });
      if (entry === 'hold') return;
      this.awaiting = entry === 'await';
      if (entry === 'warn') {
        host.warnBoss(spawns, MONSTERS[bossPoint.key].name, {
          entrance: () => `${withParticle(MONSTERS[bossPoint.key].name, '이/가')} 결계를 치고 길을 막아선다!`,
          spawned: enemy => this.adopt(enemy),
        });
      }
      return;
    }
    for (const point of spawns) this.enemies.add(host.spawn(point));
    if (announce) host.callout('권속이 몰려온다!');
  }
}

export const RAID_WAVES_ENCOUNTER: EncounterDefinition<Enemy, RaidWaves<Enemy>> = {
  id: 'village-raid',
  preloadSpawns: raidSpawnsAnyStep,
  create: host => new RaidWaves(host),
};
