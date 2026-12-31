import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_SLOT_KEY, GAME_SAVE_BACKUP_KEY, GAME_SAVE_KEY, SaveStore, exportGameSaveJson, gameSaveVersion,
  getActiveSlot, importGameSaveJson, isProgressKey, parseGameSave, serializeGameSave, setActiveSlot, slotSaveKeys,
} from '../src/save/SaveStore.ts';
import { allSlotSummaries } from '../src/story/titleSummary.ts';
import { loadProgress, saveProgress, SAVE_KEY } from '../src/entities/saveData.ts';
import { QUEST_SAVE_KEY, parseQuests, serializeQuests } from '../src/story/quests.ts';
import { SETTINGS_KEY } from '../src/ui/settingsData.ts';

/** localStorage처럼 키를 훑을 수 있는 가짜 저장소. setItem이 몇 번 불렸는지와 쓰기 실패도 흉내 낸다. */
function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    writes: 0,
    failWrites: false,
    get length() { return data.size; },
    key(i) { return [...data.keys()][i] ?? null; },
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) {
      if (storage.failWrites) throw new Error('QuotaExceededError');
      storage.writes++;
      data.set(key, String(value));
    },
    removeItem(key) { data.delete(key); },
    keys() { return [...data.keys()].sort(); },
  };
  return storage;
}

const progress = JSON.stringify({ version: 1, level: 4, xp: 10 });

test('진행 키만 묶은 저장의 칸이 되고 설정·묶은 저장·백업·시험 키는 아니다', () => {
  assert.equal(isProgressKey(SAVE_KEY), true);
  assert.equal(isProgressKey(QUEST_SAVE_KEY), true);
  assert.equal(isProgressKey('untitled-rpg.world-gates'), true);
  assert.equal(isProgressKey(SETTINGS_KEY), false);
  assert.equal(isProgressKey(GAME_SAVE_KEY), false);
  assert.equal(isProgressKey(GAME_SAVE_BACKUP_KEY), false);
  assert.equal(isProgressKey('untitled-rpg.save.probe'), false);
  assert.equal(isProgressKey('other-app.save'), false);
});

test('첫 실행: 옛 키를 묶은 저장 하나로 옮기고, 쓴 뒤에만 옛 키를 지운다 (설정은 그대로)', () => {
  const quests = JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'done', count: 3 } } });
  const raw = fakeStorage({
    [SAVE_KEY]: progress,
    [QUEST_SAVE_KEY]: quests,
    'untitled-rpg.rest': '"inn"',
    [SETTINGS_KEY]: '{"buttonSize":1}',
    'other-app.thing': 'x',
  });
  const store = new SaveStore(raw);
  assert.deepEqual(raw.keys(), [SETTINGS_KEY, 'other-app.thing', GAME_SAVE_KEY].sort());
  assert.equal(raw.writes, 1, '한 번의 setItem으로 통째로 쓴다');
  assert.deepEqual(loadProgress(store), { level: 4, xp: 10 });
  assert.equal(parseQuests(store.getItem(QUEST_SAVE_KEY))['ruan-training'].status, 'done');
  assert.equal(store.getItem('untitled-rpg.rest'), '"inn"');
  assert.equal(store.getItem(SETTINGS_KEY), '{"buttonSize":1}');
  // 저장 파일에는 버전과 칸이 있다.
  const file = JSON.parse(raw.getItem(GAME_SAVE_KEY));
  assert.equal(file.v, gameSaveVersion());
  assert.equal(file.slices[SAVE_KEY], progress);
  // 다음 실행에서는 옮길 것이 없으니 쓰지 않는다.
  const writes = raw.writes;
  const again = new SaveStore(raw);
  assert.equal(raw.writes, writes);
  assert.deepEqual(loadProgress(again), { level: 4, xp: 10 });
});

test('새 저장을 쓰지 못하면 옛 키를 지우지 않고, 이번 실행은 옮긴 값을 그대로 읽는다', () => {
  const raw = fakeStorage({ [SAVE_KEY]: progress });
  raw.failWrites = true;
  const store = new SaveStore(raw);
  assert.equal(raw.getItem(SAVE_KEY), progress, '옛 키가 남아 있다');
  assert.equal(raw.getItem(GAME_SAVE_KEY), null);
  assert.deepEqual(loadProgress(store), { level: 4, xp: 10 });
  // 저장 공간이 다시 생기면 다음 실행이 옮긴다.
  raw.failWrites = false;
  const later = new SaveStore(raw);
  assert.equal(raw.getItem(SAVE_KEY), null);
  assert.deepEqual(loadProgress(later), { level: 4, xp: 10 });
});

test('쓰기는 칸 하나만 바꾸고, 같은 값이면 쓰지 않으며, 지우면 칸이 빠진다', () => {
  const raw = fakeStorage();
  const store = new SaveStore(raw);
  saveProgress(store, { level: 2, xp: 5 });
  store.setItem(QUEST_SAVE_KEY, serializeQuests(parseQuests(null)));
  const writes = raw.writes;
  saveProgress(store, { level: 2, xp: 5 });
  assert.equal(raw.writes, writes, '같은 값은 다시 쓰지 않는다');
  store.removeItem(SAVE_KEY);
  assert.equal(loadProgress(store), null);
  assert.notEqual(store.getItem(QUEST_SAVE_KEY), null, '다른 칸은 그대로다');
  assert.deepEqual(Object.keys(store.snapshot()), [QUEST_SAVE_KEY]);
});

test('같은 저장소를 쓰는 다른 SaveStore가 쓴 것도 바로 보인다', () => {
  const raw = fakeStorage();
  const a = new SaveStore(raw);
  const b = new SaveStore(raw);
  saveProgress(a, { level: 3, xp: 0 });
  assert.deepEqual(loadProgress(b), { level: 3, xp: 0 });
  b.setItem('untitled-rpg.rest', '"home"');
  assert.equal(a.getItem('untitled-rpg.rest'), '"home"');
  assert.deepEqual(loadProgress(a), { level: 3, xp: 0 }, '둘이 번갈아 써도 칸을 잃지 않는다');
});

test('직전 저장을 백업으로 남기고, 묶은 저장이 깨지면 백업을 읽는다', () => {
  const raw = fakeStorage();
  const store = new SaveStore(raw);
  saveProgress(store, { level: 2, xp: 0 });
  assert.equal(raw.getItem(GAME_SAVE_BACKUP_KEY), null, '첫 저장에는 남길 직전 저장이 없다');
  saveProgress(store, { level: 3, xp: 0 });
  assert.deepEqual(parseGameSave(raw.getItem(GAME_SAVE_BACKUP_KEY))[SAVE_KEY], JSON.stringify({ version: 1, level: 2, xp: 0 }));
  raw.setItem(GAME_SAVE_KEY, '{"v":1,"slices":');
  const restored = new SaveStore(raw);
  assert.deepEqual(loadProgress(restored), { level: 2, xp: 0 });
  // 깨진 저장 위에 새로 쓸 때 백업(마지막으로 제대로 읽은 저장)은 깨진 것으로 덮지 않는다.
  saveProgress(restored, { level: 5, xp: 0 });
  assert.deepEqual(loadProgress(new SaveStore(raw)), { level: 5, xp: 0 });
  assert.equal(parseGameSave(raw.getItem(GAME_SAVE_BACKUP_KEY))[SAVE_KEY], JSON.stringify({ version: 1, level: 2, xp: 0 }));
});

test('둘 다 깨졌거나 모양이 틀리면 새로 시작하고, 문자열이 아닌 칸만 버린다', () => {
  assert.equal(parseGameSave(null), null);
  assert.equal(parseGameSave('nope'), null);
  assert.equal(parseGameSave('{"v":0,"slices":{}}'), null);
  assert.equal(parseGameSave('{"v":1,"slices":[]}'), null);
  assert.deepEqual(parseGameSave(JSON.stringify({ v: 1, slices: { [SAVE_KEY]: progress, [QUEST_SAVE_KEY]: 7, [SETTINGS_KEY]: '{}' } })),
    { [SAVE_KEY]: progress });
  const raw = fakeStorage({ [GAME_SAVE_KEY]: 'x', [GAME_SAVE_BACKUP_KEY]: 'y' });
  assert.equal(loadProgress(new SaveStore(raw)), null);
});

test('옮기는 함수 목록으로 옛 버전의 저장을 올리고, 더 새 버전은 그대로 읽는다', () => {
  const rename = (slices) => {
    const { 'untitled-rpg.old-name': old, ...rest } = slices;
    return old === undefined ? rest : { ...rest, 'untitled-rpg.new-name': old };
  };
  const migrations = [rename];
  assert.equal(gameSaveVersion(migrations), 2);
  const v1 = JSON.stringify({ v: 1, slices: { 'untitled-rpg.old-name': 'a', [SAVE_KEY]: progress } });
  assert.deepEqual(parseGameSave(v1, migrations), { 'untitled-rpg.new-name': 'a', [SAVE_KEY]: progress });
  const raw = fakeStorage({ [GAME_SAVE_KEY]: v1 });
  const store = new SaveStore(raw, migrations);
  assert.equal(store.getItem('untitled-rpg.new-name'), 'a');
  store.setItem(SAVE_KEY, progress.replace('10', '11'));
  assert.equal(JSON.parse(raw.getItem(GAME_SAVE_KEY)).v, 2, '다음 쓰기에 새 버전으로 저장한다');
  assert.equal(JSON.parse(serializeGameSave({}, migrations)).v, 2);
  const future = JSON.stringify({ v: 9, slices: { [SAVE_KEY]: progress } });
  assert.deepEqual(parseGameSave(future), { [SAVE_KEY]: progress });
});

test('묶은 저장이 있어도 낱개로 남은 옛 키가 이긴다 (묶기 전 앱이 마지막에 쓴 값)', () => {
  const raw = fakeStorage();
  saveProgress(new SaveStore(raw), { level: 2, xp: 0 });
  raw.setItem(SAVE_KEY, progress);
  const store = new SaveStore(raw);
  assert.equal(raw.getItem(SAVE_KEY), null);
  assert.deepEqual(loadProgress(store), { level: 4, xp: 10 });
});

test('멀티 세이브 슬롯(3칸)은 서로 완전히 분리되고, 슬롯 0은 기존 저장 키와 호환한다', () => {
  const raw = fakeStorage();
  assert.equal(getActiveSlot(raw), 0);
  assert.deepEqual(slotSaveKeys(0), { key: GAME_SAVE_KEY, backupKey: GAME_SAVE_BACKUP_KEY });
  assert.equal(isProgressKey(ACTIVE_SLOT_KEY), false);
  assert.equal(isProgressKey(slotSaveKeys(1).key), false);
  assert.equal(isProgressKey(slotSaveKeys(2).backupKey), false);

  saveProgress(new SaveStore(raw, undefined, 0), { level: 5, xp: 10 });
  setActiveSlot(raw, 1);
  assert.equal(getActiveSlot(raw), 1);
  saveProgress(new SaveStore(raw), { level: 12, xp: 30 });

  assert.deepEqual(loadProgress(new SaveStore(raw, undefined, 0)), { level: 5, xp: 10 });
  assert.deepEqual(loadProgress(new SaveStore(raw, undefined, 1)), { level: 12, xp: 30 });
  assert.equal(loadProgress(new SaveStore(raw, undefined, 2)), null);

  const summaries = allSlotSummaries(raw);
  assert.equal(summaries.length, 3);
  assert.equal(summaries[0].summary?.level, 5);
  assert.equal(summaries[1].summary?.level, 12);
  assert.equal(summaries[2].summary, null);
});

test('JSON 백업 내보내기·불러오기: 정상 파일은 복원하고 깨졌거나 빈 파일은 기존 저장을 지킨다', () => {
  const raw = fakeStorage();
  const slot0 = new SaveStore(raw, undefined, 0);
  const slot2 = new SaveStore(raw, undefined, 2);
  assert.equal(exportGameSaveJson(slot0), null, '비어 있는 슬롯은 내보내지 않는다');

  saveProgress(slot0, { level: 8, xp: 25 });
  const exported = exportGameSaveJson(slot0);
  assert.ok(exported && exported.includes('"slices"'));

  const ok = importGameSaveJson(slot2, exported);
  assert.equal(ok.ok, true);
  assert.deepEqual(loadProgress(slot2), { level: 8, xp: 25 });

  // 잘못된 JSON / 빈 slices는 거부하고 기존 슬롯 2를 덮어쓰지 않는다.
  assert.equal(importGameSaveJson(slot2, '{broken').ok, false);
  assert.equal(importGameSaveJson(slot2, JSON.stringify({ v: 1, slices: {} })).ok, false);
  assert.deepEqual(loadProgress(slot2), { level: 8, xp: 25 });
});
