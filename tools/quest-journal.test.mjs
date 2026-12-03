import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTS, questDef } from '../src/story/quests.ts';
import { QUEST_JOURNAL, activeJournal, doneJournal, journalLog, stepCount, stepsDone } from '../src/story/questJournal.ts';

test('모든 퀘스트에 요약과, 받을 때·목표마다 하나씩의 이야기, 끝난 뒤의 이야기가 있다', () => {
  assert.deepEqual(Object.keys(QUEST_JOURNAL).sort(), QUESTS.map(q => q.id).sort());
  for (const quest of QUESTS) {
    const entry = QUEST_JOURNAL[quest.id];
    assert.ok(entry.summary.trim(), quest.id);
    assert.ok(entry.outcome.trim(), quest.id);
    assert.equal(entry.log.length, stepCount(quest) + 1, `${quest.id}: 받을 때 1 + 목표 ${stepCount(quest)}`);
    for (const line of entry.log) assert.ok(line.trim(), quest.id);
  }
});

test('상세 이야기는 마친 목표까지만 보이고, 끝난 퀘스트는 마지막 이야기까지 보인다', () => {
  const raid = questDef('village-raid');
  const log = QUEST_JOURNAL['village-raid'].log;
  assert.deepEqual(journalLog(raid, { status: 'active', count: 2 }), log.slice(0, 1), '받기만 했으면 받을 때 이야기만');
  assert.deepEqual(journalLog(raid, { status: 'active', count: 0, step: 3 }), log.slice(0, 4));
  assert.equal(stepsDone(raid, { status: 'ready', count: 1, step: 6 }), 7);
  assert.deepEqual(journalLog(raid, { status: 'ready', count: 1, step: 6 }), log);
  assert.deepEqual(journalLog(raid, { status: 'done', count: 1, step: 6 }), [...log, QUEST_JOURNAL['village-raid'].outcome]);
  // 목표가 하나인 퀘스트
  const field = questDef('ruan-field');
  assert.equal(journalLog(field, { status: 'active', count: 4 }).length, 1);
  assert.equal(journalLog(field, { status: 'ready', count: 5 }).length, 2);
  assert.equal(journalLog(field, { status: 'done', count: 5 }).length, 3);
});

test('진행 중 탭은 메인 먼저, 완료 탭은 메인 먼저 최근 것부터 보인다', () => {
  const state = {
    'ruan-training': { status: 'done', count: 3 },
    'ruan-dodge': { status: 'done', count: 3 },
    'ruan-parry': { status: 'active', count: 1 },
    'doran-gel': { status: 'active', count: 2 },
    'linea-flowers': { status: 'done', count: 1 },
  };
  assert.deepEqual(activeJournal(state).map(i => i.quest.id), ['ruan-parry', 'doran-gel']);
  assert.deepEqual(doneJournal(state).map(i => i.quest.id), ['ruan-dodge', 'ruan-training', 'linea-flowers']);
  // 습격의 밤 동안 멈춘 첫날 의뢰는 진행 중 탭에 보이지 않는다.
  const raid = { ...state, 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0 } };
  assert.ok(!activeJournal(raid).some(i => i.quest.id === 'doran-gel'));
});
