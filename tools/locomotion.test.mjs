import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LOCOMOTION,
  locomotionBodyMotion,
  locomotionGait,
  stepLocomotionVelocity,
} from '../src/entities/locomotion.ts';

test('이동 자세 판정: 야외 전속력은 달리기, 약입력·실내·동행·막기는 걷기, 정지는 대기다', () => {
  assert.equal(locomotionGait(0, false, false, false), 'idle');
  assert.equal(locomotionGait(1, false, false, false), 'run');
  assert.equal(locomotionGait(LOCOMOTION.runInputThreshold, false, false, false), 'run');
  assert.equal(locomotionGait(LOCOMOTION.runInputThreshold - 0.05, false, false, false), 'walk');
  assert.equal(locomotionGait(1, true, false, false), 'walk', '건물 실내에서는 걷기');
  assert.equal(locomotionGait(1, false, true, false), 'walk', 'NPC 동행 시 걷기');
  assert.equal(locomotionGait(1, false, false, true), 'walk', '막기 중에는 걷기');
});

test('이동 가감속: 60ms 내 빠른 출발, 70ms 내 깔끔한 정지(미끄러짐 없음), 110° 이상 급선회 감지', () => {
  const maxSpeed = 300;
  let vel = { vx: 0, vy: 0 };

  // 출발: 1프레임(16ms)에 시작 이벤트 발생, 60ms에 전속력 도달
  const s1 = stepLocomotionVelocity(vel, maxSpeed, 0, 0.016, maxSpeed);
  assert.equal(s1.started, true);
  assert.ok(s1.vx > 0 && s1.vx < maxSpeed);
  vel = { vx: s1.vx, vy: s1.vy };

  for (let i = 0; i < 4; i++) {
    const s = stepLocomotionVelocity(vel, maxSpeed, 0, 0.016, maxSpeed);
    vel = { vx: s.vx, vy: s.vy };
  }
  assert.equal(vel.vx, maxSpeed);

  // 급선회(180° 반전): turned 플래그 감지
  const turn = stepLocomotionVelocity(vel, -maxSpeed, 0, 0.016, maxSpeed);
  assert.equal(turn.turned, true);
  assert.ok(turn.vx < maxSpeed);

  // 정지: 70ms 이내에 완전히 0으로 스냅된다
  let stopVel = { vx: maxSpeed, vy: 0 };
  let sawStopped = false;
  for (let i = 0; i < 6; i++) {
    const s = stepLocomotionVelocity(stopVel, 0, 0, 0.016, maxSpeed);
    if (s.stopped) sawStopped = true;
    stopVel = { vx: s.vx, vy: s.vy };
  }
  assert.equal(sawStopped, true);
  assert.equal(stopVel.vx, 0);
  assert.equal(stopVel.vy, 0);
});

test('이동 신체 탄성: 대기 호흡·달리기 전방 기울기·보폭 바운스·착지 탄성이 좌우 대칭이다', () => {
  const breathA = locomotionBodyMotion({ gait: 'idle', facing: 'right', speedRatio: 0, elapsedMs: 600 });
  const breathB = locomotionBodyMotion({ gait: 'idle', facing: 'right', speedRatio: 0, elapsedMs: 1800 });
  assert.ok(breathA.scaleY > 1 && breathB.scaleY < 1, '대기 중 부드러운 호흡');

  const settle = locomotionBodyMotion({ gait: 'idle', facing: 'right', speedRatio: 0, elapsedMs: 0, stopElapsedMs: 10 });
  assert.ok(settle.scaleX > 1.02 && settle.scaleY < 0.98 && settle.offsetY > 0.5, '급정지 착지 압축');

  const runR = locomotionBodyMotion({ gait: 'run', facing: 'right', speedRatio: 1, elapsedMs: 80, startElapsedMs: 30 });
  const runL = locomotionBodyMotion({ gait: 'run', facing: 'left', speedRatio: 1, elapsedMs: 80, startElapsedMs: 30 });
  assert.ok(runR.bodyAngle > 0.02 && runR.bodyAngle < 0.06, '달리기 시 절제된 전방 기울기');
  assert.ok(runR.offsetY < -0.8 && runR.offsetY > -2.5, '달리기 보폭 수직 바운스는 발 접지를 해치지 않는 범위');
  assert.equal(runL.bodyAngle, -runR.bodyAngle, '좌우 기울기 대칭');
  assert.equal(runL.scaleX, runR.scaleX);
  assert.equal(runL.scaleY, runR.scaleY);
  assert.equal(runL.offsetY, runR.offsetY);

  const runUp = locomotionBodyMotion({ gait: 'run', facing: 'up', speedRatio: 1, elapsedMs: 85 });
  assert.equal(runUp.bodyAngle, 0, '상하 달리기 시 좌우 기울기 없음');
});
