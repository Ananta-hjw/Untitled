import assert from 'node:assert/strict';
import test from 'node:test';
import { RING_SEGMENTS, ringRibbon } from '../src/combat/ringRibbon.ts';

const W = 968, H = 715, BAND = { inRx: 350, inRy: 185, outRx: 440, outRy: 250 }, FRAME = { u0: 0, v0: 1, u1: 1, v1: 0 };
const ribbon = (band = BAND, scale = 1) => {
  const vertices = new Float32Array((RING_SEGMENTS + 1) * 4), uv = new Float32Array(vertices.length);
  ringRibbon(vertices, uv, W, H, band, scale, FRAME);
  const at = (list, i) => ({ x: list[i * 2], y: list[i * 2 + 1] });
  return Array.from({ length: vertices.length / 2 }, (_, i) => ({ ...at(vertices, i), u: uv[i * 2], v: uv[i * 2 + 1] }));
};
const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const area = points => points.slice(0, -2).reduce((sum, p, i) => sum + Math.abs(cross(p, points[i + 1], points[i + 2])) / 2, 0);

test('색이 있는 고리를 빠짐없이 덮는다', () => {
  const points = ribbon(), triangles = points.slice(0, -2).map((p, i) => [p, points[i + 1], points[i + 2]]);
  const covers = p => triangles.some(([a, b, c]) => {
    const s = [cross(a, b, p), cross(b, c, p), cross(c, a, p)];
    return s.every(v => v >= -1e-1) || s.every(v => v <= 1e-1);
  });
  for (let i = 0; i < 360; i++) for (const t of [0.001, 0.5, 0.999]) {
    const a = i / 180 * Math.PI, rx = BAND.inRx + (BAND.outRx - BAND.inRx) * t, ry = BAND.inRy + (BAND.outRy - BAND.inRy) * t;
    assert.ok(covers({ x: rx * Math.cos(a), y: ry * Math.sin(a) }), `${i}도 ${t}가 빠졌다`);
  }
});

test('빈 가운데와 귀퉁이는 거의 칠하지 않는다', () => {
  const real = Math.PI * (BAND.outRx * BAND.outRy - BAND.inRx * BAND.inRy);
  assert.ok(area(ribbon()) < real * 1.03, `고리 ${real.toFixed(0)}, 칠한 넓이 ${area(ribbon()).toFixed(0)}`);
});

test('그림 좌표는 놓인 자리에 고르게 이어지고 그림 밖으로 나가지 않는다', () => {
  for (const p of ribbon({ ...BAND, outRx: 482, outRy: 356 }, 2)) {
    assert.ok(Math.abs(p.u - (p.x / 2 / W + 0.5)) < 1e-4 && Math.abs(p.v - (0.5 - p.y / 2 / H)) < 1e-4, `${p.x}, ${p.y}`);
    assert.ok(p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1);
  }
});

test('끝 마디가 처음 마디와 만나 고리가 닫힌다', () => {
  const points = ribbon();
  assert.deepEqual(points.slice(-2), points.slice(0, 2));
});
