import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTS } from '../src/story/quests.ts';
import { completionScenes, inspectScenes, stepMorningScene, talkStepScenes } from '../src/story/talkScenes.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { FERRY_INN, FERRY_NIGHT_START, RIVERBANK_HERO } from '../src/story/chapterTwo.ts';
import { HOLDOUT_START, ISLAND_LANDING } from '../src/world/mistIsland.ts';

const quest = (id) => QUESTS.find(q => q.id === id);
const active = (step) => ({ status: 'active', count: 0, step });
/** 그 퀘스트의 그 단계를 대화로 마쳤을 때의 결과 */
const stepResult = (id, predicate) => {
  const def = quest(id);
  const stepDone = (def.steps ?? [def.objective]).find(predicate);
  assert.ok(stepDone, `${id}에 그런 단계가 있다`);
  return { lines: [], state: {}, progressed: def, stepDone };
};
const kinds = (scenes) => scenes.map(s => s.kind === 'cutscene' ? `cutscene:${s.id}` : s.kind);

test('퀘스트가 넘어가지 않은 대화에는 연출이 없다', () => {
  assert.deepEqual(talkStepScenes(undefined, {}, 'village'), []);
  assert.equal(stepMorningScene(undefined), undefined);
  assert.equal(stepMorningScene({ lines: [], state: {} }), undefined);
});

test('하룻밤을 보내는 단계는 버들목 여관 안이면 그 여관, 아니면 고개의 쉼터에서 쉰다', () => {
  const shelter = stepResult('pass-shelter', o => o.night);
  assert.deepEqual(talkStepScenes(shelter, {}, 'east-pass'), [{ kind: 'night', rest: 'shelter' }]);
  assert.deepEqual(talkStepScenes(shelter, {}, 'in-willow-inn'), [{ kind: 'night', rest: 'willow-inn' }]);
});

test('단계의 아침은 여관에서 쉬고, wake가 있으면 강가에서 그 글로 깬다', () => {
  const plain = stepMorningScene(stepResult('that-night', o => o.morning));
  assert.equal(plain.kind, 'morning');
  assert.equal(plain.rest, 'ferry-inn');
  assert.equal(plain.map, FERRY_INN);
  assert.deepEqual(plain.at, REST_POINTS['ferry-inn'].at);
  const wakeStep = stepResult('rising-boat', o => o.morning && o.wake);
  const wake = stepMorningScene(wakeStep);
  assert.equal(wake.map, 'ferry-village');
  assert.deepEqual(wake.at, RIVERBANK_HERO);
  assert.deepEqual(wake.caption, wakeStep.stepDone.wake);
  assert.equal(wake.rest, 'ferry-inn');
  // 단계의 아침은 물약 알림 뒤로 미룰 수 있게 따로 고르므로, 단계 연출 목록에는 들지 않는다.
  assert.deepEqual(talkStepScenes(wakeStep, {}, 'ferry-village'), []);
});

test('배로 건너는 단계와 강가로 옮기는 단계는 그 자리로 넘어간다', () => {
  const crossing = talkStepScenes(stepResult('mist-island', o => o.cutscene === 'island-crossing'), {}, 'ferry-village');
  assert.deepEqual(kinds(crossing), ['morning']);
  assert.equal(crossing[0].map, 'mist-island');
  assert.deepEqual(crossing[0].at, ISLAND_LANDING);
  assert.equal(crossing[0].caption.boat, 'island');
  assert.equal(crossing[0].rest, undefined);
  const back = talkStepScenes(stepResult('rising-boat', o => o.cutscene === 'return-crossing'), {}, 'mist-island');
  assert.equal(back[0].caption.boat, 'rescue');
  const riverbank = talkStepScenes(stepResult('missing-bronze', o => o.moveTo === 'riverbank'), {}, 'in-ferry-morgan-warehouse');
  assert.equal(riverbank[0].map, 'ferry-village');
  assert.deepEqual(riverbank[0].at, RIVERBANK_HERO);
});

test('컷신 단계는 그 컷신을 튼다', () => {
  for (const [id, cutscene] of [['night-bell', 'night-bell'], ['night-bell', 'river-wake'], ['bell-tongue', 'dull-bell']]) {
    assert.deepEqual(kinds(talkStepScenes(stepResult(id, o => o.cutscene === cutscene), {}, 'ferry-village')), [`cutscene:${cutscene}`]);
  }
});

test('권속은 안개섬에서 안개를 잣는 자의 1단계가 될 때만 갈림길로 다시 들어가며 일어선다', () => {
  const result = { lines: [], state: {}, progressed: quest('mist-weaver'), stepDone: quest('mist-weaver').objective };
  const state = { 'mist-weaver': active(1) };
  assert.deepEqual(talkStepScenes(result, state, 'mist-island'), [{ kind: 'travel', map: 'mist-island', at: HOLDOUT_START }]);
  assert.deepEqual(talkStepScenes(result, state, 'ferry-village'), []);
  assert.deepEqual(talkStepScenes(result, { 'mist-weaver': active(2) }, 'mist-island'), []);
});

test('조안과의 작별과 아린의 화분은 그 사람과 그 단계에서만 아침으로 넘어간다', () => {
  const joan = stepResult('river-end-promise', o => o.npc === 'joan');
  assert.equal(talkStepScenes(joan, {}, 'willow-village')[0].caption.title, '강 끝의 약속');
  const arin = stepResult('arin-flowerpot', o => o.npc === 'arin');
  assert.deepEqual(talkStepScenes(arin, { 'arin-flowerpot': active(12) }, 'willow-village'), []);
  assert.equal(talkStepScenes(arin, { 'arin-flowerpot': active(13) }, 'willow-village')[0].caption.title, '이튿날 아침');
});

test('퀘스트를 마친 뒤의 연출', () => {
  assert.deepEqual(completionScenes(quest('ruan-training')), []);
  assert.deepEqual(completionScenes(quest('mist-weaver'))[0].at, ISLAND_LANDING);
  const rising = completionScenes(quest('rising-boat'), quest('white-flower-mark'));
  assert.deepEqual(kinds(rising), ['callout', 'joan-joins']);
  assert.match(rising[0].text, /2장 끝 → 3장 흰 꽃 표식$/);
  const garden = completionScenes(quest('undying-garden'));
  assert.deepEqual(kinds(garden), ['callout', 'morning']);
  assert.match(garden[0].text, /3장 끝$/);
  assert.match(completionScenes(quest('undying-garden'), quest('refugee-column'))[0].text, /3장 끝 → 4장 행렬의 뒤$/);
  const twoBells = completionScenes(quest('two-bells'))[0];
  assert.deepEqual(twoBells.at, FERRY_NIGHT_START);
  assert.equal(twoBells.rest, undefined);
  const nightBell = completionScenes(quest('night-bell'))[0];
  assert.equal(nightBell.rest, 'ferry-inn');
  assert.equal(nightBell.map, FERRY_INN);
});

test('살펴본 뒤의 연출은 그 자리와 그 단계에서만 한다', () => {
  assert.deepEqual(inspectScenes('sia-illusion', undefined, {}), [{ kind: 'dissolve-sia' }]);
  assert.deepEqual(inspectScenes('willow-dock', undefined, { 'river-end-promise': active(0) }), []);
  assert.deepEqual(inspectScenes('willow-dock', undefined, { 'river-end-promise': active(1) }), [{ kind: 'joan-stays' }]);
  assert.deepEqual(inspectScenes('loosened-vines', undefined, { 'undying-garden': active(13) }), []);
  assert.equal(inspectScenes('loosened-vines', undefined, { 'undying-garden': active(14) })[0].map, 'pond-village');
  assert.equal(inspectScenes('outlet-east', undefined, { 'kaya-snares': active(9) })[0].caption.title, '다시 흐르는 샘');
  assert.deepEqual(inspectScenes('island-cocoons', 5, { 'mist-island': active(5) }), []);
  assert.equal(inspectScenes('island-cocoons', 4, { 'mist-island': active(5) })[0].caption.title, '사당 마당');
  assert.deepEqual(inspectScenes('warehouse-bell', undefined, { 'missing-bronze': active(2) }), []);
  assert.deepEqual(inspectScenes('warehouse-bell', undefined, { 'missing-bronze': active(3) }), [{ kind: 'reenter' }]);
  assert.deepEqual(inspectScenes('moth-nest', undefined, {}), []);
});
