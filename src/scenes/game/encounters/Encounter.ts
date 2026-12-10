// 전투 사건의 약속 (docs/refactor-plan.md 8단계). 타입만 담는다.
//
// 보스, 중간 보스, 버티기, 습격 무리처럼 퀘스트가 부르는 싸움은 GameScene에 `if (this.mapId === …)`로 넣지 않고
// EncounterDefinition을 만들어 encounters/registry.ts의 그 맵 목록에 등록한다. 장면은 EncounterRunner를 거쳐
// 등록된 사건을 차례로 부르기만 한다. 흐름(대기 → 경고 → 싸움 → 끝)의 순수 규칙은 combat/encounterFlow.ts.
//
// 생명주기 (장면이 맵에 들어올 때마다 새로 만든다)
//   active?  → 이 맵·퀘스트 상태에서 쓸지 (preload 전에 한 번 정한다)
//   preloadSpawns? → 미리 그림을 읽어 둘 적
//   create   → 사건 객체 만들기 (장면의 create 중)
//   built?   → 주인공과 사람을 다 세운 뒤 한 번 (buildCharacters)
//   questsChanged? → 퀘스트가 바뀔 때마다 (refreshQuests)
//   update?  → 매 프레임 게임 시계로 (dt는 초)
//   owns?    → 이 사건이 부른 적인지
//   quietMap? → 이 사건이 도는 동안 맵의 사냥터 몬스터를 내지 않는지 (buildCharacters)
//   hazard?  → 보스 기술이 터질 때. 다 맡았으면 true (주인공 피해와 차지 패링은 장면이 맡는다)
//   defeated? → 보스나 중간 보스가 쓰러졌을 때
//   destroy? → 장면이 끝날 때 (scene.restart 포함)
import type { Arena } from '../../../combat/bossArena';
import type { GardenSkills } from '../../../combat/GardenSkills';
import type { HazardKind } from '../../../combat/Enemy';
import type { EnemyKey } from '../../../combat/monsterTypes';
import type { RaidSpawn } from '../../../story/chapterOne';
import type { QuestState } from '../../../story/quests';
import type { MapId, Point } from '../../../world/maps';
import type { BossSpawn, BossWarnOptions } from './BossFight';

/** 사건이 장면에서 빌려 쓰는 것. E는 장면의 적(Enemy). 묶음마다 필요한 만큼만 늘린다. */
export interface EncounterHost<E> {
  readonly mapId: MapId;
  quests(): QuestState;
  /** 주인공 (장면을 만드는 중이라 아직 없으면 undefined) */
  hero(): Point | undefined;
  heroAlive(): boolean;
  /** 패배·재진입·재접속처럼 밖에서 이 맵에 들어와 장면을 만들었는지 */
  arrived(): boolean;
  /** 축제 연출처럼 싸울 적을 내면 안 되는 연출이 도는 중인지 */
  holdSpawns(): boolean;
  /** 보스 경고가 도는 중인지 */
  bossWarning(): boolean;
  /** 보스가 나와 있는지 */
  bossPresent(): boolean;
  /** 적 하나를 불러 장면의 적 목록에 넣는다 */
  spawn(at: RaidSpawn): E;
  /** 다시 나오지 않는 이야기 속 적 하나를 불러 장면의 적 목록에 넣는다 (StoryFoes) */
  spawnStory(key: EnemyKey, x: number, y: number, level: number): E;
  /** 아직 싸우는 적인지 */
  fighting(enemy: E): boolean;
  /** 보스 경고를 띄운다: 경고가 끝나면 spawns를 부른다 (scenes/game/encounters/BossFight.ts) */
  warnBoss(spawns: readonly BossSpawn[], name: string, options: BossWarnOptions<E>): void;
  /** 이야기 속이 아닌 살아 있는 적을 모두 없앤다 (중간 보스와 단둘이 싸울 때) */
  clearMapFoes(): void;
  /** 이야기 속 중간 보스가 살아 있는지 */
  midBossAlive(): boolean;
  /** 오프닝·연출이 도는 중인지 */
  cutscene(): boolean;
  /** 대화 창이 열려 있는지 */
  talking(): boolean;
  /** 지금 결계 (없으면 undefined) */
  arena(): Arena | undefined;
  /** 걸을 수 있는 땅인지 */
  walkable(x: number, y: number): boolean;
  /** 젖은 땅(물웅덩이)을 하나 남긴다 (물웅덩이가 있는 맵에서만) */
  puddle(x: number, y: number, now: number, scale: number, lifeMs: number): void;
  dust(x: number, y: number, count: number, now: number, spread: number): void;
  shake(ms: number, intensity: number): void;
  /** 함께 다니는 동료의 사람 id (없으면 undefined) */
  companionId(): string | undefined;
  /** 연못골 연출이 그리는 정원지기의 기술 (pond-village가 아니면 undefined) */
  gardenSkills(): GardenSkills | undefined;
  callout(text: string): void;
}

export interface Encounter<E> {
  built?(): void;
  questsChanged?(): void;
  update?(now: number, dt: number): void;
  owns?(enemy: E): boolean;
  quietMap?(): boolean;
  hazard?(enemy: E, kind: HazardKind, hit: boolean, now: number): boolean;
  defeated?(enemy: E, now: number): void;
  destroy?(): void;
}

export interface EncounterDefinition<E, T extends Encounter<E> = Encounter<E>> {
  readonly id: string;
  active?(quests: QuestState, map: MapId): boolean;
  /** 그림을 미리 읽어 둘 적 (어느 단계에서든 나올 수 있는 것) */
  preloadSpawns?(quests: QuestState, map: MapId): readonly { readonly key: EnemyKey }[];
  create(host: EncounterHost<E>): T;
}

export type EncounterRegistry<E> = Partial<Record<MapId, readonly EncounterDefinition<E, Encounter<E>>[]>>;
