// 5장 메인 2 「흐려진 샘」의 중간 보스 거듭 피어나는 수련 어미 (docs/story-chapter5.md "5장의 싸움과 싸움 특징").
// 샘의 근원 연못 남쪽 앞마당(정해 둔 결계 자리)에 들어서면 연못 기슭에서 솟아오른다. 이 사건이 맡는 것:
// 깨어나기, 봉오리 낳기(연못가에 봉오리를 심고, bloomMs 동안 베지 않으면 피어 물풀 덩굴이가 기어 나온다),
// 거듭 피어나기(살아 있는 봉오리를 거둬 체력을 되찾는다), 쓰러질 때 봉오리와 덩굴이를 함께 거둔다.
// 기술 규칙은 combat/lotusMother.ts와 적(Enemy)의 lotus 상태, 꽃잎 회오리의 피해는 장면의 onBossHazard.
import { insideArena } from '../../../combat/bossArena.ts';
import { LOTUS_BUD_LEVEL, LOTUS_LEVEL } from '../../../combat/monsterLevel.ts';
import { LOTUS, budBlooms, budPoints, budsToPlant, lotusPhase, rebloomHeal } from '../../../combat/lotusMother.ts';
import { lotusActive } from '../../../story/chapterFive.ts';
import { BUD_POINTS, LOTUS_ARENA, LOTUS_RISE } from '../../../world/springSource.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class LotusMother implements Encounter<Enemy> {
  /** 연못가에 심긴 봉오리와 심은 때 (게임 시계) */
  readonly buds = new Map<Enemy, number>();
  /** 봉오리에서 피어 기어 나온 덩굴이 */
  readonly creepers = new Set<Enemy>();
  /** 싸우는 수련 어미 */
  private mother?: Enemy;
  /** 봉오리 자리를 돌아가며 고르는 시작 */
  private nextPoint = 0;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  update(now: number): void {
    const host = this.host;
    const hero = host.hero();
    if (hero && !host.bossWarning() && !host.bossPresent() && host.heroAlive() && !host.cutscene() && !host.talking()
      && lotusActive(host.quests(), host.mapId) && !host.midBossAlive() && insideArena(LOTUS_ARENA, hero.x, hero.y)) {
      host.warnBoss([{ key: 'lotus-mother', ...LOTUS_RISE, level: LOTUS_LEVEL, boss: true, midBoss: 'lotus-mother' }], LOTUS.name, {
        arena: LOTUS_ARENA,
        rise: true,
        entrance: boss => `${boss.stats.name}가 꽃잎을 펼친다. "…시들지 마라. 여기서는 아무것도 지지 않는다."`,
        phaseTwo: () => {
          host.callout('"…꺼지지 않아. 몇 번이든 다시 피어난다." 봉오리를 남겨 두면 거둬들인다!');
          host.shake(240, 0.006);
        },
        spawned: enemy => { this.mother = enemy; },
      });
      host.callout('연못 한가운데 꽃이 숨 쉬듯 열린다… 금빛 가루가 물 위로 흩날린다');
    }
    this.updateBuds(now);
  }

  /** 수련 어미와 싸우는 차례에는 근원 둘레의 짐승이 나오지 않는다 */
  quietMap(): boolean {
    return lotusActive(this.host.quests(), this.host.mapId);
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.mother || this.buds.has(enemy) || this.creepers.has(enemy);
  }

  /** 봉오리 낳기와 거듭 피어나기는 여기서 다 맡는다. 꽃잎 회오리는 장면이 맞았는지 본다(false). */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy.midBoss !== 'lotus-mother') return false;
    const host = this.host;
    const c = enemy.character;
    if (kind === 'buds') {
      const alive = this.aliveBuds();
      const count = budsToPlant(lotusPhase(c.hp, c.maxHp, enemy.phase === 2 ? 2 : 1), alive.length);
      const arena = host.arena();
      const points = BUD_POINTS.filter(p => !arena || insideArena(arena, p.x, p.y));
      const spots = budPoints(points, alive.map(b => ({ x: b.character.x, y: b.character.y })), count, this.nextPoint);
      this.nextPoint += count;
      for (const p of spots) {
        const bud = host.spawnStory('lotus-bud', p.x, p.y, LOTUS_BUD_LEVEL);
        // 보스가 계속 낳는 것이라 쓰러뜨려도 경험치와 전리품이 없다(보스를 살려 두고 벌지 못하게).
        bud.rewardless = true;
        this.buds.set(bud, now);
        host.dust(p.x, p.y, 6, now, 50);
      }
      if (spots.length) host.callout('연못가에 봉오리가 맺힌다! 피기 전에 베어야 한다');
      this.syncBudCount(enemy);
      return true;
    }
    if (kind === 'rebloom') {
      const skills = enemy.skillsOf('lotus-mother');
      const alive = this.aliveBuds();
      const heal = rebloomHeal(c.maxHp, alive.length);
      // 살아 있는 봉오리를 물속으로 거둬들인다(봉오리는 사라진다).
      for (const bud of alive) {
        const { x, y } = bud.character;
        if (skills?.playBloom('bud-absorb', x, y, now)) bud.character.sprite.setVisible(false);
        else host.dust(x, y, 6, now, 50);
        bud.kill();
      }
      this.buds.clear();
      skills?.regain(heal);
      host.callout(heal > 0
        ? `수련 어미가 봉오리 ${alive.length}개를 거둬들여 다시 피어난다!`
        : '수련 어미가 물속을 더듬는다… 거둘 봉오리가 하나도 없다');
      host.shake(260, 0.005);
      this.syncBudCount(enemy);
      return true;
    }
    return false;
  }

  defeated(enemy: Enemy): void {
    if (enemy.midBoss !== 'lotus-mother') return;
    // 어미가 가라앉으면 봉오리는 시들고, 기어 나온 덩굴이도 물이 맑아지며 풀어진다.
    for (const bud of this.buds.keys()) if (bud.character.alive) bud.kill();
    for (const creeper of this.creepers) if (creeper.character.alive) creeper.kill();
    this.buds.clear();
    this.creepers.clear();
    this.mother = undefined;
  }

  /** 살아 있는 봉오리 (베인 것은 지운다) */
  private aliveBuds(): Enemy[] {
    for (const bud of [...this.buds.keys()]) if (!bud.character.alive) this.buds.delete(bud);
    return [...this.buds.keys()];
  }

  /** 수련 어미가 다음 기술을 고를 때 볼 살아 있는 봉오리 수 */
  private syncBudCount(mother = this.mother): void {
    const skills = mother?.skillsOf('lotus-mother');
    if (skills) skills.budsAlive = this.aliveBuds().length;
  }

  /** bloomMs 동안 베지 않은 봉오리가 피어, 그 자리에서 물풀 덩굴이가 기어 나온다 */
  private updateBuds(now: number): void {
    if (!this.buds.size || !this.host.heroAlive()) return;
    const mother = this.mother;
    if (!mother?.character.alive) return;
    for (const [bud, plantedAt] of [...this.buds]) {
      if (!bud.character.alive) { this.buds.delete(bud); continue; }
      if (now - plantedAt >= 240) bud.growLotusBud();
      if (!budBlooms(plantedAt, now)) continue;
      const { x, y } = bud.character;
      if (mother.skillsOf('lotus-mother')?.playBloom('bud-bloom', x, y, now)) bud.character.sprite.setVisible(false);
      else this.host.dust(x, y, 8, now, 70);
      bud.kill();
      this.buds.delete(bud);
      const creeper = this.host.spawnStory('pondweed-creeper', x, y, LOTUS_BUD_LEVEL, 0.7);
      creeper.rewardless = true;
      this.creepers.add(creeper);
      this.host.callout('봉오리가 피었다! 덩굴이가 기어 나온다');
    }
    this.syncBudCount(mother);
  }
}

export const LOTUS_MOTHER_ENCOUNTER: EncounterDefinition<Enemy, LotusMother> = {
  id: 'lotus-mother',
  create: host => new LotusMother(host),
};
