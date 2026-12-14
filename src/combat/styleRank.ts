/**
 * 전투 스타일 랭크(D → C → B → A → S) 상태 머신 (Phaser 비의존 순수 모듈).
 *
 * 규칙:
 *  - 적 명중·대시 공격·정밀 패링·저스트 회피·반격 일섬·파쇄 일격·차지 패링·브레이크 일섬·공명 각성 등
 *    스타일리시한 행동을 이어 갈수록 게이지가 상승한다.
 *  - 직전과 다른 종류의 기술을 섞어 쓰면 다양성 보너스(+35%)가 붙고, 같은 일반 평타만 반복하면 점진적으로 둔화된다.
 *  - 일정 시간(decayDelayMs) 행동이 없으면 랭크가 서서히 감소하며, 막지 못하고 피격당하면 크게 하락한다.
 *  - A / S 랭크에서는 실질적인 전투 보상(피해량 보너스, 공명 충전 추가 조각, 음정 상승)을 얻는다.
 */

export type StyleRank = 'D' | 'C' | 'B' | 'A' | 'S';

export type StyleAction =
  | 'hit'
  | 'crit'
  | 'finisher'
  | 'dashStrike'
  | 'parry'
  | 'chainBreak'
  | 'justDodge'
  | 'counter'
  | 'shatter'
  | 'unbound'
  | 'breakFinisher'
  | 'resonance'
  | 'kill';

export interface StyleRankMeta {
  readonly rank: StyleRank;
  readonly threshold: number;
  readonly label: string;
  readonly color: string;
  readonly stroke: string;
  readonly accent: number;
  readonly decayPerSec: number;
  readonly damageScale: number;
  /** 처치할 때 더 얻는 공명 조각 (패링에는 붙지 않는다) */
  readonly bonusResonanceParts: number;
  readonly pitchSteps: number;
}

export const STYLE_MAX_SCORE = 300;
export const STYLE_DECAY_DELAY_MS = 2300;

export const STYLE_RANKS: readonly StyleRankMeta[] = [
  { rank: 'D', threshold: 16, label: '기세', color: '#d8d2c6', stroke: '#231b14', accent: 0xb6a892, decayPerSec: 12, damageScale: 1, bonusResonanceParts: 0, pitchSteps: 0 },
  { rank: 'C', threshold: 52, label: '예리', color: '#9ee6ff', stroke: '#0c2438', accent: 0x62cbf5, decayPerSec: 16, damageScale: 1, bonusResonanceParts: 0, pitchSteps: 1 },
  { rank: 'B', threshold: 102, label: '유려', color: '#a8f29c', stroke: '#103018', accent: 0x6ce078, decayPerSec: 21, damageScale: 1, bonusResonanceParts: 0, pitchSteps: 2 },
  { rank: 'A', threshold: 162, label: '압도', color: '#ffe072', stroke: '#3d1c04', accent: 0xffc63d, decayPerSec: 26, damageScale: 1.05, bonusResonanceParts: 1, pitchSteps: 3 },
  { rank: 'S', threshold: 230, label: '절정', color: '#fff3a8', stroke: '#5a1208', accent: 0xff7846, decayPerSec: 32, damageScale: 1.1, bonusResonanceParts: 1, pitchSteps: 4 },
] as const;

export const STYLE_ACTION_POINTS: Record<StyleAction, number> = {
  hit: 11,
  crit: 15,
  finisher: 19,
  dashStrike: 22,
  parry: 28,
  chainBreak: 38,
  justDodge: 30,
  counter: 34,
  shatter: 34,
  unbound: 44,
  breakFinisher: 48,
  resonance: 26,
  kill: 16,
};

export interface StyleRankState {
  score: number;
  lastActionAt: number;
  lastAction?: StyleAction;
  repeatCount: number;
}

export interface StyleRankSnapshot {
  readonly rank: StyleRank;
  readonly meta: StyleRankMeta;
  /** 현재 랭크 구간 내부 진행도(0~1) */
  readonly progress: number;
  readonly score: number;
}

export function createStyleRank(): StyleRankState {
  return { score: 0, lastActionAt: -Infinity, lastAction: undefined, repeatCount: 0 };
}

export function styleRankMeta(rank: StyleRank): StyleRankMeta {
  return STYLE_RANKS.find((entry) => entry.rank === rank) ?? STYLE_RANKS[0];
}

/** 점수에 해당하는 스타일 랭크. D 기준 미만이면 undefined. */
export function styleRankOf(score: number): StyleRank | undefined {
  if (score < STYLE_RANKS[0].threshold) return undefined;
  let current: StyleRank = STYLE_RANKS[0].rank;
  for (const entry of STYLE_RANKS) {
    if (score >= entry.threshold) current = entry.rank;
  }
  return current;
}

/** 현재 랭크 구간 안에서의 채움 비율(0~1). */
export function styleRankProgress(score: number): number {
  const rank = styleRankOf(score);
  if (!rank) return 0;
  const idx = STYLE_RANKS.findIndex((entry) => entry.rank === rank);
  const start = STYLE_RANKS[idx].threshold;
  const end = idx + 1 < STYLE_RANKS.length ? STYLE_RANKS[idx + 1].threshold : STYLE_MAX_SCORE;
  if (end <= start) return 1;
  return Math.max(0, Math.min(1, (score - start) / (end - start)));
}

export function styleSnapshot(state: StyleRankState): StyleRankSnapshot | undefined {
  const rank = styleRankOf(state.score);
  if (!rank) return undefined;
  return {
    rank,
    meta: styleRankMeta(rank),
    progress: styleRankProgress(state.score),
    score: state.score,
  };
}

/**
 * 스타일리시 행동을 반영한다. 직전 행동과 다르면 다양성 보너스(+35%)를 주고,
 * 같은 기본 타격('hit')만 연속 반복할 때는 점진적으로 점수를 줄여 기술 조합을 장려한다.
 */
export function addStyleAction(
  state: StyleRankState,
  action: StyleAction,
  now: number,
  multiplier = 1,
): { state: StyleRankState; rankedUp: boolean; rank: StyleRank | undefined } {
  const prevRank = styleRankOf(state.score);
  const same = state.lastAction === action;
  const repeatCount = same ? state.repeatCount + 1 : 0;
  let scale = Math.max(0.25, multiplier);
  if (state.lastAction !== undefined && !same) {
    scale *= 1.35;
  } else if (same && action === 'hit') {
    scale *= Math.max(0.45, 1 - repeatCount * 0.14);
  }
  const gain = STYLE_ACTION_POINTS[action] * scale;
  const score = Math.min(STYLE_MAX_SCORE, state.score + gain);
  const next: StyleRankState = { score, lastActionAt: now, lastAction: action, repeatCount };
  const nextRank = styleRankOf(score);
  const prevIdx = prevRank ? STYLE_RANKS.findIndex((e) => e.rank === prevRank) : -1;
  const nextIdx = nextRank ? STYLE_RANKS.findIndex((e) => e.rank === nextRank) : -1;
  return { state: next, rankedUp: nextIdx > prevIdx, rank: nextRank };
}

/** 일정 시간(STYLE_DECAY_DELAY_MS) 행동이 없으면 스타일 게이지가 부드럽게 줄어든다. */
export function stepStyleRank(state: StyleRankState, now: number, dtSec: number): StyleRankState {
  if (state.score <= 0 || dtSec <= 0) return state;
  if (Number.isFinite(state.lastActionAt) && now - state.lastActionAt < STYLE_DECAY_DELAY_MS) return state;
  const rank = styleRankOf(state.score);
  const rate = rank ? styleRankMeta(rank).decayPerSec : STYLE_RANKS[0].decayPerSec;
  const score = Math.max(0, state.score - rate * dtSec);
  if (score === 0) return createStyleRank();
  return { ...state, score };
}

/** 막지 못하고 피격당하면 스타일 랭크가 크게 깎인다(강피격 시 더 크게 하락). */
export function hurtStyleRank(state: StyleRankState, heavy = false): StyleRankState {
  if (state.score <= 0) return state;
  const dropRatio = heavy ? 0.65 : 0.45;
  const nextScore = Math.max(0, state.score * (1 - dropRatio) - (heavy ? 24 : 12));
  if (nextScore < STYLE_RANKS[0].threshold) return createStyleRank();
  return { ...state, score: nextScore, repeatCount: 0 };
}

/** 스타일 랭크에 따른 공격 피해 보너스 배율(A: 1.05배, S: 1.10배). */
export function styleDamageScale(rank: StyleRank | undefined): number {
  return rank ? styleRankMeta(rank).damageScale : 1;
}

/** 스타일 랭크 A·S에서 적을 쓰러뜨릴 때 추가로 얻는 공명 조각 수 (패링의 충전량은 바꾸지 않는다). */
export function styleResonanceBonusParts(rank: StyleRank | undefined): number {
  return rank ? styleRankMeta(rank).bonusResonanceParts : 0;
}

/** 타격·휘두르기 음정 상승에 넘길 스타일 단계 값(0~4). */
export function stylePitchSteps(rank: StyleRank | undefined): number {
  return rank ? styleRankMeta(rank).pitchSteps : 0;
}
