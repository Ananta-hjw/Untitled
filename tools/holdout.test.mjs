import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOLDOUT, SKILL_ROTATION, cloneDue, clonesReached, gustLanded, holdoutProgress, newHoldout, nextSkill, stepHoldout,
} from '../src/combat/holdout.ts';

const run = (s, from, to, carry = 900, bound = () => false, dt = 50) => {
  for (let t = from; t < to; t += dt) stepHoldout(s, t, dt, carry, bound(t));
  return s;
};

test('나르기 → 들어 올리기 → 매듭 → 끝: 진행 막대가 25%, 50%를 지나 100%가 된다', () => {
  const s = newHoldout();
  assert.equal(holdoutProgress(s, 900), 0);
  const carryMs = 900 / HOLDOUT.carrySpeed * 1000;
  run(s, 0, carryMs + 100);
  assert.equal(s.stage, 'lift');
  assert.ok(Math.abs(holdoutProgress(s, 900) - 0.25) < 0.01);
  run(s, carryMs + 100, carryMs + 100 + HOLDOUT.liftMs + 100);
  assert.equal(s.stage, 'tie');
  assert.ok(s.nextCloneAt !== undefined);
  assert.ok(Math.abs(holdoutProgress(s, 900) - 0.5) < 0.01);
  run(s, carryMs + HOLDOUT.liftMs + 300, carryMs + HOLDOUT.liftMs + HOLDOUT.tieMs + 500);
  assert.equal(s.stage, 'done');
  assert.equal(holdoutProgress(s, 900), 1);
  assert.equal(s.failed, undefined);
});

test('돌풍을 맞으면 손이 멈추고, 들보에 셋 닿으면 모르간이 버티지 못한다', () => {
  const s = newHoldout();
  run(s, 0, 2000);
  const carried = s.carried;
  gustLanded(s, 2000, false);
  run(s, 2000, 2000 + HOLDOUT.gustStallMs - 50);
  assert.equal(s.carried, carried, '멈춘 동안은 나아가지 않는다');
  assert.equal(s.grip, HOLDOUT.morganGrip, '나르는 중의 돌풍은 모르간의 손을 깎지 않는다');
  s.stage = 'tie';
  for (let i = 0; i < HOLDOUT.morganGrip - 1; i++) gustLanded(s, 5000 + i, true);
  assert.equal(s.failed, undefined);
  gustLanded(s, 6000, true);
  assert.equal(s.failed, 'morgan');
});

test('줄을 당기는 에반이 오래 묶여 있으면 실패, 그 전에 풀면 이어서 올린다', () => {
  const s = newHoldout();
  s.stage = 'lift';
  run(s, 0, HOLDOUT.holdLimitMs - 500, 900, () => true);
  assert.equal(s.failed, undefined);
  assert.equal(s.lifted, 0, '묶인 동안은 올리지 못한다');
  run(s, HOLDOUT.holdLimitMs - 500, HOLDOUT.holdLimitMs, 900, () => false);
  assert.ok(s.lifted > 0);
  run(s, HOLDOUT.holdLimitMs, HOLDOUT.holdLimitMs * 2 + 100, 900, () => true);
  assert.equal(s.failed, 'evan');
});

test('매듭에 닿은 분신은 곧바로 실패, 고치는 세 번 버틴다', () => {
  const knot = newHoldout();
  knot.stage = 'tie';
  clonesReached(knot, ['untie', 'reach']);
  assert.equal(knot.failed, 'knot');
  const cocoons = newHoldout();
  cocoons.stage = 'tie';
  clonesReached(cocoons, ['reach', 'reach']);
  assert.equal(cocoons.failed, undefined);
  assert.equal(cocoons.cocoons, HOLDOUT.cocoonStrength - 2);
  clonesReached(cocoons, ['reach']);
  assert.equal(cocoons.failed, 'cocoons');
});

test('분신은 매듭 단계에서만, 간격마다 온다', () => {
  const s = newHoldout();
  assert.equal(cloneDue(s, 0), false);
  s.stage = 'tie';
  s.nextCloneAt = 1000;
  assert.equal(cloneDue(s, 900), false);
  assert.equal(cloneDue(s, 1000), true);
  assert.equal(cloneDue(s, 1001), false);
  assert.equal(s.nextCloneAt, 1000 + HOLDOUT.cloneEveryMs);
});

test('고치 감기 바로 뒤에는 실 잣기가 오지 않는다 (한 바퀴 돌아 처음으로 이어질 때도)', () => {
  for (const [stage, list] of Object.entries(SKILL_ROTATION)) {
    for (let i = 0; i < list.length; i++) {
      if (nextSkill(stage, i) === 'ring') assert.ok(!nextSkill(stage, i + 1).startsWith('threads'), `${stage} ${i}`);
    }
  }
});
