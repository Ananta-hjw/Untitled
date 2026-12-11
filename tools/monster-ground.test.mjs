import test from 'node:test';
import assert from 'node:assert/strict';
import { DODGE } from '../src/config.ts';
import { MONSTER_GROUND, MonsterGround } from '../src/combat/monsterGround.ts';
import { HeroDodge } from '../src/scenes/game/hero/HeroDodge.ts';

test('달팽이는 움직인 곳에만 물길을 남기며 재배치 위치를 이어 그리지 않는다', () => {
  const ground = new MonsterGround();
  const snail = {};
  const { spacing, lifeMs, dodgeScale } = MONSTER_GROUND.snailTrail;
  ground.sampleSnail(snail, 0, 0, 0);
  ground.sampleSnail(snail, spacing - 1, 0, 100);
  assert.equal(ground.active('snailTrail', 100).length, 0);
  ground.sampleSnail(snail, spacing, 0, 200);
  ground.sampleSnail(snail, 500, 0, 300);
  assert.equal(ground.active('snailTrail', 300).length, 1);
  assert.equal(ground.dodgeScale(0, 0, 300), dodgeScale);
  assert.equal(ground.speedScale(0, 0, 300), 1);
  assert.equal(ground.dodgeScale(0, 0, 200 + lifeMs), 1);
});

test('중력 지대는 범위 안의 이동만 늦추고 만료되면 풀린다', () => {
  const ground = new MonsterGround();
  const { rx, lifeMs, speedScale } = MONSTER_GROUND.heavyGround;
  ground.addHeavyGround(0, 0, 100);
  ground.addHeavyGround(0, 0, 100);
  assert.equal(ground.speedScale(rx, 0, 100), speedScale);
  assert.equal(ground.speedScale(rx + 1, 0, 100), 1);
  assert.equal(ground.dodgeScale(0, 0, 100), 1);
  assert.equal(ground.speedScale(0, 0, 100 + lifeMs), 1);
});

test('물길 위에서 시작한 회피는 거리만 짧고 다음 회피에는 배율이 남지 않는다', () => {
  const dodge = new HeroDodge();
  const origin = { x: 0, y: 0 }, right = { x: 1, y: 0 };
  const { dodgeScale } = MONSTER_GROUND.snailTrail;
  assert.equal(dodge.start(0, origin, right, 900, dodgeScale), DODGE.durationMs + DODGE.graceMs);
  assert.equal(dodge.readyAt, 900);
  assert.equal(dodge.step(DODGE.durationMs).dx, DODGE.distance * dodgeScale);
  dodge.start(1000, origin, right, 900);
  assert.equal(dodge.step(1000 + DODGE.durationMs).dx, DODGE.distance);
});
