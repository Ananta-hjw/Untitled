/**
 * 버티기(포이즈): 보통 적이 연속으로 맞을 때 계속 움찔에 묶이지 않게 한다.
 *  - 공격 중이 아닌 보통 적은 맞으면 움찔한다(ENEMY.staggerMs). 그런데 앞 움찔에서 chainMs 안에 다시 맞는 일이
 *    이어져 staggerHits번 움찔하면, 그 뒤 armorMs 동안은 맞아도 움찔하지도 밀리지도 않고 공격을 시작할 수 있다.
 *  - 버티는 시간이 끝나면 처음부터 다시 센다. 앞 움찔에서 chainMs가 지나 맞아도 처음부터 센다.
 *  - 정예와 보스는 이 규칙과 상관없이 맞아도 움찔하지 않는다(GameScene.resolveEnemyHit).
 *  - 패링·저스트 회피·차지 패링의 경직은 이 규칙을 거치지 않는다.
 * Phaser를 쓰지 않아 tools/poise.test.mjs가 직접 검사한다.
 */
export const POISE = {
  /** 이만큼 연속으로 움찔하면 버틴다 */
  staggerHits: 2,
  /** 앞 움찔에서 이 시간 안에 다시 맞아야 연속으로 센다 (ms) */
  chainMs: 900,
  /** 버티는 시간 (ms): 이 동안은 맞아도 움찔하지 않는다 */
  armorMs: 1500,
} as const;

export interface PoiseState { count: number; lastAt: number; armorUntil: number }
export const FRESH_POISE: PoiseState = { count: 0, lastAt: -Infinity, armorUntil: -Infinity };

/** time에 맞았을 때 움찔하는지와 다음 상태 */
export function poiseHit(state: PoiseState, time: number): { stagger: boolean; state: PoiseState } {
  if (time < state.armorUntil) return { stagger: false, state };
  const count = time - state.lastAt <= POISE.chainMs ? state.count + 1 : 1;
  if (count > POISE.staggerHits) {
    return { stagger: false, state: { count: 0, lastAt: -Infinity, armorUntil: time + POISE.armorMs } };
  }
  return { stagger: true, state: { count, lastAt: time, armorUntil: state.armorUntil } };
}

/** 지금 버티는 중인지 */
export function poiseArmored(state: PoiseState, time: number): boolean {
  return time < state.armorUntil;
}
