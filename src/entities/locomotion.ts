import type { Facing } from './heroFrames.ts';

/**
 * 주인공 이동(달리기·걷기·대기) 물리 가감속과 절차적 신체 탄성.
 * - 초민첩 가감속(60ms 출발 / 70ms 정지 / 55ms 급선회)으로 미끄러짐은 막으면서 출발·정지 흐름을 자연스럽게 만든다.
 * - 기본 야외 이동은 경쾌한 달리기('run'), 모바일 약입력·건물 실내·NPC 동행·막기 중에는 부드러운 걷기('walk')로 전환한다.
 * - Phaser를 쓰지 않는 순수 모듈이라 tools/locomotion.test.mjs가 직접 불러 검사한다.
 */

export type LocomotionGait = 'idle' | 'walk' | 'run';

export const LOCOMOTION = {
  accelMs: 60,
  decelMs: 70,
  turnDecelMs: 55,
  runInputThreshold: 0.55,
  indoorSpeedScale: 0.72,
  stridePeriodMs: 316,
  idleBreathMs: 2400,
  startBurstMs: 115,
  stopSettleMs: 135,
  /** 이 속도 비율 미만이면 완전 정지로 스냅해 미세 미끄러짐을 없앤다. */
  stopSnapRatio: 0.04,
} as const;

export interface LocomotionVelocity {
  vx: number;
  vy: number;
}

export interface LocomotionStepResult {
  vx: number;
  vy: number;
  speedRatio: number;
  started: boolean;
  stopped: boolean;
  turned: boolean;
}

export interface LocomotionVisualState {
  gait: LocomotionGait;
  facing: Facing;
  /** 현재 이동 속도 비율 (0~1+). */
  speedRatio: number;
  /** 대기·이동 누적 시계(ms). */
  elapsedMs: number;
  /** 정지→달리기 출발 후 경과(ms, 해당 없으면 undefined). */
  startElapsedMs?: number;
  /** 달리기→정지 착지 후 경과(ms, 해당 없으면 undefined). */
  stopElapsedMs?: number;
}

export interface LocomotionBodyPose {
  bodyAngle: number;
  scaleX: number;
  scaleY: number;
  offsetY: number;
}

/** 입력 세기·실내 여부·동행·막기 상태에 따라 걷기/달리기/대기를 결정한다. */
export function locomotionGait(
  inputForce: number,
  indoors: boolean,
  companionWalk: boolean,
  guarding: boolean,
): LocomotionGait {
  if (!Number.isFinite(inputForce) || inputForce <= 0.01) return 'idle';
  if (guarding || indoors || companionWalk || inputForce < LOCOMOTION.runInputThreshold) return 'walk';
  return 'run';
}

/**
 * 1프레임 이동 속도 갱신:
 * - 정지→출발은 accelMs(60ms) 안에 빠르게 도달한다.
 * - 멈춤은 decelMs(70ms) 안에 깔끔히 서고, 미세 잔속도는 0으로 스냅해 미끄러짐을 없앤다.
 * - 진행 방향과 입력 방향의 각도가 110° 이상 꺾이면 급선회(turned)로 감지해 더 빠른 전환 임펄스를 준다.
 */
export function stepLocomotionVelocity(
  current: LocomotionVelocity,
  targetVx: number,
  targetVy: number,
  dtSec: number,
  maxSpeed: number,
): LocomotionStepResult {
  const safeSpeed = Math.max(1, maxSpeed);
  const dt = Math.max(0, Math.min(0.1, dtSec));
  const curMag = Math.hypot(current.vx, current.vy);
  const tgtMag = Math.hypot(targetVx, targetVy);

  if (dt === 0) {
    return { vx: current.vx, vy: current.vy, speedRatio: Math.min(1.5, curMag / safeSpeed), started: false, stopped: false, turned: false };
  }

  let turned = false;
  if (curMag > safeSpeed * 0.35 && tgtMag > safeSpeed * 0.35) {
    const dot = (current.vx * targetVx + current.vy * targetVy) / (curMag * tgtMag);
    if (dot < -0.34) turned = true; // cos(110°) ≈ -0.342
  }

  const stopping = tgtMag <= 1e-3;
  const rampMs = turned ? LOCOMOTION.turnDecelMs : stopping ? LOCOMOTION.decelMs : LOCOMOTION.accelMs;
  const maxDelta = (safeSpeed / (rampMs / 1000)) * dt;
  const dx = targetVx - current.vx;
  const dy = targetVy - current.vy;
  const dist = Math.hypot(dx, dy);

  let vx: number;
  let vy: number;
  if (dist <= maxDelta || dist <= 1e-6) {
    vx = targetVx;
    vy = targetVy;
  } else {
    const step = maxDelta / dist;
    vx = current.vx + dx * step;
    vy = current.vy + dy * step;
  }

  let nextMag = Math.hypot(vx, vy);
  if (stopping && nextMag < safeSpeed * LOCOMOTION.stopSnapRatio) {
    vx = 0;
    vy = 0;
    nextMag = 0;
  }

  const started = curMag < safeSpeed * 0.12 && nextMag >= safeSpeed * 0.22 && !stopping;
  const stopped = curMag >= safeSpeed * LOCOMOTION.stopSnapRatio && nextMag === 0 && stopping;
  return {
    vx,
    vy,
    speedRatio: Math.min(1.5, nextMag / safeSpeed),
    started,
    stopped,
    turned,
  };
}

/**
 * 대기 호흡 · 달리기 전방 기울기/보폭 바운스 · 출발 추진 · 급정지 착지 탄성 계산.
 * 좌우 방향(left/right)은 bodyAngle 부호만 반전하고 scale·offsetY는 완전히 대칭이다.
 */
export function locomotionBodyMotion(state: LocomotionVisualState): LocomotionBodyPose {
  const side = state.facing.includes('left') ? -1 : state.facing.includes('right') ? 1 : 0;
  const t = Math.max(0, state.elapsedMs);
  const speed = Math.max(0, Math.min(1.25, state.speedRatio));

  if (state.gait === 'idle') {
    const breath = Math.sin((t / LOCOMOTION.idleBreathMs) * Math.PI * 2);
    let scaleX = 1 - 0.008 * breath;
    let scaleY = 1 + 0.016 * breath;
    let offsetY = 0;
    let bodyAngle = 0;

    if (state.stopElapsedMs !== undefined && state.stopElapsedMs >= 0 && state.stopElapsedMs < LOCOMOTION.stopSettleMs) {
      const u = state.stopElapsedMs / LOCOMOTION.stopSettleMs;
      const env = Math.exp(-4.2 * u);
      const bounce = env * Math.cos(u * Math.PI * 1.6);
      scaleX += 0.048 * bounce;
      scaleY -= 0.052 * bounce;
      offsetY += 2.2 * Math.max(0, bounce);
      bodyAngle += side * 0.028 * bounce;
    }
    return { bodyAngle, scaleX, scaleY, offsetY };
  }

  if (state.gait === 'walk') {
    const phase = (t / (LOCOMOTION.stridePeriodMs * 1.4)) * Math.PI * 2;
    const step = Math.abs(Math.sin(phase));
    return {
      bodyAngle: side * 0.022 * Math.min(1, speed),
      scaleX: 1 + 0.012 * (1 - step) * Math.min(1, speed),
      scaleY: 1 - 0.012 * (1 - step) * Math.min(1, speed),
      offsetY: -1.8 * step * Math.min(1, speed),
    };
  }

  // 경쾌한 달리기('run'): 시트 자체의 전방 경사·보폭을 해치지 않도록 발 접지를 고정하고 절제된 탄성만 더한다.
  const phase = (t / LOCOMOTION.stridePeriodMs) * Math.PI * 2;
  const stride = Math.abs(Math.sin(phase));
  const impact = 1 - stride; // 발이 땅에 닿는 지점(0→1)
  let burstLean = 0;
  let burstStretch = 0;
  if (state.startElapsedMs !== undefined && state.startElapsedMs >= 0 && state.startElapsedMs < LOCOMOTION.startBurstMs) {
    const u = state.startElapsedMs / LOCOMOTION.startBurstMs;
    const pulse = Math.sin(Math.PI * u) * (1 - u * 0.35);
    burstLean = 0.022 * pulse;
    burstStretch = 0.028 * pulse;
  }

  const runWeight = Math.max(0.35, Math.min(1.15, speed));
  return {
    bodyAngle: side * (0.028 * runWeight + burstLean),
    scaleX: 1 + (0.016 * impact - 0.012 * stride + burstStretch) * runWeight,
    scaleY: 1 + (-0.018 * impact + 0.014 * stride - burstStretch * 0.65) * runWeight,
    offsetY: -1.6 * stride * runWeight,
  };
}
