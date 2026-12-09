// 장면이 연출 객체에 건네는 좁은 인터페이스들 (docs/refactor-plan.md 3-1).
// 연출 객체는 GameScene 전체가 아니라 여기 적힌 것만 쓴다. 필요한 것이 늘면 기능별로 작은 인터페이스를 더하고,
// 한 인터페이스에 모든 것을 몰아넣지 않는다. 이 파일은 타입만 담는다(실행 코드가 없다).
import type Phaser from 'phaser';
import type { QuestState } from '../../story/quests';
import type { GameMap, MapId } from '../../world/maps';
import type { Obstacle } from '../../world/obstacles';

/** 게임 시계(ms, 장면의 now)와 지금 맵. 연출은 이 시계만 쓴다(delayedCall·Date.now 금지). */
export interface Clock {
  readonly now: number;
  readonly mapId: MapId;
  readonly map: GameMap;
}

/** 이야기 진행 상태 (읽기 전용: 바꾸는 일은 퀘스트 이벤트로만 한다) */
export interface StoryView {
  readonly quests: QuestState;
}

/** 주인공의 발 위치와 바라보는 쪽 (읽기 전용) */
export interface HeroView {
  readonly hero: { readonly x: number; readonly y: number; readonly facing?: number };
}

/** 화면 가운데 위의 짧은 알림 */
export interface Notices {
  callout(text: string): void;
}

/** 걷는 땅: 연출이 세운 물건을 장애물로 더하고 길찾기를 다시 만든다 */
export interface Terrain {
  addObstacles(obstacles: readonly Obstacle[]): void;
}

/** 맵 연출이 만들어질 때 받는 것 */
export interface StageContext extends Clock, StoryView, HeroView, Notices, Terrain {
  readonly scene: Phaser.Scene;
}
