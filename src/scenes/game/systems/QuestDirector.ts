import type { SaveStorage } from '../../../entities/saveData.ts';
import {
  QUEST_SAVE_KEY, currentObjective, parseQuests, recordEvent, serializeQuests, stepRewardsBetween,
  type EarnedStepReward, type QuestDef, type QuestEvent, type QuestState, type QuestUpdate,
} from '../../../story/quests.ts';

/** 한 번의 일(처치·살펴보기·마무리 일격 …)이 바꾼 퀘스트 */
export interface QuestRecord {
  /** 바뀌기 전 상태 (단계 보상을 셀 때 쓴다) */
  readonly before: QuestState;
  readonly updates: readonly QuestUpdate[];
  /** 화면 가운데 띄울 한 줄 (첫 번째로 바뀐 퀘스트) */
  readonly callout: string;
}

/**
 * 퀘스트 상태와 그 저장. 장면의 `init()`에서 새로 만들며, 만들 때 저장된 상태를 읽어 다시 저장한다
 * (`parseQuests`가 옛 저장을 고친 결과를 남긴다). Phaser를 쓰지 않는 순수 모듈이라 Node 테스트가 직접 부른다.
 * 퀘스트가 바뀐 뒤 머리 위 표시·조사 지점·소환을 맞추는 일(`refreshQuests`)과 보상을 건네는 일은 장면이 한다.
 */
export class QuestDirector {
  /** 지금 퀘스트 상태. 화면 테스트처럼 저장 없이 바꿀 때는 직접 넣고 `save()`를 부른다. */
  state: QuestState;

  private readonly storage: SaveStorage | undefined;

  constructor(storage: SaveStorage | undefined) {
    this.storage = storage;
    this.state = this.load();
    this.save();
  }

  private load(): QuestState {
    try {
      return parseQuests(this.storage?.getItem(QUEST_SAVE_KEY) ?? null);
    } catch {
      return {};
    }
  }

  save(): void {
    try {
      this.storage?.setItem(QUEST_SAVE_KEY, serializeQuests(this.state));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  /** 새 상태로 바꾸고 저장한다. 바뀌기 전 상태를 돌려준다(단계 보상을 셀 때 쓴다). */
  commit(next: QuestState): QuestState {
    const before = this.state;
    this.state = next;
    this.save();
    return before;
  }

  /** 받을지 묻던 서브 퀘스트를 받았다: 그 퀘스트의 상태만 들인다(대화 동안 다른 퀘스트가 바뀌었어도 지우지 않는다). */
  accept(def: QuestDef, accepted: QuestState): QuestState {
    return this.commit({ ...this.state, [def.id]: accepted[def.id]! });
  }

  /** 처치·살펴보기 같은 일을 센다. 바뀐 퀘스트가 없으면 undefined (저장하지 않는다). */
  record(event: QuestEvent): QuestRecord | undefined {
    const { state, updates } = recordEvent(this.state, event);
    if (updates.length === 0) return undefined;
    const before = this.commit(state);
    const u = updates[0];
    const p = this.state[u.quest.id]!;
    const callout = u.ready ? `${u.quest.title} 목표 달성!`
      : u.count >= u.need ? `${u.quest.title}: ${currentObjective(u.quest, p).label}`
        : `${u.quest.title} ${u.count}/${u.need}`;
    return { before, updates, callout };
  }

  /** before 이후 새로 마친 단계의 중간 보상 (대화로 마쳤든 처치·살펴보기로 마쳤든 한 번씩) */
  stepRewards(before: QuestState): EarnedStepReward[] {
    return stepRewardsBetween(before, this.state);
  }
}
