// 갈대밭 늪에서 도망치는 장면의 그림 약속 (2장 퀘스트 12). 타입만 담는다.
// 규칙과 진행(scenes/game/encounters/SwampEscape.ts)은 Phaser를 쓰지 않으므로 매 프레임 지금 모습을 넘기기만 하고,
// 그리는 것은 맵 연출(world/stages/reedSwamp.ts)이 한다.
import type { MawPhase } from '../story/swampEscape.ts';
import type { Point } from './maps.ts';

export interface SwampEscapeView {
  readonly now: number;
  /** 추를 멘 주인공 (추가 아직 진흙에 놓여 있으면 undefined) */
  readonly carrier?: Point;
  readonly maw?: { readonly at: Point; readonly phase: MawPhase; readonly progress: number };
  /** 풀더미마다 눌린 정도 (0~1, 1이면 가라앉았다) */
  readonly ground: readonly number[];
}

export interface SwampPainter {
  /** undefined면 걷어 낸다 */
  escape(view: SwampEscapeView | undefined): void;
}
