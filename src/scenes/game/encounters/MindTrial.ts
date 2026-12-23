// 루안의 수련장 도전 「마음속 수련」의 싸움 (story/mindTraining.ts, 한 판의 규칙은 combat/mindTrialRun.ts).
// 마음속 맵(mind-ring)에 들어서면 고른 도전이 시작된다. 떠올린 적은 경험치도 골드도 주지 않고,
// 버티기·패링 도전에서는 칼이 통하지 않는다. 시온의 체력은 1에서 멈춰 쓰러지지 않고, 그때 판이 끝난다.
import { MindTrialRun } from '../../../combat/mindTrialRun.ts';
import { MIND_CENTER, type MindTrialDef } from '../../../story/mindTraining.ts';
import type { ContactResult, Enemy } from '../../../combat/Enemy';
import type { QuestEvent } from '../../../story/quests';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 숨을 고르고 첫 적이 떠오르기까지, 판이 끝나고 결과 창이 뜨기까지 (ms) */
export const MIND_START_MS = 1600;
export const MIND_END_MS = 900;

/** 이 싸움이 떠올린 적에게서 빌리는 것 */
interface Foe {
  readonly character: { readonly alive: boolean; readonly maxHp: number; hpFloor: number };
  rewardless: boolean;
  setContactRule(rule: (hero: { x: number; y: number }) => ContactResult): void;
}

export class MindTrial<E extends Foe> implements Encounter<E> {
  private readonly host: EncounterHost<E>;
  readonly trial: MindTrialDef | undefined;
  /** 화면 테스트도 읽는다 */
  run?: MindTrialRun;
  private readonly foes: E[] = [];
  private startAt?: number;
  private endAt?: number;

  constructor(host: EncounterHost<E>) {
    this.host = host;
    this.trial = host.mindTrial();
  }

  update(now: number, dt: number): void {
    const { host, trial } = this;
    if (!trial || host.traveling() || host.talking()) return;
    if (this.startAt === undefined) {
      this.startAt = now + MIND_START_MS;
      host.setHeroFloor(1);
      host.callout(`${trial.title} · 숨을 고르고`);
    }
    if (now < this.startAt) return;
    const run = this.run ??= new MindTrialRun(trial);
    if (run.done) {
      if (this.endAt !== undefined && now >= this.endAt) {
        this.endAt = undefined;
        host.finishMindTrial(run.score);
      }
      return;
    }
    const { hp, maxHp } = host.heroHealth();
    const alive = this.foes.filter(foe => foe.character.alive).length;
    const group = run.step(dt * 1000, { alive, hurt: hp < maxHp, down: hp <= 1 });
    if (group) for (const { key, dx, dy } of group.foes) this.raise(key, dx, dy, now);
    host.holdoutBar(run.progress, trial.title, this.detail(run));
    if (!run.done) return;
    this.endAt = now + MIND_END_MS;
    for (const foe of this.foes) if (foe.character.alive) host.vanish(foe);
    host.hideBossBar();
    host.flash(0xbfd0ff, 0.18, 320);
  }

  /** 떠올린 싸움에서 한 일은 퀘스트에 세지 않는다. */
  event(event: QuestEvent): boolean {
    if (!this.trial) return false;
    if (event.type === 'parry') this.run?.parried(!!event.charge);
    return true;
  }

  owns(enemy: E): boolean { return this.foes.includes(enemy); }

  private raise(key: Parameters<EncounterHost<E>['spawnStory']>[0], dx: number, dy: number, now: number): void {
    const { host } = this, trial = this.trial!;
    const x = MIND_CENTER.x + dx, y = MIND_CENTER.y + dy;
    const foe = host.spawnStory(key, x, y, trial.foeLevel);
    foe.rewardless = true;
    if (trial.goal !== 'clear') {
      // 패링과 버티기의 상대는 쓰러지지 않는다.
      foe.character.hpFloor = foe.character.maxHp;
      foe.setContactRule(() => ({ blocked: true, popup: '통하지 않는다' }));
    } else if (trial.finisherOnly) {
      foe.setContactRule(() => host.heroFinishing() ? { blocked: false } : { blocked: true, popup: '얕다' });
    }
    host.dust(x, y, 8, now, 80);
    this.foes.push(foe);
  }

  private detail(run: MindTrialRun): string {
    const { trial } = run, left = Math.ceil((trial.limitMs - run.elapsed) / 1000);
    switch (trial.goal) {
      case 'survive': return `${run.tally()}초`;
      case 'clear': return `${run.tally()}초 · 남은 적 ${this.foes.filter(f => f.character.alive).length}`;
      default: return `${run.count}번 · 남은 시간 ${left}초`;
    }
  }
}

export const MIND_TRIAL_ENCOUNTER: EncounterDefinition<Enemy, MindTrial<Enemy>> = {
  id: 'mind-trial',
  preloadSpawns: () => [
    { key: 'slime-green' }, { key: 'slime-blue' }, { key: 'waterdrop-mushroom' }, { key: 'corrosion-tracker' }, { key: 'iron-scale-lizard' },
  ],
  create: host => new MindTrial(host),
};
