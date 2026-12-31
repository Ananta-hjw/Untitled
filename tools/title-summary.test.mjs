import assert from 'node:assert/strict';
import test from 'node:test';
import { SaveStore } from '../src/save/SaveStore.ts';
import { SAVE_KEY, serializeSave } from '../src/entities/saveData.ts';
import { QUEST_SAVE_KEY, serializeQuests } from '../src/story/quests.ts';
import { REST_SAVE_KEY, serializeRestPoint } from '../src/story/restPoints.ts';
import { BorrowedSave, PRACTICE_KEY, borrowedSaveKey, practiceStorage } from '../src/story/borrowedSave.ts';
import { clearProgressSave, currentChapterOf, titleSaveSummary } from '../src/story/titleSummary.ts';
import { SETTINGS_KEY, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/ui/settingsData.ts';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

test('저장이 없으면 null, 있으면 레벨·장·휴식 지점 요약을 돌려준다', () => {
  const raw = new MemoryStorage();
  const store = new SaveStore(raw);
  assert.equal(titleSaveSummary(store), null);

  store.setItem(SAVE_KEY, serializeSave({ level: 23, xp: 40 }));
  store.setItem(QUEST_SAVE_KEY, serializeQuests({ 'lily-gate': { status: 'active', step: 2, count: 0 } }));
  store.setItem(REST_SAVE_KEY, serializeRestPoint('white-spring-inn'));

  const summary = titleSaveSummary(store);
  assert.equal(summary.level, 23);
  assert.equal(summary.chapterNumber, 5);
  assert.equal(summary.chapterTitle, '하얀 샘');
  assert.match(summary.summaryText, /Lv\. 23/);
  assert.match(summary.summaryText, /5장 하얀 샘/);
  assert.equal(currentChapterOf({}).number, 1);
});

test('새 게임 초기화는 진행 저장만 지우고 조작·소리 설정은 유지한다', () => {
  const raw = new MemoryStorage();
  const store = new SaveStore(raw);
  saveSettings(store, { ...DEFAULT_SETTINGS, bgmVolume: 'low' });
  store.setItem(SAVE_KEY, serializeSave({ level: 12, xp: 5 }));
  store.setItem(QUEST_SAVE_KEY, serializeQuests({ farewell: { status: 'done', count: 1 } }));

  assert.equal(clearProgressSave(store), true);
  assert.equal(titleSaveSummary(store), null);
  assert.equal(loadSettings(store).bgmVolume, 'low');
  assert.ok(raw.getItem(SETTINGS_KEY));
});

test('보스 연습 백업 키는 슬롯별로 분리되어 다른 슬롯 초기화로 지워지지 않는다', () => {
  const raw = new MemoryStorage();
  const slot0 = new SaveStore(raw, undefined, 0);
  const slot1 = new SaveStore(raw, undefined, 1);
  assert.equal(borrowedSaveKey(0), PRACTICE_KEY);
  assert.equal(borrowedSaveKey(1), `${PRACTICE_KEY}.slot1`);
  assert.equal(borrowedSaveKey(2), `${PRACTICE_KEY}.slot2`);

  slot0.setItem(SAVE_KEY, serializeSave({ level: 10, xp: 0 }));
  slot1.setItem(SAVE_KEY, serializeSave({ level: 20, xp: 0 }));
  const b0 = new BorrowedSave(practiceStorage(slot0));
  const b1 = new BorrowedSave(practiceStorage(slot1));
  assert.equal(b0.begin('boss-a', s => s), true);
  assert.equal(b1.begin('boss-b', s => s), true);
  assert.equal(clearProgressSave(slot1), true);
  assert.equal(b1.file, undefined);
  assert.equal(b0.file?.id, 'boss-a');
  assert.ok(raw.getItem(PRACTICE_KEY));
  assert.equal(raw.getItem(borrowedSaveKey(1)), null);
});
