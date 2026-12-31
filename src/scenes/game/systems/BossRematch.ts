// 기억 속의 대련을 드나드는 일 (규칙과 기록은 story/bossRematch.ts). Phaser를 쓰지 않아 tools/boss-rematch.test.mjs가 직접 검사한다.
// 메뉴에서 고르기 → 저장을 맡기고 보스 앞으로 → 승부가 나면 결과를 보여 주고 → 장면을 다시 열며 원래 자리로.
import { formatClearTime, type BossSummaryResult } from '../../../combat/bossSummary.ts';
import type { SaveStorage } from '../../../entities/saveData.ts';
import { BorrowedSave, practiceStorage, type ReturnSpot } from '../../../story/borrowedSave.ts';
import type { BossPracticeId } from '../../../story/bossPractice.ts';
import {
  BOSS_REMATCH_SAVE_KEY, BossRematchSession, parseBossRematch, rematchLabel, unlockedRematches, type RematchOutcome,
} from '../../../story/bossRematch.ts';
import type { QuestState } from '../../../story/quests.ts';
import type { MapId, Point } from '../../../world/maps.ts';

export interface BossRematchHost {
  readonly storage: SaveStorage | undefined;
  readonly quests: QuestState;
  readonly now: number;
  /** 끝나면 돌아올 자리 */
  readonly spot: ReturnSpot;
  callout(text: string): void;
  /** 저장이 바뀐 뒤 장면을 다시 연다. 자리를 주지 않으면 장면이 열리면서 스스로 정한다 (resume) */
  reopen(at?: { readonly map: MapId; readonly at: Point; readonly hp?: number }): void;
}

/** 결과를 보여 준 뒤 원래 자리로 돌아가기까지 (게임 시계 ms) */
export const REMATCH_RETURN_MS = 2400;

export class BossRematch {
  private readonly host: BossRematchHost;
  private returnAt?: number;

  constructor(host: BossRematchHost) {
    this.host = host;
  }

  /** 지금 겨루는 보스 */
  get active() { return this.session.active; }

  /** 승부가 나서 돌아가기를 기다리는 중인가: 그동안 뒷이야기는 이어지지 않는다 */
  get returning(): boolean { return this.returnAt !== undefined; }

  /** 메뉴에 놓을 보스들. 저장을 맡겨 둔 동안(연습·수련·대련)의 퀘스트는 진짜가 아니어서 고를 수 없다. */
  list(): { id: BossPracticeId; label: string }[] {
    const { storage, quests } = this.host;
    if (new BorrowedSave(practiceStorage(storage)).file) return [];
    const records = parseBossRematch(storage?.getItem(BOSS_REMATCH_SAVE_KEY));
    return unlockedRematches(quests).map(boss => ({ id: boss.id, label: rematchLabel(boss, records[boss.id]) }));
  }

  /** 시작하거나 다시 겨룬다(처음 맡긴 저장과 돌아갈 자리는 그대로다). 저장소를 쓸 수 없으면 false. */
  start(id: BossPracticeId): boolean {
    const practice = this.session.begin(id, this.host.spot);
    if (!practice) return false;
    this.host.reopen({ map: practice.map, at: { ...practice.at } });
    return true;
  }

  /** 승부가 났다. 대련 중이 아니면 아무 일도 하지 않고 false. */
  finish(won: boolean, summary: BossSummaryResult | undefined): boolean {
    const { session, host } = this;
    if (!session.active) return false;
    const stats = { durationMs: summary?.durationMs ?? 0, peakRank: summary?.peakRank, noHit: summary?.noHit ?? false };
    if (won) {
      const outcome = session.win(stats);
      host.callout(outcome ? `기억 속의 대련 완료 · ${resultNotes(stats, outcome)}` : '저장소에 쓰지 못해 기록을 남기지 못했다');
    } else {
      session.lose();
      host.callout('기억 속의 대련 · 이번에는 졌다');
    }
    this.returnAt = host.now + REMATCH_RETURN_MS;
    return true;
  }

  update(): void {
    if (this.returnAt === undefined || this.host.now < this.returnAt) return;
    this.returnAt = undefined;
    // 기록을 적지 못해 아직 겨루는 중으로 남았으면 여기서 그만둔다. 보통은 다시 열리는 장면이 resume으로 돌아간다.
    if (this.session.active) this.leave();
    else this.host.reopen();
  }

  /** 도중에 그만둔다. 대련 중이 아니었으면 false. */
  leave(): boolean {
    const back = this.session.leave();
    if (!back) return false;
    this.host.reopen(back);
    return true;
  }

  private get session(): BossRematchSession { return new BossRematchSession(practiceStorage(this.host.storage)); }
}

/**
 * 장면이 새로 열릴 때: 승부가 난 대련이 남아 있으면 본편 저장으로 되돌리고 돌아갈 자리를 준다.
 * 정해진 시각에 돌아가든, 그 사이에 맵을 옮기거나 쓰러졌든 모두 이 길로 돌아온다.
 */
export function resumeAfterRematch(storage: SaveStorage | undefined): ReturnSpot | undefined {
  const session = new BossRematchSession(practiceStorage(storage));
  return session.over ? session.leave() : undefined;
}

function resultNotes(stats: { durationMs: number; peakRank?: string; noHit: boolean }, outcome: RematchOutcome): string {
  return [
    formatClearTime(stats.durationMs),
    stats.peakRank ? `최고 ${stats.peakRank}랭크` : '',
    stats.noHit ? '무피격!' : '',
    ...outcome.badges,
    outcome.bonusGold > 0 ? `+${outcome.bonusGold} G` : '',
  ].filter(Boolean).join(' · ');
}
