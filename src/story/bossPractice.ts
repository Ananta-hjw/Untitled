import { SKILL_SLOT_COUNT } from '../ui/buttonLayout.ts';
import { ABILITY_SAVE_KEY, learnAbility, parseAbilities, serializeAbilities } from '../entities/abilities.ts';
import { SKILLS, SKILL_SAVE_KEY, learnSkill, parseSkills, serializeSkills } from '../entities/skills.ts';
import { AFTERGLOW_SAVE_KEY } from './afterglow.ts';
import { BRAM_DUEL_SAVE_KEY } from '../combat/bramDuel.ts';
import { CHAPTER_CARD_IDS, CHAPTER_CARD_SAVE_KEY, serializeChapterSeen } from './chapterCards.ts';
import { KARGAS_MET_KEY } from './chapterTenSteps.ts';
import { COMPANION_SAVE_KEY } from '../entities/companion.ts';
import { pointsLeft, type StatId } from '../entities/attributes.ts';
import { CHARACTER_SAVE_KEY, parseCharacter, serializeCharacter } from '../entities/characterData.ts';
import { ENHANCE_SLOT_IDS, type EnhanceSlotId } from '../items/equipment.ts';
import { FLASK_SAVE_KEY, parseFlask, refillFlask, serializeFlask } from '../items/healFlask.ts';
import { DEFENDER_SAVE_KEY } from './defenderRecovery.ts';
import { FESTIVAL_SAVE_KEY } from './festival.ts';
import { QUESTS, QUEST_SAVE_KEY, continueMainQuest, serializeQuests, type QuestId, type QuestState } from './quests.ts';
import { SAVE_KEY, parseSave, serializeSave } from '../entities/saveData.ts';
import { BorrowedSave, type PracticeStorage } from './borrowedSave.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { SaveSlices } from '../save/SaveStore.ts';

export { PRACTICE_KEY, practiceStorage } from './borrowedSave.ts';

/**
 * 보스 연습 (디버그, 설정 → 보스 연습).
 *
 * 각 장의 보스 앞에 바로 서서 싸워 볼 수 있게 한다. 보스전은 퀘스트 단계로 열리므로, 연습을 시작하면
 *  1. 지금 저장 전부(묶은 저장의 칸)를 진행 키 밖의 키(borrowedSaveKey)에 맡겨 두고,
 *  2. 그 보스의 단계까지 메인 퀘스트를 진행한 상태로 저장을 바꿔 쓴 뒤 보스 앞으로 옮긴다.
 * 연습을 끝내면(일시정지 메뉴의 「연습 끝내기」, 또는 처음 화면에서 다시 시작) 맡겨 둔 저장을 그대로 되돌린다.
 * 연습 중에 얻은 경험치·골드·아이템도 함께 사라진다. 연습 중에 쓰러지면 같은 보스 앞에서 다시 시작한다.
 *
 * Phaser를 쓰지 않아 tools/boss-practice.test.mjs가 직접 불러 검사한다.
 */

export type BossPracticeId = 'executioner' | 'mist-weaver' | 'gardener' | 'bram-duel' | 'hagel' | 'lotus-mother' | 'ruan-duel' | 'pillar-warden' | 'kargas' | 'stone-clad' | 'wall-descender';

/** 연습 동안 모자란 장비·물약만 이 기준까지 채워 준다(이미 더 높으면 그대로 둔다). */
export interface PracticeBaseline {
  readonly enhance: number;
  readonly rank: Readonly<Partial<Record<EnhanceSlotId, number>>>;
  readonly flaskExtraCharges: number;
  readonly flaskExtraHeal: number;
}

export interface BossPractice {
  id: BossPracticeId;
  /** 목록에 보이는 장 이름 */
  chapter: string;
  name: string;
  /** 보스가 나오는 퀘스트와 그 단계 */
  quest: QuestId;
  step: number;
  /** 그 단계에서 이미 센 수 (1장 습격은 앞 떼를 다 잡은 수여야 보스가 나온다) */
  count?: number;
  map: MapId;
  /** 시온이 서는 자리: 보스가 깨어나는 범위 바로 바깥 */
  at: Point;
  /** 이보다 레벨이 낮으면 연습 동안만 이 레벨로 올린다 */
  level: number;
  /** 이 장의 기본 장비 강화·승급·물약 기준 */
  baseline: PracticeBaseline;
}

const RANK_ALL_1: Readonly<Partial<Record<EnhanceSlotId, number>>> = { weapon: 1, head: 1, body: 1, hands: 1, feet: 1 };

export const BOSS_PRACTICES: readonly BossPractice[] = [
  { id: 'executioner', chapter: '1장', name: '부식의 집행자', quest: 'village-raid', step: 4, count: 6, map: 'village-north', at: { x: 655, y: 1183 }, level: 7,
    baseline: { enhance: 1, rank: {}, flaskExtraCharges: 0, flaskExtraHeal: 0 } },
  { id: 'mist-weaver', chapter: '2장', name: '안개를 잣는 자 (버티기)', quest: 'mist-weaver', step: 1, map: 'mist-island', at: { x: 1000, y: 1600 }, level: 14,
    baseline: { enhance: 3, rank: { weapon: 1 }, flaskExtraCharges: 1, flaskExtraHeal: 25 } },
  { id: 'gardener', chapter: '3장', name: '시들지 않는 정원지기', quest: 'undying-garden', step: 11, map: 'pond-village', at: { x: 1140, y: 1300 }, level: 18,
    baseline: { enhance: 5, rank: { weapon: 1, head: 1, body: 1 }, flaskExtraCharges: 2, flaskExtraHeal: 25 } },
  { id: 'bram-duel', chapter: '4장', name: '브람 (오해의 결투)', quest: 'refugee-column', step: 4, map: 'frost-ridge-road', at: { x: 620, y: 1210 }, level: 20,
    baseline: { enhance: 6, rank: RANK_ALL_1, flaskExtraCharges: 2, flaskExtraHeal: 25 } },
  // 결계(HAGEL_ARENA) 서쪽 바깥, 단계 6~8에 쓰러지면 다시 서는 여울 동쪽 기슭과 같은 자리
  { id: 'hagel', chapter: '4장', name: '하겔 (수레 지키기)', quest: 'frost-cart', step: 7, map: 'blizzard-pass', at: { x: 2210, y: 1280 }, level: 23,
    baseline: { enhance: 6, rank: RANK_ALL_1, flaskExtraCharges: 2, flaskExtraHeal: 25 } },
  { id: 'lotus-mother', chapter: '5장', name: '거듭 피어나는 수련 어미', quest: 'clouded-spring', step: 7, map: 'spring-source', at: { x: 1716, y: 1680 }, level: 23,
    baseline: { enhance: 7, rank: RANK_ALL_1, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
  // 수련장 앞: 루안에게 말을 걸어 겨루기를 고르면 시작한다
  { id: 'ruan-duel', chapter: '6장', name: '루안 (친선 대련)', quest: 'returned-sword', step: 1, map: 'village', at: { x: 1090, y: 1330 }, level: 22,
    baseline: { enhance: 7, rank: RANK_ALL_1, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
  { id: 'pillar-warden', chapter: '8장', name: '잠든 성역의 석주 파수꾼', quest: 'thousand-years', step: 1, map: 'north-ruins-sanctum', at: { x: 1716, y: 1240 }, level: 26,
    baseline: { enhance: 8, rank: RANK_ALL_1, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
  // 결계 동쪽 바깥, 쓰러지면 다시 서는 풀밭 어귀와 같은 자리
  { id: 'kargas', chapter: '10장', name: '잿불 뿔짐승 카르가스', quest: 'gorge-embers', step: 5, map: 'pilgrim-gorge', at: { x: 1900, y: 720 }, level: 28,
    baseline: { enhance: 9, rank: { ...RANK_ALL_1, weapon: 2 }, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
  // 결계 서쪽 바깥, 쓰러지면 다시 서는 자리 (story/chapterThirteen.ts)
  { id: 'stone-clad', chapter: '13장', name: '돌을 껴입는 자', quest: 'stone-wearer', step: 3, map: 'stone-gorge', at: { x: 1500, y: 1640 }, level: 31,
    baseline: { enhance: 10, rank: { ...RANK_ALL_1, weapon: 2 }, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
  // 신호대 아래, 쓰러지면 다시 서는 자리 (story/chapterFifteen.ts)
  { id: 'wall-descender', chapter: '15장', name: '벽을 내려온 자', quest: 'three-days', step: 0, map: 'sunlit-village', at: { x: 2560, y: 1470 }, level: 33,
    baseline: { enhance: 11, rank: { ...RANK_ALL_1, weapon: 2 }, flaskExtraCharges: 2, flaskExtraHeal: 50 } },
];

export function bossPractice(id: string | undefined | null): BossPractice | undefined {
  return BOSS_PRACTICES.find((p) => p.id === id);
}

/** 퀘스트 하나를 마친 기록 */
function doneEntry(id: QuestId): QuestState[QuestId] {
  const q = QUESTS.find((quest) => quest.id === id)!;
  const last = q.steps?.at(-1) ?? q.objective;
  return { status: 'done', count: last.need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
}

/** 그 보스의 메인 퀘스트 앞까지 메인을 모두 마치고, 그 퀘스트를 보스 단계로 진행 중인 상태 (서브 퀘스트는 없다) */
export function practiceQuests(practice: BossPractice): QuestState {
  let state: QuestState = {};
  for (const q of QUESTS) {
    if (q.id === practice.quest) break;
    if (q.main) state[q.id] = doneEntry(q.id);
  }
  state = continueMainQuest(state);
  return { ...state, [practice.quest]: { status: 'active', step: practice.step, count: practice.count ?? 0 } };
}

const AUTO_STAT_ORDER: readonly StatId[] = ['str', 'vit', 'dex', 'def'];

/** 남은 능력치 점수를 고르게 나눠 쓴다 */
export function spendPoints(level: number, base: Readonly<Record<StatId, number>>): Record<StatId, number> {
  const alloc = { ...base };
  const unspent = pointsLeft(level, alloc);
  for (let i = 0; i < unspent; i++) alloc[AUTO_STAT_ORDER[i % AUTO_STAT_ORDER.length]!] += 1;
  return alloc;
}

/**
 * 연습 동안의 저장 칸: 맡긴 저장에서 퀘스트를 바꾸고, 레벨·능력치 분배·장비·물약이 이 장 기준보다 모자라면 보정하고,
 * 연습을 흐리는 것(남겨 둔 잔광, 결투 기록, 축제 대기, 저장된 동료, 1장 경비병 부상)을 뺀다.
 */
export function practiceSlices(base: SaveSlices, practice: BossPractice): SaveSlices {
  const {
    [AFTERGLOW_SAVE_KEY]: _afterglow,
    [BRAM_DUEL_SAVE_KEY]: _duel,
    [FESTIVAL_SAVE_KEY]: _festival,
    [COMPANION_SAVE_KEY]: _companion,
    [DEFENDER_SAVE_KEY]: _defenders,
    [KARGAS_MET_KEY]: _kargasMet,
    ...rest
  } = base;
  const progress = parseSave(base[SAVE_KEY] ?? null);
  const level = Math.max(progress?.level ?? 1, practice.level);
  const character = parseCharacter(base[CHARACTER_SAVE_KEY] ?? null, level);
  const alloc = spendPoints(level, character.alloc);
  const enhance = { ...character.gear.enhance };
  const rank = { ...character.gear.rank };
  for (const slot of ENHANCE_SLOT_IDS) {
    enhance[slot] = Math.max(enhance[slot], practice.baseline.enhance);
    rank[slot] = Math.max(rank[slot], practice.baseline.rank[slot] ?? 0);
  }
  const baseFlask = parseFlask(base[FLASK_SAVE_KEY] ?? null);
  const flask = refillFlask({
    ...baseFlask,
    extraCharges: Math.max(baseFlask.extraCharges, practice.baseline.flaskExtraCharges),
    extraHeal: Math.max(baseFlask.extraHeal, practice.baseline.flaskExtraHeal),
  });
  const quests = practiceQuests(practice);
  let skills = parseSkills(base[SKILL_SAVE_KEY] ?? null, SKILL_SLOT_COUNT);
  let abilities = parseAbilities(base[ABILITY_SAVE_KEY] ?? null);
  for (const q of QUESTS) {
    const entry = quests[q.id];
    if (!entry || entry.status === 'ready') continue;
    const rewardSkills = [
      ...(entry.status === 'done' && q.rewardSkill ? [q.rewardSkill] : []),
      ...(q.steps ?? []).filter((_, i) => entry.status === 'done' || i < (entry.step ?? 0)).flatMap(s => s.rewardSkill ? [s.rewardSkill] : []),
    ];
    for (const id of rewardSkills) {
      skills = learnSkill(skills, id).state;
      const ability = SKILLS[id]?.ability;
      if (ability) abilities = new Set(learnAbility(abilities, ability));
    }
  }
  return {
    ...rest,
    [QUEST_SAVE_KEY]: serializeQuests(quests),
    [SKILL_SAVE_KEY]: serializeSkills(skills),
    [ABILITY_SAVE_KEY]: serializeAbilities(abilities),
    [SAVE_KEY]: serializeSave({ level, xp: progress && progress.level >= level ? progress.xp : 0 }),
    [CHARACTER_SAVE_KEY]: serializeCharacter({ alloc, gear: { ...character.gear, enhance, rank } }),
    [FLASK_SAVE_KEY]: serializeFlask(flask),
    // 연습은 앞 장들을 모두 끝낸 것으로 두므로, 장 시작·끝 카드가 줄줄이 뜨지 않게 모두 본 것으로 둔다.
    [CHAPTER_CARD_SAVE_KEY]: serializeChapterSeen(new Set(CHAPTER_CARD_IDS)),
  };
}

/** 보스 연습의 시작과 끝 (저장을 맡기고 되돌리는 일은 story/borrowedSave.ts) */
export class BossPracticeSession {
  private readonly borrowed: BorrowedSave;

  constructor(storage: PracticeStorage | undefined) {
    this.borrowed = new BorrowedSave(storage);
  }

  /** 지금 연습 중인 보스 */
  get active(): BossPractice | undefined {
    return bossPractice(this.borrowed.file?.id);
  }

  /**
   * 연습을 시작한다(이미 연습 중이면 처음 맡긴 저장을 그대로 두고 다시 시작한다).
   * 저장 칸을 바꿔 쓴 뒤, 옮겨 갈 보스를 돌려준다. 저장소가 없으면 시작하지 않는다.
   */
  begin(id: BossPracticeId): BossPractice | undefined {
    const practice = bossPractice(id);
    return practice && this.borrowed.begin(id, base => practiceSlices(base, practice)) ? practice : undefined;
  }

  /** 연습을 끝내고 맡겨 둔 저장을 되돌린다. 연습 중이 아니었으면 false. */
  end(): boolean {
    return !!this.borrowed.end();
  }
}
