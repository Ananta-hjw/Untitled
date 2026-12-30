import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaintCourier } from '../src/core/paintCourier.ts';

/** 손으로 끝내 주는 일꾼들: 맡은 차례와, 돌려줄 그림 */
function crew(count) {
  const asked = [], back = new Map(), closed = [];
  const lane = key => { asked.push(key); return new Promise((resolve, reject) => back.set(key, { resolve, reject })); };
  const picture = key => ({ key, close: () => closed.push(key) });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return {
    asked, closed, courier: new PaintCourier(Array.from({ length: count }, () => lane)),
    paint: async key => { back.get(key).resolve(picture(key)); await settle(); },
    fail: async key => { back.get(key).resolve(undefined); await settle(); },
    crash: async key => { back.get(key).reject(new Error('멈춤')); await settle(); },
  };
}

test('배경 칠하기: 일꾼마다 한 장씩, 먼저 쓸 것부터 맡기고 끝나면 다음 것을 맡긴다', async () => {
  const { courier, asked, paint } = crew(2);
  courier.plan(['walk', 'run', 'guard', 'dodge']);
  assert.deepEqual([asked, courier.waiting], [['walk', 'run'], 4]);
  await paint('run');
  assert.deepEqual(asked, ['walk', 'run', 'guard']);
  assert.equal(courier.take().key, 'run', '먼저 온 것부터 가져간다');
  assert.deepEqual([courier.take(), courier.waiting], [undefined, 3]);
});

test('배경 칠하기: 옷을 갈아입으면 예전 옷은 버리고, 이미 맡긴 것도 돌아오면 버린다', async () => {
  const { courier, asked, closed, paint } = crew(2);
  courier.plan(['wood-walk', 'wood-run', 'wood-guard']);
  await paint('wood-walk');
  courier.plan(['wood-guard', 'bronze-walk']);
  assert.deepEqual(closed, ['wood-walk']);
  await paint('wood-run');
  assert.deepEqual([closed, asked], [['wood-walk', 'wood-run'], ['wood-walk', 'wood-run', 'wood-guard', 'bronze-walk']]);
  await paint('wood-guard');
  assert.equal(courier.take('wood-guard').item.key, 'wood-guard');
});

test('배경 칠하기: 지금 필요해 화면 쪽이 직접 칠한 그림은 나중에 돌아와도 버린다', async () => {
  const { courier, closed, paint } = crew(1);
  courier.plan(['walk', 'run']);
  assert.equal(courier.take('walk'), undefined, '아직 안 왔다');
  assert.equal(courier.waiting, 1);
  await paint('walk');
  assert.deepEqual([closed, courier.take()], [['walk'], undefined]);
});

test('배경 칠하기: 일꾼이 못 칠했거나 멈춘 것은 화면 쪽이 칠하도록 내주고, 나머지는 이어서 맡긴다', async () => {
  const { courier, asked, fail, crash } = crew(1);
  courier.plan(['walk', 'run', 'guard']);
  await fail('walk');
  await crash('run');
  assert.deepEqual([asked, courier.takeLost(), courier.takeLost(), courier.waiting], [['walk', 'run', 'guard'], ['walk', 'run'], [], 1]);
});
