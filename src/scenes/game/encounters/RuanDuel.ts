// 6장 서브 「돌아온 제자의 검」의 친선 대련 (story/returnedSword.ts, combat/ruanDuel.ts).
// 수련장의 루안에게 말을 걸어 시작한다. 둘 다 체력 20% 아래로는 떨어지지 않고, 이기면 퀘스트가 넘어간다. 지면 다시 걸 수 있다.
import { duelFloor, duelOutcome, heroDuelFloor, type DuelOutcome } from '../../../combat/bramDuel.ts';
import { RUAN_ARENA, RUAN_DUEL, ruanDeflects } from '../../../combat/ruanDuel.ts';
import type { Enemy } from '../../../combat/Enemy';
import { questStep } from '../../../story/chapterSixParts.ts';
import { RETURNED_SWORD_QUEST, RUAN_DUEL_STEP, ruanDuelEndSteps, ruanDuelReady } from '../../../story/returnedSword.ts';
import type { Point } from '../../../world/maps.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class RuanDuel implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  /** 대화 끝에 대련을 골랐을 때 루안이 서 있던 자리 (경고가 뜨면 지운다) */
  private asked?: Point;
  private home: Point = { x: 0, y: 0 };
  private ruan?: Enemy;
  private floors = { hero: 0, ruan: 0 };

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  /** 겨루기를 골랐다. `at`은 루안이 서 있는 자리 */
  request(at: Point): void {
    this.asked = { x: at.x, y: at.y };
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.ruan;
  }

  update(): void {
    const { host } = this;
    if (this.ruan) {
      const hero = host.heroHealth();
      const outcome = duelOutcome({ hp: hero.hp, floor: this.floors.hero }, { hp: this.ruan.character.hp, floor: this.floors.ruan });
      if (outcome) this.finish(this.ruan, outcome);
      return;
    }
    const at = this.asked;
    if (!at || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()) return;
    this.asked = undefined;
    if (!ruanDuelReady(host.quests(), host.mapId)) return;
    this.home = at;
    host.standNpc('ruan', undefined);
    host.warnBoss([{ key: 'ruan-duelist', ...at, level: RUAN_DUEL.level, boss: true, midBoss: 'ruan-duel' }], RUAN_DUEL.name, {
      arena: RUAN_ARENA,
      barName: RUAN_DUEL.name,
      entrance: () => '루안이 수련검을 비스듬히 든다. "어디, 길에서 뭘 배워 왔는지 보자."',
      phaseTwo: () => host.callout('루안의 칼이 빨라진다! "이제야 땀이 나는군."'),
      spawned: enemy => this.begin(enemy),
    });
    host.callout('병사들이 수련장 가장자리로 물러선다.');
  }

  heroDown(): void {
    this.host.setHeroFloor(0);
  }

  destroy(): void {
    if (this.ruan) this.host.setHeroFloor(0);
    this.ruan = undefined;
  }

  private begin(enemy: Enemy): void {
    const { host } = this, c = enemy.character, hero = host.heroHealth();
    this.ruan = enemy;
    this.floors = { hero: heroDuelFloor(hero.hp, hero.maxHp), ruan: duelFloor(c.maxHp) };
    c.hpFloor = this.floors.ruan;
    host.setHeroFloor(this.floors.hero);
    enemy.setContactRule((at, piercing, impact) => {
      if (!ruanDeflects(enemy.state, enemy.facing, at.x - c.x, at.y - c.y, piercing)) return;
      enemy.skillsOf('ruan-duel')?.showDeflect(impact);
      return { blocked: true, popup: '흘림', color: '#ffe7a3' };
    });
  }

  private finish(ruan: Enemy, outcome: DuelOutcome): void {
    const { host } = this, at = { x: ruan.character.x, y: ruan.character.y };
    this.ruan = undefined;
    host.setHeroFloor(0);
    host.vanish(ruan);
    host.endBoss();
    host.standNpc('ruan', at);
    host.fightOver(outcome === 'won');
    host.playScript(ruanDuelEndSteps(outcome, at, this.home), () => {
      host.standNpc('ruan', this.home);
      if (outcome === 'won') host.record({ type: 'kill', map: host.mapId, encounter: 'ruan-duel' });
    });
  }
}

export const RUAN_DUEL_ENCOUNTER: EncounterDefinition<Enemy, RuanDuel> = {
  id: 'ruan-duel',
  // 대장간에서 나오면 광장을 새로 열므로 겨룰 차례에만 있으면 된다.
  active: quests => questStep(quests, RETURNED_SWORD_QUEST) === RUAN_DUEL_STEP,
  preloadSpawns: () => [{ key: 'ruan-duelist' }],
  nextArena: (quests, map) => ruanDuelReady(quests, map) ? RUAN_ARENA : undefined,
  create: host => new RuanDuel(host),
};
