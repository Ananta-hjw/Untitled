import { ATTACK_FEEL, STYLE_COMBAT } from '../config.ts';
import { appearanceStage } from '../items/equipment.ts';
import type { StrikeHitKind } from './hitFeel.ts';

/**
 * 공격 손맛 계산: 상태별 검기 스타일, 연속 히트 카운터, 반격 돌진 일섬 거리,
 * 공격·처치 미세 줌 펀치, 탄성 데미지 숫자 모션, 대시 공격 창, 음정 상승, 동적 카메라 오프셋.
 * Phaser를 쓰지 않는 순수 모듈이라 tools/attack-feel.test.mjs가 직접 불러 검사한다.
 */

export type TrailStyle = 'stage1' | 'stage2' | 'finisher' | 'counter' | 'resonance' | 'riposte' | 'dash';

export type ResonanceSlashStage = 0 | 1 | 3 | 5;

export interface ResonanceSlashPalette {
  stage: ResonanceSlashStage;
  /** 1·3·5단계에서만 나인솔즈식 발광 빛 덮어씌우기(칼날 오라 + 외곽 광휘)를 켠다. 0단계는 순백 궤적만. */
  glowWrap: boolean;
  outer: number;
  outerAlpha: number;
  inner: number;
  innerAlpha: number;
  core: number;
  ink: number;
  bladeSheath: number;
  spark: number;
  /** 5단계 이중 성광(창청 + 황금)용 보조 빛 색 */
  dualAccent?: number;
  widthScale: number;
}

/**
 * 무기 승급 단계(appearanceStage: 0 / 1 / 3 / 5) + 공명 여부에 따른 검광 팔레트:
 * - 0단계: 평소·공명 모두 기존 순백 궤적만 (발광 덮어씌우기 없음)
 * - 평소(공명 OFF): 각 승급 단계의 확실히 구분되는 단색 시그니처 빛
 *   · 1~2단: 에메랄드 초록 / 3~4단: 사파이어 진파랑 / 5단: 찬란한 황금
 * - 공명 ON(각성): 평소 시그니처 색에 두 번째 빛(`dualAccent`)을 섞은 화려한 2색 이중 성광
 *   · 1~2단: 초록 + 황금 / 3~4단: 진파랑 + 번개 시안 / 5단: 황금 + 성광 보라
 */
export function weaponSlashPalette(weaponRank: number, resonating: boolean): ResonanceSlashPalette {
  const st = appearanceStage(weaponRank);
  if (st <= 0) {
    return {
      stage: 0,
      glowWrap: false,
      outer: 0x9ab4cc,
      outerAlpha: 0.36,
      inner: 0xe6f2ff,
      innerAlpha: 0.72,
      core: 0xffffff,
      ink: 0x0c1424,
      bladeSheath: 0xffffff,
      spark: 0xeaf4ff,
      widthScale: 0.98,
    };
  }
  if (resonating) {
    if (st >= 5) {
      // 5단 공명: 황금 시그니처 + 성광 보라(자수정) 이중 성광
      return {
        stage: 5,
        glowWrap: true,
        outer: 0x942bff,
        outerAlpha: 0.80,
        inner: 0xffd84a,
        innerAlpha: 0.90,
        core: 0xffffff,
        ink: 0x26064f,
        bladeSheath: 0xb85cff,
        spark: 0xffe478,
        dualAccent: 0xffc824,
        widthScale: 1.36,
      };
    }
    if (st >= 3) {
      // 3~4단 공명: 사파이어 진파랑 + 번개 시안(아이스 블루) 2색 믹스
      return {
        stage: 3,
        glowWrap: true,
        outer: 0x1248ff,
        outerAlpha: 0.78,
        inner: 0x52f2ff,
        innerAlpha: 0.88,
        core: 0xf5feff,
        ink: 0x05144a,
        bladeSheath: 0x3b86ff,
        spark: 0x7ef6ff,
        dualAccent: 0x38e8ff,
        widthScale: 1.26,
      };
    }
    // 1~2단 공명: 에메랄드 초록 + 황금빛 2색 믹스
    return {
      stage: 1,
      glowWrap: true,
      outer: 0x0fd962,
      outerAlpha: 0.76,
      inner: 0xffe454,
      innerAlpha: 0.86,
      core: 0xfffff2,
      ink: 0x053d1c,
      bladeSheath: 0x28f07c,
      spark: 0xffe870,
      dualAccent: 0xffd230,
      widthScale: 1.18,
    };
  }
  // 평소(공명 OFF): 1·3·5단 각각 완전히 다른 단색 시그니처 빛(초록 / 진파랑 / 황금)
  if (st >= 5) {
    return {
      stage: 5,
      glowWrap: true,
      outer: 0xff9c00,
      outerAlpha: 0.72,
      inner: 0xffe478,
      innerAlpha: 0.84,
      core: 0xffffff,
      ink: 0x4a2600,
      bladeSheath: 0xffbc24,
      spark: 0xffe682,
      widthScale: 1.16,
    };
  }
  if (st >= 3) {
    return {
      stage: 3,
      glowWrap: true,
      outer: 0x1a5cff,
      outerAlpha: 0.70,
      inner: 0x80b6ff,
      innerAlpha: 0.82,
      core: 0xf4f9ff,
      ink: 0x06194d,
      bladeSheath: 0x4488ff,
      spark: 0x8cc2ff,
      widthScale: 1.10,
    };
  }
  return {
    stage: 1,
    glowWrap: true,
    outer: 0x12d95e,
    outerAlpha: 0.68,
    inner: 0x88ffad,
    innerAlpha: 0.80,
    core: 0xf2fff6,
    ink: 0x053d1b,
    bladeSheath: 0x32f078,
    spark: 0x8affb2,
    widthScale: 1.04,
  };
}

/** 공명 ON 상태의 무기 승급 단계별 검광 팔레트 (weaponSlashPalette(rank, true)의 축약형). */
export function resonanceSlashPalette(weaponRank: number): ResonanceSlashPalette {
  return weaponSlashPalette(weaponRank, true);
}

export interface HitComboState {
  count: number;
  lastAt: number;
}

/** 콤보 단계·반격·발도 반격·대시 공격·공명 상태에 따라 검기 색과 질감을 결정한다. */
export function attackTrailStyle(
  stage: number,
  counter: boolean,
  resonating: boolean,
  riposte = false,
  dash = false,
): TrailStyle {
  if (counter) return 'counter';
  if (riposte) return 'riposte';
  if (dash) return 'dash';
  if (resonating) return 'resonance';
  if (stage >= 2) return 'finisher';
  if (stage === 1) return 'stage2';
  return 'stage1';
}

/**
 * 근접 타격 시 할로우나이트식 미세 탄성 반동(Micro-Recoil).
 * - 1·2타: 칼이 단단한 대상에 닿았을 때 공격 반대 방향으로 아주 짧게(4px) 튕겨 촉감을 준다.
 * - 3타 관통 일섬·저스트 회피 반격: 앞으로 뚫고 들어가는 감각을 유지하기 위해 반동을 주지 않는다.
 */
export function hitRecoilOffset(
  dirX: number,
  dirY: number,
  stage: number,
  counter: boolean,
  distance = 4.5,
): { x: number; y: number } {
  if (counter || stage >= 2) return { x: 0, y: 0 };
  const len = Math.hypot(dirX, dirY);
  if (len <= 1e-6) return { x: 0, y: 0 };
  const rx = -(dirX / len) * distance;
  const ry = -(dirY / len) * distance;
  return { x: rx || 0, y: ry || 0 };
}

/** 연속 히트 카운터를 올린다. timeoutMs가 지났으면 새로 1부터 센다. */
export function nextHitCombo(
  previous: HitComboState,
  now: number,
  add = 1,
  timeoutMs = ATTACK_FEEL.comboTimeoutMs,
): HitComboState {
  const gain = Math.max(1, Math.floor(add));
  const alive = previous.count > 0 && Number.isFinite(previous.lastAt) && now >= previous.lastAt && now - previous.lastAt <= timeoutMs;
  return { count: alive ? previous.count + gain : gain, lastAt: now };
}

/** 히트 카운터가 아직 살아 있는지. */
export function isHitComboActive(
  state: HitComboState,
  now: number,
  timeoutMs = ATTACK_FEEL.comboTimeoutMs,
): boolean {
  return state.count > 0 && Number.isFinite(state.lastAt) && now >= state.lastAt && now - state.lastAt <= timeoutMs;
}

/**
 * 반격 돌진 일섬 거리 계산.
 * - 일반 공격: 기본 전진 거리(baseDistance) 유지.
 * - 반격 돌진 일섬(counter): 목표 적 앞(counterRushStopGap)까지 단번에 꽂히도록 거리를 늘린다.
 */
export function counterLungeDistance(
  baseDistance: number,
  targetDistance: number | undefined,
  counter: boolean,
): number {
  if (!counter) return baseDistance;
  if (targetDistance === undefined || !Number.isFinite(targetDistance)) return ATTACK_FEEL.counterRushDefaultLunge;
  const desired = targetDistance - ATTACK_FEEL.counterRushStopGap;
  return Math.max(ATTACK_FEEL.counterRushMinLunge, Math.min(ATTACK_FEEL.counterRushMaxLunge, desired));
}

/** 공격 종류와 처치 여부에 따른 미세 카메라 줌 펀치 최대 배율(1 = 줌 없음). */
export function attackZoomPeak(
  kind: StrikeHitKind | undefined,
  killed: boolean,
  lastKill: boolean,
): number {
  if (lastKill) return ATTACK_FEEL.lastKillZoomPeak;
  let peak = 1;
  if (kind === 'crit') peak = Math.max(peak, ATTACK_FEEL.critZoomPeak);
  else if (kind === 'finisher') peak = Math.max(peak, ATTACK_FEEL.finisherZoomPeak);
  else if (kind === 'counter') peak = Math.max(peak, ATTACK_FEEL.counterZoomPeak);
  if (killed) peak = Math.max(peak, ATTACK_FEEL.killZoomPeak);
  return peak;
}

/**
 * 데미지 숫자의 예리한 스냅 팝인 배율과 알파.
 * t ∈ [0, 1]: 초반 0~0.09 구간에서 짧고 날카롭게 찍힌 뒤 안착하고, 끝 0.72~1에서 사라진다.
 */
export function damageNumberMotion(t: number, heavy: boolean): { scaleMult: number; riseRatio: number; alpha: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const peak = heavy ? 1.52 : 1.34;
  const pop = clamped < 0.09
    ? peak - (peak - 1) * (1 - (1 - clamped / 0.09) * (1 - clamped / 0.09))
    : 1;
  const riseRatio = 1 - (1 - clamped) * (1 - clamped);
  const alpha = clamped >= 1 ? 0 : clamped < 0.72 ? 1 : Math.max(0, 1 - (clamped - 0.72) / 0.28);
  return { scaleMult: pop, riseRatio, alpha };
}

/** 회피가 끝난 직후 windowMs 안이면 대시 공격(Dash Strike)이 발동한다. */
export function isDashStrikeWindow(
  now: number,
  dodgeEndedAt: number,
  windowMs = STYLE_COMBAT.dashStrikeWindowMs,
): boolean {
  return Number.isFinite(dodgeEndedAt) && now >= dodgeEndedAt - 1e-6 && now - dodgeEndedAt <= windowMs;
}

/**
 * 연속 타격·콤보 단계·스타일 랭크에 따른 피치(재생 속도·주파수) 배율.
 * 1.00에서 시작해 과하게 날카로워지지 않도록 최대 1.24까지만 매끄럽게 상승한다.
 */
export function hitPitchRatio(stage: number, comboCount: number, styleSteps = 0): number {
  const stageSteps = Math.max(0, Math.min(2, Math.floor(stage))) * 0.65;
  const comboSteps = Math.min(6, Math.max(0, Math.floor(comboCount) - 1)) * 0.35;
  const totalSemitones = Math.min(3.7, stageSteps + comboSteps + Math.max(0, styleSteps) * 0.45);
  return Math.pow(2, totalSemitones / 12);
}

/**
 * 동적 전투 카메라 목표 오프셋(월드 기준 +x 오른쪽, +y 아래쪽으로 시선을 옮기는 양).
 * - 공격 선행 오프셋: 휘두르는 방향으로 시선을 아주 살짝 앞서 뻗어 속도감을 준다.
 * - 보스전 2인 대치 프레이밍: 살아 있는 보스가 사거리 안에 있으면 시온과 보스 사이로 부드럽게 당겨 둘을 한 화면에 담는다.
 */
export function combatCameraOffset(
  hero: { x: number; y: number },
  attackDir: { x: number; y: number } | undefined,
  attackLeadRatio: number,
  boss: { x: number; y: number } | undefined,
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  if (attackDir && attackLeadRatio > 0) {
    const k = Math.max(0, Math.min(1, attackLeadRatio));
    x += attackDir.x * STYLE_COMBAT.cameraLeadX * k;
    y += attackDir.y * STYLE_COMBAT.cameraLeadY * k;
  }
  if (boss) {
    const dx = boss.x - hero.x;
    const dy = boss.y - hero.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1 && dist <= STYLE_COMBAT.cameraBossMaxRange) {
      // 너무 멀어지면 서서히 빠지도록 경계에서 부드럽게 줄인다.
      const fade = dist > STYLE_COMBAT.cameraBossMaxRange * 0.8
        ? Math.max(0, 1 - (dist - STYLE_COMBAT.cameraBossMaxRange * 0.8) / (STYLE_COMBAT.cameraBossMaxRange * 0.2))
        : 1;
      const pullX = Math.max(-STYLE_COMBAT.cameraBossMaxX, Math.min(STYLE_COMBAT.cameraBossMaxX, dx * STYLE_COMBAT.cameraBossWeight * fade));
      const pullY = Math.max(-STYLE_COMBAT.cameraBossMaxY, Math.min(STYLE_COMBAT.cameraBossMaxY, dy * STYLE_COMBAT.cameraBossWeight * fade));
      x += pullX;
      y += pullY;
    }
  }
  const maxX = STYLE_COMBAT.cameraBossMaxX + STYLE_COMBAT.cameraLeadX;
  const maxY = STYLE_COMBAT.cameraBossMaxY + STYLE_COMBAT.cameraLeadY;
  return {
    x: Math.max(-maxX, Math.min(maxX, x)) || 0,
    y: Math.max(-maxY, Math.min(maxY, y)) || 0,
  };
}

/** 프레임률에 독립적인 지수 보간으로 카메라 오프셋을 부드럽게 따라간다. */
export function smoothCameraOffset(
  current: { x: number; y: number },
  target: { x: number; y: number },
  dtSec: number,
  speed = 6.5,
): { x: number; y: number } {
  if (dtSec <= 0) return { x: current.x, y: current.y };
  const alpha = 1 - Math.exp(-Math.max(0, speed) * dtSec);
  const nx = current.x + (target.x - current.x) * alpha;
  const ny = current.y + (target.y - current.y) * alpha;
  return {
    x: Math.abs(nx) < 0.05 && target.x === 0 ? 0 : nx,
    y: Math.abs(ny) < 0.05 && target.y === 0 ? 0 : ny,
  };
}
