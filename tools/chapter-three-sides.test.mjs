import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTS, continueMainQuest, recordEvent, stepRewardsBetween, talkTo } from '../src/story/quests.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import {
  ARIN_GLIDERS, ARIN_MAGPIES, KAYA_AT_NORTH, KAYA_TO_BACKWOOD, SPRING_WAVES, arinPot, arinStep, backwoodOpen, backwoodRestart,
  kayaInBackwood, kayaPondSpot, nextSpringWave, outletOpen, sideKillCounts, sideSpawns, sideSpots, snareStep, snareTraps, springHoldoutActive,
} from '../src/story/chapterThreeSides.ts';
import { chapterThreeNpcs, chapterThreeSpawns, chapterThreeSpots, kayaFightsAlong } from '../src/story/chapterThree.ts';
import { BACKWOOD_ENTRY, BACKWOOD_TRAIL, SPRING_ARENA, SPRING_OUTLETS } from '../src/world/pondBackwood.ts';
import { ARIN_POT, WILLOW_WELL } from '../src/world/willowVillage.ts';
import { FURROW_CREEPERS, POND_FROM_BACKWOOD, SNARE_SPOTS } from '../src/world/pondVillage.ts';
import { QUEST_JOURNAL } from '../src/story/questJournal.ts';

const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const afterMainTwo = continueMainQuest(doneUpTo('river-end-promise'));
const afterMainThree = continueMainQuest(doneUpTo('undying-garden'));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });
const ARIN = QUESTS.find(q => q.id === 'arin-flowerpot');
const SNARE = QUESTS.find(q => q.id === 'kaya-snares');

/** 퀘스트를 따라가는 작은 놀이판: 단계 보상도 함께 모은다. */
function walker(state) {
  const earned = [];
  const apply = next => { earned.push(...stepRewardsBetween(state, next)); state = next; };
  return {
    get state() { return state; },
    earned,
    talk(npc) { const r = talkTo(npc, state); assert.ok(r, `${npc}에게 할 말이 있다`); apply(r.state); return r; },
    inspect(spot, map) { const r = recordEvent(state, { type: 'inspect', spot, map }); assert.ok(r.updates.length > 0, `${spot}이 단계를 넘긴다`); apply(r.state); },
    kill(monster, map, n = 1, encounter) { for (let i = 0; i < n; i++) apply(recordEvent(state, { type: 'kill', map, monster, encounter }).state); },
  };
}

test('두 서브는 4개의 작은 단락으로 나뉘고, 중간 보상과 끝 보상이 하나씩 있다', () => {
  for (const quest of [ARIN, SNARE]) {
    assert.ok(quest && !quest.main, `${quest?.id}는 서브`);
    assert.equal(quest.sections.length, 4);
    assert.equal(quest.sections.reduce((n, s) => n + s.steps, 0), quest.steps.length, '작은 단락이 모든 단계를 나눈다');
    const mids = quest.steps.filter(s => s.reward);
    assert.equal(mids.length, 1, `${quest.id}의 중간 보상은 하나`);
    assert.ok(!quest.steps.at(-1).reward, '마지막 단계에는 중간 보상이 없다');
    assert.ok(quest.rewardXp > 0 && (quest.rewardGold ?? 0) > 0);
    const journal = QUEST_JOURNAL[quest.id];
    assert.equal(journal.log.length, quest.steps.length + 1);
    assert.equal(journal.sections.length, quest.sections.length);
  }
  // 물약·최대 체력·승급 재료는 주지 않는다
  const all = [ARIN, SNARE].flatMap(q => [q, ...q.steps.map(s => s.reward ?? {})]);
  for (const r of all) {
    assert.equal(r.rewardFlask, undefined);
    for (const { id } of [...(r.rewardItems ?? []), ...(r.items ?? [])]) assert.ok(!['iron-shard', 'bronze-ingot', 'tanned-leather', 'resonance-ore'].includes(id), id);
  }
});

test('아린의 화분은 강 끝의 약속을 마친 뒤에 받고, 처음부터 끝까지 진행할 수 있다', () => {
  const before = continueMainQuest(doneUpTo('white-flower-mark'));
  assert.notEqual(talkTo('arin', before)?.accepted?.id, 'arin-flowerpot', '메인 2 전에는 받지 않는다');
  const w = walker(afterMainTwo);
  assert.equal(w.talk('arin').accepted?.id, 'arin-flowerpot');
  assert.equal(arinStep(w.state), 0);
  w.talk('dona');
  w.talk('arin');
  assert.deepEqual(sideSpots(w.state, 'willow-field').map(s => s.id), ['story-arin-hurt-spot']);
  w.inspect('arin-hurt-spot', 'willow-field');
  // 단계 3: 꽃 둘레의 미끄럼이만 센다
  assert.equal(sideSpawns(w.state, 'willow-field').length, ARIN_GLIDERS.length);
  assert.equal(sideKillCounts(w.state, 'willow-field', 'shoal-glider', true, false), true);
  assert.equal(sideKillCounts(w.state, 'willow-field', 'shoal-glider', false, false), false);
  w.kill('shoal-glider', 'willow-field', 3);
  assert.deepEqual(sideSpawns(w.state, 'willow-field'), []);
  w.inspect('ashen-flowers', 'willow-field');
  w.talk('basque');
  w.inspect('mark-stone-flowers', 'river-road');
  assert.equal(sideSpawns(w.state, 'river-road').length, ARIN_MAGPIES.length);
  assert.equal(sideKillCounts(w.state, 'river-road', 'water-magpie', false, false), false);
  w.kill('water-magpie', 'river-road', 2);
  assert.equal(w.earned.length, 0);
  w.inspect('dig-white-flower', 'river-road');
  assert.equal(w.earned.length, 1, '흰 꽃을 캐면 중간 보상');
  assert.equal(w.earned[0].quest.id, 'arin-flowerpot');
  assert.equal(arinPot(w.state), undefined, '심기 전에는 화분이 없다');
  w.talk('arin');
  assert.equal(arinPot(w.state), 'drooping');
  w.talk('dona');
  assert.deepEqual(sideSpots(w.state, 'willow-village').map(s => s.id), ['story-willow-well']);
  w.inspect('willow-well', 'willow-village');
  const water = w.talk('arin');
  assert.ok(water.lines.some(l => /리네아/.test(l.text)), '시온이 리네아 이야기를 한다');
  assert.equal(arinStep(w.state), 13);
  assert.equal(arinPot(w.state), 'upright', '이튿날 아침 꽃이 고개를 든다');
  w.talk('arin');
  const end = w.talk('basque');
  assert.equal(end.completed?.id, 'arin-flowerpot');
  assert.equal(arinPot(w.state), 'upright');
  assert.equal(w.earned.length, 1, '중간 보상은 한 번만');
});

test('카야의 덫은 시들지 않는 정원을 마친 뒤에 받고, 처음부터 끝까지 진행할 수 있다', () => {
  assert.equal(backwoodOpen(afterMainThree), false);
  const w = walker(afterMainThree);
  assert.equal(kayaPondSpot(w.state), undefined, '받기 전에는 카야가 모닥불 곁에 있다');
  assert.equal(w.talk('kaya').accepted?.id, 'kaya-snares');
  assert.equal(backwoodOpen(w.state), true, '받은 뒤로는 북쪽 숲길로 뒷숲에 들어갈 수 있다');
  assert.equal(kayaPondSpot(w.state), undefined);
  w.talk('odel');
  assert.deepEqual(kayaPondSpot(w.state), KAYA_AT_NORTH, '덫을 놓는 동안 카야는 마을 북쪽에 있다');
  w.inspect('snare-line', 'pond-village');
  assert.equal(snareStep(w.state), 2);
  assert.equal(snareTraps(w.state, 'pond-village').length, SNARE_SPOTS.length);
  assert.ok(sideSpawns(w.state, 'pond-village').every(s => s.respawn), '덫 사냥의 덩굴이는 다시 나온다');
  // 덫에 묶인 덩굴이만 센다
  assert.equal(sideKillCounts(w.state, 'pond-village', 'pondweed-creeper', true, false), false);
  assert.equal(sideKillCounts(w.state, 'pond-village', 'pondweed-creeper', true, true), true);
  assert.equal(chapterThreeSpawns(w.state, 'pond-village').length, FURROW_CREEPERS.length);
  w.kill('pondweed-creeper', 'pond-village', 4);
  assert.equal(snareTraps(w.state, 'pond-village').length, 0);
  assert.deepEqual(sideSpawns(w.state, 'pond-village'), []);
  w.talk('kaya');
  assert.equal(kayaPondSpot(w.state), null, '카야는 뒷숲으로 앞서 간다');
  assert.equal(kayaInBackwood(w.state, 'pond-backwood'), true);
  assert.equal(kayaFightsAlong(w.state, 'pond-backwood'), true, '뒷숲에서는 카야가 함께 싸운다');
  assert.equal(kayaFightsAlong(w.state, 'pond-village'), false);
  assert.deepEqual(backwoodRestart(w.state), POND_FROM_BACKWOOD);
  w.inspect('creeper-trail', 'pond-backwood');
  w.inspect('choked-spring', 'pond-backwood');
  assert.equal(springHoldoutActive(w.state, 'pond-backwood'), true);
  assert.equal(springHoldoutActive(w.state, 'pond-village'), false);
  assert.equal(w.earned.length, 0);
  w.kill(undefined, 'pond-backwood', 1, 'spring-holdout');
  assert.equal(w.earned.length, 1, '샘터를 지켜 내면 중간 보상');
  assert.equal(springHoldoutActive(w.state, 'pond-backwood'), false);
  assert.equal(outletOpen(w.state, 'west'), false);
  w.inspect('outlet-west', 'pond-backwood');
  assert.equal(outletOpen(w.state, 'west'), true);
  assert.equal(outletOpen(w.state, 'east'), false);
  w.inspect('outlet-east', 'pond-backwood');
  assert.equal(outletOpen(w.state, 'east'), true);
  assert.equal(kayaInBackwood(w.state, 'pond-backwood'), false);
  assert.equal(kayaPondSpot(w.state), undefined, '물꼬를 트고 나면 카야는 다시 모닥불 곁에 있다');
  assert.equal(backwoodRestart(w.state), undefined);
  const end = w.talk('kaya');
  assert.equal(end.completed?.id, 'kaya-snares');
  assert.ok(end.lines.some(l => /시아/.test(l.text)), '시온이 시아를 찾는다고 말한다');
  assert.ok(backwoodOpen(w.state), '끝난 뒤에도 뒷숲은 열려 있다');
});

test('샘터 버티기는 세 무리이고, 마지막 무리에 수로지기가 하나 섞인다', () => {
  assert.equal(SPRING_WAVES.length, 3);
  assert.equal(SPRING_WAVES.flat().filter(f => f.key === 'channel-keeper').length, 1);
  assert.ok(SPRING_WAVES.at(-1).some(f => f.key === 'channel-keeper'));
  assert.equal(nextSpringWave(0, 2), undefined, '무리가 남아 있으면 다음 무리는 아직');
  assert.equal(nextSpringWave(0, 0), 1);
  assert.equal(nextSpringWave(1, 0), 2);
  assert.equal(nextSpringWave(2, 0), 'done');
  const MAP = MAPS['pond-backwood'];
  for (const f of SPRING_WAVES.flat()) {
    assert.ok(walkable(MAP, f.x, f.y), `${f.key} (${f.x}, ${f.y})`);
    const dx = (f.x - SPRING_ARENA.x) / SPRING_ARENA.rx, dy = (f.y - SPRING_ARENA.y) / SPRING_ARENA.ry;
    assert.ok(dx * dx + dy * dy < 0.85, `${f.key}는 결계 안쪽에서 나온다`);
  }
});

test('서브의 사람·살펴볼 자리·적·덫은 걸을 수 있는 곳에 있다', () => {
  const states = [];
  for (let step = 0; step < ARIN.steps.length; step++) states.push({ ...afterMainTwo, [ARIN.id]: { status: 'active', step, count: 0 } });
  for (let step = 0; step < SNARE.steps.length; step++) states.push({ ...afterMainThree, [SNARE.id]: { status: 'active', step, count: 0 } });
  const maps = ['willow-village', 'willow-field', 'river-road', 'pond-village', 'pond-backwood'];
  for (const state of states) {
    for (const map of maps) {
      const M = MAPS[map];
      for (const spot of chapterThreeSpots(state, map)) assert.ok(walkable(M, spot.x, spot.y), `${map} ${spot.id}`);
      for (const spawn of chapterThreeSpawns(state, map)) assert.ok(walkable(M, spawn.x, spawn.y), `${map} ${spawn.id}`);
      for (const trap of snareTraps(state, map)) assert.ok(walkable(M, trap.x, trap.y), `${map} 덫`);
      for (const npc of chapterThreeNpcs(state, map)) {
        const t = talkSpot(npc);
        assert.ok(walkable(M, t.x, t.y), `${map} ${npc.id} 말 거는 자리`);
        assert.ok(!findExit(M, npc.x, npc.y), `${map} ${npc.id}는 출구 밖`);
      }
    }
  }
  const BACK = MAPS['pond-backwood'];
  for (const p of [BACKWOOD_ENTRY, ...BACKWOOD_TRAIL, SPRING_OUTLETS.west, SPRING_OUTLETS.east]) assert.ok(walkable(BACK, p.x, p.y), `뒷숲 (${p.x}, ${p.y})`);
  assert.ok(!findExit(BACK, BACKWOOD_ENTRY.x, BACKWOOD_ENTRY.y), '뒷숲 들어선 자리는 출구 밖');
  const POND = MAPS['pond-village'];
  assert.ok(walkable(POND, POND_FROM_BACKWOOD.x, POND_FROM_BACKWOOD.y));
  assert.ok(!findExit(POND, POND_FROM_BACKWOOD.x, POND_FROM_BACKWOOD.y), '뒷숲에서 돌아온 자리는 출구 밖');
  for (const p of KAYA_TO_BACKWOOD) assert.ok(walkable(POND, p.x, p.y), '카야가 뒷숲으로 가는 길');
  const WILLOW = MAPS['willow-village'];
  assert.ok(walkable(WILLOW, ARIN_POT.x - 130, ARIN_POT.y + 70), '화분 앞 아침 자리');
  assert.ok(walkable(WILLOW, WILLOW_WELL.x, WILLOW_WELL.y + 70), '우물 앞');
});

test('카야가 마을 북쪽에서 기다리는 동안 다른 사람과 대화 자리가 겹치지 않는다', () => {
  for (const step of [1, 2, 3]) {
    const state = { ...afterMainThree, [SNARE.id]: { status: 'active', step, count: 0 } };
    const npcs = chapterThreeNpcs(state, 'pond-village');
    const kaya = npcs.find(n => n.id === 'kaya');
    assert.ok(kaya, `단계 ${step}에 카야가 있다`);
    for (const other of npcs) {
      if (other === kaya) continue;
      const d = Math.hypot(talkSpot(other).x - talkSpot(kaya).x, talkSpot(other).y - talkSpot(kaya).y);
      assert.ok(d > 200, `단계 ${step}: 카야와 ${other.id} (${Math.round(d)})`);
    }
    // 오델(단계 0)·카야(단계 3)도 그 단계에는 다른 사람과 떨어져 있다
  }
  const s0 = { ...afterMainThree, [SNARE.id]: { status: 'active', step: 0, count: 0 } };
  const npcs0 = chapterThreeNpcs(s0, 'pond-village');
  const odel = npcs0.find(n => n.id === 'odel');
  assert.ok(odel);
  for (const other of npcs0) {
    if (other === odel) continue;
    const d = Math.hypot(talkSpot(other).x - talkSpot(odel).x, talkSpot(other).y - talkSpot(odel).y);
    assert.ok(d > 200, `단계 0: 오델과 ${other.id} (${Math.round(d)})`);
  }
  for (const step of [4, 5, 6, 7, 8]) {
    const state = { ...afterMainThree, [SNARE.id]: { status: 'active', step, count: 0 } };
    assert.ok(!chapterThreeNpcs(state, 'pond-village').some(n => n.id === 'kaya'), `단계 ${step}에는 카야가 뒷숲에 있다`);
  }
});
