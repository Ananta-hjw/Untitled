// 눈보라 고개의 싸움 그림 약속 (4장 메인 3 「서리 수레」). 타입만 담는다.
// 눈사태 길(scenes/game/encounters/AvalancheRoad.ts)과 하겔의 시험(scenes/game/encounters/HagelTrial.ts)은 Phaser를 쓰지 않으므로,
// 매 프레임 지금 모습(…View)을 넘기기만 하고 그리는 것은 맵 연출(world/stages/blizzardPass.ts)이 한다.
import type { HagelCast, RisenWall } from '../combat/hagelTrial.ts';
import type { Point } from './maps.ts';

/** 눈사태 길의 지금 모습 */
export interface AvalancheView {
  readonly now: number;
  /** 행렬의 앞 수레 (발 위치) */
  readonly cart: Point;
  /** 눈에 묻혀 파내는 중 */
  readonly buried: boolean;
  /** 지금 넘어야 할 자리 (0~2) */
  readonly zone: number;
  /** 예고가 찬 정도 (0~1, 예고가 아니면 0) */
  readonly warning: number;
  /** 눈더미가 내려온 정도 (0~1, 내려오는 중이 아니면 0) */
  readonly falling: number;
  /** 쏟아져 길에 남은 눈더미 (자리와 쌓인 뒤 흐른 ms) */
  readonly piles: readonly { readonly zone: number; readonly age: number }[];
}

/** 하겔의 시험의 지금 모습 */
export interface TrialView {
  readonly now: number;
  /** 하겔의 발 위치와 보는 쪽 */
  readonly hagel: Point;
  readonly facing: Point;
  /** 쓰는 기술과 흐른 ms */
  readonly cast?: HagelCast;
  readonly elapsed: number;
  readonly wall?: RisenWall;
  /** 성벽에서 방출한 파동은 시전 상태가 끝나도 잠깐 남는다. */
  readonly wallWave?: { readonly at: number; readonly origin: Point; readonly facing: Point };
  /** 수레에 닿은 횟수 */
  readonly cartHits: number;
  /** 마지막 일격을 드는 정도 (0~1, 아니면 undefined): 수레 앞의 표시가 함께 보인다 */
  readonly final?: number;
  /** 다시 걸기 전 (수레가 금 간 채 흐려진다) */
  readonly failed: boolean;
}

export interface BlizzardPainter {
  /** 눈사태 길 (없으면 지운다) */
  avalanche(view: AvalancheView | undefined): void;
  /** 하겔의 시험 (없으면 지운다) */
  trial(view: TrialView | undefined): void;
  /** 서리 수레가 서리가 되어 흩어진다 (몸으로 막아선 연출) */
  crumbleFrostCart(now: number): void;
}
