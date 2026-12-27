import assert from 'node:assert/strict';
import test from 'node:test';
import { ringStrips } from '../src/combat/ringStrips.ts';

const W = 968, H = 715, band = { inRx: 350, inRy: 185, outRx: 440, outRy: 250 };

test('띠는 색이 있는 고리를 빠짐없이 덮고 서로 겹치지 않는다', () => {
  const strips = ringStrips(W, H, band, 32), hits = new Uint8Array(W * H);
  for (const { x, y, width, height } of strips) {
    assert.ok([x, y, width, height].every(Number.isInteger) && x >= 0 && y >= 0 && x + width <= W && y + height <= H);
    for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) hits[j * W + i]++;
  }
  assert.ok(hits.every(n => n <= 1), '겹치는 띠가 있다');
  const inside = (dx, dy, rx, ry) => (dx / rx) ** 2 + (dy / ry) ** 2 <= 1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = i + 0.5 - W / 2, dy = j + 0.5 - H / 2;
    if (inside(dx, dy, band.outRx, band.outRy) && !inside(dx, dy, band.inRx, band.inRy)) assert.equal(hits[j * W + i], 1, `(${i}, ${j})가 빠졌다`);
  }
});

test('빈 가운데와 귀퉁이는 칠하지 않는다: 통째로 그릴 때의 절반도 안 된다', () => {
  const area = b => ringStrips(W, H, b, 32).reduce((sum, s) => sum + s.width * s.height, 0) / (W * H);
  assert.ok(area(band) < 0.36);
  assert.ok(area({ inRx: 348, inRy: 187, outRx: 356, outRy: 195 }) < 0.12, '가는 선은 훨씬 적다');
  assert.ok(ringStrips(W, H, band, 32).length <= 40, '조각이 너무 많지 않다');
});

test('안쪽 구멍이 없으면 원반을 한 줄에 하나로 덮는다', () => {
  const strips = ringStrips(200, 100, { inRx: 0, inRy: 0, outRx: 100, outRy: 50 }, 25);
  assert.equal(strips.length, 4);
});
