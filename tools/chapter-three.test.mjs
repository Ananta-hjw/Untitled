import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAPTER_THREE_CAST, CHAPTER_THREE_INSPECTIONS, HOUND_PACK, PILGRIM_RAIDERS, chapterThreeKillCounts, chapterThreeMainOneDone, chapterThreeNpcs, chapterThreeSpawns, chapterThreeSpots, chapterThreeStarted, whiteFlowerStep, willowInnRestOpen } from '../src/story/chapterThree.ts';
import { QUESTS, continueMainQuest, recordEvent, talkTo } from '../src/story/quests.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { REST_POINTS } from '../src/story/restPoints.ts';

// 2장 마지막 메인 "다시 뜨는 배"까지 메인 퀘스트를 모두 끝낸 저장
const doneUpTo = id => Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === id) + 1)
  .filter(q => q.main).map(q => [q.id, { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
const chapterTwoDone = continueMainQuest(doneUpTo('rising-boat'));
const talkSpot = p => ({ x: p.x + (p.talkOffsetX ?? 0), y: p.y + (p.talkOffset ?? 0) });

test('다시 뜨는 배를 끝내면 3장 메인 1 "흰 꽃 표식"이 이어진다', () => {
  assert.equal(chapterThreeStarted(doneUpTo('mist-weaver')), false);
  assert.equal(chapterThreeStarted(chapterTwoDone), true);
  assert.equal(whiteFlowerStep(chapterTwoDone), 0);
});

test('흰 꽃 표식을 처음부터 끝까지 진행할 수 있다', () => {
  let state = chapterTwoDone;
  const inspect = spot => { state = recordEvent(state, { type: 'inspect', spot, map: 'river-road' }).state; };
  const kill = (monster, map, n) => { for (let i = 0; i < n; i++) state = recordEvent(state, { type: 'kill', map, monster }).state; };
  const talk = npc => { const r = talkTo(npc, state); state = r.state; return r; };

  assert.deepEqual(chapterThreeSpots(state, 'river-road').map(s => s.id), ['story-ford-footprints']);
  inspect('ford-footprints');
  assert.deepEqual(chapterThreeSpots(state, 'river-road').map(s => s.id), ['story-white-flower-mark']);
  inspect('white-flower-mark');
  assert.equal(whiteFlowerStep(state), 2);
  // 순례자들은 미끄럼이에게 둘러싸여 있다
  assert.deepEqual(chapterThreeNpcs(state, 'river-road').map(n => n.id), ['enok', 'pilgrim-a', 'pilgrim-b']);
  assert.equal(chapterThreeSpawns(state, 'river-road').length, PILGRIM_RAIDERS.length);
  // 단계 2에는 순례자를 둘러싼 미끄럼이만 센다(강가 길에 원래 사는 미끄럼이는 세지 않는다)
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'shoal-glider', true), true);
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'shoal-glider', false), false);
  assert.equal(chapterThreeKillCounts(state, 'river-road', 'water-magpie', false), true);
  assert.equal(chapterThreeKillCounts(state, 'willow-field', 'shoal-glider', false), true);
  kill('shoal-glider', 'river-road', 3);
  kill('water-magpie', 'river-road', 3);
  assert.equal(whiteFlowerStep(state), 4);
  assert.deepEqual(chapterThreeSpawns(state, 'river-road'), [], '무리를 걷어낸 뒤로 더 나오지 않는다');
  assert.equal(willowInnRestOpen(state), false, '버들목을 알기 전에는 쉬어 갈 수 없다');
  const enok = talk('enok');
  assert.ok(enok.lines.length > 0);
  assert.deepEqual(chapterThreeNpcs(state, 'river-road'), [], '순례자들은 떠난다');
  assert.equal(willowInnRestOpen(state), true, '에녹이 버들목을 알려 준 뒤로는 버들목 여관에서 쉬어 갈 수 있다');
  assert.equal(talk('basque').lines[0]?.portrait, 'basque');
  const arin = talk('arin');
  assert.equal(arin.lines[0]?.portrait, 'arin');
  assert.equal(talk('dona').lines[0]?.portrait, 'dona');
  assert.equal(whiteFlowerStep(state), 8);
  assert.deepEqual(chapterThreeSpawns(state, 'willow-field').map(s => s.key), HOUND_PACK.map(p => p.key));
  kill('ashen-hound', 'willow-field', 1);
  assert.deepEqual(chapterThreeSpawns(state, 'willow-field'), [], '우두머리를 쓰러뜨린 뒤로 무리는 더 나오지 않는다');
  assert.ok(talk('dona').lines.some(line => line.portrait === 'dona'));
  const end = talk('willow-innkeeper');
  assert.equal(end.lines[0]?.portrait, 'willow-innkeeper');
  assert.equal(end.completed?.id, 'white-flower-mark');
  assert.ok(end.stepDone?.night, '여관에서 하룻밤을 보낸다');
  assert.equal(chapterThreeMainOneDone(end.state), true);
  assert.equal(willowInnRestOpen(end.state), true);
});

test('3장 사람·살펴볼 자리·적·쉼터는 걸을 수 있는 곳에 있다', () => {
  const placed = [
    ['river-road', 2], ['willow-village', 5], ['in-willow-station', 5], ['in-willow-inn', 10],
  ];
  let state = chapterTwoDone;
  for (const [map] of placed) {
    for (const npc of chapterThreeNpcs({ ...state, 'white-flower-mark': { status: 'active', count: 0, step: 2 } }, map) ?? []) {
      assert.ok(walkable(MAPS[map], npc.x, npc.y) || walkable(MAPS[map], talkSpot(npc).x, talkSpot(npc).y), `${map} ${npc.id}`);
      assert.ok(walkable(MAPS[map], talkSpot(npc).x, talkSpot(npc).y), `${map} ${npc.id} 말 거는 자리`);
      assert.ok(!findExit(MAPS[map], npc.x, npc.y), `${npc.id}는 출구에 서지 않는다`);
    }
  }
  for (const step of [0, 1]) {
    for (const spot of chapterThreeSpots({ 'white-flower-mark': { status: 'active', count: 0, step } }, 'river-road')) {
      assert.ok(walkable(MAPS['river-road'], spot.x, spot.y), spot.id);
      assert.ok(CHAPTER_THREE_INSPECTIONS[spot.id]?.length, `${spot.id} 대사`);
    }
  }
  for (const p of PILGRIM_RAIDERS) assert.ok(walkable(MAPS['river-road'], p.x, p.y), '미끄럼이 자리');
  for (const p of HOUND_PACK) assert.ok(walkable(MAPS['willow-field'], p.x, p.y), `${p.key} 자리`);
  const rest = REST_POINTS['willow-inn'];
  assert.ok(walkable(MAPS[rest.map], rest.at.x, rest.at.y), '버들목 여관 쉼터');
});

test('3장 사람은 모두 퀘스트 추적기에 이름이 있다', () => {
  for (const id of ['enok', 'basque', 'arin', 'dona', 'willow-innkeeper']) {
    assert.ok(CHAPTER_THREE_CAST.some(n => n.id === id), id);
  }
});
