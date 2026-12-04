import type { SaveStorage } from '../entities/saveData.ts';

/**
 * 회복 물약 (메트로배니아식 물약 병).
 *
 * 물약은 가방에 쌓이는 아이템이 아니다. 시온은 물약 병 하나를 들고 다니며, 병에 든 횟수(left)만큼 마실 수 있다.
 * - 처음에는 최대 2회, 한 번에 체력 50.
 * - 치유소에서 치료받으면(로웬 치유소 침대, 에일라의 치료) 최대 횟수까지 다시 찬다.
 * - 이야기가 진행되면 upgradeFlask()로 최대 횟수(extraCharges)나 한 번에 채우는 체력(extraHeal)을 늘린다.
 * 완료한 퀘스트의 회복량 강화는 장면에서 bonus로 넘긴다.
 * 이 파일은 Phaser를 쓰지 않아 tools/heal-flask.test.mjs가 직접 불러 검사한다.
 */
export const FLASK = {
  /** 처음 최대 횟수 */
  baseCharges: 2,
  /** 처음 한 번에 채우는 체력 */
  baseHeal: 50,
  /** 연달아 눌러 두 번 마시지 않게 하는 짧은 간격 (게임 시계 ms) */
  cooldownMs: 1200,
  /** 늘릴 수 있는 최대 횟수의 한도 */
  maxCharges: 10,
} as const;

export interface FlaskState {
  /** 병에 남은 횟수 */
  left: number;
  /** 이야기로 늘어난 최대 횟수 */
  extraCharges: number;
  /** 이미 반영한 퀘스트 단계 보상의 추가 횟수 */
  questCharges?: number;
  /** 이야기로 늘어난 한 번의 회복량 */
  extraHeal: number;
}

export function newFlask(): FlaskState {
  return { left: FLASK.baseCharges, extraCharges: 0, extraHeal: 0 };
}

/** 최대 횟수 */
export function flaskMax(flask: FlaskState): number {
  return Math.min(FLASK.maxCharges, FLASK.baseCharges + flask.extraCharges + (flask.questCharges ?? 0));
}

/** 한 번 마실 때 채우는 체력 (bonus: 완료한 퀘스트의 강화 효과) */
export function flaskHeal(flask: FlaskState, bonus = 0): number {
  return FLASK.baseHeal + flask.extraHeal + bonus;
}

/** 지금 마실 수 있는지: 남은 횟수가 있고, 살아 있고, 체력이 모자랄 때 */
export function canDrink(flask: FlaskState, hp: number, maxHp: number): boolean {
  return flask.left > 0 && hp > 0 && hp < maxHp;
}

/** 한 번 마신다. 못 마시면 null. heal은 실제로 채워지는 양(최대 체력을 넘지 않는다). */
export function drinkFlask(flask: FlaskState, hp: number, maxHp: number, bonus = 0): { flask: FlaskState; heal: number } | null {
  if (!canDrink(flask, hp, maxHp)) return null;
  return { flask: { ...flask, left: flask.left - 1 }, heal: Math.min(flaskHeal(flask, bonus), maxHp - hp) };
}

/** 최대 횟수까지 가득 채운다 (치유소). */
export function refillFlask(flask: FlaskState): FlaskState {
  return { ...flask, left: flaskMax(flask) };
}

/** 이야기 보상으로 병을 키운다. 늘어난 횟수만큼 바로 채워 준다. */
export function upgradeFlask(flask: FlaskState, gain: { charges?: number; heal?: number }): FlaskState {
  const before = flaskMax(flask);
  const next = { ...flask, extraCharges: flask.extraCharges + Math.max(0, gain.charges ?? 0), extraHeal: flask.extraHeal + Math.max(0, gain.heal ?? 0) };
  return { ...next, left: Math.min(flaskMax(next), flask.left + (flaskMax(next) - before)) };
}

/** 새 퀘스트 단계 보상만 반영하고, 추가된 자리만 채운다. */
export function applyStepFlaskCharges(flask: FlaskState, earned: number): FlaskState {
  if (earned <= (flask.questCharges ?? 0)) return flask;
  const next = { ...flask, questCharges: earned };
  return { ...next, left: flask.left + flaskMax(next) - flaskMax(flask) };
}

// ---------------------------------------------------------------- 저장

export const FLASK_SAVE_KEY = 'untitled-rpg.flask';
const FLASK_SAVE_VERSION = 1;

/** 저장된 문자열을 읽는다. 없거나 깨졌으면 새 병(가득 찬 2회). 이상한 값은 그 칸만 기본값으로 둔다. */
export function parseFlask(raw: string | null): FlaskState {
  const flask = newFlask();
  if (!raw) return flask;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return flask; }
  if (typeof data !== 'object' || data === null || (data as { version?: unknown }).version !== FLASK_SAVE_VERSION) return flask;
  const { left, extraCharges, extraHeal, questCharges } = data as Record<string, unknown>;
  const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 ? v as number : undefined;
  flask.extraCharges = Math.min(FLASK.maxCharges - FLASK.baseCharges, count(extraCharges) ?? 0);
  flask.extraHeal = count(extraHeal) ?? 0;
  const claimed = count(questCharges);
  if (claimed) flask.questCharges = claimed;
  flask.left = Math.min(flaskMax(flask), count(left) ?? flaskMax(flask));
  return flask;
}

export function serializeFlask(flask: FlaskState): string {
  return JSON.stringify({ ...flask, version: FLASK_SAVE_VERSION });
}

export function loadFlask(storage: SaveStorage | undefined): FlaskState {
  try { return parseFlask(storage?.getItem(FLASK_SAVE_KEY) ?? null); } catch { return newFlask(); }
}

export function saveFlask(storage: SaveStorage | undefined, flask: FlaskState): void {
  try { storage?.setItem(FLASK_SAVE_KEY, serializeFlask(flask)); } catch { /* 저장소가 막혀 있으면 이번 실행 동안만 기억한다 */ }
}
