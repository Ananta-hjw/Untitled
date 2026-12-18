import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOTUS, budBlooms, budPoints, budsToPlant, insideWhirl, lotusPhase, nextLotusSkill, rebloomHeal, rebloomRetreatDone,
} from '../src/combat/lotusMother.ts';
import { BUD_POINTS, LOTUS_ARENA, LOTUS_RISE } from '../src/world/springSource.ts';

const choice = o => ({ phase: 1, distance: 500, now: 10000, readyAt: 0, rebloomUsed: false, hpRatio: 1, budsAlive: 0, ...o });

test('체력이 절반 이하면 2페이즈', () => {
  assert.equal(lotusPhase(460, 460), 1);
  assert.equal(lotusPhase(231, 460), 1);
  assert.equal(lotusPhase(230, 460), 2);
});

test('한 번 2페이즈에 들어가면 거듭 피어나기로 체력을 되찾아도 끝까지 2페이즈', () => {
  assert.equal(lotusPhase(400, 460, 2), 2);
  assert.equal(lotusPhase(460, 460, 2), 2);
  assert.equal(lotusPhase(400, 460, 1), 1);
});

test('기술은 한 번에 하나: 쉴 차례면 아무것도 쓰지 않는다 (덩굴 채찍 연계로 붙는다)', () => {
  assert.equal(nextLotusSkill(choice({ now: 100, readyAt: 200 })), undefined);
});

test('거듭 피어나기는 체력이 절반 아래로 처음 떨어지면 쉴 차례와 상관없이 한 번만', () => {
  assert.equal(nextLotusSkill(choice({ now: 100, readyAt: 9999, hpRatio: 0.5 })), 'rebloom');
  assert.notEqual(nextLotusSkill(choice({ hpRatio: 0.3, rebloomUsed: true })), 'rebloom');
  assert.notEqual(nextLotusSkill(choice({ hpRatio: 0.51 })), 'rebloom');
});

test('가까우면 꽃잎 회오리, 자리가 남았으면 봉오리, 멀면 꽃가루 화살, 같은 기술은 잇달아 쓰지 않는다', () => {
  assert.equal(nextLotusSkill(choice({ distance: 200 })), 'whirl');
  assert.equal(nextLotusSkill(choice({ distance: 200, last: 'whirl' })), 'buds');
  assert.equal(nextLotusSkill(choice({ distance: 500 })), 'buds');
  assert.equal(nextLotusSkill(choice({ distance: 500, last: 'buds' })), 'pollen');
  assert.equal(nextLotusSkill(choice({ distance: 500, budsAlive: LOTUS.buds.max })), 'pollen');
  // 가깝지도 멀지도 않고 봉오리가 꽉 찼으면, 회오리 다음에는 화살
  assert.equal(nextLotusSkill(choice({ distance: 200, last: 'whirl', budsAlive: LOTUS.buds.max })), 'pollen');
  for (const last of ['buds', 'pollen', 'whirl']) {
    for (const distance of [100, 300, 600]) {
      for (const budsAlive of [0, LOTUS.buds.max]) {
        assert.notEqual(nextLotusSkill(choice({ last, distance, budsAlive })), last, `${last} ${distance} ${budsAlive}`);
      }
    }
  }
});

test('봉오리는 페이즈마다 정한 수를 최대 수 안에서 심는다', () => {
  assert.equal(budsToPlant(1, 0), LOTUS.buds.count[0]);
  assert.equal(budsToPlant(2, 0), LOTUS.buds.count[1]);
  assert.equal(budsToPlant(2, LOTUS.buds.max - 1), 1);
  assert.equal(budsToPlant(1, LOTUS.buds.max), 0);
});

test('봉오리 자리는 이미 있는 자리를 빼고 돌아가며 고르고, 모자라면 있는 만큼만', () => {
  const pts = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 400, y: 0 }];
  assert.deepEqual(budPoints(pts, [], 2, 1), [{ x: 200, y: 0 }, { x: 400, y: 0 }]);
  assert.deepEqual(budPoints(pts, [{ x: 10, y: 10 }], 5), [{ x: 200, y: 0 }, { x: 400, y: 0 }]);
  assert.deepEqual(budPoints(pts, pts, 2), []);
});

test('봉오리는 bloomMs가 지나야 핀다', () => {
  assert.equal(budBlooms(1000, 1000 + LOTUS.buds.bloomMs - 1), false);
  assert.equal(budBlooms(1000, 1000 + LOTUS.buds.bloomMs), true);
});

test('거듭 피어나기는 살아 있는 봉오리만큼 되찾고, 다 베어 두면 하나도 되찾지 못한다', () => {
  assert.equal(rebloomHeal(1000, 0), 0);
  assert.equal(rebloomHeal(1000, 3), Math.round(1000 * LOTUS.rebloom.perBud * 3));
  assert.ok(rebloomHeal(1000, LOTUS.buds.max) < 1000 / 2, '봉오리를 다 남겨도 절반 넘게 되찾지는 못한다');
});

test('꽃잎 회오리는 바닥 타원(세로가 짧다) 안에만 닿는다', () => {
  const c = { x: 0, y: 0 };
  assert.ok(insideWhirl(c, LOTUS.whirl.rx - 1, 0));
  assert.ok(!insideWhirl(c, 0, LOTUS.whirl.rx - 1));
  assert.ok(insideWhirl(c, 0, LOTUS.whirl.ry - 1));
  assert.ok(LOTUS.whirl.maxDistance > LOTUS.whirl.rx, '닿는 거리보다 조금 멀리서도 쓴다');
});

test('거듭 피어나기의 물러나기는 연못 가운데에 닿거나 시간이 다 되면 끝난다', () => {
  assert.equal(rebloomRetreatDone(0, 500), false);
  assert.equal(rebloomRetreatDone(0, 20), true);
  assert.equal(rebloomRetreatDone(LOTUS.rebloom.maxRetreatMs, 500), true);
});

test('일어서는 자리와 봉오리 자리는 결계 안이다', () => {
  for (const p of [LOTUS_RISE, ...BUD_POINTS]) {
    const nx = (p.x - LOTUS_ARENA.x) / LOTUS_ARENA.rx, ny = (p.y - LOTUS_ARENA.y) / LOTUS_ARENA.ry;
    assert.ok(nx * nx + ny * ny < 1, `${p.x},${p.y}`);
  }
  assert.ok(BUD_POINTS.length >= LOTUS.buds.max, '최대 수만큼 자리가 있다');
});
