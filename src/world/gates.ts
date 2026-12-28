import type { AbilityId } from '../entities/abilities.ts';
import { CAVE_ENTRY, caveBehind } from './hiddenCaves.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap } from './maps.ts';

/**
 * 지름길·숨은 구역의 열림 기록 (docs/metroidvania-design.md 6-2).
 * - 지름길(shortcut): 현장에서 여는 물리 지름길.
 * - 숨은 구역(hidden-area): 능력이 있어야 여는 곳. 금 간 벽 셋은 13장에서 배우는 파쇄 일격으로 깨고, 너머의 굴(world/hiddenCaves.ts)로 들어간다.
 * 지역 탐색률은 두지 않기로 했다(사용자 결정).
 *
 * 열림 기록은 untitled-rpg.world-gates 하나에 저장한다. 예전에 지름길마다 따로 쓰던 키는
 * 불러올 때 옮겨 담고 지운다(migrateLegacyGates).
 * Phaser를 쓰지 않아 tools/gates.test.mjs가 직접 불러 검사한다.
 */

export type GateKind = 'shortcut' | 'hidden-area';

export interface Gate {
  id: string;
  kind: GateKind;
  label: string;
  /** 열려면 필요한 능력 */
  needs?: AbilityId;
}

/** 현장에서 여는 지름길. id는 예전 저장 키에서 'untitled-rpg.'를 뺀 것이다. */
export const SHORTCUT_GATES: Gate[] = [
  { id: 'rowen-field-forest', kind: 'shortcut', label: '숲길 통나무 다리' },
  { id: 'east-pass-ladder', kind: 'shortcut', label: '고갯길 밧줄 사다리' },
  { id: 'ferry-back-gate', kind: 'shortcut', label: '모르간 창고 뒷문' },
  { id: 'reed-swamp-deck', kind: 'shortcut', label: '늪 나무 데크' },
  { id: 'gorge-rope-ladder', kind: 'shortcut', label: '순례 협곡 밧줄 사다리' },
];

/** 능력이 있어야 여는 숨은 구역. 지금 맵에 놓인 것만 넣는다. */
export const HIDDEN_GATES: Gate[] = [
  { id: 'forest-cracked-wall', kind: 'hidden-area', label: '이끼 낀 금 간 바위', needs: 'shatter' },
  { id: 'east-pass-cracked-wall', kind: 'hidden-area', label: '절벽 옆 금 간 바위', needs: 'shatter' },
  { id: 'foundry-cracked-wall', kind: 'hidden-area', label: '가마 옆 금 간 벽', needs: 'shatter' },
];

// ---------------------------------------------------------------- 상태와 저장

export interface WorldGateState {
  /** 연 지름길·숨은 구역의 id */
  opened: ReadonlySet<string>;
}

export const WORLD_GATES_SAVE_KEY = 'untitled-rpg.world-gates';
const WORLD_GATES_VERSION = 1;
const KNOWN_GATES = new Set([...SHORTCUT_GATES, ...HIDDEN_GATES].map(item => item.id));

export const emptyWorldGates = (): WorldGateState => ({ opened: new Set() });

export function parseWorldGates(raw: string | null): WorldGateState {
  if (!raw) return emptyWorldGates();
  try {
    const data = JSON.parse(raw) as { version?: unknown; opened?: unknown };
    if (data?.version !== WORLD_GATES_VERSION) return emptyWorldGates();
    const opened = Array.isArray(data.opened) ? data.opened.filter((id): id is string => typeof id === 'string' && KNOWN_GATES.has(id)) : [];
    return { opened: new Set(opened) };
  } catch {
    return emptyWorldGates();
  }
}

export function serializeWorldGates(state: WorldGateState): string {
  return JSON.stringify({ version: WORLD_GATES_VERSION, opened: [...state.opened].sort() });
}

/** 예전에 지름길마다 따로 쓰던 저장 키 ('open'이면 열린 것) */
export const LEGACY_GATE_KEYS: Record<string, string> = Object.fromEntries(
  SHORTCUT_GATES.map(item => [`untitled-rpg.${item.id}`, item.id]));

/**
 * 예전 키에 남은 열림 기록을 새 상태로 옮긴다. 돌려준 removeKeys는 저장한 뒤 지운다.
 * read는 키를 읽는 함수(localStorage.getItem)다.
 */
export function migrateLegacyGates(state: WorldGateState, read: (key: string) => string | null): { state: WorldGateState; removeKeys: string[] } {
  const opened = new Set(state.opened);
  const removeKeys: string[] = [];
  for (const [key, id] of Object.entries(LEGACY_GATE_KEYS)) {
    const value = read(key);
    if (value === null) continue;
    removeKeys.push(key);
    if (value === 'open') opened.add(id);
  }
  return { state: removeKeys.length ? { ...state, opened } : state, removeKeys };
}

export function gateOpened(state: WorldGateState, id: string): boolean {
  return state.opened.has(id);
}

/** 금 간 벽 앞의 자리: 깨기 전에는 살펴보기(능력이 있으면 파쇄로 치는 자리), 깬 뒤에는 너머의 굴로 들어가는 자리 */
function wallSpot(spot: Interactable, opened: boolean, canBreak: boolean): Interactable {
  const cave = caveBehind(spot.id);
  if (!cave) return spot;
  if (!opened) return canBreak ? { ...spot, needs: 'shatter' } : spot;
  const { inspect: _closed, needs: _needs, ...place } = spot;
  return { ...place, enter: { to: cave.id, at: { ...CAVE_ENTRY }, label: cave.name, inward: true } };
}

/** 저장된 열림 상태에 맞춰 금 간 벽의 원화와 그 앞의 자리를 고른다. canBreak는 벽을 깨는 능력(파쇄 일격)이 있는지 */
export function crackedWallMap(map: GameMap, state: WorldGateState, canBreak = false): GameMap {
  if (!map.props.some(prop => prop.frame === 'cracked-wall')) return map;
  return { ...map, interactables: map.interactables.map(spot => wallSpot(spot, gateOpened(state, spot.id), canBreak)), props: map.props.map(prop => {
    if (prop.frame !== 'cracked-wall' || !prop.id) return prop;
    const texture = `${prop.id}-${gateOpened(state, prop.id) ? 'open' : 'closed'}`;
    return prop.texture === texture ? prop : { ...prop, texture };
  }) };
}

/** 연 기록을 더한 새 상태. 이미 열렸거나 모르는 id면 같은 상태를 돌려준다. */
export function openGate(state: WorldGateState, id: string): WorldGateState {
  if (state.opened.has(id) || !KNOWN_GATES.has(id)) return state;
  return { ...state, opened: new Set([...state.opened, id]) };
}
