/** 옛 갱도의 무대(world/stages/oldMine.ts)가 「천장이 버티는 동안」(encounters/CeilingHold.ts)에 내주는 것. 타입만 담는다. */
export interface CeilingView {
  /** 연 더미의 수 */
  readonly opened: number;
  /** 카이렌의 셈 (0~1): 커질수록 천장이 떨린다 */
  readonly strain: number;
  /** 지금 더미의 돌 하나를 파쇄 일격으로 쳤다 */
  strike(stone: number): void;
}
export interface MinePainter {
  /** 이번 프레임의 천장. undefined면 버티기가 끝났거나 아직이다 */
  ceiling(view: CeilingView | undefined): void;
  /** 받침돌이 깨진 그 순간에만 더미 붕괴를 재생한다. */
  collapse(index: number, now: number): void;
  /** 셋째 더미를 열고 석공들을 갱도 어귀 쪽으로 보낸다. */
  evacuate(now: number): void;
  readonly evacuating: boolean;
}
