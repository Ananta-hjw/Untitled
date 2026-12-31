import type { StyleRank } from './styleRank.ts';

/**
 * 보스전 전투 결산 추적기 (최고 스타일 랭크 · 정밀 패링 · 저스트 회피 · 무피격 여부).
 * Phaser를 쓰지 않아 `tools/boss-summary.test.mjs`가 직접 검증한다.
 */
const RANK_ORDER: readonly StyleRank[] = ['D', 'C', 'B', 'A', 'S'];

const RANK_GOLD: Readonly<Record<StyleRank, number>> = { D: 0, C: 25, B: 50, A: 85, S: 130 };
const RANK_XP: Readonly<Record<StyleRank, number>> = { D: 0, C: 15, B: 35, A: 65, S: 100 };
const NO_HIT_GOLD = 100;
const NO_HIT_XP = 80;

export function rankIndex(rank: StyleRank | undefined): number {
  return rank ? RANK_ORDER.indexOf(rank) : -1;
}

export function higherRank(a: StyleRank | undefined, b: StyleRank | undefined): StyleRank | undefined {
  return rankIndex(b) > rankIndex(a) ? b : a;
}

export function formatClearTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

export interface BossSummaryResult {
  readonly durationMs: number;
  readonly peakRank: StyleRank | undefined;
  readonly perfectParries: number;
  readonly justDodges: number;
  readonly hitsTaken: number;
  readonly noHit: boolean;
  readonly bonusGold: number;
  readonly bonusXp: number;
  readonly line: string;
}

export function summarizeBossFight(stats: {
  durationMs: number;
  peakRank: StyleRank | undefined;
  perfectParries: number;
  justDodges: number;
  hitsTaken: number;
}): BossSummaryResult {
  const durationMs = Math.max(0, Math.round(stats.durationMs));
  const noHit = stats.hitsTaken <= 0;
  const bonusGold = (stats.peakRank ? RANK_GOLD[stats.peakRank] : 0) + (noHit ? NO_HIT_GOLD : 0);
  const bonusXp = (stats.peakRank ? RANK_XP[stats.peakRank] : 0) + (noHit ? NO_HIT_XP : 0);

  const parts: string[] = [];
  if (stats.peakRank) parts.push(`최고 ${stats.peakRank}랭크`);
  if (stats.perfectParries > 0) parts.push(`정밀 패링 ${stats.perfectParries}회`);
  if (stats.justDodges > 0) parts.push(`저스트 회피 ${stats.justDodges}회`);
  if (noHit) parts.push('무피격!');
  parts.push(formatClearTime(durationMs));
  if (bonusGold > 0 || bonusXp > 0) {
    const reward = [bonusGold > 0 ? `+${bonusGold} G` : '', bonusXp > 0 ? `+${bonusXp} XP` : ''].filter(Boolean).join(' · ');
    parts.push(`보너스 ${reward}`);
  }
  return {
    durationMs,
    peakRank: stats.peakRank,
    perfectParries: stats.perfectParries,
    justDodges: stats.justDodges,
    hitsTaken: stats.hitsTaken,
    noHit,
    bonusGold,
    bonusXp,
    line: `전투 결산 · ${parts.join(' · ')}`,
  };
}

export class BossFightTracker {
  private startedAt?: number;
  private peakRank?: StyleRank;
  private perfectParries = 0;
  private justDodges = 0;
  private hitsTaken = 0;

  get active(): boolean {
    return this.startedAt !== undefined;
  }

  start(now: number): void {
    this.startedAt = now;
    this.peakRank = undefined;
    this.perfectParries = 0;
    this.justDodges = 0;
    this.hitsTaken = 0;
  }

  reset(): void {
    this.startedAt = undefined;
    this.peakRank = undefined;
    this.perfectParries = 0;
    this.justDodges = 0;
    this.hitsTaken = 0;
  }

  recordRank(rank: StyleRank | undefined): void {
    if (!this.active) return;
    this.peakRank = higherRank(this.peakRank, rank);
  }

  recordPerfectParry(): void {
    if (!this.active) return;
    this.perfectParries++;
  }

  recordJustDodge(): void {
    if (!this.active) return;
    this.justDodges++;
  }

  recordHitTaken(): void {
    if (!this.active) return;
    this.hitsTaken++;
  }

  finish(now: number, currentRank?: StyleRank): BossSummaryResult | undefined {
    if (this.startedAt === undefined) return undefined;
    const result = summarizeBossFight({
      durationMs: Math.max(0, now - this.startedAt),
      peakRank: higherRank(this.peakRank, currentRank),
      perfectParries: this.perfectParries,
      justDodges: this.justDodges,
      hitsTaken: this.hitsTaken,
    });
    this.reset();
    return result;
  }
}
