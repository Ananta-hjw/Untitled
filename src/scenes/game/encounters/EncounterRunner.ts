// 지금 맵의 전투 사건들을 들고 생명주기에 맞춰 부른다 (docs/refactor-plan.md 8단계).
// 등록부를 생성자로 받으므로 Phaser 없이 Node 테스트로 확인할 수 있다(tools/encounter-runner.test.mjs).
import type { Arena } from '../../../combat/bossArena';
import type { HazardKind } from '../../../combat/Enemy';
import type { EnemyKey } from '../../../combat/monsterTypes';
import type { ArenaPost } from '../../../entities/companion';
import type { QuestEvent, QuestState } from '../../../story/quests';
import type { MapId, Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost, EncounterRegistry, Quarry, SnareLayout } from './Encounter';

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
  preloadSpawns(quests: QuestState, mapId: MapId, readSave: (key: string) => string | null): { readonly key: EnemyKey }[] {
    return this.definitions.flatMap(d => [...(d.preloadSpawns?.(quests, mapId, readSave) ?? [])]);
  }

  /** 곧 설 결계 (처음 답한 사건) */
  nextArena(quests: QuestState, mapId: MapId, readSave: (key: string) => string | null): Arena | undefined {
    for (const d of this.definitions) {
      const arena = d.nextArena?.(quests, mapId, readSave);
      if (arena) return arena;
    }
    return undefined;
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

  /** 주인공이 움직인 뒤 */
  afterHero(now: number, dt: number): void {
    for (const e of this.encounters) e.afterHero?.(now, dt);
  }

  /** 주인공이 쓰러졌다 */
  heroDown(): void {
    for (const e of this.encounters) e.heroDown?.();
  }

  /** 맵 출구를 막는 첫 사건의 말 */
  exitBlock(): string | undefined {
    for (const e of this.encounters) {
      const reason = e.exitBlock?.();
      if (reason) return reason;
    }
    return undefined;
  }

  /** 주인공의 걸음에 곱할 배율 */
  walkScale(): number {
    return this.encounters.reduce((scale, e) => scale * (e.walkScale?.() ?? 1), 1);
  }

  /** 쫓아오는 적이 없어도 싸움이 한창인 사건이 있는지 (공격 단추가 문이나 대화로 바뀌지 않는다) */
  get busy(): boolean {
    return this.encounters.some(e => e.busy?.() ?? false);
  }

  /** 퀘스트가 세는 사건: 먼저 맡아 퀘스트에 적지 않을 사건이 있으면 true */
  event(event: QuestEvent): boolean {
    return this.encounters.some(e => e.event?.(event) ?? false);
  }

  /** 사건 하나라도 맵의 사냥터 몬스터를 막는지 */
  quietMap(): boolean {
    return this.encounters.some(e => e.quietMap?.() ?? false);
  }

  /** 이 적이 주인공 대신 노릴 자리 (처음 답한 사건) */
  quarry(enemy: E): Quarry | undefined {
    for (const e of this.encounters) {
      const at = e.quarry?.(enemy);
      if (at) return at;
    }
    return undefined;
  }

  /** 사건이 놓아 둔 덫 (처음 답한 사건) */
  snares(): SnareLayout | undefined {
    for (const e of this.encounters) {
      const layout = e.snares?.();
      if (layout) return layout;
    }
    return undefined;
  }

  /** 길드 단원이 나눠 지킬 자리 (처음 답한 사건) */
  crewPosts(): readonly Point[] | undefined {
    for (const e of this.encounters) {
      const posts = e.crewPosts?.();
      if (posts) return posts;
    }
    return undefined;
  }

  /** 싸움 동안 손님 동료가 지킬 자리 (처음 답한 사건) */
  companionPost(): ArenaPost | undefined {
    for (const e of this.encounters) {
      const post = e.companionPost?.();
      if (post) return post;
    }
    return undefined;
  }

  /** 보스 기술이 터졌다: 먼저 다 맡은 사건이 있으면 true */
  hazard(enemy: E, kind: HazardKind, hit: boolean, now: number): boolean {
    return this.encounters.some(e => e.hazard?.(enemy, kind, hit, now) ?? false);
  }

  /** 보스나 중간 보스가 쓰러졌다 */
  defeated(enemy: E, now: number): void {
    for (const e of this.encounters) e.defeated?.(enemy, now);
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
