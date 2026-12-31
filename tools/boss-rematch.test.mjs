import test from 'node:test';
import assert from 'node:assert/strict';
import { BossRematch, REMATCH_RETURN_MS, resumeAfterRematch } from '../src/scenes/game/systems/BossRematch.ts';
import { summarizeBossFight } from '../src/combat/bossSummary.ts';
import { SaveStore } from '../src/save/SaveStore.ts';
import { SAVE_KEY, parseSave, serializeSave } from '../src/entities/saveData.ts';
import { FLASK_SAVE_KEY, newFlask, parseFlask, serializeFlask } from '../src/items/healFlask.ts';
import { INVENTORY_SAVE_KEY, parseInventory } from '../src/items/inventory.ts';
import { BOSS_REMATCH_SAVE_KEY, REMATCH_REWARDS, parseBossRematch } from '../src/story/bossRematch.ts';
import { BossPracticeSession } from '../src/story/bossPractice.ts';

const BACK = { map: 'village', at: { x: 400, y: 500 }, hp: 77 };
const DONE = { 'gorge-embers': { status: 'done', count: 1 }, 'refugee-column': { status: 'done', count: 1 } };

function setup() {
  const map = new Map();
  const store = new SaveStore({
    get length() { return map.size; }, key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k),
  });
  store.setItem(SAVE_KEY, serializeSave({ level: 12, xp: 50 }));
  store.setItem(FLASK_SAVE_KEY, serializeFlask(newFlask()));
  const log = [], opened = [];
  const host = { storage: store, quests: DONE, now: 0, spot: BACK, callout: t => log.push(t), reopen: at => opened.push(at) };
  return { store, host, log, opened, rematch: new BossRematch(host) };
}
const summary = (more = {}) => summarizeBossFight({ durationMs: 61_000, peakRank: 'A', perfectParries: 1, justDodges: 0, hitsTaken: 1, ...more });

test('이기면 기록과 상금만 본편에 남고, 돌아가기 전까지 대련용 레벨과 물약 병이 본편 저장에 섞이지 않는다', () => {
  const { store, host, log, opened, rematch } = setup();
  assert.equal(rematch.start('kargas'), true);
  assert.equal(opened[0].map, 'pilgrim-gorge');
  assert.equal(rematch.finish(true, summary()), true);
  assert.match(log[0], /완료 · 1:01 · 최고 A랭크 · 첫 기억 대련 · \+150 G/);
  // 돌아가기를 기다리는 사이에 대련 중이던 장면이 레벨과 물약 병을 저장한다
  store.setItem(SAVE_KEY, serializeSave({ level: 28, xp: 900 }));
  store.setItem(FLASK_SAVE_KEY, serializeFlask({ ...newFlask(), extraCharges: 2, extraHeal: 50 }));
  host.now = REMATCH_RETURN_MS - 1; rematch.update();
  assert.equal(opened.length, 1);
  assert.equal(rematch.returning, true);
  host.now = REMATCH_RETURN_MS; rematch.update(); rematch.update();
  assert.deepEqual(opened.slice(1), [undefined], '한 번만 다시 연다');

  assert.deepEqual(resumeAfterRematch(store), BACK);
  assert.deepEqual(parseSave(store.getItem(SAVE_KEY)), { level: 12, xp: 50 });
  assert.equal(parseFlask(store.getItem(FLASK_SAVE_KEY)).extraCharges, 0);
  assert.equal(parseInventory(store.getItem(INVENTORY_SAVE_KEY)).gold, REMATCH_REWARDS.firstClear);
  assert.equal(parseBossRematch(store.getItem(BOSS_REMATCH_SAVE_KEY)).kargas.clears, 1);
  assert.equal(resumeAfterRematch(store), undefined, '되돌린 뒤에는 다시 돌아가지 않는다');
});

test('겨루기에 지면 기록 없이 돌아오고, 겨루는 중에 장면이 다시 열려도 돌아오지 않는다', () => {
  const { store, log, rematch } = setup();
  rematch.start('bram-duel');
  assert.equal(resumeAfterRematch(store), undefined);
  assert.equal(rematch.finish(false, summary()), true);
  assert.match(log[0], /졌다/);
  assert.deepEqual(resumeAfterRematch(store), BACK);
  assert.equal(store.getItem(BOSS_REMATCH_SAVE_KEY), null);
});

test('도중에 그만두면 바로 돌아오고, 대련이 아니면 아무 일도 하지 않는다', () => {
  const { store, opened, log, rematch } = setup();
  assert.equal(rematch.finish(true, summary()), false);
  assert.equal(rematch.leave(), false);
  assert.deepEqual([opened.length, log.length], [0, 0]);
  rematch.start('kargas');
  assert.equal(rematch.leave(), true);
  assert.deepEqual(opened[1], BACK);
  assert.deepEqual(parseSave(store.getItem(SAVE_KEY)), { level: 12, xp: 50 });
});

test('저장을 맡겨 둔 동안(보스 연습·대련)에는 고를 보스가 없다', () => {
  const { store, rematch } = setup();
  assert.deepEqual(rematch.list().map(b => b.id), ['bram-duel', 'kargas']);
  const practice = new BossPracticeSession(store);
  practice.begin('wall-descender');
  assert.deepEqual(rematch.list(), []);
  practice.end();
  rematch.start('kargas');
  assert.deepEqual(rematch.list(), []);
});
