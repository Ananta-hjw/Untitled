// 12장 메인 2 「벽 밖의 명부」의 싸움 「두 군데의 틈」 (docs/story-part3.md 제12장).
// 규칙과 웨이브는 combat/twoGaps.ts. 서쪽 틈은 손님 동료 브람이 맡아 무거운 마물을 막고,
// 동쪽 틈은 시온이 맡아 빠른 마물이 야영지 안쪽(y <= TWO_GAPS.breachY)으로 뚫고 들어오지 못하게 막는다.
// 3회 돌파되거나 시온의 체력이 바닥나면 잔광 없이 무손실로 다시 시작한다: 체력은 HERO_FLOOR 아래로 내려가지 않아
// 사망 처리(골드와 공명을 잃는 잔광)까지 가지 않는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { TWO_GAPS, TWO_GAPS_WAVES, TwoGapsRun, type TwoGapsEvent } from '../../../combat/twoGaps.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { ArenaPost } from '../../../entities/companion';
import { twoGapsActive, rosterStep } from '../../../story/chapterTwelveSteps.ts';
import { EAST_GAP, GRABEN_CAMP_REST_AT, TWO_GAPS_ARENA, WEST_GAP } from '../../../world/grabenCamp.ts';
import type { Encounter, EncounterDefinition, EncounterHost, Quarry } from './Encounter';

interface GapFoe {
  readonly id: string;
  readonly lane: 'west' | 'east';
  readonly enemy: Enemy;
}

const BRAM_POST: ArenaPost = {
  x: TWO_GAPS.bramPost.x,
  y: TWO_GAPS.bramPost.y,
  radius: TWO_GAPS.bramPost.radius,
  line: '브람: 서쪽 무거운 놈들은 내가 맡는다. 동쪽 틈은 네가 막아라!',
};

/** 싸우는 동안 시온의 체력이 멈추는 바닥. 여기 닿으면 쓰러진 것으로 친다. */
const HERO_FLOOR = 1;

const UNIQUE_KEYS = Array.from(new Set(TWO_GAPS_WAVES.flatMap(w => w.map(s => s.key)))).map(key => ({ key }));

export class TwoGaps implements Encounter<Enemy> {
  run?: TwoGapsRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly foes: GapFoe[] = [];
  private seq = 0;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return twoGapsActive(this.host.quests()); }

  quietMap(): boolean { return this.active; }
  owns(enemy: Enemy): boolean { return this.foes.some(f => f.enemy === enemy); }
  busy(): boolean { return !!this.run; }
  exitBlock(): string | undefined { return this.active ? '야영지 방책의 틈을 두고 갈 수는 없어' : undefined; }
  companionPost(): ArenaPost | undefined { return this.run ? BRAM_POST : undefined; }

  quarry(enemy: Enemy): Quarry | undefined {
    const hero = this.host.hero();
    if (!this.run || !hero) return undefined;
    const entry = this.foes.find(f => f.enemy === enemy);
    if (!entry) return undefined;
    const c = enemy.character;
    if (Math.hypot(hero.x - c.x, hero.y - c.y) < 240) return undefined;
    const gap = entry.lane === 'west' ? WEST_GAP : EAST_GAP;
    return { x: gap.x, y: TWO_GAPS.breachY - 60, alive: true };
  }

  update(now: number): void {
    const { host } = this;
    const hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      if (!insideArena(TWO_GAPS_ARENA, hero.x, hero.y) || host.fightGuide('two-gaps')) return;
      host.clearMapFoes();
      host.openArena(TWO_GAPS_ARENA, true);
      host.closeArena();
      host.callout(BRAM_POST.line);
      host.setHeroFloor(HERO_FLOOR);
      this.run = new TwoGapsRun(now);
    }
    if (host.heroHealth().hp <= HERO_FLOOR) {
      this.resetLossless('무릎이 꺾였다');
      return;
    }
    const alive: Array<{ id: string; y: number }> = [];
    for (const f of this.foes) {
      if (host.fighting(f.enemy)) alive.push({ id: f.id, y: f.enemy.character.y });
    }
    for (const ev of this.run.step(now, alive)) this.play(ev, now);
    if (!this.run) return;
    const waveNum = Math.max(1, this.run.wave + 1);
    host.holdoutBar(
      this.run.progress,
      '두 군데의 틈',
      `물결 ${waveNum}/${TWO_GAPS_WAVES.length} · 방어선 돌파 ${this.run.breaches}/${TWO_GAPS.maxBreaches}`,
    );
  }

  heroDown(): void {
    this.cleanup();
  }

  destroy(): void {
    this.cleanup();
  }

  private play(event: TwoGapsEvent, now: number): void {
    const { host } = this;
    switch (event.kind) {
      case 'spawn':
        for (const s of event.spawns) {
          const enemy = host.spawnStory(s.key, s.at.x, s.at.y, s.level);
          enemy.wake(now);
          this.foes.push({ id: `gap-${++this.seq}`, lane: s.lane, enemy });
          host.dust(s.at.x, s.at.y, 8, now, 70);
        }
        host.sound?.('warn');
        host.callout(event.wave === 0
          ? '마물 떼가 서쪽과 동쪽 틈으로 몰려든다!'
          : `마물 떼가 다시 몰려든다! (${event.wave + 1}/${TWO_GAPS_WAVES.length})`);
        break;
      case 'breach': {
        const foe = this.foes.find(f => f.id === event.foeId);
        if (foe) {
          const x = foe.enemy.character.x;
          const west = Math.abs(x - WEST_GAP.x) <= Math.abs(x - EAST_GAP.x);
          host.gapBreach?.(west ? 'west' : 'east', now);
        }
        host.shake(180, 0.005);
        host.sound?.('heavy');
        host.callout(`방어선이 뚫렸다! (${event.count}/${TWO_GAPS.maxBreaches})`);
        break;
      }
      case 'failed':
        this.resetLossless('방어선이 뚫렸다');
        break;
      case 'done':
        this.finish();
        break;
    }
  }

  /** 잃는 것 없이 처음부터: 마물을 치우고, 체력을 채우고, 모닥불 곁으로 물린다 */
  private resetLossless(reason: string): void {
    const { host } = this;
    for (const f of this.foes) if (host.fighting(f.enemy)) host.vanish(f.enemy);
    this.cleanup();
    host.healHero?.();
    host.placeHero(GRABEN_CAMP_REST_AT);
    host.callout(`${reason} · 잃은 것은 없다. 다시 자리를 잡고 막아 보자`);
  }

  private finish(): void {
    const { host } = this;
    this.cleanup();
    host.record({ type: 'kill', map: host.mapId, encounter: 'two-gaps' });
    host.callout('기사단의 뿔피리가 울린다 · 두 군데 틈을 지켜 냈다!');
  }

  private cleanup(): void {
    if (this.run) this.host.setHeroFloor(0);
    this.run = undefined;
    this.foes.length = 0;
    this.host.hideBossBar();
    this.host.liftArena();
  }
}

export const TWO_GAPS_ENCOUNTER: EncounterDefinition<Enemy, TwoGaps> = {
  id: 'two-gaps',
  preloadSpawns: quests => (rosterStep(quests) ?? Infinity) < Infinity ? UNIQUE_KEYS : [],
  nextArena: quests => twoGapsActive(quests) ? TWO_GAPS_ARENA : undefined,
  create: host => new TwoGaps(host),
};
