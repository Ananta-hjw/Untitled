import assert from 'node:assert/strict';
import test from 'node:test';
import { TalkFlow } from '../src/scenes/game/TalkFlow.ts';
import { QUESTS, continueMainQuest } from '../src/story/quests.ts';
import { HOME_BED_SPOT } from '../src/story/restPoints.ts';
import { REN_REMAINDER } from '../src/story/chapterThree.ts';
import { EILA_HEAL_PROMPT, MAGDA_HEAL_PROMPT } from '../src/story/choicePrompts.ts';

const quest = id => QUESTS.find(q => q.id === id);
const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));

/** 하는 일을 적어 두는 가짜 장면. 대화 상자와 확인 창은 `close()`·`yes()`·`no()`로 닫는다. */
function fakeHost(quests, extra = {}) {
  const log = [];
  let lines, choice;
  const person = { currentStoryAction: 'idle', def: { id: 'someone' }, setStoryAction: a => log.push(`pose:${a}`) };
  const host = {
    quests, map: 'village', gold: 0, hp: 50, maxHp: 100, weaverAwake: false, apparition: false,
    get choosing() { return !!choice; },
    choose: (yes, prompt, no) => { choice = { yes, prompt, no }; log.push(`choose:${prompt?.title ?? '축제 전야'}`); },
    callout: text => log.push(`callout:${text}`),
    clearAttackInput: () => log.push('clear-attack'),
    clearHoldInputs: () => log.push('clear-hold'),
    clearAfterTalk: () => log.push('clear-after'),
    ringBell: () => log.push('ring'),
    showApparition: () => log.push('apparition'),
    rest: point => log.push(`rest:${point}`),
    campfire: () => undefined,
    openCampfire: (point, id) => log.push(`camp-scene:${point}:${id}`),
    campfireLine: line => log.push(`camp-line:${line.speaker}`),
    campfireChoice: () => log.push('camp-choice'),
    campfireSeen: (id, answer) => log.push(`campfire:${id}:${answer ?? ''}`),
    healAtClinic: () => log.push('heal'),
    inspect: (_t, spot) => log.push(`inspect:${spot}`),
    prepareTalk: () => { log.push('prepare'); return person; },
    dialoguePoses: () => undefined,
    showLines: (l, onClose, onLine) => { lines = onClose; log.push(`lines:${l.length}`); onLine?.(0); },
    flaskHeal: () => 50,
    commit: (state, cost, defer) => { host.quests = state; log.push(`commit:${cost ?? ''}:${defer}`); },
    stageTalked: () => log.push('stage'),
    learnSkill: s => log.push(`skill:${s}`),
    stepFlask: (_h, then) => { log.push('step-flask'); then?.(); },
    playScene: s => log.push(`scene:${s.kind}`),
    rewards: (def, _oldHeal, next) => { log.push(`rewards:${def.id}`); next(); },
    acceptSide: def => log.push(`accept:${def.id}`),
    pay: cost => { host.gold -= cost; log.push(`pay:${cost}`); },
    renFarewell: debt => log.push(`ren:${debt}`),
    openShop: offer => log.push(`shop:${offer.kind}`),
    boardJoanBoat: () => log.push('boat'),
    startKite: () => log.push('kite'),
    phase: (f, m) => log.push(`phase:${f}:${m}`),
    ...extra,
  };
  return {
    host, log,
    close: () => { const f = lines; lines = undefined; f(); },
    yes: () => { const c = choice; choice = undefined; c.yes(); },
    no: () => { const c = choice; choice = undefined; c.no?.(); },
    get prompt() { return choice?.prompt; },
  };
}

test('평소 대화: 준비 → 줄 → 닫으면 연출 알림 → 상점 → 입력 비우기', () => {
  const fake = fakeHost({}, { map: 'in-store' });
  new TalkFlow(fake.host).open({ id: 'npc-merina', dialogue: 'npc-merina' });
  fake.close();
  assert.deepEqual(fake.log.filter(l => !l.startsWith('lines')), ['prepare', 'stage', 'shop:item-shop', 'clear-after']);
});

test('확인 창이 열려 있으면 말을 걸지 않는다', () => {
  const fake = fakeHost({}, { choosing: true });
  Object.defineProperty(fake.host, 'choosing', { value: true });
  new TalkFlow(fake.host).open({ id: 'npc-ruan' });
  assert.deepEqual(fake.log, []);
});

test('퀘스트를 마치는 대화: 상태 → 연출 알림 → 완료 알림 → 보상 → 입력', () => {
  const fake = fakeHost({ 'ruan-training': { status: 'ready', count: quest('ruan-training').objective.need } });
  new TalkFlow(fake.host).open({ id: 'npc-ruan' });
  fake.close();
  assert.deepEqual(fake.log.slice(2).map(l => l.split(':')[0]), ['commit', 'stage', 'callout', 'rewards', 'clear-after']);
});

test('보상이 강화 카드를 띄우면 카드를 닫은 뒤에야 남은 단계(입력 비우기)를 잇는다', () => {
  let closeCard;
  const fake = fakeHost({ 'ruan-training': { status: 'ready', count: quest('ruan-training').objective.need } }, {
    rewards: (def, _oldHeal, next) => { fake.log.push(`rewards:${def.id}`); closeCard = next; },
  });
  new TalkFlow(fake.host).open({ id: 'npc-ruan' });
  fake.close();
  assert.equal(fake.log.at(-1), 'rewards:ruan-training', '카드가 열려 있는 동안은 기다린다');
  closeCard();
  assert.equal(fake.log.at(-1), 'clear-after');
});

test('집 침대: 쉴 수 있으면 쉬어 가기 창, 고르면 쉰다', () => {
  const fake = fakeHost({});
  new TalkFlow(fake.host).open({ id: HOME_BED_SPOT.id });
  assert.equal(fake.prompt.title, '시온의 집에서 쉬어 가기');
  assert.match(fake.prompt.summary, /50 \/ 100 → 100 \/ 100/);
  fake.yes();
  assert.deepEqual(fake.log, ['clear-hold', 'choose:시온의 집에서 쉬어 가기', 'rest:home']);
});

test('모닥불 대화가 기다리면 불꽃 표시를 달고, 대화 → 선택 → 갈래 → 뒷줄 → 기록 → 쉬기 순서로 간다', () => {
  const script = {
    lines: [{ speaker: '조안', text: '왜 떠나왔어?' }],
    choice: { title: '조안의 물음', text: '왜?', options: [
      { answer: 'linea', label: '리네아', lines: [{ speaker: '시온', text: '리네아' }] },
      { answer: 'sia', label: '시아', lines: [{ speaker: '시온', text: '시아' }, { speaker: '조안', text: '찾을 수 있어' }] },
    ] },
    tail: [{ speaker: '조안', text: '데려다줄게' }],
  };
  const fake = fakeHost({}, { campfire: point => point === 'home' ? { id: 'joan-why', script } : undefined });
  new TalkFlow(fake.host).open({ id: HOME_BED_SPOT.id });
  assert.match(fake.prompt.yes, /🔥/);
  assert.match(fake.prompt.hint, /나눌 이야기/);
  fake.yes();
  fake.close();
  assert.equal(fake.prompt.yes, '리네아');
  assert.equal(fake.prompt.no, '시아');
  fake.no();
  fake.close();
  fake.close();
  assert.deepEqual(fake.log.slice(2), ['camp-scene:home:joan-why', 'lines:1', 'camp-line:조안', 'camp-choice', 'choose:조안의 물음', 'lines:2', 'camp-line:시온', 'lines:1', 'camp-line:조안', 'campfire:joan-why:sia', 'rest:home']);
});

test('선택이 없는 모닥불 대화는 줄을 다 보면 바로 기록하고 쉰다', () => {
  const script = { lines: [{ speaker: '도르', text: '불' }] };
  const fake = fakeHost({}, { campfire: () => ({ id: 'dor-fire', script }) });
  new TalkFlow(fake.host).open({ id: HOME_BED_SPOT.id });
  fake.yes();
  fake.close();
  assert.deepEqual(fake.log.slice(2), ['camp-scene:home:dor-fire', 'lines:1', 'camp-line:도르', 'campfire:dor-fire:', 'rest:home']);
});

test('축제 전야의 로제타: 잔치 창에서 예를 고르면 다시 말을 걸어 대화한다', () => {
  const eve = { ...doneUpTo('moth-trail'), 'festival-eve': { status: 'active', count: 0, step: 2 } };
  const fake = fakeHost(eve, { map: 'in-inn' });
  new TalkFlow(fake.host).open({ id: 'npc-rosetta' });
  assert.deepEqual(fake.log, ['clear-attack', 'choose:축제 전야']);
  fake.yes();
  assert.ok(fake.log.includes('prepare'));
});

test('서브 의뢰: 수락하면 받고, 나중에면 평소 대화 뒤의 일을 한다', () => {
  const state = continueMainQuest(doneUpTo('missing-bronze'));
  const accept = fakeHost(state, { map: 'ferry-village' });
  new TalkFlow(accept.host).open({ id: 'npc-bell-ringer-mother' });
  accept.close();
  assert.equal(accept.prompt.yes, '수락');
  accept.yes();
  assert.equal(accept.log.at(-1), 'accept:medicine-debt');
  assert.ok(!accept.log.some(l => l.startsWith('commit')));
  const later = fakeHost(state, { map: 'ferry-village' });
  new TalkFlow(later.host).open({ id: 'npc-bell-ringer-mother' });
  later.close();
  later.no();
  assert.ok(!later.log.some(l => l.startsWith('accept') || l.startsWith('commit')));
});

test('렌: 값을 치르면 나머지 값을 묻고, 마저 치르면 그만큼 낸다', () => {
  const step = quest('river-end-promise').steps.findIndex(o => o.npc === 'ren' && o.cost);
  const cost = quest('river-end-promise').steps[step].cost;
  const state = { ...doneUpTo('white-flower-mark'), 'river-end-promise': { status: 'active', count: 0, step } };
  const fake = fakeHost(state, { map: 'willow-village', gold: cost + REN_REMAINDER });
  const flow = new TalkFlow(fake.host);
  flow.open({ id: 'npc-ren' });
  assert.equal(fake.prompt.yes, '사기');
  fake.yes();
  fake.close();
  assert.ok(fake.log.includes(`commit:${cost}:false`));
  assert.equal(fake.prompt.yes, '마저 치르기');
  fake.yes();
  assert.deepEqual(fake.log.slice(-2), [`pay:${REN_REMAINDER}`, 'ren:paid']);
});

test('렌: 나머지 값이 모자라면 묻지 않고 외상으로 작별한다', () => {
  const step = quest('river-end-promise').steps.findIndex(o => o.npc === 'ren' && o.cost);
  const cost = quest('river-end-promise').steps[step].cost;
  const state = { ...doneUpTo('white-flower-mark'), 'river-end-promise': { status: 'active', count: 0, step } };
  const fake = fakeHost(state, { map: 'willow-village', gold: cost, commit: (s) => { fake.host.quests = s; fake.host.gold -= cost; } });
  new TalkFlow(fake.host).open({ id: 'npc-ren' }, true);
  fake.close();
  assert.equal(fake.log.at(-2), 'ren:owed');
});

test('에일라의 치료 권하기는 치료 창을 연다', () => {
  const fake = fakeHost({}, { map: 'in-clinic' });
  new TalkFlow(fake.host).open({ id: 'npc-eila', dialogue: 'npc-eila' });
  fake.close();
  assert.deepEqual(fake.prompt, EILA_HEAL_PROMPT);
  fake.yes();
  assert.equal(fake.log.at(-1), 'heal');
});

test('재너미 약방의 마그다도 같은 치료 창을 자기 말로 연다', () => {
  const fake = fakeHost({}, { map: 'in-jaeneomi-apothecary' });
  new TalkFlow(fake.host).open({ id: 'npc-magda', dialogue: 'npc-magda' });
  fake.close();
  assert.deepEqual(fake.prompt, MAGDA_HEAL_PROMPT);
  fake.yes();
  assert.equal(fake.log.at(-1), 'heal');
});

test('물약 병 단계 보상은 알림 뒤에 아침을 한다', () => {
  const step = quest('rising-boat').steps.findIndex(o => o.rewardFlaskCharges);
  const npc = quest('rising-boat').steps[step].npc;
  const state = { ...doneUpTo('mist-weaver'), 'rising-boat': { status: 'active', count: 0, step } };
  const fake = fakeHost(state, { map: 'ferry-village' });
  new TalkFlow(fake.host).open({ id: `npc-${npc}` });
  fake.close();
  const i = fake.log.indexOf('step-flask');
  assert.ok(i > 0);
  assert.equal(fake.log[i + 1], 'scene:morning');
});
