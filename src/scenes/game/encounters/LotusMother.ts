// 5장 메인 2 「흐려진 샘」의 중간 보스 거듭 피어나는 수련 어미 (docs/story-chapter5.md "5장의 싸움과 싸움 특징").
// 샘의 근원 앞마당(정해 둔 결계 자리)에 들어서면 그 가운데에서 솟아올라 뿌리를 내린다. 이 사건이 맡는 것:
// 깨어나기, 봉오리 맺기, 봉오리를 모두 베면 꽃 열기, 2페이즈의 거두기(남은 봉오리로 체력을 되찾는다),
// 오므린 꽃잎이 칼을 막는 규칙, 쓰러질 때 봉오리 거두기. 기술 규칙은 combat/lotusMother.ts와
// combat/bosses/LotusMotherSkills.ts, 덩굴과 꽃잎 고리의 피해는 주인공 쪽(hero/GroundHazards.ts)이 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { LOTUS_BUD_LEVEL, LOTUS_LEVEL } from '../../../combat/monsterLevel.ts';
import { LOTUS, budPoints, harvestHeal } from '../../../combat/lotusMother.ts';
import { lotusActive } from '../../../story/chapterFive.ts';
import { BUD_POINTS, LOTUS_ARENA, LOTUS_RISE } from '../../../world/springSource.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 새로 맺힌 봉오리가 다 자란 그림으로 바뀌기까지 */
const SPROUT_MS = 240;

export class LotusMother implements Encounter<Enemy> {
  /** 둘레에 맺힌 봉오리와 맺힌 때 (게임 시계) */
  readonly buds = new Map<Enemy, number>();
  /** 싸우는 수련 어미 */
  private mother?: Enemy;
  /** 봉오리 자리를 돌아가며 고르는 시작 */
  private nextPoint = 0;
  /** 꽃을 처음 열었는지 (안내는 한 번만) */
  private opened = false;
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
        entrance: boss => `${boss.stats.name}가 뿌리를 내리고 꽃잎을 오므린다. "…시들지 마라. 여기서는 아무것도 지지 않는다."`,
        phaseTwo: () => {
          host.callout('"…꺼지지 않아. 몇 번이든 다시 피어난다." 남은 봉오리를 거둬들이려 한다!');
          host.shake(240, 0.006);
        },
        spawned: enemy => this.rise(enemy),
      });
      host.callout('연못의 꽃이 떨린다… 그 뿌리를 따라 발밑의 샘물이 부풀어 오른다');
    }
    this.updateBuds(now);
  }

  /** 수련 어미와 싸우는 차례에는 근원 둘레의 짐승이 나오지 않는다 */
  quietMap(): boolean {
    return lotusActive(this.host.quests(), this.host.mapId);
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.mother || this.buds.has(enemy);
  }

  /** 봉오리 맺기와 거두기는 여기서 다 맡는다. 덩굴과 꽃잎 고리는 주인공 쪽이 맞았는지 본다(false). */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy.midBoss !== 'lotus-mother') return false;
    if (kind === 'buds') this.plant(enemy, now);
    else if (kind === 'harvest') this.harvest(enemy, now);
    else return false;
    return true;
  }

  defeated(enemy: Enemy): void {
    if (enemy.midBoss !== 'lotus-mother') return;
    // 어미가 가라앉으면 남은 봉오리도 시든다.
    for (const bud of this.buds.keys()) if (bud.character.alive) bud.kill();
    this.buds.clear();
    this.mother = undefined;
  }

  /** 오므린 꽃잎은 어떤 칼도 막는다. 꽃이 열렸거나 기절해 늘어졌을 때만 든다 */
  private rise(mother: Enemy): void {
    this.mother = mother;
    mother.setContactRule(() => mother.skillsOf('lotus-mother')?.closed
      ? { blocked: true, popup: this.buds.size ? '봉오리부터!' : '꽃잎에 막힘', color: '#ffc8de' }
      : undefined);
  }

  private plant(mother: Enemy, now: number): void {
    const { host } = this;
    for (const p of budPoints(BUD_POINTS, LOTUS.buds.count[mother.phase === 2 ? 1 : 0], this.nextPoint)) {
      const bud = host.spawnStory('lotus-bud', p.x, p.y, LOTUS_BUD_LEVEL);
      // 보스가 계속 맺는 것이라 베어도 경험치와 전리품이 없다(보스를 살려 두고 벌지 못하게).
      bud.rewardless = true;
      this.buds.set(bud, now);
      host.dust(p.x, p.y, 6, now, 50);
    }
    this.nextPoint = (this.nextPoint + 1) % BUD_POINTS.length;
    host.callout(this.opened ? '다시 봉오리가 맺힌다!' : '꽃잎을 오므렸다! 둘레의 봉오리를 모두 베면 꽃이 열린다');
  }

  /** 끝까지 남은 봉오리를 물속으로 거둬들여 체력을 되찾는다 */
  private harvest(mother: Enemy, now: number): void {
    const { host } = this;
    const skills = mother.skillsOf('lotus-mother');
    const left = this.aliveBuds();
    for (const bud of left) {
      const { x, y } = bud.character;
      if (skills?.playBloom('bud-absorb', x, y, now)) bud.character.sprite.setVisible(false);
      else host.dust(x, y, 6, now, 50);
      bud.kill();
    }
    this.buds.clear();
    skills?.regain(harvestHeal(mother.character.maxHp, left.length));
    host.callout(`수련 어미가 봉오리 ${left.length}개를 거둬들여 다시 피어난다!`);
    host.shake(260, 0.005);
  }

  private readonly budPointsBuf: Array<{ x: number; y: number }> = [];

  /** 살아 있는 봉오리 (베인 것은 지운다) */
  private aliveBuds(): Enemy[] {
    const alive: Enemy[] = [];
    for (const bud of this.buds.keys()) {
      if (!bud.character.alive) this.buds.delete(bud);
      else alive.push(bud);
    }
    return alive;
  }

  /** 봉오리를 키우고, 마지막 하나가 베이면 꽃을 연다 */
  private updateBuds(now: number): void {
    const { host, mother } = this;
    const skills = mother?.skillsOf('lotus-mother');
    if (!skills || !mother!.character.alive) return;
    const pts = this.budPointsBuf;
    pts.length = 0;
    for (const [bud, plantedAt] of this.buds) {
      if (!bud.character.alive) { this.buds.delete(bud); continue; }
      if (plantedAt !== Infinity && now - plantedAt >= SPROUT_MS) {
        bud.growLotusBud();
        this.buds.set(bud, Infinity);
      }
      pts.push({ x: bud.character.x, y: bud.character.y });
    }
    skills.buds = pts;
    if (pts.length || !skills.planted) return;
    skills.blossom(now);
    host.shake(200, 0.005);
    host.callout(this.opened ? '꽃이 열렸다!' : '꽃이 열렸다! 오므라들기 전에 몰아쳐라');
    this.opened = true;
  }
}

export const LOTUS_MOTHER_ENCOUNTER: EncounterDefinition<Enemy, LotusMother> = {
  id: 'lotus-mother',
  nextArena: (quests, map) => lotusActive(quests, map) ? LOTUS_ARENA : undefined,
  create: host => new LotusMother(host),
};
