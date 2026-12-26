// 방패선(scenes/game/encounters/ShieldLine.ts)이 벽 밑 길의 연출에 맡기는 그림의 약속. 타입만 담는다.
import type { ShieldOrder } from '../combat/shieldLine.ts';
import type { Point } from './maps.ts';

export interface ShieldView {
  /** 구령이 정한 자리. 없으면 기사들은 제자리로 돌아간다 */
  readonly mark?: Point;
  /** 구령을 부른 뒤 떼가 닿기까지 찬 만큼 (0~1) */
  readonly urgency: number;
  readonly order?: ShieldOrder;
  /** 구르미 떼가 지나간 만큼 (0~1). 지나가지 않으면 없다 */
  readonly rush?: number;
}

export interface ShieldPainter {
  /** 이번 프레임의 방패선. undefined면 거둔다. */
  line(view: ShieldView | undefined, now: number): void;
  cut?(now: number): void;
}
