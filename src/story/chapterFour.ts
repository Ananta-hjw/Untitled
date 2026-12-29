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
import { APOTHECARY_ID, APOTHECARY_KEEPER_SPOT, CART_ARRIVALS, CART_SPOTS, RAZEN_MAP_TABLE, RAZEN_SPOT, STATION_YARD, TAVERN_KEEPER_SPOT } from '../world/jaeneomiStation.ts';
import { MESSAGE_BOX, POST_BREACH, POST_COURT, POST_GATE } from '../world/messengerPost.ts';
import type { ChapterFiveNpcId } from './chapterFive.ts';
import {
  FROST_CART_INSPECTIONS, FROST_CART_SPOT_LABELS, bramWalksAlong, columnLeftStation, frostCartDialogue, frostCartKillCounts,
  frostCartPlaces, frostCartSpawns, frostCartSpawnsAnyStep, frostCartSpots, type FrostCartPerson,
} from './frostCart.ts';
import {
  CHAPTER_FOUR_SIDE_INSPECTIONS, CHAPTER_FOUR_SIDE_SPOT_LABELS, chapterFourSideDialogue, chapterFourSideKillCounts,
  chapterFourSideSpawns, chapterFourSideSpawnsAnyStep, chapterFourSideSpots,
} from './chapterFourSides.ts';
import { chapterFourteenStarted, razenAtGraben } from './chapterFourteenSteps.ts';
import {
  CHAPTER_FIVE_INSPECTIONS, CHAPTER_FIVE_SPOT_LABELS, chapterFiveDialogue, chapterFiveKillCounts, chapterFiveNpcs,
  chapterFiveSpawns, chapterFiveSpawnsAnyStep, chapterFiveSpots,
} from './chapterFive.ts';

/**
 * 4장 메인 1 「행렬의 뒤」와 메인 2 「역참의 정보상」 (docs/story-chapter4.md): 사람 배치, 살펴보는 자리, 단계별 몬스터, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'refugee-column', 'station-informant'. 3장 함수들(story/chapterThree.ts)이 4장 맵에서 이 모듈을 부른다
 * (이 모듈은 chapterThree.ts를 실행 코드로 불러오지 않는다(타입만): 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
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

/** 서릿재 고갯길에서 피난민 야영지로 넘어갈 수 있는지 (서리갈기 곰을 쓰러뜨린 뒤) */
export function campOpen(state: QuestState): boolean {
  return (refugeeStep(state) ?? -1) >= 7;
}

/** 고갯길의 식량 수레가 아직 길 위에 서 있는지 (곰을 물리치고 야영지에 닿기 전) */
export function foodCartStands(state: QuestState): boolean {
  const step = refugeeStep(state);
  return step !== undefined && step <= 7;
}

/** 야영지에 행렬이 머물고 있는지 (수레 셋과 모닥불이 켜져 있다: 야영지 도착 뒤 ~ 역참으로 떠나기 전) */
export function campOccupied(state: QuestState): boolean {
  return campOpen(state) && !columnAtStation(state);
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
/** 4장의 사람들 (브람은 계승자 그림이 있어 npcs.ts의 SuccessorNpcId다). 각자의 SD 원화를 쓴다. */
export type ChapterFourNpcId = 'pio' | 'hanna' | 'orsa' | DeserterId | 'gord' | 'toma' | 'tavern-keeper' | 'magda' | ChapterFiveNpcId;

export const PIO: NpcDef = { id: 'pio', name: '피오', role: '행렬의 아이', x: OVERTURNED_CART.x - 200, y: OVERTURNED_CART.y + 40, height: 108, dialogue: 'npc-pio', facing: 'right' };
export const HANNA: NpcDef = { id: 'hanna', name: '한나', role: '피오의 엄마', x: CAMP_FIRE.x - 210, y: CAMP_FIRE.y + 80, height: 140, dialogue: 'npc-hanna', facing: 'right' };
export const ORSA: NpcDef = { id: 'orsa', name: '오르사', role: '행렬의 명부지기', x: CAMP_FIRE.x - 50, y: CAMP_FIRE.y - 170, height: 128, dialogue: 'npc-orsa', facing: 'down' };
export const BRAM: NpcDef = { id: 'bram', name: '브람', role: '행렬의 늙은 용병', x: CAMP_FIRE.x + 200, y: CAMP_FIRE.y + 70, height: 158, dialogue: 'npc-bram', facing: 'left' };
export const DESERTERS: readonly NpcDef[] = [
  { id: 'deserter-a', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x, y: DESERTER_HOLLOW.y + 50, height: 150, dialogue: 'npc-deserter', facing: 'down' },
  { id: 'deserter-b', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x - 250, y: DESERTER_HOLLOW.y - 20, height: 146, dialogue: 'npc-deserter', facing: 'down-right' },
  { id: 'deserter-c', name: '굶주린 탈영병', role: '행렬 뒤를 문 약탈자', x: DESERTER_HOLLOW.x + 250, y: DESERTER_HOLLOW.y + 10, height: 146, dialogue: 'npc-deserter', facing: 'down-left' },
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

/** 메인 2 「역참의 정보상」의 사람들: 역참지기 고드, 행렬의 토마, 주막 주인, 정보상 라젠(계승자 그림이 있다) */
export const GORD: NpcDef = { id: 'gord', name: '고드', role: '재너미 역참지기', x: STATION_YARD.x, y: STATION_YARD.y, height: 150, dialogue: 'npc-gord', facing: 'down' };
export const TOMA: NpcDef = { id: 'toma', name: '토마', role: '행렬의 수레꾼', x: 0, y: 0, height: 146, dialogue: 'npc-toma', facing: 'right' };
export const TAVERN_KEEPER: NpcDef = { id: 'tavern-keeper', name: '주막 주인', role: '재너미 주막', x: TAVERN_KEEPER_SPOT.x, y: TAVERN_KEEPER_SPOT.y, height: 146, talkOffset: 103, dialogue: 'npc-tavern-keeper', facing: 'down' };
/**
 * 약방 의원 마그다: 눈보라 고개로 나가는 길목에서 약방을 지킨다. 4장의 치료소(로웬 치유소의 에일라와 같은 치료).
 * 싸우지 않는다. 전용 그림이 아직 없어 나루 약초 가게 할머니의 걷기 그림을 빌리고, 초상화는 없다.
 */
export const MAGDA: NpcDef = { id: 'magda', name: '마그다', role: '재너미 약방', x: APOTHECARY_KEEPER_SPOT.x, y: APOTHECARY_KEEPER_SPOT.y, height: 126, talkOffset: 105, dialogue: 'npc-magda', facing: 'down' };
export const RAZEN: NpcDef = { id: 'razen', name: '라젠', role: '정보상', x: RAZEN_SPOT.x, y: RAZEN_SPOT.y, height: 152, dialogue: 'npc-razen', facing: 'down-right' };

/** 4장 사람들의 그림을 미리 불러 둘 때 쓰는 목록 */
export const CHAPTER_FOUR_CAST: readonly NpcDef[] = [PIO, HANNA, ORSA, BRAM, ...DESERTERS, GORD, TOMA, TAVERN_KEEPER, MAGDA, RAZEN];

const at = (def: NpcDef, p: Point, facing?: NpcDef['facing']): NpcDef => ({ ...def, x: p.x, y: p.y, ...(facing ? { facing } : {}) });

/** 「서리 수레」에 서는 사람들의 정의 */
const FROST_CART_DEFS: Record<FrostCartPerson, NpcDef> = { bram: BRAM, pio: PIO, hanna: HANNA, orsa: ORSA, toma: TOMA };

function ridgeNpcs(step: number): NpcDef[] {
  // 수레 밑에 웅크린 피오: 늑대를 쫓아내고 말을 걸면 고개 쪽(행렬)으로 달아난다.
  if (step <= 2) return [{ ...PIO, storyAction: step < 2 ? 'pio-shelter' : 'pio-wary' }];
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
  // 메인 3 「서리 수레」: 눈보라 고개의 눈사태 길부터 여울의 두더지까지 함께 걷는다(story/frostCart.ts).
  return (map === 'frost-ridge-road' && (step === 6 || step === 7)) || bramWalksAlong(state, map);
}

/** 고갯길에서 곰과 싸우는 차례인지 (encounters/FrostMane.ts) */
export function frostManeActive(state: QuestState, map: MapId): boolean {
  return map === 'frost-ridge-road' && refugeeStep(state) === 6;
}

function campNpcs(step: number, state: QuestState): NpcDef[] {
  // 행렬은 곰을 쓰러뜨린 뒤 야영지에 닿고, 「역참의 정보상」의 첫 대화(브람) 뒤 재너미 역참으로 떠난다.
  if (step < 7 || columnAtStation(state)) return [];
  const hiding = step === 9;
  const people = [
    { ...HANNA, storyAction: hiding ? 'hanna-shelter' : undefined },
    { ...ORSA, storyAction: hiding ? 'orsa-shelter' : undefined },
  ];
  // 밤(단계 8~10)에는 피오가 수레 안에서 잠들어 있다(한나: "피오는 겨우 잠들었어요").
  if (step === 10) return [...people, at(BRAM, BRAM_AT_HOLLOW, 'up-right'), ...DESERTERS.map(d => ({ ...d }))];
  if (step === 8 || step === 9) return [...people, { ...BRAM }];
  if (step >= 11 && step <= 14) return [...people, at(PIO, PIO_WATCHING, 'up-right'), at(BRAM, BRAM_AT_BARRICADE, 'right')];
  return [...people, at(PIO, PIO_AT_FIRE, 'up'), { ...BRAM }];
}

/** 4장 맵이면 그 맵의 사람들, 아니면 undefined (3장 배치를 그대로 쓴다) */
export function chapterFourNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  if (STATION_MAPS.has(map)) return stationNpcs(state, map);
  // 5장 (story/chapterFive.ts)
  const five = chapterFiveNpcs(state, map);
  if (five) return five;
  // 메인 3 「서리 수레」의 눈보라 고개와 하얀 샘 갈림길: 자리는 story/frostCart.ts가 정한다.
  const frost = frostCartPlaces(state, map);
  if (frost) return frost.map(p => at(FROST_CART_DEFS[p.id], p.at, p.facing));
  if (map !== 'frost-ridge-road' && map !== 'refugee-camp') return undefined;
  const step = refugeeStep(state);
  if (step === undefined) return [];
  return map === 'frost-ridge-road' ? ridgeNpcs(step) : campNpcs(step, state);
}

// ---------------------------------------------------------------- 오해의 결투 (단계 4)

/** 결투에서 브람이 일어서는 자리: 수레 곁에 서 있던 자리에서 결계 안쪽으로 조금 (그 자리가 물러날 집) */
export const BRAM_DUEL_RISE: Point = { x: DUEL_ARENA.x + 220, y: DUEL_ARENA.y - 210 };
export const BRAM_DUEL_LEVEL = 20;

/** 결투가 끝난 뒤 피오와 한나가 달려 들어오는 곳 (고개 위 동쪽, 행렬 쪽) */
const PIO_RUN_IN: Point = { x: DUEL_ARENA.x + DUEL_ARENA.rx + 260, y: DUEL_ARENA.y + 40 };
const HANNA_RUN_IN: Point = { x: PIO_RUN_IN.x + 140, y: PIO_RUN_IN.y + 60 };

/** 결투 연출이 끝나면(건너뛰어도) 사람들이 서 있을 자리 */
export function bramDuelRestSpots(rematch: boolean, home: Point = BRAM): ReadonlyArray<{ id: 'bram' | 'pio' | 'hanna'; at: Point }> {
  if (rematch) return [{ id: 'bram', at: { x: home.x, y: home.y } }];
  return [{ id: 'bram', at: { ...BRAM_AFTER_DUEL } }, { id: 'pio', at: { ...PIO_AFTER_DUEL } }, { id: 'hanna', at: { ...HANNA_AFTER_DUEL } }];
}

/** 첫 결투 끝에 브람이 공명을 오래 붙드는 법을 일러 주는 말. 수치 성장은 quests.ts의 BRAM_DUEL_RESONANCE. */
export function bramResonanceLesson(outcome: DuelOutcome): DialogueLine[] {
  const won = outcome === 'won';
  return [
    bram(won
      ? '막는 손이 빛나더군. 받아 낸 힘을 몸에 붙들어 두는 버릇, 그거 아무나 하는 게 아니다.'
      : '막는 손이 빛나더군. 지고도 끝까지 서 있던 건 그 덕이다.'),
    bram(won
      ? '그런데 너무 빨리 놓아. 붙든 힘은 숨 한 번 쉴 동안이 아니라, 싸움 한 판을 버티는 데 써야지.'
      : '다만 붙든 힘을 너무 빨리 흘려보내. 맞을 걸 알면 몸을 굳히지 말고, 숨으로 받아 넘겨라.'),
    bram(won
      ? '들이쉴 때 받고, 내쉴 때 버텨라. 그러면 오래 간다. …용병단에서 제일 먼저 배우는 거다.'
      : '들이쉴 때 받고, 내쉴 때 버텨라. 그러면 오래 간다. …다음엔 그걸로 나한테 와 봐라.'),
    hero('(가슴 안쪽에 고였던 울림이 조금 더 길게 남는다.)'),
  ];
}

/**
 * 결투가 끝난 뒤의 짧은 연출. 첫 싸움(고갯길)은 피오가 한나를 끌고 달려 들어와 끼어든다.
 * 재대결(야영지나 재너미 역참)은 브람과 둘이서 말을 나누고 브람이 제자리(home)로 돌아간다.
 * 이기면 녹슨 용병단 표식을 건넨다(표식을 이미 받았으면 그 말은 빠진다). bramAt·heroAt은 싸움이 끝난 자리.
 */
export function bramDuelEndSteps(outcome: DuelOutcome, rematch: boolean, crest: boolean, bramAt: Point, heroAt: Point, home: Point = BRAM): OpeningStep[] {
  const between = { x: (bramAt.x + heroAt.x) / 2, y: (bramAt.y + heroAt.y) / 2 + 40 };
  const steps: OpeningStep[] = [
    { type: 'place', id: 'bram', at: bramAt },
    { type: 'face', id: 'bram' },
  ];
  // 대본 실행기는 검은 막으로 시작해 첫 자막이 걷어 낸다(사람을 옮기는 것도 그 뒤에 가려진다).
  if (!rematch) steps.push({ type: 'place', id: 'pio', at: PIO_RUN_IN }, { type: 'place', id: 'hanna', at: HANNA_RUN_IN });
  steps.push({ type: 'caption', text: rematch ? '칼끝이 멈췄다' : '칼끝이 멈췄다\n고개 위에서 누군가 달려온다', ms: 1300 }, { type: 'wait', ms: 650 });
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
      : [bram('…내가 잘못 봤다. 요즘 뒤를 무는 놈들이 있어서.'), bram('칼 넣어라. …애를 구해 준 사람한테 내가 무슨 짓을.')] });
  }
  if (!rematch) {
    // 첫 결투에서만 공명을 길게 붙드는 법을 일러 준다(이 단계가 끝나면 공명 강화 카드가 뜬다).
    steps.push({ type: 'say', lines: [bram('그 칼, 어디서 본 버릇인데.'), ...bramResonanceLesson(outcome)] });
  }
  if (rematch) steps.push({ type: 'npc', id: 'bram', path: [{ x: home.x, y: home.y }] });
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
  return [...postSpawns(state, map), ...frostCartSpawns(state, map), ...chapterFourSideSpawns(state, map), ...chapterFiveSpawns(state, map)];
}

/**
 * 이 처치를 퀘스트에 셀지. 수레 둘레(단계 1)와 바위 틈 둘레(단계 9)의 늑대는 단계 몬스터만 센다:
 * 고갯길에 원래 사는 늑대를 잡아 단계가 넘어가면, 피오가 아직 늑대에게 몰린 채 말을 하게 된다.
 */
export function chapterFourKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean): boolean {
  if (!storyFoe && map === 'messenger-post' && !postKillCounts(state, kind)) return false;
  if (!frostCartKillCounts(state, map, kind, storyFoe)) return false;
  if (!chapterFourSideKillCounts(state, map, kind, storyFoe)) return false;
  if (!chapterFiveKillCounts(state, map, storyFoe)) return false;
  if (storyFoe || kind !== 'frost-wolf') return true;
  const step = refugeeStep(state);
  return !((map === 'frost-ridge-road' && step === 1) || (map === 'refugee-camp' && step === 9));
}

/** 이 맵에서 나올 수 있는 4장 단계 몬스터 전부 (미리 불러 둔다) */
export function chapterFourSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map === 'frost-ridge-road') return [{ key: 'frost-wolf', ...CART_WOLVES[0]! }, ...chapterFourSideSpawnsAnyStep(map)];
  if (map === 'refugee-camp') return [{ key: 'frost-wolf', ...HOLLOW_WOLVES[0]! }];
  if (map === 'messenger-post') return [{ key: 'snow-mole', ...POST_MOLES[0]! }, { key: 'rock-shell', ...POST_SHELLS[0]! }];
  return [...frostCartSpawnsAnyStep(map), ...chapterFiveSpawnsAnyStep(map)];
}

// ---------------------------------------------------------------- 살펴보는 자리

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
  'story-post-gate': '◆ 무너진 초소 정문',
  'story-message-box': '◆ 전언 상자',
  'story-razen-maps': '◆ 라젠의 지도',
  ...FROST_CART_SPOT_LABELS,
  ...CHAPTER_FOUR_SIDE_SPOT_LABELS,
  ...CHAPTER_FIVE_SPOT_LABELS,
};

/** 지금 단계에서 살펴볼 자리 */
export function chapterFourSpots(state: QuestState, map: MapId): Interactable[] {
  const progress = state[REFUGEE_QUEST];
  const station = state[STATION_QUEST];
  return [
    ...(progress?.status === 'active' ? SPOTS.filter(s => s.map === map && s.step === (progress.step ?? 0)) : []),
    ...(station?.status === 'active' ? STATION_SPOTS.filter(s => s.map === map && s.step === (station.step ?? 0)) : []),
  ].map(s => ({ ...s.at })).concat(frostCartSpots(state, map), chapterFourSideSpots(state, map), chapterFiveSpots(state, map));
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const bram = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });
const pio = (text: string): DialogueLine => ({ speaker: '피오', portrait: 'pio', text });
const hanna = (text: string): DialogueLine => ({ speaker: '한나', portrait: 'hanna', text });
const orsa = (text: string): DialogueLine => ({ speaker: '오르사', portrait: 'orsa', text });
const gord = (text: string): DialogueLine => ({ speaker: '고드', portrait: 'gord', text });
const toma = (text: string): DialogueLine => ({ speaker: '토마', portrait: 'toma', text });
const keeper = (text: string): DialogueLine => ({ speaker: '주막 주인', portrait: 'tavern-keeper', text });
const magda = (text: string): DialogueLine => ({ speaker: '마그다', portrait: 'magda', text });
const razen = (text: string): DialogueLine => ({ speaker: '라젠', portrait: 'razen', text });

export const CHAPTER_FOUR_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-cart-tracks': [
    scene('서릿재 고갯길', '남쪽 비탈 샛길에서 올라온 바퀴 자국이 고갯길과 합쳐져 여러 겹 겹쳐 있다. 짐 보따리 몇 개와 깨진 항아리가 길가에 흩어져 있다.'),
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
  // 메인 2 「역참의 정보상」
  'story-post-gate': [
    scene('무너진 초소 정문', '돌담을 두른 작은 초소다. 정문 자리는 무너진 돌더미에 꽉 막혀 있다. 혼자서는 꿈쩍도 하지 않을 크기다.'),
    hero('(정문으로는 못 들어가. …저건 뭐지?)'),
    scene('무너진 초소 정문', '눈밭에 둥근 흙더미가 줄지어 솟아 있다. 흙더미는 담을 따라 동쪽으로 이어지고, 동쪽 담 한 칸이 굴 위로 내려앉아 틈이 나 있다.'),
    hero('(두더지 굴이 담 밑을 파먹었어. 동쪽 틈으로 돌아 들어가자. …굴 주인이 아직 있겠지.)'),
  ],
  'story-message-box': [
    { ...scene('전언 상자', '초소 마당 구석, 쓰러진 선반 밑에 쇠테를 두른 작은 상자가 깔려 있다. 뚜껑에 전령의 날개 문양이 찍혀 있다.'), illustration: 'dispatch-box' },
    hero('(이게 라젠이 말한 전언 상자구나. 자물쇠는 그대로야. 안에 뭐가 들었는지는… 열지 말자.)'),
    scene('전언 상자', '상자를 들어 올리자 안에서 종이 뭉치가 사각거렸다.'),
  ],
  'story-razen-maps': [
    scene('라젠의 지도', '탁자 위에 라젠이 지도 두 장을 겹쳐 펼쳐 두었다. 위의 것은 큰 길 지도, 아래 것은 손으로 그린 산길 지도다.'),
    scene('라젠의 지도', '산길 지도에는 고개 너머로 붉은 선이 하나 그어져 있다. 끝에 작은 샘 그림과 「하얀 샘 치유원」이라는 글씨.'),
    scene('라젠의 지도', '그보다 북쪽, 바위 고원 쪽으로 검은 점이 줄지어 찍혀 있다. 점들은 고원 가장자리에서 끊기고, 그 위에 「길 없음」이라고 적혀 있다.'),
    hero('(미렐 님이 리네아를 살릴 수 있을지도 몰라. 시아는… 저 검은 점 너머에 있어.)'),
    hero('(지금은 갈 수 없는 길이야. 먼저 하얀 샘으로. 눈보라 고개를 넘자.)'),
  ],
  // 메인 3 「서리 수레」 (story/frostCart.ts)
  ...FROST_CART_INSPECTIONS,
  // 서브 「목검 하나」·「흩어진 이름」 (story/chapterFourSides.ts)
  ...CHAPTER_FOUR_SIDE_INSPECTIONS,
  // 5장 (story/chapterFive.ts)
  ...CHAPTER_FIVE_INSPECTIONS,
};

// ---------------------------------------------------------------- 평소 대사

/** 퀘스트와 상관없이 말을 걸었을 때 (4장 사람만) */
export function chapterFourDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const five = chapterFiveDialogue(npc, state);
  if (five) return five;
  const step = refugeeStep(state);
  if (step === undefined) return undefined;
  // 메인 3 「서리 수레」로 행렬이 역참을 떠난 뒤에는 그 퀘스트가 정한다.
  if (npc in FROST_CART_DEFS) {
    const frost = frostCartDialogue(npc as FrostCartPerson, state);
    if (frost) return frost;
  }
  const done = step === Infinity;
  // 서브를 마친 뒤 역참에서 (행렬이 떠나기 전)
  if (columnAtStation(state)) {
    const side = chapterFourSideDialogue(npc, state);
    if (side) return side;
  }
  switch (npc) {
    case 'pio':
      if (columnAtStation(state)) {
        return [pio(cartSettled(state, 0) ? '형, 여기 우물물은 이가 시려! 그래도 엄마가 씻으래.' : '형, 여기가 역참이야? 우리 수레 어디다 세워?')];
      }
      if (step <= 2) return [pio('오지 마… 오지 마!')];
      if (step >= 11 && !done) return [pio('형, 아저씨들이 바위를 굴린대! 나도 밀어 봐도 돼?')];
      return [pio(done ? '형 칼, 나도 언젠가 그렇게 휘두를 거야. …근데 막대기로는 안 되겠지?' : '형이 늑대를 쫓아 줬어. 엄마한테도 말했어.')];
    case 'hanna':
      if (columnAtStation(state)) {
        const s = stationStep(state) ?? 0;
        return [hanna(cartSettled(state, 0) ? '우물 곁이라 피오 씻기기도 좋아요. 자리 잡아 줘서 고마워요.'
          : s <= 1 ? '역참지기 어른께 먼저 여쭤봐야 할 텐데… 일단 마당 끝에서 기다리고 있을게요.'
          : '우물가 쪽으로 옮기면 될까요? 말씀해 주시면 바로 끌게요.')];
      }
      if (done) return [hanna('불은 밤새 봐 둘게요. 쉬어 가요. 죽도 넉넉히 끓여 놨어요.')];
      return [hanna(step >= 8 && step <= 10 ? '피오는 겨우 잠들었어요. 밤에는 늑대 우는 소리에 자꾸 깨요.' : '피오를 구해 줘서 고마워요. 고맙다는 말은… 이따 따뜻한 죽으로 할게요.')];
    case 'orsa':
      if (columnAtStation(state)) {
        const s = stationStep(state) ?? 0;
        return [orsa(cartSettled(state, 2) ? '헛간 처마 밑이라 바람이 덜 드는구먼. 아픈 사람들부터 눕혔다오.'
          : s <= 1 ? '역참지기 허락이 나야 수레를 들이지. 여기서 기다리고 있겠소.'
          : '앞 수레들이 자리를 잡으면 내 수레도 뒤따라 옮기겠소.')];
      }
      if (step >= 8 && step <= 10) return [orsa('오늘은 아무도 안 잃었소. 혹시 몰라 세 번을 세었다오.')];
      return [orsa(done ? '길이 열렸다지? 그럼 오늘은 다리 뻗고 자야겠소. 내일은 또 종일 걸을 테니.' : '행렬의 명부를 맡은 오르사라오. 여기 적힌 이름은 다 살아서 북쪽에 닿아야 하오.')];
    case 'deserter-a': case 'deserter-b': case 'deserter-c':
      // 단계 10에만 서 있다(빵은 첫째 사내와 이야기할 때 받고, 그 뒤로는 떠난다).
      return [{ speaker: '굶주린 탈영병', portrait: npc === 'deserter-a' ? npc : undefined, text: '가까이 오지 마… 우린 늑대한테 몰렸을 뿐이야.' }];
    case 'bram':
      if (step === 3) return [bram('말은 칼 내려놓고 해.')];
      if (step === 10) return [bram('겁먹은 놈들이다. 칼 내려라.')];
      if (step >= 11 && !done) return [bram('용병은 길이 막히면 돌아가지 않는다. 길을 낸다.')];
      if (done) {
        const informant = stationStep(state);
        if (informant !== undefined && informant >= 1) {
          return [bram(informant === Infinity ? '눈보라 고개는 사흘 뒤에 넘는다. 짐은 가볍게, 칼은 손에.' : '행렬은 며칠 여기서 숨을 고른다. 네 볼일 보고 와라.')];
        }
        return [bram('앞은 내가 본다. 뒤는 너한테 맡기마.')];
      }
      if (step >= 7) return [bram('앞은 내가 본다. 행렬의 뒤를 부탁한다.')];
      return [bram('행렬은 고개 위에 있다. 사람들이 기다려.')];
    default: return stationDialogue(npc, state);
  }
}

// ================================================================ 메인 2 「역참의 정보상」

export const STATION_QUEST = 'station-informant' as const;

/**
 * 「역참의 정보상」의 단계:
 *  0 야영지의 브람 (재너미 역참으로, 아침) · 1 역참지기 고드 · 2 한나네 수레 · 3 토마네 수레 · 4 오르사의 수레 · 5 고드
 *  6 주막 주인 (페른의 쪽지) · 7 뒷방의 라젠 (렌이 더 부르기 쉬웠지?)
 *  8 무너진 초소 정문 · 9 눈더미 두더지 셋 · 10 바위 등딱지 둘 · 11 전언 상자 · 12 라젠 (중간 보상)
 *  13 라젠의 지도 · 14 역참의 브람
 */
export function stationStep(state: QuestState): number | undefined {
  const progress = state[STATION_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

const stationAtLeast = (state: QuestState, step: number) => (stationStep(state) ?? -1) >= step;

/** 행렬이 재너미 역참으로 옮겼는지 (브람과 첫 대화를 마친 뒤): 야영지는 비고 사람들은 역참에 선다 */
export function columnAtStation(state: QuestState): boolean {
  return stationAtLeast(state, 1);
}
/** 야영지 동쪽 길로 재너미 역참에 갈 수 있는지 (행렬과 함께 넘어간 뒤) */
export function stationOpen(state: QuestState): boolean {
  return columnAtStation(state);
}
/** 주막 뒷방 문이 열렸는지 (주막 주인이 "노크는 세 번"이라고 한 뒤) */
export function backroomOpen(state: QuestState): boolean {
  return stationAtLeast(state, 7);
}
/** 라젠이 렌이었다고 밝힌 뒤인지 (뒷방에서 처음 말을 마친 뒤) */
export function razenRevealed(state: QuestState): boolean {
  return stationAtLeast(state, 8);
}
/** 역참 북쪽 비탈로 전령 초소 언덕에 오를 수 있는지 (라젠이 전언 상자를 맡긴 뒤) */
export function postOpen(state: QuestState): boolean {
  return razenRevealed(state);
}
/**
 * 재너미 주막에서 쉬어 갈 수 있는지: 뒷방이 열린 뒤부터(문서에는 메인 2를 마친 뒤로 되어 있지만,
 * 전령 초소 언덕에서 쓰러지면 야영지까지 돌아가지 않도록 버들목 여관처럼 일찍 연다).
 */
export function stationRestOpen(state: QuestState): boolean {
  return backroomOpen(state);
}
/** 「역참의 정보상」을 마쳤는지 */
export function chapterFourMainTwoDone(state: QuestState): boolean {
  return state[STATION_QUEST]?.status === 'done';
}

/** 메인 2의 사람들이 서는 맵 */
const STATION_MAPS: ReadonlySet<MapId> = new Set<MapId>(['jaeneomi-station', 'in-jaeneomi-tavern', 'in-jaeneomi-backroom', APOTHECARY_ID, 'messenger-post']);

/** 역참에서 브람이 서는 자리 (역참 앞마당 아래, 수레들을 내려다본다) */
export const BRAM_AT_STATION: Point = { x: 1150, y: 1560 };
/** 브람과 이야기한 다음 날 아침, 역참에 들어선 시온의 자리 */
export const STATION_MORNING_AT: Point = { x: 1100, y: 1300 };

/** 수레를 이끄는 사람 셋: 처음 선 수레 곁(CART_ARRIVALS)과 고드가 내준 자리(CART_SPOTS) 곁에 선다 */
const TOMA_CART_OFFSET = { x: 180, y: 40 };
const FAMILY_OFFSET: readonly Point[] = [{ x: 150, y: 30 }, TOMA_CART_OFFSET, { x: 160, y: 30 }];
const ARRIVAL_OFFSET: readonly Point[] = [{ x: 180, y: 30 }, TOMA_CART_OFFSET, { x: 180, y: 40 }];
const add = (p: Point, d: Point): Point => ({ x: p.x + d.x, y: p.y + d.y });

/** 행렬의 수레 셋 (순서: 한나네, 토마네, 오르사). 고드와 이야기한 뒤(단계 2부터) 한 대씩 자리로 옮긴다. */
export const STATION_FAMILIES = ['hanna', 'toma', 'orsa'] as const;
export type StationFamily = typeof STATION_FAMILIES[number];

/** 그 수레가 자리로 옮겼는지: 수레 i는 단계 2+i의 대화를 마치면 옮긴다 */
export function cartSettled(state: QuestState, index: number): boolean {
  return stationAtLeast(state, 3 + index);
}

/** 수레 i가 지금 서 있는 자리 */
export function stationCartAt(state: QuestState, index: number): Point {
  return cartSettled(state, index) ? CART_SPOTS[index]! : CART_ARRIVALS[index]!;
}

/** 수레 i를 이끄는 사람이 지금 서는 자리 */
export function familySpot(state: QuestState, index: number): Point {
  return cartSettled(state, index) ? add(CART_SPOTS[index]!, FAMILY_OFFSET[index]!) : add(CART_ARRIVALS[index]!, ARRIVAL_OFFSET[index]!);
}

/** 피오: 처음에는 한나네 수레 뒤에, 자리를 잡은 뒤로는 우물가에서 논다 */
const PIO_AT_ARRIVAL: Point = { x: 620, y: 1380 };
const PIO_AT_WELL: Point = { x: 2180, y: 1500 };

const FAMILY_DEFS: Record<StationFamily, NpcDef> = { hanna: HANNA, toma: TOMA, orsa: ORSA };

function stationNpcs(state: QuestState, map: MapId): NpcDef[] {
  const step = stationStep(state);
  if (step === undefined || step < 1) return [];
  if (map === 'in-jaeneomi-tavern') return [{ ...TAVERN_KEEPER }];
  // 약방은 행렬이 떠난 뒤에도, 4장을 마친 뒤에도 열려 있다.
  if (map === APOTHECARY_ID) return [{ ...MAGDA }];
  if (map === 'in-jaeneomi-backroom') return step >= 7 && !razenAtGraben(state) ? [{ ...RAZEN }] : [];
  if (map !== 'jaeneomi-station') return [];
  // 메인 3 「서리 수레」: 브람과 첫 대화를 마치면 행렬은 눈보라 고개로 떠나고 역참지기만 남는다.
  if (columnLeftStation(state)) return [{ ...GORD }];
  const families = STATION_FAMILIES.map((id, i) => {
    const facing = id === 'toma' ? 'down' : cartSettled(state, i) ? 'left' : 'right';
    return at(FAMILY_DEFS[id], familySpot(state, i), facing);
  });
  return [
    { ...GORD },
    ...families,
    at(PIO, cartSettled(state, 0) ? PIO_AT_WELL : PIO_AT_ARRIVAL, cartSettled(state, 0) ? 'left' : 'right'),
    at(BRAM, BRAM_AT_STATION, 'up'),
  ];
}

/** 메인 2에서 자리를 옮기는 사람: 수레를 이끌고 걸어간다(장면이 다시 열리지 않는다) */
export const STATION_WALKERS: ReadonlySet<NpcId> = new Set<NpcId>(['hanna', 'toma', 'orsa', 'pio']);

// ---------------------------------------------------------------- 메인 2 몬스터

/** 무너진 동쪽 담 둘레의 두더지 굴에서 나오는 눈더미 두더지 셋 (단계 9) */
export const POST_MOLES: readonly Point[] = [
  { x: POST_BREACH.x + 300, y: POST_BREACH.top - 60 },
  { x: POST_BREACH.x + 420, y: POST_BREACH.bottom + 140 },
  { x: POST_BREACH.x + 160, y: POST_BREACH.bottom + 320 },
];
/** 초소 마당 안의 바위 등딱지 둘 (단계 10) */
export const POST_SHELLS: readonly Point[] = [
  { x: POST_COURT.x - 200, y: POST_COURT.y + 80 },
  { x: POST_COURT.x + 160, y: POST_COURT.y - 60 },
];
export const POST_MOLE_LEVEL = 19;
export const POST_SHELL_LEVEL = 20;

function postSpawns(state: QuestState, map: MapId): ChapterFourSpawn[] {
  if (map !== 'messenger-post') return [];
  const step = stationStep(state);
  if (step === 9) return POST_MOLES.map((p, i) => ({ key: 'snow-mole', ...p, level: POST_MOLE_LEVEL, id: `post-mole-${i}` }));
  if (step === 10) return POST_SHELLS.map((p, i) => ({ key: 'rock-shell', ...p, level: POST_SHELL_LEVEL, id: `post-shell-${i}` }));
  return [];
}

/** 초소 언덕의 두더지(단계 9)와 등딱지(단계 10)는 단계 몬스터만 센다: 언덕에 원래 사는 것들로 굴 둘레를 치운 셈이 되면 안 된다 */
function postKillCounts(state: QuestState, kind: string | undefined): boolean {
  const step = stationStep(state);
  return !((step === 9 && kind === 'snow-mole') || (step === 10 && kind === 'rock-shell'));
}

// ---------------------------------------------------------------- 메인 2 살펴보는 자리

const STATION_SPOTS: ReadonlyArray<{ step: number; map: MapId; at: Interactable }> = [
  { step: 8, map: 'messenger-post', at: { id: 'story-post-gate', x: POST_GATE.x, y: POST_GATE.y + 30, radius: 130, markerHeight: 200 } },
  { step: 11, map: 'messenger-post', at: { id: 'story-message-box', x: MESSAGE_BOX.x, y: MESSAGE_BOX.y + 40, radius: 110, markerHeight: 110 } },
  { step: 13, map: 'in-jaeneomi-backroom', at: { id: 'story-razen-maps', ...RAZEN_MAP_TABLE, radius: 110, markerHeight: 150 } },
];

/** 전언 상자가 아직 초소 마당에 있는지 (살펴보고 들고 나오기 전) */
export function messageBoxThere(state: QuestState): boolean {
  return !stationAtLeast(state, 12);
}

// ---------------------------------------------------------------- 메인 2 평소 대사

function stationDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = stationStep(state);
  if (step === undefined) return undefined;
  const done = step === Infinity;
  switch (npc) {
    case 'gord':
      if (step <= 5) return [gord('수레는 내가 일러 준 자리에. 마구간 말들은 겁이 많으니 너무 붙이지 말게.')];
      if (step === 6) return [gord('주막에나 가 보게. 그 집 국이 고개 아래서 제일 뜨겁다네.')];
      return [gord(done ? '눈보라 고개는 역참 바로 동쪽일세. 해가 높을 때 넘게. 짐 실을 노새가 모자라면 말하게.' : '주막 뒷방? …글쎄, 나는 모르는 일일세. 국은 먹었나?')];
    case 'toma':
      return [toma(cartSettled(state, 1) ? '마구간 곁이라 밤에도 덜 춥겠군. 수레바퀴도 이참에 손봐야지.'
        : step <= 1 ? '역참지기 허락이 떨어져야 수레를 풀 텐데… 앞쪽 얘기부터 듣고 와 주시오.'
        : '고드 영감이 자리를 내줬다고? …우리 수레는 어디로 끌면 되겠소?')];
    case 'tavern-keeper':
      if (step < 6) return [keeper('뜨끈한 국 한 그릇? 행렬 사람이면 반값이오.')];
      if (razenAtGraben(state)) return [keeper('뒷방 손님은 며칠 전에 짐을 싸서 떠났소. 북쪽 큰 도시에 볼일이 있다나.')];
      return [keeper(done ? '뒷방 손님은 또 지도만 들여다보고 있소. 셈은 꼬박꼬박 하니 됐지.' : '뒷방은 저기요. 노크는 세 번. …난 아무 말도 안 했소.')];
    case 'magda':
      if (state['lily-gate']?.status === 'done') return [magda('또 왔수? 어디 까진 데 없나 봐요. …손은 멀쩡하구먼. 그래도 쑥물은 한 잔 하고 가요.')];
      if (state['frost-cart']?.status === 'done') return [magda('갈림길까지 넘어갔다 왔다고? 얼굴이 허옇구먼. 누워요, 봐 줄 테니.')];
      if (columnLeftStation(state)) return [magda('눈보라 고개는 손끝부터 얼어요. 다치면 참지 말고 이리 돌아와요.')];
      return [magda('고개 넘어온 행렬 사람이구먼. 언 손발은 쑥물에 담그고, 베인 데는 이리 보여요. 값은 됐어요.')];
    case 'razen':
      if (step >= 8 && step <= 11) return [razen('상자는 초소 마당 안에 있을 거야. 정문은 막혔다던데, 뭐, 담을 한 바퀴 돌아보면 어디든 뚫려 있겠지.')];
      if (step === 13) return [razen('지도는 탁자 위에 있어. 보는 값은 이미 받았고.')];
      if (step === 14) return [razen('브람 영감한테 가 봐. 고개 넘는 건 그 양반이 잘 알아.')];
      return [razen(done ? '또 왔네. 오늘은 뭘 사러? …아니면 그냥 얼굴 보러? 그건 공짜야.' : '어서 와. 값은 그때그때 달라.')];
    default: return undefined;
  }
}

/** 라젠에게 렌의 외상값(남은 지도값)을 물을지: 정체를 밝힌 뒤 뒷방에서, 14장부터는 그라벤에서 */
export function renDebtOpen(state: QuestState, map: MapId): boolean {
  return razenRevealed(state) && (map === 'in-jaeneomi-backroom' || (chapterFourteenStarted(state) && (map === 'graben' || map === 'graben-street')));
}

/** 렌의 외상값을 이미 치렀을 때 */
export function renDebtPaidLines(): DialogueLine[] {
  return [razen('그때 깎아 준 반값까지 치른 손님은 너밖에 없었어. 솔직히 좀 놀랐다니까.')];
}
/** 렌의 외상값을 지금 치렀을 때 */
export function renDebtSettledLines(): DialogueLine[] {
  return [
    hero('버들목에서 못 다 치른 지도값이에요. 렌 씨한테 갚기로 했으니까, 라젠 씨한테 드릴게요.'),
    razen('…이걸 아직 기억하고 있었어? 거참.'),
    razen('받았다. 「렌」의 외상은 이걸로 끝. 장부에서 지워 두지.'),
  ];
}
/** 렌의 외상값을 다음으로 미뤘을 때 */
export function renDebtLaterLines(): DialogueLine[] {
  return [razen('급할 거 없어. 장부엔 적어 뒀으니까. 길에서 또 만나면 그때 받지.')];
}
/** 렌의 외상값을 치를 돈이 모자랄 때 */
export function renDebtShortLines(): DialogueLine[] {
  return [hero('(버들목에서 남긴 지도값… 지금은 돈이 모자라.)'), razen('표정 보니 알겠네. 장부엔 적혀 있으니 천천히 와.')];
}


/** 주막 뒷방 문이 잠긴 까닭 (뒷방이 열리기 전), 아니면 undefined */
export function stationDoorBlock(state: QuestState, to: MapId): DialogueLine[] | undefined {
  if (to !== 'in-jaeneomi-backroom' || backroomOpen(state)) return undefined;
  return [hero('(문이 잠겨 있다. 안쪽에서 종이 넘기는 소리가 난다. …함부로 두드릴 문은 아닌 것 같아.)')];
}
