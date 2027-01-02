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
//   turnBack? → 출구에 닿았을 때 독백으로 되돌려 보낸다면 그 대사와 물러설 자리
//   spots?   → 맵에 더하는 자리(배 타기, 침대 …). 사람을 세울 때 한 번
//   hint?    → 맵에 들어설 때 맵 이름 아래 안내 문구를 바꾼다면 그 문구
//   worldMapNote? / plannedRoad? → 전체 지도의 막힌 길 설명, 아직 갈 수 없는 계획된 길
//   layout?  → 화면 크기가 바뀔 때 (화면에 고정된 그림을 다시 놓는다)
//   dialoguePoses? → 이 대화 동안 말하는 사람이 대사 줄마다 보일 이야기 동작 (처음 답한 연출)
//   talked?  → 대화가 끝나고 퀘스트 변화를 반영한 뒤 (모든 연출에 알린다)
//   stealth? → 숨어들기가 도는 맵이면 그 화면과, 붙잡혔을 때의 대사와 돌아갈 자리
//   choice?  → 그 자리를 살펴볼 때 고르기 창을 연다면 그 내용 (석상 돌리기 …)
//   playAt?  → 그 자리를 살펴볼 때 고르기 창 대신 놀이나 연출을 연다면 스스로 열고 true
//   liveSpots? / use? → 매 프레임 자리가 바뀌는 물건(미는 상자, 들고 다니는 불 …)과 그것을 눌렀을 때 할 일
//   destroy? → 장면이 끝날 때 (scene.restart 포함)
import type Phaser from 'phaser';
import type { Npc } from '../../entities/Npc';
import type { StageContext } from '../../scenes/game/GameContext';
import type { DialogueLine } from '../../story/dialogues';
import type { InspectSpot, QuestState, TalkResult } from '../../story/quests';
import type { Interactable } from '../interactables';
import type { StealthStage } from '../StealthStage';
import type { MapExit, MapId, Point } from '../maps';

/** 출구에서 되돌려 보낼 때: 주인공을 at으로 물리고 lines를 보여 준다 */
export interface TurnBack {
  readonly lines: DialogueLine[];
  readonly at: Point;
}

/** 사람과 나눈 대화 한 번: 누구와, 퀘스트가 어떻게 움직였는지 */
export interface StageTalk {
  /** 사람 id (예: 'bell-ringer') */
  readonly npc: string;
  /** 지금 맵에 서 있는 그 사람 */
  readonly person?: Npc;
  /** 퀘스트가 말한 대화면 그 결과 (평소 대화면 없음) */
  readonly result?: TalkResult;
}

/** 숨어들기: 장면이 매 프레임 view를 진행하고(world/StealthStage.ts), 붙잡히면 caught를 묻는다 */
export interface StealthWatch {
  readonly view: StealthStage;
  /** 화면이 놓치지 않게 치우쳐 볼 자리 (멀리 앞서 걷는 감시자) */
  readonly lookAt?: Point;
  /** 붙잡힌 뒤의 대사와, 대사가 끝나면 다시 서는 자리 (없으면 그 자리에서 이어 간다) */
  caught(): { readonly lines: DialogueLine[]; readonly to?: { readonly map: MapId; readonly at: Point };
    /** 맵을 떠나지 않고 다시 할 때, 대사가 끝난 뒤 할 일 */
    readonly retry?: () => void };
}

/** 고르기 창에서 하나를 고른 뒤: 보여 줄 대사와, 퀘스트에 적을 살펴보기(있으면), 또는 다음 선택지(next) */
export type StageChoiceResult =
  | {
    readonly lines: readonly DialogueLine[];
    readonly records?: InspectSpot;
    /** 결과 대사의 줄, 또는 대사를 닫을 때 undefined. */
    readonly cue?: (line?: number) => void;
  }
  | { readonly next: StageChoice };

/** 자리를 살펴볼 때 여는 고르기 창 */
export interface StageChoice {
  readonly title: string;
  readonly hint: string;
  /** 선택지를 읽는 동안 함께 보여 줄 그림의 텍스처 키 */
  readonly art?: string;
  readonly options: readonly { readonly label: string; choose(): StageChoiceResult }[];
}

export interface MapStage {
  readonly stealth?: StealthWatch;
  sync?(quests: QuestState): void;
  update?(now: number, dt: number): void;
  exitBlock?(exit: MapExit, quests: QuestState): string | undefined;
  turnBack?(exit: MapExit, quests: QuestState, hero: Point): TurnBack | undefined;
  spots?(quests: QuestState): readonly Interactable[];
  /** 레벨 안내(권장 Lv.)는 장면이 뒤에 붙인다 */
  hint?(quests: QuestState): string | undefined;
  worldMapNote?(quests: QuestState): string | undefined;
  plannedRoad?(quests: QuestState): { readonly at: Point; readonly label: string } | undefined;
  layout?(width: number): void;
  dialoguePoses?(talk: StageTalk): readonly (string | undefined)[] | undefined;
  /** 말하는 사람 이외의 장면 동작. 대화가 닫히면 undefined를 받는다. */
  dialogueCue?(talk: StageTalk): ((line?: number) => void) | undefined;
  /** 대화 시간(ms). 전투와 이동의 시계는 정지한다. */
  dialogueUpdate?(elapsedMs: number): void;
  inspectionLine?(spot: InspectSpot, index: number): void;
  choice?(spotId: string): StageChoice | undefined;
  /** 그 자리에서 놀이나 연출을 직접 시작했으면 true. 고르기 창보다 먼저 묻는다 */
  playAt?(spotId: string): boolean;
  /** 지금 닿을 수 있는 움직이는 자리. `act`가 있으면 use가 받고, `story-…`나 `enter`면 여느 자리처럼 다룬다. */
  readonly liveSpots?: readonly Interactable[];
  use?(spotId: string): void;
  talked?(talk: StageTalk): void;
  clinicTreated?(): void;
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
