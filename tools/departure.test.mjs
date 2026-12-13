import assert from 'node:assert/strict';
import test from 'node:test';
import { departureLeftovers } from '../src/story/departure.ts';
import { talkPlan } from '../src/story/talkPlan.ts';
import { TalkFlow } from '../src/scenes/game/TalkFlow.ts';
import { QUESTS } from '../src/story/quests.ts';
import { departurePrompt } from '../src/story/choicePrompts.ts';

const quest = id => QUESTS.find(q => q.id === id);
const doneEntry = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
/** 역참의 정보상까지 마치고 서리 수레 `step` 단계 */
const atFrostCart = (step = 0, extra = {}) => ({
  ...Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'station-informant') + 1).filter(q => q.main).map(q => [q.id, doneEntry(q)])),
  'frost-cart': { status: 'active', count: 0, step },
  ...extra,
});
const BRAM = { id: 'npc-bram', dialogue: 'npc-bram' };

test('떠나기 전 확인: 받지 않은 역참 서브 둘과 재대결이 남았으면 알린다', () => {
  assert.deepEqual(departureLeftovers(atFrostCart(), false), ['wooden-sword', 'scattered-names']);
  assert.deepEqual(departureLeftovers(atFrostCart(), true), ['wooden-sword', 'scattered-names', 'crest']);
  // 받아 둔 서브는 브람이 출발을 미루므로 묻지 않는다. 끝낸 서브도 묻지 않는다.
  const taken = atFrostCart(0, { 'wooden-sword': { status: 'active', count: 0, step: 1 }, 'scattered-names': doneEntry(quest('scattered-names')) });
  assert.deepEqual(departureLeftovers(taken, false), []);
  // 떠난 뒤(단계 1부터)는 묻지 않는다.
  assert.deepEqual(departureLeftovers(atFrostCart(1), true), []);
});

test('떠나기 전 확인: 브람과의 출발 대화만 막고, 확인하면 그대로 떠난다', () => {
  const state = atFrostCart();
  const plan = talkPlan(BRAM, state, { map: 'jaeneomi-station', gold: 0, bramRematch: true });
  assert.deepEqual(plan, { kind: 'confirm-departure', left: ['wooden-sword', 'scattered-names', 'crest'] });
  const go = talkPlan(BRAM, state, { map: 'jaeneomi-station', gold: 0, confirmed: true });
  assert.equal(go.kind, 'talk');
  assert.equal(go.result?.progressed?.id, 'frost-cart');
  // 남은 게 없으면 묻지 않는다.
  const done = { 'wooden-sword': doneEntry(quest('wooden-sword')), 'scattered-names': doneEntry(quest('scattered-names')) };
  assert.equal(talkPlan(BRAM, atFrostCart(0, done), { map: 'jaeneomi-station', gold: 0 }).kind, 'talk');
  // 받아 둔 서브를 기다리는 동안은 브람이 출발 대신 기다리라고 한다.
  const waiting = talkPlan(BRAM, atFrostCart(0, { 'wooden-sword': { status: 'active', count: 0, step: 1 } }), { map: 'jaeneomi-station', gold: 0 });
  assert.equal(waiting.kind, 'talk');
  assert.equal(waiting.result?.progressed, undefined);
});

test('떠나기 전 확인: 고르기 창에서 목검 맡기·재대결·떠나기를 고른다 (떠나기는 Enter가 고르지 않게 맨 끝)', () => {
  const log = [];
  let options, lines;
  const host = {
    quests: atFrostCart(), map: 'jaeneomi-station', gold: 0, hp: 50, maxHp: 100, weaverAwake: false, apparition: false,
    bramRematch: true, renDebt: undefined, choosing: false,
    choose: () => log.push('choose'),
    pick: (opts, title, hint) => { options = opts; log.push(`pick:${title}:${opts.map(o => o.label).join('/')}`); log.push(hint); },
    callout: t => log.push(`callout:${t}`), clearAttackInput() {}, clearHoldInputs() {}, clearAfterTalk: () => log.push('clear-after'),
    prepareTalk: () => { log.push('prepare'); return undefined; },
    dialoguePoses: () => undefined,
    showLines: (l, onClose) => { lines = onClose; log.push(`lines:${l.length}`); },
    flaskHeal: () => 50,
    commit: s => { host.quests = s; log.push('commit'); },
    stageTalked() {}, playScene: s => log.push(`scene:${s.kind}`), rewards() {},
    acceptSide: (def, state) => { host.quests = state; log.push(`accept:${def.id}`); },
    startBramRematch: () => log.push('rematch'),
  };
  const flow = new TalkFlow(host);
  flow.open(BRAM);
  const prompt = departurePrompt(['wooden-sword', 'scattered-names', 'crest']);
  assert.deepEqual(log.slice(0, 3), ['prepare', `pick:${prompt.title}:${prompt.sword}/${prompt.duel}/${prompt.go}`, prompt.hint]);
  assert.match(prompt.hint, /목검 하나.*흩어진 이름.*재대결/);
  // 목검 일 맡기: 의뢰 대사를 듣고 받는다. 그 뒤 브람은 출발을 미룬다.
  options[0].onPick();
  lines();
  assert.ok(log.includes('accept:wooden-sword'));
  assert.equal(host.quests['wooden-sword'].status, 'active');
  // 재대결
  options[1].onPick();
  assert.ok(log.includes('rematch'));
  // 그래도 떠난다: 확인한 대화로 다시 열려 단계가 넘어간다.
  host.quests = atFrostCart();
  options[2].onPick();
  lines();
  assert.equal(host.quests['frost-cart'].step, 1);
});
