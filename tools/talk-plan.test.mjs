import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PURCHASE, SHRINE_BELL_ID, SIA_APPARITION_ID, afterTalkSteps, talkPlan, talkSteps } from '../src/story/talkPlan.ts';
import { QUESTS, continueMainQuest, talkTo } from '../src/story/quests.ts';
import { DIALOGUES } from '../src/story/dialogues.ts';
import { INSPECTION_LINES, chapterPhase, villageSignDialogue } from '../src/story/chapterOne.ts';
import { CHAPTER_TWO_INSPECTIONS } from '../src/story/chapterTwo.ts';
import { CLINIC_BED_SPOT, HOME_BED_SPOT } from '../src/story/restPoints.ts';

const quest = id => QUESTS.find(q => q.id === id);
/** 그 메인 퀘스트까지(포함) 모든 메인을 마친 상태 */
const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
/** `before`까지 마치고 `id`의 `step` 단계에 있는 상태 */
const atStep = (before, id, step) => ({ ...doneUpTo(before), [id]: { status: 'active', count: 0, step } });
const stepIndex = (id, predicate) => quest(id).steps.findIndex(predicate);
const kinds = steps => steps.map(s => s.kind);
const ctx = (map, gold = 0, extra = {}) => ({ map, gold, ...extra });

test('퀘스트가 아무 말도 하지 않는 평소 대화: 연출에 알리고, 이어지는 상점을 열고, 입력을 비운다', () => {
  const plan = talkPlan({ id: 'npc-merina', dialogue: 'npc-merina' }, {}, ctx('in-store'));
  assert.equal(plan.kind, 'talk');
  assert.equal(plan.result, undefined);
  assert.equal(plan.npc, 'merina');
  assert.deepEqual(plan.after, [{ kind: 'stage-talked' }, { kind: 'offer', offer: { kind: 'item-shop', shop: 'merina' } }, { kind: 'clear-input' }]);
});

test('메인 퀘스트를 받는 대화: 상태를 바꾸고 새 퀘스트를 알린다', () => {
  const plan = talkPlan({ id: 'npc-ruan' }, {}, ctx('village'));
  assert.equal(plan.result?.accepted?.id, 'ruan-training');
  assert.deepEqual(plan.lines, plan.result.lines);
  assert.deepEqual(kinds(plan.after), ['commit', 'stage-talked', 'callout', 'clear-input']);
  assert.deepEqual(plan.after[0], { kind: 'commit', state: plan.result.state, deferShade: false });
  assert.equal(plan.after[2].text, '새 퀘스트: 마지막 수련');
});

test('퀘스트를 마치는 대화: 완료 알림 → 보상 → 이어지는 일 차례', () => {
  const state = { 'ruan-training': { status: 'ready', count: quest('ruan-training').objective.need } };
  const plan = talkPlan({ id: 'npc-ruan' }, state, ctx('village'));
  assert.equal(plan.result?.completed?.id, 'ruan-training');
  assert.deepEqual(kinds(plan.after), ['commit', 'stage-talked', 'callout', 'rewards', 'clear-input']);
  assert.equal(plan.after[2].text, `퀘스트 완료: ${quest('ruan-training').title} → ${plan.result.next.title}`);
  assert.equal(plan.after[3].def.id, 'ruan-training');
});

test('목표를 진행한 대화의 알림은 다음 목표나 보고하러 가기를 말한다', () => {
  const step = stepIndex('river-end-promise', o => o.npc === 'ren' && !o.cost);
  const plan = talkPlan({ id: 'npc-ren' }, atStep('white-flower-mark', 'river-end-promise', step), ctx('willow-village'));
  assert.equal(plan.result?.progressed?.id, 'river-end-promise');
  const callout = plan.after.find(s => s.kind === 'callout');
  assert.equal(callout.text, `${quest('river-end-promise').title}: ${quest('river-end-promise').steps[step + 1].label}`);
});

test('렌: 지도값을 들은 대화 뒤에는 바로 다시 말을 걸어 값을 치를지 묻는다', () => {
  const step = stepIndex('river-end-promise', o => o.npc === 'ren' && !o.cost);
  const plan = talkPlan({ id: 'npc-ren' }, atStep('white-flower-mark', 'river-end-promise', step), ctx('willow-village'));
  assert.deepEqual(plan.after.at(-2), { kind: 'talk-again' });
});

test('렌의 지도: 골드가 모자라면 알림만, 넉넉하면 먼저 묻고, 고르면 값을 치르고 나머지 값을 묻는다', () => {
  const step = stepIndex('river-end-promise', o => o.npc === 'ren' && o.cost);
  const cost = quest('river-end-promise').steps[step].cost;
  const state = atStep('white-flower-mark', 'river-end-promise', step);
  const short = talkPlan({ id: 'npc-ren' }, state, ctx('willow-village', cost - 1));
  assert.equal(short.kind, 'talk');
  assert.equal(short.result, undefined);
  assert.equal(short.short, `골드가 모자란다 (지도값 ${cost}골드)`);
  assert.ok(!short.after.some(s => s.kind === 'commit'));
  const ask = talkPlan({ id: 'npc-ren' }, state, ctx('willow-village', cost));
  assert.deepEqual(ask, { kind: 'purchase', cost, purchase: quest('river-end-promise').steps[step].purchase });
  const bought = talkPlan({ id: 'npc-ren' }, state, ctx('willow-village', cost, { confirmed: true }));
  assert.equal(bought.after[0].kind, 'commit');
  assert.equal(bought.after[0].cost, cost);
  assert.deepEqual(bought.after.at(-2), { kind: 'ren-remainder' });
});

test('약값: 단계가 창의 글을 정하지 않으면 기본 글로 묻는다', () => {
  const state = { ...doneUpTo('missing-bronze'), 'medicine-debt': { status: 'active', count: 0, step: 0 } };
  const plan = talkPlan({ id: 'npc-herbalist-elder' }, state, ctx('in-ferry-herbalist-shop', 100));
  assert.deepEqual(plan, { kind: 'purchase', cost: 60, purchase: DEFAULT_PURCHASE });
  const paid = talkPlan({ id: 'npc-herbalist-elder' }, state, ctx('in-ferry-herbalist-shop', 100, { confirmed: true }));
  assert.equal(paid.after[0].cost, 60);
});

test('서브 퀘스트 의뢰: 받을지 묻는 것으로 끝나고, 나중에를 고르면 평소 대화처럼 이어 간다', () => {
  const state = continueMainQuest(doneUpTo('missing-bronze'));
  const result = talkTo('bell-ringer-mother', state);
  assert.equal(result?.accepted?.id, 'medicine-debt');
  const plan = talkPlan({ id: 'npc-bell-ringer-mother' }, state, ctx('ferry-village'));
  assert.deepEqual(kinds(plan.after), ['side-offer']);
  assert.equal(plan.after[0].def.id, 'medicine-debt');
  assert.deepEqual(plan.after[0].state, result.state);
  assert.deepEqual(plan.after[0].later, afterTalkSteps({ id: 'npc-bell-ringer-mother' }, state, 'ferry-village', undefined));
});

test('축제 전야의 로제타: 먼저 잔치를 열지 묻고, 도시락 심부름이 남았으면 도시락부터 건넨다', () => {
  const eve = { ...doneUpTo('moth-trail'), 'festival-eve': { status: 'active', count: 0, step: 2 } };
  assert.deepEqual(talkPlan({ id: 'npc-rosetta' }, eve, ctx('in-inn')), { kind: 'confirm-festival' });
  assert.equal(talkPlan({ id: 'npc-rosetta' }, eve, ctx('in-inn', 0, { confirmed: true })).kind, 'talk');
  const lunch = { ...eve, 'teon-lunch': { status: 'active', count: 0 } };
  const plan = talkPlan({ id: 'npc-rosetta' }, lunch, ctx('in-inn'));
  assert.equal(plan.kind, 'talk');
  if (plan.result) assert.equal(plan.result.state['festival-eve'], eve['festival-eve']);
});

test('잔치가 열리는 대화는 수확제 연출을 남기고 광장으로 간다', () => {
  const def = quest('festival-eve');
  const step = def.steps ? def.steps.length - 1 : 0;
  const eve = { ...doneUpTo('moth-trail'), 'festival-eve': { status: 'active', count: 0, ...(def.steps ? { step } : {}) } };
  const plan = talkPlan({ id: `npc-${(def.steps?.[step] ?? def.objective).npc}` }, eve, ctx('in-inn', 0, { confirmed: true }));
  assert.equal(chapterPhase(plan.result.state), 'raid');
  assert.deepEqual(plan.after.at(-1), { kind: 'phase', festival: true, morning: false });
  assert.equal(plan.after.at(-2).kind, 'clear-input');
});

test('습격을 끝내는 대화는 그늘을 늦게 칠하고 아침으로 넘어간다', () => {
  const raid = { ...doneUpTo('festival-eve'), 'village-raid': { status: 'ready', count: 1, step: quest('village-raid').steps.length - 1 } };
  const plan = talkPlan({ id: 'npc-ruan' }, raid, ctx('village'));
  assert.equal(plan.result?.completed?.id, 'village-raid');
  assert.equal(plan.after[0].deferShade, true);
  assert.deepEqual(plan.after.at(-1), { kind: 'phase', festival: false, morning: true });
});

test('밤의 종소리: 방을 얻는 단계는 그늘을 늦게 칠하고 여관의 밤 연출을 튼다', () => {
  const step = stepIndex('night-bell', o => o.cutscene === 'night-bell');
  const plan = talkPlan({ id: 'npc-fog-innkeeper' }, atStep('still-ferry', 'night-bell', step), ctx('in-ferry-inn'));
  assert.equal(plan.after[0].deferShade, true);
  assert.ok(plan.after.some(s => s.kind === 'scene' && s.scene.kind === 'cutscene' && s.scene.id === 'night-bell'));
});

test('물약 병이 커지는 단계 보상은 아침보다 먼저, 알림을 닫은 뒤 아침을 한다', () => {
  const step = stepIndex('rising-boat', o => o.rewardFlaskCharges);
  const def = quest('rising-boat').steps[step];
  const plan = talkPlan({ id: `npc-${def.npc}` }, atStep('mist-weaver', 'rising-boat', step), ctx('ferry-village'));
  const flask = plan.after.find(s => s.kind === 'step-flask');
  assert.ok(flask);
  assert.equal(flask.morning?.kind, 'morning');
  assert.ok(!plan.after.some(s => s.kind === 'scene' && s.scene === flask.morning));
});

test('단계 보상 기술은 연출에 알린 뒤 배운다', () => {
  const def = quest('farewell');
  const result = { lines: [], state: { farewell: { status: 'active', count: 0, step: 1 } }, progressed: def, stepDone: { ...def.steps[0], rewardSkill: 'spin' } };
  const steps = talkSteps({ id: 'npc-ruan' }, 'ruan', result, undefined, {}, 'village');
  assert.deepEqual(kinds(steps).slice(0, 3), ['commit', 'stage-talked', 'learn-skill']);
  assert.equal(steps[2].skill, 'spin');
});

test('사람이 아닌 자리(표지판)는 연출에 알리지 않고, 표지판 글을 보인다', () => {
  const plan = talkPlan({ id: 'village-sign', dialogue: 'village-sign' }, {}, ctx('village'));
  assert.equal(plan.kind, 'talk');
  assert.equal(plan.npc, undefined);
  assert.deepEqual(plan.lines, villageSignDialogue({}) ?? DIALOGUES['village-sign']);
  assert.deepEqual(plan.after, [{ kind: 'clear-input' }]);
});

test('조사 지점은 살펴보기 줄을 1장·2장에서 찾는다', () => {
  const one = Object.keys(INSPECTION_LINES)[0], two = Object.keys(CHAPTER_TWO_INSPECTIONS)[0];
  assert.deepEqual(talkPlan({ id: one }, {}, ctx('village')), { kind: 'inspect', spot: one.slice(6), lines: INSPECTION_LINES[one] });
  assert.deepEqual(talkPlan({ id: two }, {}, ctx('ferry-village')), { kind: 'inspect', spot: two.slice(6), lines: CHAPTER_TWO_INSPECTIONS[two] });
});

test('쉬기 자리: 시온의 집 침대와 갈림길 쉼터는 쉴 수 있는지, 치유소 침대는 치료', () => {
  assert.deepEqual(talkPlan({ id: HOME_BED_SPOT.id }, {}, ctx('in-home')), { kind: 'rest-spot', point: 'home', canRest: true });
  assert.deepEqual(talkPlan({ id: 'rest-fork' }, {}, ctx('white-spring-fork')), { kind: 'rest-spot', point: 'white-spring-fork', canRest: true });
  const raid = { ...doneUpTo('festival-eve'), 'village-raid': { status: 'active', count: 0, step: 0 } };
  assert.deepEqual(talkPlan({ id: HOME_BED_SPOT.id }, raid, ctx('in-home')), { kind: 'rest-spot', point: 'home', canRest: false });
  assert.deepEqual(talkPlan({ id: CLINIC_BED_SPOT.id }, raid, ctx('in-clinic')), { kind: 'clinic-bed' });
  // 4장의 치료소: 재너미 약방 침대도 같은 치료
  assert.deepEqual(talkPlan({ id: 'heal-jaeneomi' }, {}, ctx('in-jaeneomi-apothecary')), { kind: 'clinic-bed' });
});

test('안개섬: 종은 안개를 잣는 자가 깨어 있을 때만 울리고, 환영은 서 있을 때만 말한다', () => {
  assert.deepEqual(talkPlan({ id: SHRINE_BELL_ID }, {}, ctx('mist-island', 0, { weaverAwake: true })), { kind: 'ring-bell' });
  assert.equal(talkPlan({ id: SHRINE_BELL_ID }, {}, ctx('mist-island')).kind, 'talk');
  assert.deepEqual(talkPlan({ id: SIA_APPARITION_ID }, {}, ctx('mist-island', 0, { apparition: true })),
    { kind: 'apparition', lines: DIALOGUES['fog-sia-illusion'] });
});

test('모든 메인 퀘스트의 대화 단계: 상태를 먼저 바꾸고, 입력 비우기 뒤에는 때가 바뀔 때만 한 단계가 온다', () => {
  let checked = 0;
  for (const [i, def] of QUESTS.entries()) {
    if (!def.main || !def.steps) continue;
    const before = QUESTS.slice(0, i).filter(q => q.main).at(-1)?.id;
    for (const [step, objective] of def.steps.entries()) {
      if (objective.event !== 'talk' || objective.cost) continue;
      const state = before ? atStep(before, def.id, step) : { [def.id]: { status: 'active', count: 0, step } };
      const plan = talkPlan({ id: `npc-${objective.npc}` }, state, ctx(objective.map ?? 'village', 0, { confirmed: true }));
      if (plan.kind !== 'talk' || !plan.result) continue;
      checked++;
      assert.equal(plan.after[0].kind, 'commit', `${def.id} ${step}`);
      assert.deepEqual(plan.after[0].state, plan.result.state);
      const clear = plan.after.findIndex(s => s.kind === 'clear-input');
      assert.ok(clear >= 0 && plan.after.length - clear <= 2, `${def.id} ${step}`);
      if (plan.after.length - clear === 2) assert.equal(plan.after.at(-1).kind, 'phase');
      assert.equal(plan.after.filter(s => s.kind === 'callout').length <= 2, true);
    }
  }
  assert.ok(checked > 60, `메인 대화 단계 ${checked}개`);
});
