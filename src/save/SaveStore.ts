/**
 * 진행 저장 하나로 묶기 (Phaser 없음, `tools/save-store.test.mjs`).
 *
 * 예전에는 진행을 키 19개(`untitled-rpg.save`, `.quests`, `.inventory` …)에 따로 저장해서, 앱이 중간에 꺼지면
 * 일부 키만 새 값인 상태가 남을 수 있었다. 이제 진행 키는 모두 `untitled-rpg.game` 하나에 칸(slice)으로 담고
 * 한 번의 `setItem`으로 통째로 쓴다. 칸의 내용은 예전 키의 문자열 그대로라서, 칸마다 지금의 순수
 * `parse…`/`serialize…` 함수가 그대로 읽고 쓴다(잘못된 칸 하나만 버리는 방식도 그대로다).
 *
 * `SaveStore`는 그 자체가 `SaveStorage`라서, 게임 코드는 예전처럼 `getItem(QUEST_SAVE_KEY)`를 부르면 된다.
 * - 진행 키(`untitled-rpg.`로 시작하고 설정·묶은 저장·백업이 아닌 키)는 묶은 저장의 칸으로 간다.
 * - 설정(`untitled-rpg.settings`)처럼 일부러 떼어 둔 키와 다른 키는 그대로 원래 저장소에 간다.
 * - 만들 때 낱개로 남은 옛 키를 찾아 칸으로 옮기고, 새 저장을 쓴 뒤에만 옛 키를 지운다(첫 실행의 옮기기).
 * - 쓸 때마다 직전 저장을 `untitled-rpg.game.bak`에 남기고, 묶은 저장이 깨졌으면 그것을 읽는다.
 * - 저장 형식이 바뀌면 `GAME_SAVE_MIGRATIONS`에 옮기는 함수를 하나 더해 버전을 올린다.
 */
import type { SaveStorage } from '../entities/saveData.ts';
import { SETTINGS_KEY } from '../ui/settingsData.ts';

export const SAVE_PREFIX = 'untitled-rpg.';
export const GAME_SAVE_KEY = 'untitled-rpg.game';
export const GAME_SAVE_BACKUP_KEY = 'untitled-rpg.game.bak';
export const ACTIVE_SLOT_KEY = 'untitled-rpg.slot';
export const SAVE_SLOT_COUNT = 3;
export type SaveSlot = 0 | 1 | 2;
export const SAVE_SLOTS: readonly SaveSlot[] = [0, 1, 2];

/** 슬롯 번호를 0~2 범위로 맞춘다. 잘못된 값은 0(기본 슬롯). */
export function clampSaveSlot(value: unknown): SaveSlot {
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (n === 1 || n === 2) return n;
    return 0;
  }
  return value === 1 || value === 2 ? value : 0;
}

/** 슬롯별 묶은 저장 키와 백업 키. 슬롯 0은 기존 키를 그대로 써서 이전 저장과 100% 호환한다. */
export function slotSaveKeys(slot: SaveSlot): { readonly key: string; readonly backupKey: string } {
  if (slot === 0) return { key: GAME_SAVE_KEY, backupKey: GAME_SAVE_BACKUP_KEY };
  return { key: `${GAME_SAVE_KEY}.slot${slot}`, backupKey: `${GAME_SAVE_KEY}.slot${slot}.bak` };
}

/** 현재 선택된 저장 슬롯(0~2). 읽을 수 없으면 0. */
export function getActiveSlot(raw: RawStorage | undefined): SaveSlot {
  if (!raw) return 0;
  try {
    return clampSaveSlot(raw.getItem(ACTIVE_SLOT_KEY));
  } catch {
    return 0;
  }
}

/** 현재 저장 슬롯을 바꾼다. 성공하면 true. */
export function setActiveSlot(raw: RawStorage | undefined, slot: SaveSlot): boolean {
  if (!raw) return false;
  try {
    raw.setItem(ACTIVE_SLOT_KEY, String(clampSaveSlot(slot)));
    return true;
  } catch {
    return false;
  }
}

/** 칸 이름(예전 키) → 그 키에 저장하던 문자열 */
export type SaveSlices = Readonly<Record<string, string>>;

/** i번째 함수는 버전 i + 1의 칸을 버전 i + 2로 옮긴다. */
export type SaveMigration = (slices: SaveSlices) => SaveSlices;

/** 지금은 옮길 것이 없다. 형식을 바꿀 때 여기에 하나씩 더한다. */
export const GAME_SAVE_MIGRATIONS: readonly SaveMigration[] = [];

/** 묶은 저장의 버전: 1부터 옮기는 함수 하나마다 1씩 오른다. */
export function gameSaveVersion(migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS): number {
  return 1 + migrations.length;
}

/** 낱개 키를 훑을 수 있는 저장소(localStorage). 훑을 수 없으면 옛 키 옮기기만 건너뛴다. */
export interface RawStorage extends SaveStorage {
  readonly length?: number;
  key?(index: number): string | null;
}

/** 묶은 저장의 칸으로 가는 키인가 (설정·슬롯·묶은 저장·백업·저장소 시험 키는 아니다) */
export function isProgressKey(key: string): boolean {
  return key.startsWith(SAVE_PREFIX)
    && key !== SETTINGS_KEY
    && key !== ACTIVE_SLOT_KEY
    && key !== GAME_SAVE_KEY
    && key !== GAME_SAVE_BACKUP_KEY
    && !key.startsWith(`${GAME_SAVE_KEY}.`)
    && !key.endsWith('.probe');
}

interface GameSaveFile {
  v: number;
  slices: Record<string, string>;
}

/**
 * 묶은 저장의 문자열을 읽는다. 깨졌거나 모양이 틀리면 null. 문자열이 아닌 칸만 버린다.
 * 옛 버전이면 옮기는 함수를 차례로 거치고, 더 새 버전(앱을 되돌린 경우)이면 칸을 그대로 읽는다.
 */
export function parseGameSave(raw: string | null, migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS): SaveSlices | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { v, slices } = data as Partial<GameSaveFile>;
  if (!Number.isInteger(v) || v! < 1) return null;
  if (typeof slices !== 'object' || slices === null || Array.isArray(slices)) return null;
  let kept: SaveSlices = Object.fromEntries(
    Object.entries(slices).filter(([key, value]) => isProgressKey(key) && typeof value === 'string'),
  );
  for (let version = v!; version < gameSaveVersion(migrations); version++) kept = migrations[version - 1](kept);
  return kept;
}

export function serializeGameSave(slices: SaveSlices, migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS): string {
  const file: GameSaveFile = { v: gameSaveVersion(migrations), slices: { ...slices } };
  return JSON.stringify(file);
}

/** 저장 백업 내보내기: 사람이 읽을 수 있는 JSON 문자열을 만든다. 비어 있으면 null. */
export function exportGameSaveJson(
  store: Pick<SaveStore, 'snapshot'> | undefined,
  migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS,
): string | null {
  if (!store) return null;
  const slices = store.snapshot();
  if (Object.keys(slices).length === 0) return null;
  const file: GameSaveFile = { v: gameSaveVersion(migrations), slices: { ...slices } };
  return JSON.stringify(file, null, 2);
}

export type ImportSaveResult =
  | { readonly ok: true; readonly sliceCount: number }
  | { readonly ok: false; readonly error: string };

/** 백업 JSON 문자열을 검증해 현재 슬롯에 덮어쓴다. 깨졌거나 빈 파일이면 기존 저장을 건드리지 않는다. */
export function importGameSaveJson(
  store: Pick<SaveStore, 'replaceAll'> | undefined,
  rawJson: string,
  migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS,
): ImportSaveResult {
  if (!store) return { ok: false, error: '저장소를 사용할 수 없어요.' };
  const parsed = parseGameSave(rawJson, migrations);
  if (!parsed) return { ok: false, error: '올바른 저장 백업 파일(JSON)이 아니에요.' };
  const sliceCount = Object.keys(parsed).length;
  if (sliceCount === 0) return { ok: false, error: '불러올 진행 기록이 들어 있지 않아요.' };
  try {
    store.replaceAll(parsed);
    return { ok: true, sliceCount };
  } catch {
    return { ok: false, error: '저장 공간이 부족하거나 쓰기가 막혀 있어요.' };
  }
}

export class SaveStore implements SaveStorage {
  readonly slot: SaveSlot;
  private readonly raw: RawStorage;
  private readonly migrations: readonly SaveMigration[];
  private readonly saveKey: string;
  private readonly backupKey: string;
  /** 마지막으로 읽은 묶은 저장의 문자열(같으면 다시 풀지 않는다) */
  private seen: string | null | undefined;
  private slices: SaveSlices = {};
  /** 마지막으로 제대로 읽거나 쓴 저장 문자열: 다음에 쓸 때 백업으로 남긴다. */
  private lastGood: string | undefined;

  constructor(raw: RawStorage, migrations: readonly SaveMigration[] = GAME_SAVE_MIGRATIONS, slot?: SaveSlot) {
    this.raw = raw;
    this.migrations = migrations;
    this.slot = slot === undefined ? getActiveSlot(raw) : clampSaveSlot(slot);
    const keys = slotSaveKeys(this.slot);
    this.saveKey = keys.key;
    this.backupKey = keys.backupKey;
    if (this.slot === 0) this.absorbLooseKeys();
  }

  getItem(key: string): string | null {
    if (!isProgressKey(key)) return this.raw.getItem(key);
    return this.load()[key] ?? null;
  }

  setItem(key: string, value: string): void {
    if (!isProgressKey(key)) {
      this.raw.setItem(key, value);
      return;
    }
    const slices = this.load();
    if (slices[key] === value) return;
    this.write({ ...slices, [key]: value });
  }

  removeItem(key: string): void {
    if (!isProgressKey(key)) {
      this.raw.removeItem(key);
      return;
    }
    const slices = this.load();
    if (!(key in slices)) return;
    const { [key]: _gone, ...rest } = slices;
    this.write(rest);
  }

  /** 지금 칸 전부(테스트·점검·보스 연습의 맡겨 두기용) */
  snapshot(): SaveSlices {
    return this.load();
  }

  /** 칸 전부를 한 번에 바꿔 쓴다(보스 연습의 시작과 되돌리기, story/bossPractice.ts). 진행 키가 아닌 칸은 버린다. */
  replaceAll(slices: SaveSlices): void {
    this.write(Object.fromEntries(Object.entries(slices).filter(([key, value]) => isProgressKey(key) && typeof value === 'string')));
  }

  /** 다른 곳(같은 저장소를 쓰는 다른 `SaveStore`)이 쓴 것도 보이도록 매번 원래 저장소의 문자열을 본다. */
  private load(): SaveSlices {
    const text = this.raw.getItem(this.saveKey);
    if (text === this.seen) return this.slices;
    this.seen = text;
    const main = parseGameSave(text, this.migrations);
    if (main) {
      this.slices = main;
      this.lastGood = text!;
      return main;
    }
    // 묶은 저장이 없거나 깨졌다: 백업이 있으면 그것을 읽는다.
    const backupText = this.raw.getItem(this.backupKey);
    const backup = parseGameSave(backupText, this.migrations);
    this.slices = backup ?? {};
    this.lastGood = backup ? backupText! : undefined;
    return this.slices;
  }

  /** 통째로 한 번에 쓴다. 쓰기가 실패하면(저장 공간 부족 등) 예외를 그대로 넘겨, 부른 쪽의 처리를 따른다. */
  private write(slices: SaveSlices): void {
    const text = serializeGameSave(slices, this.migrations);
    const previous = this.lastGood;
    this.raw.setItem(this.saveKey, text);
    this.seen = text;
    this.slices = slices;
    this.lastGood = text;
    if (previous === undefined || previous === text) return;
    try {
      this.raw.setItem(this.backupKey, previous);
    } catch {
      // 백업을 못 써도 본 저장은 이미 들어갔다.
    }
  }

  /** 낱개로 남은 옛 진행 키를 칸으로 옮긴다. 낱개 키가 칸보다 우선한다(묶기 전 앱이 쓴 마지막 값). */
  private absorbLooseKeys(): void {
    const { length, key } = this.raw;
    if (typeof length !== 'number' || typeof key !== 'function') return;
    const loose: Record<string, string> = {};
    for (let i = 0; i < length; i++) {
      const name = key.call(this.raw, i);
      if (name === null || !isProgressKey(name)) continue;
      const value = this.raw.getItem(name);
      if (value !== null) loose[name] = value;
    }
    const names = Object.keys(loose);
    if (names.length === 0) return;
    const merged = { ...this.load(), ...loose };
    try {
      this.write(merged);
    } catch {
      // 새 저장을 못 썼으면 옛 키를 그대로 두고, 이번 실행은 옮긴 칸을 메모리에서 읽는다(다음 쓰기 때 다시 쓴다).
      this.slices = merged;
      return;
    }
    for (const name of names) {
      try {
        this.raw.removeItem(name);
      } catch {
        // 지우지 못한 키는 다음 실행에 다시 옮긴다(같은 값이라 해가 없다).
      }
    }
  }
}
