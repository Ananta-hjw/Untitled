// 지금 맵의 연출들을 들고 생명주기에 맞춰 부른다 (docs/refactor-plan.md 3-2).
// 등록부를 생성자로 받으므로 Phaser 없이 Node 테스트로 확인할 수 있다(tools/stage-host.test.mjs).
import type Phaser from 'phaser';
import type { Enemy } from '../../combat/Enemy';
import type { InspectSpot, QuestState } from '../../story/quests';
import type { Interactable } from '../../world/interactables';
import type { MapExit, MapId, Point } from '../../world/maps';
import type { MapStage, StageDefinition, StageRegistry, StageTalk, TurnBack } from '../../world/stages/MapStage';
import type { StageContext } from './GameContext';

export class StageHost {
  private definitions: readonly StageDefinition[] = [];
  private stages: MapStage[] = [];
  /** 정의 → 그 정의로 만든 연출 (get으로 돌려준다) */
  private readonly byDefinition = new Map<StageDefinition, MapStage>();
  private readonly registry: StageRegistry;

  // Node의 타입 지우기는 생성자 매개변수 속성(private readonly …)을 받지 않아 필드로 적는다.
  constructor(registry: StageRegistry) {
    this.registry = registry;
  }

  /** 이 맵·퀘스트 상태에서 쓸 연출을 고른다. preload 전에 한 번 부른다. */
  choose(mapId: MapId, quests: QuestState): void {
    this.destroy();
    this.definitions = (this.registry[mapId] ?? []).filter(d => d.active?.(quests, mapId) ?? true);
  }

  preload(scene: Phaser.Scene, quests: QuestState, mapId: MapId): void {
    for (const d of this.definitions) d.preload?.(scene, quests, mapId);
  }

  create(ctx: StageContext): void {
    this.stages = this.definitions.map(d => {
      const stage = d.create(ctx);
      this.byDefinition.set(d, stage);
      return stage;
    });
  }

  sync(quests: QuestState): void {
    for (const stage of this.stages) stage.sync?.(quests);
  }

  update(now: number, dt: number): void {
    for (const stage of this.stages) stage.update?.(now, dt);
  }

  afterEnemies(now: number, enemies: readonly Enemy[]): void {
    for (const stage of this.stages) stage.afterEnemies?.(now, enemies);
  }

  groundSpeedScale(x: number, y: number, now: number): number {
    let scale = 1;
    for (const stage of this.stages) scale = Math.min(scale, stage.groundSpeedScale?.(x, y, now) ?? 1);
    return scale;
  }

  groundDodgeScale(x: number, y: number, now: number): number {
    let scale = 1;
    for (const stage of this.stages) scale = Math.min(scale, stage.groundDodgeScale?.(x, y, now) ?? 1);
    return scale;
  }

  layout(width: number): void {
    for (const stage of this.stages) stage.layout?.(width);
  }

  dialoguePoses(talk: StageTalk): readonly (string | undefined)[] | undefined {
    return this.first(stage => stage.dialoguePoses?.(talk));
  }

  dialogueCue(talk: StageTalk): ((line?: number) => void) | undefined {
    return this.first(stage => stage.dialogueCue?.(talk));
  }

  dialogueUpdate(elapsedMs: number): void {
    for (const stage of this.stages) stage.dialogueUpdate?.(elapsedMs);
  }

  inspectionLine(spot: InspectSpot, index: number): void {
    for (const stage of this.stages) stage.inspectionLine?.(spot, index);
  }

  clinicTreated(): void {
    for (const stage of this.stages) stage.clinicTreated?.();
  }

  talked(talk: StageTalk): void {
    for (const stage of this.stages) stage.talked?.(talk);
  }

  /** 등록 순서대로 물어 처음 나온 막는 까닭 */
  exitBlock(exit: MapExit, quests: QuestState): string | undefined {
    return this.first(stage => stage.exitBlock?.(exit, quests));
  }

  /** 등록 순서대로 물어 처음 나온 되돌려 보내기 */
  turnBack(exit: MapExit, quests: QuestState, hero: Point): TurnBack | undefined {
    return this.first(stage => stage.turnBack?.(exit, quests, hero));
  }

  /** 모든 연출이 더하는 자리를 등록 순서대로 */
  spots(quests: QuestState): Interactable[] {
    return this.stages.flatMap(stage => [...(stage.spots?.(quests) ?? [])]);
  }

  hint(quests: QuestState): string | undefined {
    return this.first(stage => stage.hint?.(quests));
  }

  worldMapNote(quests: QuestState): string | undefined {
    return this.first(stage => stage.worldMapNote?.(quests));
  }

  plannedRoad(quests: QuestState): { readonly at: Point; readonly label: string } | undefined {
    return this.first(stage => stage.plannedRoad?.(quests));
  }

  private first<R>(ask: (stage: MapStage) => R | undefined): R | undefined {
    for (const stage of this.stages) {
      const answer = ask(stage);
      if (answer) return answer;
    }
    return undefined;
  }

  /** 이 정의로 지금 맵에 만든 연출. 이 맵에 없으면 undefined. */
  get<T extends MapStage>(definition: StageDefinition<T>): T | undefined {
    return this.byDefinition.get(definition as StageDefinition) as T | undefined;
  }

  /** 지금 쓰는 연출의 이름 (디버그·맵 연기 테스트용) */
  get activeIds(): readonly string[] {
    return this.definitions.map(d => d.id);
  }

  destroy(): void {
    for (const stage of this.stages) stage.destroy?.();
    this.stages = [];
    this.byDefinition.clear();
    this.definitions = [];
  }
}
