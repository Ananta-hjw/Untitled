import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { CompanionId } from '../entities/companion.ts';
import { GEAR, type GearId } from '../items/equipment.ts';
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

export type GuildTab = 'facilities' | 'decor' | 'members' | 'hunts';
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
export const MAX_PARTY_SIZE = 2;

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
    role: '더 높은 등급의 토벌·파견과 승리 인장을 엽니다.',
    upgradeCosts: [
      { wood: 40, stone: 40, seal: 2, gold: 220 },
      { wood: 85, stone: 85, seal: 5, gold: 460 },
    ],
    levelSummary: lv => `개방 ${lv === 1 ? '1~2' : lv === 2 ? '1~4' : '1~5'}등급 · 토벌 인장 +${lv - 1}`,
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
  readonly dispatchTimeMult: number;
  readonly dispatchSealBonus: number;
  readonly huntSealBonus: number;
  readonly memberCap: number;
  readonly dispatchCap: number;
  readonly maxHuntTier: number;
}

export function guildBonuses(state: GuildSave): GuildBonuses {
  const { hall, smithy, quarters, board } = state.facilities;
  return {
    memberDamageMult: 1 + (smithy - 1) * 0.2,
    memberHpMult: 1 + (quarters - 1) * 0.25,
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
      { id: 'center-campfire', name: '별채 모닥불', desc: '저녁마다 단원들이 둘러앉는 화롯불.', cost: { wood: 30, stone: 24, gold: 100 } },
      { id: 'center-fountain', name: '백석 분수', desc: '맑은 물줄기가 솟는 길드 상징 분수.', cost: { stone: 55, seal: 3, gold: 220 } },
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
      { id: 'corner-pumpkin', name: '호박 텃밭', desc: '노란 호박이 익는 작은 텃밭.', cost: { wood: 22, stone: 10, gold: 80 } },
      { id: 'corner-dummy', name: '수련 허수아비', desc: '칼을 가볍게 맞춰 보는 짚 허수아비.', cost: { wood: 36, stone: 18, seal: 2, gold: 150 } },
    ],
  },
};

export function findDecorOption(slot: DecorSlotId, optionId: string): DecorOption | undefined {
  return DECOR_SLOTS[slot].options.find(o => o.id === optionId);
}

// ---------------------------------------------------------------- 길드원 (기존 NpcFighter 스킨 재사용)

export type GuildMemberId = 'sed' | 'lian' | 'moa' | 'garen' | 'tabi' | 'hein';
export const GUILD_MEMBER_IDS: readonly GuildMemberId[] = ['sed', 'lian', 'moa', 'garen', 'tabi', 'hein'];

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
    id: 'moa', name: '모아', skin: 'mirel', role: '정화 · 장막', height: 144, hallLevel: 1,
    bio: '직접 싸우지 않고 정화와 장막으로 파티를 지킵니다.', cost: { wood: 30, stone: 20, gold: 100 },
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
    id: 'hein', name: '하인', skin: 'teon', role: '전선 지휘', height: 150, hallLevel: 2,
    bio: '든든한 체력으로 길목을 막아서고 적을 붙잡습니다.', cost: { wood: 80, stone: 60, seal: 3, gold: 300 }, fightsBosses: true,
  },
};

export interface GuildMemberState {
  xp: number;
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
  readonly level: number;
  readonly hpScale?: number;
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
  readonly recommendedLevel: number;
  readonly waves: readonly (readonly HuntWaveSpawn[])[];
  readonly reward: GuildReward;
}

export const GUILD_HUNTS: readonly GuildHuntDef[] = [
  {
    id: 'h1-pond-slimes',
    tier: 1,
    name: '연못 가장자리 정리',
    summary: '별채 아래 물가를 어지럽히는 슬라임과 버섯 무리.',
    boardLevel: 1,
    recommendedLevel: 16,
    waves: [
      [
        { key: 'slime-green', dx: 240, dy: -60, level: 15 },
        { key: 'slime-blue', dx: 260, dy: 70, level: 15 },
        { key: 'waterdrop-mushroom', dx: 350, dy: 0, level: 16 },
      ],
      [
        { key: 'shoal-toad', dx: 300, dy: -80, level: 16 },
        { key: 'slime-blue', dx: 220, dy: 80, level: 16 },
        { key: 'waterdrop-mushroom', dx: 370, dy: 40, level: 16 },
      ],
    ],
    reward: { wood: 24, stone: 14, seal: 1, gold: 90, guildXp: 45, memberXp: 30 },
  },
  {
    id: 'h2-frost-pack',
    tier: 2,
    name: '서릿재 늑대 무리',
    summary: '고개 아래로 내려온 서리 늑대와 딱정벌레를 단원들과 쫓습니다.',
    boardLevel: 1,
    recommendedLevel: 21,
    waves: [
      [
        { key: 'frost-wolf', dx: 260, dy: -90, level: 20 },
        { key: 'frost-wolf', dx: 260, dy: 90, level: 20 },
      ],
      [
        { key: 'frost-beetle', dx: 300, dy: 0, level: 21 },
        { key: 'frost-wolf', dx: 210, dy: -110, level: 21 },
        { key: 'frost-wolf', dx: 210, dy: 110, level: 21 },
      ],
    ],
    reward: { wood: 32, stone: 22, seal: 2, gold: 140, guildXp: 65, memberXp: 45, firstGear: 'guild-bronze-crest' },
  },
  {
    id: 'h3-ember-trail',
    tier: 3,
    name: '잿불 짐승 추적',
    summary: '불티 늑대와 비늘 도마뱀, 벼랑 매가 뒤섞인 혼성 무리.',
    boardLevel: 2,
    recommendedLevel: 26,
    waves: [
      [
        { key: 'ember-wolf', dx: 240, dy: -80, level: 25 },
        { key: 'ember-wolf', dx: 240, dy: 80, level: 25 },
        { key: 'cliff-hawk', dx: 340, dy: -20, level: 26 },
      ],
      [
        { key: 'iron-scale-lizard', dx: 310, dy: -60, level: 26 },
        { key: 'iron-scale-lizard', dx: 310, dy: 60, level: 26 },
        { key: 'ember-wolf', dx: 220, dy: 0, level: 26 },
      ],
    ],
    reward: { wood: 42, stone: 34, seal: 3, gold: 190, guildXp: 90, memberXp: 65 },
  },
  {
    id: 'h4-ruins-watch',
    tier: 4,
    name: '유적 석상 토벌',
    summary: '깨어난 석상 병사와 결계 딱정벌레를 돌파하는 상급 토벌.',
    boardLevel: 2,
    recommendedLevel: 29,
    waves: [
      [
        { key: 'moss-statue', dx: 290, dy: -70, level: 28 },
        { key: 'frost-bat', dx: 240, dy: 90, level: 28 },
        { key: 'frost-bat', dx: 360, dy: 30, level: 29 },
      ],
      [
        { key: 'ward-beetle', dx: 310, dy: 0, level: 29, hpScale: 0.85 },
        { key: 'moss-statue', dx: 230, dy: -110, level: 29 },
      ],
    ],
    reward: { wood: 55, stone: 46, seal: 4, gold: 250, guildXp: 120, memberXp: 85, firstGear: 'guild-mason-signet' },
  },
  {
    id: 'h5-gorge-alpha',
    tier: 5,
    name: '협곡 정예 토벌',
    summary: '길드 최상급 의뢰. 잿빛 사냥개·잠복 마물·서리갈기 곰의 연전.',
    boardLevel: 3,
    recommendedLevel: 32,
    waves: [
      [
        { key: 'ashen-hound', dx: 280, dy: -70, level: 30, hpScale: 0.9 },
        { key: 'swamp-lurker', dx: 300, dy: 90, level: 30, hpScale: 0.9 },
      ],
      [
        { key: 'frost-mane', dx: 330, dy: 0, level: 31, hpScale: 0.78 },
        { key: 'ember-wolf', dx: 210, dy: -110, level: 31 },
      ],
    ],
    reward: { wood: 75, stone: 65, seal: 6, gold: 340, guildXp: 170, memberXp: 120, firstGear: 'guild-captain-seal' },
  },
];

export function findHunt(id: string | undefined): GuildHuntDef | undefined {
  return id ? GUILD_HUNTS.find(h => h.id === id) : undefined;
}

export interface GuildDispatchDef {
  readonly id: string;
  readonly tier: number;
  readonly name: string;
  readonly boardLevel: number;
  readonly durationSec: number;
  readonly memberCount: number;
  readonly reward: GuildReward;
}

export const GUILD_DISPATCHES: readonly GuildDispatchDef[] = [
  {
    id: 'd1-timber', tier: 1, name: '목재 채벌 의뢰', boardLevel: 1, durationSec: 60, memberCount: 1,
    reward: { wood: 22, stone: 6, seal: 0, gold: 45, guildXp: 20, memberXp: 18 },
  },
  {
    id: 'd2-quarry', tier: 2, name: '채석장 보수 지원', boardLevel: 1, durationSec: 90, memberCount: 1,
    reward: { wood: 10, stone: 24, seal: 1, gold: 60, guildXp: 28, memberXp: 24 },
  },
  {
    id: 'd3-escort', tier: 3, name: '상단 호위 파견', boardLevel: 2, durationSec: 150, memberCount: 2,
    reward: { wood: 28, stone: 28, seal: 2, gold: 120, guildXp: 50, memberXp: 40 },
  },
  {
    id: 'd4-patrol', tier: 4, name: '고원 외곽 정찰', boardLevel: 3, durationSec: 240, memberCount: 2,
    reward: { wood: 40, stone: 42, seal: 4, gold: 180, guildXp: 80, memberXp: 65 },
  },
];

export function findDispatch(id: string | undefined): GuildDispatchDef | undefined {
  return id ? GUILD_DISPATCHES.find(d => d.id === id) : undefined;
}

// ---------------------------------------------------------------- 저장 구조 & 검증

export interface GuildReturnSpot {
  map: MapId;
  at: Point;
  hp?: number;
  herb?: number;
  resonance?: number;
}

export interface ActiveDispatch {
  id: string;
  missionId: string;
  memberIds: GuildMemberId[];
  startedAt: number;
  endsAt: number;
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
  claimedGear: GearId[];
  returnSpot?: GuildReturnSpot;
  activeHunt?: string;
}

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
      if (entry && typeof entry === 'object') members[id] = { xp: clampNonNegInt(entry.xp, 0) };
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
      dispatches.push({ id: item.id, missionId: item.missionId, memberIds, startedAt, endsAt });
    }
  }

  const party: GuildMemberId[] = [];
  if (Array.isArray(obj.party)) {
    for (const m of obj.party) {
      if (party.length >= MAX_PARTY_SIZE) break;
      if (isGuildMemberId(m) && !!members[m] && !busyMembers.has(m) && !party.includes(m)) party.push(m);
    }
  }

  const clearedHunts = Array.isArray(obj.clearedHunts)
    ? [...new Set(obj.clearedHunts.filter((h): h is string => typeof h === 'string' && !!findHunt(h)))]
    : [];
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
    };
  }

  const activeHunt = typeof obj.activeHunt === 'string' && findHunt(obj.activeHunt) ? obj.activeHunt : undefined;

  return {
    version: 1,
    guildXp: clampNonNegInt(obj.guildXp, 0),
    resources,
    facilities,
    unlockedDecor: [...unlockedSet],
    decor,
    members,
    party,
    dispatches,
    clearedHunts,
    claimedGear,
    ...(returnSpot ? { returnSpot } : {}),
    ...(activeHunt ? { activeHunt } : {}),
  };
}

export function serializeGuild(state: GuildSave): string {
  return JSON.stringify(state);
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
  const party = state.party.length < MAX_PARTY_SIZE ? [...state.party, id] : state.party;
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
  if (state.party.length >= MAX_PARTY_SIZE) return { ok: false, reason: `동행은 최대 ${MAX_PARTY_SIZE}명까지입니다.` };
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
  const b = guildBonuses(state);
  if (state.dispatches.length >= b.dispatchCap) return { ok: false, reason: `동시 파견(${b.dispatchCap}팀)이 가득 찼습니다.` };
  const available = idleMembers(state);
  const picked = chosen && chosen.length
    ? chosen.filter(m => available.includes(m))
    : available.slice(0, mission.memberCount);
  if (picked.length < mission.memberCount) {
    return { ok: false, reason: `대기 단원 ${mission.memberCount}명 필요 (동행 해제 후 파견)` };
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
    state: { ...state, dispatches: [...state.dispatches, dispatch] },
    goldDelta: 0,
    message: `${mission.name} 출발 (${memberIds.map(m => GUILD_MEMBERS[m].name).join('·')})`,
  };
}

export function collectDispatch(state: GuildSave, dispatchId: string, nowMs: number): GuildActionResult {
  const d = state.dispatches.find(item => item.id === dispatchId);
  if (!d) return { ok: false, reason: '파견 기록이 없습니다.' };
  if (nowMs < d.endsAt) return { ok: false, reason: '아직 파견이 진행 중입니다.' };
  const mission = findDispatch(d.missionId);
  if (!mission) {
    return { ok: true, state: { ...state, dispatches: state.dispatches.filter(item => item.id !== dispatchId) }, goldDelta: 0, message: '파견 정리' };
  }
  const b = guildBonuses(state);
  const members = { ...state.members };
  for (const m of d.memberIds) {
    const prev = members[m];
    if (prev) members[m] = { xp: prev.xp + mission.reward.memberXp };
  }
  const sealGain = mission.reward.seal + b.dispatchSealBonus;
  const next: GuildSave = {
    ...state,
    guildXp: state.guildXp + mission.reward.guildXp,
    resources: {
      wood: state.resources.wood + mission.reward.wood,
      stone: state.resources.stone + mission.reward.stone,
      seal: state.resources.seal + sealGain,
    },
    members,
    dispatches: state.dispatches.filter(item => item.id !== dispatchId),
  };
  return {
    ok: true,
    state: next,
    goldDelta: mission.reward.gold,
    message: `${mission.name} 완료 · 목재 +${mission.reward.wood} · 석재 +${mission.reward.stone}${sealGain ? ` · 인장 +${sealGain}` : ''} · ${mission.reward.gold}G`,
  };
}

export function beginHunt(state: GuildSave, huntId: string): GuildActionResult {
  const hunt = findHunt(huntId);
  if (!hunt) return { ok: false, reason: '없는 토벌 의뢰입니다.' };
  if (hunt.boardLevel > state.facilities.board) return { ok: false, reason: `토벌 게시판 Lv.${hunt.boardLevel} 필요` };
  return { ok: true, state: { ...state, activeHunt: huntId }, goldDelta: 0, message: `${hunt.name} 출발` };
}

export function completeHunt(state: GuildSave, huntId: string): GuildActionResult {
  const hunt = findHunt(huntId);
  if (!hunt) return { ok: false, reason: '없는 토벌 의뢰입니다.' };
  const b = guildBonuses(state);
  const firstClear = !state.clearedHunts.includes(huntId);
  const grantedGear: GearId[] = [];
  const claimedGear = [...state.claimedGear];
  if (hunt.reward.firstGear && !claimedGear.includes(hunt.reward.firstGear)) {
    grantedGear.push(hunt.reward.firstGear);
    claimedGear.push(hunt.reward.firstGear);
  }
  const members = { ...state.members };
  for (const m of state.party) {
    const prev = members[m];
    if (prev) members[m] = { xp: prev.xp + hunt.reward.memberXp };
  }
  const sealGain = hunt.reward.seal + b.huntSealBonus;
  const next: GuildSave = {
    ...state,
    guildXp: state.guildXp + hunt.reward.guildXp,
    resources: {
      wood: state.resources.wood + hunt.reward.wood,
      stone: state.resources.stone + hunt.reward.stone,
      seal: state.resources.seal + sealGain,
    },
    members,
    clearedHunts: firstClear ? [...state.clearedHunts, huntId] : state.clearedHunts,
    claimedGear,
    activeHunt: undefined,
  };
  return {
    ok: true,
    state: next,
    goldDelta: hunt.reward.gold,
    ...(grantedGear.length ? { grantedGear } : {}),
    message: `${hunt.name} 완료 · 목재 +${hunt.reward.wood} · 석재 +${hunt.reward.stone} · 인장 +${sealGain} · ${hunt.reward.gold}G`,
  };
}

export function clearActiveHunt(state: GuildSave): GuildSave {
  if (!state.activeHunt) return state;
  const { activeHunt: _, ...rest } = state;
  return rest;
}

export function formatRemaining(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  if (sec <= 0) return '완료';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}
