// 7장 메인 2 「세 개의 석판」의 탁본 지키기. 규칙은 combat/rubbingRun.ts.
// 동쪽 회랑에서 베르넬과 이야기하면(단계 4) 베르넬이 탁본을 뜨기 시작하고 석상과 박쥐가 몰려온다.
// 적은 베르넬에게 다가가지만 해치지는 않는다: 곁에 닿아 있는 동안 손이 멈출 뿐이다. 주인공이 가까우면 주인공을 노린다.
import { RUBBING, RubbingRun } from '../../../combat/rubbingRun.ts';
import { RUINS_FOE_LEVEL, VERNEL_AT_RUBBING, rubbingActive } from '../../../story/chapterSeven.ts';
import { HALL_DIVIDERS, RUINS_FRAME } from '../../../world/northRuins.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost, Quarry } from './Encounter';

/** 탁본 지키기가 적에게서 쓰는 것 */
interface Foe {
  readonly character: { readonly alive: boolean; readonly x: number; readonly y: number };
  wake(time: number): void;
}

const inEastHall = (p: Point): boolean =>
  p.x > HALL_DIVIDERS.east && p.x < RUINS_FRAME.right && p.y > RUINS_FRAME.middle && p.y < RUINS_FRAME.south;

export class TabletRubbing<E extends Foe> implements Encounter<E> {
  /** 뜨는 중인 탁본 (화면 테스트도 읽는다) */
  run?: RubbingRun;
  private readonly foes: E[] = [];
  private readonly host: EncounterHost<E>;

  constructor(host: EncounterHost<E>) {
    this.host = host;
  }

  private get active(): boolean { return rubbingActive(this.host.quests()); }

  quietMap(): boolean { return this.active; }
  owns(enemy: E): boolean { return this.foes.includes(enemy); }
  exitBlock(): string | undefined { return this.active ? '베르넬을 두고 갈 수는 없어' : undefined; }

  quarry(enemy: E): Quarry | undefined {
    const hero = this.host.hero();
    if (!this.run || !hero || !this.owns(enemy)) return undefined;
    const { x, y } = enemy.character;
    return Math.hypot(hero.x - x, hero.y - y) < RUBBING.tauntRadius ? undefined : { ...VERNEL_AT_RUBBING, alive: true };
  }

  update(now: number, dt: number): void {
    const host = this.host;
    if (!this.active || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      const hero = host.hero();
      if (!hero || !inEastHall(hero)) return;
      host.clearMapFoes();
      this.run = new RubbingRun(VERNEL_AT_RUBBING);
      host.poseNpc?.('vernel', 'rubbing');
      host.shake(260, 0.003);
      host.callout('베르넬이 탁본을 다 뜰 때까지 석상을 막아라');
    }
    const run = this.run;
    const wasPaused = run.paused;
    for (const { key, x, y } of run.step(dt * 1000, this.living())) {
      const enemy = host.spawnStory(key, x, y, RUINS_FOE_LEVEL);
      enemy.wake(now);
      this.foes.push(enemy);
      host.dust(x, y, 8, now, 80);
    }
    if (run.paused !== wasPaused) host.poseNpc?.('vernel', run.paused ? 'rubbing-pause' : 'rubbing');
    host.holdoutBar(run.progress, '탁본 뜨기', run.paused ? '손이 멈췄다! 베르넬 곁의 적을 떼어 내세요' : `${Math.floor(run.progress * 100)}%`);
    if (run.done) this.finish(now);
  }

  private *living(): Iterable<Point> {
    for (const { character } of this.foes) if (character.alive) yield character;
  }

  /** 탁본을 다 떴다: 석상들은 다시 돌로 돌아가 부서진다 */
  private finish(now: number): void {
    const host = this.host;
    for (const foe of this.foes) {
      if (!foe.character.alive) continue;
      host.dust(foe.character.x, foe.character.y, 10, now, 90);
      host.vanish(foe);
    }
    host.hideBossBar();
    host.callout('탁본을 다 떴다 · 석상들이 다시 돌로 돌아갔다');
    this.run = undefined;
    host.record({ type: 'kill', map: host.mapId, encounter: 'tablet-rubbing' });
  }
}

export const TABLET_RUBBING_ENCOUNTER: EncounterDefinition<Enemy, TabletRubbing<Enemy>> = {
  id: 'tablet-rubbing',
  create: host => new TabletRubbing(host),
};
