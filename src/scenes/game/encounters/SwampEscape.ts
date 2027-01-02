// 2장 퀘스트 12 「종의 혀」 단계 4: 종의 추를 메고 진흙 아가리를 피해 늪을 빠져나간다 (docs/story-chapter2.md).
// 규칙은 순수 story/swampEscape.ts, 그림은 갈대밭 늪 연출(world/stages/reedSwamp.ts)이 그린다.
// 이 사건이 맡는 것: 추를 메는 때, 한 걸음씩 돌리기, 알림·흔들림·물렸을 때의 피해, 놓치면 처음부터, 빠져나가면 기록.
import { BELL_CLAPPER, swampEscapeActive, swampHushed } from '../../../story/chapterTwo.ts';
import { ESCAPE_RETRY, FIRM_GROUND, SWAMP_ESCAPE, SwampEscapeRun } from '../../../story/swampEscape.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class SwampEscape implements Encounter<Enemy> {
  run?: SwampEscapeRun;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  /** 아가리가 깨어 있는 동안에는 늪의 다른 마물이 숨어 나오지 않는다 */
  quietMap(): boolean {
    return swampHushed(this.host.quests(), this.host.mapId);
  }

  /** 추를 멘 동안에는 모르간이 기다리는 입구로만 나간다 */
  exitBlock(): string | undefined {
    return this.run && !this.run.over ? '뒷길은 진흙에 잠겼다. 모르간이 기다리는 서쪽 입구로 가자.' : undefined;
  }

  walkScale(): number {
    const hero = this.host.hero();
    return this.run && !this.run.over && hero ? this.run.walkScale(hero) : 1;
  }

  afterHero(now: number, dt: number): void {
    const host = this.host;
    if (!swampEscapeActive(host.quests(), host.mapId)) {
      if (this.run) this.finish();
      return;
    }
    const hero = host.hero();
    if (!hero || !host.heroAlive() || host.cutscene() || host.talking() || host.traveling()) return;
    if (!this.run && Math.hypot(hero.x - BELL_CLAPPER.x, hero.y - BELL_CLAPPER.y) <= SWAMP_ESCAPE.pickupRadius) this.lift(now);
    const run = this.run;
    if (run && !run.over) this.advance(run, now, dt, hero);
    // 빠져나간 순간 기록이 퀘스트를 넘기면 이미 걷어 냈다.
    if (this.run !== run) return;
    host.stage('swamp')?.escape({
      now, carrier: run && !run.over ? hero : undefined,
      maw: run && { at: run.maw, phase: run.phase, progress: run.progress(now) },
      ground: FIRM_GROUND.map((_, i) => run?.load(i) ?? 0),
    });
  }

  destroy(): void {
    this.finish();
  }

  /** 추를 등에 멘다: 진흙이 길을 삼키고 아가리가 깨어난다 */
  private lift(now: number): void {
    const host = this.host;
    this.run = new SwampEscapeRun(now, { x: BELL_CLAPPER.x + 160, y: BELL_CLAPPER.y - 40 });
    host.setHeroFloor(1);
    host.shake(500, .005);
    host.sound?.('roar');
    host.callout('진흙이 길을 삼킨다! 추를 메고 서쪽 입구로!');
  }

  private advance(run: SwampEscapeRun, now: number, dt: number, hero: { x: number; y: number }): void {
    const host = this.host;
    for (const event of run.step(now, dt, hero)) {
      switch (event.kind) {
        case 'mark':
          host.sound?.('warn');
          break;
        case 'burst':
          host.dust(event.at.x, event.at.y, 14, now, 110);
          host.shake(260, .006);
          host.sound?.('heavy');
          if (event.inside) this.bitten(run, event.at);
          break;
        case 'sunk':
          host.callout('풀더미가 가라앉는다! 멈추지 마!');
          break;
        case 'escaped':
          this.finish();
          host.callout('모르간: 됐소! 마른 땅까지는 못 올라오오.');
          host.record({ type: 'inspect', spot: 'swamp-escape', map: 'reed-swamp' });
          break;
      }
    }
  }

  private bitten(run: SwampEscapeRun, from: { x: number; y: number }): void {
    const host = this.host, { hit } = SWAMP_ESCAPE;
    // 구르는 중이면 맞지 않고, 세지도 않는다.
    if (!host.groundHit({
      name: '진흙 아가리', level: -1, what: '튀어 오르기', damage: hit.damage, from, push: hit.push, color: '#d9b27a',
      slow: { scale: hit.slowScale, ms: hit.slowMs, callout: `진흙에 휘감겼다 (${run.caught + 1}/${SWAMP_ESCAPE.catches})` },
    })) return;
    if (!run.bite()) return;
    host.callout('추를 놓쳤다! 진흙에서 다시 건져 올리자');
    host.reopenMap(ESCAPE_RETRY);
  }

  private finish(): void {
    if (!this.run) return;
    this.run = undefined;
    this.host.setHeroFloor(0);
    this.host.stage('swamp')?.escape(undefined);
  }
}

export const SWAMP_ESCAPE_ENCOUNTER: EncounterDefinition<Enemy, SwampEscape> = {
  id: 'swamp-escape',
  create: host => new SwampEscape(host),
};
