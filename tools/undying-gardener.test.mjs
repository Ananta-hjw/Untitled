import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GARDENER, caughtRising, chooseRipples, creepersToSpawn, draggedDistance, gardenerPhase, insideDrop, insideSpout, nextGardenSkill, rainDrops,
} from '../src/combat/undyingGardener.ts';
import { GARDEN_ARENA, GARDEN_POOLS, GARDENER_RISE, POND } from '../src/world/pondVillage.ts';
import { GARDEN_CREEPER_POINTS } from '../src/story/chapterThree.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';

const base = { phase: 1, distance: 400, now: 10000, readyAt: 0, healUsed: true, hpRatio: 0.8, downpourReadyAt: 0, pools: true };
const flat = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('체력이 절반 이하면 2페이즈', () => {
  assert.equal(gardenerPhase(1000, 1000), 1);
  assert.equal(gardenerPhase(501, 1000), 1);
  assert.equal(gardenerPhase(500, 1000), 2);
});

test('회복 시도는 첫 상처 때 한 번만 한다', () => {
  assert.notEqual(nextGardenSkill({ ...base, healUsed: false, hpRatio: 0.95 }), 'heal', '아직 상처가 얕다');
  assert.equal(nextGardenSkill({ ...base, healUsed: false, hpRatio: 0.9 }), 'heal');
  assert.notEqual(nextGardenSkill({ ...base, hpRatio: 0.5 }), 'heal', '두 번은 하지 않는다');
});

test('공격 한 번 → 숨기를 되풀이한다. 채찍은 멀리서만, 코앞에서는 물방울 비', () => {
  assert.equal(nextGardenSkill({ ...base, readyAt: base.now + 1 }), undefined, '쉬는 시간');
  assert.equal(nextGardenSkill(base), 'whip');
  assert.equal(nextGardenSkill({ ...base, distance: GARDENER.whip.minDistance - 1 }), 'rain');
  assert.equal(nextGardenSkill({ ...base, distance: GARDENER.whip.reach + 1 }), 'rain');
  for (const last of ['whip', 'rain']) assert.equal(nextGardenSkill({ ...base, last }), 'melt');
  assert.equal(nextGardenSkill({ ...base, last: 'melt' }), 'whip', '솟은 뒤에는 공격한다');
  assert.equal(nextGardenSkill({ ...base, last: 'whip', pools: false }), 'whip', '녹아들 물이 없으면 숨지 않는다');
});

test('2페이즈에는 비 장막을 먼저 깔고, 다시 쓸 수 있을 때까지는 같은 되풀이', () => {
  const two = { ...base, phase: 2 };
  assert.equal(nextGardenSkill(two), 'downpour');
  assert.equal(nextGardenSkill({ ...two, downpourReadyAt: base.now + 1 }), 'whip');
  assert.ok(GARDENER.downpour.cooldownMs > GARDENER.downpour.durationMs, '비는 그쳤다가 다시 온다');
});

test('숨기: 꽃잎이 뜬 진짜 하나는 늘 지금 자리가 아니고, 결계 안 어디에 서 있든 화면에 보인다', () => {
  const seen = { x: 640, y: 320 };
  let checked = 0;
  for (let x = GARDEN_ARENA.x - GARDEN_ARENA.rx; x <= GARDEN_ARENA.x + GARDEN_ARENA.rx; x += 80) {
    for (let y = GARDEN_ARENA.y - GARDEN_ARENA.ry; y <= GARDEN_ARENA.y + GARDEN_ARENA.ry; y += 60) {
      if (!insideArena(GARDEN_ARENA, x, y)) continue;
      const hero = { x, y };
      for (const from of GARDEN_POOLS) {
        const { real, decoys } = chooseRipples(GARDEN_POOLS, from, hero, 1, () => 0.6);
        checked++;
        assert.ok(flat(real, from) > 1, '다른 물에서 솟는다');
        assert.ok(Math.abs(real.x - x) <= seen.x && Math.abs(real.y - y) <= seen.y, `${x},${y}에서 ${real.x},${real.y}가 보인다`);
        assert.ok(!decoys.includes(real));
      }
    }
  }
  assert.ok(checked > 300);
});

test('숨기: 가짜는 서로 다른 물이고 2페이즈에 늘어난다', () => {
  for (const phase of [1, 2]) {
    const { decoys } = chooseRipples(GARDEN_POOLS, GARDENER_RISE, { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y }, phase, () => 0.3);
    assert.equal(decoys.length, GARDENER.melt.decoys[phase - 1]);
    assert.equal(new Set(decoys).size, decoys.length);
  }
});

test('숨기: 일렁이는 동안 화면 안의 물가까지 달려가면 솟는 순간을 잡는다. 진짜 물 곁에 선 사람은 가짜 물기둥에 맞지 않는다', () => {
  const far = Math.hypot(GARDENER.melt.view.x, GARDENER.melt.view.y) - GARDENER.melt.catchRange;
  assert.ok(far / 260 * 1000 <= GARDENER.melt.rippleMs[1], '가장 먼 물까지도 달려갈 시간이 있다');
  for (const real of GARDEN_POOLS) {
    assert.equal(caughtRising(real, { x: real.x + GARDENER.melt.catchRange, y: real.y }), true);
    assert.equal(caughtRising(real, { x: real.x + GARDENER.melt.catchRange + 1, y: real.y }), false);
    for (const other of GARDEN_POOLS) if (other !== real) assert.equal(insideSpout(other, real.x, real.y), false);
  }
});

test('고인 물은 모두 결계 안, 걸어서 닿는 땅에 있다', () => {
  for (const p of GARDEN_POOLS) {
    assert.ok(insideArena(GARDEN_ARENA, p.x, p.y), `${p.x},${p.y} 결계 안`);
    assert.ok(walkable(MAPS['pond-village'], p.x, p.y), `${p.x},${p.y} 걸을 수 있다`);
  }
});

test('물 밖으로 끌려 나온 거리는 프레임 수와 상관없이 같다', () => {
  assert.equal(draggedDistance(0), 0);
  assert.equal(draggedDistance(99999), GARDENER.dragged.distance);
  assert.ok(draggedDistance(100) > GARDENER.dragged.distance / 3, '처음에 확 끌린다');
});

test('물방울 비: 첫 방울은 주인공 발밑, 나머지는 둘레에 떨어진다', () => {
  const hero = { x: 1000, y: 800 };
  const drops = rainDrops(hero, () => 0.5);
  assert.equal(drops.length, GARDENER.rain.drops);
  assert.deepEqual(drops[0], hero);
  assert.ok(insideDrop(drops[0], hero.x, hero.y));
  for (const d of drops.slice(1)) {
    const r = Math.hypot(d.x - hero.x, (d.y - hero.y) / 0.55);
    assert.ok(r <= GARDENER.rain.spread + 1, '둘레 spread 안');
    assert.ok(!insideDrop(d, hero.x, hero.y), '둘레의 방울은 발밑과 겹치지 않는다');
  }
  assert.ok(!insideDrop(drops[0], hero.x + GARDENER.rain.rx + 1, hero.y), '원 밖으로 빠지면 맞지 않는다');
  assert.ok(GARDENER.rain.staggerMs >= 140 && GARDENER.rain.staggerMs <= 260, '도미노 연쇄 낙하 간격이 리듬감 있게 읽힌다');
});

test('물풀 덩굴이는 결계 안에 maxCreepers까지만 함께 있다', () => {
  assert.equal(creepersToSpawn(2, 0), 2);
  assert.equal(creepersToSpawn(2, 2), 1);
  assert.equal(creepersToSpawn(2, GARDENER.maxCreepers), 0);
  assert.equal(creepersToSpawn(GARDENER.heal.creepers + GARDENER.phaseTwoCreepers, 0), GARDENER.maxCreepers);
});

test('정원지기가 솟아오르는 자리와 덩굴이가 기어 올라오는 자리는 결계 안, 걸을 수 있는 연못 기슭이다', () => {
  const pond = MAPS['pond-village'];
  assert.ok(insideArena(GARDEN_ARENA, GARDENER_RISE.x, GARDENER_RISE.y));
  assert.ok(walkable(pond, GARDENER_RISE.x, GARDENER_RISE.y));
  for (const p of GARDEN_CREEPER_POINTS) {
    assert.ok(insideArena(GARDEN_ARENA, p.x, p.y), `${p.x},${p.y} 결계 안`);
    assert.ok(walkable(pond, p.x, p.y), `${p.x},${p.y} 걸을 수 있다`);
    assert.ok(p.y > POND.y, '연못 남쪽 기슭');
  }
  // 결계 가운데는 열린 땅이다(연못과 사당이 가운데를 막지 않는다).
  assert.ok(walkable(pond, GARDEN_ARENA.x, GARDEN_ARENA.y));
});

test('정원지기는 정예이고 수로지기·덩굴이보다 단단하다', () => {
  const g = MONSTERS['undying-gardener'];
  assert.equal(g.rank, 'elite');
  assert.ok(g.hp > MONSTERS['channel-keeper'].hp && g.hp > MONSTERS['pondweed-creeper'].hp);
  assert.equal(g.name, GARDENER.name);
});
