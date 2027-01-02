import type { SaveSlices, SaveSlot } from '../save/SaveStore.ts';
import type { SaveStorage } from '../entities/saveData.ts';
import type { MapId, Point } from '../world/maps.ts';

/**
 * 저장을 잠시 맡겨 두고 다른 저장으로 노는 일: 보스 연습(story/bossPractice.ts)과 루안의 수련(story/mindTraining.ts).
 * 지금 저장 전부를 진행 키 밖의 키(저장 칸마다 하나, borrowedSaveKey)에 맡기고 칸을 바꿔 쓴 뒤, 끝나면 그대로 되돌린다.
 * 그래서 하는 동안 잃거나 얻은 것은 남지 않고, 앱이 꺼져도 처음 화면에서 시작할 때 되돌아온다.
 */

/** 진행 키(untitled-rpg.)가 아니라서 묶은 저장의 칸이 되지 않고, 저장을 바꿔 써도 지워지지 않는다. */
export const PRACTICE_KEY = 'untitled-rpg-practice';

/** 슬롯별 연습 백업 키. 슬롯 0은 기존 PRACTICE_KEY를 그대로 유지한다. */
export function borrowedSaveKey(slot?: SaveSlot): string {
  return slot ? `${PRACTICE_KEY}.slot${slot}` : PRACTICE_KEY;
}

function slotOf(storage: SaveStorage | undefined): SaveSlot {
  return (storage as { readonly slot?: SaveSlot } | undefined)?.slot ?? 0;
}

const storageKey = (storage: SaveStorage | undefined): string => borrowedSaveKey(slotOf(storage));

/** 묶은 저장 전부를 읽고 바꿔 쓸 수 있는 저장소 (`SaveStore`) */
export interface PracticeStorage extends SaveStorage {
  snapshot(): SaveSlices;
  replaceAll(slices: SaveSlices): void;
}

/** 묶은 저장을 통째로 다룰 수 있는 저장소인가 (`browserStorage()`의 `SaveStore`) */
export function practiceStorage(storage: SaveStorage | undefined): PracticeStorage | undefined {
  const s = storage as Partial<PracticeStorage> | undefined;
  return typeof s?.snapshot === 'function' && typeof s.replaceAll === 'function' ? s as PracticeStorage : undefined;
}

/** 현재 연습·수련·기억 대련처럼 저장을 맡겨 둔 상태인지 확인한다. */
export function hasBorrowedSave(storage: SaveStorage | undefined): boolean {
  return !!new BorrowedSave(practiceStorage(storage)).file;
}

/** 끝난 뒤 돌아갈 자리 */
export interface ReturnSpot { readonly map: MapId; readonly at: Point; readonly hp: number }

export interface BorrowedFile {
  /** 무엇을 하는 중인지 (보스 연습의 id, 수련은 `mind:` 뒤에 도전 id) */
  readonly id: string;
  /** 맡겨 둔 저장 칸 */
  readonly slices: Record<string, string>;
  readonly back?: ReturnSpot;
  /** 맡긴 저장 칸. 키를 칸마다 나누기 전에 맡긴 것에는 없다(adoptSharedBorrow). */
  readonly slot?: SaveSlot;
}

function parseBorrowed(raw: string | null): BorrowedFile | undefined {
  if (!raw) return undefined;
  try {
    const data = JSON.parse(raw) as Partial<BorrowedFile>;
    if (typeof data.id !== 'string' || typeof data.slices !== 'object' || data.slices === null || Array.isArray(data.slices)) return undefined;
    const slices = Object.fromEntries(Object.entries(data.slices).filter(([, value]) => typeof value === 'string'));
    return { id: data.id, slices, ...(data.back ? { back: data.back } : {}), ...(data.slot === undefined ? {} : { slot: data.slot }) };
  } catch {
    return undefined;
  }
}

/**
 * 예전에는 모든 저장 칸이 PRACTICE_KEY 하나에 맡겼고, 그때 고른 칸의 것이었다. 그렇게 남은 것을 지금 칸의 키로 옮겨
 * 1번 칸이 다른 칸의 저장으로 덮이지 않게 한다. 칸을 바꿀 수 있기 전에(제목 화면에 들어설 때) 부른다.
 * 지금 칸에 이미 맡긴 것이 있어도 예전 것이 이긴다: 그것은 되돌리지 못한 연습용 저장을 다시 맡긴 것이다.
 */
export function adoptSharedBorrow(storage: SaveStorage | undefined): void {
  const slot = slotOf(storage);
  if (!storage || slot === 0) return;
  try {
    const shared = parseBorrowed(storage.getItem(PRACTICE_KEY));
    if (!shared || shared.slot !== undefined) return;
    storage.setItem(borrowedSaveKey(slot), JSON.stringify({ ...shared, slot }));
    storage.removeItem(PRACTICE_KEY);
  } catch { /* 저장소가 막혀 있으면 그대로 둔다 */ }
}

/** 상태는 저장소에만 있어, 필요할 때마다 만들어 써도 된다. */
export class BorrowedSave {
  private readonly storage: PracticeStorage | undefined;

  constructor(storage: PracticeStorage | undefined) {
    this.storage = storage;
  }

  /** 지금 맡겨 둔 것 */
  get file(): BorrowedFile | undefined {
    try {
      return parseBorrowed(this.storage?.getItem(storageKey(this.storage)) ?? null);
    } catch {
      return undefined;
    }
  }

  /**
   * 저장을 맡기고 make가 만든 칸으로 바꿔 쓴다. 이미 맡겨 둔 것이 있으면 처음 맡긴 저장(과 돌아갈 자리)을 그대로 둔다.
   * 저장소가 없거나 쓰지 못하면 아무것도 바꾸지 않고 false.
   */
  begin(id: string, make: (base: SaveSlices) => SaveSlices, back?: ReturnSpot): boolean {
    if (!this.storage) return false;
    const key = storageKey(this.storage);
    let before: string | null;
    try { before = this.storage.getItem(key); } catch { return false; }
    try {
      const kept = this.file, slices = kept?.slices ?? this.storage.snapshot(), spot = kept?.back ?? back;
      this.storage.setItem(key, JSON.stringify({ id, slot: slotOf(this.storage), slices, ...(spot ? { back: spot } : {}) }));
      this.storage.replaceAll(make(slices));
      return true;
    } catch {
      // 바꿔 쓰지 못했으면 방금 맡긴 것을 되돌려, 다음 실행에서 본편 저장이 덮어써지지 않게 한다.
      try {
        if (before === null) this.storage.removeItem(key);
        else this.storage.setItem(key, before);
      } catch { /* 되돌리기도 막히면 포기한다 */ }
      return false;
    }
  }

  /**
   * 맡겨 둔 저장에 남길 것만 적는다(수련의 기록과 상금). id를 주면 무엇을 하는 중인지도 함께 바꾼다.
   * 맡긴 것이 없거나 쓰지 못하면 false.
   */
  amend(change: (slices: SaveSlices) => SaveSlices, id?: string): boolean {
    const file = this.file;
    if (!file || !this.storage) return false;
    try {
      this.storage.setItem(storageKey(this.storage), JSON.stringify({ ...file, ...(id ? { id } : {}), slices: change(file.slices) }));
      return true;
    } catch {
      return false;
    }
  }

  /** 맡겨 둔 저장을 되돌리고, 맡겼던 것을 돌려준다. 맡긴 것이 없거나 되돌리지 못하면 undefined. */
  end(): BorrowedFile | undefined {
    const file = this.file;
    if (!file || !this.storage) return undefined;
    try {
      this.storage.replaceAll(file.slices);
      this.storage.removeItem(storageKey(this.storage));
      return file;
    } catch {
      return undefined;
    }
  }
}
