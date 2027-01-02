// 9장 메인 2 「순례자 아랫길」의 하얀 수레 호위. 규칙은 combat/wagonEscort.ts, 길과 무리는 story/chapterNine.ts의 ESCORT_ROUTE.
// 짐승들은 수레로 몰려들지만 해치지는 않는다: 곁에 있는 동안 수레가 멈출 뿐이다. 주인공이 가까우면 주인공을 노린다.
import { ESCORT, WagonEscortRun, type WagonState } from '../../../combat/wagonEscort.ts';
import { ESCORT_ROUTE, GORGE_FOE_LEVEL, escortActive } from '../../../story/chapterNine.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost, Quarry } from './Encounter';

/** 호위가 적에게서 쓰는 것 */
interface Foe {
  readonly character: { readonly alive: boolean; readonly x: number; readonly y: number };
  wake(time: number): void;
}

const STATE_TEXT: Record<WagonState, string> = {
  rolling: '수레가 나아간다',
  pushed: '수레를 힘껏 밀고 있다',
  stuck: '비탈이다! 수레 뒤에 붙어 밀어라',
  waiting: '수레가 기다린다 · 곁으로 돌아가라',
  halted: '짐승이 길을 막았다! 수레 곁의 적을 물리쳐라',
  arrived: '승강대에 닿았다',
};

export class WagonEscort<E extends Foe> implements Encounter<E> {
  /** 지금 도는 호위 (화면 테스트도 읽는다) */
  run?: WagonEscortRun;
  private readonly foes: E[] = [];
  private readonly host: EncounterHost<E>;

  constructor(host: EncounterHost<E>) {
    this.host = host;
  }

  private get active(): boolean { return escortActive(this.host.quests()); }

  quietMap(): boolean { return this.active; }
  owns(enemy: E): boolean { return this.foes.includes(enemy); }
  exitBlock(): string | undefined { return this.active ? '수레를 두고 갈 수는 없어' : undefined; }

  quarry(enemy: E): Quarry | undefined {
    const hero = this.host.hero();
    if (!this.run || !hero || !this.owns(enemy)) return undefined;
    const { x, y } = enemy.character;
    return Math.hypot(hero.x - x, hero.y - y) < ESCORT.tauntRadius ? undefined : { x: this.run.wagon.x, y: this.run.wagon.y, alive: true };
  }

  update(now: number, dt: number): void {
    const host = this.host, hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      host.clearMapFoes();
      this.run = new WagonEscortRun(ESCORT_ROUTE);
      host.callout('하얀 수레를 지키며 승강대까지 가자');
    }
    const run = this.run;
    for (const wave of run.step(dt * 1000, hero, this.living())) {
      for (const { key, x, y } of wave.foes) {
        const enemy = host.spawnStory(key, x, y, GORGE_FOE_LEVEL);
        enemy.wake(now);
        this.foes.push(enemy);
        host.dust(x, y, 8, now, 80);
      }
      if (wave.call) host.callout(wave.call);
    }
    host.stage('wagon')?.roll({ pose: run.wagon, state: run.state, pushSpot: run.onSlope ? run.pushSpot : undefined });
    host.holdoutBar(run.progress, '하얀 수레', STATE_TEXT[run.state]);
    if (run.done) this.finish(now);
  }

  heroDown(): void { this.host.hideBossBar(); }

  private *living(): Iterable<Point> {
    for (const { character } of this.foes) if (character.alive) yield character;
  }

  /** 승강대에 닿았다: 남은 짐승들은 흩어진다 */
  private finish(now: number): void {
    const host = this.host;
    for (const foe of this.foes) {
      if (!foe.character.alive) continue;
      host.dust(foe.character.x, foe.character.y, 10, now, 90);
      host.vanish(foe);
    }
    host.hideBossBar();
    host.callout('승강대에 닿았다 · 짐승들이 남쪽으로 달아났다');
    this.run = undefined;
    host.stage('wagon')?.roll(undefined);
    host.record({ type: 'kill', map: host.mapId, encounter: 'wagon-escort' });
  }
}

export const WAGON_ESCORT_ENCOUNTER: EncounterDefinition<Enemy, WagonEscort<Enemy>> = {
  id: 'wagon-escort',
  create: host => new WagonEscort(host),
};
