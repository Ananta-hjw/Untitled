import test from 'node:test';
import assert from 'node:assert/strict';
import { ESCORT, WagonEscortRun } from '../src/combat/wagonEscort.ts';
import { FIT_STEPS, FitCare, RIGHT_JAR, TEA_JARS } from '../src/story/careSteps.ts';
import { CHAPTER_CARD_IDS, reachedChapterCards } from '../src/story/chapterCards.ts';
import { BELLRINGER_QUEST, JAM_CLEARED_LINES, JAM_FOES, LOG_JAM } from '../src/story/changedBellringer.ts';
import * as nine from '../src/story/chapterNine.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoFinished, chapterTwoNpcs, chapterTwoSpots, fernCartVisible } from '../src/story/chapterTwo.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { REST_POINTS, REST_SPOTS, storyRestart } from '../src/story/restPoints.ts';
import { STORY_SPOT_LABELS } from '../src/story/spotLabels.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkOffer } from '../src/story/talkOffers.ts';
import { completionScenes, inspectScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { CLIFF, PILGRIM_GORGE } from '../src/world/pilgrimGorge.ts';
import { MAPS, walkable } from '../src/world/maps.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const quest = id => QUESTS.find(q => q.id === id);
const PASS = quest('over-the-pass'), ROAD = quest('pilgrim-lower-road'), SUB = quest(BELLRINGER_QUEST);
const at = (q, step, count = 0) => ({
  ...Object.fromEntries(mains.slice(0, mains.indexOf(q)).map(m => [m.id, doneOf(m)])), [q.id]: { status: 'active', count, step },
});
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(ROAD) + 1).map(q => [q.id, doneOf(q)]));
const EVERY = [...PASS.steps.map((_, i) => at(PASS, i)), ...ROAD.steps.map((_, i) => at(ROAD, i)), DONE];
/** 그 맵에 서 있는 모든 사람 (맵 정의 + 이야기) */
const people = (state, map) => [...chapterNpcs(MAPS[map].npcs, state, map), ...chapterTwoNpcs(state, map)];
const where = (state, id, maps) => maps.filter(map => people(state, map).some(n => n.id === id));

test('9장 메인 둘은 「등불 하나」 뒤에 이어지고, 작은 단락과 일지가 맞고, 승급·물약은 주지 않는다', () => {
  assert.equal(PASS.requires, 'one-lantern');
  assert.equal(ROAD.requires, 'over-the-pass');
  assert.equal(SUB.main, undefined);
  for (const q of [PASS, ROAD]) {
    assert.ok(q.main);
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
  }
  for (const q of [PASS, ROAD, SUB]) {
    assert.equal(QUEST_JOURNAL[q.id].log.length, q.steps.length + 1, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'closesAt']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
});

test('메인의 말할 사람은 단계마다 그 맵에 서 있고, 걸어가 말 걸 수 있으며, 다른 사람과 겹치지 않는다', () => {
  for (const q of [PASS, ROAD]) q.steps.forEach((step, i) => {
    const state = at(q, i);
    if (step.event !== 'talk') return;
    const maps = step.map ? [step.map] : where(state, step.npc, ['village', 'village-north', 'in-linea']);
    assert.equal(maps.length, 1, `${q.id} ${i} ${step.npc}: ${maps}`);
    const all = people(state, maps[0]), person = all.find(n => n.id === step.npc);
    assert.ok(person, `${q.id} ${i} ${step.npc} @ ${maps[0]}`);
    const near = [[0, 80], [80, 0], [-80, 0], [0, -80]].some(([dx, dy]) => walkable(MAPS[maps[0]], person.x + dx, person.y + dy));
    assert.ok(near, `${q.id} ${i} ${step.npc} 곁에 설 수 없다`);
    for (const other of all) if (other !== person) assert.ok(Math.hypot(other.x - person.x, other.y - person.y) > 100, `${q.id} ${i} ${step.npc} ↔ ${other.id}`);
  });
});

test('리네아와 페른, 사제는 어느 단계에서도 한 곳에만 있다', () => {
  const maps = ['village', 'village-north', 'in-linea', 'east-pass', 'ferry-village', 'east-bank', PILGRIM_GORGE, 'white-spring-town', 'lily-pilgrim-road'];
  EVERY.forEach((state, i) => {
    for (const id of ['linea', 'fern', 'lily-priest', 'serena', 'eila']) {
      const here = where(state, id, id === 'serena' ? [...maps, 'in-home'] : id === 'eila' ? [...maps, 'in-clinic'] : maps);
      assert.ok(here.length <= 1, `${i} ${id}: ${here}`);
    }
  });
  // 떠난 뒤에는 리네아의 침상도 페른의 자리도 빈다.
  assert.deepEqual(where(at(PASS, 4), 'linea', maps), [], '수레 안에 타고 있어 보이지 않는다');
  assert.equal(fernCartVisible(at(PASS, 5), 'village'), true);
  assert.equal(fernCartVisible(at(PASS, 6), 'village'), false);
  assert.deepEqual(where(at(PASS, 0), 'lily-priest', maps), []);
});

test('살펴보는 자리와 도착 자리, 이야기 적은 모두 걸을 수 있는 곳이다', () => {
  const ok = (map, p, name) => assert.ok(walkable(MAPS[map], p.x, p.y), `${name} (${map} ${p.x},${p.y})`);
  ok('village', nine.SQUARE_ARRIVAL, '광장');
  ok('east-pass', nine.PASS_ARRIVAL, '쉼터');
  ok('ferry-village', nine.FERRY_ARRIVAL, '나루');
  ok('east-bank', nine.EAST_BANK_LANDING, '강변');
  for (const q of [PASS, ROAD]) q.steps.forEach((step, i) => {
    if (step.event !== 'inspect' || step.spot === 'river-crossing') return;
    const spot = chapterTwoSpots(at(q, i), step.map).find(s => s.id === `story-${step.spot}`);
    assert.ok(spot, step.spot);
    assert.ok([[0, 0], [0, 50], [60, 30], [-60, 30]].some(([dx, dy]) => walkable(MAPS[step.map], spot.x + dx, spot.y + dy)), step.spot);
    assert.ok(STORY_SPOT_LABELS[spot.id], `${spot.id} 이름`);
    assert.ok(nine.CHAPTER_NINE_INSPECTIONS[spot.id]?.length, `${spot.id} 글`);
  });
  for (const foe of nine.DAWN_WOLVES) ok(PILGRIM_GORGE, foe, '새벽의 늑대');
  for (const { foes } of nine.ESCORT_ROUTE.waves) for (const foe of foes) ok(PILGRIM_GORGE, foe, '호위의 짐승');
  for (const foe of JAM_FOES) ok('reed-swamp', foe, '늪의 마물');
  ok('reed-swamp', { x: LOG_JAM.x, y: LOG_JAM.y + 90 }, '통나무 앞');
  // 수레가 가는 길은 모두 아랫길이다.
  for (const p of nine.ESCORT_ROUTE.path) assert.ok(p.y > CLIFF.bottom && walkable(MAPS[PILGRIM_GORGE], p.x, p.y), `${p.x},${p.y}`);
  assert.ok(nine.WAGON_ON_UPPER_ROAD.y < CLIFF.top);
});

test('호위: 곁에서 밀고 짐승을 물리치면 2분 안에 승강대에 닿고, 떨어져 있으면 나아가지 않는다', () => {
  const run = new WagonEscortRun(nine.ESCORT_ROUTE);
  let foes = [], ms = 0, waves = 0;
  while (!run.done && ms < 300_000) {
    const due = run.step(50, run.onSlope ? run.pushSpot : run.wagon, foes.map(f => f.at));
    for (const wave of due) { waves++; foes.push(...wave.foes.map(() => ({ at: { x: run.wagon.x + 60, y: run.wagon.y }, left: 7000 }))); }
    foes = foes.map(f => ({ ...f, left: f.left - 50 })).filter(f => f.left > 0);
    ms += 50;
  }
  assert.equal(waves, nine.ESCORT_ROUTE.waves.length);
  assert.ok(run.done && ms > 45_000 && ms < 120_000, `${ms}ms`);
  const idle = new WagonEscortRun(nine.ESCORT_ROUTE);
  idle.step(5000, { x: idle.wagon.x + ESCORT.near + 50, y: idle.wagon.y }, []);
  assert.equal(idle.progress, 0);
});

test('찻물은 리네아의 말에 맞는 것 하나, 발작은 에일라가 가르친 차례대로', () => {
  assert.equal(TEA_JARS.filter(j => !j.wrong).length, 1);
  assert.equal(TEA_JARS.find(j => !j.wrong).id, RIGHT_JAR);
  const lesson = PASS.steps[2].lines.map(l => l.text).join(' ');
  assert.match(lesson, /고개.*손끝.*숨/);
  const care = new FitCare();
  assert.equal(care.choose('hands'), false);
  assert.match(care.whyNot('hands'), /고개를 먼저/);
  assert.ok(care.choose('head') && care.choose('hands'));
  // 이미 해 준 것을 다시 고르면 차례를 틀렸다고 하지 않는다.
  for (const id of ['head', 'hands']) assert.match(care.whyNot(id), /벌써 했어/, id);
  assert.ok(care.choose('breath'));
  assert.ok(care.done);
  assert.equal(nine.FIT_LINES.length, FIT_STEPS.length);
});

test('강을 건넌 뒤 리네아는 부딪힌 만큼만 말한다', () => {
  const first = bumps => nine.crossingEndLines(bumps)[0].text;
  assert.match(first(0), /한 번도/);
  assert.match(first(1), /딱 한 번/);
  for (const bumps of [2, 3]) assert.match(first(bumps), /두 번째 쿵/);
});

test('하얀 샘 쪽 길은 9장에는 수레를, 10장에는 막는 것을 말한다', () => {
  const embers = (step, status = 'active') => ({ ...DONE, 'gorge-embers': { status, count: 0, step } });
  assert.match(nine.whiteSpringRoadText(at(ROAD, 8)), /수레가 앞장서야/);
  assert.match(nine.whiteSpringRoadText(embers(2)), /혼자 가 봐야/);
  assert.match(nine.whiteSpringRoadText(embers(6)), /막는 것이 없다/);
});

test('단계가 끝나면 다음 자리로 넘어간다: 광장 → 쉼터 → 나루 → 강변 → 협곡의 밤과 새벽', () => {
  const talk = (q, i) => {
    const step = q.steps[i], result = talkTo(step.npc, at(q, i));
    return talkStepScenes(result, result.state, step.map ?? 'village');
  };
  assert.deepEqual([[PASS, 0], [PASS, 2], [PASS, 5], [ROAD, 0], [ROAD, 4]].map(([q, i]) => talk(q, i)[0]?.map),
    ['in-linea', 'village', 'east-pass', PILGRIM_GORGE, PILGRIM_GORGE]);
  for (const [spot, q, i, map] of [['dor-tea', PASS, 9, 'ferry-village'], ['river-crossing', PASS, 13, 'east-bank'], ['cart-hoist', ROAD, 4, PILGRIM_GORGE]]) {
    assert.equal(inspectScenes(spot, undefined, at(q, i))[0].map, map, spot);
  }
  assert.match(completionScenes(ROAD)[0].text, /9장 끝/);
  assert.equal(completionScenes(ROAD)[1]?.kind, 'reenter', '9장 끝에서 10장 연출·카르가스 프리로드를 위해 협곡에 다시 들어선다');
  assert.equal(shadeFor(at(ROAD, 4), PILGRIM_GORGE, false), 'camp-night');
  assert.equal(shadeFor(at(ROAD, 5), PILGRIM_GORGE, false), undefined);
});

test('조안에게 말하면 강 건너기를 권하고, 새벽 늑대는 이야기 적만 센다', () => {
  assert.equal(talkOffer('npc-joan', 'ferry-village', at(PASS, 12), undefined)?.kind, 'river-crossing');
  assert.equal(talkOffer('npc-joan', 'ferry-village', at(PASS, 10), undefined), undefined, '리네아와 함께 나루에 도착한 직후 혼자 배를 타지 못한다');
  const dawn = at(ROAD, 5);
  assert.equal(chapterThreeSpawns(dawn, PILGRIM_GORGE).length, 3);
  assert.equal(chapterThreeSpawns(at(ROAD, 5, 2), PILGRIM_GORGE).length, 1);
  assert.equal(chapterThreeKillCounts(dawn, PILGRIM_GORGE, 'ember-wolf', false), false);
  assert.equal(chapterThreeKillCounts(dawn, PILGRIM_GORGE, 'ember-wolf', true), true);
  const [after] = [recordEvent(at(ROAD, 5, 2), { type: 'kill', map: PILGRIM_GORGE, monster: 'ember-wolf' })];
  assert.equal(after.state[ROAD.id].step, 6);
});

test('서브 「달라진 종지기」: 나루에 닿아야 받고, 늪 어귀의 셋만 센다', () => {
  assert.equal(talkTo('morgan', at(PASS, 8))?.accepted?.id, undefined);
  const taken = talkTo('morgan', at(PASS, 9));
  assert.equal(taken?.accepted?.id, SUB.id);
  const hunting = { ...DONE, [SUB.id]: { status: 'active', count: 0, step: 0 } };
  assert.equal(chapterThreeSpawns(hunting, 'reed-swamp').length, JAM_FOES.length);
  assert.equal(chapterThreeKillCounts(hunting, 'reed-swamp', 'reed-stalker', false), false);
  assert.equal(chapterThreeKillCounts(DONE, 'reed-swamp', 'reed-stalker', false), true);
  assert.ok(JAM_CLEARED_LINES.length > 2);
});

test('협곡에서 쓰러지면 어귀나 야영 자리에서 일어나고, 새벽부터 야영 자리에서 쉴 수 있다', () => {
  assert.deepEqual(storyRestart(at(ROAD, 2))?.at, { x: 250, y: 2115 });
  assert.deepEqual(storyRestart(at(ROAD, 5))?.at, REST_POINTS['pilgrim-gorge'].at);
  assert.equal(storyRestart(DONE), undefined);
  assert.equal(REST_SPOTS[nine.GORGE_REST_SPOT.id], 'pilgrim-gorge');
});

test('9장은 장 카드가 있고, 다 마치면 다음 장 안내가 남는다', () => {
  assert.ok(CHAPTER_CARD_IDS.includes('end-9'));
  const reached = state => reachedChapterCards(state, () => true);
  assert.ok(!reached(at(ROAD, 8)).includes('end-9'));
  assert.ok(reached(DONE).includes('end-9'));
  assert.equal(chapterTwoFinished(DONE), true);
});

test('9장의 글은 금지된 말을 쓰지 않고, 떠난 뒤의 로웬 사람들은 리네아가 떠난 것을 안다', () => {
  const lines = [PASS, ROAD, SUB].flatMap(q => [q.offer, q.reminder, q.done, ...q.steps.map(s => s.lines ?? []), ...Object.values(q.remindersByStep ?? {}).flat().map(r => r.lines)].flat());
  const talk = ['linea', 'serena', 'eila', 'ruan', 'teon', 'herman', 'doran', 'rosetta', 'merina', 'vernel', 'fern', 'dor', 'evan', 'joan', 'morgan', 'lily-priest']
    .flatMap(id => EVERY.flatMap(state => nine.chapterNineDialogue(id, state) ?? []));
  const journal = [PASS, ROAD, SUB].map(q => JSON.stringify(QUEST_JOURNAL[q.id])).join(' ');
  const text = [...lines, ...talk, ...Object.values(nine.CHAPTER_NINE_INSPECTIONS).flat(), ...nine.TEA_LINES, ...nine.FIT_LINES.flat(), ...nine.crossingEndLines(0), ...JAM_CLEARED_LINES]
    .map(l => `${l.speaker} ${l.text}`).join(' ') + journal;
  assert.doesNotMatch(text, /이오르하|균열|공허|태초|눈물|허무|카르가스/);
  // 말투는 앞 장과 같다: 순례 사제는 하오체, 리네아는 에일라를 선생님이라 부른다.
  const said = who => [...lines, ...talk, ...Object.values(nine.CHAPTER_NINE_INSPECTIONS).flat(), ...nine.FIT_LINES.flat()].filter(l => l.speaker === who).map(l => l.text).join('\n');
  assert.doesNotMatch(said('순례 사제'), /니다|십시오|니까/);
  assert.doesNotMatch(said('리네아'), /에일라 언니/);
  for (const id of ['serena', 'eila', 'ruan', 'teon', 'herman', 'doran', 'rosetta', 'merina']) assert.ok(chapterTwoDialogue(id, at(PASS, 9))?.length, id);
});
