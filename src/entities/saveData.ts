import { PROGRESSION } from '../config.ts';
import { xpToNext, type Progress } from './progression.ts';
import { SaveStore, type RawStorage, type SaveSlot } from '../save/SaveStore.ts';

/**
 * 진행 상황 저장.
 *
 * 브라우저와 안드로이드 앱(WebView) 모두 localStorage에 저장한다. 앱을 지우면 함께 지워진다.
 * 저장소는 인자로 받는다. 게임은 localStorage를 감싼 `SaveStore`(진행 키를 `untitled-rpg.game` 하나로 묶는다)를,
 * 테스트는 가짜 저장소를 넘긴다.
 * 이 파일은 Phaser를 쓰지 않아 tools/save.test.mjs가 직접 불러 검사한다.
 */

export const SAVE_KEY = 'untitled-rpg.save';
/** 저장 형식이 바뀌면 올린다. 다른 버전의 저장은 읽지 않고 새로 시작한다. */
export const SAVE_VERSION = 1;

/** localStorage에서 쓰는 부분만 */
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 저장소가 막혀 있거나 용량이 찼을 때도 예외를 던지지 않는 읽기·쓰기·지우기 */
export function readSafe(storage: SaveStorage | undefined, key: string): string | null {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

export function writeSafe(storage: SaveStorage | undefined, key: string, value: string): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeSafe(storage: SaveStorage | undefined, key: string): boolean {
  try {
    if (!storage) return false;
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

interface SaveFile {
  version: number;
  level: number;
  xp: number;
}

/** 저장된 문자열을 읽는다. 없거나, 깨졌거나, 값이 말이 안 되면 null (새로 시작). */
export function parseSave(raw: string | null): Progress | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { version, level, xp } = data as Partial<SaveFile>;
  if (version !== SAVE_VERSION) return null;
  if (!Number.isInteger(level) || !Number.isInteger(xp)) return null;
  if (level! < 1 || level! > PROGRESSION.maxLevel || xp! < 0) return null;
  // 수치를 조정해서 필요 경험치가 줄었으면 다음 레벨 직전까지만 인정한다.
  const need = xpToNext(level!);
  return { level: level!, xp: need === 0 ? 0 : Math.min(xp!, need - 1) };
}

export function serializeSave(progress: Progress): string {
  const file: SaveFile = { version: SAVE_VERSION, level: progress.level, xp: progress.xp };
  return JSON.stringify(file);
}

/** 저장된 진행 상황. 저장소를 쓸 수 없거나 저장이 없으면 null. */
export function loadProgress(storage: SaveStorage | undefined): Progress | null {
  if (!storage) return null;
  try {
    return parseSave(storage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

/** 저장한다. 저장소가 가득 찼거나 막혀 있으면 조용히 넘어간다 (게임은 계속된다). 성공하면 true. */
export function saveProgress(storage: SaveStorage | undefined, progress: Progress): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, serializeSave(progress));
    return true;
  } catch {
    return false;
  }
}

/** 저장을 지운다 (처음부터 다시 하기). */
export function clearProgress(storage: SaveStorage | undefined): void {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    // 지울 수 없으면 그대로 둔다.
  }
}

/** 브라우저 localStorage 원본을 쓸 수 있는지 확인해 돌려준다. 막혀 있으면 undefined. */
export function browserRawStorage(): RawStorage | undefined {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return undefined;
    const probe = `${SAVE_KEY}.probe`;
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return undefined;
  }
}

/** 특정 슬롯(생략 시 현재 선택된 슬롯)에 묶인 `SaveStore`. 사생활 보호 모드 등으로 막혀 있으면 undefined. */
export function browserSlotStorage(slot?: SaveSlot): SaveStore | undefined {
  const raw = browserRawStorage();
  return raw ? new SaveStore(raw, undefined, slot) : undefined;
}

/**
 * 게임에서 쓸 저장소: localStorage를 감싼 `SaveStore`. 진행 키는 묶은 저장의 칸으로, 설정은 그대로 간다.
 * 사생활 보호 모드 등으로 막혀 있으면 undefined.
 */
export function browserStorage(): SaveStorage | undefined {
  return browserSlotStorage();
}
