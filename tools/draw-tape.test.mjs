import assert from 'node:assert/strict';
import test from 'node:test';
import { DrawTape } from '../src/core/drawTape.ts';

const at = (e = 0, f = 0, a = 1) => ({ a, b: 0, c: 0, d: a, e, f });
const recorded = () => {
  const tape = new DrawTape();
  tape.unchanged([1, 2, 3]);
  tape.begin(at(10, 20), 1);
  tape.add([0, 1, 2], [0, 0, 4, 0, 4, 4], [7, 7, 7]);
  return tape;
};

test('명령이 같을 때만 바뀌지 않은 것으로 본다', () => {
  const tape = new DrawTape();
  assert.equal(tape.unchanged([1, 2]), false, '처음 보는 그림');
  assert.equal(tape.unchanged([1, 2]), true);
  assert.equal(tape.unchanged([1, 3]), false, '값 하나만 달라도 다시 그린다');
  assert.equal(tape.unchanged([1, 3, 4]), false);
  assert.equal(tape.unchanged([1, 3, 4]), true);
  assert.equal(tape.unchanged([1, 3]), false, '짧아져도 안다');
});

test('명령이 바뀌면 적어 둔 삼각형을 쓰지 않는다', () => {
  const tape = recorded();
  assert.equal(tape.fits(at(10, 20), 1), true);
  tape.unchanged([1, 2, 4]);
  assert.equal(tape.fits(at(10, 20), 1), false);
});

test('위치만 옮겨지면 다시 쓰고, 크기나 투명도가 바뀌면 다시 적는다', () => {
  const tape = recorded();
  assert.equal(tape.fits(at(-50, 3), 1), true);
  assert.equal(tape.fits(at(10, 20, 1.2), 1), false);
  assert.equal(tape.fits(at(10, 20), 0.5), false);
});

test('옮겨진 만큼 꼭짓점을 밀고, 원래 적은 것은 그대로 둔다', () => {
  const tape = recorded();
  assert.deepEqual([...tape.placed(at(13, 18))], [3, -2, 7, -2, 7, 2]);
  assert.deepEqual([...tape.placed(at(10, 20))], [0, 0, 4, 0, 4, 4]);
});

test('도형을 이어 적으면 꼭짓점 번호가 이어지고, 다시 적으면 비운다', () => {
  const tape = recorded();
  tape.add([0, 2, 1], [9, 9, 8, 8, 7, 7], [5, 5, 5]);
  assert.deepEqual(tape.indexes, [0, 1, 2, 3, 5, 4]);
  assert.deepEqual(tape.colors, [7, 7, 7, 5, 5, 5]);
  tape.begin(at(), 1);
  assert.deepEqual([tape.indexes.length, tape.placed(at()).length, tape.colors.length], [0, 0, 0]);
});
