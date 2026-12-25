import test from 'node:test';
import assert from 'node:assert/strict';
import { RUBBING, RUBBING_WAVES, RubbingRun } from '../src/combat/rubbingRun.ts';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { chapterTwoDialogue, chapterTwoSpots } from '../src/story/chapterTwo.ts';
import {
  CHAPTER_SEVEN_INSPECTIONS, CHAPTER_SEVEN_SPOT_LABELS, RUINS_REST_SPOT, VERNEL_AT_RUBBING, VERNEL_MOVES, chapterSevenDone,
  passBlocked, pulleyGateOpen, ruinsOpen, ruinsRestOpen, ruinsRestart, stoneDoorOpen,
} from '../src/story/chapterSeven.ts';
import { CHAPTER_SIX_SPOT_LABELS } from '../src/story/chapterSix.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { HINT_AFTER_MISSES, PUZZLE_STATUES, StatuePuzzle, puzzleLines } from '../src/story/statuePuzzle.ts';
import { completionScenes } from '../src/story/talkScenes.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { NORTH_RUINS, PASS_RUBBLE_FOOTPRINT, PULLEY_GATE_FOOTPRINT, RUINS_ENTRY } from '../src/world/northRuins.ts';
import { ITEMS } from '../src/items/inventory.ts';
import { GEAR } from '../src/items/equipment.ts';

const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const MAINS = ['ruins-stele', 'three-tablets', 'inner-sound'].map(id => QUESTS.find(q => q.id === id));
const [STELE, TABLETS, SOUND] = MAINS;
const FORGING = QUESTS.find(q => q.id === 'new-forging');
const doneOf = q => ({ status: 'done', count: q.steps.at(-1).need, step: q.steps.length - 1 });
const BEFORE = Object.fromEntries(QUESTS.filter(q => q.main).slice(0, QUESTS.filter(q => q.main).findIndex(q => q.id === 'ruins-stele'))
  .map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
/** 앞의 메인을 마치고 이 메인의 step 단계인 상태 */
const at = (quest, step, count = 0) => ({
  ...BEFORE, ...Object.fromEntries(MAINS.slice(0, MAINS.indexOf(quest)).map(q => [q.id, doneOf(q)])),
  [quest.id]: { status: 'active', count, step },
});
const DONE = { ...BEFORE, ...Object.fromEntries(MAINS.map(q => [q.id, doneOf(q)])) };
const ALL = MAINS.flatMap(q => q.steps.map((_, step) => at(q, step)));
const people = (state, map) => chapterNpcs(MAPS[map].npcs, state, map);
const vernelIn = (state, map) => people(state, map).find(n => n.id === 'vernel');

/** 막고 있는 것까지 넣은 유적에서 (x, y)에 설 수 있는지 */
function openAt(state) {
  const extra = [...(passBlocked(state) ? [PASS_RUBBLE_FOOTPRINT] : []), ...(pulleyGateOpen(state) ? [] : [PULLEY_GATE_FOOTPRINT])];
  const map = { ...MAPS[NORTH_RUINS], obstacles: [...MAPS[NORTH_RUINS].obstacles, ...extra] };
  return (x, y) => walkable(map, x, y);
}
/** 앞뜰 어귀에서 걸어서 닿는 자리들 */
function reach(state) {
  const open = openAt(state), step = 24, seen = new Set(), queue = [[RUINS_ENTRY.x, RUINS_ENTRY.y]], points = [];
  while (queue.length) {
    const [x, y] = queue.pop(), key = `${x},${y}`;
    if (seen.has(key) || !open(x, y)) continue;
    seen.add(key); points.push({ x, y });
    queue.push([x + step, y], [x - step, y], [x, y + step], [x, y - step]);
  }
  return (p, room = 60) => points.some(q => Math.hypot(q.x - p.x, q.y - p.y) < room);
}

test('7장 메인 셋은 「불 켜진 밤」 뒤에 차례로 이어지고, 금지한 보상(물약·승급·재료)을 주지 않는다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['lit-night', 'ruins-stele', 'three-tablets']);
  for (const q of MAINS) {
    assert.ok(q.main);
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill', 'rewardItems', 'rewardGear']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  assert.equal(TABLETS.steps.filter(s => s.reward).length, 1, '중간 보상은 탁본에서 한 번');
  assert.equal(FORGING.rewardItems, undefined, '무기 승급 재료는 8장에서 준다');
  assert.deepEqual(FORGING.rewardGear, ['ruins-iron-ring']);
  assert.ok(GEAR['ruins-iron-ring'].sellPrice === 0);
});

test('처음부터 끝까지 진행하면 7장이 끝난다', () => {
  let state = { ...BEFORE, 'ruins-stele': { status: 'active', count: 0, step: 0 } };
  for (const quest of MAINS) {
    assert.equal(state[quest.id]?.status, 'active', quest.id);
    for (const [i, step] of quest.steps.entries()) {
      if (step.event === 'talk') { const result = talkTo(step.npc, state); assert.ok(result, `${quest.id} ${i}`); state = result.state; continue; }
      for (let n = 0; n < step.need; n++) {
        state = recordEvent(state, step.event === 'inspect' ? { type: 'inspect', spot: step.spot, map: step.map }
          : { type: 'kill', map: step.map, monster: step.monster, encounter: step.encounter }).state;
      }
    }
    assert.equal(state[quest.id].status, 'done', quest.id);
  }
  assert.ok(chapterSevenDone(state));
  assert.match(completionScenes(SOUND)[0].text, /7장 끝/);
});

test('베르넬은 늘 한 곳에만 있고, 그 자리는 걸을 수 있고 걸어서 닿는다', () => {
  for (const state of [...ALL, DONE]) {
    const places = ['village', 'village-north', 'in-chief', NORTH_RUINS].filter(map => vernelIn(state, map));
    assert.equal(places.length, 1, JSON.stringify(places));
    if (places[0] !== NORTH_RUINS) { assert.equal(places[0], 'village-north'); continue; }
    const spot = talkSpot(vernelIn(state, NORTH_RUINS));
    assert.ok(openAt(state)(spot.x, spot.y), `${spot.x},${spot.y}`);
    assert.ok(reach(state)(spot), `${spot.x},${spot.y}에 닿지 못한다`);
  }
  // 옮겨 가는 길목도 그 단계에 걸을 수 있는 땅이다.
  const quests = { stele: STELE, tablets: TABLETS, sound: SOUND };
  for (const move of VERNEL_MOVES) {
    if (move.map !== NORTH_RUINS) continue;
    const open = openAt(at(quests[move.quest], move.steps[0]));
    const legs = [...(move.via ?? []), move.at];
    for (let i = 1; i < legs.length; i++) {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = legs[i - 1].x + (legs[i].x - legs[i - 1].x) * t, y = legs[i - 1].y + (legs[i].y - legs[i - 1].y) * t;
        assert.ok(open(x, y), `${move.quest} ${move.steps[0]}: ${Math.round(x)},${Math.round(y)}`);
      }
    }
  }
});

test('살펴보는 자리는 단계마다 걸어서 닿고, 이름과 살펴보는 말이 있다', () => {
  const states = [...ALL, ...FORGING.steps.map((_, step) => ({ ...DONE, 'new-forging': { status: 'active', count: 0, step } }))];
  let seen = new Set();
  for (const state of states) {
    const near = reach(state);
    for (const spot of (chapterTwoSpots(state, NORTH_RUINS) ?? [])) {
      seen.add(spot.id);
      assert.ok(near(spot, 70), `${spot.id}에 닿지 못한다`);
      assert.equal(findExit(MAPS[NORTH_RUINS], spot.x, spot.y), undefined);
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(CHAPTER_SEVEN_SPOT_LABELS).sort());
  for (const id of seen) assert.ok(CHAPTER_SEVEN_INSPECTIONS[id]?.length && CHAPTER_SIX_SPOT_LABELS[id], id);
  assert.ok(reach(DONE)(RUINS_REST_SPOT, 70));
});

test('문과 길: 북쪽 문은 수첩을 받으면, 돌더미는 딱정벌레 뒤, 쇠창살은 도르래 뒤, 돌문은 석상 뒤에 열린다', () => {
  assert.ok(!ruinsOpen(at(STELE, 1)) && ruinsOpen(at(STELE, 2)));
  assert.ok(passBlocked(at(TABLETS, 1)) && !passBlocked(at(TABLETS, 2)));
  assert.ok(!pulleyGateOpen(at(TABLETS, 6)) && pulleyGateOpen(at(TABLETS, 7)));
  assert.ok(!stoneDoorOpen(at(SOUND, 2)) && stoneDoorOpen(at(SOUND, 3)));
  const tablet3 = { x: VERNEL_AT_RUBBING.x, y: VERNEL_AT_RUBBING.y };
  assert.ok(!reach(at(TABLETS, 1))(tablet3), '딱정벌레를 물리치기 전에는 안쪽에 닿지 못한다');
  assert.ok(reach(at(TABLETS, 2))(tablet3));
});

test('이야기 적: 처치 단계마다 필요한 수만큼 걸어서 닿는 자리에 서고, 그 적만 센다', () => {
  for (const quest of [STELE, TABLETS, SOUND]) {
    quest.steps.forEach((step, i) => {
      const spawns = chapterThreeSpawns(at(quest, i), NORTH_RUINS);
      if (step.event !== 'kill' || step.encounter) { assert.deepEqual(spawns, [], `${quest.id} ${i}`); return; }
      assert.equal(spawns.length, step.need, `${quest.id} ${i}`);
      const near = reach(at(quest, i));
      for (const s of spawns) {
        if (step.monster) assert.equal(s.key, step.monster);
        assert.ok(near(s, 90), `${s.id} ${s.x},${s.y}`);
      }
      const kind = spawns[0].key;
      assert.equal(chapterThreeKillCounts(at(quest, i), NORTH_RUINS, kind, false), false, '회랑에 있던 몬스터는 세지 않는다');
      assert.equal(chapterThreeKillCounts(at(quest, i), NORTH_RUINS, kind, true), true);
      if (step.need > 1) assert.equal(chapterThreeSpawns(at(quest, i, 1), NORTH_RUINS).length, step.need - 1, '다시 들어오면 남은 수만');
    });
  }
});

test('쓰러지면 앞뜰 어귀(셋째 석판을 볼 때는 동쪽 회랑)에서, 모닥불을 연 뒤에는 쉰 곳에서 다시 시작한다', () => {
  assert.equal(ruinsRestart(at(STELE, 1)), undefined);
  assert.deepEqual(storyRestart(at(STELE, 3)), { ...storyRestart(at(STELE, 3)), map: NORTH_RUINS, at: RUINS_ENTRY });
  const hall = ruinsRestart(at(TABLETS, 4));
  assert.ok(hall.x > 2280 && openAt(at(TABLETS, 4))(hall.x, hall.y));
  assert.ok(ruinsRestOpen(at(SOUND, 0)));
  assert.equal(ruinsRestart(at(SOUND, 0)), undefined);
});

test('석상 퍼즐: 셋을 다 돌려야 틀린 것으로 치고, 여러 번 틀리면 베르넬이 귀띔한다', () => {
  const puzzle = new StatuePuzzle();
  assert.equal(puzzle.turn(0, 'well'), 'turned');
  assert.equal(puzzle.turn(1, 'well'), 'turned');
  for (let i = 0; i < HINT_AFTER_MISSES; i++) assert.equal(puzzle.turn(2, 'door'), 'missed');
  assert.equal(puzzle.turn(2, 'road'), 'hint');
  assert.ok(puzzleLines(2, 'road', 'hint').some(l => /둘째 석판을 떠올려 봐/.test(l.text)));
  assert.equal(puzzle.turn(0, 'door'), 'solved');
  assert.deepEqual(puzzle.gazes, PUZZLE_STATUES.map(s => s.answer));
  assert.equal(new Set(PUZZLE_STATUES.map(s => s.answer)).size, 3, '셋이 저마다 다른 곳을 본다');
});

test('탁본 지키기: 곁에 적이 있는 동안만 멈추고, 무리는 나아간 만큼 나온다 (프레임 속도와 무관)', () => {
  const near = [{ x: VERNEL_AT_RUBBING.x + 60, y: VERNEL_AT_RUBBING.y }];
  for (const fps of [20, 60]) {
    const run = new RubbingRun(VERNEL_AT_RUBBING), step = 1000 / fps;
    const waves = [];
    let ms = 0;
    for (; !run.done; ms += step) {
      const held = ms >= 5000 && ms < 9000;
      const foes = run.step(step, held ? near : []);
      if (foes.length) waves.push(foes.length);
      assert.equal(run.paused, held);
    }
    assert.deepEqual(waves, RUBBING_WAVES.map(w => w.foes.length));
    assert.ok(Math.abs(ms - (RUBBING.durationMs + 4000)) < 200, `${fps}fps: ${ms}`);
  }
  const open = openAt(at(TABLETS, 4));
  for (const foe of RUBBING_WAVES.flatMap(w => w.foes)) {
    assert.ok(open(foe.x, foe.y), `${foe.key} ${foe.x},${foe.y}`);
    assert.ok(Math.hypot(foe.x - VERNEL_AT_RUBBING.x, foe.y - VERNEL_AT_RUBBING.y) > RUBBING.disturbRadius + 60, '베르넬 곁에서 솟지 않는다');
  }
});

test('7장의 글은 금지한 이름과 말을 쓰지 않고, 로웬 사람들의 말이 그날에 맞는다', () => {
  const text = JSON.stringify([MAINS, FORGING, CHAPTER_SEVEN_INSPECTIONS, PUZZLE_STATUES]);
  assert.doesNotMatch(text, /이오르하|균열|공허|태초|눈물|허무/);
  assert.match(chapterTwoDialogue('vernel', at(STELE, 0))[0].text, /리네아한테 인사/);
  assert.match(chapterTwoDialogue('linea', at(STELE, 3))[0].text, /두 사람 몫/);
});
