/**
 * 눈더미 두더지 (4장 메인 2 전령 초소, docs/story-chapter4.md "4장의 일반 몬스터"): 2장 진흙 아가리의 파고들기를 작게 줄인 하급 몬스터.
 *
 *  - 멀리(minDistance~maxDistance) 있고 쉴 차례가 끝났으면 눈 속으로 파고든다(sink). 파고든 동안은 칼이 닿지 않는다.
 *  - 눈더미가 부풀며 주인공 발밑까지 기어 오고(travel), 그 자리에 눈이 부풀어 튀어나올 범위를 알린다(mark).
 *  - 튀어나온다(rise): 범위(rx × ry 타원) 안이면 맞는다. 바닥에서 솟는 공격이라 패링도 차지 패링도 받지 않는다.
 *    구르기 무적이나 범위 밖으로 빠져 피한다.
 *  - 가까우면 보통 몬스터처럼 앞발로 할퀸다(정밀 패링으로 막힌다).
 * 한 번에 기술 하나: 파고드는 동안에는 할퀴지 않는다.
 *
 * Phaser를 쓰지 않아 tools/snow-mole.test.mjs가 직접 불러 검사한다.
 */
export const SNOW_MOLE = {
  /** 이만큼 떨어져 있어야 파고든다 (가까우면 할퀸다) */
  minDistance: 230,
  /** 너무 멀면 파고들지 않고 다가온다 */
  maxDistance: 720,
  /** 처음 본 뒤 첫 파고들기까지 */
  firstMs: 1600,
  /** 튀어나온 뒤 다음 파고들기까지 */
  cooldownMs: 5600,
  sinkMs: 360,
  travelSpeed: 290,
  /** 기어 오는 가장 긴 시간: 그 안에 못 닿으면 그 자리에서 튀어나온다 */
  travelMs: 1700,
  arriveDistance: 26,
  /** 튀어나오기 전 눈이 부푸는 시간 (이때 피한다) */
  telegraphMs: 640,
  /** 튀어나온 뒤 그림이 다 나올 때까지 */
  riseMs: 380,
  recoverMs: 760,
  rx: 92,
  ry: 46,
  damageScale: 1.15,
  /** 맞으면 밀려나는 세기 (보통 맞기의 배수) */
  push: 1.3,
} as const;

export type BurrowPhase = 'sink' | 'travel' | 'mark' | 'rise';

/** 파고들지 */
export function wantsBurrow(distance: number, now: number, readyAt: number): boolean {
  return now >= readyAt && distance >= SNOW_MOLE.minDistance && distance <= SNOW_MOLE.maxDistance;
}

/** 다 기어 왔는지 (시간이 다 됐거나 발밑에 닿았다) */
export function burrowArrived(elapsedMs: number, distance: number): boolean {
  return elapsedMs >= SNOW_MOLE.travelMs || distance <= SNOW_MOLE.arriveDistance;
}

/** (x, y)가 (cx, cy)에서 튀어나오는 범위 안인지 */
export function insidePop(cx: number, cy: number, x: number, y: number): boolean {
  const nx = (x - cx) / SNOW_MOLE.rx, ny = (y - cy) / SNOW_MOLE.ry;
  return nx * nx + ny * ny <= 1;
}
