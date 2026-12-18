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
 * 4방향(옆·정면·뒷면) 1·2·3타 6자세 원화 + 묵직하고 자연스러운 검격 완급 타이밍:
 * - 1·2타 예비(0→2)가 30~40ms씩 여유 있게 이어져,
 *   칼을 빼고 몸을 실어 휘두르는 원화 동작이 매끄럽게 눈에 들어온다.
 * - 3타는 166ms 스프링 압축 뒤 전방 관통 찌르기로 묵직하게 마무리한다.
 * - 타격 후 잔심(4)은 followPause로 찰나 각인시킨 뒤 이동 입력으로 즉시 복귀 캔슬된다.
 */
const SIDE_SIX = {
  attack1: { frame: 'attack-side6', starts: [0, 34, 72, 110, 178, 268] },
  attack2: { frame: 'attack2-side6', starts: [0, 30, 64, 98, 166, 250] },
  attack3: { frame: 'attack3-side6', starts: [0, 42, 100, 166, 248, 336] },
} as const;

/** 정면 6자세: 같은 완급 타이밍을 공유한다. */
const FRONT_SIX = {
  attack1: { frame: 'attack-front6', starts: SIDE_SIX.attack1.starts },
  attack2: { frame: 'attack2-front6', starts: SIDE_SIX.attack2.starts },
  attack3: { frame: 'attack3-front6', starts: SIDE_SIX.attack3.starts },
} as const;

/** 위쪽은 타격 시각을 공유하고 1·2타의 복귀 자세를 다음 입력 가능 시각 전에 보여 준다. */
const BACK_SIX = {
  attack1: { frame: 'attack-back6', starts: [0, 34, 72, 110, 178, 248] },
  attack2: { frame: 'attack2-back6', starts: [0, 30, 64, 98, 166, 232] },
  attack3: { frame: 'attack3-back6', starts: SIDE_SIX.attack3.starts },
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
  if (six) return six.starts[3];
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
    let pose = 0;
    while (pose < six.starts.length - 1 && time + 1e-6 >= six.starts[pose + 1]) pose++;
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
