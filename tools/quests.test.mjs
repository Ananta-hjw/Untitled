import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MARKER_PRIORITY, QUESTS, completedSteps, markerFor, parseQuests, questSections, recordEvent, sectionOfStep, sectionRange,
  serializeQuests, stepRewardsBetween, talkTo, trackedQuests,
} from '../src/story/quests.ts';
import { NPCS } from '../src/world/npcs.ts';
import { MAPS } from '../src/world/maps.ts';
import { FERN, FERRY_PEOPLE, JOAN } from '../src/story/chapterTwo.ts';
import { CHAPTER_THREE_CAST, RIVER_ROAD_PILGRIM_ART } from '../src/story/chapterThree.ts';
import { CHAPTER_FOUR_CAST } from '../src/story/chapterFour.ts';
import { CHAPTER_FIVE_CAST } from '../src/story/chapterFive.ts';
import { CHAPTER_ELEVEN_FOLK } from '../src/story/chapterEleven.ts';
import { CHAPTER_TWELVE_FOLK, CHAPTER_TWELVE_KNIGHTS } from '../src/story/chapterTwelve.ts';
import { CHAPTER_THIRTEEN_FOLK } from '../src/story/chapterThirteen.ts';
import { CHAPTER_FOURTEEN_FOLK } from '../src/story/chapterFourteen.ts';
import { CHAPTER_FIFTEEN_FOLK } from '../src/story/chapterFifteen.ts';
import { CHAPTER_TEN_FOLK } from '../src/story/chapterTen.ts';
import { RICK } from '../src/story/forestVoice.ts';

// 2장의 페른과 물안개 나루 사람들은 처음부터 있지 않고 story/chapterTwo.ts가 더한다. 도르는 동쪽 고갯길 맵의 사람이다.
const people = [...NPCS, RICK, FERN, ...FERRY_PEOPLE, JOAN, ...MAPS['east-pass'].npcs, ...CHAPTER_THREE_CAST, ...RIVER_ROAD_PILGRIM_ART, ...CHAPTER_FOUR_CAST, ...CHAPTER_FIVE_CAST, ...CHAPTER_TEN_FOLK, ...CHAPTER_ELEVEN_FOLK, ...CHAPTER_TWELVE_FOLK, ...CHAPTER_TWELVE_KNIGHTS, ...CHAPTER_THIRTEEN_FOLK, ...CHAPTER_FOURTEEN_FOLK, ...CHAPTER_FIFTEEN_FOLK];
const names = Object.fromEntries(people.map((n) => [n.id, n.name]));
// 다른 사람의 그림(visualSkin)으로 그려지는 사람은 그 얼굴의 초상화로 말해도 된다(예: 렌은 라젠의 그림).
// 이름을 밝히기 전 첫마디에서 쓰는 가명도 함께 허용한다.
const INTRO_ALIASES = { lumiera: '천사', iris: '낯선 정찰병' };
const speaksWith = (portrait, speaker) => names[portrait] === speaker
  || INTRO_ALIASES[portrait] === speaker
  || people.some((n) => n.visualSkin === portrait && n.name === speaker);

test('퀘스트는 마을 사람이 주고, 대사의 화자와 그림이 그 사람이다', () => {
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length);
  for (const q of QUESTS) {
    assert.ok(names[q.giver], q.id);
    if (q.requires) assert.ok(QUESTS.some((r) => r.id === q.requires), q.id);
    if (q.objective.map) assert.ok(MAPS[q.objective.map], q.id);
    if (q.objective.event === 'talk') assert.ok(names[q.objective.npc] && (q.target?.length || q.steps?.[0].lines?.length), q.id);
    assert.ok(q.objective.need > 0 && q.rewardXp > 0, q.id);
    for (const l of [...q.offer, ...q.reminder, ...Object.values(q.remindersByNpc ?? {}).flat(), ...Object.values(q.remindersByStep ?? {}).flat().flatMap(r => r.lines), ...q.done, ...(q.target ?? []), ...(q.steps ?? []).flatMap(o => [...(o.lines ?? []), ...(o.waitWhile?.lines ?? [])])]) {
      if (l.portrait && l.portrait !== 'hero-neutral') assert.ok(speaksWith(l.portrait, l.speaker), `${q.id}: ${l.speaker} / ${l.portrait}: ${l.text}`);
    }
  }
});

test('순찰 조사 전에는 테온 자신의 안내를 하고, 조사 후에는 정상 보고로 이어진다', () => {
  const state = { 'evening-patrol': { status: 'active', count: 0 }, 'teon-lunch': { status: 'done', count: 1 } };
  const before = talkTo('teon', state);
  assert.ok(before.lines.length);
  assert.ok(before.lines.every(l => l.speaker === '테온' && l.portrait === 'teon'));
  assert.deepEqual(before.state, state);
  assert.equal(before.completed, undefined);
  assert.equal(talkTo('herman', state).lines[0].speaker, '헤르만');
  const inspected = recordEvent(state, { type: 'inspect', map: 'village', spot: 'south-watch' });
  const report = talkTo('teon', inspected.state);
  assert.equal(report.completed.id, 'evening-patrol');
  assert.equal(report.next.id, 'moth-trail');
  assert.ok(report.lines.some(l => l.portrait === 'teon'));
  assert.ok(report.lines.every(l => l.portrait !== 'herman'));
});

test('다른 보고 대상에게 의뢰인 전용 안내를 대신 말하게 하지 않는다', () => {
  for (const q of QUESTS.filter(q => q.turnIn && q.turnIn !== q.giver && !q.remindersByNpc?.[q.turnIn] && !q.remindersByStep?.[q.turnIn])) {
    // 앞선 메인과 서브는 끝낸 상태로 두고 보고 전에만 말을 건다.
    const state = Object.fromEntries(QUESTS.map(def => [def.id, { status: 'done', count: 1 }]));
    state[q.id] = { status: 'active', count: 0 };
    if ((q.steps?.[0] ?? q.objective).event === 'talk' && (q.steps?.[0] ?? q.objective).npc === q.turnIn) continue;
    assert.equal(talkTo(q.turnIn, state), undefined, q.id);
  }
});

test('루안의 수련은 순서대로 열리고, 완료하면 다음 메인이 자동으로 이어진다', () => {
  let state = {};
  assert.equal(markerFor('ruan', state), 'new');
  let r = talkTo('ruan', state);
  assert.equal(r.accepted.id, 'ruan-training');
  state = r.state;
  assert.equal(markerFor('ruan', state), 'progress');
  assert.deepEqual(talkTo('ruan', state).lines, QUESTS[0].reminder);
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'finisher' }).state;
  assert.equal(state['ruan-training'].status, 'ready');
  assert.equal(markerFor('ruan', state), 'ready');
  r = talkTo('ruan', state);
  assert.equal(r.completed.id, 'ruan-training');
  state = r.state;
  assert.equal(markerFor('ruan', state), 'progress');
  assert.equal(r.next.id, 'ruan-dodge');
  assert.deepEqual(state['ruan-dodge'], { status: 'active', count: 0 });
});

test('초반 전투 수련은 공격 → 회피 → 막기 → (들판) → 물약(에일라) → 공명(베르넬) 순서로 하나씩 이어지고, 숲 퀘스트로 넘어간다', () => {
  let state = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'active', count: 0 } };
  const step = (event, n = 1) => { for (let i = 0; i < n; i++) state = recordEvent(state, event).state; };
  const talk = (npc) => { const r = talkTo(npc, state); state = r.state; return r; };
  step({ type: 'dodge' }, 3);
  assert.equal(talk('ruan').next.id, 'ruan-parry');
  step({ type: 'parry' }, 2);
  assert.equal(talk('ruan').next.id, 'ruan-field');
  step({ type: 'kill', map: 'south-field', monster: 'slime' }, 5);
  const field = talk('ruan');
  assert.equal(field.next.id, 'eila-potion');
  assert.equal(markerFor('eila', state), 'target', '에일라에게 가라는 표시');
  assert.equal(talk('eila').progressed.id, 'eila-potion');
  assert.equal(state['eila-potion'].step, 1);
  step({ type: 'item' });
  assert.equal(state['eila-potion'].status, 'ready');
  const potion = talk('eila');
  assert.equal(potion.completed.id, 'eila-potion');
  assert.equal(potion.completed.rewardItems, undefined, '물약을 주지 않고 물약 병을 채워 준다');
  assert.deepEqual(potion.completed.rewardFlask, { refill: true });
  assert.equal(potion.next.id, 'vernel-resonance');
  assert.ok(potion.lines.at(-1).speaker === '에일라', '다음 수련은 에일라가 이어서 안내한다');
  talk('vernel');
  assert.equal(state['vernel-resonance'].step, 1);
  step({ type: 'resonance' });
  const resonance = talk('ruan');
  assert.equal(resonance.completed.id, 'vernel-resonance');
  assert.equal(resonance.next.id, 'ruan-forest');
  for (const id of ['ruan-training', 'ruan-dodge', 'ruan-parry', 'eila-potion', 'vernel-resonance']) assert.equal(QUESTS.find((q) => q.id === id).tutorial, true, id);
});

test('수련을 넣기 전의 저장: 이미 그 뒤의 메인 퀘스트를 하고 있으면 수련은 끝낸 것으로 치고 다시 끼어들지 않는다', () => {
  const old = parseQuests(JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'done', count: 3 }, 'ruan-field': { status: 'active', count: 2 } } }));
  assert.equal(old['ruan-dodge'].status, 'done');
  assert.equal(old['ruan-parry'].status, 'done');
  assert.deepEqual(old['ruan-field'], { status: 'active', count: 2 });
  assert.equal(old['eila-potion'], undefined, '아직 들판 중이면 물약 수련은 그대로 나중에 온다');
  const later = parseQuests(JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'done', count: 3 }, 'ruan-field': { status: 'done', count: 5 }, 'ruan-forest': { status: 'active', count: 1 } } }));
  for (const id of ['ruan-dodge', 'ruan-parry', 'eila-potion', 'vernel-resonance']) assert.equal(later[id].status, 'done', id);
  assert.deepEqual(later['ruan-forest'], { status: 'active', count: 1 });
  // 새 게임에서 막 회피 수련 중이면 건드리지 않는다.
  const fresh = parseQuests(JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'active', count: 1 } } }));
  assert.deepEqual(fresh, { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'active', count: 1 } });
});

test('처치는 정해진 맵에서만 세고, 맵을 가리지 않는 퀘스트는 어디서든 센다', () => {
  let state = { 'ruan-field': { status: 'active', count: 0 }, 'doran-gel': { status: 'active', count: 0 } };
  const forest = recordEvent(state, { type: 'kill', map: 'west-forest', monster: 'slime' });
  assert.equal(forest.state['ruan-field'].count, 0);
  assert.equal(forest.state['doran-gel'].count, 1);
  assert.deepEqual(forest.updates.map((u) => u.quest.id), ['doran-gel']);
  state = forest.state;
  for (let i = 0; i < 6; i++) state = recordEvent(state, { type: 'kill', map: 'south-field', monster: 'slime' }).state;
  assert.deepEqual(state['ruan-field'], { status: 'ready', count: 5 });
  assert.deepEqual(state['doran-gel'], { status: 'ready', count: 5 });
  // 완료를 기다리는 퀘스트는 더 세지 않는다.
  assert.equal(recordEvent(state, { type: 'kill', map: 'south-field', monster: 'slime' }).updates.length, 0);
});

test('심부름 퀘스트: 테온에게 받고, 로제타에게 말을 걸면 채워지고, 테온에게 완료한다', () => {
  let state = talkTo('teon', {}).state;
  assert.equal(markerFor('rosetta', state), 'target');
  assert.equal(markerFor('teon', state), 'progress');
  const r = talkTo('rosetta', state);
  assert.equal(r.progressed.id, 'teon-lunch');
  state = r.state;
  assert.equal(markerFor('rosetta', state), undefined);
  assert.equal(markerFor('teon', state), 'sub-ready');
  assert.equal(talkTo('rosetta', state), undefined, '로제타는 평소 대사로 돌아간다');
  state = talkTo('teon', state).state;
  assert.equal(state['teon-lunch'].status, 'done');
  assert.equal(markerFor('teon', state), undefined);
});

test('메인 퀘스트는 노란 표시(new/ready), 서브 퀘스트는 초록 표시(sub-new/sub-ready)', () => {
  assert.equal(markerFor('ruan', {}), 'new');
  assert.equal(markerFor('doran', {}), 'sub-new');
  assert.equal(markerFor('teon', {}), 'sub-new');
  assert.equal(markerFor('doran', { 'doran-gel': { status: 'ready', count: 5 } }), 'sub-ready');
  assert.ok(MARKER_PRIORITY.indexOf('ready') < MARKER_PRIORITY.indexOf('sub-ready'));
  assert.ok(MARKER_PRIORITY.indexOf('sub-ready') < MARKER_PRIORITY.indexOf('new'));
  assert.ok(MARKER_PRIORITY.indexOf('new') < MARKER_PRIORITY.indexOf('sub-new'));
  assert.equal(new Set(MARKER_PRIORITY).size, 6);
});

test('퀘스트가 없는 사람은 표시도 퀘스트 대화도 없다', () => {
  for (const id of ['serena', 'herman', 'merina', 'vernel']) {
    assert.equal(markerFor(id, {}), undefined, id);
    assert.equal(talkTo(id, {}), undefined, id);
  }
});

test('추적 표시는 메인 퀘스트를 먼저 보여 주고 끝난 퀘스트는 뺀다', () => {
  const state = { 'doran-gel': { status: 'active', count: 2 }, 'ruan-field': { status: 'ready', count: 5 }, 'ruan-training': { status: 'done', count: 3 } };
  assert.deepEqual(trackedQuests(state).map((t) => t.quest.id), ['ruan-field', 'doran-gel']);
});

test('퀘스트 진행은 저장했다가 그대로 불러오고, 깨진 값은 버린다', () => {
  const state = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 }, 'ruan-parry': { status: 'done', count: 2 }, 'ruan-field': { status: 'active', count: 2 } };
  assert.deepEqual(parseQuests(serializeQuests(state)), state);
  assert.deepEqual(parseQuests(null), {});
  assert.deepEqual(parseQuests('{broken'), {});
  assert.deepEqual(parseQuests(JSON.stringify({ version: 99, quests: state })), {});
  const raw = JSON.stringify({ version: 1, quests: {
    'ruan-field': { status: 'active', count: 99 }, nope: { status: 'active', count: 1 },
    'doran-gel': { status: 'weird', count: 1 }, 'teon-lunch': { status: 'active', count: -1 },
  } });
  assert.deepEqual(parseQuests(raw), { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 }, 'ruan-parry': { status: 'done', count: 2 }, 'ruan-field': { status: 'ready', count: 5 } });
});

test('중간 진행 안내(remindersByNpc), 리네아의 첫 잉크 선행 단계, 테온의 도시락 낮 제한을 지킨다', () => {
  // remindersByNpc: giver가 아닌 NPC(vernel, finn)에게 말 걸 때도 전용 안내 대사가 출력된다
  const vernelState = { 'vernel-resonance': { status: 'active', count: 0 } };
  const vernelRemind = talkTo('vernel', vernelState);
  assert.ok(vernelRemind && vernelRemind.lines.some(l => l.speaker === '베르넬'));
  const finnState = { 'still-ferry': { status: 'active', count: 0, step: 6 } };
  const finnRemind = talkTo('finn', finnState);
  assert.ok(finnRemind && finnRemind.lines.some(l => l.speaker === '핀'));

  // 리네아의 첫 잉크는 떠날 채비에서 리네아와 인사(step 3 이상)하기 전에는 열리지 않는다
  const beforeLinea = {
    'fern-cart': { status: 'done', count: 1, step: 2 },
    farewell: { status: 'active', count: 0, step: 1 },
  };
  assert.equal(markerFor('linea', beforeLinea), undefined);
  assert.equal(talkTo('linea', beforeLinea), undefined);
  const afterLinea = { ...beforeLinea, farewell: { status: 'active', count: 0, step: 3 } };
  assert.equal(markerFor('linea', afterLinea), 'sub-new');

  // 테온의 도시락은 낮 전용(dayOnly)이다
  const teonLunch = QUESTS.find(q => q.id === 'teon-lunch');
  assert.equal(teonLunch?.dayOnly, true);
});

test('단계별 안내(remindersByStep): 부탁받기 전에는 재촉하지 않고, 끝난 일은 다시 시키지 않는다', () => {
  const at = (quest, step, npc) => talkTo(npc, { [quest]: { status: 'active', count: 0, step } })?.lines.map(l => l.text).join(' ');
  // 멈춘 나루: 에반·여관 주인을 만나기 전에는 핀·마르타·여관 주인이 일을 재촉하지 않는다
  for (const npc of ['finn', 'marta', 'fog-innkeeper']) assert.equal(at('still-ferry', 0, npc), undefined, npc);
  assert.equal(at('still-ferry', 1, 'finn'), undefined);
  assert.match(at('still-ferry', 3, 'marta'), /풀무/);
  // 풀무를 밟은 뒤에는 풀무 얘기를 다시 하지 않고 핀에게 보낸다
  assert.doesNotMatch(at('still-ferry', 6, 'marta'), /풀무/);
  assert.match(at('still-ferry', 6, 'marta'), /핀/);
  assert.doesNotMatch(at('still-ferry', 6, 'fog-innkeeper'), /마르타 할멈과/);
  assert.match(at('still-ferry', 6, 'finn'), /갈대밭 늪/);
  // 사라진 다섯: 여관 주인에게 듣기 전에는 마르타가 재촉하지 않는다
  assert.equal(at('missing-five', 0, 'marta'), undefined);
  assert.match(at('missing-five', 2, 'marta'), /다른 집/);
  // 동쪽 고갯길: 딱정벌레를 쫓기 전 도르는 이름을 대지 않고 길만 일러 준다
  assert.doesNotMatch(at('mountain-pass', 0, 'dor'), /도르/);
});

// 3장의 큰 퀘스트처럼 작은 단락과 중간 보상이 있는 가상의 퀘스트
const BIG = {
  id: 'big', title: '큰 퀘스트', giver: 'ruan', main: true, rewardXp: 100, offer: [], reminder: [], done: [],
  objective: { label: 'a', need: 1, event: 'talk', npc: 'ruan' },
  steps: [
    { label: 'a', need: 1, event: 'talk', npc: 'ruan' },
    { label: 'b', need: 2, event: 'kill' },
    { label: 'c', need: 1, event: 'talk', npc: 'ruan', reward: { xp: 40, gold: 30 } },
    { label: 'd', need: 1, event: 'talk', npc: 'ruan' },
    { label: 'e', need: 1, event: 'talk', npc: 'ruan' },
  ],
  sections: [{ title: '첫 단락', steps: 3 }, { title: '둘째 단락', steps: 2 }],
};

test('중간 보상은 그 단계를 마친 순간에 한 번만 받는다', () => {
  const at = (step, status = 'active') => ({ big: { status, count: 0, step } });
  assert.deepEqual(stepRewardsBetween({}, at(2), [BIG]), [], '아직 c를 마치지 않았다');
  const earned = stepRewardsBetween(at(2), at(3), [BIG]);
  assert.equal(earned.length, 1);
  assert.equal(earned[0].step, 2);
  assert.deepEqual(earned[0].reward, { xp: 40, gold: 30 });
  assert.deepEqual(stepRewardsBetween(at(3), at(4), [BIG]), [], '다음 단계에서 다시 주지 않는다');
  // 한 번에 여러 단계를 건너도(예전 저장을 고친 경우) 사이의 보상을 빠뜨리지 않는다
  assert.equal(stepRewardsBetween(at(0), { big: { status: 'done', count: 1, step: 4 } }, [BIG]).length, 1);
  assert.equal(completedSteps(BIG, undefined), 0);
  assert.equal(completedSteps(BIG, { status: 'ready', count: 1, step: 4 }), 5);
});

test('작은 단락은 단계를 앞에서부터 나눈다', () => {
  assert.deepEqual(questSections(BIG).map(s => s.title), ['첫 단락', '둘째 단락']);
  assert.deepEqual(sectionRange(BIG, 0), [0, 3]);
  assert.deepEqual(sectionRange(BIG, 1), [3, 5]);
  assert.deepEqual([0, 1, 2, 3, 4].map(step => sectionOfStep(BIG, step)), [0, 0, 0, 1, 1]);
  // sections가 없으면 퀘스트 하나가 단락 하나다
  const raid = QUESTS.find(q => q.id === 'village-raid');
  assert.deepEqual(questSections(raid), [{ title: raid.title, steps: 7 }]);
});

test('작은 단락은 단계를 빠짐없이 나누고, 중간 보상은 마지막 단계에 두지 않는다', () => {
  for (const quest of [...QUESTS, BIG]) {
    if (quest.sections) {
      assert.ok(quest.sections.length >= 2, `${quest.id}: 단락은 둘 이상`);
      assert.ok(quest.sections.every(s => s.steps >= 1 && s.title.trim()), quest.id);
      assert.equal(quest.sections.reduce((t, s) => t + s.steps, 0), quest.steps?.length ?? 1, quest.id);
    }
    assert.ok(!quest.steps?.at(-1)?.reward, `${quest.id}: 마지막 단계의 보상은 퀘스트 완료 보상으로 준다`);
  }
});

test('루안은 해라체, 헤르만은 하게체로만 말하고, 시온은 말을 놓은 뒤 카야에게 존댓말을 하지 않는다', () => {
  const linesIn = (value) => Array.isArray(value) ? value.flatMap(linesIn)
    : value && typeof value === 'object'
      ? [...(typeof value.speaker === 'string' && typeof value.text === 'string' ? [value] : []), ...Object.values(value).flatMap(linesIn)]
      : [];
  const spoken = linesIn(QUESTS);
  const said = (speaker, pattern) => spoken.filter(l => l.speaker === speaker && pattern.test(l.text)).map(l => l.text);
  assert.ok(spoken.length > 1000, '퀘스트 대사를 모두 모은다');
  assert.deepEqual(said('루안', /(겠니|주렴|보렴|할게|줄게)/), []);
  assert.deepEqual(said('헤르만', /(구나|거라|한다|나온다|이다|지키마)\./), []);
  const snares = QUESTS.find(q => q.id === 'kaya-snares');
  const toKaya = linesIn([snares.offer, snares.done, ...snares.steps.filter(s => s.npc === 'kaya')]).filter(l => l.speaker === '시온');
  assert.ok(toKaya.length > 0);
  for (const { text } of toKaya) assert.doesNotMatch(text, /요[.!?…]*$/, text);
});
