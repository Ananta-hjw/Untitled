/**
 * 시온의 여섯 탐색 능력 (docs/metroidvania-design.md 3장). 능력마다 여는 문은 world/gates.ts의 HIDDEN_GATES다.
 * - 파쇄 일격(shatter, 13장): 스킬 칸의 기술로 금 간 벽을 깬다. 기술을 배우면 함께 얻는다(entities/skills.ts의 ability).
 * - 도약 점프(gap-dash, 18장): 틈새와 끊어진 곳을 건넌다.
 * - 희미한 빛(light, 23장), 허무(void, 29장), 근원의 울림(origin-pulse, 37장), 시간 감속(time-slow, 43장): 이야기로 얻는 권능.
 * 지금 이야기에서 얻는 것은 파쇄 일격뿐이다.
 * Phaser를 쓰지 않아 tools/gates.test.mjs가 직접 불러 검사한다.
 */

export type AbilityId = 'gap-dash' | 'shatter' | 'light' | 'void' | 'origin-pulse' | 'time-slow';

export const ABILITIES: readonly AbilityId[] = ['gap-dash', 'shatter', 'light', 'void', 'origin-pulse', 'time-slow'];

/** 화면에 쓰는 이름. 정체를 알기 전이라 빛·허무는 가칭으로 둔다(이오르하·눈물 같은 말은 쓰지 않는다). */
export const ABILITY_NAMES: Record<AbilityId, string> = {
  'gap-dash': '도약 점프',
  shatter: '파쇄 일격',
  light: '희미한 빛',
  void: '허무',
  'origin-pulse': '근원의 울림',
  'time-slow': '시간 감속',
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
