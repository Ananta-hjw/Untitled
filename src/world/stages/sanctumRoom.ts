import type { Interactable } from '../interactables';
import type { Obstacle } from '../obstacles';

/** 안쪽 성소의 퍼즐 방 하나를 그리고 다루는 화면 (world/stages/northSanctum.ts가 모아 돌린다). */
export interface SanctumRoomView {
  /** 지금 길을 막는 것들. 바뀌면 onMoved로 알린다. */
  readonly obstacles: readonly Obstacle[];
  readonly liveSpots: readonly Interactable[];
  /** 자기 자리면 처리하고 true */
  use(spotId: string): boolean;
  update(stepMs: number): void;
  destroy(): void;
}

export const actSpot = (id: string, x: number, y: number, button: string, marker: string, radius = 80, markerHeight = 120): Interactable =>
  ({ id: `sanctum-${id}`, x, y, radius, markerHeight, act: { button, marker } });
