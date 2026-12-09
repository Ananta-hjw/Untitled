// 맵 연출의 약속 (docs/refactor-plan.md 3-2). 타입만 담는다.
//
// 맵 하나에서만 쓰는 연출(그림, 이야기 몬스터, 출구 막기 …)은 GameScene에 `if (this.mapId === …)`로 넣지 않고,
// StageDefinition을 만들어 world/stages/registry.ts의 그 맵 목록에 등록한다. 장면은 StageHost를 거쳐
// 등록된 연출을 차례로 부르기만 한다.
//
// 생명주기 (장면이 맵에 들어올 때마다 새로 만든다)
//   active?  → 이 맵·퀘스트 상태에서 쓸지 (preload 전에 한 번 정한다)
//   preload? → 그림 불러오기
//   create   → 연출 객체 만들기 (장면의 create 중 맵을 그린 뒤)
//   sync?    → 퀘스트가 바뀔 때마다 (refreshQuests)
//   update?  → 매 프레임 게임 시계로 (dt는 초)
//   exitBlock? → 이 맵의 출구를 막는다면 그 까닭
//   destroy? → 장면이 끝날 때 (scene.restart 포함)
import type Phaser from 'phaser';
import type { StageContext } from '../../scenes/game/GameContext';
import type { QuestState } from '../../story/quests';
import type { MapExit, MapId } from '../maps';

export interface MapStage {
  sync?(quests: QuestState): void;
  update?(now: number, dt: number): void;
  exitBlock?(exit: MapExit, quests: QuestState): string | undefined;
  destroy?(): void;
}

/**
 * T는 create가 돌려주는 연출의 모양이다. 장면이 아직 연출 안의 것을 직접 써야 할 때(옮기는 중인 싸움 코드 등)
 * StageHost.get(정의)로 같은 타입을 돌려받는다. 장면이 쓰지 않는 연출은 그냥 MapStage로 둔다.
 */
export interface StageDefinition<T extends MapStage = MapStage> {
  /** 지문·디버그용 이름 (예: 'east-pass-scenery') */
  readonly id: string;
  active?(quests: QuestState, mapId: MapId): boolean;
  preload?(scene: Phaser.Scene, quests: QuestState, mapId: MapId): void;
  create(ctx: StageContext): T;
}

/** 맵 id → 그 맵의 연출 목록 (등록 순서대로 부른다) */
export type StageRegistry = Partial<Record<MapId, readonly StageDefinition<MapStage>[]>>;
