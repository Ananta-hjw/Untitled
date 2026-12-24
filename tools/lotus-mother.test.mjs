import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOTUS, angleBetween, budPoints, flatPolar, harvestHeal, insideVine, nextLotusSkill, openRing, ringAt, ringPasses,
} from '../src/combat/lotusMother.ts';
import { insideArena } from '../src/combat/bossArena.ts';
import { BUD_POINTS, LOTUS_ARENA, LOTUS_RISE, SPRING_SOURCE } from '../src/world/springSource.ts';
import { mapObstacles, walkable } from '../src/world/maps.ts';

const choice = o => ({ now: 10000, readyAt: 0, distance: 400, planted: true, ripe: false, ...o });
const at = (angle, r) => ({ x: LOTUS_RISE.x + Math.cos(angle) * r, y: LOTUS_RISE.y + Math.sin(angle) * r * LOTUS.squash });

test('기술은 한 번에 하나: 쉴 차례면 쓰지 않고, 봉오리가 없으면 먼저 맺고, 여물면 거둔다', () => {
  assert.equal(nextLotusSkill(choice({ now: 100, readyAt: 200, planted: false })), undefined);
  assert.equal(nextLotusSkill(choice({ planted: false, ripe: true, last: 'vine' })), 'buds');
  assert.equal(nextLotusSkill(choice({ ripe: true })), 'harvest');
});

test('공격은 덩굴 → 고리 → 꽃가루 차례로 돌고, 코앞에서는 꽃가루 대신 덩굴을 친다', () => {
  const seen = [];
  for (let i = 0, last = 'buds'; i < 6; i++) seen.push(last = nextLotusSkill(choice({ last })));
  assert.deepEqual(seen, ['vine', 'ring', 'pollen', 'vine', 'ring', 'pollen']);
  assert.equal(nextLotusSkill(choice({ last: 'ring', distance: LOTUS.pollen.minDistance - 1 })), 'vine');
});

test('봉오리는 둘레에 고르게 흩어져 맺히고, 번갈아 시작 자리를 바꾼다', () => {
  for (const count of LOTUS.buds.count) for (let start = 0; start < BUD_POINTS.length; start++) {
    const points = budPoints(BUD_POINTS, count, start);
    assert.equal(points.length, count);
    points.forEach((p, i) => points.slice(i + 1).forEach(q => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 250, '뭉치지 않는다')));
  }
  assert.equal(budPoints(BUD_POINTS.slice(0, 2), 4).length, 2);
});

test('봉오리와 어미의 자리는 결계 안의 걸을 수 있는 땅이고, 봉오리는 몸에 가리지 않게 떨어져 있다', () => {
  const obstacles = mapObstacles(SPRING_SOURCE);
  for (const p of [LOTUS_RISE, ...BUD_POINTS]) {
    assert.ok(insideArena(LOTUS_ARENA, p.x, p.y), `${p.x},${p.y}`);
    assert.ok(walkable(SPRING_SOURCE, p.x, p.y, obstacles), `${p.x},${p.y}`);
  }
  for (const p of BUD_POINTS) assert.ok(flatPolar(LOTUS_RISE, p.x, p.y).r > 300);
});

test('덩굴은 겨눈 쪽 부채꼴에만 닿고, 몸에 붙어 있으면 어느 쪽이든 맞는다', () => {
  const { reach, halfAngle } = LOTUS.vine;
  for (const aim of [0, 1, Math.PI, -2.5]) {
    const hit = (turn, r) => { const p = at(aim + turn, r); return insideVine(LOTUS_RISE, aim, p.x, p.y); };
    assert.ok(hit(0, reach - 5));
    assert.ok(hit(halfAngle - 0.02, 400));
    assert.ok(!hit(halfAngle + 0.05, 400));
    assert.ok(!hit(0, reach + 5));
    assert.ok(hit(Math.PI, 40));
  }
});

test('꽃잎 고리: 틈은 상대가 선 쪽에서 비켜 열리고, 2페이즈에는 마주 오는 쪽으로 돈다', () => {
  for (const [r1, side] of [[0, -1], [0.9, 1]]) {
    const rands = [r1, 0.5];
    const ring = openRing(LOTUS_RISE, 0.3, 2, () => rands.shift());
    const away = ring.gap - 0.3;
    assert.equal(Math.sign(away), side);
    assert.ok(Math.abs(away) >= LOTUS.ring.offset[0] && Math.abs(away) <= LOTUS.ring.offset[1]);
    assert.equal(Math.sign(ring.spin), -side);
  }
  const still = openRing(LOTUS_RISE, 0.3, 1, () => 0.5);
  assert.equal(still.spin === 0, true);
  assert.equal(ringAt(still, 2000).gap, still.gap);
});

test('꽃잎 고리: 몸에 닿는 순간 틈 안이면 빠지고 아니면 쓸린다. 닿기 전에는 아무 일도 없다', () => {
  const ring = { center: LOTUS_RISE, gap: 1, spin: 0 };
  const reach = r => r / LOTUS.ring.speed * 1000;
  const inGap = at(1.2, 330), out = at(2.2, 330);
  assert.equal(ringPasses(ring, reach(320), out.x, out.y), undefined);
  assert.equal(ringPasses(ring, reach(331), out.x, out.y), 'hit');
  assert.equal(ringPasses(ring, reach(331), inGap.x, inGap.y), 'gap');
  const turning = { ...ring, spin: LOTUS.ring.spin };
  assert.equal(ringPasses(turning, reach(331), inGap.x, inGap.y), 'gap');
  const behind = at(1 - LOTUS.ring.gap + 0.05, 660);
  assert.equal(ringPasses(ring, reach(661), behind.x, behind.y), 'gap');
  assert.equal(ringPasses(turning, reach(661), behind.x, behind.y), 'hit', '틈이 돌아가 버렸다');
});

test('꽃잎 고리의 틈까지는 걸어서 닿을 수 있다 (구르지 않아도 피할 길이 있다)', () => {
  const speed = 300;
  for (const phase of [1, 2]) for (const start of [180, 320, 520]) for (const r of [[0, 0.99], [0.9, 0.99]]) {
    const rands = [...r];
    const ring = openRing(LOTUS_RISE, 0.4, phase, () => rands.shift());
    const hero = at(0.4, start);
    let result;
    for (let t = 0; !result; t += 16) {
      const elapsed = t - LOTUS.ring.telegraphMs;
      const { gap } = ringAt(ring, elapsed);
      const { r: radius, angle } = flatPolar(LOTUS_RISE, hero.x, hero.y);
      if (angleBetween(angle, gap) > 0.08) {
        const goal = at(angle + Math.sign(Math.sin(gap - angle)) * 0.12, radius);
        const d = Math.hypot(goal.x - hero.x, goal.y - hero.y);
        hero.x += (goal.x - hero.x) / d * speed * 0.016; hero.y += (goal.y - hero.y) / d * speed * 0.016;
      }
      if (elapsed >= 0) result = ringPasses(ring, elapsed, hero.x, hero.y);
    }
    assert.equal(result, 'gap', `${phase} ${start} ${r}`);
  }
});

test('거두기는 남은 봉오리만큼 되찾고, 싸움 전체에서 되찾는 몫에는 끝이 있다', () => {
  assert.equal(harvestHeal(1000, 0), 0);
  assert.equal(harvestHeal(1000, 3), 1000 * LOTUS.harvest.perBud * 3);
  assert.ok(LOTUS.harvest.perBud * LOTUS.buds.count[1] * LOTUS.harvest.times <= 0.5);
});
