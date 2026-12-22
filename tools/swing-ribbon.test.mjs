import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPIN_TAPER, SWING_TAPER, arcPoint, fillRibbon } from '../src/combat/swingRibbon.ts';

const ARC = { cx: 320, cy: 210, radius: 138, ySquash: 0.78, start: -1.4, sweep: 2.52, cos: Math.cos(0.18), sin: Math.sin(0.18) };

const recorder = () => {
  const calls = [];
  const push = name => (...args) => { calls.push([name, ...args]); };
  return { calls, beginPath: push('begin'), moveTo: push('point'), lineTo: push('point'), closePath: push('close'), fillPath: push('fill') };
};

/** 리본을 점 목록으로 먼저 만들던 방식. 새 계산이 같은 모양을 그리는지 견준다. */
function outline(arc, taper, tail, head, fromLocal, maxWidth, offset, bias) {
  const at = (frac, r) => {
    const a = arc.start + arc.sweep * frac, lx = Math.cos(a) * r, ly = Math.sin(a) * r * arc.ySquash;
    return [arc.cx + lx * arc.cos - ly * arc.sin, arc.cy + lx * arc.sin + ly * arc.cos];
  };
  const from = tail + (head - tail) * fromLocal, count = Math.max(taper.minSegments, Math.round(taper.segments * (1 - fromLocal)));
  const outer = [], inner = [];
  for (let i = 0; i <= count; i++) {
    const sub = i / count, local = fromLocal + (1 - fromLocal) * sub, frac = from + (head - from) * sub;
    const w = maxWidth * (Math.sin(Math.PI * sub) ** taper.end * ((1 - bias) + bias * Math.sin(Math.PI * 0.5 * local) ** taper.belly));
    outer.push(at(frac, arc.radius + offset));
    inner.push(at(frac, Math.max(taper.minRadius, arc.radius + offset - w)));
  }
  return [...outer, ...inner.reverse()];
}

for (const [name, taper] of [['베기', SWING_TAPER], ['회전 베기', SPIN_TAPER]]) {
  test(`칼 궤적: ${name}의 리본은 바깥선을 따라갔다가 안쪽선으로 돌아온다`, () => {
    // 긴 리본 뒤에 짧은 리본을 그려도 앞 리본의 점이 섞이지 않는다.
    for (const [fromLocal, width] of [[0, 46], [0.24, 58], [0.52, 200], [0.9, 5]]) {
      const path = recorder();
      fillRibbon(path, ARC, taper, 0.1, 0.93, fromLocal, width, 6, 0.76);
      const points = path.calls.filter(c => c[0] === 'point').map(c => c.slice(1));
      const expected = outline(ARC, taper, 0.1, 0.93, fromLocal, width, 6, 0.76);
      assert.equal(points.length, expected.length);
      points.forEach((p, i) => p.forEach((v, axis) => assert.ok(Math.abs(v - expected[i][axis]) < 1e-9, `${i}번째 점`)));
      assert.deepEqual([path.calls[0][0], path.calls.at(-2)[0], path.calls.at(-1)[0]], ['begin', 'close', 'fill']);
    }
  });
}

test('칼 궤적: 호 위의 점은 건네준 객체에 적는다', () => {
  const out = { x: 0, y: 0 };
  assert.equal(arcPoint({ ...ARC, start: 0, cos: 1, sin: 0 }, 0, 100, out), out);
  assert.deepEqual(out, { x: 420, y: 210 });
});
