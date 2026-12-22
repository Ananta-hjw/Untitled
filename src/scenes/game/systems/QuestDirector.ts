import type { SaveStorage } from '../../../entities/saveData.ts';
import {
  MARKER_PRIORITY, QUEST_SAVE_KEY, currentObjective, markerFor, parseQuests, recordEvent, serializeQuests, stepRewardsBetween,
  type EarnedStepReward, type QuestDef, type QuestEvent, type QuestMarker, type QuestState, type QuestUpdate,
} from '../../../story/quests.ts';
import { chapterCanTalk, chapterNpcs, chapterSpots } from '../../../story/chapterOne.ts';
import { chapterTwoNpcs, chapterTwoSpots } from '../../../story/chapterTwo.ts';
import { MAPS, isMapId, type MapId } from '../../../world/maps.ts';
import type { NpcId } from '../../../world/npcs.ts';
import type { Interactable } from '../../../world/interactables.ts';

/** 한 번의 일(처치·살펴보기·마무리 일격 …)이 바꾼 퀘스트 */
export interface QuestRecord {
  /** 바뀌기 전 상태 (단계 보상을 셀 때 쓴다) */
  readonly before: QuestState;
  readonly updates: readonly QuestUpdate[];
  /** 화면 가운데 띄울 한 줄 (첫 번째로 바뀐 퀘스트) */
  readonly callout: string;
}

/**
 * 퀘스트 상태와 그 저장. 장면의 `init()`에서 새로 만들며, 만들 때 저장된 상태를 읽어 다시 저장한다
 * (`parseQuests`가 옛 저장을 고친 결과를 남긴다). Phaser를 쓰지 않는 순수 모듈이라 Node 테스트가 직접 부른다.
 * 머리 위·문 위 표시와 살펴볼 자리는 여기서 고르고, 그것을 그리고 적을 불러내는 일(`refreshQuests`)과 보상을 건네는 일은 장면이 한다.
 */
export class QuestDirector {
  /** 지금 퀘스트 상태. 화면 테스트처럼 저장 없이 바꿀 때는 직접 넣고 `save()`를 부른다. */
  state: QuestState;

  private readonly storage: SaveStorage | undefined;

  constructor(storage: SaveStorage | undefined) {
    this.storage = storage;
    this.state = this.load();
    this.save();
  }

  private load(): QuestState {
    try {
      return parseQuests(this.storage?.getItem(QUEST_SAVE_KEY) ?? null);
    } catch {
      return {};
    }
  }

  save(): void {
    try {
      this.storage?.setItem(QUEST_SAVE_KEY, serializeQuests(this.state));
    } catch {
      // 저장소가 막혀 있으면 이번 실행 동안만 기억한다.
    }
  }

  /** 새 상태로 바꾸고 저장한다. 바뀌기 전 상태를 돌려준다(단계 보상을 셀 때 쓴다). */
  commit(next: QuestState): QuestState {
    const before = this.state;
    this.state = next;
    this.save();
    return before;
  }

  /** 받을지 묻던 서브 퀘스트를 받았다: 그 퀘스트의 상태만 들인다(대화 동안 다른 퀘스트가 바뀌었어도 지우지 않는다). */
  accept(def: QuestDef, accepted: QuestState): QuestState {
    return this.commit({ ...this.state, [def.id]: accepted[def.id]! });
  }

  /** 처치·살펴보기 같은 일을 센다. 바뀐 퀘스트가 없으면 undefined (저장하지 않는다). */
  record(event: QuestEvent): QuestRecord | undefined {
    const { state, updates } = recordEvent(this.state, event);
    if (updates.length === 0) return undefined;
    const before = this.commit(state);
    const u = updates[0];
    const p = this.state[u.quest.id]!;
    const callout = u.ready ? `${u.quest.title} 목표 달성!`
      : u.count >= u.need ? `${u.quest.title}: ${currentObjective(u.quest, p, this.state).label}`
        : `${u.quest.title} ${u.count}/${u.need}`;
    return { before, updates, callout };
  }

  /** before 이후 새로 마친 단계의 중간 보상 (대화로 마쳤든 처치·살펴보기로 마쳤든 한 번씩) */
  stepRewards(before: QuestState): EarnedStepReward[] {
    return stepRewardsBetween(before, this.state);
  }

  /** 이 맵에서 지금 살펴볼 자리 (진행 중인 퀘스트의 단계만, 1장 다음 2·3장 순서) */
  spots(map: MapId): Interactable[] {
    return [...chapterSpots(this.state, map), ...chapterTwoSpots(this.state, map)];
  }

  /** 그 사람의 머리 위 표시. 지금 말을 걸 수 없는 사람(습격 중 자리에 없는 사람 …)에게는 없다. */
  npcMarker(id: NpcId): QuestMarker | undefined {
    return chapterCanTalk(id, this.state) ? markerFor(id, this.state) : undefined;
  }

  /**
   * 문 안(`to`)에 지금 있는 사람들(안쪽 문으로 이어지는 중첩 실내—예: 재너미 주막 안의 뒷방—까지 함께 본다).
   * 로웬 실내는 1장 배치에서, 나루·3·4장 실내는 2장 이후 배치에서 온다.
   */
  peopleInside(to: MapId, from?: MapId): NpcId[] {
    return [...this.roomsInside(to, from)].flatMap(id => {
      const map = MAPS[id];
      return (map.interior ? chapterNpcs(map.npcs, this.state, id) : chapterTwoNpcs(this.state, id)).map(npc => npc.id);
    });
  }

  private roomsInside(to: MapId, from?: MapId): Set<MapId> {
    const rooms = new Set<MapId>();
    const visit = (id: MapId): void => {
      if (id === from || rooms.has(id)) return;
      rooms.add(id);
      for (const spot of MAPS[id].interactables) {
        const next = spot.enter?.to;
        if (next?.startsWith('in-') && isMapId(next)) visit(next);
      }
    };
    visit(to);
    return rooms;
  }

  /** 실내 사람의 대화나 안쪽 방의 조사 지점으로 안내한다. */
  doorMarker(people: readonly NpcId[], to?: MapId, from?: MapId): QuestMarker | undefined {
    const markers = people.map(id => this.npcMarker(id)).filter((m): m is QuestMarker => !!m);
    if (to && [...this.roomsInside(to, from)].some(room => this.spots(room).some(spot => spot.id.startsWith('story-')))) {
      markers.push('target');
    }
    return MARKER_PRIORITY.find(m => markers.includes(m));
  }
}
