import type { Interactable } from '../world/interactables.ts';
import { INTERIORS, interiorArtPoint, type InteriorId } from '../world/interiors.ts';
import type { MapId, Point } from '../world/maps.ts';
import { NPCS, type NpcDef, type NpcId } from '../world/npcs.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';

/**
 * 6장의 퀘스트 모듈들(story/chapterSix.ts·lineaOuting.ts·litNight.ts·returnedSword.ts)이 함께 쓰는 작은 도구:
 * 단계 읽기, 단계에 맞춰 자리를 옮기는 사람, 살펴보는 자리, 대사 한 줄. 이 모듈은 이야기 모듈을 가져오지 않는다.
 */

/** 퀘스트의 단계 (마쳤으면 Infinity, 받지 않았으면 undefined) */
export function questStep(state: QuestState, id: QuestId): number | undefined {
  const progress = state[id];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 단계 값이 from..to 범위 안인지 (to 생략 시 from과 같은지) */
export const stepBetween = (step: number | undefined, from: number, to = from): boolean =>
  step !== undefined && step >= from && step <= to;

/** 이 단계 동안 이 맵의 이 자리에 선다 (실내면 map이 `in-…`) */
export interface RowenMove {
  readonly id: NpcId;
  readonly steps: readonly number[];
  readonly map: MapId;
  readonly at: Point;
  readonly facing: NpcDef['facing'];
  readonly action?: NpcDef['storyAction'];
}

export const movesAt = (moves: readonly RowenMove[], step: number | undefined): RowenMove[] =>
  moves.filter(m => step !== undefined && m.steps.includes(step));

/** 옮긴 자리에 선 로웬 사람. 돌아다니지도, 맡은 일을 하지도 않는다. */
export function movedNpc({ id, map, at, facing, action }: RowenMove): NpcDef {
  const where = map.startsWith('in-') ? { inside: map.slice(3) as InteriorId } : { area: map as NpcDef['area'], inside: undefined };
  return { ...NPCS.find(n => n.id === id)!, ...where, x: at.x, y: at.y, wander: undefined, duty: undefined, facing, storyAction: action };
}

/** 실내 원화 좌표를 맵 좌표로 */
export const inRoom = (id: InteriorId, x: number, y: number): Point => interiorArtPoint(INTERIORS.find(i => i.id === id)!, x, y);

/** 이 단계에 이 맵에서 열리는 살펴보는 자리 */
export interface SpotRow { readonly step: number; readonly map: MapId; readonly at: Interactable }

export const spotsAt = (rows: readonly SpotRow[], step: number | undefined, map: MapId): Interactable[] =>
  rows.filter(s => s.map === map && s.step === step).map(s => ({ ...s.at }));

export const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
export const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
export const say = (npc: NpcId, speaker: string, text: string): DialogueLine => ({ speaker, portrait: npc as DialogueLine['portrait'], text });
