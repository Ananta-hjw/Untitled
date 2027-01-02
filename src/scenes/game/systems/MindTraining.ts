// 마음속 수련의 창과 드나들기 (story/mindTraining.ts). Phaser를 쓰지 않아 tools/mind-training.test.mjs가 직접 검사한다.
// 고르기 → 규칙 창 → 저장을 맡기고 마음속 맵으로 → 결과를 맡긴 저장에 적기 → 다시 하거나, 저장을 되돌리고 눈을 뜬 자리로.
import { BorrowedSave, practiceStorage, type ReturnSpot } from '../../../story/borrowedSave.ts';
import {
  MIND_CENTER, MIND_INTRO_LINES, MIND_PICK, MIND_TRAINING_SAVE_KEY, mindTrial, openTrials, parseMindRecords, serializeMindRecords,
  settleTrial, trialLabel, trialPrompt, trialResultLine, trialResultPrompt, trialSlices,
  type MindRecords, type MindTrialDef, type MindTrialId, type TrialScore,
} from '../../../story/mindTraining.ts';
import type { ChoicePrompt } from '../../../story/choicePrompts.ts';
import type { DialogueLine } from '../../../story/dialogues.ts';
import type { QuestState } from '../../../story/quests.ts';
import type { SaveStorage } from '../../../entities/saveData.ts';
import type { MapId, Point } from '../../../world/maps.ts';

export interface MindTrainingHost {
  readonly storage: SaveStorage | undefined;
  readonly quests: QuestState;
  /** 눈을 뜨면 돌아올 자리 */
  readonly spot: ReturnSpot;
  showLines(lines: readonly DialogueLine[], done: () => void): void;
  pick(options: readonly { readonly label: string; readonly onPick: () => void }[], title: string, hint: string): void;
  choose(yes: () => void, prompt: ChoicePrompt, no?: () => void): void;
  callout(text: string): void;
  /** 바꿔 쓴 저장으로 장면을 다시 연다 */
  enter(map: MapId, at: Point, hp?: number): void;
}

/** 맡긴 저장의 id 앞에 붙여 보스 연습과 가른다 */
const PREFIX = 'mind:';

export class MindTraining {
  private readonly host: MindTrainingHost;

  constructor(host: MindTrainingHost) {
    this.host = host;
  }

  /** 지금 하는 도전 */
  get active(): MindTrialDef | undefined {
    const id = this.borrowed.file?.id;
    return id?.startsWith(PREFIX) ? mindTrial(id.slice(PREFIX.length)) : undefined;
  }

  /** 루안에게 한 번 배웠는지 */
  get met(): boolean { return this.records.met; }

  /** 도전을 고른다. 처음이면 루안의 말을 먼저 듣는다. */
  open(): void {
    const { host } = this;
    if (this.met) { this.pickTrial(); return; }
    host.showLines(MIND_INTRO_LINES, () => {
      try { host.storage?.setItem(MIND_TRAINING_SAVE_KEY, serializeMindRecords({ ...this.records, met: true })); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
      this.pickTrial();
    });
  }

  /** 한 판이 끝났다: 결과를 맡긴 저장에 적고, 다시 할지 묻는다. */
  finish(score: TrialScore): void {
    const { host } = this, trial = this.active, file = this.borrowed.file;
    if (!trial || !file) return;
    const result = settleTrial(file.slices, trial.id, score);
    this.borrowed.amend(() => result.slices);
    host.showLines([trialResultLine(result.medal, host.quests)], () =>
      host.choose(() => this.start(trial.id), trialResultPrompt(trial, score, result), () => this.leave()));
  }

  /** 눈을 뜬다: 맡긴 저장을 되돌리고 있던 자리로 */
  leave(): boolean {
    if (!this.active) return false;
    const file = this.borrowed.end();
    if (!file) { this.host.callout('저장소를 되돌리지 못했다'); return false; }
    if (file.back) this.host.enter(file.back.map, file.back.at, file.back.hp);
    return true;
  }

  private pickTrial(): void {
    const { host } = this, { best } = this.records;
    host.pick(openTrials(host.quests).map(trial => ({
      label: trialLabel(trial, best[trial.id]),
      onPick: () => host.choose(() => this.start(trial.id), trialPrompt(trial, best[trial.id])),
    })), MIND_PICK.title, MIND_PICK.hint);
  }

  private start(id: MindTrialId): void {
    const { host } = this;
    if (this.borrowed.begin(PREFIX + id, base => trialSlices(base, id), host.spot)) host.enter('mind-ring', { ...MIND_CENTER });
    else host.callout('저장소를 쓸 수 없어 수련을 시작하지 못했다');
  }

  private get borrowed(): BorrowedSave { return new BorrowedSave(practiceStorage(this.host.storage)); }
  private get records(): MindRecords { return parseMindRecords(this.host.storage?.getItem(MIND_TRAINING_SAVE_KEY)); }
}
