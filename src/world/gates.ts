import type { AbilityId } from '../entities/abilities.ts';
import { CAVE_ENTRY, caveBehind } from './hiddenCaves.ts';
import type { Interactable } from './interactables.ts';
import type { GameMap } from './maps.ts';

/**
 * 지름길·숨은 구역의 열림 기록 (docs/metroidvania-design.md 6-2).
 * - 지름길(shortcut): 현장에서 여는 물리 지름길.
 * - 숨은 구역(hidden-area): 여섯 탐색 능력(entities/abilities.ts)으로 여는 문 22곳.
 *   각 문을 열면 너머의 숨은 굴(world/hiddenCaves.ts)으로 들어간다.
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
  { id: 'ferry-back-gate', kind: 'shortcut', label: '모르간 창고 뒷문' },
  { id: 'gorge-rope-ladder', kind: 'shortcut', label: '순례 협곡 밧줄 사다리' },
];

/** 능력이 있어야 여는 숨은 구역 22곳 (1~14장 맵 전역에 6단계 능력별로 배치). */
export const HIDDEN_GATES: Gate[] = [
  // ① 파쇄 일격 (13장 해금 · 즉시 진입 가능, 5곳)
  { id: 'forest-cracked-wall', kind: 'hidden-area', label: '이끼 낀 금 간 바위', needs: 'shatter' },
  { id: 'east-pass-cracked-wall', kind: 'hidden-area', label: '절벽 옆 금 간 바위', needs: 'shatter' },
  { id: 'foundry-cracked-wall', kind: 'hidden-area', label: '가마 옆 금 간 벽', needs: 'shatter' },
  { id: 'ridge-cracked-boulder', kind: 'hidden-area', label: '금이 간 설벽 바위', needs: 'shatter' },
  { id: 'gorge-cracked-wall', kind: 'hidden-area', label: '갈라진 화산암 벽', needs: 'shatter' },
  // ② 도약 점프 (18장 해금 · 끊어진 다리/틈새, 3곳)
  { id: 'stream-gap-crossing', kind: 'hidden-area', label: '끊어진 개울 징검다리', needs: 'gap-dash' },
  { id: 'swamp-gap-crossing', kind: 'hidden-area', label: '깊은 진흙 웅덩이 틈', needs: 'gap-dash' },
  { id: 'river-broken-span', kind: 'hidden-area', label: '끊긴 옛 돌다리', needs: 'gap-dash' },
  // ③ 희미한 빛 (23장 해금 · 보이지 않는 결계 문/봉인석, 4곳)
  { id: 'field-light-monolith', kind: 'hidden-area', label: '무너진 고대 비석 뒤', needs: 'light' },
  { id: 'island-light-seal', kind: 'hidden-area', label: '사당 뒤편 봉인석', needs: 'light' },
  { id: 'backwood-light-arch', kind: 'hidden-area', label: '물안개 속 흐릿한 돌문', needs: 'light' },
  { id: 'sanctum-light-door', kind: 'hidden-area', label: '희미한 문양 석문', needs: 'light' },
  // ④ 허무 (29장 해금 · 검붉은 부식 결정벽/봉인 결계/시공 균열, 3곳)
  { id: 'forest-void-barrier', kind: 'hidden-area', label: '짙은 부식 덩굴 결계', needs: 'void' },
  { id: 'sanctum-void-door', kind: 'hidden-area', label: '봉인된 심층 결계 문', needs: 'void' },
  { id: 'gorge-void-rift', kind: 'hidden-area', label: '채석장 끝 잿빛 틈', needs: 'void' },
  // ⑤ 근원의 울림 (37장 해금 · 빛+허무 이중 봉인, 4곳)
  { id: 'blizzard-origin-seal', kind: 'hidden-area', label: '이중 문양의 설벽 문', needs: 'origin-pulse' },
  { id: 'spring-origin-gate', kind: 'hidden-area', label: '샘터 너머 이중 봉인문', needs: 'origin-pulse' },
  { id: 'ruins-origin-vault', kind: 'hidden-area', label: '오르웬 이중 봉인 서고', needs: 'origin-pulse' },
  { id: 'plateau-origin-gate', kind: 'hidden-area', label: '절벽 속 이중 봉인문', needs: 'origin-pulse' },
  // ⑥ 시간 감속 (43장 근원의 울림 업그레이드 해금 · 시간제한/고속 닫힘 석문, 3곳)
  { id: 'willow-time-gate', kind: 'hidden-area', label: '빠르게 닫히는 옛 석문', needs: 'time-slow' },
  { id: 'lily-time-arch', kind: 'hidden-area', label: '순식간에 닫히는 백합 석문', needs: 'time-slow' },
  { id: 'camp-time-vault', kind: 'hidden-area', label: '기계장치 시간 석문', needs: 'time-slow' },
];

export const hiddenGateFor = (id: string): Gate | undefined => HIDDEN_GATES.find(gate => gate.id === id);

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

/** 능력 잠금 문 앞의 자리: 열기 전에는 살펴보기(필요한 능력을 배웠으면 needs 표시), 연 뒤에는 너머의 숨은 굴로 들어가는 자리 */
function wallSpot(spot: Interactable, opened: boolean, owned: ReadonlySet<AbilityId>): Interactable {
  const cave = caveBehind(spot.id);
  const gate = hiddenGateFor(spot.id);
  if (!cave || !gate) return spot;
  if (!opened) return gate.needs && owned.has(gate.needs) ? { ...spot, needs: gate.needs } : spot;
  const { inspect: _closed, needs: _needs, ...place } = spot;
  return { ...place, enter: { to: cave.id, at: { ...CAVE_ENTRY }, label: cave.name, inward: true } };
}

/**
 * 저장된 열림 상태에 맞춰 능력 잠금 문의 원화와 그 앞의 자리를 고른다.
 * owned가 boolean(true)이면 기존 호출과 호환되도록 shatter만 보유한 것으로 본다.
 */
export function crackedWallMap(map: GameMap, state: WorldGateState, owned: boolean | ReadonlySet<AbilityId> = false): GameMap {
  if (!map.props.some(prop => prop.frame === 'cracked-wall')) return map;
  const abilities: ReadonlySet<AbilityId> = typeof owned === 'boolean'
    ? (owned ? new Set<AbilityId>(['shatter']) : new Set<AbilityId>())
    : owned;
  return { ...map, interactables: map.interactables.map(spot => wallSpot(spot, gateOpened(state, spot.id), abilities)), props: map.props.map(prop => {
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
