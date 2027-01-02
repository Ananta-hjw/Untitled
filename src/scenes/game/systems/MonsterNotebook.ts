import { VERTICAL_SPEED_RATIO } from '../../../config.ts';
import type { SaveStorage } from '../../../entities/saveData.ts';
import {
  EMPTY_NOTEBOOK, NOTEBOOK_KEEPSAKE, NOTEBOOK_SAVE_KEY, NOTEBOOK_SIGHT, entryState, notebookEntry, parseNotebook, recordKill, recordMeeting,
  serializeNotebook, settleNotebook, startNotebook, type NotebookEntryId, type NotebookMilestone, type NotebookSave,
} from '../../../story/monsterNotebook.ts';
import { notebookOpen } from '../../../story/chapterSeven.ts';
import type { ItemId } from '../../../items/inventory.ts';
import type { QuestState } from '../../../story/quests.ts';

/** 수첩이 볼 수 있는 적 한 마리 */
export interface NotebookFoe {
  readonly kind?: string;
  readonly midBoss?: string;
  /** 시험이나 다른 적이 불러낸 적: 적지 않는다 */
  readonly rewardless?: boolean;
  readonly character: { readonly x: number; readonly y: number; readonly alive: boolean };
}

export interface NotebookHost {
  readonly storage: SaveStorage | undefined;
  readonly quests: QuestState;
  say(text: string): void;
  reward(gold: number, items: ReadonlyArray<{ id: ItemId; count: number }>): void;
  /** 누적 완전 기록 마일스톤 달성 보상 (골드·물약 강화 등) */
  milestone?(reward: NotebookMilestone): void;
}

/** 둘레에 새 마물이 있는지 살피는 간격 (게임 시계 ms) */
const LOOK_EVERY_MS = 400;

/** 마물 수첩을 적는 일: 만남과 처치를 적고, 다 채운 지역의 보상을 준다. 규칙은 story/monsterNotebook.ts */
export class MonsterNotebook {
  private save: NotebookSave = EMPTY_NOTEBOOK;
  private started = false;
  private nextLookAt = 0;
  private readonly host: NotebookHost;

  constructor(host: NotebookHost) {
    this.host = host;
  }

  /** 베르넬에게 수첩을 받았는지 */
  get owned(): boolean { return this.started; }
  get pages(): NotebookSave { return this.save; }

  /** 퀘스트가 바뀔 때마다: 수첩을 막 받았으면 첫 장을 펴고, 이야기로 채워진 지역을 셈한다. */
  sync(): void {
    if (!notebookOpen(this.host.quests)) return;
    if (!this.started) {
      this.started = true;
      const kept = parseNotebook(this.host.storage?.getItem(NOTEBOOK_SAVE_KEY) ?? null);
      if (kept) this.save = kept;
      else this.keep(startNotebook(this.host.quests));
    }
    this.settle();
  }

  /** 가까이 온 마물을 만난 것으로 적는다 */
  update(now: number, hero: { x: number; y: number }, foes: readonly NotebookFoe[]): void {
    if (!this.started || now < this.nextLookAt) return;
    this.nextLookAt = now + LOOK_EVERY_MS;
    for (const foe of foes) {
      const id = this.idOf(foe);
      if (!id || !foe.character.alive || this.save.met.includes(id)) continue;
      if (Math.hypot(foe.character.x - hero.x, (foe.character.y - hero.y) / VERTICAL_SPEED_RATIO) > NOTEBOOK_SIGHT) continue;
      const target = notebookEntry(id)!;
      const fresh = entryState(target, this.save, this.host.quests) === 'unseen';
      this.keep(recordMeeting(this.save, id));
      if (fresh) this.host.say(`마물 수첩에 적었다 · ${target.name}`);
    }
  }

  killed(foe: NotebookFoe): void {
    const id = this.idOf(foe);
    if (!this.started || !id) return;
    const target = notebookEntry(id)!, { quests } = this.host;
    const known = entryState(target, this.save, quests) === 'full';
    const next = recordKill(this.save, id);
    if (next === this.save) return;
    this.keep(next);
    if (known || entryState(target, next, quests) !== 'full') return;
    this.host.say(`마물 수첩 · ${target.name}의 약점을 적었다`);
    this.settle();
  }

  private idOf(foe: NotebookFoe): NotebookEntryId | undefined {
    return foe.rewardless ? undefined : notebookEntry(foe.midBoss ?? foe.kind ?? '')?.id;
  }

  private settle(): void {
    const { save, prize } = settleNotebook(this.save, this.host.quests);
    if (!prize) return;
    this.keep(save);
    for (const region of prize.regions) this.host.say(`마물 수첩 · ${region.title}의 쪽을 다 채웠다`);
    if (prize.finished) this.host.say('마물 수첩을 모두 채웠다 · 리네아가 그린 표지');
    if (prize.gold > 0 || prize.finished) {
      this.host.reward(prize.gold, prize.finished ? [{ id: NOTEBOOK_KEEPSAKE, count: 1 }] : []);
    }
    for (const m of prize.milestones) {
      this.host.say(`마물 수첩 누적 ${m.count}종 달성 (${m.title}) · ${m.summary}`);
      this.host.milestone?.(m);
    }
  }

  private keep(save: NotebookSave): void {
    this.save = save;
    try { this.host.storage?.setItem(NOTEBOOK_SAVE_KEY, serializeNotebook(save)); } catch { /* 저장소가 막히면 이번 실행 동안만 */ }
  }
}
