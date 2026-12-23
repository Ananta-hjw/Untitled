import type { MindGroup, MindTrialDef, TrialScore } from '../story/mindTraining.ts';

/**
 * 마음속 수련 한 판의 진행 (story/mindTraining.ts의 도전, scenes/game/encounters/MindTrial.ts가 매 프레임 부른다).
 * 언제 어느 적이 나타나는지, 무엇을 세는지, 언제 끝나는지만 정한다. Phaser를 쓰지 않아 tools/mind-training.test.mjs가 직접 검사한다.
 */
export interface TrialStep {
  /** 살아 있는 적의 수 */
  readonly alive: number;
  /** 이 프레임까지 한 번이라도 체력이 깎였는지 */
  readonly hurt: boolean;
  /** 더 버티지 못하는지 */
  readonly down: boolean;
}

/** 앞의 적을 모두 쓰러뜨린 뒤 다음 적이 나타나기까지 */
export const NEXT_GROUP_MS = 600;

export class MindTrialRun {
  readonly trial: MindTrialDef;
  elapsed = 0;
  count = 0;
  private next = 0;
  private emptySince?: number;
  private finished = false;

  constructor(trial: MindTrialDef) {
    this.trial = trial;
  }

  get done(): boolean { return this.finished; }

  /** 끝난 판의 점수. 끝나기 전이거나 끝까지 하지 못한 clear면 undefined */
  score: TrialScore;

  /** 정밀 패링·차지 패링에 성공했다. 이 도전이 세는 것이면 센다. */
  parried(charge: boolean): void {
    if (!this.finished && this.trial.goal === (charge ? 'charge-parries' : 'parries')) this.count++;
  }

  /** 한 프레임. 이번에 나타날 무리를 돌려준다. */
  step(dtMs: number, { alive, hurt, down }: TrialStep): MindGroup | undefined {
    if (this.finished) return undefined;
    const { goal, groups, limitMs } = this.trial;
    if (down || (goal === 'survive' && hurt)) { this.finish(goal === 'clear' ? undefined : this.tally()); return undefined; }
    this.elapsed = Math.min(limitMs, this.elapsed + dtMs);
    const group = groups[this.next];
    if (alive > 0) this.emptySince = undefined;
    else this.emptySince ??= this.elapsed;
    if (group) {
      const due = group.at !== undefined ? this.elapsed >= group.at : this.emptySince !== undefined && this.elapsed - this.emptySince >= NEXT_GROUP_MS;
      if (due) {
        this.next++;
        this.emptySince = undefined;
        return group;
      }
    } else if (goal === 'clear' && alive === 0) {
      this.finish(this.tally());
      return undefined;
    }
    if (this.elapsed >= limitMs) this.finish(goal === 'clear' ? undefined : this.tally());
    return undefined;
  }

  /** 화면 위 막대: 남은 시간(또는 남은 무리)과 지금 점수 */
  get progress(): number {
    return this.trial.goal === 'clear' ? this.next / this.trial.groups.length : this.elapsed / this.trial.limitMs;
  }

  tally(): number {
    switch (this.trial.goal) {
      case 'survive': return Math.floor(this.elapsed / 1000);
      case 'clear': return Math.ceil(this.elapsed / 1000);
      default: return this.count;
    }
  }

  private finish(score: TrialScore): void {
    this.finished = true;
    this.score = score;
  }
}
