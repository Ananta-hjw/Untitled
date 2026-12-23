import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAPTER_SIX_INSPECTIONS, CHAPTER_SIX_SPOT_LABELS, HILL_ARRIVAL, HOME_MORNING_AT, LANTERN_BOX, ROWEN_HILL, SERENA_AT_HOME, SERENA_AT_WELL,
  SERENA_HOME_PATH, WEST_GATE_ROAD, chapterSixDialogue, chapterSixStarted, lanternBoxStep, lineaAsleep, returnSquareDone, returnSquareStep,
} from '../src/story/chapterSix.ts';
import { chapterCanTalk, chapterNpcs, lineaPose } from '../src/story/chapterOne.ts';
import { CHAPTER_FIVE_INSPECTIONS, CHAPTER_FIVE_SPOT_LABELS } from '../src/story/chapterFive.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots, fernCartState } from '../src/story/chapterTwo.ts';
import { CHAPTERS, reachedChapterCards } from '../src/story/chapterCards.ts';
import { QUESTS, canStartQuest, continueMainQuest, currentObjective, markerFor, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { completionScenes, inspectScenes } from '../src/story/talkScenes.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { ITEMS } from '../src/items/inventory.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const partOneDone = continueMainQuest(doneUpTo('white-spring-promise'));
const MAIN = QUESTS.find(q => q.id === 'return-square');
const atStep = step => ({ ...partOneDone, 'return-square': { status: 'active', count: 0, step } });
const DONE = { ...partOneDone, 'return-square': { status: 'done', count: 1, step: MAIN.steps.length - 1 } };
const LANTERN = QUESTS.find(q => q.id === 'lantern-box');
const lanternAt = step => ({ ...DONE, 'lantern-box': { status: 'active', count: 0, step } });
const LANTERN_DONE = { ...DONE, 'lantern-box': { status: 'done', count: 1, step: LANTERN.steps.length - 1 } };
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const rowenPeople = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];

test('「하얀 샘의 약속」을 마치면 6장 메인 1 「다시 밟는 광장」을 저절로 받고, 작은 단락 셋과 일지가 맞다', () => {
  assert.equal(returnSquareStep(partOneDone), 0);
  assert.equal(chapterSixStarted(partOneDone), true);
  assert.equal(MAIN.main, true);
  assert.equal(MAIN.requires, 'white-spring-promise');
  assert.equal(MAIN.turnIn, 'serena');
  assert.deepEqual(MAIN.sections.map(s => s.steps), [2, 4, 2]);
  assert.equal(MAIN.sections.reduce((n, s) => n + s.steps, 0), MAIN.steps.length);
  assert.equal(QUEST_JOURNAL['return-square'].log.length, MAIN.steps.length + 1);
  assert.equal(QUEST_JOURNAL['return-square'].sections.length, MAIN.sections.length);
});

test('「다시 밟는 광장」을 처음부터 끝까지 진행할 수 있다', () => {
  let state = partOneDone;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); state = r.state; return r; };

  // 단계 0: 성읍 서문 밖 길. 살펴보면 몇 주 뒤 동쪽 개울가 언덕으로 넘어가고, 쉬는 곳은 시온의 집이 된다.
  assert.deepEqual(chapterTwoSpots(state, 'white-spring-town').map(s => s.id), ['story-west-gate-road']);
  inspect('west-gate-road', 'white-spring-town');
  assert.equal(returnSquareStep(state), 1);
  const [hill] = inspectScenes('west-gate-road', undefined, state);
  assert.equal(hill.kind, 'morning');
  assert.equal(hill.map, 'east-stream');
  assert.deepEqual(hill.at, HILL_ARRIVAL);
  assert.equal(hill.rest, 'home');

  // 단계 1: 로웬이 보이는 언덕
  assert.deepEqual(chapterTwoSpots(state, 'east-stream').map(s => s.id), ['story-rowen-hill']);
  inspect('rowen-hill', 'east-stream');

  // 그 전에 집에 들르면 세레나는 아직 등을 보인 채다(재회는 마지막에 한 번)
  const early = talkTo('serena', state);
  assert.equal(early.state, state, '세레나와는 아직 진행되지 않는다');
  assert.ok(!early.lines.some(l => l.speaker === '세레나'), '재회의 말을 미리 하지 않는다');

  // 단계 2~6: 로제타 · 루안 · 도란 · 테온(중간 보상) · 에일라
  for (const npc of ['rosetta', 'ruan', 'doran']) talk(npc);
  assert.equal(returnSquareStep(state), 5);
  talk('teon');
  assert.equal(returnSquareStep(state), 6);
  talk('eila');

  // 단계 7: 세레나
  const end = talk('serena');
  assert.equal(end.completed?.id, 'return-square');
  assert.equal(returnSquareDone(state), true);
  assert.equal(end.next?.id, 'lantern-box', '메인 2가 이어서 받아진다');
  const [dawn] = completionScenes(end.completed, end.next);
  assert.deepEqual([dawn.kind, dawn.map, dawn.at, dawn.rest], ['morning', 'in-home', { ...HOME_MORNING_AT }, 'home']);
});

test('보상은 경험치와 골드뿐이고, 중간 보상은 테온에게 인사할 때다', () => {
  assert.ok(MAIN.rewardXp > 0 && MAIN.rewardGold > 0);
  assert.equal(MAIN.rewardItems, undefined);
  assert.equal(MAIN.rewardFlask, undefined);
  assert.equal(MAIN.rewardPromote, undefined);
  assert.equal(MAIN.rewardEnhance, undefined);
  const mids = MAIN.steps.flatMap((s, i) => s.reward ? [i] : []);
  assert.deepEqual(mids, [MAIN.steps.findIndex(s => s.npc === 'teon')]);
  assert.equal(MAIN.steps.some(s => s.rewardSkill), false, '파쇄 일격은 지금 배우지 않는다');
});

test('살펴보는 자리와 언덕 도착 자리는 걸을 수 있고 출구 안이 아니다', () => {
  assert.ok(open('white-spring-town')(WEST_GATE_ROAD.x, WEST_GATE_ROAD.y));
  assert.ok(open('east-stream')(ROWEN_HILL.x, ROWEN_HILL.y));
  assert.ok(open('east-stream')(HILL_ARRIVAL.x, HILL_ARRIVAL.y));
  for (const id of Object.keys(CHAPTER_SIX_SPOT_LABELS)) {
    assert.ok(CHAPTER_FIVE_SPOT_LABELS[id], `5장 병합 지점에 이름: ${id}`);
    assert.ok(CHAPTER_SIX_INSPECTIONS[id]?.length && CHAPTER_FIVE_INSPECTIONS[id], id);
  }
});

test('6장 로웬: 시아·페른은 없고, 세레나는 시온의 집, 리네아는 자기 집 침상, 에일라는 치유소, 루안·테온은 자리를 지킨다', () => {
  for (const state of [atStep(1), atStep(4), DONE]) {
    const all = ['village', 'village-north', 'in-home', 'in-linea', 'in-clinic', 'in-inn', 'in-smithy']
      .flatMap(map => rowenPeople(state, map).map(n => ({ ...n, map })));
    assert.ok(!all.some(n => n.id === 'sia'));
    assert.ok(!all.some(n => n.id === 'fern'), '페른은 강 건너로 물건 떼러 갔다');
    assert.deepEqual(all.filter(n => n.id === 'serena').map(n => n.map), ['in-home']);
    assert.deepEqual(all.filter(n => n.id === 'linea').map(n => n.map), ['in-linea']);
    // 재회는 메인 2에서: 그전에 들르면 잠든 리네아를 살펴보기만 한다.
    assert.equal(all.find(n => n.id === 'linea').storyAction, 'asleep');
    assert.equal(chapterCanTalk('linea', state), false);
    assert.deepEqual(all.filter(n => n.id === 'eila').map(n => n.map), ['in-clinic']);
    for (const id of ['ruan', 'teon']) {
      const who = all.find(n => n.id === id);
      assert.equal(who?.map, 'village', id);
      assert.equal(who.wander, undefined, id);
    }
    assert.ok(!all.some(n => n.duty), '습격 뒤의 맡은 일은 끝났다');
    for (const n of all) {
      const spot = talkSpot(n);
      assert.ok(walkable(MAPS[n.map], spot.x, spot.y), `${n.map}: ${n.id}`);
    }
  }
  assert.ok(walkable(MAPS['in-home'], SERENA_AT_HOME.x, SERENA_AT_HOME.y));
});

test('6장 로웬 사람은 평소 대사가 있고, 아직 드러나지 않은 말을 쓰지 않는다', () => {
  const people = ['rosetta', 'ruan', 'doran', 'teon', 'eila', 'serena', 'herman', 'vernel', 'merina', 'linea'];
  for (const state of [atStep(1), atStep(4), DONE]) {
    for (const id of people) {
      assert.ok(chapterTwoDialogue(id, state)?.length, `${id} (2장 체인이 6장 대사를 먼저 묻는다)`);
    }
  }
  assert.equal(chapterSixDialogue('ruan', atStep(0)), undefined, '성읍 서문에 있을 때는 로웬 말을 하지 않는다');
  const words = ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '허무'];
  const texts = [
    ...MAIN.steps.flatMap(s => s.lines ?? []), ...MAIN.done, ...MAIN.offer, ...(MAIN.reminder ?? []),
    ...Object.values(CHAPTER_SIX_INSPECTIONS).flat(),
    ...[atStep(1), atStep(5), DONE].flatMap(state => people.flatMap(id => chapterSixDialogue(id, state) ?? [])),
  ].map(l => l.text).join('\n');
  for (const word of words) assert.ok(!texts.includes(word), word);
});

test('6장 시작 카드는 성읍 서문이 아니라 동쪽 개울가 언덕에 선 뒤에 뜬다', () => {
  const six = CHAPTERS.find(c => c.n === 6);
  assert.equal(six.title, '돌아온 로웬');
  const cards = state => reachedChapterCards(state, () => true);
  assert.ok(cards(atStep(0)).includes('end-5'));
  assert.ok(!cards(atStep(0)).includes('start-6'));
  assert.ok(cards(atStep(1)).includes('start-6'));
  assert.ok(cards(DONE).includes('start-6'));
  assert.ok(!cards(DONE).includes('end-6'));
  assert.ok(!cards(lanternAt(6)).includes('end-6'));
  assert.ok(!cards(LANTERN_DONE).includes('end-6'), '메인 2 뒤로도 6장이 이어진다');
  assert.ok(cards(continueMainQuest(doneUpTo('lit-night'))).includes('end-6'), '「불 켜진 밤」을 마치면 6장 끝 카드');
});

test('「등불 상자와 첫 빛」을 처음부터 끝까지 진행할 수 있다', () => {
  assert.deepEqual(LANTERN.sections.map(s => s.steps), [3, 2, 2]);
  assert.equal(QUEST_JOURNAL['lantern-box'].log.length, LANTERN.steps.length + 1);
  assert.equal(QUEST_JOURNAL['lantern-box'].sections.length, LANTERN.sections.length);
  let state = continueMainQuest(DONE);
  assert.equal(lanternBoxStep(state), 0);
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); assert.notEqual(r.state, state, npc); state = r.state; return r; };
  const inspect = (spot, map) => {
    assert.ok(chapterTwoSpots(state, map).some(s => s.id === `story-${spot}`), spot);
    state = recordEvent(state, { type: 'inspect', spot, map }).state;
  };
  talk('serena');
  const reunion = talk('linea').lines;
  // 첫 빛 연출(world/stages/lineaFirstLight.ts)이 세는 줄: 11번째에 일지가 미끄러지고 13번째에 빛이 스친다.
  assert.match(reunion[11].text, /일지가 무릎 위로 미끄러진다/);
  assert.match(reunion[13].text, /옅은 빛이 스쳤다/);
  talk('eila');
  inspect('first-well', 'village-north');
  inspect('lantern-box', 'in-home');
  talk('herman');
  const end = talk('vernel');
  assert.equal(end.completed?.id, 'lantern-box');
  assert.equal(end.next?.id, 'linea-outing', '「바람 쐬는 날」이 이어서 받아진다');
  assert.equal(lanternBoxStep(state), Infinity);
  const [dawn] = completionScenes(end.completed, end.next);
  assert.deepEqual([dawn.kind, dawn.map, dawn.rest], ['morning', 'in-home', 'home']);
});

test('「등불 상자와 첫 빛」의 보상은 경험치·골드와 기념품뿐이고, 중간 보상은 등불 상자다', () => {
  assert.deepEqual(LANTERN.rewardItems, [{ id: 'ancient-letter-copy', count: 1 }]);
  assert.equal(ITEMS['ancient-letter-copy'].kind, 'keepsake');
  assert.equal(ITEMS['ancient-letter-copy'].sellPrice, 0);
  for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardGear']) assert.equal(LANTERN[key], undefined, key);
  assert.deepEqual(LANTERN.steps.flatMap((s, i) => s.reward ? [[i, s.reward]] : []), [[4, { xp: 1800, gold: 280 }]]);
});

test('메인 2의 사람은 단계마다 한 곳에만 있고, 말을 걸 사람은 걸을 수 있는 자리에 있다', () => {
  const rooms = ['village', 'village-north', 'in-home', 'in-linea', 'in-clinic', 'in-chief', 'in-inn'];
  const where = {
    serena: ['in-home', 'in-linea', 'in-linea', 'in-linea', 'in-home', 'in-home', 'in-home'],
    eila: ['in-clinic', 'in-clinic', 'in-linea', 'in-clinic', 'in-clinic', 'in-clinic', 'in-clinic'],
    herman: [...Array(5).fill('village-north'), 'in-chief', 'in-chief'],
    vernel: Array(7).fill('village'), linea: Array(7).fill('in-linea'),
  };
  for (let step = 0; step < LANTERN.steps.length; step++) {
    const state = lanternAt(step);
    const all = rooms.flatMap(map => rowenPeople(state, map).map(n => ({ ...n, map })));
    for (const [id, maps] of Object.entries(where)) assert.deepEqual(all.filter(n => n.id === id).map(n => n.map), [maps[step]], `${id} 단계 ${step}`);
    for (const n of all) { const p = talkSpot(n); assert.ok(walkable(MAPS[n.map], p.x, p.y), `${n.map}: ${n.id} 단계 ${step}`); }
    // 말을 걸어야 할 사람 곁(120px)에는 다른 사람의 대화 자리가 없다.
    const target = all.find(n => n.id === LANTERN.steps[step].npc);
    if (target?.inside) for (const n of all) {
      if (n.map === target.map && n.id !== target.id) assert.ok(Math.hypot(talkSpot(n).x - talkSpot(target).x, talkSpot(n).y - talkSpot(target).y) > 120, `${target.id}/${n.id}`);
    }
  }
  assert.equal(lineaAsleep(lanternAt(0)), true, '아침에 혼자 들르면 아직 잠들어 있다');
  assert.equal(chapterCanTalk('linea', lanternAt(1)), true);
  assert.equal(lineaPose(lanternAt(1)), 'journal');
  assert.equal(lineaAsleep(LANTERN_DONE), false);
  assert.ok(open('in-home')(HOME_MORNING_AT.x, HOME_MORNING_AT.y));
  assert.ok(open('in-home')(LANTERN_BOX.x, LANTERN_BOX.y));
});

test('첫 우물: 평소 우물 살펴보기보다 가깝고, 세레나가 돌아가는 길은 걸을 수 있다', () => {
  const [spot] = chapterTwoSpots(lanternAt(3), 'village-north');
  const well = MAPS['village-north'].interactables.find(i => i.id === 'rowen-first-well');
  assert.ok(spot.y > well.y && spot.radius >= well.radius);
  const path = [SERENA_AT_WELL, ...SERENA_HOME_PATH];
  for (let i = 1; i < path.length; i++) for (let t = 0; t <= 20; t++) {
    const x = path[i - 1].x + (path[i].x - path[i - 1].x) * t / 20, y = path[i - 1].y + (path[i].y - path[i - 1].y) * t / 20;
    assert.ok(walkable(MAPS['village-north'], x, y), `${Math.round(x)},${Math.round(y)}`);
  }
});

test('메인 2의 말도 아직 드러나지 않은 것을 말하지 않고, 받지 않은 「첫 잉크」는 재회와 함께 닫힌다', () => {
  const people = ['rosetta', 'ruan', 'doran', 'teon', 'eila', 'serena', 'herman', 'vernel', 'merina', 'linea'];
  const states = [...LANTERN.steps.map((_, i) => lanternAt(i)), LANTERN_DONE];
  for (const state of states) for (const id of people) assert.ok(chapterTwoDialogue(id, state)?.length, id);
  const texts = [
    ...LANTERN.steps.flatMap(s => s.lines ?? []), ...LANTERN.done, ...LANTERN.offer, ...Object.values(LANTERN.remindersByStep).flat().flatMap(r => r.lines),
    ...Object.values(CHAPTER_SIX_INSPECTIONS).flat(), ...states.flatMap(state => people.flatMap(id => chapterSixDialogue(id, state) ?? [])),
  ].map(l => l.text).concat(Object.values(QUEST_JOURNAL['lantern-box']).flat()).join('\n');
  for (const word of ['이오르하', '균열', '공허', '태초', '계승자', '아우레아', '허무', '눈물', '나 때문에']) assert.ok(!texts.includes(word), word);
  assert.equal(canStartQuest('linea-ink', lanternAt(0)), true);
  assert.equal(canStartQuest('linea-ink', lanternAt(1)), false);
});

test('6장: 페른이 자리를 비운 동안 「행상인의 짐」의 천은 수레를 맡은 테온이 받는다', () => {
  const cover = QUESTS.find(q => q.id === 'fern-cover');
  const carrying = step => ({ ...atStep(step), 'fern-cover': { status: 'active', count: 0, step: 1 } });
  const targetOf = state => currentObjective(cover, state['fern-cover'], state);
  // 테온에게 돌아왔다고 인사하는 차례부터 맡는다. 그 전에는 원래대로 페른이다.
  assert.equal(targetOf(carrying(4)).npc, 'fern');
  assert.equal(targetOf(carrying(5)).npc, 'teon');
  assert.match(targetOf(carrying(5)).label, /테온/);
  // 메인 인사가 먼저, 그다음 천을 건네면 테온의 말로 끝난다
  const greeted = talkTo('teon', carrying(5));
  assert.equal(greeted.progressed?.id, 'return-square');
  assert.equal(markerFor('teon', greeted.state), 'target');
  const done = talkTo('teon', greeted.state);
  assert.equal(done.completed?.id, 'fern-cover');
  assert.ok(done.lines.every(l => l.speaker !== '페른'));
  assert.equal(fernCartState(done.state), 'repaired');
});

test('6장: 언덕에 서기 전에 걸어서 로웬에 와도 리네아와 세레나는 재회의 말을 하지 않는다', () => {
  for (const npc of ['linea', 'serena']) {
    assert.doesNotMatch(chapterTwoDialogue(npc, atStep(0)).map(l => l.text).join(' '), /돌아왔구나|다녀왔구나|내 자리/);
  }
});

test('6장 재회: 일지의 공책이 어디서 났는지는 「리네아의 첫 잉크」를 했는지에 따라 다르고, 줄 수는 같다(몸짓과 빛의 박자)', () => {
  const without = talkTo('linea', lanternAt(1)).lines;
  const withInk = talkTo('linea', { ...lanternAt(1), 'linea-ink': { status: 'done', count: 1, step: 1 } }).lines;
  assert.match(without[2].text, /메리나 아주머니가 갖다주신 공책/);
  assert.doesNotMatch(withInk[2].text, /메리나/);
  assert.equal(without.length, withInk.length);
  assert.deepEqual(without.filter((_, i) => i !== 2), withInk.filter((_, i) => i !== 2));
});
