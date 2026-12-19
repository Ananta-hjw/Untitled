/**
 * 정예·보스 노란색 게이지(태세/기절 게이지) 계산 (Phaser 비의존 순수 모듈 — tools/stagger.test.mjs가 직접 검사한다).
 *
 * 규칙:
 *  - 정예와 보스만 노란색 게이지를 가진다 (1장 보스 부식의 집행자 = 15, 일반 정예 = 몬스터별 설정 또는 기본 10).
 *  - 정밀 패링 기운이 모인 일반 칼질로 맞힐 때 단수 구간만큼 닳는다: 1~4단 −1, 5~6단 −2, 7단 −3 (0단·회피 일섬은 0).
 *  - 보스·정예의 연타 마지막 타를 정밀 패링으로 파훼(연속 패링 파훼)하면 추가로 chainBreakDamage(2)만큼 닳는다.
 *  - 게이지가 0이 되면 기절(stunMs, 정예·보스 공통 2500ms)하며, 기절 중 받는 피해가 stunDamageScale(1.2배)이 된다.
 *    기절이 끝나면 게이지가 최대치로 다시 찬다.
 *  - 정밀 패링이 모인 공격에 맞지 않은 시간이 regenDelayMs(15초)를 넘기면,
 *    그 이후부터 regenIntervalMs(2초)마다 regenAmount(1)씩 최대치까지 회복된다.
 */
export const STAGGER = {
  /** 1장 보스(부식의 집행자) 기본 노란색 게이지 최대치 */
  bossMax: 15,
  /** 별도 지정이 없는 일반 정예 몬스터의 기본 노란색 게이지 최대치 */
  defaultEliteMax: 10,
  /** 정밀 패링 흡수 단수별 게이지 감소량 (0단: 0, 1~4단: 1, 5~6단: 2, 7단: 3) */
  damageByTier: [0, 1, 1, 1, 1, 2, 2, 3] as const,
  /** 보스·정예 연속 패링 파훼(chainBreak) 시 노란색 게이지 추가 감소량 */
  chainBreakDamage: 2,
  /** 게이지가 0이 되었을 때 기절 지속 시간(게임 시계 ms, 정예·보스 공통 2.5초) */
  stunMs: 2500,
  /** 기절 상태의 적이 받는 피해 배율 (1.2배) */
  stunDamageScale: 1.2,
  /** 정밀 패링이 모인 공격을 맞지 않은 뒤 회복이 시작되기까지의 대기 시간(게임 시계 ms) */
  regenDelayMs: 15000,
  /** 대기 시간 이후 게이지가 1씩 차는 간격(게임 시계 ms) */
  regenIntervalMs: 2000,
  /** 회복 틱당 회복량 */
  regenAmount: 1,
} as const;

export interface StaggerState {
  readonly max: number;
  current: number;
  /** 마지막 정밀 패링 공격 피격 이후 경과 시간(게임 시계 ms, regenDelayMs에서 상한) */
  idleMs: number;
  /** regenDelayMs 경과 이후 다음 회복 틱까지 쌓인 시간(ms) */
  regenCarryMs: number;
  /** 남은 기절 시간(게임 시계 ms). 0보다 크면 기절 중 */
  stunLeftMs: number;
  /** 이번 기절에서 브레이크 일섬(처형 일격)을 이미 사용했는지 */
  breakConsumed?: boolean;
}

export interface StaggerHitResult {
  /** 실제로 줄어든 게이지 양 */
  lost: number;
  /** 이번 타격으로 게이지가 0이 되어 기절이 발동했는지 */
  broke: boolean;
}

export interface StaggerStepResult {
  /** 이번 스텝에서 기절이 끝나며 게이지가 가득 찼는지 */
  recoveredFromStun: boolean;
  /** 이번 스텝에서 자연 회복된 게이지 양 */
  regenerated: number;
}

export function createStagger(max: number): StaggerState {
  const safeMax = Math.max(1, Math.floor(max));
  return { max: safeMax, current: safeMax, idleMs: 0, regenCarryMs: 0, stunLeftMs: 0, breakConsumed: false };
}

/** 정밀 패링 흡수 단수에 따른 노란색 게이지 감소량 (0단: 0, 1~4단: 1, 5~6단: 2, 7단: 3) */
export function staggerDamageForTier(tier: number): number {
  const i = Math.max(0, Math.min(STAGGER.damageByTier.length - 1, Math.floor(tier)));
  return STAGGER.damageByTier[i];
}

export function isStaggerStunned(state: StaggerState): boolean {
  return state.stunLeftMs > 0;
}

/** 현재 기절 상태에서 아직 브레이크 일섬(처형 일격)을 쓰지 않아 발동할 수 있는지 */
export function canBreakExecute(state: StaggerState | undefined): boolean {
  return state !== undefined && state.stunLeftMs > 0 && !state.breakConsumed;
}

/**
 * 이번 기절의 브레이크 일섬을 소모한다.
 * 태세 게이지는 바로 채우지 않고 기절이 끝나 깨어날 때(stepStagger) 비로소 최대치로 복구한다.
 */
export function consumeBreakExecute(state: StaggerState): boolean {
  if (!canBreakExecute(state)) return false;
  state.breakConsumed = true;
  return true;
}

export function isStaggerRegenerating(state: StaggerState): boolean {
  return state.stunLeftMs <= 0 && state.current < state.max && state.idleMs >= STAGGER.regenDelayMs;
}

export function staggerStunRatio(state: StaggerState, stunMs = STAGGER.stunMs): number {
  if (state.stunLeftMs <= 0 || stunMs <= 0) return 0;
  return Math.max(0, Math.min(1, state.stunLeftMs / stunMs));
}

/** 기절 중인 적은 받는 피해가 stunDamageScale(1.2배)이 된다. */
export function staggerDamageMultiplier(state: StaggerState | undefined): number {
  return state && isStaggerStunned(state) ? STAGGER.stunDamageScale : 1;
}

/**
 * 노란색 게이지를 amount만큼 직접 깎는다 (정밀 패링 흡수 공격·연속 패링 파훼 공용).
 * - preventBreak가 true이면(예: 2페이즈 포효 전환 동시 타격) 0으로 깨뜨리지 않고 1을 남긴다.
 * - 이미 기절 중이거나 amount <= 0이면 아무 변화도 없다.
 */
export function applyStaggerAmount(
  state: StaggerState,
  amount: number,
  options?: { preventBreak?: boolean; stunMs?: number },
): StaggerHitResult {
  if (state.stunLeftMs > 0) return { lost: 0, broke: false };
  const dmg = Math.max(0, Math.floor(amount));
  if (dmg <= 0) return { lost: 0, broke: false };

  const prev = state.current;
  const floor = options?.preventBreak ? 1 : 0;
  const next = Math.max(floor, prev - dmg);
  const lost = prev - next;
  state.current = next;
  state.idleMs = 0;
  state.regenCarryMs = 0;

  if (next === 0) {
    state.stunLeftMs = options?.stunMs ?? STAGGER.stunMs;
    state.breakConsumed = false;
    return { lost, broke: true };
  }
  return { lost, broke: false };
}

/** 정밀 패링이 모인 공격에 맞았을 때 단수(1·2·3단)만큼 노란색 게이지를 깎는다. */
export function applyStaggerHit(
  state: StaggerState,
  absorbTier: number,
  options?: { preventBreak?: boolean; stunMs?: number },
): StaggerHitResult {
  return applyStaggerAmount(state, staggerDamageForTier(absorbTier), options);
}

/**
 * 게임 시계 dtMs만큼 노란색 게이지 상태를 갱신한다.
 * - 기절 중이면 남은 기절 시간을 줄이고, 0이 되는 순간 최대치로 복구한다.
 * - 기절 중이 아니고 최대치 미만이면(paused가 아닐 때) 15초 뒤부터 2초마다 1씩 회복한다.
 */
export function stepStagger(
  state: StaggerState,
  dtMs: number,
  paused = false,
): StaggerStepResult {
  if (dtMs <= 0) return { recoveredFromStun: false, regenerated: 0 };

  if (state.stunLeftMs > 0) {
    state.stunLeftMs = Math.max(0, state.stunLeftMs - dtMs);
    if (state.stunLeftMs === 0) {
      state.current = state.max;
      state.idleMs = 0;
      state.regenCarryMs = 0;
      state.breakConsumed = false;
      return { recoveredFromStun: true, regenerated: 0 };
    }
    return { recoveredFromStun: false, regenerated: 0 };
  }

  if (paused || state.current >= state.max) {
    return { recoveredFromStun: false, regenerated: 0 };
  }

  let remaining = dtMs;
  if (state.idleMs < STAGGER.regenDelayMs) {
    const need = STAGGER.regenDelayMs - state.idleMs;
    if (remaining <= need) {
      state.idleMs += remaining;
      return { recoveredFromStun: false, regenerated: 0 };
    }
    state.idleMs = STAGGER.regenDelayMs;
    remaining -= need;
  }

  state.regenCarryMs += remaining;
  const ticks = Math.floor(state.regenCarryMs / STAGGER.regenIntervalMs);
  if (ticks <= 0) return { recoveredFromStun: false, regenerated: 0 };

  const add = Math.min(state.max - state.current, ticks * STAGGER.regenAmount);
  state.current += add;
  state.regenCarryMs -= ticks * STAGGER.regenIntervalMs;
  if (state.current >= state.max) {
    state.idleMs = 0;
    state.regenCarryMs = 0;
  }
  return { recoveredFromStun: false, regenerated: add };
}

/** 기절 취소·리스폰 등으로 게이지를 최대치로 되돌린다. */
export function resetStagger(state: StaggerState): void {
  state.current = state.max;
  state.idleMs = 0;
  state.regenCarryMs = 0;
  state.stunLeftMs = 0;
  state.breakConsumed = false;
}
