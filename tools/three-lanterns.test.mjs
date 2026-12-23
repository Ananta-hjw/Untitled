import assert from 'node:assert/strict';
import test from 'node:test';
import { AREA_LEVELS, levelHint, spawnLevel } from '../src/combat/monsterLevel.ts';
import { INSPECTION_LINES, chapterDialogue, chapterNpcs, chapterSpots } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, currentObjective, markerFor, parseQuests, questDef, recordEvent, serializeQuests, talkTo } from '../src/story/quests.ts';
import { storySpotLabel } from '../src/story/spotLabels.ts';
import { talkStepScenes } from '../src/story/talkScenes.ts';
import { HERO_AT_YARD, LANTERN_SPOTS, LEAVE_FOR_STREAM_PATH, THREE_LANTERNS_QUEST, TWIG_THIEVES, lanternAreaLevels, threeLanternsStep } from '../src/story/threeLanterns.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

const STREAM = 'east-stream', NORTH = 'village-north';
const doneEntry = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const through = id => {
  const state = {};
  for (const q of QUESTS.filter(q => q.main)) {
    state[q.id] = doneEntry(q);
    if (q.id === id) break;
  }
  return continueMainQuest(state);
};
const at = (step, count = 0) => ({ ...through('sia-knot'), [THREE_LANTERNS_QUEST]: { status: 'active', step, count } });
const people = (state, map) => chapterNpcs(MAPS[map].npcs, state, map);
const inspect = (state, spot) => recordEvent(state, { type: 'inspect', map: STREAM, spot }).state;

test('매듭에서 이어 받아 개울가를 거쳐 등불을 만들고, 수확제 일손으로 이어진다', () => {
  let state = { ...through('festival-supplies'), 'sia-knot': { status: 'active', count: 0, step: 1 } };
  const offered = talkTo('linea', state);
  assert.equal(offered.next.id, THREE_LANTERNS_QUEST);
  assert.ok(offered.lines.some(l => /뼈대로 쓸 가지가 셋 모자라/.test(l.text)));
  assert.ok(offered.lines.every(l => !/헤르만/.test(l.text)), '일손 이야기는 등불을 만든 뒤에 한 번만 한다');
  state = talkTo('sia', offered.state).state;
  assert.equal(inspect(state, 'lantern-bundle'), state, '가지를 꺾기 전에는 묶을 수 없다');
  state = inspect(inspect(state, 'lantern-twigs'), 'lantern-bundle');
  for (let i = 0; i < 3; i++) state = recordEvent(state, { type: 'kill', map: STREAM, monster: 'blink-fairy' }).state;
  state = parseQuests(serializeQuests(inspect(state, 'lantern-dropped')));
  const back = talkTo('sia', state);
  assert.equal(threeLanternsStep(back.state), 6);
  const [scene, ...rest] = talkStepScenes(back, back.state, STREAM);
  assert.deepEqual([scene.kind, scene.map, scene.at, rest.length], ['morning', NORTH, HERO_AT_YARD, 0]);
  const finished = talkTo('linea', back.state);
  assert.equal(finished.completed.id, THREE_LANTERNS_QUEST);
  assert.equal(finished.next.id, 'harvest-help');
  assert.equal(finished.lines.filter(l => /헤르만/.test(l.text)).length, 1);
  assert.match(chapterDialogue('sia', finished.state)[0].text, /오빠 등불은 아직/);
});

test('개울가에 있는 동안 둘은 개울 입구에만 서고, 돌아오면 리네아의 집 앞에 선다', () => {
  for (let step = 0; step <= 6; step++) {
    const state = at(step), home = step <= 5 ? STREAM : NORTH, away = step <= 5 ? NORTH : STREAM;
    const pair = people(state, home).filter(n => n.id === 'sia' || n.id === 'linea');
    assert.deepEqual(pair.map(n => n.id).sort(), ['linea', 'sia'], `단계 ${step}`);
    assert.equal(people(state, away).some(n => n.id === 'sia' || n.id === 'linea'), false, `단계 ${step}`);
    for (const n of pair) {
      assert.ok(walkable(MAPS[home], n.x, n.y) && !findExit(MAPS[home], n.x, n.y), `${step} ${n.id}`);
      assert.equal(n.wander, undefined);
    }
    assert.ok(Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y) > 220, '말 거는 자리가 겹치지 않는다');
  }
  const finished = through(THREE_LANTERNS_QUEST);
  assert.ok(['sia', 'linea'].every(id => people(finished, NORTH).some(n => n.id === id)), '마친 뒤에는 평소처럼 북쪽 마을에 있다');
  assert.equal(people(finished, STREAM).length, 0);
});

test('설 자리와 살펴보는 자리, 요정이 나오는 자리는 모두 걸을 수 있고 이름표와 대사가 있다', () => {
  assert.ok(walkable(MAPS[NORTH], HERO_AT_YARD.x, HERO_AT_YARD.y));
  for (const p of LEAVE_FOR_STREAM_PATH) assert.ok(walkable(MAPS[NORTH], p.x, p.y));
  for (const p of [...TWIG_THIEVES, ...Object.values(LANTERN_SPOTS)]) assert.ok(walkable(MAPS[STREAM], p.x, p.y), JSON.stringify(p));
  for (const [step, id] of [[1, 'lantern-twigs'], [2, 'lantern-bundle'], [4, 'lantern-dropped']]) {
    const spot = LANTERN_SPOTS[id];
    assert.deepEqual(chapterSpots(at(step), STREAM).map(s => s.id), [spot.id]);
    assert.ok(INSPECTION_LINES[spot.id].length);
    assert.notEqual(storySpotLabel(spot.id).text, '◆ 살펴보기');
  }
});

test('가지를 채 간 요정 셋만 세고, 다시 들어오면 남은 수만 나온다', () => {
  assert.equal(chapterThreeSpawns(at(3), STREAM).length, 3);
  assert.deepEqual(chapterThreeSpawns(at(3, 2), STREAM).map(s => s.id), ['twig-thief-2']);
  for (const step of [2, 4]) assert.deepEqual(chapterThreeSpawns(at(step), STREAM), []);
  assert.equal(chapterThreeKillCounts(at(3), STREAM, 'blink-fairy', true), true);
  assert.equal(chapterThreeKillCounts(at(3), STREAM, 'blink-fairy', false), false, '개울가에 원래 사는 요정은 세지 않는다');
  assert.equal(chapterThreeKillCounts(at(3), STREAM, 'slime', false), true, '다른 의뢰의 처치는 그대로 센다');
});

test('퀘스트 동안 개울가의 마물은 레벨 5이고, 마치면 원래 레벨로 돌아온다', () => {
  const range = lanternAreaLevels(at(2), STREAM);
  for (let i = 0; i < 7; i++) assert.equal(spawnLevel(STREAM, i, range), 5);
  assert.equal(levelHint(STREAM, range), ' · 권장 Lv. 5');
  const after = lanternAreaLevels(through(THREE_LANTERNS_QUEST), STREAM);
  assert.equal(after, undefined);
  assert.equal(spawnLevel(STREAM, 0, after), AREA_LEVELS[STREAM].min);
  assert.equal(lanternAreaLevels(at(2), 'west-forest'), undefined);
});

test('셋이 함께 있는 동안 시아와 리네아는 서브 의뢰를 꺼내지 않고, 마치면 다시 말한다', () => {
  const holding = { ...at(1), 'sia-pebble': { status: 'ready', count: 1 } };
  assert.equal(talkTo('sia', holding).completed, undefined, '리네아 앞에서 몰래 준비한 선물 이야기를 하지 않는다');
  assert.equal(markerFor('sia', holding), undefined);
  assert.equal(talkTo('linea', holding).accepted, undefined);
  const later = { ...through(THREE_LANTERNS_QUEST), 'sia-pebble': { status: 'ready', count: 1 } };
  assert.equal(talkTo('sia', later).completed.id, 'sia-pebble');
  assert.equal(talkTo('linea', later).accepted.id, 'linea-flowers');
});

test('이 퀘스트가 없던 때의 저장: 이미 지나왔으면 끝낸 것으로 치고, 매듭을 막 마쳤으면 이어서 받는다', () => {
  for (const id of ['harvest-help', 'first-sword', 'lantern-box']) {
    const old = through(id);
    delete old[THREE_LANTERNS_QUEST];
    const loaded = parseQuests(serializeQuests(old));
    assert.equal(loaded[THREE_LANTERNS_QUEST].status, 'done', id);
    assert.deepEqual(Object.keys(loaded).filter(k => loaded[k].status === 'active'), Object.keys(old).filter(k => old[k].status === 'active'), id);
  }
  const working = { ...through('sia-knot'), 'harvest-help': { status: 'active', count: 0, step: 1 } };
  delete working[THREE_LANTERNS_QUEST];
  assert.equal(parseQuests(serializeQuests(working))[THREE_LANTERNS_QUEST].status, 'done', '일손을 돕던 중이면 그대로 잇는다');
  assert.equal(through('sia-knot')[THREE_LANTERNS_QUEST].status, 'active');
  assert.equal(currentObjective(questDef(THREE_LANTERNS_QUEST), through('sia-knot')[THREE_LANTERNS_QUEST]).npc, 'sia');
});
