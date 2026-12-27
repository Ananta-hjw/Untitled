import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaintQueue } from '../src/core/paintQueue.ts';

/** 조각마다 ms가 걸리는 그림들과 그 시계 */
function studio(pieces, ms = 2) {
  let now = 0;
  const done = [], painted = {};
  const make = key => {
    painted[key] ??= 0;
    return { step: () => { now += ms; painted[key]++; if (painted[key] < pieces[key]) return false; done.push(key); return true; } };
  };
  return { queue: new PaintQueue(() => now), make, done, painted };
}

test('나눠 칠하기: 한 프레임에는 정해진 시간만큼만 칠하고, 차례대로 모두 끝낸다', () => {
  const { queue, make, done, painted } = studio({ run: 5, guard: 2 });
  queue.plan(['run', 'guard'], make);
  queue.work(4);
  assert.deepEqual(painted, { run: 2, guard: 0 });
  queue.work(4);
  queue.work(4);
  assert.deepEqual([done, painted.guard], [['run'], 0], '한 장이 끝난 프레임에는 다음 장을 시작하지 않는다');
  queue.work(4);
  assert.deepEqual([done, queue.waiting], [['run', 'guard'], 0]);
  queue.work(4);
  assert.deepEqual(done, ['run', 'guard']);
});

test('나눠 칠하기: 시간이 모자라도 한 조각은 칠하고, 지금 필요한 장은 칠하던 데서 이어 바로 끝낸다', () => {
  const { queue, make, done, painted } = studio({ run: 3, guard: 4 }, 9);
  queue.plan(['run', 'guard'], make);
  queue.work(4);
  assert.equal(painted.run, 1);
  queue.finish('run', make);
  assert.deepEqual([painted.run, done, queue.waiting], [3, ['run'], 1]);
  queue.finish('walk', () => ({ step: () => done.push('walk') > 0 }));
  assert.deepEqual([done, queue.waiting], [['run', 'walk'], 1], '계획에 없던 장도 바로 칠한다');
});

test('나눠 칠하기: 옷을 갈아입으면 예전 옷은 그만 칠하고, 다시 입으면 이어서 칠한다', () => {
  const { queue, make, done, painted } = studio({ wood: 3, bronze: 1 });
  queue.plan(['wood'], make);
  queue.work(2);
  queue.plan(['bronze'], make);
  queue.work(2);
  assert.deepEqual([done, painted.wood], [['bronze'], 1]);
  queue.plan(['wood'], make);
  queue.work(2);
  queue.work(2);
  assert.deepEqual([done, painted.wood], [['bronze', 'wood'], 3]);
});
