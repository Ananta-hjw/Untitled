import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterNpcs } from '../src/story/chapterOne.ts';
import {
  CHAPTER_EIGHT_INSPECTIONS, CHAPTER_EIGHT_SPOT_LABELS, EYE_STONE_SPOT, HUB_GUARDS, LANTERN_STONE_SPOT, LAST_LANTERN_SPOT, ORWEN_SLEEPS_LINE, ORWEN_WAKES_LINE,
  chapterEightDone, sanctumOpen, sanctumRestart, socketDoorOpen, wardenKneels, weightRoomSolved, fireRoomSolved,
} from '../src/story/chapterEight.ts';
import { chapterThreeKillCounts, chapterThreeSpawns } from '../src/story/chapterThree.ts';
import { chapterTwoSpots } from '../src/story/chapterTwo.ts';
import { DOOR_SOCKETS, FourSockets, RUNE_STONES, socketLines } from '../src/story/fourSockets.ts';
import { FIRE_ROOM, FireRoom, GENTLE_WIND, SANCTUM_WIND, sheltered } from '../src/story/fireRoom.ts';
import { PUZZLE_HINT, PuzzleHint } from '../src/story/puzzleHint.ts';
import { QUESTS, recordEvent, talkTo } from '../src/story/quests.ts';
import { storyRestart } from '../src/story/restPoints.ts';
import { completionScenes, talkStepScenes } from '../src/story/talkScenes.ts';
import { WEIGHT_ROOM, WeightRoom, inGaze } from '../src/story/weightRoom.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import {
  DEEP_DOOR, EYE_NICHE, LANTERN_NICHE, NORTH_SANCTUM, ORWEN_SEAT, SANCTUM_ENTRY, SOCKET_DOOR_FOOTPRINT, VERNEL_IN_LANTERNS, WARDEN_ARENA, WARDEN_KNEEL, nicheGate,
} from '../src/world/northSanctum.ts';

const mains = QUESTS.filter(q => q.main);
const doneOf = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
const MAINS = ['sleeping-sanctum', 'thousand-years', 'one-lantern'].map(id => QUESTS.find(q => q.id === id));
const [SLEEPING, THOUSAND, LANTERN] = MAINS;
/** 앞의 메인을 마치고 이 메인의 step 단계인 상태 */
const at = (quest, step, count = 0) => ({
  ...Object.fromEntries(mains.slice(0, mains.indexOf(quest)).map(q => [q.id, doneOf(q)])), [quest.id]: { status: 'active', count, step },
});
const DONE = Object.fromEntries(mains.slice(0, mains.indexOf(LANTERN) + 1).map(q => [q.id, doneOf(q)]));

/** 막고 있는 것까지 넣은 성소에서 (x, y)에 설 수 있는지 */
const openWith = extra => {
  const map = { ...MAPS[NORTH_SANCTUM], obstacles: [...MAPS[NORTH_SANCTUM].obstacles, ...extra] };
  return (x, y) => walkable(map, x, y);
};
function reach(open, from = SANCTUM_ENTRY, step = 20) {
  const seen = new Set(), queue = [[from.x, from.y]], points = [];
  while (queue.length) {
    const [x, y] = queue.pop(), key = `${x},${y}`;
    if (seen.has(key) || !open(x, y)) continue;
    seen.add(key); points.push({ x, y });
    queue.push([x + step, y], [x - step, y], [x, y + step], [x, y - step]);
  }
  return (p, room = 60) => points.some(q => Math.hypot(q.x - p.x, q.y - p.y) < room);
}
const fireObstacles = [...FIRE_ROOM.pillars.map(p => ({ ...p, ...FIRE_ROOM.pillarSize })), ...FIRE_ROOM.lamps.map(p => ({ x: p.x, y: p.y - 6, rx: 34, ry: 14 }))];

test('8장 메인 셋은 「안쪽의 소리」 뒤에 차례로 이어지고, 승급·물약은 주지 않는다', () => {
  assert.deepEqual(MAINS.map(q => q.requires), ['inner-sound', 'sleeping-sanctum', 'thousand-years']);
  for (const q of MAINS) {
    assert.ok(q.main);
    assert.equal(q.sections.reduce((n, s) => n + s.steps, 0), q.steps.length, q.id);
    for (const key of ['rewardFlask', 'rewardPromote', 'rewardEnhance', 'rewardSkill']) assert.equal(q[key], undefined, `${q.id} ${key}`);
  }
  // 무기 2단계는 서브 「두 번째 벼림」에서만 열린다.
  const forging = QUESTS.find(q => q.id === 'second-forging');
  assert.deepEqual(forging.rewardPromote, [{ slot: 'weapon', targetRank: 2 }]);
  assert.equal(forging.requires, 'new-forging');
});

test('처음부터 끝까지 진행하면 8장이 끝나고, 살펴볼 자리마다 이름과 글이 있다', () => {
  let state = at(SLEEPING, 0);
  for (const quest of MAINS) {
    assert.equal(state[quest.id]?.status, 'active', quest.id);
    for (const [i, step] of quest.steps.entries()) {
      if (step.event === 'talk') { const result = talkTo(step.npc, state); assert.ok(result, `${quest.id} ${i}`); state = result.state; continue; }
      if (step.event === 'inspect' && step.spot !== 'four-sockets') {
        assert.ok(CHAPTER_EIGHT_INSPECTIONS[`story-${step.spot}`]?.length, step.spot);
        const live = [EYE_STONE_SPOT, LANTERN_STONE_SPOT, LAST_LANTERN_SPOT].some(s => s.id === `story-${step.spot}`);
        assert.equal(chapterTwoSpots(state, step.map).some(s => s.id === `story-${step.spot}`), !live, step.spot);
        if (!live) assert.ok(CHAPTER_EIGHT_SPOT_LABELS[`story-${step.spot}`], step.spot);
      }
      for (let n = 0; n < step.need; n++) {
        state = recordEvent(state, step.event === 'inspect' ? { type: 'inspect', spot: step.spot, map: step.map }
          : { type: 'kill', map: step.map, monster: step.monster, encounter: step.encounter }).state;
      }
    }
    assert.equal(state[quest.id].status, 'done', quest.id);
  }
  assert.ok(chapterEightDone(state));
});

test('8장 어디에도 아직 밝히지 않은 이름이 나오지 않는다', () => {
  const text = JSON.stringify([MAINS, QUESTS.find(q => q.id === 'second-forging'), CHAPTER_EIGHT_INSPECTIONS, DOOR_SOCKETS]);
  for (const word of ['이오르하', '균열', '공허', '태초', '눈물', '허무']) assert.ok(!text.includes(word), word);
});

test('오르웬은 도막말만 하고, 그림이 눈을 뜨고 감는 줄이 이야기와 맞는다', () => {
  const lines = CHAPTER_EIGHT_INSPECTIONS['story-old-knight'];
  const spoken = lines.map((l, i) => l.portrait === 'orwen' ? i : -1).filter(i => i >= 0);
  assert.ok(ORWEN_WAKES_LINE <= spoken[0], '말하기 전에 눈을 뜬다');
  assert.ok(ORWEN_SLEEPS_LINE > spoken.at(-1) && ORWEN_SLEEPS_LINE < lines.length, '마지막 말 뒤에 잠든다');
  assert.ok(spoken.length > 0 && spoken.every(i => lines[i].text.length < 60));
});

test('무게의 방: 상자는 기둥을 돌아 발판에 닿고, 밀 때마다 시온이 설 자리가 있다', () => {
  const { box, cell, boxPlate } = WEIGHT_ROOM, key = p => `${p.x},${p.y}`;
  const moves = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const seen = new Map([[key(box), []]]), queue = [{ ...box }];
  while (queue.length) {
    const from = queue.shift(), path = seen.get(key(from));
    if (from.x === boxPlate.x && from.y === boxPlate.y) break;
    for (const [dx, dy] of moves) {
      const room = new WeightRoom();
      Object.assign(room.box, from);
      const stand = { x: from.x - dx * 72, y: from.y - dy * 50 };
      if (!openWith([...room.obstacles, nicheGate(EYE_NICHE)])(stand.x, stand.y)) continue;
      if (['stuck', 'fixed'].includes(room.push(stand)) || seen.has(key(room.box))) continue;
      seen.set(key(room.box), [...path, [dx, dy]]);
      queue.push({ ...room.box });
    }
  }
  const path = seen.get(key(boxPlate));
  assert.ok(path, '풀 수 있다');
  assert.ok(path.length >= 5 && path.length <= 10, `${path.length}번`);
  assert.ok(new Set(path.map(String)).size >= 2, '한쪽으로만 밀어서는 풀리지 않는다');
});

/** 상자를 이미 올려 석상이 깨어난 방 */
const awakeRoom = () => { const room = new WeightRoom(); Object.assign(room.box, WEIGHT_ROOM.boxPlate); return room; };

test('무게의 방: 석상은 바라보면 멈추고 등을 돌리면 다가온다. 잡히면 제자리로 돌아간다', () => {
  const room = awakeRoom(), hero = { x: 900, y: 2070 };
  const toward = { x: -1, y: 0 }, away = { x: 1, y: 0 };
  assert.ok(inGaze({ x: 700, y: 2070 }, toward, room.statue));
  room.step(500, { x: 700, y: 2070 }, toward);
  assert.deepEqual(room.statue, WEIGHT_ROOM.statueHome, '바라보는 동안은 그대로');
  room.step(100, hero, away);
  assert.ok(room.walking && room.statue.x > WEIGHT_ROOM.statueHome.x);
  let event;
  for (let i = 0; i < 600 && event !== 'caught'; i++) event = room.step(16, hero, away);
  assert.equal(event, 'caught');
  assert.deepEqual(room.statue, WEIGHT_ROOM.statueHome);
  // 방 밖에서는 움직이지 않는다.
  room.step(5000, undefined, away);
  assert.deepEqual(room.statue, WEIGHT_ROOM.statueHome);
});

test('무게의 방: 발판 너머에 등을 돌리고 서 있다가, 밟을 때 돌아보면 풀린다', () => {
  for (const stepMs of [16, 33]) {
    const room = awakeRoom(), hero = { x: 1000, y: 2480 }, { statuePlate, plateSize } = WEIGHT_ROOM;
    assert.ok(openWith(room.obstacles)(hero.x, hero.y), '설 수 있는 자리');
    let event;
    for (let i = 0; i < 1500 && !event; i++) {
      const on = Math.hypot((room.statue.x - statuePlate.x) / plateSize.rx, (room.statue.y - statuePlate.y) / plateSize.ry) < 0.7;
      event = room.step(stepMs, hero, on ? { x: -1, y: 0 } : { x: 1, y: 0 });
    }
    assert.equal(event, 'statue-seated', `${stepMs}ms`);
    assert.ok(room.solved);
    assert.equal(room.reset(), false, '푼 방은 되돌리지 않는다');
  }
});

test('불의 방: 바람을 맞으면 꺼지고 기둥 뒤에서는 꺼지지 않는다', () => {
  const blow = hero => {
    const room = new FireRoom(); room.take();
    for (let t = 0; t < 5000; t += 20) if (room.step(20, hero) === 'blown-out') return true;
    return false;
  };
  assert.ok(blow({ x: 2800, y: 2380 }), '훤한 자리');
  for (const p of FIRE_ROOM.pillars) {
    const behind = { x: p.x - 70, y: p.y };
    assert.ok(sheltered(behind) && openWith([...fireObstacles, nicheGate(LANTERN_NICHE)])(behind.x, behind.y));
    assert.equal(blow(behind), false);
  }
});

test('불의 방: 잔잔한 사이에 기둥에서 기둥으로 옮기며 석등 셋을 켤 수 있다', () => {
  // 시온의 걸음(초당 260px 안팎)으로 바람이 자는 동안 다음 가려진 자리까지 간다.
  const speed = 240, calm = (SANCTUM_WIND.calmMs + SANCTUM_WIND.risingMs) / 1000 * speed;
  const nodes = [...FIRE_ROOM.pillars.map(p => ({ x: p.x - 70, y: p.y }))];
  const from = { x: FIRE_ROOM.brazier.x + 40, y: FIRE_ROOM.brazier.y + 30 };
  for (const lamp of FIRE_ROOM.lamps) {
    const seen = new Set(), queue = [from];
    let ok = false;
    while (queue.length && !ok) {
      const p = queue.shift();
      ok = Math.hypot(p.x - lamp.x, p.y - lamp.y) + 60 < calm;
      for (const n of nodes) if (!seen.has(n) && Math.hypot(p.x - n.x, p.y - n.y) * 1.15 < calm) { seen.add(n); queue.push(n); }
    }
    assert.ok(ok, `${lamp.x}`);
  }
  const room = new FireRoom();
  assert.equal(room.light(0), false, '불이 없으면 켜지 못한다');
  room.take();
  assert.ok(room.light(0) && !room.light(0) && room.light(1) && room.light(2) && room.solved);
  assert.ok(GENTLE_WIND.blowOutMs > SANCTUM_WIND.blowOutMs, '리네아의 등불을 옮길 때는 바람이 약하다');
});

test('네 홈의 문: 그림에 맞는 돌만 들어가고, 셋을 맞춘 뒤 손을 대야 열린다', () => {
  const door = new FourSockets(), hand = DOOR_SOCKETS.findIndex(s => !s.answer);
  assert.equal(door.touch(hand), 'cold');
  assert.equal(door.place(hand, 'eye'), 'rolls');
  assert.equal(door.place(0, 'eye'), 'rolls');
  assert.equal(socketLines(0, 'rolls', door).length, 2, '두 번 틀리면 귀띔한다');
  assert.equal(new Set(DOOR_SOCKETS.map(s => s.answer).filter(Boolean)).size, RUNE_STONES.length);
  DOOR_SOCKETS.forEach((s, i) => { if (s.answer) assert.equal(door.place(i, s.answer), 'fits'); });
  assert.deepEqual(door.hand, []);
  assert.equal(door.touch(0), 'cold');
  assert.equal(door.touch(hand), 'opens');
});

test('귀띔은 두 번 틀리거나 오래 머물 때 한 번씩 나온다', () => {
  const hint = new PuzzleHint();
  assert.equal(hint.due(1000), false);
  hint.miss(); hint.miss();
  assert.equal(hint.due(16), true);
  assert.equal(hint.due(16), false);
  assert.equal(hint.due(PUZZLE_HINT.idleMs), true);
});

test('단계마다 가야 할 자리에 걸어서 닿고, 닫힌 문 너머로는 못 간다', () => {
  assert.ok(!sanctumOpen(at(QUESTS.find(q => q.id === 'inner-sound'), 0)) && sanctumOpen(at(SLEEPING, 0)) && sanctumOpen(DONE));
  for (const quest of MAINS) for (const [step, objective] of quest.steps.entries()) {
    if (objective.map !== NORTH_SANCTUM) continue;
    const state = at(quest, step);
    const closed = [...(weightRoomSolved(state) ? [] : [nicheGate(EYE_NICHE)]), ...(fireRoomSolved(state) ? [] : [nicheGate(LANTERN_NICHE)]),
      ...(socketDoorOpen(state) ? [] : [SOCKET_DOOR_FOOTPRINT]), ...(wardenKneels(state) ? [{ x: WARDEN_KNEEL.x, y: WARDEN_KNEEL.y - 6, rx: 92, ry: 34 }] : [])];
    const near = reach(openWith(closed));
    for (const spot of chapterTwoSpots(state, NORTH_SANCTUM)) assert.ok(near(spot, spot.radius ?? 100), `${quest.id} ${step} ${spot.id}`);
    assert.equal(near(VERNEL_IN_LANTERNS), socketDoorOpen(state), `${quest.id} ${step}`);
    assert.equal(near(EYE_STONE_SPOT, 80), weightRoomSolved(state));
    assert.equal(near(LANTERN_STONE_SPOT, 80), fireRoomSolved(state));
    if (socketDoorOpen(state)) for (const p of [DEEP_DOOR, ORWEN_SEAT, WARDEN_ARENA]) assert.ok(near(p, 90));
    const restart = sanctumRestart(state);
    if (restart) assert.ok(near(restart, 30), '다시 일어나는 자리');
  }
});

test('베르넬은 문이 열린 뒤 등불의 방으로 오고, 마지막에는 바깥 모닥불 앞에 있다', () => {
  const where = state => Object.keys(MAPS).filter(map => chapterNpcs(MAPS[map].npcs, state, map).some(n => n.id === 'vernel'));
  for (const quest of MAINS) quest.steps.forEach((objective, step) => {
    const maps = where(at(quest, step));
    assert.equal(maps.length, 1, `${quest.id} ${step}: ${maps}`);
    if (objective.npc === 'vernel') assert.equal(maps[0], objective.map, `${quest.id} ${step}`);
  });
  assert.deepEqual(where(DONE), ['north-ruins-outer']);
});

test('가운데 방에서 깨어나는 돌만 세고, 성소에서 쓰러지면 성소에서 다시 일어난다', () => {
  const state = at(SLEEPING, 4);
  const spawns = chapterThreeSpawns(state, NORTH_SANCTUM);
  assert.equal(spawns.length, SLEEPING.steps[4].need);
  assert.equal(spawns.length, HUB_GUARDS.length);
  assert.ok(chapterThreeKillCounts(state, NORTH_SANCTUM, spawns[0].key, true) && !chapterThreeKillCounts(state, NORTH_SANCTUM, spawns[0].key, false));
  assert.equal(chapterThreeSpawns(at(SLEEPING, 3), NORTH_SANCTUM).length, 0, '퍼즐을 푸는 동안에는 적이 없다');
  assert.equal(storyRestart(at(THOUSAND, 1))?.map, NORTH_SANCTUM);
  assert.equal(storyRestart(at(LANTERN, 0)), undefined);
  assert.equal(storyRestart(at(SLEEPING, 0))?.map, undefined, '들어가 보기 전에는 마을에서 쓰러져도 성소로 가지 않는다');
});

test('리네아와 이야기한 밤이 지나 아침이 되고, 마지막 이야기로 8장이 끝난다', () => {
  const night = talkTo('linea', at(LANTERN, 1));
  assert.equal(night.state['one-lantern'].step, 2);
  assert.ok(talkStepScenes(night, night.state, 'in-linea').some(s => s.map === 'in-home'), '이튿날 아침 집');
  assert.match(JSON.stringify(completionScenes(LANTERN)), /8장 끝/);
});
