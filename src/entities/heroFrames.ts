import { PLAYER } from '../config.ts';
import { attackPoseTime } from './attackTiming.ts';

export type Facing = 'down' | 'left' | 'right' | 'up' | 'down-left' | 'down-right' | 'up-left' | 'up-right';
export type AttackFacing = Facing;
export type HeroAction = 'idle' | 'walk' | 'attack1' | 'attack2' | 'attack3' | 'dodge' | 'death';

export const WALK_FPS = 8;
export const RUN_FPS = 9.5;
const WALK_CYCLE = [1, 2, 3, 2];
const DIRECTIONS: Facing[] = ['down', 'left', 'right', 'up'];
const DIAGONALS: Facing[] = ['down-left', 'down-right', 'up-left', 'up-right'];
const COMPASS: Facing[] = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
export const ACTION_DURATION = { attack1: 345 + PLAYER.combo[0].followPauseMs, attack2: 325 + PLAYER.combo[1].followPauseMs, attack3: 412 + PLAYER.combo[2].followPauseMs, dodge: 300, death: 600 };
const DEATH_POSE_STARTS = [0, 80, 170, 270, 390, 520];

/**
 * 공격 캐릭터 포즈는 고퀄리티 4방향(상·하·좌·우)으로 통일한다(A안).
 * 대각선 공격 입력은 좌/우(side) 고해상도 포즈를 쓰고, 전진 방향·타격 판정·검기는 8방향 그대로 유지한다.
 */
export function cardinalPoseFacing(facing: Facing): 'right' | 'left' | 'down' | 'up' {
  if (facing === 'down') return 'down';
  if (facing === 'up') return 'up';
  return facing.includes('left') ? 'left' : 'right';
}

/**
 * 막기 포즈는 공격과 동일한 고퀄리티 4방향(옆·정면·뒷면, 좌측 반전)으로 통일해
 * 공격 ↔ 패링 전환 시 자세가 산만하게 튀지 않게 한다.
 * (판정은 전방 130° ±65°, 충돌 이펙트는 적 공격 방향 360° 그대로 추적)
 */
export function guardFrame(facing: Facing): string {
  const dir = cardinalPoseFacing(facing);
  if (dir === 'down') return 'guard-front';
  if (dir === 'up') return 'guard-back';
  return 'guard-side';
}

/**
 * 정밀 패링·연타 파훼·차지 패링 성공 순간의 4방향 × 1·2·3단 전용 능동 튕겨내기(Deflect Snap) 포즈.
 * - 1단: 날렵한 한 손 철벽 쳐내기('딱!')
 * - 2단: 낮은 중심 사선 흘려치기('탕!')
 * - 3단/파훼: 전신 런지 공명 튕겨내기('캉!!')
 * 좌측 방향은 side 포즈를 수평 반전해 사용한다.
 */
export function parryDeflectFrame(facing: Facing, tier: 1 | 2 | 3 = 1): string {
  const t = tier <= 1 ? 1 : tier >= 3 ? 3 : 2;
  const dir = cardinalPoseFacing(facing);
  if (dir === 'down') return `parry-deflect-front-${t}`;
  if (dir === 'up') return `parry-deflect-back-${t}`;
  return `parry-deflect-side-${t}`;
}
// Put the drawn striking pose inside each configured damage window.
const POSE_STARTS = {
  attack1: [0, 38, 110, 178],
  attack2: [0, 34, 98, 166],
  attack3: [0, 56, 166, 248],
  dodge: [0, 60, 130, 240],
};

/**
 * 추천안 A — 하데스·나인솔즈식 3연격 (내려베기 → 백핸드 역횡베기 → 돌진 300° 회전 대베기):
 * - 1타: 높은 코일(2) → 전신 대각선 내려베기 팔로우스루(4) → 복귀(5)
 * - 2타: 낮은 교차 코일(2) → 고속 백핸드 역횡베기(3→4) → 복귀(5)
 * - 3타: 초저자세 압축 코일(2) → 360° 회전 대베기 피크(3) → 낮은 착지 잔심(4) → 복귀(5)
 */
const SIDE_SIX = {
  attack1: { frame: 'attack-side6', starts: [0, 110, 268], poses: [2, 4, 5], strikeAt: 110 },
  attack2: { frame: 'attack2-side6', starts: [0, 98, 156, 250], poses: [2, 3, 4, 5], strikeAt: 98 },
  attack3: { frame: 'attack3-side6', starts: [0, 166, 234, 336], poses: [2, 3, 4, 5], strikeAt: 166 },
} as const;

/** 정면 6자세: 1타 내려베기 · 2타 백핸드 역횡베기 · 3타 돌진 회전 대베기. */
const FRONT_SIX = {
  attack1: { frame: 'attack-front6', starts: [0, 110, 174, 268], poses: [2, 3, 4, 5], strikeAt: 110 },
  attack2: { frame: 'attack2-front6', starts: [0, 98, 156, 250], poses: [2, 3, 4, 5], strikeAt: 98 },
  attack3: { frame: 'attack3-front6', starts: [0, 166, 234, 336], poses: [2, 3, 4, 5], strikeAt: 166 },
} as const;

/** 뒷면 6자세: 타격 시각을 옆·정면과 공유하고 1·2타 복귀 자세를 다음 입력 전에 보여 준다. */
const BACK_SIX = {
  attack1: { frame: 'attack-back6', starts: [0, 110, 174, 248], poses: [2, 3, 4, 5], strikeAt: 110 },
  attack2: { frame: 'attack2-back6', starts: [0, 98, 156, 232], poses: [2, 3, 4, 5], strikeAt: 98 },
  attack3: { frame: 'attack3-back6', starts: [0, 166, 234, 336], poses: [2, 3, 4, 5], strikeAt: 166 },
} as const;

// Share the actual body and sword pose across each seam, including the loop back to 1.
const BACK_COMBO_TRANSITIONS: Readonly<Record<string, string | undefined>> = {
  'attack2-back6-0': 'attack-back6-5',
  'attack3-back6-0': 'attack2-back6-5',
  'attack3-back6-5': 'attack-back6-0',
};

function sixPoseAttack(action: HeroAction, facing: Facing) {
  if (action === 'idle' || action === 'walk' || action === 'dodge' || action === 'death') return undefined;
  const dir = cardinalPoseFacing(facing);
  if (dir === 'up') return BACK_SIX[action];
  if (dir === 'down') return FRONT_SIX[action];
  return SIDE_SIX[action];
}

/** 콤보 단계(0~2)와 방향에 맞는 타격 자세가 나타나는 시각(ms). */
export function strikePoseStart(stage: number, facing: Facing = 'right'): number {
  const six = sixPoseAttack(`attack${stage + 1}` as HeroAction, facing);
  if (six) return six.strikeAt;
  return POSE_STARTS[`attack${stage + 1}` as 'attack1' | 'attack2' | 'attack3'][2];
}

/** Phaser world Y grows downward; only actual displacement changes walking direction. */
export function movementFacing(dx: number, dy: number, previous: Facing, moving: boolean): Facing {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx) + Math.abs(dy) < 0.001) return previous;
  const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  // Eight 45-degree sectors. A 7.5-degree margin prevents analogue input jitter
  // from restarting the walk cycle when it straddles a sector boundary.
  if (moving) {
    const previousAngle = COMPASS.indexOf(previous) * 45;
    const difference = Math.abs((angle - previousAngle + 540) % 360 - 180);
    if (difference <= 30) return previous;
  }
  return COMPASS[Math.round(angle / 45) % 8];
}

export function attackFacingFor(facing: Facing, _horizontalSide = 1): AttackFacing {
  return facing;
}

/** Dodge follows the visible eight-way facing, including a released stick and minor analogue drift. */
export function dodgeFacingFor(dx: number, dy: number, previous: Facing): Facing {
  return Number.isFinite(dx) && Number.isFinite(dy) && dx * dx + dy * dy > 0.04
    ? movementFacing(dx, dy, previous, false) : previous;
}

/** Unit direction on the ground plane; apply the vertical projection when moving in world space. */
export function attackVector(facing: AttackFacing): { x: number; y: number } {
  if (facing === 'up') return { x: 0, y: -1 };
  if (facing === 'down') return { x: 0, y: 1 };
  const x = facing.includes('left') ? -1 : 1;
  if (facing === 'left' || facing === 'right') return { x, y: 0 };
  return { x: x * Math.SQRT1_2, y: (facing.startsWith('up') ? -1 : 1) * Math.SQRT1_2 };
}

/**
 * 정면(아래 방향) 공격의 사거리 판정: 적의 발이 캐릭터 발에서 지면 거리 reach 안쪽 앞에 있는지.
 * 화면 세로는 지면 거리 × verticalRatio로 줄어 보이므로 되돌려 잰다. (옆 범위는 insideAttackLane이 본다)
 * 뒷모습(위 방향) 공격은 dy의 부호를 뒤집어 넘겨 같은 판정을 쓴다.
 */
export function insideFrontReach(dy: number, reach: number, verticalRatio: number): boolean {
  return dy >= 0 && dy / verticalRatio <= reach;
}

/**
 * 아래 대각선 공격의 사거리 판정: 공격 자세가 4방향으로 통일되어 아래 대각선도 옆모습 자세로 그려지므로,
 * 옆으로 휘두르는 칼날이 대각선 앞쪽 아래의 적까지 내려가지 않는다. 정면처럼 판정 띠 안의 지면 거리 reach까지 맞힌다.
 * (옆 범위는 insideAttackLane이 본다)
 */
export function insideDiagonalReach(dx: number, dy: number, reach: number, verticalRatio: number): boolean {
  return dy >= 0 && Math.hypot(dx, dy / verticalRatio) <= reach;
}

/**
 * 위 대각선 3타 찌르기·반격 일섬의 사거리 판정: 수평 찌르기 자세가 위대각선 적의 몸통 아래로 지나쳐
 * 빗나가는 문제를 막기 위해 판정 띠 안의 지면 거리 reach까지 맞힌다.
 */
export function insideUpDiagonalReach(dx: number, dy: number, reach: number, verticalRatio: number): boolean {
  return dy <= 0 && Math.hypot(dx, dy / verticalRatio) <= reach;
}

/** Compare feet on the ground plane, not screen-space character overlap. */
export function insideAttackLane(dx: number, dy: number, direction: { x: number; y: number },
  halfWidth: number, verticalRatio: number): boolean {
  const length = Math.hypot(direction.x, direction.y * verticalRatio);
  if (length === 0) return false;
  const x = direction.x / length, y = direction.y * verticalRatio / length;
  return dx * x + dy * y >= 0 && Math.abs(-dx * y + dy * x) <= halfWidth;
}

/**
 * 8방향 공통 근접 베기·찌르기 지면 판정 (적 몸통 반지름 + 초근접 겹침 여유 포함):
 * - 저신장 몬스터(슬라임·늑대 등)가 올려베기 칼날 아래로 빠지거나,
 *   전진 돌진 직후 적 발 중심을 몇 px 스쳐 지나가 헛치는 문제를 근본적으로 막는다.
 */
export function insideMeleeArc(
  dx: number,
  dy: number,
  direction: { x: number; y: number },
  reach: number,
  halfWidth: number,
  bodyRadius: number,
  verticalRatio: number,
): boolean {
  const dirLen = Math.hypot(direction.x, direction.y);
  if (dirLen === 0) return false;
  const ux = direction.x / dirLen, uy = direction.y / dirLen;
  // 지면 좌표로 복원해 상하·대각선·좌우 사거리가 모두 체감과 일치하게 잰다.
  const gx = dx, gy = dy / verticalRatio;
  const forward = gx * ux + gy * uy;
  const perp = Math.abs(-gx * uy + gy * ux);
  const backGrace = Math.min(28, 12 + bodyRadius * 0.45);
  if (forward < -backGrace) return false;
  const effHalf = halfWidth + bodyRadius * 0.65;
  if (perp > effHalf) return false;
  const effReach = reach + bodyRadius * 0.65;
  return Math.hypot(Math.max(0, forward), perp * 0.7) <= effReach;
}

/** 3타 회전 대베기의 크기: 반지름(지면 거리), 사방이 다 맞는 안쪽 원의 비율, 바깥 고리가 덮는 앞쪽 각도(±도) */
export const SPIN_CLEAVE = { radius: 162, innerRatio: 0.52, halfAngleDeg: 130 } as const;

/**
 * 3타 돌진 회전 대베기 지면 판정 (크기는 SPIN_CLEAVE):
 * - 전방과 양옆, 근접 후측면까지 넓은 반경으로 휩쓸어 마무리 쾌감과 다수전 대응력을 높인다.
 */
export function insideSpinCleave(
  dx: number,
  dy: number,
  direction: { x: number; y: number },
  radius: number,
  bodyRadius: number,
  verticalRatio: number,
): boolean {
  const gx = dx, gy = dy / verticalRatio;
  const dist = Math.hypot(gx, gy);
  const effRadius = radius + bodyRadius * 0.65;
  if (dist > effRadius) return false;
  // 가까운 안쪽 원은 360° 전부 적중, 외곽에서는 뒤쪽 사각지대(약 100°)만 제외한다.
  if (dist <= effRadius * SPIN_CLEAVE.innerRatio) return true;
  const dirLen = Math.hypot(direction.x, direction.y);
  if (dirLen === 0) return true;
  const dot = (gx * (direction.x / dirLen) + gy * (direction.y / dirLen)) / dist;
  return dot >= Math.cos(SPIN_CLEAVE.halfAngleDeg * Math.PI / 180);
}

export function runFrame(facing: Facing, elapsedMs: number): string {
  const col = Math.floor(Math.max(0, elapsedMs) * RUN_FPS / 1000) % 6;
  if (facing === 'down') return `run-down-${col}`;
  if (facing === 'up') return `run-up-${col}`;
  if (facing === 'down-left' || facing === 'down-right') return `run-down-right-${col}`;
  if (facing === 'up-left' || facing === 'up-right') return `run-up-right-${col}`;
  return `run-right-${col}`;
}

export function heroFrame(action: HeroAction, facing: Facing, elapsedMs: number): string {
  const elapsed = Math.max(0, elapsedMs);
  if (action === 'death') {
    let pose = 0;
    while (pose < DEATH_POSE_STARTS.length - 1 && elapsed + 1e-6 >= DEATH_POSE_STARTS[pose + 1]) pose++;
    return `death-${pose}`;
  }
  const time = action.startsWith('attack') ? attackPoseTime(Number(action.at(-1)) - 1, elapsed) : elapsed;
  if (action === 'idle' || action === 'walk') {
    const column = action === 'walk' ? WALK_CYCLE[Math.floor(time * WALK_FPS / 1000) % 4] : 0;
    const diagonal = DIAGONALS.indexOf(facing);
    return diagonal >= 0 ? `diagonal-${diagonal * 4 + column}` : `walk-${DIRECTIONS.indexOf(facing) * 4 + column}`;
  }
  const six = sixPoseAttack(action, facing);
  if (six) {
    let idx = 0;
    while (idx < six.starts.length - 1 && time + 1e-6 >= six.starts[idx + 1]) idx++;
    const pose = six.poses[idx];
    const frame = `${six.frame}-${pose}`;
    return BACK_COMBO_TRANSITIONS[frame] ?? frame;
  }
  const starts = POSE_STARTS[action];
  let column = 0;
  // Accumulated 30/60fps deltas can be a fraction below the scene clock at a pose boundary.
  while (column < 3 && time + 1e-6 >= starts[column + 1]) column++;
  const row = action === 'dodge' ? 3 : Number(action.at(-1)) - 1;
  if (action === 'dodge' && (facing === 'up' || facing === 'down')) return `dodge-${facing}-${column}`;
  return `combat-${row * 4 + column}`;
}
