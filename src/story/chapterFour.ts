import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, MapEnemySpawn, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { CART_TRACKS, DUEL_ARENA, OVERTURNED_CART } from '../world/frostRidgeRoad.ts';
import type { OpeningStep } from './opening.ts';
import type { DuelOutcome } from '../combat/bramDuel.ts';
import { CAMP_BACK_TRACKS, CAMP_FIRE, DESERTER_HOLLOW, PRACTICE_BARRICADE, ROCKFALL } from '../world/refugeeCamp.ts';

/**
 * 4장 메인 1 「행렬의 뒤」 (docs/story-chapter4.md): 사람 배치, 살펴보는 자리, 단계별 몬스터, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'refugee-column'. 3장 함수들(story/chapterThree.ts)이 4장 맵에서 이 모듈을 부른다
 * (이 모듈은 chapterThree.ts를 불러오지 않는다: 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 *
 * Phaser를 쓰지 않아 tools/chapter-four.test.mjs가 직접 불러 검사한다.
 */

export const REFUGEE_QUEST = 'refugee-column' as const;

/**
 * 「행렬의 뒤」의 단계:
 *  0 바퀴 자국과 흩어진 짐 · 1 수레 둘레의 서리 늑대 셋 · 2 수레 밑의 피오 (뒤집힌 수레)
 *  3 브람 · 4 오해의 결투 · 5 브람 (늙은 용병)
 *  6 서리갈기 곰 (중간 보상) · 7 야영지 모닥불의 브람 (행렬을 막은 짐승)
 *  8 야영지 뒤의 수레 자국 (밤) · 9 탈영병을 둘러싼 늑대 넷 · 10 탈영병 (뒤를 무는 자들, 아침으로)
 *  11 브람 · 12 나무 바리케이드 · 13 무너진 바위 더미 · 14 브람 (길을 내는 법)
 */
export function refugeeStep(state: QuestState): number | undefined {
  const progress = state[REFUGEE_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 4장이 시작됐는지: 3장의 마지막 메인 「시들지 않는 정원」을 마쳤다 */
export function chapterFourStarted(state: QuestState): boolean {
  return state['undying-garden']?.status === 'done';
}

/** 연못골 남동쪽 갈림길에서 서릿재 고갯길로 나갈 수 있는지: 「행렬의 뒤」를 받은 뒤부터 */
export function frostRidgeOpen(state: QuestState): boolean {
  return refugeeStep(state) !== undefined;
}

/** 「행렬의 뒤」를 마쳤는지 */
export function chapterFourMainOneDone(state: QuestState): boolean {
  return state[REFUGEE_QUEST]?.status === 'done';
}

/** 야영지의 밤 (수레 자국을 살피고 탈영병을 만날 때까지): 야영지에 밤 그늘이 진다 */
export function campNight(state: QuestState): boolean {
  const step = refugeeStep(state);
  return step !== undefined && step >= 8 && step <= 10;
}

/**
 * 야영지 동쪽 길의 무너진 바위 더미가 길을 막고 있는지: 밤새 무너진 뒤(단계 11, 아침)부터 치우기 전(단계 13)까지.
 * 야영지에 처음 닿은 저녁(단계 7)과 그날 밤에는 아직 무너지지 않았다.
 */
export function rockfallStands(state: QuestState): boolean {
  const step = refugeeStep(state);
  return step !== undefined && step >= 11 && step <= 13;
}

/** 아침에 무너진 길 앞에서 브람이 차지 패링을 가르친 뒤의 단계 (그 대화를 마치면 이 단계가 된다) */
export const CHARGE_PARRY_STEP = 12;

/**
 * 시온이 차지 패링을 배웠는지: 「행렬의 뒤」에서 브람에게 배운 뒤(단계 12부터, 마친 뒤도)만 쓸 수 있다.
 * 배우기 전에는 막기 버튼을 길게 눌러도 모으지 않는다(짧게 누르는 패링만 된다).
 */
export function chargeParryLearned(state: QuestState): boolean {
  return (refugeeStep(state) ?? -1) >= CHARGE_PARRY_STEP;
}

/** 야영지 모닥불에서 쉬어 갈 수 있는지: 「행렬의 뒤」를 마친 뒤 */
export function campRestOpen(state: QuestState): boolean {
  return chapterFourMainOneDone(state);
}

// ---------------------------------------------------------------- 사람들

export type DeserterId = 'deserter-a' | 'deserter-b' | 'deserter-c';
/** 4장의 사람들 (브람은 계승자 그림이 있어 npcs.ts의 SuccessorNpcId다). 모두 다른 사람의 그림을 빌린다. */
export type ChapterFourNpcId = 'pio' | 'hanna' | 'orsa' | DeserterId;

export const PIO: NpcDef = { id: 'pio', visualSkin: 'finn', name: '피오', role: '행렬의 아이', x: OVERTURNED_CART.x - 200, y: OVERTURNED_CART.y + 40, height: 108, dialogue: 'npc-pio', facing: 'right' };
export const HANNA: NpcDef = { id: 'hanna', visualSkin: 'bell-ringer-mother', name: '한나', role: '피오의 엄마', x: CAMP_FIRE.x - 210, y: CAMP_FIRE.y + 80, height: 140, dialogue: 'npc-hanna', facing: 'right' };
export const ORSA: NpcDef = { id: 'orsa', visualSkin: 'herbalist-elder', name: '오르사', role: '행렬의 명부지기', x: CAMP_FIRE.x - 50, y: CAMP_FIRE.y - 170, height: 128, dialogue: 'npc-orsa', facing: 'down' };
export const BRAM: NpcDef = { id: 'bram', name: '브람', role: '행렬의 늙은 용병', x: CAMP_FIRE.x + 200, y: CAMP_FIRE.y + 70, height: 158, dialogue: 'npc-bram', facing: 'left' };
export const DESERTERS: readonly NpcDef[] = [
  { id: 'deserter-a', visualSkin: 'soldier', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x, y: DESERTER_HOLLOW.y + 50, height: 150, dialogue: 'npc-deserter', facing: 'down' },
  { id: 'deserter-b', visualSkin: 'warehouse-worker-a', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x - 250, y: DESERTER_HOLLOW.y - 20, height: 146, dialogue: 'npc-deserter', facing: 'down-right' },
  { id: 'deserter-c', visualSkin: 'warehouse-worker-b', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x + 250, y: DESERTER_HOLLOW.y + 10, height: 146, dialogue: 'npc-deserter', facing: 'down-left' },
];

/** 고갯길: 수레 곁에 나타난 브람, 오해가 풀린 뒤의 브람·피오·한나 (곰과 싸울 때는 함께 싸우는 손님이다) */
const BRAM_AT_CART: Point = { x: OVERTURNED_CART.x + 280, y: OVERTURNED_CART.y + 90 };
const BRAM_AFTER_DUEL: Point = { x: OVERTURNED_CART.x + 220, y: OVERTURNED_CART.y + 200 };
const PIO_AFTER_DUEL: Point = { x: OVERTURNED_CART.x - 180, y: OVERTURNED_CART.y + 150 };
const HANNA_AFTER_DUEL: Point = { x: OVERTURNED_CART.x - 330, y: OVERTURNED_CART.y + 120 };
/** 야영지: 모닥불 곁 피오, 탈영병 곁의 브람, 바리케이드 앞의 브람과 구경하는 피오 */
const PIO_AT_FIRE: Point = { x: CAMP_FIRE.x, y: CAMP_FIRE.y + 270 };
const BRAM_AT_HOLLOW: Point = { x: DESERTER_HOLLOW.x - 260, y: DESERTER_HOLLOW.y + 180 };
const BRAM_AT_BARRICADE: Point = { x: PRACTICE_BARRICADE.x - 230, y: PRACTICE_BARRICADE.y + 60 };
const PIO_WATCHING: Point = { x: PRACTICE_BARRICADE.x - 280, y: PRACTICE_BARRICADE.y + 330 };

/** 늑대를 쫓아낸 뒤 말을 건 피오가 고개 쪽(행렬)으로 달아나는 길 (단계 2 → 3) */
export const PIO_RUN_PATH: readonly Point[] = [
  { x: OVERTURNED_CART.x + 200, y: OVERTURNED_CART.y + 260 }, { x: 2400, y: 1250 }, { x: 3300, y: 1960 },
];

/** 4장 사람들의 그림을 미리 불러 둘 때 쓰는 목록 */
export const CHAPTER_FOUR_CAST: readonly NpcDef[] = [PIO, HANNA, ORSA, BRAM, ...DESERTERS];

const at = (def: NpcDef, p: Point, facing?: NpcDef['facing']): NpcDef => ({ ...def, x: p.x, y: p.y, ...(facing ? { facing } : {}) });

function ridgeNpcs(step: number): NpcDef[] {
  // 수레 밑에 웅크린 피오: 늑대를 쫓아내고 말을 걸면 고개 쪽(행렬)으로 달아난다.
  if (step <= 2) return [{ ...PIO }];
  if (step === 3) return [at(BRAM, BRAM_AT_CART, 'left')];
  // 단계 4는 브람과 맞서는 싸움이다(사람이 아니라 적으로 선다).
  if (step === 4) return [];
  if (step === 5) return [at(BRAM, BRAM_AFTER_DUEL, 'left'), at(PIO, PIO_AFTER_DUEL, 'right'), at(HANNA, HANNA_AFTER_DUEL, 'right')];
  // 단계 6~7: 브람은 서 있는 사람이 아니라 함께 싸우는 손님이다(bramFightsAlong). 야영지에 닿으면 다시 사람으로 선다.
  return [];
}

/**
 * 브람이 손님 동료로 함께 싸우는지 (entities/companion.ts COMPANIONS.bram): 고갯길에서 오해가 풀린 뒤 브람과 이야기를 마치면
 * (단계 6) 곰과 싸우고, 곰을 쓰러뜨린 뒤(단계 7) 야영지까지 함께 간다. 야영지에서는 모닥불 곁의 사람이다.
 */
export function bramFightsAlong(state: QuestState, map: MapId): boolean {
  const step = refugeeStep(state);
  return map === 'frost-ridge-road' && (step === 6 || step === 7);
}

/** 고갯길에서 곰과 싸우는 차례인지 (encounters/FrostMane.ts) */
export function frostManeActive(state: QuestState, map: MapId): boolean {
  return map === 'frost-ridge-road' && refugeeStep(state) === 6;
}

function campNpcs(step: number): NpcDef[] {
  // 행렬은 곰을 쓰러뜨린 뒤 야영지에 닿는다.
  if (step < 7) return [];
  const people = [{ ...HANNA }, { ...ORSA }];
  // 밤(단계 8~10)에는 피오가 수레 안에서 잠들어 있다(한나: "피오는 겨우 잠들었어요").
  if (step === 10) return [...people, at(BRAM, BRAM_AT_HOLLOW, 'up-right'), ...DESERTERS.map(d => ({ ...d }))];
  if (step === 8 || step === 9) return [...people, { ...BRAM }];
  if (step >= 11 && step <= 14) return [...people, at(PIO, PIO_WATCHING, 'up-right'), at(BRAM, BRAM_AT_BARRICADE, 'right')];
  return [...people, at(PIO, PIO_AT_FIRE, 'up'), { ...BRAM }];
}

/** 4장 맵이면 그 맵의 사람들, 아니면 undefined (3장 배치를 그대로 쓴다) */
export function chapterFourNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  if (map !== 'frost-ridge-road' && map !== 'refugee-camp') return undefined;
  const step = refugeeStep(state);
  if (step === undefined) return [];
  return map === 'frost-ridge-road' ? ridgeNpcs(step) : campNpcs(step);
}

// ---------------------------------------------------------------- 오해의 결투 (단계 4)

/** 결투에서 브람이 일어서는 자리: 수레 곁에 서 있던 자리에서 결계 안쪽으로 조금 (그 자리가 물러날 집) */
export const BRAM_DUEL_RISE: Point = { x: DUEL_ARENA.x + 220, y: DUEL_ARENA.y - 210 };
export const BRAM_DUEL_LEVEL = 20;

/** 결투가 끝난 뒤 피오와 한나가 달려 들어오는 곳 (고개 위 동쪽, 행렬 쪽) */
const PIO_RUN_IN: Point = { x: DUEL_ARENA.x + DUEL_ARENA.rx + 260, y: DUEL_ARENA.y + 40 };
const HANNA_RUN_IN: Point = { x: PIO_RUN_IN.x + 140, y: PIO_RUN_IN.y + 60 };

/** 결투 연출이 끝나면(건너뛰어도) 사람들이 서 있을 자리 */
export function bramDuelRestSpots(rematch: boolean): ReadonlyArray<{ id: 'bram' | 'pio' | 'hanna'; at: Point }> {
  if (rematch) return [{ id: 'bram', at: { x: BRAM.x, y: BRAM.y } }];
  return [{ id: 'bram', at: { ...BRAM_AFTER_DUEL } }, { id: 'pio', at: { ...PIO_AFTER_DUEL } }, { id: 'hanna', at: { ...HANNA_AFTER_DUEL } }];
}

/**
 * 결투가 끝난 뒤의 짧은 연출. 첫 싸움(고갯길)은 피오가 한나를 끌고 달려 들어와 끼어든다.
 * 야영지 재대결은 브람과 둘이서 말을 나누고 브람이 모닥불로 돌아간다.
 * 이기면 녹슨 용병단 표식을 건넨다(표식을 이미 받았으면 그 말은 빠진다). bramAt·heroAt은 싸움이 끝난 자리.
 */
export function bramDuelEndSteps(outcome: DuelOutcome, rematch: boolean, crest: boolean, bramAt: Point, heroAt: Point): OpeningStep[] {
  const between = { x: (bramAt.x + heroAt.x) / 2, y: (bramAt.y + heroAt.y) / 2 + 40 };
  const steps: OpeningStep[] = [
    { type: 'place', id: 'bram', at: bramAt },
    { type: 'face', id: 'bram' },
  ];
  // 대본 실행기는 검은 막으로 시작해 첫 자막이 걷어 낸다(사람을 옮기는 것도 그 뒤에 가려진다).
  if (!rematch) steps.push({ type: 'place', id: 'pio', at: PIO_RUN_IN }, { type: 'place', id: 'hanna', at: HANNA_RUN_IN });
  steps.push({ type: 'caption', text: rematch ? '칼끝이 멈췄다' : '칼끝이 멈췄다\n고개 위에서 누군가 달려온다', ms: 1300 });
  if (!rematch) {
    steps.push(
      { type: 'say', lines: [scene('서릿재 고갯길', '칼이 다시 맞부딪히려는 순간, 고개 위에서 아이 목소리가 날아들었다.')] },
      // 대사가 떠 있는 동안에는 시계가 멈추므로 둘 다 먼저 달려 들어온다.
      { type: 'npc', id: 'pio', path: [between], speed: 1.7 },
      { type: 'npc', id: 'hanna', path: [{ x: between.x + 130, y: between.y + 20 }], speed: 1.7, wait: true },
      { type: 'face', id: 'pio', to: 'bram' },
      { type: 'say', lines: [
        pio('아니에요! 그 형이 늑대를 쫓아 줬어요!'),
        pio('바퀴가 빠져서 우리 수레만 뒤처졌어요. 엄마가 사람 부르러 간 사이에 수레가 넘어가고, 늑대가 왔어요.'),
        hanna('피오! …브람 씨, 이 아이 말이 맞아요. 이분이 피오를 구했대요.'),
      ] },
      { type: 'face', id: 'hanna', to: 'bram' },
    );
  }
  if (outcome === 'won') {
    steps.push({ type: 'say', lines: rematch
      ? [bram('…제법이군. 이번엔 핑계 댈 것도 없다.')]
      : [bram('…제법이군. 약탈자 칼은 아니었어.'), bram('요즘 행렬 뒤를 무는 놈들이 있어서 말이다. 먼저 칼을 뽑은 건 내 잘못이다.')] });
    if (crest) {
      steps.push({ type: 'emote', who: 'bram', text: '…' }, { type: 'say', lines: [
        bram('받아라. 옛날 용병단 표식이다. 나한텐 이제 무거운 물건이라.'),
        hero('(녹이 슬어 문양이 반쯤 지워진 표식이다.)'),
      ] });
    }
  } else {
    steps.push({ type: 'say', lines: rematch
      ? [bram('아직 멀었다. …그래도 고갯길에서보단 낫군.'), bram('다음에 또 와라. 칼은 언제든 받아 주마.')]
      : [bram('…내가 잘못 봤다. 요즘 뒤를 무는 놈들이 있어서.'), bram('칼을 거둬라. 아이를 구해 준 사람한테 겨눌 칼은 없다.')] });
  }
  if (!rematch) steps.push({ type: 'say', lines: [bram('그 칼, 어디서 본 버릇인데.')] });
  if (rematch) steps.push({ type: 'npc', id: 'bram', path: [{ x: BRAM.x, y: BRAM.y }] });
  else {
    steps.push(
      { type: 'npc', id: 'bram', path: [{ ...BRAM_AFTER_DUEL }] },
      { type: 'npc', id: 'pio', path: [{ ...PIO_AFTER_DUEL }] },
      { type: 'npc', id: 'hanna', path: [{ ...HANNA_AFTER_DUEL }], wait: true },
    );
  }
  return steps;
}

// ---------------------------------------------------------------- 몬스터

/** 뒤집힌 수레를 둘러싼 서리 늑대 셋 (단계 1 동안) */
export const CART_WOLVES: readonly Point[] = [
  { x: OVERTURNED_CART.x - 300, y: OVERTURNED_CART.y + 240 },
  { x: OVERTURNED_CART.x + 320, y: OVERTURNED_CART.y + 220 },
  { x: OVERTURNED_CART.x + 20, y: OVERTURNED_CART.y + 430 },
];
/** 바위 틈에 숨은 탈영병들을 둘러싼 서리 늑대 넷 (단계 9 동안) */
export const HOLLOW_WOLVES: readonly Point[] = [
  { x: DESERTER_HOLLOW.x - 250, y: DESERTER_HOLLOW.y + 230 },
  { x: DESERTER_HOLLOW.x + 200, y: DESERTER_HOLLOW.y + 350 },
  { x: DESERTER_HOLLOW.x - 50, y: DESERTER_HOLLOW.y + 430 },
  { x: DESERTER_HOLLOW.x - 450, y: DESERTER_HOLLOW.y + 90 },
];
export const CART_WOLF_LEVEL = 18;
export const HOLLOW_WOLF_LEVEL = 19;

/** 단계 몬스터. id로 같은 맵에서 한 번만 둔다(쓰러뜨린 뒤 같은 방문 중에는 다시 나오지 않는다). */
export type ChapterFourSpawn = MapEnemySpawn & { level: number; id: string };

/** 퀘스트 단계에 따라 맵에 더 나오는 몬스터와 그 레벨 */
export function chapterFourSpawns(state: QuestState, map: MapId): ChapterFourSpawn[] {
  const step = refugeeStep(state);
  if (map === 'frost-ridge-road' && step === 1) {
    return CART_WOLVES.map((p, i) => ({ key: 'frost-wolf', ...p, level: CART_WOLF_LEVEL, id: `cart-wolf-${i}` }));
  }
  if (map === 'refugee-camp' && step === 9) {
    return HOLLOW_WOLVES.map((p, i) => ({ key: 'frost-wolf', ...p, level: HOLLOW_WOLF_LEVEL, id: `hollow-wolf-${i}` }));
  }
  return [];
}

/**
 * 이 처치를 퀘스트에 셀지. 수레 둘레(단계 1)와 바위 틈 둘레(단계 9)의 늑대는 단계 몬스터만 센다:
 * 고갯길에 원래 사는 늑대를 잡아 단계가 넘어가면, 피오가 아직 늑대에게 몰린 채 말을 하게 된다.
 */
export function chapterFourKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean): boolean {
  if (storyFoe || kind !== 'frost-wolf') return true;
  const step = refugeeStep(state);
  return !((map === 'frost-ridge-road' && step === 1) || (map === 'refugee-camp' && step === 9));
}

/** 이 맵에서 나올 수 있는 4장 단계 몬스터 전부 (미리 불러 둔다) */
export function chapterFourSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map === 'frost-ridge-road') return [{ key: 'frost-wolf', ...CART_WOLVES[0]! }];
  if (map === 'refugee-camp') return [{ key: 'frost-wolf', ...HOLLOW_WOLVES[0]! }];
  return [];
}

// ---------------------------------------------------------------- 살펴보는 자리

export type ChapterFourSpot = 'cart-tracks' | 'camp-back-tracks' | 'practice-barricade' | 'camp-rockfall';

const SPOTS: ReadonlyArray<{ step: number; map: MapId; at: Interactable }> = [
  { step: 0, map: 'frost-ridge-road', at: { id: 'story-cart-tracks', ...CART_TRACKS, radius: 120, markerHeight: 100 } },
  { step: 8, map: 'refugee-camp', at: { id: 'story-camp-back-tracks', ...CAMP_BACK_TRACKS, radius: 120, markerHeight: 100 } },
  { step: 12, map: 'refugee-camp', at: { id: 'story-practice-barricade', x: PRACTICE_BARRICADE.x, y: PRACTICE_BARRICADE.y + 70, radius: 120, markerHeight: 150 } },
  { step: 13, map: 'refugee-camp', at: { id: 'story-camp-rockfall', x: ROCKFALL.x - 290, y: ROCKFALL.y + 40, radius: 130, markerHeight: 220 } },
];

/** 살펴보는 자리 위에 띄우는 이름 (장면의 spotLabels) */
export const CHAPTER_FOUR_SPOT_LABELS: Record<string, string> = {
  'story-cart-tracks': '◆ 겹친 바퀴 자국',
  'story-camp-back-tracks': '◆ 야영지 뒤의 수레 자국',
  'story-practice-barricade': '◆ 나무 바리케이드',
  'story-camp-rockfall': '◆ 무너진 바위 더미',
};

/** 지금 단계에서 살펴볼 자리 */
export function chapterFourSpots(state: QuestState, map: MapId): Interactable[] {
  const progress = state[REFUGEE_QUEST];
  if (progress?.status !== 'active') return [];
  return SPOTS.filter(s => s.map === map && s.step === (progress.step ?? 0)).map(s => ({ ...s.at }));
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const bram = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });
const pio = (text: string): DialogueLine => ({ speaker: '피오', text });
const hanna = (text: string): DialogueLine => ({ speaker: '한나', text });
const orsa = (text: string): DialogueLine => ({ speaker: '오르사', text });
const deserter = (text: string): DialogueLine => ({ speaker: '굶주린 탈영병', text });

export const CHAPTER_FOUR_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-cart-tracks': [
    scene('서릿재 고갯길', '언 흙길에 바퀴 자국이 여러 겹 겹쳐 있다. 짐 보따리 몇 개와 깨진 항아리가 길가에 흩어져 있다.'),
    hero('(수레가 여럿 지나갔어. 이렇게 많이… 마을 하나가 통째로 움직인 것 같아.)'),
    hero('(버들목 역참에서 들은 소문. 남쪽에서 피난민 행렬이 올라온다고 했지.)'),
    scene('서릿재 고갯길', '고개 위쪽에서 늑대 우는 소리와, 아이의 비명이 짧게 들렸다.'),
  ],
  'story-camp-back-tracks': [
    scene('야영지 뒤', '모닥불이 잦아든 밤. 야영지 뒤 눈밭에 행렬의 것이 아닌 좁은 수레 자국이 나 있다.'),
    hero('(바퀴가 하나뿐이야. 손수레다. 행렬 뒤를 따라오고 있었어.)'),
    scene('야영지 뒤', '자국은 북쪽 바위 틈으로 이어진다. 그쪽에서 늑대 울음과 사람의 다급한 목소리가 섞여 들린다.'),
    hero('(약탈자…? 그래도 사람 목소리야.)'),
  ],
  'story-practice-barricade': [
    scene('나무 바리케이드', '어젯밤 늑대를 막으려고 통나무를 엮어 세운 바리케이드다. 굵은 밧줄로 단단히 묶여 있다.'),
    bram('이걸 풀어 지렛대로 쓴다. 팔로 치지 마라. 발에서 올려. 허리를 돌려서 칼끝에 몸무게를 다 실어.'),
    scene('나무 바리케이드', '시온은 숨을 고르고, 발끝에서 올린 힘을 칼끝으로 내리꽂았다.'),
    scene('나무 바리케이드', '묶은 밧줄이 한 번에 끊기고, 통나무가 굴러떨어졌다. 피오가 손뼉을 친다.'),
    bram('그거다. 몸 전체로 치는 칼이다. 통나무는 사내들이 메고 간다.'),
  ],
  'story-camp-rockfall': [
    scene('무너진 바위 더미', '행렬이 지나갈 동쪽 길을 바위와 쓰러진 나무가 막고 있다. 행렬의 사내들이 통나무 지렛대를 바위 밑에 끼운다.'),
    bram('큰 바위는 사람 힘으로 굴린다. 저 아래 금 간 받침돌이 더미를 다 물고 있어. 그것만 깨라.'),
    hero('(발에서 올려서… 허리를 돌려서… 칼끝에 몸무게를 다.)'),
    scene('무너진 바위 더미', '받침돌이 갈라지자, 브람의 구령에 맞춰 사내들이 지렛대를 눌렀다. 바위가 하나씩 길가로 굴러 내려갔다.'),
    scene('무너진 바위 더미', '수레 하나가 지나갈 만한 틈이 열렸다. 브람은 고개를 끄덕이고, 다음 수레를 불렀다.'),
  ],
};

// ---------------------------------------------------------------- 평소 대사

/** 퀘스트와 상관없이 말을 걸었을 때 (4장 사람만) */
export function chapterFourDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = refugeeStep(state);
  if (step === undefined) return undefined;
  const done = step === Infinity;
  switch (npc) {
    case 'pio':
      if (step <= 2) return [pio('오지 마… 오지 마!')];
      if (step >= 11 && !done) return [pio('형, 아저씨들이 바위를 굴린대! 나도 밀어 봐도 돼?')];
      return [pio(done ? '형 칼, 나도 언젠가 그렇게 휘두를 거야. …근데 막대기로는 안 되겠지?' : '형이 늑대를 쫓아 줬어. 엄마한테도 말했어.')];
    case 'hanna':
      if (done) return [hanna('모닥불은 밤새 꺼지지 않게 할게요. 쉬어 가요. 먹을 건 우리가 챙길게.')];
      return [hanna(step >= 8 && step <= 10 ? '피오는 겨우 잠들었어요. 밤에는 늑대 우는 소리에 자꾸 깨요.' : '피오를 구해 줘서 고마워요. 고맙다는 말은… 이따 따뜻한 죽으로 할게요.')];
    case 'orsa':
      if (step >= 8 && step <= 10) return [orsa('명부에 오늘 이름은 줄지 않았다오. 다행이지.')];
      return [orsa(done ? '길이 열렸으니 내일은 수레 서른이 다 지나갈 게요. 이름 하나 빠뜨리지 않고.' : '행렬의 명부를 맡은 오르사라오. 여기 적힌 이름은 다 살아서 북쪽에 닿아야 해.')];
    case 'deserter-a': case 'deserter-b': case 'deserter-c':
      // 단계 10에만 서 있다(빵은 첫째 사내와 이야기할 때 받고, 그 뒤로는 떠난다).
      return [deserter('가까이 오지 마… 우린 늑대한테 몰렸을 뿐이야.')];
    case 'bram':
      if (step === 3) return [bram('말은 칼 내려놓고 해.')];
      if (step === 10) return [bram('겁먹은 놈들이다. 칼 내려라.')];
      if (step >= 11 && !done) return [bram('용병은 길이 막히면 돌아가지 않는다. 길을 낸다.')];
      if (done) return [bram('앞은 내가 본다. 뒤는 너한테 맡기마.')];
      if (step >= 7) return [bram('앞은 내가 본다. 행렬의 뒤를 부탁한다.')];
      return [bram('행렬은 고개 위에 있다. 사람들이 기다려.')];
    default: return undefined;
  }
}
