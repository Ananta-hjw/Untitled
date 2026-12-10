import assert from 'node:assert/strict';
import test from 'node:test';
import { APPROACH_RADIUS, bossEntry, withinApproach } from '../src/combat/encounterFlow.ts';

test('보스 자리에 460px 안으로 다가가면 다가온 것으로 본다', () => {
  assert.equal(APPROACH_RADIUS, 460);
  assert.equal(withinApproach({ x: 0, y: 0 }, { x: 460, y: 0 }), true);
  assert.equal(withinApproach({ x: 0, y: 0 }, { x: 461, y: 0 }), false);
  assert.equal(withinApproach({ x: 0, y: 0 }, { x: 300, y: 0 }, 200), false);
});

test('밖에서 들어와 장면을 만드는 중이고 보스가 멀면 다가오기를 기다린다', () => {
  assert.equal(bossEntry({ announce: false, awaiting: false, arrived: true, distance: 900 }), 'await');
  assert.equal(bossEntry({ announce: false, awaiting: false, arrived: true, distance: 400 }), 'warn');
  // 같은 맵에서 장면을 다시 만들 때(밖에서 들어오지 않았을 때)는 곧바로 경고한다.
  assert.equal(bossEntry({ announce: false, awaiting: false, arrived: false, distance: 900 }), 'warn');
});

test('기다리는 중에 장면을 다시 만들면 그대로 두고, 퀘스트가 움직이면 경고한다', () => {
  assert.equal(bossEntry({ announce: false, awaiting: true, arrived: true, distance: 100 }), 'hold');
  assert.equal(bossEntry({ announce: true, awaiting: true, arrived: true, distance: 900 }), 'warn');
  assert.equal(bossEntry({ announce: true, awaiting: false, arrived: true, distance: 900 }), 'warn');
});
