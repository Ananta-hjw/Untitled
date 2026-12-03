import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODY_SPACING, spacingNorm, spacingStepScale, stepIntoSpacing } from '../src/combat/spacing.ts';

const target = { x: 0, y: 0 };

test('몸 간격 밖에서 다가가는 걸음은 간격 테두리에서 멈춘다', () => {
  const from = { x: 120, y: 0 };
  const scale = spacingStepScale(from, -100, 0, [target]);
  const endX = from.x - 100 * scale;
  assert.ok(Math.abs(endX - BODY_SPACING.x) < 1e-6, String(endX));
  assert.equal(spacingStepScale(from, -30, 0, [target]), 1, '간격에 닿지 않으면 그대로');
});

test('한 프레임 걸음이 커도 상대를 뚫고 지나가지 않는다', () => {
  const from = { x: 200, y: 0 };
  const scale = spacingStepScale(from, -400, 0, [target]);
  assert.ok(from.x - 400 * scale >= BODY_SPACING.x - 1e-6);
});

test('비스듬히 스쳐 지나가는 걸음은 막지 않는다', () => {
  assert.equal(spacingStepScale({ x: 100, y: 80 }, -200, 0, [target]), 1);
});

test('이미 간격 안이면 더 가까워지는 걸음은 0, 멀어지는 걸음은 그대로', () => {
  const inside = { x: 20, y: 10 };
  assert.equal(spacingStepScale(inside, -5, 0, [target]), 0);
  assert.equal(spacingStepScale(inside, 10, 0, [target]), 1);
  assert.equal(stepIntoSpacing(inside, 10, 0, target), false);
});

test('여러 상대 중 가장 먼저 닿는 상대에서 멈춘다', () => {
  const scale = spacingStepScale({ x: 0, y: 0 }, 300, 0, [{ x: 400, y: 0 }, { x: 200, y: 0 }]);
  assert.ok(Math.abs(300 * scale - (200 - BODY_SPACING.x)) < 1e-6);
});

test('세로는 원근만큼 좁게 잰다', () => {
  assert.ok(spacingNorm(0, BODY_SPACING.y) === 1 && spacingNorm(BODY_SPACING.x, 0) === 1);
  assert.ok(BODY_SPACING.y < BODY_SPACING.x);
});
