// 병실의 손님(scenes/game/encounters/WardVisitor.ts)이 병실의 연출에 맡기는 그림의 약속. 타입만 담는다.
import type { PetalWall, Snore } from '../combat/wardVisitor.ts';

export interface WardView {
  readonly walls: readonly PetalWall[];
  /** 막 피어나는 벽: 비울 줄과 핀 만큼(0~1) */
  readonly gathering?: { readonly gap: number; readonly bloom: number };
  readonly snore: Snore;
}

export interface WardPainter {
  /** 이번 프레임의 꽃잎 벽과 코 고는 소리. undefined면 거둔다. */
  petals(view: WardView | undefined, now: number): void;
  /** 낯선 이가 사라지고 등불을 든 미렐이 들어선다 */
  visitorLeaves(): void;
}
