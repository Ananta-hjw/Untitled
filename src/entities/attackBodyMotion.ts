import { attackPoseTime } from './attackTiming.ts';
import { cardinalPoseFacing, strikePoseStart, type Facing } from './heroFrames.ts';

export interface AttackBodyPose {
  scaleX: number;
  scaleY: number;
  bodyAngle: number;
  /** 예비(뒤로 당김) → 타격 스냅(앞으로 던짐) → 잔심 유지 전후 체중 이동(px). */
  offsetX: number;
  offsetY: number;
  /** 스윙 원심력과 잔심 팔로우스루로 검 각도에 실어 주는 추가 회전(rad). */
  swordAngleOffset: number;
  /** 고속 스윙 순간 뻣뻣한 일자 칼을 살짝 부드럽게 녹여 스미어 아크와 일체화하는 투명도(0~1). */
  weaponAlpha: number;
}

const NEUTRAL: AttackBodyPose = {
  scaleX: 1, scaleY: 1, bodyAngle: 0, offsetX: 0, offsetY: 0, swordAngleOffset: 0, weaponAlpha: 1,
};

/**
 * 나인솔즈·엔더릴리즈 스타일 전신 공격 탄성(Squash & Stretch), 체중 이동(Shift), 상체 기울기(Lean),
 * 칼날 원심력 오프셋(Whip) 및 잔심(Follow-Through) 유지.
 * - 예비(Anticipation): 몸을 뒤로 당기고 무릎을 낮춰 힘을 모은다.
 * - 타격 스냅(Snap): 진행 방향으로 몸을 확 던지며 상체를 앞으로 싣고, 1·2타 고속 베기 중
 *   일자 무기 레이어를 스미어 아크와 블렌드해 칼을 온몸으로 휘두르는 느낌을 만든다.
 * - 잔심(Follow-Through): followPause 구간까지 전방 기울기와 체중 이동을 붙잡아 무게감을 각인한 뒤 원복한다.
 */
export function attackBodyMotion(stage: number, elapsedMs: number, facing: Facing): AttackBodyPose {
  if (stage < 0 || stage > 2 || elapsedMs < 0) return NEUTRAL;
  const t = attackPoseTime(stage, elapsedMs);
  const strikeAt = strikePoseStart(stage, facing);
  const dir = cardinalPoseFacing(facing);
  const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  // 위쪽 원화에 그려진 웅크림과 몸통 기울기를 절차적 탄성이 과장하지 않게 한다.
  const elasticity = dir === 'up' ? 0.55 : 1;
  // 1타(내려베기)와 2타(올려베기)의 칼날 회전 부호를 반대로 주어 교차 스윙감을 살린다.
  const swingSign = stage === 1 ? -1 : 1;

  // 1) 예비 구간: 원화 동작(어깨 비틀림·웅크림)을 방해하지 않으면서 무게 중심만 절제해 뒤로 모은다
  if (t < strikeAt) {
    const p = Math.sin(Math.PI * Math.min(1, t / Math.max(1, strikeAt)) * 0.5) * elasticity;
    if (stage === 2) {
      return {
        scaleX: 1 + 0.036 * p,
        scaleY: 1 - 0.056 * p,
        bodyAngle: -side * 0.042 * p,
        offsetX: -side * 5.0 * p,
        offsetY: dir === 'up' ? 0 : 4.2 * p,
        swordAngleOffset: -0.05 * p,
        weaponAlpha: 1,
      };
    }
    const windupLean = stage === 1 ? 0.036 : 0.032;
    return {
      scaleX: 1 - 0.022 * p,
      scaleY: 1 + 0.02 * p,
      bodyAngle: -side * windupLean * p,
      offsetX: -side * (stage === 1 ? 4.0 : 3.4) * p,
      offsetY: dir === 'up' ? 0 : 1.5 * p,
      swordAngleOffset: -swingSign * 0.075 * p,
      weaponAlpha: 1,
    };
  }

  // 2) 타격 스냅 + 잔심 유지 + 원복: 판지 통회전은 줄이고 체중 전진(offsetX)과 탄성 스냅으로 손맛을 살린다
  const since = t - strikeAt;
  const snapDur = stage === 2 ? 115 : 96;
  const smearDur = 54;
  // 분리 무기 레이어(예비/폴백 시트)에서는 고속 베기 찰나 일자 칼을 숨겨 스미어와 일체화한다
  const weaponAlpha = stage < 2 && since < smearDur
    ? Math.max(0, 1 - 0.92 * Math.sin(Math.PI * (since / smearDur)))
    : 1;

  if (since < snapDur) {
    const u = since / snapDur;
    const burst = Math.sin(Math.min(1, u * 3.8) * Math.PI * 0.5) * (0.42 + 0.58 * Math.exp(-2.2 * u)) * elasticity;
    if (side !== 0) {
      const peakLean = stage === 2 ? 0.052 : stage === 1 ? 0.046 : 0.044;
      const peakX = stage === 2 ? 9.5 : stage === 1 ? 7.2 : 6.0;
      return {
        scaleX: 1 + (stage === 2 ? 0.068 : stage === 1 ? 0.054 : 0.048) * burst,
        scaleY: 1 - (stage === 2 ? 0.046 : stage === 1 ? 0.034 : 0.03) * burst,
        bodyAngle: side * peakLean * burst,
        offsetX: side * peakX * burst,
        offsetY: (stage === 2 ? 2.4 : 1.4) * burst,
        swordAngleOffset: stage === 2 ? 0.025 * burst : swingSign * 0.085 * burst,
        weaponAlpha,
      };
    }
    const vertSign = dir === 'down' ? 1 : -1;
    return {
      scaleX: 1 - (stage === 2 ? 0.038 : 0.028) * burst,
      scaleY: 1 + (stage === 2 ? 0.06 : stage === 1 ? 0.048 : 0.046) * burst,
      bodyAngle: 0,
      offsetX: 0,
      offsetY: vertSign * (stage === 2 ? 6.0 : 4.0) * burst,
      swordAngleOffset: stage === 2 ? 0 : swingSign * 0.06 * burst,
      weaponAlpha,
    };
  }

  // 3) 잔심·복귀: followPause 여운 뒤 탄성 있게 원복
  const tail = Math.max(0, 1 - (since - snapDur) / 120);
  const easedTail = tail * tail;
  if (tail <= 0) return NEUTRAL;
  const vertSign = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
  return {
    scaleX: 1 + (side !== 0 ? 0.014 : -0.008) * easedTail * elasticity,
    scaleY: 1 + (side !== 0 ? -0.01 : 0.012) * easedTail * elasticity,
    bodyAngle: side * (stage === 2 ? 0.022 : 0.018) * easedTail * elasticity,
    offsetX: side * (stage === 2 ? 3.2 : 2.2) * easedTail * elasticity,
    offsetY: (side !== 0 ? 0.6 : vertSign * 1.5) * easedTail * elasticity,
    swordAngleOffset: stage === 2 ? 0 : swingSign * 0.03 * easedTail * elasticity,
    weaponAlpha: 1,
  };
}
