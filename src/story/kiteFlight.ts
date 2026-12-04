/**
 * 서브 퀘스트 9 "다시 나는 연"의 연 날리기 규칙 (Phaser 없음, tools/kite-flight.test.mjs).
 *
 * 누르고 있으면 줄을 당기고, 떼면 줄을 푼다.
 *  - 바람이 불 때 당기면 연이 높이 오른다. 바람이 셀수록 빨리 오르지만 줄도 빨리 팽팽해진다.
 *  - 바람이 잔잔할 때 당기면 거의 오르지 않고 줄만 팽팽해진다.
 *  - 줄을 풀면 팽팽함이 풀린다. 그동안 잔잔하면 연이 조금씩 내려앉고, 돌풍이면 저절로 조금 오른다.
 *  - 줄이 끝까지 팽팽해지면 연이 휘청이며 뚝 떨어진다(줄은 끊어지지 않는다).
 * 연이 목표 높이에 닿으면 성공, 제한 시간이 지나면 다시 해 본다.
 */

export type Wind = 'calm' | 'breeze' | 'gust';

export const KITE = {
  durationMs: 45000,
  /** 바람 세기 (오르는 힘) */
  strength: { calm: 0, breeze: 0.5, gust: 1 } as Record<Wind, number>,
  /** 당길 때 초당 오르는 높이: base + perWind × 바람 */
  pullRise: { base: 0.02, perWind: 0.34 },
  /** 당길 때 초당 팽팽해지는 정도: base + perWind × 바람 */
  pullTension: { base: 0.4, perWind: 0.75 },
  /** 풀 때 초당 풀리는 팽팽함 */
  slackRelease: 0.7,
  /** 풀고 있을 때 초당 높이 변화 */
  slackDrift: { calm: -0.07, breeze: -0.01, gust: 0.03 } as Record<Wind, number>,
  /** 줄이 끝까지 팽팽해지면: 떨어지는 높이와 남는 팽팽함 */
  dip: { height: 0.18, tension: 0.4 },
  /** 처음 높이 (핀이 막 띄운 연) */
  startHeight: 0.12,
  /** 돌풍이 오기 전 미리 보이는 시간 (강 위 바람결) */
  gustWarnMs: 700,
};

/** 바람이 바뀌는 차례 (되풀이한다). 늘 같은 순서라 몇 번 해 보면 바람을 읽을 수 있다. */
export const WIND_CYCLE: ReadonlyArray<{ wind: Wind; ms: number }> = [
  { wind: 'calm', ms: 1600 },
  { wind: 'breeze', ms: 2200 },
  { wind: 'gust', ms: 1500 },
  { wind: 'breeze', ms: 1400 },
  { wind: 'calm', ms: 2000 },
  { wind: 'gust', ms: 1800 },
  { wind: 'breeze', ms: 1800 },
];
const CYCLE_MS = WIND_CYCLE.reduce((sum, w) => sum + w.ms, 0);

/** t(ms)의 바람과, 다음 바람까지 남은 시간 */
export function windAt(t: number): { wind: Wind; left: number; next: Wind } {
  let at = ((t % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  for (let i = 0; i < WIND_CYCLE.length; i++) {
    const w = WIND_CYCLE[i];
    if (at < w.ms) return { wind: w.wind, left: w.ms - at, next: WIND_CYCLE[(i + 1) % WIND_CYCLE.length].wind };
    at -= w.ms;
  }
  return { wind: WIND_CYCLE[0].wind, left: WIND_CYCLE[0].ms, next: WIND_CYCLE[1].wind };
}

/** 곧 돌풍이 온다 (강 위 바람결로 미리 보여 준다) */
export function gustComing(t: number): boolean {
  const w = windAt(t);
  return w.wind !== 'gust' && w.next === 'gust' && w.left <= KITE.gustWarnMs;
}

export interface KiteState {
  /** 지난 시간 ms */
  t: number;
  /** 연의 높이 0..1 (1이면 성공) */
  height: number;
  /** 줄의 팽팽함 0..1 */
  tension: number;
  /** 줄이 너무 팽팽해 연이 떨어진 횟수 */
  dips: number;
  /** 마지막으로 떨어진 때 (그림의 휘청임) */
  dipAt?: number;
  result?: 'success' | 'timeout';
}

export function startKite(): KiteState {
  return { t: 0, height: KITE.startHeight, tension: 0, dips: 0 };
}

/** dtMs만큼 흐른다. pulling이면 줄을 당기는 중이다. */
export function stepKite(state: KiteState, dtMs: number, pulling: boolean): KiteState {
  if (state.result) return state;
  const dt = dtMs / 1000;
  const t = state.t + dtMs;
  const wind = windAt(state.t).wind;
  const w = KITE.strength[wind];
  let { height, tension, dips, dipAt } = state;
  if (pulling) {
    height += (KITE.pullRise.base + KITE.pullRise.perWind * w) * dt;
    tension += (KITE.pullTension.base + KITE.pullTension.perWind * w) * dt;
  } else {
    tension -= KITE.slackRelease * dt;
    height += KITE.slackDrift[wind] * dt;
  }
  if (tension >= 1) {
    height -= KITE.dip.height;
    tension = KITE.dip.tension;
    dips += 1;
    dipAt = t;
  }
  height = Math.min(1, Math.max(0, height));
  tension = Math.min(1, Math.max(0, tension));
  const result = height >= 1 ? 'success' : t >= KITE.durationMs ? 'timeout' : undefined;
  return { t, height, tension, dips, dipAt, result };
}
