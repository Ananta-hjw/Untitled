import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAPTER_SIX_INSPECTIONS, CHAPTER_SIX_SPOT_LABELS, HILL_ARRIVAL, ROWEN_HILL, SERENA_AT_HOME, WEST_GATE_ROAD,
  chapterSixDialogue, chapterSixStarted, returnSquareDone, returnSquareStep,
} from '../src/story/chapterSix.ts';
import { chapterCanTalk, chapterNpcs } from '../src/story/chapterOne.ts';
import { CHAPTER_FIVE_INSPECTIONS, CHAPTER_FIVE_SPOT_LABELS } from '../src/story/chapterFive.ts';
import { chapterTwoDialogue, chapterTwoNpcs, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { CHAPTERS, reachedChapterCards } from '../src/story/chapterCards.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { inspectScenes } from '../src/story/talkScenes.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const partOneDone = continueMainQuest(doneUpTo('white-spring-promise'));
const MAIN = QUESTS.find(q => q.id === 'return-square');
const atStep = step => ({ ...partOneDone, 'return-square': { status: 'active', count: 0, step } });
const DONE = { ...partOneDone, 'return-square': { status: 'done', count: 1, step: MAIN.steps.length - 1 } };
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
  assert.equal(end.next, undefined, '6장 메인 2는 아직 없다');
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
  assert.ok(!cards(DONE).includes('end-6'), '6장 끝 카드는 메인 2가 생기면 붙는다');
});
