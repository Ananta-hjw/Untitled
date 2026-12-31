import { loadProgress, type SaveStorage } from '../entities/saveData.ts';
import { QUEST_SAVE_KEY, parseQuests, type QuestId, type QuestState } from './quests.ts';
import { CHAPTERS } from './chapterCards.ts';
import { REST_SAVE_KEY, parseRestPoint } from './restPoints.ts';
import { borrowedSaveKey, practiceStorage } from './borrowedSave.ts';
import { isProgressKey, SAVE_SLOTS, SaveStore, type RawStorage, type SaveSlot } from '../save/SaveStore.ts';

/**
 * 타이틀 화면의 이어하기 요약과 새 게임 초기화 (Phaser 없음, `tools/title-summary.test.mjs`).
 */
export interface TitleSaveSummary {
  readonly level: number;
  readonly chapterNumber: number;
  readonly chapterTitle: string;
  readonly placeName: string;
  readonly summaryText: string;
}

const CHAPTER_STARTS: ReadonlyArray<{ readonly n: number; readonly quest: QuestId }> = [
  { n: 2, quest: 'farewell' },
  { n: 3, quest: 'white-flower-mark' },
  { n: 4, quest: 'refugee-column' },
  { n: 5, quest: 'lily-gate' },
];

/** 퀘스트 진행 상태에서 현재 장 번호와 제목을 고른다. */
export function currentChapterOf(quests: QuestState): { number: number; title: string } {
  let n = 1;
  for (const ch of CHAPTERS) {
    if (ch.endsWith && quests[ch.endsWith]?.status === 'done' && ch.n < CHAPTERS.length) {
      n = Math.max(n, ch.n + 1);
    }
  }
  for (const s of CHAPTER_STARTS) {
    if (quests[s.quest]) n = Math.max(n, s.n);
  }
  const def = CHAPTERS.find(c => c.n === n) ?? CHAPTERS[0]!;
  return { number: def.n, title: def.title };
}

/** 진행 중인 저장이 있으면 이어하기 요약을 돌려주고, 처음 시작이면 null. */
export function titleSaveSummary(storage: SaveStorage | undefined): TitleSaveSummary | null {
  if (!storage) return null;
  const progress = loadProgress(storage);
  const quests = parseQuests(storage.getItem(QUEST_SAVE_KEY));
  const hasQuests = Object.keys(quests).length > 0;
  if (!progress && !hasQuests) return null;
  const level = progress?.level ?? 1;
  const chapter = currentChapterOf(quests);
  const restPoint = parseRestPoint(storage.getItem(REST_SAVE_KEY));
  const placeName = restPoint?.name ?? '로웬 마을';
  return {
    level,
    chapterNumber: chapter.number,
    chapterTitle: chapter.title,
    placeName,
    summaryText: `Lv. ${level} · ${chapter.number}장 ${chapter.title} · ${placeName}`,
  };
}

export interface SlotSummaryEntry {
  readonly slot: SaveSlot;
  readonly summary: TitleSaveSummary | null;
}

/** 세 저장 슬롯(0~2) 각각의 이어하기 요약을 돌려준다. */
export function allSlotSummaries(raw: RawStorage | undefined): SlotSummaryEntry[] {
  return SAVE_SLOTS.map(slot => ({
    slot,
    summary: raw ? titleSaveSummary(new SaveStore(raw, undefined, slot)) : null,
  }));
}

/**
 * 진행 저장만 초기화한다(조작·소리 설정 `untitled-rpg.settings`는 유지).
 * 이 칸의 보스 연습 백업(`borrowedSaveKey`)도 함께 비운다.
 */
export function clearProgressSave(storage: SaveStorage | undefined): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(borrowedSaveKey((storage as { readonly slot?: SaveSlot }).slot));
    const store = practiceStorage(storage);
    if (store) {
      store.replaceAll({});
      return true;
    }
    const raw = storage as SaveStorage & { readonly length?: number; key?(i: number): string | null };
    if (typeof raw.length === 'number' && typeof raw.key === 'function') {
      const keys: string[] = [];
      for (let i = 0; i < raw.length; i++) {
        const k = raw.key(i);
        if (k && isProgressKey(k)) keys.push(k);
      }
      for (const k of keys) storage.removeItem(k);
    }
    return true;
  } catch {
    return false;
  }
}
