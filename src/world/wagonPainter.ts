// 하얀 수레 호위(scenes/game/encounters/WagonEscort.ts)가 순례 협곡의 연출에 맡기는 그림의 약속. 타입만 담는다.
import type { WagonState } from '../combat/wagonEscort.ts';
import type { CartPose } from '../story/cartRide.ts';
import type { Point } from './maps.ts';

export interface WagonView {
  readonly pose: CartPose;
  readonly state: WagonState;
  /** 비탈에서 시온이 붙어 밀 자리 (비탈이 아니면 없다) */
  readonly pushSpot?: Point;
}

export interface WagonPainter {
  /** 이번 프레임의 수레. undefined면 호위가 끝나 연출이 제자리에 세운다. */
  roll(view: WagonView | undefined): void;
}
