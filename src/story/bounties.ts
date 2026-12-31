import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { GearId } from '../items/equipment.ts';
import { CAMP_BOUNTY_SPOT, GRABEN_CAMP } from '../world/grabenCamp.ts';
import type { MapId, Point } from '../world/maps.ts';
import { PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { PLATEAU_FOOT } from '../world/plateauFoot.ts';
import type { QuestState } from './quests.ts';
import { patrolSupper } from './chapterSixteenSteps.ts';
import { bountyBoardOpen, campBountiesOpen, firstBountyActive } from './chapterTwelveSteps.ts';

/**
 * 12장 현상금 게시판 (docs/story-part3.md 제12장): 정예 마물 여섯.
 * - 1번(벽 밑 길의 큰 잿돌 구르미)은 메인 1에서 이리스와 함께 치르는 필수 의뢰다.
 * - 2~4번(벽 밑 길·순례 협곡 상단 의뢰)은 메인 1 완료 뒤, 5~6번(성벽 밖 야영지 둘레)은 메인 2 완료 뒤 열린다.
 * - 여러 건을 한꺼번에 수주해 돌아다니고, 게시판에서 한 번에 보고해 보상을 받을 수 있다.
 * - 여섯을 모두 마치면 장신구 「그라벤 현상금 휘장」을 얻는다. Phaser를 쓰지 않아 tools/bounties.test.mjs가 직접 검사한다.
 */
export type BountyId =
  | 'wall-roller'
  | 'cliff-plume'
  | 'ash-pack-alpha'
  | 'gorge-ember-hound'
  | 'camp-shell-brute'
  | 'camp-frost-stalker';

export type BountyConditionKind = 'any' | 'no-stone-hit' | 'perfect-parry' | 'time-limit' | 'charge-parry' | 'no-flask';

export interface BountyDef {
  readonly id: BountyId;
  readonly title: string;
  readonly targetName: string;
  readonly sponsor: string;
  readonly map: MapId;
  readonly at: Point;
  readonly key: EnemyKey;
  readonly level: number;
  readonly tint: number;
  readonly condition: BountyConditionKind;
  readonly conditionText: string;
  /** time-limit일 때 제한 시간(ms) */
  readonly limitMs?: number;
  readonly rewardXp: number;
  readonly rewardGold: number;
  /** 메인 1 필수(0), 메인 1 뒤(1), 메인 2 뒤(2) */
  readonly tier: 0 | 1 | 2;
}

export const BOUNTY_ALL_REWARD: GearId = 'graben-bounty-badge';

export const BOUNTIES: readonly BountyDef[] = [
  {
    id: 'wall-roller', title: '벽 밑을 막은 큰 구르미', targetName: '단단한 잿돌 구르미',
    sponsor: '그라벤 시민 의뢰', map: PLATEAU_FOOT, at: { x: 1850, y: 1220 },
    key: 'ash-roller', level: 29, tint: 0xffd28a, condition: 'any',
    conditionText: '이리스와 함께 벽 밑 길의 큰 구르미 쓰러뜨리기',
    rewardXp: 1600, rewardGold: 320, tier: 0,
  },
  {
    id: 'cliff-plume', title: '돌을 떨구는 큰 벼랑 매', targetName: '큰 날개 벼랑 매',
    sponsor: '그라벤 시민 의뢰', map: PLATEAU_FOOT, at: { x: 2560, y: 1080 },
    key: 'cliff-hawk', level: 29, tint: 0xffe2a8, condition: 'no-stone-hit',
    conditionText: '조건: 떨어뜨린 돌에 한 번도 맞지 않고 처치',
    rewardXp: 1700, rewardGold: 360, tier: 1,
  },
  {
    id: 'ash-pack-alpha', title: '벽 밑의 잿더미 우두머리', targetName: '잿더미 우두머리 늑대',
    sponsor: '그라벤 시민 의뢰', map: PLATEAU_FOOT, at: { x: 1080, y: 1320 },
    key: 'ember-wolf', level: 29, tint: 0xff9a6a, condition: 'perfect-parry',
    conditionText: '조건: 정밀 패링 1회 이상 성공 뒤 처치',
    rewardXp: 1800, rewardGold: 380, tier: 1,
  },
  {
    id: 'gorge-ember-hound', title: '하얀 샘 길목의 불티 늑대', targetName: '재투성이 불티 늑대',
    sponsor: '하얀 샘 오가는 상단 의뢰', map: PILGRIM_GORGE, at: { x: 2450, y: 1120 },
    key: 'ember-wolf', level: 30, tint: 0xff7b4a, condition: 'time-limit', limitMs: 90_000,
    conditionText: '조건: 90초 안에 처치',
    rewardXp: 1900, rewardGold: 420, tier: 1,
  },
  {
    id: 'camp-shell-brute', title: '야영지 바위터의 등딱지', targetName: '이끼 낀 바위 등딱지',
    sponsor: '성벽 밖 야영지 의뢰', map: GRABEN_CAMP, at: { x: CAMP_BOUNTY_SPOT.x, y: CAMP_BOUNTY_SPOT.y },
    key: 'rock-shell', level: 30, tint: 0x9ad4b0, condition: 'charge-parry',
    conditionText: '조건: 차지 패링 1회 이상 성공 뒤 처치',
    rewardXp: 2000, rewardGold: 450, tier: 2,
  },
  {
    id: 'camp-frost-stalker', title: '야영지 들머리의 서리 늑대', targetName: '굶주린 서리 늑대 우두머리',
    sponsor: '성벽 밖 야영지 의뢰', map: GRABEN_CAMP, at: { x: CAMP_BOUNTY_SPOT.x + 280, y: CAMP_BOUNTY_SPOT.y + 520 },
    key: 'frost-wolf', level: 30, tint: 0xaad8ff, condition: 'no-flask',
    conditionText: '조건: 물약 병을 쓰지 않고 처치',
    rewardXp: 2100, rewardGold: 480, tier: 2,
  },
];

export const BOUNTY_BY_ID: Readonly<Record<BountyId, BountyDef>> = Object.fromEntries(
  BOUNTIES.map(b => [b.id, b]),
) as Record<BountyId, BountyDef>;

export type BountyStatus = 'accepted' | 'ready' | 'claimed';
export interface BountySave {
  readonly status: Readonly<Partial<Record<BountyId, BountyStatus>>>;
  /** 여섯을 모두 보고해 장신구를 받았는지 */
  readonly badgeClaimed: boolean;
}

export const EMPTY_BOUNTY_SAVE: BountySave = { status: {}, badgeClaimed: false };
export const BOUNTY_SAVE_KEY = 'untitled-rpg.bounties';

export interface BountyTrialMetrics {
  readonly stoneHits: number;
  readonly perfectParries: number;
  readonly chargeParries: number;
  readonly flasksUsed: number;
  readonly elapsedMs: number;
}

/** 전투 결과로 현상금 특수 조건을 만족했는지 판정한다 */
export function bountyConditionMet(def: BountyDef, m: BountyTrialMetrics): boolean {
  switch (def.condition) {
    case 'any': return true;
    case 'no-stone-hit': return m.stoneHits === 0;
    case 'perfect-parry': return m.perfectParries >= 1;
    case 'time-limit': return m.elapsedMs <= (def.limitMs ?? 90_000);
    case 'charge-parry': return m.chargeParries >= 1;
    case 'no-flask': return m.flasksUsed === 0;
  }
}

/** 지금 게시판에서 볼 수 있는 현상금 목록 */
export function availableBounties(quests: QuestState): BountyDef[] {
  return BOUNTIES.filter(b => {
    if (b.tier === 0) return firstBountyActive(quests) || bountyBoardOpen(quests);
    if (b.tier === 1) return bountyBoardOpen(quests);
    return campBountiesOpen(quests);
  });
}

/**
 * 게시판에 한 줄씩 걸리는 의뢰: 아직 끝나지 않은 것만. 보고할 것은 맨 위의 「한꺼번에 보고」 한 줄이 맡고
 * 보고를 마친 것은 내려가, 여섯 의뢰가 모두 열려도 고르기 창(최대 여섯 줄)에 다 들어간다.
 */
export function postedBounties(save: BountySave, quests: QuestState): BountyDef[] {
  return availableBounties(quests).filter(b => save.status[b.id] !== 'ready' && save.status[b.id] !== 'claimed');
}

/** 이 맵에 지금 나타나야 할 수주 중인 현상금 목록 (메인 1 첫 현상금 포함). 밤 순찰조가 벽 밑에 모인 동안(16장)에는 벽 밑 길에 나오지 않는다. */
export function activeBountiesOnMap(save: BountySave, quests: QuestState, map: MapId): BountyDef[] {
  if (map === PLATEAU_FOOT && patrolSupper(quests)) return [];
  return BOUNTIES.filter(b => {
    if (b.map !== map) return false;
    if (b.id === 'wall-roller' && firstBountyActive(quests)) return save.status[b.id] !== 'ready' && save.status[b.id] !== 'claimed';
    return save.status[b.id] === 'accepted';
  });
}

export function acceptBounty(save: BountySave, id: BountyId): BountySave {
  if (save.status[id] === 'ready' || save.status[id] === 'claimed') return save;
  return { ...save, status: { ...save.status, [id]: 'accepted' } };
}

export function markBountyReady(save: BountySave, id: BountyId): BountySave {
  if (save.status[id] === 'claimed') return save;
  return { ...save, status: { ...save.status, [id]: 'ready' } };
}

/** 완료된(ready) 의뢰를 한꺼번에 보고한다 */
export function claimReadyBounties(save: BountySave): {
  readonly save: BountySave;
  readonly claimed: readonly BountyDef[];
  readonly xp: number;
  readonly gold: number;
  readonly badge: GearId | undefined;
} {
  const claimed = BOUNTIES.filter(b => save.status[b.id] === 'ready');
  if (claimed.length === 0) return { save, claimed: [], xp: 0, gold: 0, badge: undefined };
  const nextStatus: Partial<Record<BountyId, BountyStatus>> = { ...save.status };
  let xp = 0, gold = 0;
  for (const b of claimed) {
    nextStatus[b.id] = 'claimed';
    xp += b.rewardXp;
    gold += b.rewardGold;
  }
  const allClaimed = BOUNTIES.every(b => nextStatus[b.id] === 'claimed');
  const badge = allClaimed && !save.badgeClaimed ? BOUNTY_ALL_REWARD : undefined;
  return {
    save: { status: nextStatus, badgeClaimed: save.badgeClaimed || allClaimed },
    claimed, xp, gold, badge,
  };
}

export function claimedBountyCount(save: BountySave): number {
  return BOUNTIES.filter(b => save.status[b.id] === 'claimed').length;
}

export function parseBountySave(raw: string | null): BountySave {
  if (!raw) return EMPTY_BOUNTY_SAVE;
  try {
    const parsed = JSON.parse(raw) as { status?: Record<string, unknown>; badgeClaimed?: unknown };
    const status: Partial<Record<BountyId, BountyStatus>> = {};
    if (parsed && typeof parsed.status === 'object' && parsed.status !== null) {
      for (const b of BOUNTIES) {
        const s = parsed.status[b.id];
        if (s === 'accepted' || s === 'ready' || s === 'claimed') status[b.id] = s;
      }
    }
    return { status, badgeClaimed: parsed?.badgeClaimed === true };
  } catch {
    return EMPTY_BOUNTY_SAVE;
  }
}

export function serializeBountySave(save: BountySave): string {
  return JSON.stringify(save);
}
