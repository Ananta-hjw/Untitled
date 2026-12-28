import assert from 'node:assert/strict';
import test from 'node:test';
import { discStrip } from '../src/ui/discStrip.ts';

const ROWS = 25, FRAME = { left: 0, top: 1, right: 1, bottom: 0 };
const strip = (radius, art) => {
  const vertices = new Float32Array(ROWS * 4), uv = new Float32Array(ROWS * 4);
  discStrip(vertices, uv, radius, art, FRAME);
  return Array.from({ length: ROWS * 2 }, (_, i) => ({ x: vertices[i * 2], y: vertices[i * 2 + 1], u: uv[i * 2], v: uv[i * 2 + 1] }));
};
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-3, `${why}: ${a} ≠ ${b}`);

test('그림 한가운데에서는 둥근 원을 가득 채운다', () => {
  const points = strip(50, { left: -200, top: -100, right: 200, bottom: 100 });
  for (const p of points) near(Math.hypot(p.x, p.y), 50, '원 둘레');
  near(Math.min(...points.map(p => p.y)), -50, '위 끝');
  near(Math.max(...points.map(p => p.y)), 50, '아래 끝');
});

test('그림 좌표는 놓인 자리에 고르게 이어진다', () => {
  for (const p of strip(50, { left: -200, top: -100, right: 200, bottom: 100 })) {
    near(p.u, (p.x + 200) / 400, 'u');
    near(p.v, 1 - (p.y + 100) / 200, 'v (위가 1)');
  }
});

test('맵 가장자리에서는 그림 밖으로 나가지 않는다', () => {
  const points = strip(50, { left: -10, top: -400, right: 300, bottom: 20 });
  for (const p of points) {
    assert.ok(p.x >= -10 && p.x <= 50 && p.y <= 20 + 1e-4, `${p.x}, ${p.y}`);
    assert.ok(p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1);
    assert.ok(Math.hypot(p.x, p.y) <= 50 + 1e-3);
  }
});
