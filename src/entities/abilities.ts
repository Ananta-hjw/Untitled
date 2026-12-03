/**
 * 시온의 4대 탐색 능력 (docs/metroidvania-design.md 3장).
 * - 틈새 도약(gap-dash): 회피 버튼으로 틈새·끊어진 곳을 건넌다.
 * - 파쇄 일격(shatter): 스킬 칸의 기술로 금 간 벽·바리케이드를 깬다.
 * - 희미한 빛(light), 허무(void): 이야기로 얻는 권능.
 * 지금은 어느 능력도 얻는 길이 없다(획득 시점 미정). 저장 형식과 보유 확인만 먼저 둔다.
 * Phaser를 쓰지 않아 tools/abilities.test.mjs가 직접 불러 검사한다.
 */

export type AbilityId = 'gap-dash' | 'shatter' | 'light' | 'void';

export const ABILITIES: readonly AbilityId[] = ['gap-dash', 'shatter', 'light', 'void'];

/** 화면에 쓰는 이름. 정체를 알기 전이라 빛·허무는 가칭으로 둔다(이오르하·눈물 같은 말은 쓰지 않는다). */
export const ABILITY_NAMES: Record<AbilityId, string> = {
  'gap-dash': '틈새 도약',
  shatter: '파쇄 일격',
  light: '희미한 빛',
  void: '허무',
};

export const ABILITY_SAVE_KEY = 'untitled-rpg.abilities';
const ABILITY_SAVE_VERSION = 1;

export function isAbilityId(value: unknown): value is AbilityId {
  return typeof value === 'string' && (ABILITIES as readonly string[]).includes(value);
}

/** 저장된 문자열에서 얻은 능력을 읽는다. 깨졌거나 모르는 값은 버린다. */
export function parseAbilities(raw: string | null): Set<AbilityId> {
  const owned = new Set<AbilityId>();
  if (!raw) return owned;
  try {
    const data = JSON.parse(raw) as { version?: unknown; owned?: unknown };
    if (data?.version !== ABILITY_SAVE_VERSION || !Array.isArray(data.owned)) return owned;
    for (const id of data.owned) if (isAbilityId(id)) owned.add(id);
  } catch {
    // 깨진 저장은 버린다.
  }
  return owned;
}

export function serializeAbilities(owned: ReadonlySet<AbilityId>): string {
  return JSON.stringify({ version: ABILITY_SAVE_VERSION, owned: ABILITIES.filter(id => owned.has(id)) });
}

/** 능력을 얻은 새 집합. 이미 있으면 같은 집합을 돌려준다. 한 번 얻은 능력은 잃지 않는다. */
export function learnAbility(owned: ReadonlySet<AbilityId>, id: AbilityId): ReadonlySet<AbilityId> {
  if (owned.has(id)) return owned;
  return new Set([...owned, id]);
}
