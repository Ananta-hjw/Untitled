/**
 * 저장소 슬라이스용 안전한 JSON 및 ID Set 직렬화 헬퍼 (Phaser 없음).
 * 각 모듈의 기존 `parse*` / `serialize*` 공개 시그니처를 유지한 채 보일러플레이트를 줄인다.
 */
export function readJson(raw: string | null | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function parseIdSet<T extends string>(
  raw: string | null | undefined,
  allowed: ReadonlySet<string>,
  arrayKey?: string,
): Set<T> {
  const set = new Set<T>();
  const data = readJson(raw);
  const list = arrayKey
    ? (data && typeof data === 'object' ? (data as Record<string, unknown>)[arrayKey] : undefined)
    : data;
  if (!Array.isArray(list)) return set;
  for (const item of list) {
    if (typeof item === 'string' && allowed.has(item)) set.add(item as T);
  }
  return set;
}

export function serializeIdSet<T extends string>(
  set: ReadonlySet<T>,
  orderedIds: readonly T[],
  arrayKey?: string,
): string {
  const list = orderedIds.filter(id => set.has(id));
  return JSON.stringify(arrayKey ? { [arrayKey]: list } : list);
}
