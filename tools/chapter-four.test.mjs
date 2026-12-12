import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CART_WOLVES, CHAPTER_FOUR_CAST, CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS, HOLLOW_WOLVES, PIO_RUN_PATH,
  campNight, campRestOpen, chapterFourDialogue, chapterFourKillCounts, chapterFourMainOneDone, chapterFourNpcs,
  chapterFourSpawns, chapterFourSpots, chapterFourStarted, frostRidgeOpen, refugeeStep, rockfallStands,
} from '../src/story/chapterFour.ts';
import { chapterThreeNpcs, chapterThreeSpots } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkStepScenes } from '../src/story/talkScenes.ts';
import { arenaOpenness, insideArena } from '../src/combat/bossArena.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { BEAR_ARENA, BEAR_RISE, DUEL_ARENA, FOOD_CART, FOOD_CART_FOOTPRINT } from '../src/world/frostRidgeRoad.ts';
import { cartFar } from '../src/combat/frostMane.ts';
import { CAMP_FIRE, PRACTICE_BARRICADE } from '../src/world/refugeeCamp.ts';

// 3장 마지막 메인 「시들지 않는 정원」까지 메인 퀘스트를 모두 끝낸 저장
const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const chapterThreeDone = continueMainQuest(doneUpTo('undying-garden'));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const atStep = step => ({ ...chapterThreeDone, 'refugee-column': { status: 'active', count: 0, step } });
const MAIN = QUESTS.find(q => q.id === 'refugee-column');
const open = map => (x, y) => walkable(MAPS[map], x, y) && !findExit(MAPS[map], x, y);

test('「시들지 않는 정원」을 마치면 4장 메인 1 「행렬의 뒤」가 이어지고, 그때부터 서릿재 고갯길이 열린다', () => {
  assert.equal(chapterFourStarted(doneUpTo('river-end-promise')), false);
  assert.equal(frostRidgeOpen(doneUpTo('river-end-promise')), false);
  assert.equal(chapterFourStarted(chapterThreeDone), true);
  assert.equal(refugeeStep(chapterThreeDone), 0);
  assert.equal(frostRidgeOpen(chapterThreeDone), true);
  assert.equal(MAIN.giver, 'fork-pilgrim');
  assert.equal(MAIN.turnIn, 'bram');
  assert.equal(MAIN.steps.length, 15);
  assert.deepEqual(MAIN.sections.map(s => s.steps), [3, 3, 2, 3, 4]);
  assert.equal(QUEST_JOURNAL['refugee-column'].log.length, MAIN.steps.length + 1);
});

test('「행렬의 뒤」를 처음부터 끝까지 진행할 수 있다 (결투와 곰은 만남 처치로 넘어간다)', () => {
  let state = chapterThreeDone;
  const inspect = (spot, map) => { state = recordEvent(state, { type: 'inspect', spot, map }).state; };
  const kill = (map, n, extra = {}) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, ...extra }).state; };
  const talk = npc => { const r = talkTo(npc, state); assert.ok(r, npc); state = r.state; return r; };

  assert.deepEqual(chapterFourSpots(state, 'frost-ridge-road').map(s => s.id), ['story-cart-tracks']);
  assert.deepEqual(chapterFourNpcs(state, 'frost-ridge-road').map(n => n.id), ['pio']);
  inspect('cart-tracks', 'frost-ridge-road');
  assert.equal(refugeeStep(state), 1);
  // 수레를 둘러싼 늑대만 센다 (고갯길에 원래 사는 늑대는 세지 않는다)
  assert.equal(chapterFourSpawns(state, 'frost-ridge-road').length, CART_WOLVES.length);
  assert.equal(chapterFourKillCounts(state, 'frost-ridge-road', 'frost-wolf', false), false);
  assert.equal(chapterFourKillCounts(state, 'frost-ridge-road', 'frost-wolf', true), true);
  kill('frost-ridge-road', 3, { monster: 'frost-wolf' });
  assert.equal(refugeeStep(state), 2);
  assert.deepEqual(chapterFourSpawns(state, 'frost-ridge-road'), [], '늑대를 걷어낸 뒤로 더 나오지 않는다');
  talk('pio');
  assert.deepEqual(chapterFourNpcs(state, 'frost-ridge-road').map(n => n.id), ['bram'], '피오는 달아나고 브람이 나타난다');
  talk('bram');
  assert.equal(refugeeStep(state), 4);
  assert.deepEqual(chapterFourNpcs(state, 'frost-ridge-road'), [], '결투 중에는 브람이 사람으로 서 있지 않다');
  kill('frost-ridge-road', 1, { monster: 'frost-wolf' });
  assert.equal(refugeeStep(state), 4, '결투는 늑대 처치로 넘어가지 않는다');
  kill('frost-ridge-road', 1, { encounter: 'bram-duel' });
  assert.deepEqual(chapterFourNpcs(state, 'frost-ridge-road').map(n => n.id), ['bram', 'pio', 'hanna']);
  talk('bram');
  assert.equal(refugeeStep(state), 6);
  kill('frost-ridge-road', 1, { encounter: 'frost-mane' });
  assert.equal(refugeeStep(state), 7);
  assert.deepEqual(chapterFourNpcs(state, 'refugee-camp').map(n => n.id), ['hanna', 'orsa', 'pio', 'bram']);
  const night = talk('bram');
  assert.deepEqual(talkStepScenes(night, state, 'refugee-camp').map(s => s.kind), ['morning'], '모닥불 곁의 밤으로 넘어간다');
  assert.equal(campNight(state), true);
  assert.equal(shadeFor(state, 'refugee-camp', false), 'camp-night');
  inspect('camp-back-tracks', 'refugee-camp');
  assert.equal(chapterFourSpawns(state, 'refugee-camp').length, HOLLOW_WOLVES.length);
  assert.equal(chapterFourKillCounts(state, 'refugee-camp', 'frost-wolf', false), false);
  kill('refugee-camp', 4, { monster: 'frost-wolf' });
  assert.equal(refugeeStep(state), 10);
  assert.ok(chapterFourNpcs(state, 'refugee-camp').some(n => n.id === 'deserter-a'));
  const morning = talk('deserter-a');
  assert.deepEqual(talkStepScenes(morning, state, 'refugee-camp').map(s => s.kind), ['morning'], '이튿날 아침으로 넘어간다');
  assert.equal(campNight(state), false);
  assert.equal(shadeFor(state, 'refugee-camp', false), undefined);
  talk('bram');
  assert.deepEqual(chapterFourSpots(state, 'refugee-camp').map(s => s.id), ['story-practice-barricade']);
  inspect('practice-barricade', 'refugee-camp');
  assert.deepEqual(chapterFourSpots(state, 'refugee-camp').map(s => s.id), ['story-camp-rockfall']);
  inspect('camp-rockfall', 'refugee-camp');
  assert.equal(campRestOpen(state), false);
  const end = talk('bram');
  assert.equal(end.completed?.id, 'refugee-column');
  assert.equal(chapterFourMainOneDone(end.state), true);
  assert.equal(campRestOpen(end.state), true, '행렬의 뒤를 마친 뒤로 야영지 모닥불에서 쉬어 갈 수 있다');
  assert.equal(end.next?.id, 'station-informant', '행렬의 뒤를 마치면 4장 메인 2 「역참의 정보상」을 받는다');
});

test('곰을 쓰러뜨리면 중간 보상이 있고, 보상에 물약·최대 체력·승급 재료는 없다', () => {
  const rewards = MAIN.steps.filter(s => s.reward);
  assert.equal(rewards.length, 1);
  assert.equal(rewards[0].encounter, 'frost-mane');
  const all = [...rewards.map(s => s.reward), MAIN];
  for (const r of all) {
    assert.equal(r.rewardFlask, undefined);
    assert.ok(!(r.items ?? r.rewardItems ?? []).some(i => ['iron-shard', 'bronze-ingot', 'tanned-leather', 'resonance-ore'].includes(i.id)));
  }
});

test('3장 함수들이 4장 맵에서는 4장 사람과 살펴보는 자리를 내준다', () => {
  const state = atStep(0);
  assert.deepEqual(chapterThreeNpcs(state, 'frost-ridge-road').map(n => n.id), ['pio']);
  assert.deepEqual(chapterThreeSpots(state, 'frost-ridge-road').map(s => s.id), ['story-cart-tracks']);
  assert.equal(chapterFourNpcs(state, 'pond-village'), undefined, '다른 맵은 3장 배치를 그대로 쓴다');
  for (const id of Object.keys(CHAPTER_FOUR_INSPECTIONS)) assert.ok(CHAPTER_FOUR_SPOT_LABELS[id], id);
});

test('4장 사람·살펴보는 자리·늑대·달아나는 길은 모두 걸을 수 있는 곳이고 출구 안이 아니다', () => {
  for (let step = 0; step <= 15; step++) {
    const state = step === 15 ? { ...chapterThreeDone, 'refugee-column': { status: 'done', count: 1, step: 14 } } : atStep(step);
    for (const map of ['frost-ridge-road', 'refugee-camp']) {
      const people = chapterFourNpcs(state, map);
      for (const npc of people) {
        assert.ok(open(map)(talkSpot(npc).x, talkSpot(npc).y), `단계 ${step} ${map} ${npc.id} 말 거는 자리`);
      }
      // 이번 단계에 말을 걸어야 하는 사람의 말 거는 자리는 다른 사람과 떨어져 있다
      const wanted = MAIN.steps[step]?.event === 'talk' ? people.find(n => n.id === MAIN.steps[step].npc) : undefined;
      for (const other of wanted ? people : []) {
        if (other !== wanted) assert.ok(Math.hypot(talkSpot(other).x - talkSpot(wanted).x, talkSpot(other).y - talkSpot(wanted).y) > 200, `단계 ${step} ${wanted.id}-${other.id}`);
      }
      for (const spot of chapterFourSpots(state, map)) assert.ok(open(map)(spot.x, spot.y), `단계 ${step} ${spot.id}`);
      for (const spawn of chapterFourSpawns(state, map)) assert.ok(open(map)(spawn.x, spawn.y), `단계 ${step} ${spawn.id}`);
    }
  }
  for (const p of PIO_RUN_PATH) assert.ok(walkable(MAPS['frost-ridge-road'], p.x, p.y), '피오가 달아나는 길');
  const rest = REST_POINTS['refugee-camp'];
  assert.equal(rest.map, 'refugee-camp');
  assert.ok(open('refugee-camp')(rest.at.x, rest.at.y), '야영지 모닥불 쉼터');
  assert.ok(Math.hypot(rest.at.x - CAMP_FIRE.x, rest.at.y - CAMP_FIRE.y) < 250);
  assert.ok(open('refugee-camp')(PRACTICE_BARRICADE.x - 420, PRACTICE_BARRICADE.y + 160), '아침에 서는 자리');
  assert.ok(open('refugee-camp')(CAMP_FIRE.x + 120, CAMP_FIRE.y - 200), '밤에 서는 자리');
});

test('결투와 곰의 결계는 출구·장애물에 걸리지 않는 트인 땅이다 (곰의 결계에는 식량 수레만 든다)', () => {
  assert.equal(arenaOpenness(DUEL_ARENA.x, DUEL_ARENA.y, open('frost-ridge-road'), DUEL_ARENA.rx, DUEL_ARENA.ry), 1, '결투');
  // 곰이 노리는 식량 수레는 결계 안에 든다: 수레 자리만 빼면 트인 땅이다.
  const ridge = open('frost-ridge-road');
  const nearCart = (x, y) => ((x - FOOD_CART_FOOTPRINT.x) / (FOOD_CART_FOOTPRINT.rx + 40)) ** 2 + ((y - FOOD_CART_FOOTPRINT.y) / (FOOD_CART_FOOTPRINT.ry + 40)) ** 2 <= 1;
  assert.equal(arenaOpenness(BEAR_ARENA.x, BEAR_ARENA.y, (x, y) => nearCart(x, y) || ridge(x, y), BEAR_ARENA.rx, BEAR_ARENA.ry), 1, '곰');
  assert.ok(insideArena(BEAR_ARENA, FOOD_CART.x, FOOD_CART.y), '식량 수레가 결계 안에 든다');
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const x = FOOD_CART_FOOTPRINT.x + dx * FOOD_CART_FOOTPRINT.rx, y = FOOD_CART_FOOTPRINT.y + dy * FOOD_CART_FOOTPRINT.ry;
    assert.ok(insideArena(BEAR_ARENA, x, y), `수레 끝 ${dx},${dy}`);
  }
  assert.ok(insideArena(BEAR_ARENA, BEAR_RISE.x, BEAR_RISE.y) && ridge(BEAR_RISE.x, BEAR_RISE.y), '곰이 솟아오르는 자리');
  // 수레 돌진: 솟아오른 자리에서 수레까지 곧게 달릴 수 있다.
  assert.ok(cartFar(BEAR_RISE, FOOD_CART));
});

test('4장 사람의 평소 대사는 그 사람이 말한다', () => {
  const names = Object.fromEntries(CHAPTER_FOUR_CAST.map(n => [n.id, n.name]));
  for (const step of [0, 3, 6, 9, 10, 12]) {
    for (const npc of CHAPTER_FOUR_CAST) {
      for (const line of chapterFourDialogue(npc.id, atStep(step)) ?? []) assert.equal(line.speaker, names[npc.id], `${npc.id} ${step}`);
    }
  }
  assert.equal(chapterFourDialogue('pio', {}), undefined, '퀘스트를 받기 전에는 말이 없다');
});

test('차지 패링은 브람에게 배운 뒤(단계 12부터, 마친 뒤도)만 쓸 수 있다', async () => {
  const { chargeParryLearned, CHARGE_PARRY_STEP } = await import('../src/story/chapterFour.ts');
  assert.equal(chargeParryLearned({}), false, '4장 전에는 못 쓴다');
  assert.equal(chargeParryLearned({ 'refugee-column': { status: 'active', count: 0, step: CHARGE_PARRY_STEP - 1 } }), false, '브람과 이야기하기 전');
  assert.equal(chargeParryLearned({ 'refugee-column': { status: 'active', count: 0, step: CHARGE_PARRY_STEP } }), true);
  assert.equal(chargeParryLearned({ 'refugee-column': { status: 'done', count: 0 } }), true);
});

test('야영지의 시간 순서가 맞다: 바위 더미는 밤새 무너져 아침(단계 11)부터 있고, 밤에는 피오가 잠들어 있다', () => {
  for (const step of [7, 8, 9, 10]) assert.equal(rockfallStands(atStep(step)), false, `단계 ${step}: 아직 무너지지 않았다`);
  for (const step of [11, 12, 13]) assert.equal(rockfallStands(atStep(step)), true, `단계 ${step}: 길이 막혔다`);
  assert.equal(rockfallStands(atStep(14)), false);
  assert.equal(rockfallStands({ ...chapterThreeDone, 'refugee-column': { status: 'done', count: 0 } }), false);
  for (const step of [8, 9, 10]) assert.ok(!chapterFourNpcs(atStep(step), 'refugee-camp').some(n => n.id === 'pio'), `단계 ${step}: 피오는 잠들어 있다`);
  assert.ok(chapterFourNpcs(atStep(7), 'refugee-camp').some(n => n.id === 'pio'));
  assert.ok(chapterFourNpcs(atStep(11), 'refugee-camp').some(n => n.id === 'pio'));
});

test('브람은 앞을, 시온은 행렬의 뒤를 맡는다 (야영지에 닿은 뒤 평소 대사가 약속과 같다)', () => {
  const done = { ...chapterThreeDone, 'refugee-column': { status: 'done', count: 0 } };
  for (const state of [atStep(7), done]) {
    const text = chapterFourDialogue('bram', state).map(l => l.text).join(' ');
    assert.match(text, /앞은 내가 본다/);
    assert.match(text, /뒤/);
  }
  assert.ok(!(MAIN.remindersByStep?.bram ?? []).some(r => r.steps[0] <= 6 && r.steps[1] >= 6), '곰과 싸우는 동안 브람은 서 있지 않아 재촉할 수 없다');
});

test('탈영병은 곡식을 훔쳤지만 끓이기도 전에 늑대에 몰렸고, 빵을 받기 전에는 빵 인사를 하지 않는다', () => {
  const desert = MAIN.steps[10].lines.map(l => l.text).join(' ');
  assert.match(desert, /끓이기도 전에/);
  for (const id of ['deserter-a', 'deserter-b', 'deserter-c']) {
    assert.ok(!chapterFourDialogue(id, atStep(10)).some(l => l.text.includes('빵')), id);
  }
});

test('바위 더미는 시온 혼자 깨지 않는다: 받침돌을 깨고 행렬 사람들이 지렛대로 굴린다', () => {
  const rockfall = CHAPTER_FOUR_INSPECTIONS['story-camp-rockfall'].map(l => l.text).join(' ');
  assert.match(rockfall, /받침돌/);
  assert.match(rockfall, /지렛대/);
  const duelEnd = MAIN.steps[2].lines.map(l => l.text).join(' ');
  assert.match(duelEnd, /왜 혼자 뒤집혀/, '피오의 수레가 왜 혼자 뒤집혔는지 묻고');
});

test('고갯길 식량 수레와 야영지 수레·출구는 행렬 이동에 맞춰 열리고 비워진다', async () => {
  const { campOccupied, campOpen, foodCartStands } = await import('../src/story/chapterFour.ts');
  assert.equal(campOpen(atStep(6)), false, '곰을 쓰러뜨리기 전에는 야영지로 미리 못 간다');
  assert.equal(campOpen(atStep(7)), true);
  assert.equal(foodCartStands(atStep(6)), true);
  assert.equal(foodCartStands(atStep(7)), true);
  assert.equal(foodCartStands(atStep(8)), false, '야영지에 닿은 뒤에는 고갯길 식량 수레가 빠진다');
  assert.equal(campOccupied(atStep(6)), false);
  assert.equal(campOccupied(atStep(7)), true);
  const moved = { ...chapterThreeDone, 'refugee-column': { status: 'done', count: 1, step: 14 }, 'station-informant': { status: 'active', step: 1, count: 0 } };
  assert.equal(campOccupied(moved), false, '역참으로 떠난 뒤에는 야영지 수레와 모닥불이 빠진다');
});
