import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { DIALOGUES } from '../src/story/dialogues.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';
import { BUILDINGS, PLAYER_SPAWN } from '../src/world/villageLayout.ts';
import {
  NPCS, NPC_ROAM_HOP, NPC_STEP_RATIO, capWalkStep, direction8, direction8Smooth, pickRoamTarget, roamsFreely, STRESS_STEPS, walkPose, nextStressCount, pickWanderTarget, stressNpcs, wanderPauseMs,
} from '../src/world/npcs.ts';

const village = MAPS.village;
const characters = new URL('../src/assets/characters/', import.meta.url);

test('마을 사람은 열한 명이고, 이름과 대사·그림이 연결되어 있다', () => {
  assert.equal(NPCS.length, 11);
  assert.equal(new Set(NPCS.map((n) => n.id)).size, NPCS.length);
  // 장사하는 세 사람과 치유사 에일라는 건물 안, 시온의 가족·이웃은 마을 북쪽(집들), 나머지는 광장에 있다.
  assert.deepEqual(MAPS['village-north'].npcs.map((n) => n.id).sort(), ['herman', 'linea', 'serena', 'sia']);
  assert.deepEqual(MAPS['in-clinic'].npcs.map((n) => n.id), ['eila']);
  assert.deepEqual(village.npcs.map((n) => n.id).sort(), ['ruan', 'teon', 'vernel']);
  assert.deepEqual(MAPS['in-store'].npcs.map((n) => n.id), ['merina']);
  assert.deepEqual(MAPS['in-smithy'].npcs.map((n) => n.id), ['doran']);
  assert.deepEqual(MAPS['in-inn'].npcs.map((n) => n.id), ['rosetta']);
  assert.equal(NPCS.some((n) => n.id === 'fern'), false, '페른은 첫날 없다');
  for (const npc of NPCS) {
    const lines = DIALOGUES[npc.dialogue];
    assert.ok(lines?.length, npc.id);
    // 대화창의 이름과 그림이 그 사람의 것이다.
    const own = lines.filter((l) => l.portrait === npc.id);
    assert.ok(own.length > 0, `${npc.id} speaks`);
    for (const line of own) assert.equal(line.speaker, npc.name, npc.id);
    assert.ok(existsSync(new URL(`${npc.id}/dialogue-768.webp`, characters)), `${npc.id} portrait`);
  }
});

test('장사하는 사람은 걷지 않고, 나머지는 모두 돌아다니며, 모두 8방향 걷기 그림이 있다', () => {
  const shops = NPCS.filter((n) => n.shop).map((n) => n.id).sort();
  assert.deepEqual(shops, ['doran', 'merina', 'rosetta']);
  for (const npc of NPCS) assert.equal(npc.wander === undefined, !!npc.shop, npc.id);
  for (const { id } of NPCS) {
    const data = JSON.parse(readFileSync(new URL(`${id}/walk_frames.json`, characters)));
    for (const dir of ['down', 'down-right', 'right', 'up-right', 'up', 'up-left', 'left', 'down-left']) {
      for (const pose of [data.idlePose, ...data.walkPoses]) {
        assert.ok(data.frames.some((f) => f.name === `${dir}-${pose}`), `${id} ${dir}-${pose}`);
      }
    }
    for (const sheet of ['walk_cardinal', 'walk_diagonal']) assert.ok(existsSync(new URL(`${id}/${sheet}-60.webp`, characters)), `${id} ${sheet}`);
  }
});

test('마을 사람은 자기 맵의 걸을 수 있는 곳에 서 있고, 출구·문·시작점을 막지 않으며, 말을 걸 수 있다', () => {
  const mapOf = (npc) => MAPS[npc.inside ? `in-${npc.inside}` : npc.area ?? 'village'];
  for (const npc of NPCS) {
    const map = mapOf(npc);
    // 장사하는 사람은 카운터 뒤처럼 손님이 못 들어가는 곳에 설 수 있다. 대신 말을 거는 자리는 걸을 수 있어야 한다.
    if (!npc.shop) assert.equal(walkable(map, npc.x, npc.y), true, npc.id);
    assert.equal(findExit(map, npc.x, npc.y), undefined, npc.id);
    assert.ok(Math.hypot(npc.x - map.spawn.x, npc.y - map.spawn.y) > 110, `${npc.id} on spawn`);
    // 말을 거는 자리(카운터 앞 등)는 걸어서 설 수 있는 곳이다.
    const talkY = npc.y + (npc.talkOffset ?? 0);
    assert.equal(walkable(map, npc.x, talkY + 20), true, `${npc.id} talk spot`);
    if (!npc.inside) for (const b of BUILDINGS) assert.ok(Math.hypot(npc.x - b.door.x, npc.y - b.door.y) > 50, `${npc.id} at ${b.frame} door`);
  }
  for (let i = 0; i < NPCS.length; i++) {
    for (let j = i + 1; j < NPCS.length; j++) {
      if (NPCS[i].inside !== NPCS[j].inside) continue;
      assert.ok(Math.hypot(NPCS[i].x - NPCS[j].x, NPCS[i].y - NPCS[j].y) > 90, `${NPCS[i].id} / ${NPCS[j].id}`);
    }
  }
});

test('걸음 그림은 걸은 거리에 맞춰 넘어가고, 두 걸음에 한 주기를 돈다', () => {
  const poses = [1, 2, 3, 2], height = 140, step = NPC_STEP_RATIO * height;
  assert.equal(walkPose(0, height, poses), 1);
  assert.equal(walkPose(step / 2 - 0.1, height, poses), 1);
  assert.equal(walkPose(step / 2 + 0.1, height, poses), 2);
  assert.equal(walkPose(step + 0.1, height, poses), 3);
  assert.equal(walkPose(step * 2 + 0.1, height, poses), 1, '두 걸음이면 한 주기');
  // 같은 거리를 걸으면 키가 큰 사람이 그림을 덜 넘긴다 (보폭이 크다).
  assert.equal(walkPose(step * 0.75, height * 2, poses), 1);
});

test('돌아다닐 곳은 반지름 안의 걸을 수 있는 곳이고, 없으면 제자리로 돌아간다', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const npc of NPCS.filter((n) => n.wander)) {
    const map = MAPS[npc.area ?? 'village'];
    for (let i = 0; i < 50; i++) {
      const t = pickWanderTarget(npc, npc.wander, rand, (x, y) => walkable(map, x, y) && !findExit(map, x, y));
      assert.equal(walkable(map, t.x, t.y), true, npc.id);
      assert.ok(Math.hypot(t.x - npc.x, t.y - npc.y) <= npc.wander + 1, npc.id);
    }
  }
  assert.deepEqual(pickWanderTarget({ x: 5, y: 6 }, 100, rand, () => false), { x: 5, y: 6 });
  for (let i = 0; i < 20; i++) {
    const ms = wanderPauseMs(rand);
    assert.ok(ms >= 1500 && ms <= 4000);
  }
});

test('이동 방향을 8방향 그림 중 가장 가까운 것으로 고른다', () => {
  assert.equal(direction8(1, 0), 'right');
  assert.equal(direction8(0, 1), 'down');
  assert.equal(direction8(-1, 0), 'left');
  assert.equal(direction8(0, -1), 'up');
  assert.equal(direction8(1, 1), 'down-right');
  assert.equal(direction8(-1, -1), 'up-left');
  assert.equal(direction8(-1, 0.3), 'left');
  assert.equal(direction8(0, 0, 'up-right'), 'up-right');
});

test('연속 이동 방향(direction8Smooth)은 경계 각도에서 흔들리지 않고, 빠른 추종 보폭(capWalkStep)은 최대 템포로 제한한다', () => {
  // 오른쪽(0°)에서 24° 기울어져도 히스테리시스(28°) 안이라 기존 방향 유지
  assert.equal(direction8Smooth(Math.cos(24 * Math.PI / 180), Math.sin(24 * Math.PI / 180), 'right'), 'right');
  // 34° 이상 벗어나면 새 대각선으로 전환
  assert.equal(direction8Smooth(Math.cos(34 * Math.PI / 180), Math.sin(34 * Math.PI / 180), 'right'), 'down-right');
  // 보통 걷기 이동량은 그대로 통과하고, 과속 추종 이동량만 상한(10.5fps)으로 완화
  assert.equal(capWalkStep(1.2, 1 / 60, 140, 4), 1.2);
  assert.ok(capWalkStep(12, 1 / 60, 140, 4) < 12);
});

test('성능 테스트는 끔 → 50 → 100 → 200 → 끔으로 바뀌고, 사람들을 걸을 수 있는 곳에 세운다', () => {
  assert.deepEqual([...STRESS_STEPS], [0, 50, 100, 200]);
  assert.deepEqual([0, 50, 100, 200, 7].map(nextStressCount), [50, 100, 200, 0, 0]);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const canStand = (x, y) => walkable(village, x, y) && !findExit(village, x, y);
  const people = stressNpcs(100, NPCS, rand, village.bounds, canStand);
  assert.equal(people.length, 100);
  for (const p of people) {
    assert.equal(canStand(p.x, p.y), true, p.name);
    assert.ok(p.wander > 0 && !p.shop, p.name);
    assert.ok(NPCS.some((n) => n.id === p.id), p.id);
  }
  assert.equal(people[0].name, `${NPCS[0].name} 1`);
  assert.equal(new Set(people.map((p) => p.id)).size, NPCS.length, '모든 그림을 돌려 쓴다');
});

test('마을 사람은 지금 자리에서 멀리(맵 안 아무 곳)까지 돌아다니고, 순찰 병사·장사하는 사람은 그러지 않는다', () => {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const walkers = NPCS.filter(roamsFreely);
  assert.ok(walkers.length >= 6);
  assert.ok(NPCS.filter(n => n.shop).every(n => !roamsFreely(n)));
  assert.equal(roamsFreely({ id: 'guard-plaza-west', wander: 110 }), false);
  for (const npc of walkers) {
    const map = MAPS[npc.area ?? 'village'];
    // 여러 번 이어서 걸으면 처음 자리의 예전 반지름(wander)보다 훨씬 멀리 간다.
    let at = { x: npc.x, y: npc.y }, farthest = 0;
    for (let i = 0; i < 40; i++) {
      const next = pickRoamTarget(at, rand, (x, y) => walkable(map, x, y) && !findExit(map, x, y));
      if (!next) continue;
      assert.equal(walkable(map, next.x, next.y), true, npc.id);
      assert.equal(findExit(map, next.x, next.y), undefined, npc.id);
      assert.ok(Math.hypot(next.x - at.x, next.y - at.y) <= NPC_ROAM_HOP + 1);
      at = next;
      farthest = Math.max(farthest, Math.hypot(at.x - npc.x, at.y - npc.y));
    }
    if (!npc.inside) assert.ok(farthest > npc.wander * 2, `${npc.id} ${farthest.toFixed(0)}`);
  }
  assert.equal(pickRoamTarget({ x: 5, y: 6 }, rand, () => false), undefined);
});
