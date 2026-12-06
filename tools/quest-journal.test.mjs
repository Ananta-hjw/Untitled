import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTS, questDef } from '../src/story/quests.ts';
import {
  JOURNAL_ARCS, QUEST_JOURNAL, activeBlocks, currentSection, doneBlocks, journalBlocks, journalLog,
  sectionFlaskCharges, sectionHasFinalReward, sectionLog, sectionStepRewardStates, sectionStepRewards, sectionSummary,
  sectionsDone, stepCount, stepsDone,
} from '../src/story/questJournal.ts';

test('모든 퀘스트에 요약과, 받을 때·목표마다 하나씩의 이야기, 끝난 뒤의 이야기가 있다', () => {
  assert.deepEqual(Object.keys(QUEST_JOURNAL).sort(), QUESTS.map(q => q.id).sort());
  for (const quest of QUESTS) {
    const entry = QUEST_JOURNAL[quest.id];
    assert.ok(entry.summary.trim(), quest.id);
    assert.ok(entry.outcome.trim(), quest.id);
    assert.equal(entry.log.length, stepCount(quest) + 1, `${quest.id}: 받을 때 1 + 목표 ${stepCount(quest)}`);
    for (const line of entry.log) assert.ok(line.trim(), quest.id);
    // 작은 단락이 있는 큰 퀘스트는 단락마다 요약이 있다
    if (quest.sections) assert.equal(entry.sections?.length, quest.sections.length, `${quest.id}: 단락 요약`);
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

test('1·2장 메인 퀘스트는 모두 한 큰 단락에 이야기 순서대로 들어 있고, 서브는 들어가지 않는다', () => {
  const grouped = JOURNAL_ARCS.flatMap(arc => arc.quests);
  assert.equal(new Set(grouped).size, grouped.length, '한 퀘스트는 한 단락에만');
  const mains = QUESTS.filter(q => q.main && !q.sections).map(q => q.id);
  assert.deepEqual(grouped, mains, '메인은 빠짐없이, 이야기 순서대로');
  for (const arc of JOURNAL_ARCS) {
    assert.ok(arc.title.trim() && arc.summary.trim() && arc.quests.length >= 2, arc.id);
    assert.ok([1, 2].includes(arc.chapter), arc.id);
  }
  // 장마다 큰 단락 셋 (3장의 메인 퀘스트 셋과 같은 크기)
  assert.equal(JOURNAL_ARCS.filter(a => a.chapter === 1).length, 3);
  assert.equal(JOURNAL_ARCS.filter(a => a.chapter === 2).length, 3);
});

test('목록은 큰 단락, 그 안은 받은 퀘스트만 작은 단락으로 보인다', () => {
  const state = {
    'ruan-training': { status: 'done', count: 3 },
    'ruan-dodge': { status: 'done', count: 3 },
    'ruan-parry': { status: 'active', count: 1 },
    'doran-gel': { status: 'active', count: 2 },
    'linea-flowers': { status: 'done', count: 1 },
  };
  const active = activeBlocks(state);
  assert.deepEqual(active.map(b => b.id), ['ch1-training', 'doran-gel']);
  const training = active[0];
  assert.deepEqual(training.sections.map(s => [s.title, s.status]), [['마지막 수련', 'done'], ['몸을 빼는 법', 'done'], ['칼로 받아내기', 'active']]);
  assert.equal(training.total, 7);
  assert.equal(sectionsDone(training), 2);
  assert.equal(currentSection(training).quest.id, 'ruan-parry');
  assert.equal(training.direct, false);
  // 서브는 단락이 하나라 누르면 바로 상세
  assert.equal(active[1].direct, true);
  assert.deepEqual(doneBlocks(state).map(b => b.id), ['linea-flowers']);
  // 큰 단락의 마지막 퀘스트를 끝내야 완료 탭으로 간다
  const finished = { ...state, 'ruan-parry': { status: 'done', count: 2 }, 'ruan-field': { status: 'done', count: 5 },
    'eila-potion': { status: 'done', count: 1, step: 1 }, 'vernel-resonance': { status: 'done', count: 1, step: 1 },
    'ruan-forest': { status: 'done', count: 5 }, 'watch-report': { status: 'active', count: 0 } };
  assert.deepEqual(doneBlocks(finished).map(b => b.id), ['ch1-training', 'linea-flowers']);
  assert.deepEqual(activeBlocks(finished).map(b => b.id), ['ch1-festival', 'doran-gel']);
  assert.equal(doneBlocks(finished)[0].summary, JOURNAL_ARCS[0].summary);
  // 보고만 남은 퀘스트가 있으면 큰 단락도 보고 가능
  const ready = journalBlocks({ ...state, 'ruan-parry': { status: 'ready', count: 2 } });
  assert.equal(ready[0].status, 'ready');
  // 습격의 밤 동안 멈춘 첫날 의뢰는 진행 중 탭에 보이지 않는다.
  const raid = { ...state, 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0 } };
  assert.ok(!activeBlocks(raid).some(b => b.id === 'doran-gel'));
});

// 3장의 큰 퀘스트처럼 작은 단락과 중간 보상이 있는 가상의 퀘스트
const step = (label, extra = {}) => ({ label, need: 1, event: 'talk', npc: 'ruan', ...extra });
const BIG = {
  id: 'big', title: '흰 꽃 표식', giver: 'ruan', main: true, rewardXp: 300, rewardGold: 100, offer: [], reminder: [], done: [],
  objective: step('a'),
  steps: [step('a'), step('b', { reward: { xp: 120, gold: 50 } }), step('c'), step('d')],
  sections: [{ title: '강가 길', steps: 2 }, { title: '버들목', steps: 2 }],
};
const BIG_ENTRY = {
  summary: '흰 꽃 표식을 따라 버들목에 닿는다.', outcome: '끝.', sections: ['강가 길을 지났다.', '버들목에 닿았다.'],
  log: ['받음', 'a 마침', 'b 마침', 'c 마침', 'd 마침'],
};

test('큰 퀘스트는 작은 단락을 시작한 만큼 보이고, 단락마다 지난 이야기와 보상이 따로 나온다', () => {
  const blocksAt = progress => journalBlocks({ big: progress }, [BIG], [], { big: BIG_ENTRY });
  const first = blocksAt({ status: 'active', count: 0, step: 1 })[0];
  assert.equal(first.direct, false, '작은 단락이 있으면 단락 목록을 거친다');
  assert.equal(first.total, 2);
  assert.deepEqual(first.sections.map(s => [s.title, s.status]), [['강가 길', 'active']], '아직 시작하지 않은 단락은 숨긴다');
  assert.deepEqual(sectionLog(first.sections[0]), ['받음', 'a 마침']);

  const second = blocksAt({ status: 'active', count: 0, step: 3 })[0];
  assert.deepEqual(second.sections.map(s => [s.title, s.status]), [['강가 길', 'done'], ['버들목', 'active']]);
  assert.deepEqual(sectionLog(second.sections[0]), ['받음', 'a 마침', 'b 마침']);
  assert.deepEqual(sectionLog(second.sections[1]), ['c 마침']);
  assert.equal(sectionSummary(second.sections[0]), '강가 길을 지났다.');
  assert.deepEqual(sectionStepRewards(second.sections[0]), [{ xp: 120, gold: 50 }], '중간 보상은 첫 단락에');
  assert.equal(sectionHasFinalReward(second.sections[0]), false);
  assert.deepEqual(sectionStepRewards(second.sections[1]), []);
  assert.equal(sectionHasFinalReward(second.sections[1]), true, '끝 보상은 마지막 단락에');

  const done = blocksAt({ status: 'done', count: 1, step: 3 })[0];
  assert.equal(done.status, 'done');
  assert.deepEqual(sectionLog(done.sections[1]), ['c 마침', 'd 마침', '끝.']);
});

test('단락 시작 직후의 빈 이야기와 단계 중간 보상의 실제 수령 여부를 정확히 판정한다', () => {
  const midRewardQuest = {
    ...BIG,
    steps: [
      step('a', { reward: { gold: 20 }, rewardFlaskCharges: 1 }),
      step('b'),
      step('c', { reward: { xp: 80 } }),
      step('d'),
    ],
  };
  const blocksAt = progress => journalBlocks({ big: progress }, [midRewardQuest], [], { big: BIG_ENTRY });

  // 1단락 0단계 완료 직후(단락은 아직 active): 0단계 보상은 이미 수령 상태
  const midFirst = blocksAt({ status: 'active', count: 0, step: 1 })[0];
  assert.equal(midFirst.sections[0].status, 'active');
  assert.deepEqual(sectionStepRewardStates(midFirst.sections[0]), [
    { reward: { gold: 20 }, flaskCharges: 1, claimed: true },
  ]);
  assert.equal(sectionFlaskCharges(midFirst.sections[0]), 1);

  // 2단락 첫 진입(step === range[0] === 2): 2단락의 지난 이야기는 비어 있고, 2단계 보상은 미수령
  const startSecond = blocksAt({ status: 'active', count: 0, step: 2 })[0];
  assert.deepEqual(sectionLog(startSecond.sections[1]), []);
  assert.deepEqual(sectionStepRewardStates(startSecond.sections[1]), [
    { reward: { xp: 80 }, flaskCharges: 0, claimed: false },
  ]);

  // 마지막 단락이 보고 대기(ready)일 때도 이미 완료한 2단계의 중간 보상은 수령 상태
  const ready = blocksAt({ status: 'ready', count: 1, step: 3 })[0];
  assert.equal(ready.sections[1].status, 'ready');
  assert.deepEqual(sectionStepRewardStates(ready.sections[1]), [
    { reward: { xp: 80 }, flaskCharges: 0, claimed: true },
  ]);
});
