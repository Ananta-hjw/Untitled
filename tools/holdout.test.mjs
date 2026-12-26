import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLONE_DIRECTIVE, HOLDOUT, SKILL_ROTATION, cloneDue, clonesReached, guardMarks, gustLanded, holdoutProgress, newHoldout, nextSkill,
  guardArrowPlacement, stageDirective, stepHoldout,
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

test('안개 고리 바로 뒤에는 실 잣기가 오지 않는다 (한 바퀴 돌아 처음으로 이어질 때도)', () => {
  for (const [stage, list] of Object.entries(SKILL_ROTATION)) {
    for (let i = 0; i < list.length; i++) {
      if (nextSkill(stage, i) === 'ring') assert.ok(!nextSkill(stage, i + 1).startsWith('threads'), `${stage} ${i}`);
    }
  }
});

test('단계마다 화면 가운데 지시가 있고, 2단계는 안개 실, 3단계·분신 지시는 매듭 기둥을 알린다', () => {
  assert.match(stageDirective('carry').title, /1단계/);
  assert.match(stageDirective('lift').detail, /안개 실/);
  assert.match(stageDirective('tie').detail, /매듭 기둥/);
  assert.equal(stageDirective('done'), undefined);
  assert.match(CLONE_DIRECTIVE.detail, /매듭 기둥 → 고치/);
});

test('지킬 대상 화살표: 나르기는 두 사람, 들어 올리기는 에반과 들보, 매듭은 매듭 기둥과 들보', () => {
  const s = newHoldout();
  assert.deepEqual(guardMarks(s, false).map(m => m.target), ['bell']);
  s.stage = 'lift';
  assert.deepEqual(guardMarks(s, false).map(m => [m.target, m.alert]), [['evan', false], ['gantry', false]]);
  // 묶인 에반은 붉게 깜박이며 안개 실을 베라고 알린다.
  const bound = guardMarks(s, true)[0];
  assert.equal(bound.alert, true);
  assert.match(bound.label, /실을 베/);
  s.stage = 'tie';
  s.grip = 1;
  const marks = guardMarks(s, true);
  assert.deepEqual(marks.map(m => m.target), ['knot', 'gantry']);
  assert.equal(marks[1].label, `들보 1/${HOLDOUT.morganGrip}`);
  assert.equal(marks[1].alert, true, '한 번만 더 맞으면 실패하는 들보');
  s.failed = 'knot';
  assert.deepEqual(guardMarks(s, false), []);
});

test('지킬 대상 화살표 자리: 머리 위가 비어 있으면 그대로, 발이 보이면 화면 안에서 대상 쪽을, 안 보이면 가장자리에서 대상 쪽을', () => {
  const screen = { left: 0, top: 0, right: 1280, bottom: 720 };
  const room = { left: 70, top: 115, right: 1210, bottom: 570 };
  const corner = { left: 1010, bottom: 260 };
  assert.deepEqual(guardArrowPlacement({ x: 600, y: 300 }, { x: 600, y: 500 }, screen, room, corner), { at: { x: 600, y: 300 }, angle: Math.PI / 2, kind: 'over' });
  // 머리 위가 화면 위로 넘쳐도 발이 보이면 그 사람 위에서 아래를 가리킨다.
  const tall = guardArrowPlacement({ x: 600, y: -40 }, { x: 600, y: 180 }, screen, room, corner);
  assert.equal(tall.kind, 'over');
  assert.deepEqual(tall.at, { x: 600, y: 115 });
  // 미니맵 자리에 들어가면 왼쪽으로 비키고 대상 쪽을 가리킨다.
  const hidden = guardArrowPlacement({ x: 1100, y: -40 }, { x: 1100, y: 180 }, screen, room, corner);
  assert.equal(hidden.kind, 'edge');
  assert.equal(hidden.at.x, 1010);
  // 화면 밖이면 가장자리에서 대상 쪽(아래)을 가리킨다.
  const below = guardArrowPlacement({ x: 400, y: 900 }, { x: 400, y: 1100 }, screen, room, corner);
  assert.equal(below.kind, 'edge');
  assert.deepEqual(below.at, { x: 400, y: 570 });
  assert.ok(Math.abs(below.angle - Math.PI / 2) < 1e-9);
});
