// 길드 마당의 수련 허수아비 (규칙은 combat/dummyDrill.ts, 그림은 world/stages/guildYardArt.ts).
// 그려 둔 허수아비 자리에 보이지 않는 몸을 세워, 시온의 칼과 기술이 평소 그대로 닿게 한다. 그 몸은 움직이지도 치지도 쓰러지지도 않는다.
import type { Enemy } from '../../../combat/Enemy';
import { DrillRun } from '../../../combat/dummyDrill.ts';
import type { QuestEvent } from '../../../story/quests.ts';
import type { Point } from '../../../world/maps.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter.ts';

const BODY = 'slime-green';
/** 아무리 베어도 바닥나지 않을 체력의 배율 */
const TOUGH = 4000;
const STILL_MS = 400;

export class DummyDrill implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private at?: Point;
  private body?: Enemy;
  private run?: DrillRun;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(enemy: Enemy): boolean { return enemy === this.body; }
  busy(): boolean { return !!this.run; }
  /** 허수아비를 벤 것은 본편 퀘스트에 세지 않는다 */
  event(event: QuestEvent): boolean { return !!this.run && (event.type === 'kill' || event.type === 'finisher'); }

  update(now: number, dt: number): void {
    const { host } = this, yard = host.stage('yard'), hero = host.hero();
    if (!yard || !hero) return;
    const asked = yard.takeDrill();
    if (asked && !this.run) this.begin(asked, now);
    const { run, body, at } = this;
    if (!run || !body || !at) return;
    const c = body.character, lost = c.maxHp - c.hp;
    if (lost > 0) c.hp = c.maxHp;
    c.knockback.set(0, 0);
    body.interrupt(now, STILL_MS);
    c.placeAt(at.x, at.y);
    const end = run.step(dt * 1000, lost, Math.hypot(hero.x - at.x, hero.y - at.y));
    if (!end) { host.holdoutBar(run.progress, '허수아비', run.detail); return; }
    host.callout(end === 'done' ? host.finishDrill?.({ damage: run.damage, hits: run.hits }) ?? '' : '허수아비 재기를 그만두었다');
    this.stop();
  }

  destroy(): void {
    this.run = undefined;
    this.body = undefined;
  }

  private begin(at: Point, now: number): void {
    const { host } = this, body = host.spawnStory(BODY, at.x, at.y, 1, TOUGH);
    body.rewardless = true;
    body.character.hpFloor = 1;
    body.character.setAlpha(0);
    body.interrupt(now, STILL_MS);
    this.at = at;
    this.body = body;
    this.run = new DrillRun();
    const yard = host.stage('yard');
    if (yard) yard.drilling = true;
  }

  private stop(): void {
    const { host, body } = this;
    if (body) host.vanish(body);
    host.hideBossBar();
    const yard = host.stage('yard');
    if (yard) yard.drilling = false;
    this.destroy();
  }
}

export const DUMMY_DRILL: EncounterDefinition<Enemy, DummyDrill> = {
  id: 'guild-dummy',
  preloadSpawns: () => [{ key: BODY }],
  create: host => new DummyDrill(host),
};
