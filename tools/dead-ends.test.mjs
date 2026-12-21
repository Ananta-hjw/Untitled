import assert from 'node:assert/strict';
import test from 'node:test';
import { DEAD_ENDS, DeadEndWatch, deadEndAt } from '../src/world/deadEnds.ts';
import { MAPS, findExit, walkable } from '../src/world/maps.ts';

const centre = end => ({ x: (end.zone.left + end.zone.right) / 2, y: (end.zone.top + end.zone.bottom) / 2 });

test('막다른 길은 걸어서 닿는 곳에 있고 출구와 겹치지 않는다', () => {
  for (const end of DEAD_ENDS) {
    const map = MAPS[end.map];
    let reachable = 0;
    for (let x = end.zone.left; x <= end.zone.right; x += 20) {
      for (let y = end.zone.top; y <= end.zone.bottom; y += 20) {
        assert.equal(findExit(map, x, y), undefined, `${end.map} (${x},${y})는 출구가 아니어야 한다`);
        if (walkable(map, x, y)) reachable++;
      }
    }
    assert.ok(reachable > 10, `${end.map} ${end.text}: 밟을 수 있는 자리가 있어야 한다`);
    assert.ok(!/이오르하|균열|공허|태초/.test(end.text));
  }
});

test('영역에 새로 들어설 때 한 번만 독백을 띄운다', () => {
  const end = DEAD_ENDS.find(e => e.map === 'white-spring-fork');
  const c = centre(end);
  const watch = new DeadEndWatch('white-spring-fork');
  assert.equal(watch.step(1700, 1300), undefined);
  assert.equal(watch.step(c.x, c.y), end.text);
  assert.equal(watch.step(c.x + 5, c.y), undefined);
  assert.equal(watch.step(1700, 1300), undefined);
  assert.equal(watch.step(c.x, c.y), end.text);
  assert.equal(deadEndAt('village', c.x, c.y), undefined);
});

test('맵에 들어설 때 이미 막다른 길 안이면 나갈 때까지 띄우지 않는다', () => {
  const end = DEAD_ENDS[0];
  const c = centre(end);
  const watch = new DeadEndWatch(end.map);
  assert.equal(watch.step(c.x, c.y), undefined);
  assert.equal(watch.step(c.x, c.y), undefined);
});
