import assert from 'node:assert/strict';
import test from 'node:test';
import { PaintTurns } from '../src/core/paintTurns.ts';

/** 부른 순서를 적는 걸음. paints가 true면 글자를 새로 그린 걸음 */
const step = (log, name, paints = true) => () => { log.push(name); return paints; };

test('한 프레임에 글자 하나만 새로 그리고, 그릴 것이 없던 걸음은 이어서 한다', () => {
  const log = [], turns = new PaintTurns();
  turns.put('배너', step(log, '제목'), step(log, '아랫줄'), step(log, '명판', false));
  turns.put('체력', step(log, '체력', false));
  turns.put('연격', step(log, '연격'));
  turns.work();
  assert.deepEqual(log, ['제목']);
  turns.work();
  assert.deepEqual(log, ['제목', '아랫줄']);
  turns.work();
  assert.deepEqual(log, ['제목', '아랫줄', '명판', '체력', '연격']);
  assert.equal(turns.has('배너'), false);
  turns.work();
  assert.equal(log.length, 5);
});

test('같은 이름은 차례를 지킨 채 새 것으로 바뀌고, 거둔 것은 하지 않는다', () => {
  const log = [], turns = new PaintTurns();
  turns.put('체력', step(log, '체력 90'));
  turns.put('연격', step(log, '연격'));
  turns.put('체력', step(log, '체력 80'));
  turns.work();
  assert.deepEqual(log, ['체력 80'], '계속 바뀌어도 뒤로 밀리지 않는다');
  turns.drop('연격');
  turns.work();
  assert.deepEqual(log, ['체력 80']);
});

test('숨기기 전에는 모두 하고, 걸음 안에서 다시 넣은 것도 빠지지 않는다', () => {
  const log = [], turns = new PaintTurns();
  let again = true;
  turns.put('가', () => { log.push('가'); if (again) { again = false; turns.put('가', step(log, '가2')); } return true; });
  turns.put('나', step(log, '나'));
  turns.flush();
  assert.deepEqual([...log].sort(), ['가', '가2', '나']);
  turns.put('다', step(log, '다'));
  turns.clear();
  turns.flush();
  assert.equal(log.includes('다'), false);
});
