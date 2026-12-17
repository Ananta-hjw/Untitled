import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GARDENER, creepersToSpawn, gardenerPhase, healAmount, insideDrop, insidePillar, nextGardenSkill, pillarCenter, rainDrops, retreatDone,
} from '../src/combat/undyingGardener.ts';
import { GARDEN_ARENA, GARDENER_RISE, POND } from '../src/world/pondVillage.ts';
import { GARDEN_CREEPER_POINTS } from '../src/story/chapterThree.ts';
import { MAPS, walkable } from '../src/world/maps.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';

const base = { phase: 1, distance: 300, now: 10000, readyAt: 0, healUsed: true, hpRatio: 0.8, downpourUntil: 0, downpourReadyAt: 0 };

test('체력이 절반 이하면 2페이즈', () => {
  assert.equal(gardenerPhase(1000, 1000), 1);
  assert.equal(gardenerPhase(501, 1000), 1);
  assert.equal(gardenerPhase(500, 1000), 2);
});

test('회복 시도는 첫 상처 때 한 번, 쉬는 시간과 상관없이 먼저 한다', () => {
  assert.equal(nextGardenSkill({ ...base, healUsed: false, hpRatio: 0.95, readyAt: 99999 }), undefined, '아직 상처가 얕다');
  assert.equal(nextGardenSkill({ ...base, healUsed: false, hpRatio: 0.9, readyAt: 99999 }), 'heal');
  assert.equal(nextGardenSkill({ ...base, healUsed: true, hpRatio: 0.5, readyAt: 99999 }), undefined, '두 번은 하지 않는다');
});

test('1페이즈는 물방울 비만, 쉬는 시간에는 채찍으로 붙는다', () => {
  assert.equal(nextGardenSkill({ ...base, readyAt: base.now + 1 }), undefined);
  assert.equal(nextGardenSkill(base), 'rain');
  assert.equal(nextGardenSkill({ ...base, distance: 100, last: 'rain' }), 'rain', '1페이즈에는 물기둥이 없다');
});

test('2페이즈: 비 장막을 먼저 깔고, 가까우면 물기둥과 물방울 비를 번갈아, 멀면 물방울 비', () => {
  const two = { ...base, phase: 2 };
  assert.equal(nextGardenSkill(two), 'downpour');
  const veiled = { ...two, downpourUntil: base.now + 5000, downpourReadyAt: base.now + 15000 };
  assert.equal(nextGardenSkill(veiled), 'pillar', '비가 오는 동안 다시 깔지 않는다');
  assert.equal(nextGardenSkill({ ...veiled, last: 'pillar' }), 'rain', '물기둥을 잇달아 쓰지 않는다');
  assert.equal(nextGardenSkill({ ...veiled, distance: GARDENER.pillar.maxDistance + 1 }), 'rain');
  assert.equal(nextGardenSkill({ ...two, downpourUntil: 0, downpourReadyAt: base.now + 1 }), 'pillar', '다시 쓸 수 있을 때까지 기다린다');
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

test('물기둥: 몸에서 겨눈 쪽으로 reach만큼 앞, 범위 밖으로 구르면 피한다', () => {
  const c = pillarCenter({ x: 0, y: 0 }, { x: 1, y: 0 });
  assert.deepEqual(c, { x: GARDENER.pillar.reach, y: 0 });
  assert.ok(insidePillar(c, c.x, c.y));
  assert.ok(insidePillar(c, c.x + GARDENER.pillar.rx - 1, c.y));
  assert.ok(!insidePillar(c, c.x, c.y + GARDENER.pillar.ry + 1));
  assert.ok(GARDENER.pillar.damageScale > GARDENER.rain.damageScale, '물기둥이 더 무겁다');
});

test('물길 셋을 막았으면 회복 시도는 체력을 채우지 못한다', () => {
  assert.equal(healAmount(2000, 3), 0);
  assert.ok(healAmount(2000, 2) > 0);
  assert.ok(healAmount(2000, 0) > healAmount(2000, 1));
});

test('회복 시도 때 물러나는 걸음은 기슭에 닿거나 시간이 다 되면 끝난다', () => {
  assert.equal(retreatDone(0, 400), false);
  assert.equal(retreatDone(0, 20), true);
  assert.equal(retreatDone(GARDENER.heal.maxRetreatMs, 400), true);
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
