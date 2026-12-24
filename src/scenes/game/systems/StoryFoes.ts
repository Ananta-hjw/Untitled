import type { MapId } from '../../../world/maps.ts';
import type { EnemyKey } from '../../../combat/monsterTypes.ts';
import type { QuestState } from '../../../story/quests.ts';
import { ferryNightSpawns, riverAnglerSpawns } from '../../../story/chapterTwo.ts';
import { chapterThreeSpawns } from '../../../story/chapterThree.ts';

/** 이 시스템이 적에게서 보는 것 (장면의 `Enemy`가 그대로 맞는다) */
export interface StoryFoe {
  readonly character: { readonly alive: boolean; readonly x: number; readonly y: number };
  readonly midBoss?: unknown;
  kill(): void;
  respawn(x: number, y: number): void;
}

/** 적 하나를 만들어 맵의 적 목록에 넣는 일 (장면이 한다). awake면 잠든 채 서 있지 않고 곧바로 깨어난다. */
export type SpawnFoe<E> = (key: EnemyKey, x: number, y: number, level: number, awake?: boolean) => E;

/**
 * 퀘스트 단계가 불러내는 적의 장부: 다시 나오지 않는 이야기의 적(안개 환영, 중간 보스, 버티기 무리 …),
 * 강가의 낚시꾼 물 마물, 3장 단계의 적과 덫 사냥의 다시 나오는 덩굴이.
 * 맵에 머무는 동안만 기억하므로 장면의 `init`에서 새로 만든다. Phaser를 모르므로 Node 테스트로 확인한다.
 */
export class StoryFoes<E extends StoryFoe> {
  private readonly spawn: SpawnFoe<E>;
  /** 쓰러져도 다시 나오지 않는 적 */
  private readonly story = new Set<E>();
  private anglers: E[] = [];
  private readonly chapterThree: E[] = [];
  private readonly chapterThreeIds = new Set<string>();
  /** 그 단계 동안 제자리에서 다시 나오는 적(덫 사냥의 덩굴이) */
  private readonly fixed = new Map<E, { id: string; x: number; y: number }>();

  constructor(spawn: SpawnFoe<E>) {
    this.spawn = spawn;
  }

  /** 다시 나오지 않는 적으로 둔다. */
  add(enemy: E): E {
    this.story.add(enemy);
    return enemy;
  }

  isStory(enemy: E): boolean {
    return this.story.has(enemy);
  }

  anyAlive(): boolean {
    for (const e of this.story) if (e.character.alive) return true;
    return false;
  }

  midBossAlive(): boolean {
    for (const e of this.story) if (e.midBoss && e.character.alive) return true;
    return false;
  }

  /** 3장 단계가 불러낸 적인지 (그 단계의 처치만 센다) */
  isChapterThree(enemy: E): boolean {
    return this.chapterThree.includes(enemy);
  }

  /** 맵을 열 때: 나루의 밤에 나와야 할 안개 환영을 둔다. */
  spawnPhantoms(state: QuestState, map: MapId, level: number): void {
    for (const s of ferryNightSpawns(state, map)) this.add(this.spawn(s.key, s.x, s.y, level));
  }

  /** 나와야 할 안개 환영이 하나도 없으면 맵을 다시 열지 않고 불러낸다(퀘스트 9: 발자국을 따라가다 단계가 바뀔 때). */
  syncPhantoms(state: QuestState, map: MapId, level: number): void {
    if (this.anyAlive()) return;
    this.spawnPhantoms(state, map, level);
  }

  /** 서브 8 강가의 낚시꾼: 물 마물 잡기 단계가 되면 아래 선착장 둘레에 셋을 둔다(한 번만). */
  syncAnglers(state: QuestState, map: MapId, level: number): void {
    if (this.anglers.length) return;
    this.anglers = riverAnglerSpawns(state, map).map(s => this.spawn(s.key, s.x, s.y, level));
  }

  /**
   * 3장: 단계가 되면 그 단계의 적을 둔다. 같은 id는 이 맵에 머무는 동안 한 번만 둔다.
   * 돌려주는 것은 단계가 지나 더 나오지 않을, 아직 살아 있는 다시 나오는 적이다(장면이 먼지를 일으키고 물린다).
   */
  syncChapterThree(state: QuestState, map: MapId): E[] {
    const spawns = chapterThreeSpawns(state, map);
    for (const s of spawns) {
      if (this.chapterThreeIds.has(s.id)) continue;
      this.chapterThreeIds.add(s.id);
      const enemy = this.spawn(s.key, s.x, s.y, s.level, s.awake);
      this.chapterThree.push(enemy);
      if (s.respawn) this.fixed.set(enemy, { id: s.id, x: s.x, y: s.y });
      else this.story.add(enemy);
    }
    const retired: E[] = [];
    for (const [enemy, spot] of this.fixed) {
      if (!spawns.some(s => s.id === spot.id) && enemy.character.alive) retired.push(enemy);
    }
    return retired;
  }

  /**
   * 쓰러진 적이 다시 나올 때: 제자리에서 다시 나오는 적이면 그 단계 동안만 그 자리에 되살리고 true.
   * 그런 적이 아니면 false(장면이 맵의 빈자리에 되살린다).
   */
  respawnFixed(enemy: E, state: QuestState, map: MapId): boolean {
    const spot = this.fixed.get(enemy);
    if (!spot) return false;
    if (chapterThreeSpawns(state, map).some(s => s.id === spot.id)) enemy.respawn(spot.x, spot.y);
    return true;
  }
}
