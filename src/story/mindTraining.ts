import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { ChoicePrompt } from './choicePrompts.ts';
import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { SaveSlices } from '../save/SaveStore.ts';
import type { Point } from '../world/maps.ts';
import { MEDALS, MEDAL_NAME, type Medal } from './festivalGames.ts';
import { spendPoints } from './bossPractice.ts';
import { AFTERGLOW_SAVE_KEY } from './afterglow.ts';
import { chapterPhase } from './chapterOne.ts';
import { chargeParryLearned } from './chapterFour.ts';
import { zeroStats } from '../entities/attributes.ts';
import { CHARACTER_SAVE_KEY, parseCharacter, serializeCharacter } from '../entities/characterData.ts';
import { COMPANION_SAVE_KEY } from '../entities/companion.ts';
import { SAVE_KEY, parseSave, serializeSave } from '../entities/saveData.ts';
import { SKILL_SAVE_KEY } from '../entities/skills.ts';
import { RESONANCE_SAVE_KEY } from '../combat/resonance.ts';
import { GEAR, addGear, gearCount, startingGear, type Gear, type GearId } from '../items/equipment.ts';
import { FLASK_SAVE_KEY, parseFlask, serializeFlask } from '../items/healFlask.ts';
import { INVENTORY_SAVE_KEY, addGold, parseInventory, serializeInventory } from '../items/inventory.ts';

/**
 * 루안의 수련장 도전 「마음속 수련」 (docs/story-chapter1.md). 마을에 마물을 부르지 않는다: 시온이 눈을 감고 겨뤄 본 적을 떠올린다.
 * 「늘어난 마물」을 마치면 루안에게서 열리고, 한 번 배운 뒤에는 쉬는 곳에서도 할 수 있다.
 *
 * 도전마다 레벨과 장비가 정해져 있어 언제 해도 같은 조건이다. 하는 동안은 저장을 맡겨 두고(story/borrowedSave.ts)
 * 기록·상금·장신구만 맡긴 저장에 적으므로 져도 잃는 것이 없고, 떠올린 적은 경험치도 골드도 주지 않는다.
 * 이 파일은 도전의 목록, 열리는 때, 기록과 상, 대사를 정한다(Phaser 없음, tools/mind-training.test.mjs).
 * 한 판의 진행은 combat/mindTrialRun.ts, 싸움은 scenes/game/encounters/MindTrial.ts.
 */
export type MindTrialId = 'catching-blade' | 'untouched' | 'third-cut' | 'raid-night' | 'one-wait';

/** 떠올린 적 하나: 원 한가운데에서 떨어진 자리 */
export interface MindFoe { readonly key: EnemyKey; readonly dx: number; readonly dy: number }
/** 함께 나타나는 적들. at(ms)이 있으면 그 시각에, 없으면 앞의 적을 모두 쓰러뜨린 뒤에 나타난다. */
export interface MindGroup { readonly at?: number; readonly foes: readonly MindFoe[] }

/**
 * 도전의 셈법
 * - parries / charge-parries: 정한 시간 동안 정밀 패링(차지 패링)한 횟수
 * - survive: 처음 맞을 때까지 버틴 초
 * - clear: 모두 쓰러뜨릴 때까지 걸린 초 (적을수록 좋다)
 */
export type MindGoal = 'parries' | 'charge-parries' | 'survive' | 'clear';

export interface MindTrialDef {
  readonly id: MindTrialId;
  readonly title: string;
  readonly rules: string;
  readonly goal: MindGoal;
  readonly unit: string;
  /** 동·은·금의 기준 (clear는 이 시간 안) */
  readonly grades: readonly [number, number, number];
  /** 이 시간이 지나면 끝난다 */
  readonly limitMs: number;
  /** 3타 마무리(와 반격)만 통한다 */
  readonly finisherOnly?: boolean;
  /** 정해진 레벨과 무기 승급 */
  readonly level: number;
  readonly weaponRank: number;
  readonly foeLevel: number;
  readonly groups: readonly MindGroup[];
  readonly open: (state: QuestState) => boolean;
}

const learned = (state: QuestState) => state['ruan-forest']?.status === 'done';
const afterChapterOne = (state: QuestState) => state['first-sword']?.status === 'done';
const foe = (key: EnemyKey, dx: number, dy: number): MindFoe => ({ key, dx, dy });
const tracker = (dx: number, dy: number) => foe('corrosion-tracker', dx, dy);

export const MIND_TRIALS: readonly MindTrialDef[] = [
  {
    id: 'catching-blade', title: '받아내는 칼', goal: 'parries', unit: '번', grades: [8, 14, 20], limitMs: 60_000,
    rules: '60초 동안 정밀 패링을 많이 하세요. 칼은 통하지 않습니다.',
    level: 5, weaponRank: 0, foeLevel: 4, open: learned,
    groups: [{ at: 0, foes: [foe('slime-green', -260, -60), foe('slime-blue', 260, -60), foe('slime-green', 0, 190)] },
      { at: 12_000, foes: [foe('waterdrop-mushroom', 0, -210)] }],
  },
  {
    id: 'untouched', title: '스치지 않는 몸', goal: 'survive', unit: '초', grades: [15, 30, 45], limitMs: 60_000,
    rules: '한 대도 맞지 않고 버티세요. 체력이 조금이라도 깎이면 끝납니다.\n칼은 통하지 않고, 떠올리는 적은 점점 늘어납니다.',
    level: 5, weaponRank: 0, foeLevel: 4, open: learned,
    groups: [{ at: 0, foes: [foe('slime-green', -300, 0), foe('slime-blue', 300, 0)] },
      { at: 8_000, foes: [foe('waterdrop-mushroom', 0, -220)] }, { at: 16_000, foes: [foe('slime-green', 0, 220)] },
      { at: 26_000, foes: [foe('waterdrop-mushroom', 330, 120)] }, { at: 36_000, foes: [foe('slime-blue', -330, 120)] }],
  },
  {
    id: 'third-cut', title: '세 번째 베기', goal: 'clear', unit: '초', grades: [60, 45, 30], limitMs: 120_000, finisherOnly: true,
    rules: '연속 베기의 세 번째 일격으로만 슬라임 여덟 마리를 쓰러뜨리세요.\n첫 번째와 두 번째 베기는 통하지 않습니다.',
    level: 5, weaponRank: 0, foeLevel: 1, open: learned,
    groups: [{ at: 0, foes: [foe('slime-green', -240, -50), foe('slime-blue', 240, -50), foe('slime-green', 0, 180)] },
      { foes: [foe('slime-blue', -220, 90), foe('slime-green', 220, 90), foe('slime-blue', 0, -180)] },
      { foes: [foe('slime-green', -200, 0), foe('slime-blue', 200, 0)] }],
  },
  {
    id: 'raid-night', title: '습격의 밤', goal: 'clear', unit: '초', grades: [90, 70, 50], limitMs: 180_000,
    rules: '습격의 밤에 마주한 추적자 무리를 세 번 막아 내세요. 물약은 없습니다.',
    level: 8, weaponRank: 1, foeLevel: 7, open: afterChapterOne,
    groups: [{ at: 0, foes: [tracker(-300, -60), tracker(300, -60), tracker(0, 200)] },
      { foes: [tracker(-320, 60), tracker(320, 60), tracker(-120, -210), tracker(120, -210)] },
      { foes: [tracker(-330, 0), tracker(330, 0), tracker(0, -220), tracker(-150, 200), tracker(150, 200)] }],
  },
  {
    id: 'one-wait', title: '한 번의 기다림', goal: 'charge-parries', unit: '번', grades: [3, 5, 8], limitMs: 60_000,
    rules: '60초 동안 차지 패링으로만 돌진을 끊으세요. 칼과 짧은 막기는 세지 않습니다.',
    level: 18, weaponRank: 1, foeLevel: 16, open: chargeParryLearned,
    groups: [{ at: 0, foes: [foe('iron-scale-lizard', -340, 0)] }, { at: 6_000, foes: [foe('iron-scale-lizard', 340, 0)] }],
  },
];

export function mindTrial(id: string | undefined): MindTrialDef | undefined {
  return MIND_TRIALS.find(t => t.id === id);
}

/** 루안에게 마음속 수련을 배울 수 있는지 (습격의 밤에는 하지 않는다) */
export function mindTrainingOpen(state: QuestState): boolean {
  return learned(state) && chapterPhase(state) !== 'raid';
}

export function openTrials(state: QuestState): MindTrialDef[] {
  return MIND_TRIALS.filter(t => t.open(state));
}

// ---------------------------------------------------------------- 등급과 기록

/** 그 등급을 처음 받았을 때까지의 상금 합계. 등급을 올리면 모자란 만큼만 더 준다. */
export const TRIAL_GOLD: Readonly<Record<Medal, number>> = { none: 0, bronze: 30, silver: 60, gold: 100 };
/** 처음부터 열린 셋을 모두 은패 이상으로 마치면 받는 장신구 */
export const TRAINEE_SASH: GearId = 'trainee-sash';
const SASH_TRIALS: readonly MindTrialId[] = ['catching-blade', 'untouched', 'third-cut'];

/** 이번 판의 점수. 끝까지 하지 못한 clear는 점수가 없다. */
export type TrialScore = number | undefined;

export function trialMedal(id: MindTrialId, score: TrialScore): Medal {
  if (score === undefined) return 'none';
  const { goal, grades } = mindTrial(id)!;
  return MEDALS[grades.filter(need => goal === 'clear' ? score <= need : score >= need).length]!;
}

export function betterScore(id: MindTrialId, a: TrialScore, b: TrialScore): TrialScore {
  if (a === undefined || b === undefined) return a ?? b;
  return mindTrial(id)!.goal === 'clear' ? Math.min(a, b) : Math.max(a, b);
}

export const MIND_TRAINING_SAVE_KEY = 'untitled-rpg.mind-training';
/** 도전마다의 최고 기록. met은 루안에게 배웠는지(쉬는 곳에서도 할 수 있다). */
export interface MindRecords { readonly met: boolean; readonly best: Readonly<Partial<Record<MindTrialId, number>>> }

export function parseMindRecords(raw: string | null | undefined): MindRecords {
  try {
    const data = JSON.parse(raw ?? 'null') as { met?: unknown; best?: Record<string, unknown> } | null;
    const best = Object.fromEntries(MIND_TRIALS.map(t => [t.id, data?.best?.[t.id]] as const)
      .filter(([, score]) => Number.isInteger(score) && (score as number) >= 0)) as MindRecords['best'];
    return { met: data?.met === true, best };
  } catch {
    return { met: false, best: {} };
  }
}

export function serializeMindRecords(records: MindRecords): string {
  return JSON.stringify({ version: 1, ...records });
}

// ---------------------------------------------------------------- 저장 칸

/** 도전하는 동안의 저장: 레벨·능력치·장비를 도전이 정한 대로 두고, 동료·기술·공명·잔광·물약은 두고 간다. */
export function trialSlices(base: SaveSlices, id: MindTrialId): SaveSlices {
  const trial = mindTrial(id)!;
  const {
    [AFTERGLOW_SAVE_KEY]: _afterglow, [COMPANION_SAVE_KEY]: _companion, [SKILL_SAVE_KEY]: _skills, [RESONANCE_SAVE_KEY]: _resonance, ...rest
  } = base;
  const gear = startingGear();
  return {
    ...rest,
    [SAVE_KEY]: serializeSave({ level: trial.level, xp: 0 }),
    [CHARACTER_SAVE_KEY]: serializeCharacter({ alloc: spendPoints(trial.level, zeroStats()), gear: { ...gear, rank: { ...gear.rank, weapon: trial.weaponRank } } }),
    [FLASK_SAVE_KEY]: serializeFlask({ ...parseFlask(base[FLASK_SAVE_KEY] ?? null), left: 0 }),
  };
}

export interface TrialResult {
  readonly slices: SaveSlices;
  readonly medal: Medal;
  readonly isBest: boolean;
  readonly best: TrialScore;
  readonly gold: number;
  /** 이번에 장신구를 받았는지 */
  readonly sash: boolean;
}

const owns = (gear: Gear, id: GearId): boolean => gearCount(gear, id) > 0 || Object.values(gear.equipped).includes(id);

/** 한 판의 결과를 맡긴 저장에 적는다: 최고 기록, 새로 오른 등급의 상금, 장신구 */
export function settleTrial(slices: SaveSlices, id: MindTrialId, score: TrialScore): TrialResult {
  const records = parseMindRecords(slices[MIND_TRAINING_SAVE_KEY]);
  const before = records.best[id], best = betterScore(id, before, score), medal = trialMedal(id, score);
  const next: MindRecords = { met: true, best: best === undefined ? records.best : { ...records.best, [id]: best } };
  const gold = TRIAL_GOLD[trialMedal(id, best)] - TRIAL_GOLD[trialMedal(id, before)];
  const level = parseSave(slices[SAVE_KEY] ?? null)?.level ?? 1;
  const character = parseCharacter(slices[CHARACTER_SAVE_KEY] ?? null, level);
  const sash = !owns(character.gear, TRAINEE_SASH)
    && SASH_TRIALS.every(t => MEDALS.indexOf(trialMedal(t, next.best[t])) >= MEDALS.indexOf('silver'));
  return {
    slices: {
      ...slices,
      [MIND_TRAINING_SAVE_KEY]: serializeMindRecords(next),
      ...(gold > 0 ? { [INVENTORY_SAVE_KEY]: serializeInventory(addGold(parseInventory(slices[INVENTORY_SAVE_KEY] ?? null), gold)) } : {}),
      ...(sash ? { [CHARACTER_SAVE_KEY]: serializeCharacter({ ...character, gear: addGear(character.gear, TRAINEE_SASH) }) } : {}),
    },
    medal, best, gold, sash, isBest: score !== undefined && score !== before && best === score,
  };
}

// ---------------------------------------------------------------- 대사와 창의 글

const ruan = (text: string): DialogueLine => ({ speaker: '루안', portrait: 'ruan', text });

export const MIND_INTRO_LINES: DialogueLine[] = [
  ruan('눈을 감아라. 네가 겨뤄 본 놈을 떠올려. 몸은 여기 있어도, 칼은 거기 있는 거다.'),
  { speaker: '시온', portrait: 'hero-neutral', text: '떠올린 놈한테 맞으면 아파요?' },
  ruan('자존심이 아프지.'),
];

/** 결과 뒤 루안의 말. 1장을 마치기 전에는 무뚝뚝하고, 마친 뒤에는 조금 풀린다. */
export function trialResultLine(medal: Medal, state: QuestState): DialogueLine {
  const warm = afterChapterOne(state);
  switch (medal) {
    case 'none': return ruan('조급했다. 숨부터 고르고 다시.');
    case 'bronze': return ruan('쓰러지진 않았구나. 시작은 됐다.');
    case 'silver': return ruan(warm ? '눈이 칼보다 먼저 움직이는군. 좋다.' : '나쁘지 않다. 다시.');
    case 'gold': return ruan(warm ? '…가르칠 것이 줄었구나. 섭섭하게.' : '…숨이 남았구나. 한 번 더.');
  }
}

export const MIND_PICK = { title: '마음속 수련', hint: '떠올릴 싸움을 고르세요. 레벨과 장비는 도전마다 정해져 있고, 져도 잃는 것이 없습니다.' } as const;

export function trialLabel(trial: MindTrialDef, best: TrialScore): string {
  const medal = trialMedal(trial.id, best);
  return medal === 'none' ? trial.title : `${trial.title} · ${MEDAL_NAME[medal]}`;
}

function gradeLine(trial: MindTrialDef): string {
  const [bronze, silver, gold] = trial.grades, within = trial.goal === 'clear' ? ' 안' : '';
  return `동 ${bronze} · 은 ${silver} · 금 ${gold}${trial.unit}${within}`;
}

const bestText = (trial: MindTrialDef, best: TrialScore): string =>
  best === undefined ? '아직 기록이 없다' : `최고 ${best}${trial.unit} (${MEDAL_NAME[trialMedal(trial.id, best)]})`;

/** 도전 하나를 시작할지 묻는 창 */
export function trialPrompt(trial: MindTrialDef, best: TrialScore): ChoicePrompt {
  return {
    title: trial.title, text: trial.rules, summary: `${gradeLine(trial)}\n${bestText(trial, best)}`,
    hint: `처음 받는 등급마다 상금 ${TRIAL_GOLD.bronze} · ${TRIAL_GOLD.silver} · ${TRIAL_GOLD.gold}골드까지`,
    yes: '눈을 감는다', no: '그만두기',
  };
}

/** 한 판이 끝난 뒤의 창 */
export function trialResultPrompt(trial: MindTrialDef, score: TrialScore, result: TrialResult): ChoicePrompt {
  const got = [result.gold > 0 ? `${result.gold}골드` : '', result.sash ? `장신구 「${GEAR[TRAINEE_SASH].name}」` : ''].filter(Boolean).join(' · ');
  const made = score === undefined ? '끝까지 버티지 못했다' : `이번 ${score}${trial.unit} · ${result.medal === 'none' ? '등급 없음' : `${MEDAL_NAME[result.medal]}패`}`;
  return {
    title: trial.title, text: `${made}${result.isBest ? ' · 새 기록!' : ''}`,
    summary: `${gradeLine(trial)}\n${bestText(trial, result.best)}`,
    hint: got ? `받은 것: ${got}` : '바로 다시 할 수 있습니다.',
    yes: '다시 하기', no: '눈을 뜬다',
  };
}

// ---------------------------------------------------------------- 마음속의 자리 (world/mindRing.ts)

export const MIND_CENTER: Point = { x: 1200, y: 800 };
