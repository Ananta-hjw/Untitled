import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, FACINGS, MIRRORS, MIRROR_ROCKS, MirrorSignal, TOWER } from '../src/story/mirrorSignal.ts';

test('판의 물건은 서로 겹치지 않고 판 안에 있다', () => {
  const cells = [...MIRRORS, ...MIRROR_ROCKS, TOWER];
  assert.equal(new Set(cells.map(c => `${c.col},${c.row}`)).size, cells.length);
  for (const c of cells) assert.ok(c.col >= 0 && c.col < BOARD.cols && c.row >= 0 && c.row < BOARD.rows);
});

test('처음에는 곧장 가는 빛이 바위에 막혀 있다', () => {
  const { path, end } = new MirrorSignal().beam;
  assert.equal(end, 'rock');
  assert.equal(path.length, 2);
});

test('망루에 닿는 답은 거울 셋을 모두 거치는 하나뿐이다', () => {
  const signal = new MirrorSignal(), answers = [];
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) for (let c = 0; c < 8; c++) {
    signal.facings.splice(0, 3, a, b, c);
    const { end, path } = signal.beam;
    if (end === 'tower') answers.push([a, b, c, path.length].join());
  }
  assert.deepEqual(answers, ['2,2,0,4']);
  signal.settle();
  assert.equal(signal.solved, true);
});

test('여덟 번 돌리면 제자리다', () => {
  const signal = new MirrorSignal();
  for (let i = 0; i < FACINGS.length; i++) signal.turn(1);
  assert.deepEqual(signal.facings, MIRRORS.map(m => m.start));
});
