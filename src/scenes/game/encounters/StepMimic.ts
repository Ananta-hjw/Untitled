// 길드 최고 등급의 토벌 「흉내 내는 자」. 묻는 것은 하나다: 나는 저것에게 무엇을 가르쳤는가.
// 이 사건이 맡는 것: 등장, 시온의 동작을 들려주는 것, 놈의 말, 별의 셈. 규칙은 combat/stepMimic.ts, 기술은 combat/bosses/StepMimicSkills.ts.
import { GuildHuntRun } from '../../../combat/guildHunt.ts';
import { BOSS_FINALE } from '../../../combat/bossTitles.ts';
import type { Arena } from '../../../combat/bossArena.ts';
import type { MimicCast, MimicFall } from '../../../combat/bosses/StepMimicSkills';
import type { Enemy } from '../../../combat/Enemy';
import { STEP_MIMIC } from '../../../combat/stepMimic.ts';
import { FIERCE, huntLevel, type GuildHuntDef } from '../../../story/guild.ts';
import type { QuestEvent } from '../../../story/quests.ts';
import { GUILD_HUNT_CENTER } from '../../../world/guildTown.ts';
import type { Encounter, EncounterHost } from './Encounter.ts';

export const MIMIC_ARENA: Arena = { x: GUILD_HUNT_CENTER.x, y: GUILD_HUNT_CENTER.y, rx: 560, ry: 320 };
/** 무릎이 꺾이면 물러나게 한다 (잃는 것이 없다) */
const HERO_FLOOR = 1;
const START_MS = 700;
const RETREAT_MS = 2200;

const WORDS: Readonly<Record<MimicFall, readonly string[]>> = {
  answered: ['…어떻게 알았어?', '그것도… 네 거였구나.', '다 외웠는데. 분명히.'],
  tripped: ['어… 다음은? 다음 걸음은?', '똑같아. 똑같아. 똑같…'],
  silenced: ['안 들려. 네 소리가, 안 들려.'],
};
const ECHO_WORDS = '네 숨소리까지… 다 들었어.';

export class StepMimicHunt implements Encounter<Enemy> {
  /** 지금 도는 한 판 (화면 테스트도 읽는다) */
  readonly run: GuildHuntRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly hunt: GuildHuntDef;
  private readonly fierce: boolean;
  private boss?: Enemy;
  private warned = false;
  private beaten = false;
  private seen?: MimicCast;
  private step?: MimicCast['step'];
  private heardAt?: number;
  private readonly told: Record<MimicFall, number> = { answered: 0, tripped: 0, silenced: 0 };
  private wait = START_MS;
  private returnAt?: number;

  constructor(host: EncounterHost<Enemy>, hunt: GuildHuntDef, fierce: boolean) {
    this.host = host;
    this.hunt = hunt;
    this.fierce = fierce;
    this.run = new GuildHuntRun(hunt.goal, 0);
  }

  built(): void { this.host.setHeroFloor(HERO_FLOOR); }
  quietMap(): boolean { return true; }
  owns(enemy: Enemy): boolean { return enemy === this.boss; }
  busy(): boolean { return !this.run.result; }
  /** 본편 퀘스트에 세지 않는다 */
  event(event: QuestEvent): boolean { return event.type === 'kill'; }

  update(now: number, dt: number): void {
    const { host, run, boss } = this, hero = host.hero();
    if (this.returnAt !== undefined) {
      if (now < this.returnAt) return;
      this.returnAt = undefined;
      host.returnToGuildTown?.();
      return;
    }
    if (run.result || !hero || host.traveling() || host.talking()) return;
    if (!this.warned) {
      if ((this.wait -= dt * 1000) <= 0) this.warn();
      return;
    }
    if (boss) this.watch(boss, now);
    const c = boss?.character;
    const events = run.step(dt * 1000, { hero, hp: host.heroHealth().hp, foes: [], leader: this.beaten ? 0 : c && Math.max(0.001, c.hp / c.maxHp) });
    if (events.some(event => event.kind === 'over')) this.end(now);
  }

  defeated(enemy: Enemy): void {
    if (enemy !== this.boss) return;
    this.boss = undefined;
    this.beaten = true;
    this.host.callout('흉내 내는 자: 이제… 내 걸음은, 어디…');
  }

  destroy(): void {
    this.host.setHeroFloor(0);
    this.boss = undefined;
  }

  private warn(): void {
    const { host, hunt, fierce } = this, level = huntLevel(hunt, host.heroLevel?.() ?? 1, fierce);
    this.warned = true;
    host.warnBoss([{ key: 'step-mimic', x: MIMIC_ARENA.x + 190, y: MIMIC_ARENA.y, level, boss: true, midBoss: 'step-mimic' }], STEP_MIMIC.name, {
      arena: MIMIC_ARENA,
      entrance: () => '흉내 내는 자: 들었어. 네 발소리. 전부 외웠어.',
      phaseTwo: () => host.callout('흉내 내는 자: 거꾸로 걸으면… 너도 모르겠지?'),
      spawned: enemy => {
        this.boss = enemy;
        enemy.rewardless = true;
        if (fierce) enemy.character.hp = enemy.character.maxHp = Math.round(enemy.character.maxHp * FIERCE.hpScale);
        const skills = enemy.skillsOf('step-mimic');
        if (skills) skills.arena = MIMIC_ARENA;
      },
    });
  }

  private watch(boss: Enemy, now: number): void {
    const skills = boss.skillsOf('step-mimic'), act = this.host.heroAct?.();
    if (!skills) return;
    // 듣기 시작하기 전에 이미 하고 있던 동작은 세지 않는다.
    if (act && act.at !== this.heardAt) skills.hear(act.step, now);
    this.heardAt = act?.at;
    const cast = skills.casting as MimicCast | undefined;
    if (cast === this.seen && cast?.step === this.step) return;
    this.seen = cast;
    this.step = cast?.step;
    if (cast?.step === 'leap') this.say(ECHO_WORDS);
    if (cast?.step !== 'open' || !cast.why) return;
    const { why } = cast, lines = WORDS[why];
    if (why === 'answered') this.run.answered();
    this.say(lines[this.told[why]++ % lines.length]!);
  }

  private say(line: string): void { this.host.callout(`흉내 내는 자: ${line}`); }

  private end(now: number): void {
    const { host, run, boss } = this, { won } = run.result!;
    if (!won && boss) {
      host.dust(boss.character.x, boss.character.y, 10, now, 70);
      host.endBoss();
      host.vanish(boss);
      this.boss = undefined;
    }
    host.callout(host.finishGuildHunt?.(run.result!) ?? `${this.hunt.name} 끝`);
    this.returnAt = now + (won ? BOSS_FINALE.ms + 900 : RETREAT_MS);
  }
}
