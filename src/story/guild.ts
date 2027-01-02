import type { EnemyKey } from '../combat/monsterTypes.ts';
import { STAR, STAR_ORDER, countStars, type HuntGoal, type HuntResult, type RaidHelp } from '../combat/guildHunt.ts';
import { BOND_LEVELS } from './guildBonds.ts';
import { GREAT, canAnswer, findDispatch, isGreat, roadEvent, type RoadGain } from './guildDispatch.ts';
import { HEARTH_TALES, type HearthTale, type YardTaleId } from './guildTales.ts';
import type { CompanionId } from '../entities/companion.ts';
import { GEAR, type GearId } from '../items/equipment.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import { chapterFifteenDone } from './chapterFifteenSteps.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { QuestState } from './quests.ts';

/**
 * 혼자 키우는 「별채 길드 터」와 동료 토벌·파견 규칙 (순수 모듈).
 * - 본편 스토리·성장 밸런스와 분리하기 위해 보상에는 본편 XP, 물약 강화, 최대 HP, 본편 승급 재료를 넣지 않는다.
 * - 대신 길드 전용 자원(목재·석재·인장), 길드·단원 XP, 꾸미기 해금, 골드, 길드 전용 장신구 3종을 다룬다.
 * - Phaser를 쓰지 않아 tools/guild.test.mjs가 직접 불러 검사한다.
 */
export const GUILD_SAVE_KEY = 'untitled-rpg.guild';
export const GUILD_TOWN_ID = 'guild-town' as const;
export const GUILD_HUNT_ID = 'guild-hunt' as const;
/** 습격의 밤이 벌어지는 밤의 마당 (guild-town과 같은 땅) */
export const GUILD_NIGHT_ID = 'guild-night' as const;

export type GuildTab = 'facilities' | 'decor' | 'members' | 'hunts' | 'rank';
export type GuildResourceId = 'wood' | 'stone' | 'seal';
export interface GuildResources {
  wood: number;
  stone: number;
  seal: number;
}
export interface GuildCost {
  wood?: number;
  stone?: number;
  seal?: number;
  gold?: number;
}

export const RESOURCE_LABEL: Record<GuildResourceId, string> = {
  wood: '목재',
  stone: '석재',
  seal: '길드 인장',
};

export const GUILD_RANK_XP: readonly number[] = [0, 120, 320, 620, 1050];
export const MAX_GUILD_RANK = GUILD_RANK_XP.length;
export const MEMBER_XP_PER_LEVEL = 60;
export const MAX_MEMBER_LEVEL = 10;

export function guildRankForXp(xp: number): number {
  const v = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let rank = 1;
  for (let i = 0; i < GUILD_RANK_XP.length; i++) {
    if (v >= GUILD_RANK_XP[i]) rank = i + 1;
  }
  return Math.min(MAX_GUILD_RANK, rank);
}

export function guildNextRankXp(xp: number): number | null {
  const rank = guildRankForXp(xp);
  if (rank >= MAX_GUILD_RANK) return null;
  return GUILD_RANK_XP[rank];
}

export function memberLevelForXp(xp: number): number {
  const v = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  return Math.min(MAX_MEMBER_LEVEL, 1 + Math.floor(v / MEMBER_XP_PER_LEVEL));
}

/** 길드 등급이 하나 오를 때마다 단원이 강해지고 얻어 오는 목재·석재가 는다 */
export const RANK_PERK = { member: 0.05, haul: 0.1 } as const;

/** 등급이 오르면 하나씩 열리는 것 */
export type RankGiftId = 'trade' | 'fierce' | 'raid' | 'third' | 'far-road' | 'mimic';
export interface RankGift { readonly id: RankGiftId; readonly rank: number; readonly name: string; readonly desc: string }
export const RANK_GIFTS: readonly RankGift[] = [
  { id: 'trade', rank: 2, name: '물물교환', desc: '남는 목재·석재·인장을 서로 바꾼다' },
  { id: 'fierce', rank: 3, name: '거친 의뢰', desc: '이겨 본 토벌을 더 센 적으로 다시 나선다. 보상도 크다' },
  { id: 'raid', rank: 3, name: '습격의 밤', desc: '마당의 등불 넷을 단원 모두와 지킨다. 올린 시설이 돕는다' },
  { id: 'third', rank: 4, name: '동행 셋째 자리', desc: '토벌에 단원 셋이 함께 나선다' },
  { id: 'far-road', rank: 5, name: '먼 골짜기의 부탁', desc: '셋이 며칠 길을 나서는 가장 큰 파견' },
  { id: 'mimic', rank: 5, name: '흉내 내는 자', desc: '시온의 동작을 배워 되돌려 치는 길드 최고 의뢰' },
];

export function giftOpen(state: Pick<GuildSave, 'guildXp'>, id: RankGiftId): boolean {
  return guildRankForXp(state.guildXp) >= RANK_GIFTS.find(gift => gift.id === id)!.rank;
}

/** 토벌에 함께 나설 수 있는 단원 수 */
export function partyCap(state: Pick<GuildSave, 'guildXp'>): number {
  return giftOpen(state, 'third') ? 3 : 2;
}

export function rankPerkText(xp: number): string {
  const steps = guildRankForXp(xp) - 1, next = guildNextRankXp(xp);
  const now = steps ? `단원 공격력·체력 +${Math.round(steps * RANK_PERK.member * 100)}% · 목재·석재 +${Math.round(steps * RANK_PERK.haul * 100)}%` : '등급이 오르면 단원이 강해지고 목재·석재를 더 얻는다';
  return `길드 ${steps + 1}등급: ${now}${next === null ? '' : ` · 다음 등급까지 ${next - xp} XP`}`;
}

// ---------------------------------------------------------------- 시설 (Lv.1 ~ 3)

export type GuildFacilityId = 'hall' | 'smithy' | 'quarters' | 'board';
export const FACILITY_IDS: readonly GuildFacilityId[] = ['hall', 'smithy', 'quarters', 'board'];
export const MAX_FACILITY_LEVEL = 3;

export interface GuildFacilityDef {
  readonly id: GuildFacilityId;
  readonly name: string;
  readonly role: string;
  /** 현재 레벨 1→2, 2→3 업그레이드 비용 */
  readonly upgradeCosts: readonly [GuildCost, GuildCost];
  readonly levelSummary: (level: number) => string;
}

export const FACILITIES: Record<GuildFacilityId, GuildFacilityDef> = {
  hall: {
    id: 'hall',
    name: '길드 회관',
    role: '영입 정원과 동시 파견 칸을 넓힙니다.',
    upgradeCosts: [
      { wood: 45, stone: 35, gold: 180 },
      { wood: 90, stone: 75, seal: 3, gold: 380 },
    ],
    levelSummary: lv => `정원 ${guildMemberCap(lv)}명 · 동시 파견 ${dispatchSlotCap(lv)}팀`,
  },
  smithy: {
    id: 'smithy',
    name: '별채 대장간',
    role: '동행 길드원의 공격력과 파견 인장 획득량을 높입니다.',
    upgradeCosts: [
      { wood: 35, stone: 50, gold: 200 },
      { wood: 75, stone: 100, seal: 3, gold: 420 },
    ],
    levelSummary: lv => `단원 공격력 +${Math.round((lv - 1) * 20)}% · 파견 인장 +${lv >= 3 ? 1 : 0}`,
  },
  quarters: {
    id: 'quarters',
    name: '숙소·식당',
    role: '동행 길드원의 체력을 높이고 파견 시간을 줄입니다.',
    upgradeCosts: [
      { wood: 55, stone: 30, gold: 160 },
      { wood: 105, stone: 65, seal: 2, gold: 340 },
    ],
    levelSummary: lv => `단원 체력 +${Math.round((lv - 1) * 25)}% · 파견 시간 -${(lv - 1) * 15}%`,
  },
  board: {
    id: 'board',
    name: '토벌 게시판',
    role: '더 높은 등급의 토벌·파견과 승리 인장을 엽니다. 습격의 밤과 길드 보스는 길드 등급이 올라야 열립니다.',
    upgradeCosts: [
      { wood: 40, stone: 40, seal: 2, gold: 220 },
      { wood: 85, stone: 85, seal: 5, gold: 460 },
    ],
    levelSummary: lv => `의뢰 ${lv === 1 ? '1~2' : lv === 2 ? '1~4' : '1~5'}등급 · 토벌 인장 +${lv - 1}`,
  },
};

export function guildMemberCap(hallLevel: number): number {
  if (hallLevel >= 3) return 6;
  if (hallLevel >= 2) return 5;
  return 4;
}

export function dispatchSlotCap(hallLevel: number): number {
  if (hallLevel >= 3) return 3;
  if (hallLevel >= 2) return 2;
  return 1;
}

export interface GuildBonuses {
  readonly memberDamageMult: number;
  readonly memberHpMult: number;
  /** 토벌과 파견에서 얻는 목재·석재의 배율 */
  readonly haulMult: number;
  readonly dispatchTimeMult: number;
  readonly dispatchSealBonus: number;
  readonly huntSealBonus: number;
  readonly memberCap: number;
  readonly dispatchCap: number;
  readonly maxHuntTier: number;
}

export function guildBonuses(state: GuildSave): GuildBonuses {
  const { hall, smithy, quarters, board } = state.facilities;
  const steps = guildRankForXp(state.guildXp) - 1;
  const member = 1 + steps * RANK_PERK.member;
  return {
    memberDamageMult: (1 + (smithy - 1) * 0.2) * member,
    memberHpMult: (1 + (quarters - 1) * 0.25) * member,
    haulMult: 1 + steps * RANK_PERK.haul,
    dispatchTimeMult: Math.max(0.7, 1 - (quarters - 1) * 0.15),
    dispatchSealBonus: smithy >= 3 ? 1 : 0,
    huntSealBonus: Math.max(0, board - 1),
    memberCap: guildMemberCap(hall),
    dispatchCap: dispatchSlotCap(hall),
    maxHuntTier: board === 1 ? 2 : board === 2 ? 4 : 5,
  };
}

// ---------------------------------------------------------------- 꾸미기 슬롯

export type DecorSlotId = 'center' | 'lamps' | 'banners' | 'corner';
export const DECOR_SLOT_IDS: readonly DecorSlotId[] = ['center', 'lamps', 'banners', 'corner'];

export interface DecorOption {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly cost: GuildCost;
  /** 사지 않고, 이 토벌을 처음 이기면 얻는다 */
  readonly prize?: string;
}

export interface DecorSlotDef {
  readonly id: DecorSlotId;
  readonly name: string;
  readonly options: readonly DecorOption[];
}

export const DECOR_SLOTS: Record<DecorSlotId, DecorSlotDef> = {
  center: {
    id: 'center',
    name: '광장 중앙',
    options: [
      { id: 'center-well', name: '돌 우물', desc: '소박하고 맑은 기본 우물.', cost: {} },
      { id: 'center-flowers', name: '들꽃 화단', desc: '하늘빛·노란빛 들꽃이 핀 둥근 화단.', cost: { wood: 20, stone: 12, gold: 60 } },
      { id: 'center-campfire', name: '별채 모닥불', desc: '곁에 앉으면 단원들의 이야기가 들린다.', cost: { wood: 30, stone: 24, gold: 100 } },
      { id: 'center-fountain', name: '백석 분수', desc: '맑은 물줄기가 솟는 길드 상징 분수.', cost: { stone: 55, seal: 3, gold: 220 } },
      { id: 'center-bell', name: '메아리 종', desc: '치지 않아도 발소리에 나직이 답하는 종.', cost: {}, prize: 'h7-step-mimic' },
    ],
  },
  lamps: {
    id: 'lamps',
    name: '거리 조명',
    options: [
      { id: 'lamps-wood', name: '나무 등주', desc: '따뜻한 기름 등을 건 나무 기둥.', cost: {} },
      { id: 'lamps-paper', name: '종이 등롱', desc: '부드러운 호박빛 종이 등롱 열.', cost: { wood: 18, gold: 50 } },
      { id: 'lamps-bronze', name: '청동 가로등', desc: '고장 나지 않는 묵직한 청동 등.', cost: { stone: 32, seal: 1, gold: 120 } },
      { id: 'lamps-lily', name: '백합 등불', desc: '은은한 푸른빛 백합 모양 석등.', cost: { stone: 48, seal: 3, gold: 200 } },
      { id: 'lamps-watch', name: '지킴 등불', desc: '밤을 지켜 낸 등불. 긁힌 자국도 그대로다.', cost: {}, prize: 'h6-raid-night' },
    ],
  },
  banners: {
    id: 'banners',
    name: '깃발·문장',
    options: [
      { id: 'banners-none', name: '깃대 비우기', desc: '수수하고 탁 트인 마당.', cost: {} },
      { id: 'banners-forest', name: '푸른 숲 깃발', desc: '길드의 시작을 알리는 초록 깃발.', cost: { wood: 16, gold: 50 } },
      { id: 'banners-shield', name: '황금 방패기', desc: '수호와 토벌을 기리는 금빛 깃발.', cost: { wood: 28, seal: 2, gold: 140 } },
      { id: 'banners-star', name: '별빛 장식기', desc: '밤하늘과 달을 수놓은 긴 페넌트.', cost: { wood: 40, stone: 20, seal: 4, gold: 240 } },
    ],
  },
  corner: {
    id: 'corner',
    name: '쉼터 구석',
    options: [
      { id: 'corner-grass', name: '빈 잔디', desc: '바람만 지나가는 조용한 구석.', cost: {} },
      { id: 'corner-bench', name: '통나무 의자', desc: '잠깐 기대 쉴 수 있는 나무 벤치.', cost: { wood: 15, gold: 40 } },
      { id: 'corner-pumpkin', name: '호박 텃밭', desc: '심어 두면 자라고, 거두면 다 같이 수프를 끓인다.', cost: { wood: 22, stone: 10, gold: 80 } },
      { id: 'corner-dummy', name: '수련 허수아비', desc: '15초 동안 얼마나 베는지 재어 본다.', cost: { wood: 36, stone: 18, seal: 2, gold: 150 } },
    ],
  },
};

export function findDecorOption(slot: DecorSlotId, optionId: string): DecorOption | undefined {
  return DECOR_SLOTS[slot].options.find(o => o.id === optionId);
}

// ---------------------------------------------------------------- 길드원 (기존 NpcFighter 스킨 재사용)

export type GuildMemberId = 'sed' | 'lian' | 'moa' | 'garen' | 'tabi' | 'hein';
export const GUILD_MEMBER_IDS: readonly GuildMemberId[] = ['sed', 'lian', 'moa', 'garen', 'tabi', 'hein'];

/** 이름을 바꿔 부를 수 있는 아군 기술: 둔화 지우기, 막 씌우기, 막을 씌운 뒤의 지친 숨 */
export type AllyArtName = 'cleanse' | 'ward' | 'spent';

export interface GuildMemberDef {
  readonly id: GuildMemberId;
  readonly name: string;
  readonly skin: CompanionId;
  readonly role: string;
  readonly bio: string;
  readonly height: number;
  readonly starter?: boolean;
  readonly hallLevel?: number;
  readonly cost: GuildCost;
  readonly fightsBosses?: boolean;
  /** 빌려 쓰는 싸움 기술을 이 사람의 이름으로 부른다 */
  readonly artNames?: Partial<Record<AllyArtName, string>>;
}

export const GUILD_MEMBERS: Record<GuildMemberId, GuildMemberDef> = {
  sed: {
    id: 'sed', name: '세드', skin: 'bram', role: '전열 수호', height: 156, starter: true,
    bio: '앞장서 어깨로 밀쳐 내고 동료 대신 공격을 받아 냅니다.', cost: {}, fightsBosses: true,
  },
  lian: {
    id: 'lian', name: '리안', skin: 'kaya', role: '활 · 덫', height: 140, starter: true,
    bio: '거리를 두고 연사와 덫으로 적의 발을 묶습니다.', cost: {},
  },
  moa: {
    id: 'moa', name: '모아', skin: 'mirel', role: '약초 · 향로', height: 144, hallLevel: 1,
    bio: '싸우지는 않지만 약초 물과 짙은 연기로 시온을 지킵니다.', cost: { wood: 30, stone: 20, gold: 100 },
    artNames: { cleanse: '약초 물', ward: '짙은 연기', spent: '콜록…' },
  },
  garen: {
    id: 'garen', name: '가렌', skin: 'joan', role: '장병 근접', height: 144, hallLevel: 1,
    bio: '긴 자루 무기로 한 박자 앞서 견제하며 꾸준히 압박합니다.', cost: { wood: 45, stone: 35, seal: 1, gold: 160 }, fightsBosses: true,
  },
  tabi: {
    id: 'tabi', name: '타비', skin: 'iris', role: '기동 · 갈고리', height: 145, hallLevel: 2,
    bio: '앞질러 베기와 밧줄 갈고리로 먼 적을 끌어옵니다.', cost: { wood: 60, stone: 45, seal: 2, gold: 220 }, fightsBosses: true,
  },
  hein: {
    id: 'hein', name: '헤인', skin: 'teon', role: '전선 지휘', height: 150, hallLevel: 2,
    bio: '든든한 체력으로 길목을 막아서고 적을 붙잡습니다.', cost: { wood: 80, stone: 60, seal: 3, gold: 300 }, fightsBosses: true,
  },
};

export interface GuildMemberState {
  xp: number;
  /** 들은 이야기 수 (0~3, story/guildBonds.ts). 셋을 다 들으면 저만의 기술을 쓴다 */
  talks?: number;
  /** 둘째 이야기에서 고른 답 (0 또는 1) */
  answer?: number;
}

const MAX_TALKS = BOND_LEVELS.length;

/** 지금 들을 수 있는 이야기의 차례 (없으면 undefined) */
export function waitingTalk(state: GuildSave, id: GuildMemberId): number | undefined {
  const member = state.members[id];
  if (!member) return undefined;
  const heard = member.talks ?? 0, level = BOND_LEVELS[heard];
  return level !== undefined && memberLevelForXp(member.xp) >= level ? heard : undefined;
}

/** 이야기 하나를 들었다 */
export function hearTalk(state: GuildSave, id: GuildMemberId, answer?: number): GuildSave {
  const member = state.members[id];
  if (!member || waitingTalk(state, id) === undefined) return state;
  return {
    ...state,
    members: { ...state.members, [id]: { ...member, talks: (member.talks ?? 0) + 1, ...(answer === undefined ? {} : { answer }) } },
  };
}

/** 마지막 이야기까지 들어 저만의 기술을 익힌 단원인지 (combat/guildArts.ts) */
export function artLearned(state: GuildSave, id: GuildMemberId): boolean {
  return (state.members[id]?.talks ?? 0) >= MAX_TALKS;
}

export interface MemberCombatStats {
  readonly level: number;
  readonly damageScale: number;
  readonly hpScale: number;
}

export function memberCombatStats(state: GuildSave, id: GuildMemberId): MemberCombatStats {
  const xp = state.members[id]?.xp ?? 0;
  const level = memberLevelForXp(xp);
  const b = guildBonuses(state);
  return {
    level,
    damageScale: Math.round((1 + (level - 1) * 0.08) * b.memberDamageMult * 100) / 100,
    hpScale: Math.round((1 + (level - 1) * 0.1) * b.memberHpMult * 100) / 100,
  };
}

// ---------------------------------------------------------------- 동행 토벌 (실시간) & 파견 토벌 (타이머)

export interface HuntWaveSpawn {
  readonly key: EnemyKey;
  readonly dx: number;
  readonly dy: number;
  /** 토벌의 적 레벨에 더하는 값 */
  readonly rise?: number;
  readonly hpScale?: number;
  /** 우두머리 사냥의 우두머리 */
  readonly leader?: true;
}

export interface GuildReward {
  readonly wood: number;
  readonly stone: number;
  readonly seal: number;
  readonly gold: number;
  readonly guildXp: number;
  readonly memberXp: number;
  readonly firstGear?: GearId;
}

export interface GuildHuntDef {
  readonly id: string;
  readonly tier: number;
  readonly name: string;
  readonly summary: string;
  readonly boardLevel: number;
  /** 적의 가장 낮은 레벨과, 시온의 레벨에 더하는 값 (huntLevel) */
  readonly minLevel: number;
  readonly edge: number;
  /** 이 토벌이 묻는 것 (combat/guildHunt.ts) */
  readonly goal: HuntGoal;
  readonly waves: readonly (readonly HuntWaveSpawn[])[];
  readonly reward: GuildReward;
  /** 길드 등급이 올라 이것이 열려야 나설 수 있다 */
  readonly gift?: RankGiftId;
  /** 밤의 마당에서 길드에 남은 단원 모두와 싸운다 */
  readonly yard?: true;
  /** 단원 없이 혼자 나선다 */
  readonly solo?: true;
}

export const GUILD_HUNTS: readonly GuildHuntDef[] = [
  {
    id: 'h1-pond-slimes',
    tier: 1,
    name: '연못 가장자리 정리',
    summary: '별채 아래 물가를 어지럽히는 슬라임과 버섯 무리.',
    boardLevel: 1,
    minLevel: 15,
    edge: -3,
    goal: { kind: 'rush', parMs: 30000 },
    waves: [
      [
        { key: 'slime-green', dx: 240, dy: -60 },
        { key: 'slime-blue', dx: 260, dy: 70 },
        { key: 'waterdrop-mushroom', dx: 350, dy: 0 },
      ],
      [
        { key: 'shoal-toad', dx: 300, dy: -80 },
        { key: 'slime-blue', dx: 220, dy: 80 },
        { key: 'waterdrop-mushroom', dx: -330, dy: 40 },
      ],
      [
        { key: 'slime-green', dx: 300, dy: -130 },
        { key: 'slime-blue', dx: -280, dy: 120 },
        { key: 'shoal-toad', dx: 400, dy: 20 },
      ],
    ],
    reward: { wood: 24, stone: 14, seal: 1, gold: 90, guildXp: 45, memberXp: 30 },
  },
  {
    id: 'h2-frost-pack',
    tier: 2,
    name: '서릿재 늑대 무리',
    summary: '고개 아래로 내려온 서리 늑대와 딱정벌레가 겨울 식량 수레를 노립니다.',
    boardLevel: 1,
    minLevel: 20,
    edge: -2,
    goal: { kind: 'guard', maxBites: 2 },
    waves: [
      [
        { key: 'frost-wolf', dx: 380, dy: -110 },
        { key: 'frost-wolf', dx: 380, dy: 110 },
      ],
      [
        { key: 'frost-beetle', dx: 440, dy: 0 },
        { key: 'frost-wolf', dx: -400, dy: -90 },
        { key: 'frost-wolf', dx: -400, dy: 90 },
      ],
      [
        { key: 'frost-wolf', dx: 400, dy: -120, rise: 1 },
        { key: 'frost-wolf', dx: -420, dy: 0, rise: 1 },
        { key: 'frost-wolf', dx: 400, dy: 120, rise: 1 },
      ],
    ],
    reward: { wood: 32, stone: 22, seal: 2, gold: 140, guildXp: 65, memberXp: 45, firstGear: 'guild-bronze-crest' },
  },
  {
    id: 'h3-ember-trail',
    tier: 3,
    name: '잿불 짐승 추적',
    summary: '칼보다 빠른 불티 늑대와 비늘 도마뱀이 뒤섞인 무리. 리안이 덫을 놓아 둡니다.',
    boardLevel: 2,
    minLevel: 25,
    edge: -1,
    goal: { kind: 'lure', snares: [{ x: -260, y: -120 }, { x: 40, y: 150 }, { x: 300, y: -110 }] },
    waves: [
      [
        { key: 'ember-wolf', dx: 420, dy: -80, hpScale: 0.55 },
        { key: 'ember-wolf', dx: 420, dy: 80, hpScale: 0.55 },
      ],
      [
        { key: 'iron-scale-lizard', dx: 430, dy: 0 },
        { key: 'ember-wolf', dx: -430, dy: -60, hpScale: 0.55 },
        { key: 'ember-wolf', dx: -430, dy: 60, hpScale: 0.55 },
      ],
    ],
    reward: { wood: 42, stone: 34, seal: 3, gold: 190, guildXp: 90, memberXp: 65 },
  },
  {
    id: 'h4-ruins-watch',
    tier: 4,
    name: '유적 석상 토벌',
    summary: '풀린 봉인을 다시 채우는 동안 석상 병사와 서리 박쥐가 끝없이 깨어납니다.',
    boardLevel: 2,
    minLevel: 28,
    edge: 0,
    goal: { kind: 'hold', needMs: 50000, maxOutMs: 8000 },
    waves: [
      [
        { key: 'moss-statue', dx: 330, dy: -70, hpScale: 0.75 },
        { key: 'frost-bat', dx: 300, dy: 90 },
      ],
      [
        { key: 'moss-statue', dx: -340, dy: -60, hpScale: 0.75 },
        { key: 'frost-bat', dx: -300, dy: 100 },
      ],
      [
        { key: 'ward-beetle', dx: 360, dy: 0, hpScale: 0.5 },
      ],
      [
        { key: 'frost-bat', dx: 280, dy: -130 },
        { key: 'frost-bat', dx: -280, dy: -130 },
      ],
    ],
    reward: { wood: 55, stone: 46, seal: 4, gold: 250, guildXp: 120, memberXp: 85, firstGear: 'guild-mason-signet' },
  },
  {
    id: 'h5-gorge-alpha',
    tier: 5,
    name: '협곡 정예 토벌',
    summary: '길드 최상급 의뢰. 서리갈기 곰이 사냥개와 늪의 마물을 거느리고 내려왔습니다.',
    boardLevel: 3,
    minLevel: 30,
    edge: 0,
    goal: { kind: 'alpha', parries: 5 },
    waves: [
      [
        { key: 'frost-mane', dx: 330, dy: 0, hpScale: 0.85, leader: true },
      ],
      [
        { key: 'ashen-hound', dx: -360, dy: -90, hpScale: 0.6 },
      ],
      [
        { key: 'swamp-lurker', dx: 340, dy: 110, hpScale: 0.6 },
      ],
    ],
    reward: { wood: 75, stone: 65, seal: 6, gold: 340, guildXp: 170, memberXp: 120, firstGear: 'guild-captain-seal' },
  },
  {
    id: 'h6-raid-night',
    tier: 3,
    name: '습격의 밤',
    summary: '불빛을 본 벽타기 떼가 밤마다 내려옵니다. 단원 모두가 마당에 남아 등불을 지킵니다.',
    boardLevel: 1,
    minLevel: 26,
    edge: -1,
    gift: 'raid',
    yard: true,
    goal: { kind: 'lamps', lamps: [{ x: -240, y: -140 }, { x: 240, y: -140 }, { x: -240, y: 160 }, { x: 240, y: 160 }], maxOut: 1 },
    waves: [
      [
        { key: 'wall-climber', dx: 500, dy: -30 },
        { key: 'wall-climber', dx: 520, dy: 40 },
        { key: 'ashen-moth', dx: 480, dy: 150 },
      ],
      [
        { key: 'wall-climber', dx: -500, dy: -40 },
        { key: 'wall-climber', dx: -520, dy: 50 },
        { key: 'wall-climber', dx: -480, dy: 150 },
        { key: 'ashen-moth', dx: -500, dy: -210 },
      ],
      [
        { key: 'wall-climber', dx: -240, dy: 340 },
        { key: 'wall-climber', dx: 200, dy: 340 },
        { key: 'frost-bat', dx: -360, dy: 320 },
        { key: 'frost-bat', dx: 330, dy: 320 },
      ],
      [
        { key: 'ward-beetle', dx: 520, dy: 0, hpScale: 0.7 },
        { key: 'wall-climber', dx: 500, dy: -210 },
        { key: 'wall-climber', dx: -510, dy: -30 },
        { key: 'wall-climber', dx: -500, dy: 110 },
      ],
    ],
    reward: { wood: 60, stone: 50, seal: 4, gold: 260, guildXp: 130, memberXp: 70 },
  },
  {
    id: 'h7-step-mimic',
    tier: 5,
    name: '흉내 내는 자',
    summary: '안개 속에서 시온의 발소리를 내는 것. 본 것만 그대로 되돌려 칩니다.',
    boardLevel: 1,
    minLevel: 33,
    edge: 1,
    gift: 'mimic',
    solo: true,
    goal: { kind: 'duel', answers: 3 },
    waves: [],
    reward: { wood: 90, stone: 90, seal: 8, gold: 450, guildXp: 220, memberXp: 0 },
  },
];

/** 이 토벌이 벌어지는 맵 */
export const huntMap = (hunt: GuildHuntDef | undefined): typeof GUILD_HUNT_ID | typeof GUILD_NIGHT_ID => hunt?.yard ? GUILD_NIGHT_ID : GUILD_HUNT_ID;

/** 이 토벌에 함께 싸우는 단원: 보통은 동행, 습격의 밤은 길드에 남은 모두, 홀로 나서는 토벌은 아무도 없다 */
export function huntCrew(state: GuildSave, hunt: GuildHuntDef | undefined): GuildMemberId[] {
  if (hunt?.solo) return [];
  return hunt?.yard ? membersAtHome(state) : state.party;
}

/** 습격의 밤에 나서려면 마당에 남아 있어야 하는 단원 수 */
export const RAID_CREW_MIN = 2;

/** 토벌에서 졌을 때의 한마디: 그때 길드에 있는 사람만 나온다 */
export function defeatText(state: GuildSave, hunt: GuildHuntDef | undefined, why?: HuntResult['why']): string {
  if (why === 'dark') return '마당이 깜깜해졌다 · 볼 것이 없어진 떼가 물러갔다. 잃은 것은 없다';
  if (why === 'cart') return '수레가 부서졌다 · 잃은 것 없이 길드 터로 돌아간다';
  const home = membersAtHome(state), alone = '무릎이 꺾였다 · 숨을 고르고 혼자 길드 터로 돌아간다. 잃은 것은 없다';
  if (hunt?.solo) {
    if (home.includes('sed') && home.includes('lian')) return '무릎이 꺾였다 · 세드와 리안이 울타리를 넘어 달려왔다. 잃은 것은 없다';
    return home.length ? '무릎이 꺾였다 · 마당에 있던 단원이 울타리를 넘어 달려왔다. 잃은 것은 없다' : alone;
  }
  return huntCrew(state, hunt).length ? '무릎이 꺾였다 · 함께 싸운 단원이 길드 터로 데려간다. 잃은 것은 없다' : alone;
}

/** 올려 둔 시설이 습격의 밤을 돕는 만큼. recoverScale은 숙소: 쓰러진 단원이 일어나는 시간의 배율 */
export function raidHelp({ facilities: { hall, smithy, quarters, board } }: Pick<GuildSave, 'facilities'>): RaidHelp & { readonly recoverScale: number } {
  return {
    relightMs: [1700, 1250, 850][hall - 1]!,
    potMs: [14000, 10500, 7000][smithy - 1]!,
    omenMs: [1200, 2400, 3600][board - 1]!,
    recoverScale: [1, 0.7, 0.45][quarters - 1]!,
  };
}

/** 의뢰서에 적는 시설의 도움 */
export function raidHelpText(state: Pick<GuildSave, 'facilities'>): string {
  const { relightMs, potMs, omenMs, recoverScale } = raidHelp(state), sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.0', '')}초`;
  return `켜기 ${sec(relightMs)} · 불 항아리 ${sec(potMs)} · 회복 ×${(1 / recoverScale).toFixed(1).replace('.0', '')} · 예고 ${sec(omenMs)}`;
}

/** 토벌 적의 레벨: 시온의 레벨을 따라 오르고, 그 토벌의 가장 낮은 레벨 밑으로는 내려가지 않는다 */
export function huntLevel(hunt: GuildHuntDef, heroLevel: number, fierce = false): number {
  return Math.max(hunt.minLevel, Math.floor(heroLevel) + hunt.edge) + (fierce ? FIERCE.levels : 0);
}

export function findHunt(id: string | undefined): GuildHuntDef | undefined {
  return id ? GUILD_HUNTS.find(h => h.id === id) : undefined;
}

/** 거친 의뢰: 이겨 본 토벌을 더 센 적으로 다시 한다. prize는 그 토벌의 거친 의뢰를 처음 이겼을 때 한 번 */
export const FIERCE = { levels: 3, hpScale: 1.7, reward: 1.5, prize: { seal: 2, gold: 150 } } as const;

export function canGoFierce(state: GuildSave, huntId: string): boolean {
  return giftOpen(state, 'fierce') && !!state.records[huntId];
}

/** 거친 의뢰의 보상: 목재·석재·골드와 경험이 는다 */
export function huntReward(hunt: GuildHuntDef, fierce = false): GuildReward {
  const { reward } = hunt, more = (n: number): number => Math.round(n * FIERCE.reward);
  return fierce
    ? { ...reward, wood: more(reward.wood), stone: more(reward.stone), gold: more(reward.gold), guildXp: more(reward.guildXp), memberXp: more(reward.memberXp) }
    : reward;
}

// ---------------------------------------------------------------- 물물교환

export interface GuildTrade { readonly id: string; readonly give: GuildCost; readonly get: Partial<GuildResources> }
export const GUILD_TRADES: readonly GuildTrade[] = [
  { id: 'wood-stone', give: { wood: 30 }, get: { stone: 20 } },
  { id: 'stone-wood', give: { stone: 30 }, get: { wood: 20 } },
  { id: 'haul-seal', give: { wood: 30, stone: 30 }, get: { seal: 1 } },
  { id: 'seal-haul', give: { seal: 1 }, get: { wood: 18, stone: 18 } },
];

// ---------------------------------------------------------------- 저장 구조 & 검증

export interface GuildReturnSpot {
  map: MapId;
  at: Point;
  hp?: number;
  herb?: number;
  resonance?: number;
  /** 길드에 들어올 때 물약 병에 남아 있던 횟수 */
  flask?: number;
}

/** 토벌 하나의 기록: 지금까지 얻은 별(STAR를 더한 값)과 가장 빨리 이긴 시간, 거친 의뢰를 이긴 적이 있는지 */
export interface HuntRecord { stars: number; bestMs?: number; fierce?: true }

export interface ActiveDispatch {
  id: string;
  missionId: string;
  memberIds: GuildMemberId[];
  startedAt: number;
  endsAt: number;
  /** 돌아왔다고 알렸다 */
  told?: true;
}

export interface GuildSave {
  version: 1;
  guildXp: number;
  resources: GuildResources;
  facilities: Record<GuildFacilityId, number>;
  unlockedDecor: string[];
  decor: Record<DecorSlotId, string>;
  members: Partial<Record<GuildMemberId, GuildMemberState>>;
  party: GuildMemberId[];
  dispatches: ActiveDispatch[];
  clearedHunts: string[];
  records: Partial<Record<string, HuntRecord>>;
  claimedGear: GearId[];
  returnSpot?: GuildReturnSpot;
  activeHunt?: string;
  /** 거친 의뢰로 나섰다 */
  activeFierce?: true;
  /** 세드와 리안에게 길드 이야기를 들었다 */
  greeted?: true;
  /** 새 의뢰가 열렸을 때의 이야기 가운데 들은 것 */
  tales?: YardTaleId[];
  /** 모닥불에서 들은 이야기와, 일을 마치고 와서 새 이야기가 기다리는지 */
  hearth?: { heard: string[]; fresh: boolean };
  /** 텃밭에 씨를 심은 때 (실제 시간 ms) */
  plantedAt?: number;
  /** 허수아비의 가장 좋은 기록 */
  drill?: DrillScore;
}

/** 허수아비를 벤 기록 */
export interface DrillScore { readonly damage: number; readonly hits: number }

const ALL_STARS = STAR_ORDER.reduce((all, star) => all | star, 0);
/** 별을 처음 얻을 때마다 한 번 (승리의 별은 토벌 보상이 따로 있다) */
export const STAR_PRIZE = { seal: 1, gold: 60 } as const;

export function defaultGuildSave(): GuildSave {
  return {
    version: 1,
    guildXp: 0,
    resources: { wood: 40, stone: 30, seal: 1 },
    facilities: { hall: 1, smithy: 1, quarters: 1, board: 1 },
    unlockedDecor: ['center-well', 'lamps-wood', 'banners-none', 'corner-grass'],
    decor: { center: 'center-well', lamps: 'lamps-wood', banners: 'banners-none', corner: 'corner-grass' },
    members: { sed: { xp: 0 }, lian: { xp: 0 } },
    party: ['sed', 'lian'],
    dispatches: [],
    clearedHunts: [],
    records: {},
    claimedGear: [],
  };
}

function clampNonNegInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
}

function clampFacilityLevel(value: unknown): number {
  const n = clampNonNegInt(value, 1);
  return Math.max(1, Math.min(MAX_FACILITY_LEVEL, n));
}

function isGuildMemberId(value: unknown): value is GuildMemberId {
  return typeof value === 'string' && Object.hasOwn(GUILD_MEMBERS, value);
}

export function parseGuild(raw: string | null): GuildSave {
  const base = defaultGuildSave();
  if (!raw) return base;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!data || typeof data !== 'object') return base;
  const obj = data as Partial<GuildSave>;
  if (obj.version !== 1) return base;

  const res = obj.resources;
  const resources: GuildResources = {
    wood: clampNonNegInt(res?.wood, base.resources.wood),
    stone: clampNonNegInt(res?.stone, base.resources.stone),
    seal: clampNonNegInt(res?.seal, base.resources.seal),
  };

  const fac = obj.facilities;
  const facilities: Record<GuildFacilityId, number> = {
    hall: clampFacilityLevel(fac?.hall),
    smithy: clampFacilityLevel(fac?.smithy),
    quarters: clampFacilityLevel(fac?.quarters),
    board: clampFacilityLevel(fac?.board),
  };

  const validDecorIds = new Set(DECOR_SLOT_IDS.flatMap(slot => DECOR_SLOTS[slot].options.map(o => o.id)));
  const unlockedSet = new Set<string>(base.unlockedDecor);
  if (Array.isArray(obj.unlockedDecor)) {
    for (const id of obj.unlockedDecor) if (typeof id === 'string' && validDecorIds.has(id)) unlockedSet.add(id);
  }
  const decor: Record<DecorSlotId, string> = { ...base.decor };
  if (obj.decor && typeof obj.decor === 'object') {
    for (const slot of DECOR_SLOT_IDS) {
      const id = obj.decor[slot];
      if (typeof id === 'string' && unlockedSet.has(id) && findDecorOption(slot, id)) decor[slot] = id;
    }
  }

  const members: Partial<Record<GuildMemberId, GuildMemberState>> = { sed: { xp: 0 }, lian: { xp: 0 } };
  if (obj.members && typeof obj.members === 'object') {
    for (const id of GUILD_MEMBER_IDS) {
      const entry = obj.members[id];
      if (!entry || typeof entry !== 'object') continue;
      const talks = Math.min(MAX_TALKS, clampNonNegInt(entry.talks));
      members[id] = {
        xp: clampNonNegInt(entry.xp, 0),
        ...(talks ? { talks } : {}),
        ...(entry.answer === 0 || entry.answer === 1 ? { answer: entry.answer } : {}),
      };
    }
  }

  const dispatches: ActiveDispatch[] = [];
  const busyMembers = new Set<GuildMemberId>();
  if (Array.isArray(obj.dispatches)) {
    for (const item of obj.dispatches) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id !== 'string' || !findDispatch(item.missionId)) continue;
      const memberIds = Array.isArray(item.memberIds)
        ? item.memberIds.filter((m): m is GuildMemberId => isGuildMemberId(m) && !!members[m] && !busyMembers.has(m))
        : [];
      if (!memberIds.length) continue;
      memberIds.forEach(m => busyMembers.add(m));
      const startedAt = clampNonNegInt(item.startedAt, 0);
      const endsAt = Math.max(startedAt, clampNonNegInt(item.endsAt, startedAt));
      dispatches.push({ id: item.id, missionId: item.missionId, memberIds, startedAt, endsAt, ...(item.told === true ? { told: true as const } : {}) });
    }
  }

  const guildXp = clampNonNegInt(obj.guildXp, 0), cap = partyCap({ guildXp });
  const party: GuildMemberId[] = [];
  if (Array.isArray(obj.party)) {
    for (const m of obj.party) {
      if (party.length >= cap) break;
      if (isGuildMemberId(m) && !!members[m] && !busyMembers.has(m) && !party.includes(m)) party.push(m);
    }
  }

  const clearedHunts = Array.isArray(obj.clearedHunts)
    ? [...new Set(obj.clearedHunts.filter((h): h is string => typeof h === 'string' && !!findHunt(h)))]
    : [];
  // 별이 생기기 전의 저장: 이긴 적이 있는 토벌은 승리의 별을 가진 것으로 읽는다.
  const records: GuildSave['records'] = {};
  for (const { id } of GUILD_HUNTS) {
    const entry = obj.records && typeof obj.records === 'object' ? obj.records[id] : undefined;
    const stars = (clampNonNegInt(entry?.stars) & ALL_STARS) | (clearedHunts.includes(id) ? STAR.win : 0);
    const bestMs = clampNonNegInt(entry?.bestMs);
    if (stars) records[id] = { stars, ...(bestMs ? { bestMs } : {}), ...(entry?.fierce === true ? { fierce: true as const } : {}) };
  }
  const claimedGear = Array.isArray(obj.claimedGear)
    ? [...new Set(obj.claimedGear.filter((g): g is GearId => typeof g === 'string' && Object.hasOwn(GEAR, g)))]
    : [];

  let returnSpot: GuildReturnSpot | undefined;
  if (obj.returnSpot && typeof obj.returnSpot === 'object' && typeof obj.returnSpot.map === 'string'
    && obj.returnSpot.at
    && typeof obj.returnSpot.at.x === 'number' && Number.isFinite(obj.returnSpot.at.x)
    && typeof obj.returnSpot.at.y === 'number' && Number.isFinite(obj.returnSpot.at.y)) {
    returnSpot = {
      map: obj.returnSpot.map,
      at: { x: Math.round(obj.returnSpot.at.x), y: Math.round(obj.returnSpot.at.y) },
      ...(typeof obj.returnSpot.hp === 'number' && Number.isFinite(obj.returnSpot.hp) ? { hp: Math.max(1, Math.round(obj.returnSpot.hp)) } : {}),
      ...(typeof obj.returnSpot.herb === 'number' && Number.isFinite(obj.returnSpot.herb) && obj.returnSpot.herb > 0 ? { herb: obj.returnSpot.herb } : {}),
      ...(typeof obj.returnSpot.resonance === 'number' && Number.isFinite(obj.returnSpot.resonance) && obj.returnSpot.resonance > 0 ? { resonance: obj.returnSpot.resonance } : {}),
      ...(typeof obj.returnSpot.flask === 'number' && Number.isFinite(obj.returnSpot.flask) ? { flask: clampNonNegInt(obj.returnSpot.flask) } : {}),
    };
  }

  const activeHunt = typeof obj.activeHunt === 'string' && findHunt(obj.activeHunt) ? obj.activeHunt : undefined;

  return {
    version: 1,
    guildXp,
    resources,
    facilities,
    unlockedDecor: [...unlockedSet],
    decor,
    members,
    party,
    dispatches,
    clearedHunts,
    records,
    claimedGear,
    ...(returnSpot ? { returnSpot } : {}),
    ...(activeHunt ? { activeHunt } : {}),
    ...(activeHunt && obj.activeFierce === true ? { activeFierce: true as const } : {}),
    ...(obj.greeted === true ? { greeted: true as const } : {}),
    ...parseYard(obj),
  };
}

/** 마당에서 쌓인 것 (이야기, 모닥불, 텃밭, 허수아비). 어긋난 조각만 버린다 */
function parseYard(obj: Partial<GuildSave>): Pick<GuildSave, 'tales' | 'hearth' | 'plantedAt' | 'drill'> {
  const tales = Array.isArray(obj.tales) ? YARD_TALE_IDS.filter(id => obj.tales!.includes(id)) : [];
  const heard = Array.isArray(obj.hearth?.heard) ? HEARTH_TALES.map(t => t.id).filter(id => obj.hearth!.heard.includes(id)) : [];
  const plantedAt = clampNonNegInt(obj.plantedAt), damage = clampNonNegInt(obj.drill?.damage), hits = clampNonNegInt(obj.drill?.hits);
  return {
    ...(tales.length ? { tales } : {}),
    ...(obj.hearth && typeof obj.hearth === 'object' ? { hearth: { heard, fresh: obj.hearth.fresh !== false } } : {}),
    ...(plantedAt ? { plantedAt } : {}),
    ...(damage ? { drill: { damage, hits } } : {}),
  };
}

export function serializeGuild(state: GuildSave): string {
  return JSON.stringify(state);
}

// ---------------------------------------------------------------- 처음 들어선 날의 이야기

const line = (speaker: string) => (text: string): DialogueLine => ({ speaker, text });
const sed = line('세드'), lian = line('리안');
const sion = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });

/** 길드 터에 처음 들어섰을 때 한 번 (단원 초상화가 아직 없어 이름만 띄운다) */
export const GUILD_INTRO: readonly DialogueLine[] = [
  lian('오셨네요! 길을 잃으신 줄 알았어요. 저는 리안, 이쪽은 세드예요.'),
  sed('둘 다 그라벤 게시판에서 일감을 받던 떠돌이다. 해받이 마을 이야기는 들었다.'),
  sion('벌써요? 소문이 빠르네요.'),
  lian('거긴 그래도 달려와 줄 사람이 있었잖아요. 그런 사람 하나 없는 마을이 얼마나 많은데요. 돈이 없으면 게시판에 종이 한 장 못 붙이거든요.'),
  sed('그래서 버려진 별채를 하나 얻었다. 돈을 못 거는 마을의 부탁을 여기서 받는다. 길드라고 부르기로 했다.'),
  lian('둘이서는 손이 모자라요. 지나가는 길에 가끔만 거들어 주실래요?'),
  sion('늘 있지는 못해요. 찾아야 할 사람이 있어서요. …그래도 들를 때마다 도울게요.'),
  sed('그거면 된다. 부탁은 게시판에 붙여 두마. 이 터는 네 눈에 차게 고쳐 써라.'),
];

// ---------------------------------------------------------------- 마당에서 하는 일 (이야기, 모닥불, 텃밭, 허수아비)

const YARD_TALE_IDS: readonly YardTaleId[] = ['raid', 'mimic'];

/** 마당에 들어섰을 때 들려줄 새 이야기 (등급이 올라 새 의뢰가 열렸다). 들려줄 세드와 리안이 길에 나가 있으면 돌아올 때까지 기다린다 */
export function waitingYardTale(state: GuildSave): YardTaleId | undefined {
  const home = membersAtHome(state);
  if (!home.includes('sed') || !home.includes('lian')) return undefined;
  return YARD_TALE_IDS.find(id => giftOpen(state, id) && !state.tales?.includes(id));
}

export function hearYardTale(state: GuildSave, id: YardTaleId): GuildSave {
  return { ...state, tales: [...(state.tales ?? []).filter(t => t !== id), id] };
}

/** 모닥불에서 지금 들을 이야기: 아직 못 들은 것부터, 다 들었으면 가장 오래전에 들은 것. 일을 마치고 와야 하나가 기다린다 */
export function nextHearthTale(state: GuildSave): HearthTale | undefined {
  const { heard, fresh } = state.hearth ?? { heard: [], fresh: true };
  if (!fresh) return undefined;
  const home = membersAtHome(state);
  const open = HEARTH_TALES.filter(({ who, after }) => who.every(id => home.includes(id) && (state.members[id]?.talks ?? 0) >= (after?.[id] ?? 0)));
  return open.find(({ id }) => !heard.includes(id)) ?? [...open].sort((a, b) => heard.indexOf(a.id) - heard.indexOf(b.id))[0];
}

export function hearHearthTale(state: GuildSave, id: string): GuildSave {
  return { ...state, hearth: { heard: [...(state.hearth?.heard ?? []).filter(t => t !== id), id], fresh: false } };
}

/** 단원들이 일을 마치고 돌아왔다: 모닥불에 새 이야기가 하나 기다린다 */
const withFreshTale = (state: GuildSave): GuildSave => ({ ...state, hearth: { heard: state.hearth?.heard ?? [], fresh: true } });

/** 텃밭: 실제 시간으로 자란다. 구석 장식을 바꿔 두어도 계속 자란다 */
export const PATCH = { growMs: 60 * 60_000, stages: 3, gold: 80, memberXp: 15 } as const;

/** 텃밭의 지금: 비었으면 undefined, 심었으면 0(싹)~3(다 익음) */
export function patchStage({ plantedAt }: Pick<GuildSave, 'plantedAt'>, nowMs: number): number | undefined {
  if (!plantedAt) return undefined;
  // 기기의 시계를 되돌렸으면 막 심은 것으로 본다.
  return Math.min(PATCH.stages, Math.floor(Math.max(0, nowMs - plantedAt) / PATCH.growMs * PATCH.stages));
}

/** 텃밭에 손을 댄다: 비었으면 심고, 다 익었으면 거두어 모두가 수프를 먹는다 */
export function tendPatch(state: GuildSave, nowMs: number): GuildActionResult {
  const stage = patchStage(state, nowMs);
  if (stage === undefined) {
    return { ok: true, state: { ...state, plantedAt: nowMs }, goldDelta: 0, message: '호박씨를 심었다 · 한 시간쯤이면 익는다' };
  }
  if (stage < PATCH.stages) {
    return { ok: false, reason: `아직 덜 익었다 · ${formatRemaining((state.plantedAt ?? 0) + PATCH.growMs - nowMs)} 남음` };
  }
  const { plantedAt: _planted, ...rest } = state, eaters = membersAtHome(state);
  const everyone = eaters.length === recruitedCount(state);
  const soup = eaters.length ? `${everyone ? '다 같이' : '마당에 있는 사람끼리'} 수프 한 그릇 (단원 경험 +${PATCH.memberXp})` : '혼자 수프 한 그릇';
  return {
    ok: true, state: { ...rest, members: growMembers(state, eaters, PATCH.memberXp) }, goldDelta: PATCH.gold,
    message: `호박을 거두었다 · ${soup} · 남은 호박은 ${PATCH.gold}G`,
  };
}

/** 허수아비를 벤 기록을 적는다. 피해가 더 크면 새 기록 */
export function recordDrill(state: GuildSave, score: DrillScore): { state: GuildSave; best: DrillScore; fresh: boolean } {
  const fresh = score.damage > (state.drill?.damage ?? 0), best = fresh ? score : state.drill ?? score;
  return { state: fresh ? { ...state, drill: score } : state, best, fresh };
}

// ---------------------------------------------------------------- 해금 조건 & 순수 액션

export function guildOpen(quests: QuestState, devOverride = false): boolean {
  return devOverride || chapterFifteenDone(quests);
}

export function canAffordGuild(resources: GuildResources, gold: number, cost: GuildCost): boolean {
  if ((cost.wood ?? 0) > resources.wood) return false;
  if ((cost.stone ?? 0) > resources.stone) return false;
  if ((cost.seal ?? 0) > resources.seal) return false;
  if ((cost.gold ?? 0) > gold) return false;
  return true;
}

export function spendGuildCost(resources: GuildResources, cost: GuildCost): GuildResources {
  return {
    wood: resources.wood - (cost.wood ?? 0),
    stone: resources.stone - (cost.stone ?? 0),
    seal: resources.seal - (cost.seal ?? 0),
  };
}

export function formatCost(cost: GuildCost): string {
  const parts: string[] = [];
  if (cost.wood) parts.push(`목재 ${cost.wood}`);
  if (cost.stone) parts.push(`석재 ${cost.stone}`);
  if (cost.seal) parts.push(`인장 ${cost.seal}`);
  if (cost.gold) parts.push(`${cost.gold}G`);
  return parts.length ? parts.join(' · ') : '무료';
}

export function dispatchedMemberSet(state: GuildSave): Set<GuildMemberId> {
  const set = new Set<GuildMemberId>();
  for (const d of state.dispatches) for (const m of d.memberIds) set.add(m);
  return set;
}

/** 지금 길드 터에 있는 단원 (파견 나간 사람은 돌아와 맞이할 때까지 없다) */
export function membersAtHome(state: GuildSave): GuildMemberId[] {
  const away = dispatchedMemberSet(state);
  return GUILD_MEMBER_IDS.filter(id => !!state.members[id] && !away.has(id));
}

export function idleMembers(state: GuildSave): GuildMemberId[] {
  const busy = dispatchedMemberSet(state);
  return GUILD_MEMBER_IDS.filter(id => !!state.members[id] && !state.party.includes(id) && !busy.has(id));
}

export function recruitedCount(state: GuildSave): number {
  return GUILD_MEMBER_IDS.filter(id => !!state.members[id]).length;
}

export type GuildActionResult =
  | { readonly ok: true; readonly state: GuildSave; readonly goldDelta: number; readonly grantedGear?: readonly GearId[]; readonly message: string }
  | { readonly ok: false; readonly reason: string };

export function upgradeFacility(state: GuildSave, id: GuildFacilityId, gold: number): GuildActionResult {
  const current = state.facilities[id];
  if (current >= MAX_FACILITY_LEVEL) return { ok: false, reason: '이미 최고 단계입니다.' };
  const def = FACILITIES[id];
  const cost = def.upgradeCosts[current - 1];
  if (!canAffordGuild(state.resources, gold, cost)) return { ok: false, reason: `자원이 부족합니다 (${formatCost(cost)})` };
  const next: GuildSave = {
    ...state,
    resources: spendGuildCost(state.resources, cost),
    facilities: { ...state.facilities, [id]: current + 1 },
  };
  return { ok: true, state: next, goldDelta: -(cost.gold ?? 0), message: `${def.name} Lv.${current + 1} 완공` };
}

export function unlockOrEquipDecor(state: GuildSave, slot: DecorSlotId, optionId: string, gold: number): GuildActionResult {
  const option = findDecorOption(slot, optionId);
  if (!option) return { ok: false, reason: '없는 장식입니다.' };
  if (state.unlockedDecor.includes(optionId)) {
    if (state.decor[slot] === optionId) return { ok: false, reason: '이미 배치되어 있습니다.' };
    return { ok: true, state: { ...state, decor: { ...state.decor, [slot]: optionId } }, goldDelta: 0, message: `${option.name} 배치` };
  }
  if (option.prize) return { ok: false, reason: `「${findHunt(option.prize)!.name}」에서 처음 이기면 얻습니다.` };
  if (!canAffordGuild(state.resources, gold, option.cost)) return { ok: false, reason: `자원이 부족합니다 (${formatCost(option.cost)})` };
  return {
    ok: true,
    state: {
      ...state,
      resources: spendGuildCost(state.resources, option.cost),
      unlockedDecor: [...state.unlockedDecor, optionId],
      decor: { ...state.decor, [slot]: optionId },
    },
    goldDelta: -(option.cost.gold ?? 0),
    message: `${option.name} 해금 · 배치`,
  };
}

export function recruitMember(state: GuildSave, id: GuildMemberId, gold: number): GuildActionResult {
  if (state.members[id]) return { ok: false, reason: '이미 합류한 길드원입니다.' };
  const def = GUILD_MEMBERS[id];
  const cap = guildMemberCap(state.facilities.hall);
  if (recruitedCount(state) >= cap) return { ok: false, reason: `길드 회관 정원(${cap}명)이 찼습니다.` };
  if ((def.hallLevel ?? 1) > state.facilities.hall) return { ok: false, reason: `길드 회관 Lv.${def.hallLevel} 필요` };
  if (!canAffordGuild(state.resources, gold, def.cost)) return { ok: false, reason: `자원이 부족합니다 (${formatCost(def.cost)})` };
  const party = state.party.length < partyCap(state) ? [...state.party, id] : state.party;
  return {
    ok: true,
    state: {
      ...state,
      resources: spendGuildCost(state.resources, def.cost),
      members: { ...state.members, [id]: { xp: 0 } },
      party,
    },
    goldDelta: -(def.cost.gold ?? 0),
    message: `${def.name} 길드 합류`,
  };
}

export function togglePartyMember(state: GuildSave, id: GuildMemberId): GuildActionResult {
  if (!state.members[id]) return { ok: false, reason: '아직 합류하지 않은 길드원입니다.' };
  if (state.party.includes(id)) {
    return {
      ok: true,
      state: { ...state, party: state.party.filter(m => m !== id) },
      goldDelta: 0,
      message: `${GUILD_MEMBERS[id].name} 동행 해제`,
    };
  }
  if (dispatchedMemberSet(state).has(id)) return { ok: false, reason: '파견 중인 단원은 동행할 수 없습니다.' };
  const cap = partyCap(state);
  if (state.party.length >= cap) return { ok: false, reason: `동행은 최대 ${cap}명까지입니다.` };
  return {
    ok: true,
    state: { ...state, party: [...state.party, id] },
    goldDelta: 0,
    message: `${GUILD_MEMBERS[id].name} 동행 편성`,
  };
}

export function startDispatch(state: GuildSave, missionId: string, nowMs: number, chosen?: readonly GuildMemberId[]): GuildActionResult {
  const mission = findDispatch(missionId);
  if (!mission) return { ok: false, reason: '없는 파견 의뢰입니다.' };
  if (mission.boardLevel > state.facilities.board) return { ok: false, reason: `토벌 게시판 Lv.${mission.boardLevel} 필요` };
  if (mission.rank && mission.rank > guildRankForXp(state.guildXp)) return { ok: false, reason: `길드 ${mission.rank}등급 필요` };
  const b = guildBonuses(state);
  if (state.dispatches.length >= b.dispatchCap) return { ok: false, reason: `동시 파견(${b.dispatchCap}팀)이 가득 찼습니다.` };
  const away = dispatchedMemberSet(state);
  const picked = chosen?.length
    ? [...new Set(chosen)].filter(m => !!state.members[m] && !away.has(m))
    : idleMembers(state).slice(0, mission.memberCount);
  if (picked.length < mission.memberCount) {
    return { ok: false, reason: `단원 ${mission.memberCount}명이 필요합니다.` };
  }
  const memberIds = picked.slice(0, mission.memberCount);
  const durationMs = Math.max(5000, Math.round(mission.durationSec * 1000 * b.dispatchTimeMult));
  let dispatchId = `${missionId}-${nowMs}`;
  let seq = 1;
  while (state.dispatches.some(d => d.id === dispatchId)) dispatchId = `${missionId}-${nowMs}-${seq++}`;
  const dispatch: ActiveDispatch = {
    id: dispatchId,
    missionId,
    memberIds,
    startedAt: nowMs,
    endsAt: nowMs + durationMs,
  };
  return {
    ok: true,
    // 동행하던 단원을 보내면 동행에서는 빠진다.
    state: { ...state, party: state.party.filter(m => !memberIds.includes(m)), dispatches: [...state.dispatches, dispatch] },
    goldDelta: 0,
    message: `${mission.name} 출발 (${memberIds.map(m => GUILD_MEMBERS[m].name).join('·')})`,
  };
}

/** 파견에서 돌아온 단원들이 가져온 것 (대성공과 길드 보너스까지) */
export function dispatchHaul(state: GuildSave, { missionId, memberIds }: Pick<ActiveDispatch, 'missionId' | 'memberIds'>): { wood: number; stone: number; seal: number; gold: number; great: boolean } | undefined {
  const mission = findDispatch(missionId);
  if (!mission) return undefined;
  const b = guildBonuses(state), haul = haulOf(mission.reward, b), great = isGreat(mission, memberIds), scale = great ? GREAT.haul : 1;
  return {
    wood: Math.round(haul.wood * scale), stone: Math.round(haul.stone * scale), gold: Math.round(mission.reward.gold * scale),
    seal: mission.reward.seal + b.dispatchSealBonus + (great ? GREAT.seal : 0), great,
  };
}

/** 얻은 것을 한 줄로: 「목재 +22 · 45G」 */
export function gainText({ wood, stone, seal, gold, memberXp }: RoadGain): string {
  return [wood && `목재 +${wood}`, stone && `석재 +${stone}`, seal && `인장 +${seal}`, gold && `${gold}G`, memberXp && `단원 경험 +${memberXp}`].filter(Boolean).join(' · ');
}

/** 돌아온 단원을 맞는다. answer는 길에서 생긴 일에 시온이 고른 답(없으면 아무나 할 수 있는 첫째 답) */
export function collectDispatch(state: GuildSave, dispatchId: string, nowMs: number, answer?: number): GuildActionResult {
  const d = state.dispatches.find(item => item.id === dispatchId);
  if (!d) return { ok: false, reason: '파견 기록이 없습니다.' };
  if (nowMs < d.endsAt) return { ok: false, reason: '아직 파견이 진행 중입니다.' };
  const mission = findDispatch(d.missionId), haul = dispatchHaul(state, d);
  const dispatches = state.dispatches.filter(item => item.id !== dispatchId);
  if (!mission || !haul) return { ok: true, state: { ...state, dispatches }, goldDelta: 0, message: '파견 정리' };
  const event = roadEvent(d), chosen = answer === undefined ? event?.answers.find(a => !a.needs) : event?.answers[answer];
  if (event && !chosen) return { ok: false, reason: '고를 수 없는 답입니다.' };
  if (chosen && !canAnswer(chosen, d.memberIds)) return { ok: false, reason: '그 일을 할 단원이 함께 가지 않았습니다.' };
  const extra: RoadGain = chosen?.gain ?? {};
  const total = {
    wood: haul.wood + (extra.wood ?? 0), stone: haul.stone + (extra.stone ?? 0), seal: haul.seal + (extra.seal ?? 0), gold: haul.gold + (extra.gold ?? 0),
  };
  const next: GuildSave = {
    ...withFreshTale(state),
    guildXp: state.guildXp + mission.reward.guildXp,
    resources: { wood: state.resources.wood + total.wood, stone: state.resources.stone + total.stone, seal: state.resources.seal + total.seal },
    members: growMembers(state, d.memberIds, mission.reward.memberXp + (extra.memberXp ?? 0)),
    dispatches,
  };
  return {
    ok: true,
    state: next,
    goldDelta: total.gold,
    message: `${mission.name} ${haul.great ? '대성공!' : '완료'} · ${gainText(total)}${rankUpText(state, next)}`,
  };
}

function growMembers(state: GuildSave, ids: readonly GuildMemberId[], xp: number): GuildSave['members'] {
  const members = { ...state.members };
  for (const id of ids) {
    const prev = members[id];
    if (prev) members[id] = { ...prev, xp: prev.xp + xp };
  }
  return members;
}

/** 돌아왔지만 아직 알리지 않은 파견이 있으면 한 번만 알린다 */
export function dispatchNews(state: GuildSave, nowMs: number): { state: GuildSave; text: string } | undefined {
  const back = state.dispatches.find(d => !d.told && nowMs >= d.endsAt);
  if (!back) return undefined;
  return {
    state: { ...state, dispatches: state.dispatches.map(d => d === back ? { ...d, told: true as const } : d) },
    text: `길드 소식 · ${findDispatch(back.missionId)?.name ?? '파견'}에서 ${back.memberIds.map(id => GUILD_MEMBERS[id].name).join('·')} 돌아옴`,
  };
}

export function tradeResources(state: GuildSave, tradeId: string): GuildActionResult {
  const trade = GUILD_TRADES.find(t => t.id === tradeId);
  if (!trade) return { ok: false, reason: '없는 거래입니다.' };
  if (!giftOpen(state, 'trade')) return { ok: false, reason: '길드 2등급부터 바꿀 수 있습니다.' };
  if (!canAffordGuild(state.resources, 0, trade.give)) return { ok: false, reason: `자원이 부족합니다 (${formatCost(trade.give)})` };
  const left = spendGuildCost(state.resources, trade.give);
  return {
    ok: true,
    state: { ...state, resources: { wood: left.wood + (trade.get.wood ?? 0), stone: left.stone + (trade.get.stone ?? 0), seal: left.seal + (trade.get.seal ?? 0) } },
    goldDelta: 0,
    message: `${formatCost(trade.give)} → ${formatCost(trade.get)}`,
  };
}

export function beginHunt(state: GuildSave, huntId: string, fierce = false): GuildActionResult {
  const hunt = findHunt(huntId);
  if (!hunt) return { ok: false, reason: '없는 토벌 의뢰입니다.' };
  if (hunt.boardLevel > state.facilities.board) return { ok: false, reason: `토벌 게시판 Lv.${hunt.boardLevel} 필요` };
  const gift = hunt.gift && !giftOpen(state, hunt.gift) ? RANK_GIFTS.find(g => g.id === hunt.gift) : undefined;
  if (gift) return { ok: false, reason: `길드 ${gift.rank}등급 필요` };
  if (fierce && !canGoFierce(state, huntId)) return { ok: false, reason: '거친 의뢰는 길드 3등급부터, 한 번 이긴 토벌만 나설 수 있습니다.' };
  if (hunt.yard && huntCrew(state, hunt).length < RAID_CREW_MIN) return { ok: false, reason: `마당을 지킬 단원이 모자랍니다. ${RAID_CREW_MIN}명 이상 남아 있을 때 나섭시다.` };
  return {
    ok: true, state: { ...clearActiveHunt(state), activeHunt: huntId, ...(fierce ? { activeFierce: true as const } : {}) },
    goldDelta: 0, message: `${hunt.name} 출발`,
  };
}

/** 길드 등급만큼 늘어난 목재와 석재 */
export function haulOf(reward: GuildReward, { haulMult }: GuildBonuses): { wood: number; stone: number } {
  return { wood: Math.round(reward.wood * haulMult), stone: Math.round(reward.stone * haulMult) };
}

function rankUpText(before: GuildSave, after: GuildSave): string {
  const rank = guildRankForXp(after.guildXp);
  if (rank <= guildRankForXp(before.guildXp)) return '';
  const gifts = RANK_GIFTS.filter(g => g.rank === rank).map(g => `「${g.name}」`);
  return ` · 길드가 ${rank}등급이 되었다!${gifts.length ? ` ${gifts.join('·')} 열림` : ''}`;
}

/** 토벌에서 이겼다. stars는 이번 판의 별(STAR를 더한 값): 처음 얻은 별마다 STAR_PRIZE를 한 번 준다 */
export function completeHunt(state: GuildSave, huntId: string, { stars, ms }: { stars: number; ms?: number } = { stars: STAR.win }): GuildActionResult {
  const hunt = findHunt(huntId);
  if (!hunt) return { ok: false, reason: '없는 토벌 의뢰입니다.' };
  const b = guildBonuses(state);
  const grantedGear: GearId[] = [];
  const claimedGear = [...state.claimedGear];
  if (hunt.reward.firstGear && !claimedGear.includes(hunt.reward.firstGear)) {
    grantedGear.push(hunt.reward.firstGear);
    claimedGear.push(hunt.reward.firstGear);
  }
  const fierce = !!state.activeFierce, reward = huntReward(hunt, fierce);
  const old = state.records[huntId];
  const fresh = countStars(stars & ~(old?.stars ?? 0) & ~STAR.win);
  const faster = ms !== undefined && ms < (old?.bestMs ?? Infinity);
  const bestMs = faster ? ms : old?.bestMs;
  const haul = haulOf(reward, b), first = fierce && !old?.fierce;
  const sealGain = reward.seal + b.huntSealBonus + fresh * STAR_PRIZE.seal + (first ? FIERCE.prize.seal : 0);
  const gold = reward.gold + fresh * STAR_PRIZE.gold + (first ? FIERCE.prize.gold : 0);
  const trophy = DECOR_SLOT_IDS.flatMap(slot => DECOR_SLOTS[slot].options).find(o => o.prize === huntId && !state.unlockedDecor.includes(o.id));
  const next: GuildSave = {
    ...withFreshTale(state),
    ...(trophy ? { unlockedDecor: [...state.unlockedDecor, trophy.id] } : {}),
    guildXp: state.guildXp + reward.guildXp,
    resources: {
      wood: state.resources.wood + haul.wood,
      stone: state.resources.stone + haul.stone,
      seal: state.resources.seal + sealGain,
    },
    members: growMembers(state, huntCrew(state, hunt), reward.memberXp),
    clearedHunts: state.clearedHunts.includes(huntId) ? state.clearedHunts : [...state.clearedHunts, huntId],
    records: { ...state.records, [huntId]: { stars: (old?.stars ?? 0) | stars | STAR.win, ...(bestMs === undefined ? {} : { bestMs }), ...(fierce || old?.fierce ? { fierce: true as const } : {}) } },
    claimedGear,
    activeHunt: undefined,
    activeFierce: undefined,
  };
  return {
    ok: true,
    state: next,
    goldDelta: gold,
    ...(grantedGear.length ? { grantedGear } : {}),
    message: `${fierce ? '거친 의뢰 · ' : ''}${hunt.name} 완료 ${starText(stars)} · 목재 +${haul.wood} · 석재 +${haul.stone} · 인장 +${sealGain} · ${gold}G${faster && old?.bestMs ? ' · 새 기록!' : ''}${trophy ? ` · 장식 「${trophy.name}」` : ''}${rankUpText(state, next)}`,
  };
}

/** 얻은 별을 차례대로 (승리, 다치지 않기, 조건) */
export function starText(stars: number): string {
  return STAR_ORDER.map(star => stars & star ? '★' : '☆').join('');
}

export function clearActiveHunt(state: GuildSave): GuildSave {
  if (!state.activeHunt) return state;
  const { activeHunt: _hunt, activeFierce: _fierce, ...rest } = state;
  return rest;
}

export function formatRemaining(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  if (sec <= 0) return '완료';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}
