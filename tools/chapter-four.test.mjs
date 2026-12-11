import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CART_WOLVES, CHAPTER_FOUR_CAST, CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS, HOLLOW_WOLVES, PIO_RUN_PATH,
  campNight, campRestOpen, chapterFourDialogue, chapterFourKillCounts, chapterFourMainOneDone, chapterFourNpcs,
  chapterFourSpawns, chapterFourSpots, chapterFourStarted, frostRidgeOpen, refugeeStep,
} from '../src/story/chapterFour.ts';
import { chapterThreeNpcs, chapterThreeSpots } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';
import { shadeFor } from '../src/story/storyShade.ts';
import { talkStepScenes } from '../src/story/talkScenes.ts';
import { arenaOpenness } from '../src/combat/bossArena.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { BEAR_ARENA, DUEL_ARENA } from '../src/world/frostRidgeRoad.ts';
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
  assert.equal(end.next, undefined, '4장 메인 2는 아직 없다');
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

test('결투와 곰의 결계는 출구·장애물에 걸리지 않는 트인 땅이다', () => {
  for (const arena of [DUEL_ARENA, BEAR_ARENA]) {
    assert.equal(arenaOpenness(arena.x, arena.y, open('frost-ridge-road'), arena.rx, arena.ry), 1, `${arena.x},${arena.y}`);
  }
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
