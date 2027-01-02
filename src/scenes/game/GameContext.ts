// 장면이 연출 객체에 건네는 좁은 인터페이스들 (docs/refactor-plan.md 3-1).
// 연출 객체는 GameScene 전체가 아니라 여기 적힌 것만 쓴다. 필요한 것이 늘면 기능별로 작은 인터페이스를 더하고,
// 한 인터페이스에 모든 것을 몰아넣지 않는다. 이 파일은 타입만 담는다(실행 코드가 없다).
import type Phaser from 'phaser';
import type { Facing } from '../../entities/heroFrames';
import type { Npc } from '../../entities/Npc';
import type { GearId } from '../../items/equipment';
import type { ItemId } from '../../items/inventory';
import type { GuildMemberId, GuildSave, GuildTab } from '../../story/guild';
import type { YardTaleId } from '../../story/guildTales';
import type { StageChoice } from '../../world/stages/MapStage';
import type { DialogueLine } from '../../story/dialogues';
import type { InspectSpot, QuestEvent, QuestState } from '../../story/quests';
import type { GameMap, MapId, Point } from '../../world/maps';
import type { MiniGame } from '../../world/MiniGame';
import type { NpcDef } from '../../world/npcs';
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
  /** 몸이 향한 쪽 (단위 방향, 여덟 방향) */
  readonly heroLook: { readonly x: number; readonly y: number };
}

/** 화면 가운데 위의 짧은 알림 */
export interface Notices {
  callout(text: string): void;
  /** 게임을 멈추고 대사를 보여 준다. 닫히면 done */
  speak(lines: readonly DialogueLine[], done?: () => void): void;
}

/** 걷는 땅: 연출이 세운 물건을 장애물로 더하거나 교체하고 길찾기를 다시 만든다 */
export interface Terrain {
  addObstacles(obstacles: readonly Obstacle[]): void;
  setObstacles(obstacles: readonly Obstacle[]): void;
}

/** 맵에 서 있는 사람들: 이야기 단계에 맞춰 세우고, 떠나보내고, 치운다 */
export interface Cast {
  /** 사람 그림 미리보기(?cast=…)로 연 장면이면 이야기 사람을 바꾸지 않는다 */
  readonly previewing: boolean;
  readonly npcs: readonly Npc[];
  npcById(id: string): Npc | undefined;
  /** 길을 따라 떠나는 중인 사람 (말을 걸 수 없고, 다 걸으면 사라진다) */
  isLeaving(npc: Npc): boolean;
  /** 사람을 세우고 말 걸기 자리를 더한다 */
  addNpc(def: NpcDef): Npc;
  /** 사람과 그 말 걸기 자리를 치운다 */
  removeNpc(npc: Npc): void;
  /** 사람은 그대로 두고 말 걸기 자리만 빼거나 다시 넣는다 (예: 잠든 채 걷는 동안에는 말을 걸 수 없다) */
  setTalkable(npc: Npc, talkable: boolean): void;
  /** 길을 따라 걸어 떠나보낸다 (끝에 닿으면 사라진다) */
  sendNpcAway(npc: Npc, path: Point[], speed?: number, keepStoryAction?: boolean): void;
}

/** 맵 연출이 여는 놀이의 소리: 누름, 맞음, 어긋남 */
export type StageGameCue = 'tap' | 'good' | 'bad';

/** 맵 연출이 여는 놀이(world/tableGames/, WaterYokeStage)가 빌리는 일 */
export interface StageGameHost {
  readonly scene: Phaser.Scene;
  cue(kind: StageGameCue): void;
  /** 게임 시계가 멈춘 동안 시온을 그 자리로 한 걸음 옮긴다 */
  strideHero(x: number, y: number, speed: number, stepMs: number): void;
  /** 놀이를 걷고 화면을 되돌린 뒤 after를 한다. 두 번 불러도 한 번만 듣는다 */
  finish(after?: () => void): void;
}

/** 맵 연출이 만들어질 때 받는 것 */
export interface StageContext extends Clock, StoryView, HeroView, Notices, Terrain, Cast {
  readonly scene: Phaser.Scene;
  readonly heroArmorStage: number;
  setHeroVisible(visible: boolean): void;
  /** 대화 연출에서 이미 있는 파쇄 자세만 보인다. */
  setHeroShatterPose(pose?: 0 | 1 | 2, facing?: Facing): void;
  /** 시온을 그 자리로 옮긴다 (밀려났을 때) */
  placeHero(at: Point): void;
  /** 퀘스트 사건을 기록한다 (실시간 살펴보기 완료 등) */
  record(event: QuestEvent): void;
  /** 살펴보기를 끝낸 것으로 적고, 뒤따르는 화면 전환까지 한다 (story/talkScenes.ts의 inspectScenes) */
  inspected(spot: InspectSpot): void;
  /** 골드를 치른다. 모자라면 아무것도 하지 않고 false */
  spend(gold: number): boolean;
  /** 게임을 멈추고 작은 놀이를 띄운다 (scenes/game/cutscenes/StageGame.ts) */
  startGame(open: (host: StageGameHost) => MiniGame): void;
  /** 진행 저장의 한 조각 읽기·쓰기 (현상금 등) */
  readSave(key: string): string | null;
  writeSave(key: string, value: string): void;
  /** 현상금 보상을 지급한다 (경험치·골드·장신구) */
  grantBounty(xp: number, gold: number, gear?: readonly GearId[], items?: ReadonlyArray<{ readonly id: ItemId; readonly count: number }>): void;
  /** 별채 길드 터 전용 훅 (무대와 길드 패널을 느슨하게 잇는다) */
  guildState?(): GuildSave;
  subscribeGuild?(listener: () => void): () => void;
  openGuild?(tab?: GuildTab): void;
  leaveGuild?(): void;
  /** 길드 이야기를 들었다고 적는다 */
  guildGreeted?(): void;
  /** 마당의 새 이야기와 모닥불 이야기를 들은 것, 텃밭을 돌본 것을 적는다 (tend는 화면에 띄울 글을 돌려준다) */
  readonly guildYard?: { heardTale(id: YardTaleId): void; heardHearth(id: string): void; tend(): string };
  /** 단원의 이야기 하나를 들었다 (answer는 고른 답) */
  guildTalkHeard?(id: GuildMemberId, answer?: number): void;
  /** 고르기 창을 연다 */
  ask?(choice: StageChoice): void;
}
