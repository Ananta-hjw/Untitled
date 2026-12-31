import { formatClearTime, higherRank } from '../combat/bossSummary.ts';
import type { StyleRank } from '../combat/styleRank.ts';
import { INVENTORY_SAVE_KEY, addGold, parseInventory, serializeInventory } from '../items/inventory.ts';
import type { SaveSlices } from '../save/SaveStore.ts';
import { BorrowedSave, type PracticeStorage, type ReturnSpot } from './borrowedSave.ts';
import { BOSS_PRACTICES, bossPractice, practiceSlices, type BossPractice, type BossPracticeId } from './bossPractice.ts';
import type { QuestState } from './quests.ts';

/**
 * 기억 속의 대련 (도전형 보스 재전):
 * 이미 쓰러뜨린 이야기 보스들을 다시 떠올려 클리어 타임 · 최고 스타일 랭크(S) · 무피격 배지에 도전한다.
 * 진행 동안은 저장을 맡겨 두고(story/borrowedSave.ts), 이기면 기록과 최초 달성 상금만 본편 저장에 반영한 뒤
 * 원래 자리로 돌아온다. 져도 잃는 것이 없다.
 * Phaser를 쓰지 않아 `tools/boss-rematch.test.mjs`가 직접 검증한다.
 */
export const BOSS_REMATCH_SAVE_KEY = 'untitled-rpg.boss-rematch';
export const REMATCH_ID_PREFIX = 'rematch:';

const VALID_RANKS = new Set<string>(['D', 'C', 'B', 'A', 'S']);

export const REMATCH_REWARDS = {
  firstClear: 150,
  firstSRank: 200,
  firstNoHit: 300,
} as const;

export interface BossRematchRecord {
  readonly clears: number;
  readonly bestTimeMs?: number;
  readonly bestRank?: StyleRank;
  readonly noHit: boolean;
}

export type BossRematchSave = Readonly<Partial<Record<BossPracticeId, BossRematchRecord>>>;

export function parseBossRematch(raw: string | null | undefined): BossRematchSave {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as { records?: Record<string, unknown> } | Record<string, unknown>;
    const source = data && typeof data === 'object' && 'records' in data && data.records && typeof data.records === 'object'
      ? data.records as Record<string, unknown>
      : (data as Record<string, unknown>);
    if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
    const out: Partial<Record<BossPracticeId, BossRematchRecord>> = {};
    for (const p of BOSS_PRACTICES) {
      const entry = source[p.id] as Partial<BossRematchRecord> | undefined;
      if (!entry || typeof entry !== 'object') continue;
      const clears = Number.isInteger(entry.clears) && (entry.clears as number) > 0 ? entry.clears as number : 0;
      if (clears <= 0) continue;
      const bestTimeMs = Number.isInteger(entry.bestTimeMs) && (entry.bestTimeMs as number) >= 0 ? entry.bestTimeMs as number : undefined;
      const bestRank = typeof entry.bestRank === 'string' && VALID_RANKS.has(entry.bestRank) ? entry.bestRank as StyleRank : undefined;
      out[p.id] = {
        clears,
        ...(bestTimeMs !== undefined ? { bestTimeMs } : {}),
        ...(bestRank !== undefined ? { bestRank } : {}),
        noHit: entry.noHit === true,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeBossRematch(save: BossRematchSave): string {
  return JSON.stringify({ version: 1, records: save });
}

/** 이미 본편에서 쓰러뜨려 기억 속의 대련이 열린 보스 목록 */
export function unlockedRematches(quests: QuestState): BossPractice[] {
  return BOSS_PRACTICES.filter(p => quests[p.quest]?.status === 'done');
}

/** 메뉴 버튼에 보여 줄 짧은 라벨: 장 · 이름 · 최고 기록 */
export function rematchLabel(boss: BossPractice, record?: BossRematchRecord): string {
  const base = `${boss.chapter} · ${boss.name}`;
  if (!record || record.clears <= 0) return base;
  const tags = [
    record.bestRank ? `${record.bestRank}랭크` : '',
    record.noHit ? '무피격' : '',
    record.bestTimeMs !== undefined ? formatClearTime(record.bestTimeMs) : '',
  ].filter(Boolean);
  return tags.length ? `${base}  [${tags.join(' · ')}]` : base;
}

export interface RematchOutcome {
  readonly slices: SaveSlices;
  readonly record: BossRematchRecord;
  readonly bonusGold: number;
  readonly badges: readonly string[];
  readonly newBestTime: boolean;
}

/** 기억 속의 대련 승리 기록과 최초 달성 상금을 맡겨 둔 본편 저장에 반영한다. */
export function settleRematchVictory(
  slices: SaveSlices,
  id: BossPracticeId,
  stats: { durationMs: number; peakRank?: StyleRank; noHit: boolean },
): RematchOutcome {
  const save = parseBossRematch(slices[BOSS_REMATCH_SAVE_KEY]);
  const prev = save[id];
  const durationMs = Math.max(0, Math.round(stats.durationMs));
  const bestTimeMs = prev?.bestTimeMs === undefined ? durationMs : Math.min(prev.bestTimeMs, durationMs);
  const newBestTime = prev?.bestTimeMs === undefined || durationMs < prev.bestTimeMs;
  const bestRank = higherRank(prev?.bestRank, stats.peakRank);
  const noHit = (prev?.noHit === true) || stats.noHit;
  const record: BossRematchRecord = {
    clears: (prev?.clears ?? 0) + 1,
    bestTimeMs,
    ...(bestRank ? { bestRank } : {}),
    noHit,
  };

  let bonusGold = 0;
  const badges: string[] = [];
  if (!prev || prev.clears === 0) {
    bonusGold += REMATCH_REWARDS.firstClear;
    badges.push('첫 기억 대련');
  }
  if (stats.peakRank === 'S' && prev?.bestRank !== 'S') {
    bonusGold += REMATCH_REWARDS.firstSRank;
    badges.push('S랭크 달성');
  }
  if (stats.noHit && !prev?.noHit) {
    bonusGold += REMATCH_REWARDS.firstNoHit;
    badges.push('무피격 배지');
  }

  const nextSave: BossRematchSave = { ...save, [id]: record };
  const nextSlices: SaveSlices = {
    ...slices,
    [BOSS_REMATCH_SAVE_KEY]: serializeBossRematch(nextSave),
    ...(bonusGold > 0
      ? { [INVENTORY_SAVE_KEY]: serializeInventory(addGold(parseInventory(slices[INVENTORY_SAVE_KEY] ?? null), bonusGold)) }
      : {}),
  };
  return { slices: nextSlices, record, bonusGold, badges, newBestTime };
}

export class BossRematchSession {
  private readonly borrowed: BorrowedSave;

  constructor(storage: PracticeStorage | undefined) {
    this.borrowed = new BorrowedSave(storage);
  }

  /** 지금 진행 중인 기억 속의 대련 보스 (없거나 일반 연습이면 undefined) */
  get active(): BossPractice | undefined {
    const id = this.borrowed.file?.id;
    if (!id || !id.startsWith(REMATCH_ID_PREFIX)) return undefined;
    return bossPractice(id.slice(REMATCH_ID_PREFIX.length));
  }

  get returnSpot(): ReturnSpot | undefined {
    return this.active ? this.borrowed.file?.back : undefined;
  }

  begin(id: BossPracticeId, back: ReturnSpot): BossPractice | undefined {
    const practice = bossPractice(id);
    if (!practice) return undefined;
    return this.borrowed.begin(`${REMATCH_ID_PREFIX}${id}`, base => practiceSlices(base, practice), back) ? practice : undefined;
  }

  /** 승리 시 본편 저장에 기록·상금을 반영한 뒤 본편 저장으로 되돌린다. */
  complete(stats: { durationMs: number; peakRank?: StyleRank; noHit: boolean }): {
    practice: BossPractice;
    outcome: RematchOutcome;
    back?: ReturnSpot;
  } | undefined {
    const practice = this.active;
    if (!practice) return undefined;
    let outcome: RematchOutcome | undefined;
    const amended = this.borrowed.amend(slices => {
      outcome = settleRematchVictory(slices, practice.id, stats);
      return outcome.slices;
    });
    if (!amended || !outcome) return undefined;
    const file = this.borrowed.end();
    if (!file) return undefined;
    return { practice, outcome, back: file.back };
  }

  /** 대련을 중단하고 본편 저장으로 되돌린다. */
  leave(): ReturnSpot | undefined {
    if (!this.active) return undefined;
    const file = this.borrowed.end();
    return file?.back;
  }
}
