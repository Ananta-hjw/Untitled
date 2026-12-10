// 지금 맵의 전투 사건들을 들고 생명주기에 맞춰 부른다 (docs/refactor-plan.md 8단계).
// 등록부를 생성자로 받으므로 Phaser 없이 Node 테스트로 확인할 수 있다(tools/encounter-runner.test.mjs).
import type { EnemyKey } from '../../../combat/monsterTypes';
import type { QuestState } from '../../../story/quests';
import type { MapId } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost, EncounterRegistry } from './Encounter';

export class EncounterRunner<E> {
  private definitions: readonly EncounterDefinition<E, Encounter<E>>[] = [];
  private encounters: Encounter<E>[] = [];
  private readonly byDefinition = new Map<EncounterDefinition<E, Encounter<E>>, Encounter<E>>();
  private readonly registry: EncounterRegistry<E>;

  // Node의 타입 지우기는 생성자 매개변수 속성을 받지 않아 필드로 적는다.
  constructor(registry: EncounterRegistry<E>) {
    this.registry = registry;
  }

  /** 이 맵·퀘스트 상태에서 쓸 사건을 고른다. preload 전에 한 번 부른다. */
  choose(mapId: MapId, quests: QuestState): void {
    this.destroy();
    this.definitions = (this.registry[mapId] ?? []).filter(d => d.active?.(quests, mapId) ?? true);
  }

  /** 고른 사건들이 부를 수 있는 적 (그림을 미리 읽어 둔다) */
  preloadSpawns(quests: QuestState, mapId: MapId): { readonly key: EnemyKey }[] {
    return this.definitions.flatMap(d => [...(d.preloadSpawns?.(quests, mapId) ?? [])]);
  }

  create(host: EncounterHost<E>): void {
    this.encounters = this.definitions.map(d => {
      const encounter = d.create(host);
      this.byDefinition.set(d, encounter);
      return encounter;
    });
  }

  built(): void {
    for (const e of this.encounters) e.built?.();
  }

  questsChanged(): void {
    for (const e of this.encounters) e.questsChanged?.();
  }

  update(now: number, dt: number): void {
    for (const e of this.encounters) e.update?.(now, dt);
  }

  /** 이 적을 부른 사건 */
  ownerOf(enemy: E): Encounter<E> | undefined {
    return this.encounters.find(e => e.owns?.(enemy));
  }

  /** 정의로 만든 사건 (이 맵에 없으면 undefined) */
  get<T extends Encounter<E>>(definition: EncounterDefinition<E, T>): T | undefined {
    return this.byDefinition.get(definition as EncounterDefinition<E, Encounter<E>>) as T | undefined;
  }

  get activeIds(): string[] {
    return this.definitions.map(d => d.id);
  }

  destroy(): void {
    for (const e of this.encounters) e.destroy?.();
    this.encounters = [];
    this.byDefinition.clear();
  }
}
