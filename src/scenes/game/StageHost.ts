// 지금 맵의 연출들을 들고 생명주기에 맞춰 부른다 (docs/refactor-plan.md 3-2).
// 등록부를 생성자로 받으므로 Phaser 없이 Node 테스트로 확인할 수 있다(tools/stage-host.test.mjs).
import type Phaser from 'phaser';
import type { QuestState } from '../../story/quests';
import type { MapExit, MapId } from '../../world/maps';
import type { MapStage, StageDefinition, StageRegistry } from '../../world/stages/MapStage';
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

  /** 등록 순서대로 물어 처음 나온 막는 까닭 */
  exitBlock(exit: MapExit, quests: QuestState): string | undefined {
    for (const stage of this.stages) {
      const reason = stage.exitBlock?.(exit, quests);
      if (reason) return reason;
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
