import { gullyStep } from './chapterSixteenSteps.ts';
import { forestKillCounts, forestSpawns } from './forestVoice.ts';
import { litNightSpawns, teonFightsAlong } from './litNight.ts';
import { chapterEightKillCounts, chapterEightSpawns } from './chapterEight.ts';
import { chapterNineKillCounts, chapterNineSpawns, chapterNineSpawnsAnyStep } from './chapterNine.ts';
import { chapterElevenKillCounts, chapterElevenSpawns, irisBeside } from './chapterEleven.ts';
import { bramInCampFight, irisOnBounty } from './chapterTwelve.ts';
import { chapterTenKillCounts, chapterTenSpawns } from './chapterTen.ts';
import { chapterSevenKillCounts, chapterSevenSpawns } from './chapterSeven.ts';
import { lanternKillCounts, lanternSpawns } from './threeLanterns.ts';
import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, MapEnemySpawn, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { FORD_FOOTPRINTS, PILGRIM_CAMP, WHITE_FLOWER_STONE } from '../world/riverRoad.ts';
import { ASHEN_PATCH } from '../world/willowField.ts';
import { WILLOW_DOCK_END } from '../world/willowVillage.ts';
import {
  SIDE_INSPECTIONS, SIDE_SPOT_LABELS, kayaInBackwood, kayaPondSpot, sideDialogue, sideKillCounts, sideSpawns, sideSpawnsAnyStep, sideSpots,
} from './chapterThreeSides.ts';
import {
  CHAPTER_FOUR_INSPECTIONS, CHAPTER_FOUR_SPOT_LABELS, bramFightsAlong, chapterFourDialogue, chapterFourKillCounts, chapterFourNpcs, chapterFourSpawns,
  chapterFourSpawnsAnyStep, chapterFourSpots,
} from './chapterFour.ts';
import { mirelFightsAlong } from './chapterFive.ts';
import { CHANNELS, CHANNEL_ORDER, FLOODED_LANE, GARDEN_ARENA, POND, POND_ENTRY, RELAY_BOX, SOUTHEAST_FORK, STATION_WELL, WILTED_FLOWER, type ChannelId } from '../world/pondVillage.ts';

/**
 * 3장 메인 1 「흰 꽃 표식」·메인 2 「강 끝의 약속」·메인 3 「시들지 않는 정원」 (docs/story-chapter3.md):
 * 사람 배치, 살펴보는 자리, 단계별 몬스터, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'white-flower-mark'·'river-end-promise'·'undying-garden'. 2장 함수들(story/chapterTwo.ts)이 3장 맵에서 이 모듈을 부른다.
 *
 * Phaser를 쓰지 않아 tools/chapter-three.test.mjs가 직접 불러 검사한다.
 */

export const WHITE_FLOWER_QUEST = 'white-flower-mark' as const;

/**
 * 「흰 꽃 표식」의 단계:
 *  0 바위 여울의 발자국 · 1 흰 꽃 표식 (끊긴 발자국)
 *  2 순례자를 둘러싼 미끄럼이 · 3 지팡이를 문 까치 · 4 에녹 (흰 꽃 표식, 중간 보상)
 *  5 역참지기 바스크 (버들목)
 *  6 아린 · 7 도나 · 8 버들밭의 사냥개 · 9 도나 · 10 여관 주인과 하룻밤 (꽃 자국)
 */
export function whiteFlowerStep(state: QuestState): number | undefined {
  const progress = state[WHITE_FLOWER_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 3장이 시작됐는지 (2장의 마지막 메인 "다시 뜨는 배"를 마쳤다) */
export function chapterThreeStarted(state: QuestState): boolean {
  return state['rising-boat']?.status === 'done';
}

/** 3장 메인 1을 마쳤는지 */
export function chapterThreeMainOneDone(state: QuestState): boolean {
  return state[WHITE_FLOWER_QUEST]?.status === 'done';
}

export const RIVER_END_QUEST = 'river-end-promise' as const;

/**
 * 「강 끝의 약속」의 단계:
 *  0 강길 끝 나루터까지 걷기 · 1 조안과의 대화 (중간 보상, 조안이 떠난다)
 *  2 바스크 (편지 묶음) · 3 리네아의 편지 · 4 에일라의 쪽지 · 5 페른의 쪽지
 *  6 렌 (지도값, 수확제 이야기) · 7 렌에게 지도 사기 · 8 바스크 (연못골 소식)
 */
export function riverEndStep(state: QuestState): number | undefined {
  const progress = state[RIVER_END_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 3장 메인 2를 마쳤는지 (메인 3 「시들지 않는 정원」이 이어진다) */
export function chapterThreeMainTwoDone(state: QuestState): boolean {
  return state[RIVER_END_QUEST]?.status === 'done';
}

/** 조안이 동료에서 빠졌는지: 강길 끝 나루터에 닿은 뒤(단계 1)부터. 단계 1에는 나루터에 서 있고, 그 뒤로는 나루로 돌아간다. */
export function joanLeftParty(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 1;
}

/** 조안이 물안개 나루에 돌아가 있는지 (나루터에서 헤어진 뒤): 동쪽 강변으로 가는 배터 곁의 단골이 된다. */
export function joanBackAtFerry(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 2;
}

/** 렌의 큰 길 지도를 샀는지: 월드맵에 남동쪽 길(순례자 길 · 연못골)이 표시된다. */
export function renMapBought(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 8;
}

export const GARDEN_QUEST = 'undying-garden' as const;

/**
 * 「시들지 않는 정원」의 단계:
 *  0 물이 고인 골목 · 1 카야 · 2 덩굴에 묶인 에녹 (멈춘 꽃밭)
 *  3 우물가의 시든 흰 꽃 · 4 서쪽 수로지기 · 5 서쪽 수문 · 6 북쪽 수로지기 · 7 북쪽 수문 · 8 동쪽 수로지기 · 9 동쪽 수문 (물길을 따라)
 *  10 사당 앞마당 · 11 정원지기 (중간 보상) · 12 시든 꽃잎 (시들지 않는 정원지기)
 *  13 느슨해진 덩굴 (아침으로) · 14 에녹 · 15 오델 · 16 카야 (다시 흐르는 아침)
 *  17 역참 상자에 답장 · 18 남동쪽 갈림길의 순례자 (흰 꽃의 길)
 */
export function gardenStep(state: QuestState): number | undefined {
  const progress = state[GARDEN_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 3장 메인 3을 마쳤는지 (3장의 끝) */
export function chapterThreeMainThreeDone(state: QuestState): boolean {
  return state[GARDEN_QUEST]?.status === 'done';
}

/** 버들목 남동쪽 흙길로 순례자 길에 나갈 수 있는지: 메인 3을 받은 뒤부터 */
export function pilgrimRoadOpen(state: QuestState): boolean {
  return gardenStep(state) !== undefined;
}

/** 이 물길의 수로지기를 잡을 단계와 수문을 내릴 단계 (서 4·5, 북 6·7, 동 8·9) */
export function channelSteps(id: ChannelId): { keeper: number; sluice: number } {
  const keeper = 4 + CHANNEL_ORDER.indexOf(id) * 2;
  return { keeper, sluice: keeper + 1 };
}

/**
 * 수문이 내려가 있는지: 수문을 살펴본 뒤부터, 사람들이 풀려난 아침 전까지.
 * 아침(단계 14)부터는 마을 사람들이 다시 수문을 올려 물이 제 물길로 흐른다(넘치지 않는다).
 */
export function sluiceClosed(state: QuestState, id: ChannelId): boolean {
  const step = gardenStep(state);
  return step !== undefined && step > channelSteps(id).sluice && step < 14;
}

/** 우물물이 넘쳐 골목마다 고여 있는지: 물길 셋을 다 막기 전까지 */
export function pondFlooded(state: QuestState): boolean {
  const step = gardenStep(state);
  return step === undefined || step < 10;
}

/** 사람들이 덩굴에 묶여 있는지: 덩굴을 끊는 단계(13)까지. 정원지기가 쓰러진 뒤(12~13)에는 덩굴이 시들어 느슨하다. */
export function pondBound(state: QuestState): 'tight' | 'loose' | undefined {
  const step = gardenStep(state) ?? -1;
  if (step >= 14) return undefined;
  return step >= 12 ? 'loose' : 'tight';
}

/** 카야가 시온과 함께 싸우는지 (연못골에서만, 카야를 만난 뒤부터 덩굴을 다 끊을 때까지) */
export function kayaFightsAlong(state: QuestState, map: MapId): boolean {
  // 서브 「카야의 덫」: 연못골 뒷숲에서 다시 함께 싸운다(chapterThreeSides.ts).
  if (kayaInBackwood(state, map)) return true;
  const step = gardenStep(state);
  return map === 'pond-village' && step !== undefined && step >= 2 && step <= 13;
}

/**
 * 이 맵에서 함께 싸우는 손님 동료 (저장하지 않는다, entities/companion.ts): 연못골과 뒷숲의 카야(3장),
 * 서릿재 고갯길에서 곰과 싸우고 야영지로 가는 브람(4장 메인 1 단계 6~7). 없으면 undefined.
 */
export function guestCompanion(state: QuestState, map: MapId): 'kaya' | 'bram' | 'mirel' | 'teon' | 'iris' | undefined {
  if (kayaFightsAlong(state, map)) return 'kaya';
  if (bramFightsAlong(state, map)) return 'bram';
  // 5장 메인 2: 샘의 근원에 함께 오른 미렐 (story/chapterFive.ts)
  if (mirelFightsAlong(state, map)) return 'mirel';
  // 6장 메인 4: 북쪽 길을 함께 지키는 테온 (story/litNight.ts)
  if (teonFightsAlong(state, map)) return 'teon';
  // 11장 메인 2: 벽 밑 길의 이리스 (story/chapterEleven.ts), 12장 메인 1·2: 이리스·브람 (story/chapterTwelve.ts)
  if (map === 'dry-gully' && (gullyStep(state) ?? 0) >= 1 && (gullyStep(state) ?? 0) <= 4) return 'iris';
  if (irisBeside(state, map) || irisOnBounty(state, map)) return 'iris';
  if (bramInCampFight(state, map)) return 'bram';
  return undefined;
}

/** 정원지기와 싸울 차례인지 (연못골, 단계 11) */
export function gardenerActive(state: QuestState, map: MapId): boolean {
  return map === 'pond-village' && gardenStep(state) === 11;
}

/** 연못골의 일을 하는 동안 쓰러지면 연못골 어귀에서 다시 일어난다(버들목까지 되돌아가지 않게). 카야를 만난 뒤부터 끝까지. */
export function pondRestart(state: QuestState): Point | undefined {
  const step = gardenStep(state);
  return step !== undefined && step >= 1 && step !== Infinity ? { ...POND_ENTRY } : undefined;
}

/** 오델에게 쉬어 갈 수 있는지(연못골 모닥불): 메인 3을 마친 뒤 */
export function pondRestOpen(state: QuestState): boolean {
  return chapterThreeMainThreeDone(state);
}

// ---------------------------------------------------------------- 사람

export type WillowResidentId = 'basque' | 'arin' | 'dona' | 'willow-innkeeper';
export type PilgrimId = 'pilgrim-a' | 'pilgrim-b';
/** 연못골 사람들 (메인 3): 사냥꾼 카야, 촌장 오델, 덩굴에 묶인 마을 사람 넷, 남동쪽 갈림길을 지나가는 순례자 */
export type PondVillagerId = 'pond-villager-a' | 'pond-villager-b' | 'pond-villager-c' | 'pond-villager-d';
export type PondNpcId = 'kaya' | 'odel' | PondVillagerId | 'fork-pilgrim';
export type ChapterThreeNpcId = 'enok' | PilgrimId | 'ren' | WillowResidentId | PondNpcId;

export const ENOK: NpcDef = { id: 'enok', name: '에녹', role: '젊은 순례자', x: PILGRIM_CAMP.x, y: PILGRIM_CAMP.y, height: 142, dialogue: 'npc-enok', facing: 'down' };
const ENOK_WITHOUT_STAFF: NpcDef = { ...ENOK, visualSkin: 'enok-empty' };
const PILGRIMS: NpcDef[] = [
  { id: 'pilgrim-a', name: '순례자', role: '흰 꽃 순례자', x: PILGRIM_CAMP.x - 130, y: PILGRIM_CAMP.y + 40, height: 140, dialogue: 'npc-pilgrim', facing: 'right' },
  { id: 'pilgrim-b', name: '순례자', role: '흰 꽃 순례자', x: PILGRIM_CAMP.x + 140, y: PILGRIM_CAMP.y + 30, height: 140, dialogue: 'npc-pilgrim', facing: 'left' },
];
export const RIVER_ROAD_PILGRIM_ART = [ENOK, ENOK_WITHOUT_STAFF, ...PILGRIMS];

/** 버들목 역참 안: 카운터 왼쪽 끝, 편지 선반 앞 (실내 원화 좌표) */
export const BASQUE: NpcDef = { id: 'basque', name: '바스크', role: '버들목 역참지기', x: 590, y: 560, height: 148, dialogue: 'npc-basque', facing: 'down-right' };
/** 도나와 아린의 집 앞 마당 */
export const DONA: NpcDef = { id: 'dona', name: '도나', role: '아린의 어머니', x: 2690, y: 2580, height: 140, dialogue: 'npc-dona', facing: 'down' };
export const ARIN: NpcDef = { id: 'arin', name: '아린', role: '버들목의 아이', x: 2930, y: 2600, height: 104, dialogue: 'npc-arin', facing: 'down-left', wander: 90 };
/** 버들목 여관 안: 카운터 왼쪽 끝 */
export const WILLOW_INNKEEPER: NpcDef = { id: 'willow-innkeeper', name: '여관 주인', role: '버들목 여관 주인', x: 670, y: 490, height: 146, dialogue: 'npc-willow-innkeeper', facing: 'down-right' };

/**
 * 지도장수 렌 (정체는 라젠, docs/story-chapter3.md "지도장수 렌"): 역참 마당, 역참 문 오른쪽의 빈터.
 * 평범한 지도장수의 옷차림과 얼굴로 나온다. 편지 묶음이 닿은 날(단계 2)부터 지도를 판 뒤 떠날 때까지(단계 7) 있다.
 */
export const REN: NpcDef = { id: 'ren', name: '렌', role: '떠돌이 지도장수', x: 1120, y: 1090, height: 152, dialogue: 'npc-ren', facing: 'down-left' };
/** 지도를 판 렌은 서쪽 강가 길로 걸어 나간다(다음 역참으로). */
export const REN_LEAVE_PATH: readonly Point[] = [{ x: 1120, y: 1600 }, { x: 90, y: 1600 }];
/** 강길 끝 나루터: 조안이 잔교 끝에 서고, 시온은 그 앞에서 살펴본다 */
export const JOAN_DOCK: Point = { x: 4140, y: 1590 };
const JOAN_AT_DOCK: NpcDef = { id: 'joan', name: '조안', role: '에반의 딸', ...JOAN_DOCK, height: 142, dialogue: 'npc-joan', facing: 'left' };
/** 나루로 돌아간 조안: 물안개 나루 아래 선착장, 동쪽 강변으로 가는 배터 곁 */
export const JOAN_FERRY_DOCK: Point = { x: 3000, y: 2120 };
export const JOAN_AT_FERRY: NpcDef = { id: 'joan', name: '조안', role: '나루의 뱃사공', ...JOAN_FERRY_DOCK, height: 142, dialogue: 'npc-joan', facing: 'right' };
/** 역참 안 카운터 앞 탁자: 편지 묶음을 읽는 자리 (실내 원화 좌표) */
export const LETTER_TABLE: Point = { x: 820, y: 640 };

// ---- 연못골 (메인 3). 주민은 구출 전 전용 자세를 쓰고, 풀려난 뒤에는 기존 서 있는 그림을 쓴다.

/** 카야: 처음에는 물이 고인 골목 끝에서 활을 겨누고, 사건 뒤에는 오델의 모닥불 곁을 지킨다 */
export const KAYA_AT_LANE: NpcDef = { id: 'kaya', name: '카야', role: '연못골의 사냥꾼', x: 840, y: 1590, height: 140, dialogue: 'npc-kaya', facing: 'left' };
export const KAYA_AT_FIRE: NpcDef = { ...KAYA_AT_LANE, x: 960, y: 1470, facing: 'up-right' };
/** 촌장 오델: 사당 우물가에서 가장 오래 묶여 있다가, 풀려난 뒤에는 집 앞 모닥불을 지핀다 */
export const ODEL_BOUND: NpcDef = { id: 'odel', name: '오델', role: '연못골 촌장', x: 2330, y: 975, height: 140, dialogue: 'npc-odel', facing: 'left' };
export const ODEL_AT_FIRE: NpcDef = { ...ODEL_BOUND, x: 1120, y: 1310, facing: 'left' };
/** 역참 길 어귀 우물가: 하루 먼저 올라온 에녹 일행. 흰 꽃 지팡이 셋은 우물에 기대어 있다. */
export const ENOK_AT_WELL: NpcDef = { ...ENOK, x: STATION_WELL.x + 150, y: STATION_WELL.y + 70, facing: 'left' };
const PILGRIMS_AT_WELL: NpcDef[] = [
  { ...PILGRIMS[0]!, x: STATION_WELL.x - 160, y: STATION_WELL.y + 60, facing: 'right' },
  { ...PILGRIMS[1]!, x: STATION_WELL.x - 60, y: STATION_WELL.y + 170, facing: 'up-right' },
];
/** 덩굴에 묶인 마을 사람들 (밭고랑, 집 앞, 골목) */
const POND_VILLAGERS: NpcDef[] = [
  { id: 'pond-villager-a', name: '연못골 사람', role: '연못골 주민', x: 1300, y: 1480, height: 140, dialogue: 'npc-pond-villager', facing: 'down' },
  { id: 'pond-villager-b', name: '연못골 사람', role: '연못골 주민', x: 1950, y: 1880, height: 136, dialogue: 'npc-pond-villager', facing: 'down-right' },
  { id: 'pond-villager-c', name: '연못골 사람', role: '연못골 주민', x: 2240, y: 2010, height: 140, dialogue: 'npc-pond-villager', facing: 'down-left' },
  { id: 'pond-villager-d', name: '연못골 사람', role: '연못골 주민', x: 2780, y: 1500, height: 128, dialogue: 'npc-pond-villager', facing: 'left' },
];
/** 남동쪽 갈림길에서 쉬어 가는 순례자 (흰 꽃의 길) */
export const FORK_PILGRIM: NpcDef = { id: 'fork-pilgrim', name: '순례자', role: '하얀 샘으로 가는 순례자', x: SOUTHEAST_FORK.x - 40, y: SOUTHEAST_FORK.y - 40, height: 140, dialogue: 'npc-fork-pilgrim', facing: 'down-left' };
/** 풀려난 에녹 일행은 남동쪽 갈림길로 걸어가 하얀 샘으로 떠난다 */
export const ENOK_LEAVE_PATH: readonly Point[] = [{ x: 1300, y: 1700 }, { x: 2500, y: 2060 }, { x: SOUTHEAST_FORK.x + 200, y: SOUTHEAST_FORK.y + 60 }];
/** 연못골에서 미리 불러 둘 그림 (단계마다 사람이 바뀐다) */
export const POND_ART: readonly NpcDef[] = [KAYA_AT_LANE, ODEL_BOUND, ENOK_AT_WELL, ...PILGRIMS_AT_WELL, ...POND_VILLAGERS, FORK_PILGRIM];

/** 퀘스트 추적기·일지가 이름을 찾는 3장 사람들 */
export const CHAPTER_THREE_CAST: readonly NpcDef[] = [ENOK, ...PILGRIMS, BASQUE, DONA, ARIN, WILLOW_INNKEEPER, REN, KAYA_AT_LANE, ODEL_BOUND, ...POND_VILLAGERS, FORK_PILGRIM];

/** 연못골의 사람들 (단계마다) */
function pondNpcs(state: QuestState): NpcDef[] {
  const step = gardenStep(state);
  if (step === undefined) return [];
  const people: NpcDef[] = [];
  // 카야: 골목을 살펴본 뒤 나타나고(단계 1), 함께 싸우는 동안(2~13)은 장면의 동료로 따라다닌다. 아침부터는 모닥불 곁.
  if (step === 1) people.push(KAYA_AT_LANE);
  if (step >= 14) {
    // 서브 「카야의 덫」 동안은 덫줄을 친 숲 가장자리에 서거나(단계 1~3), 뒷숲에 함께 가 있다(4~8, null).
    const snare = kayaPondSpot(state);
    if (snare) people.push({ ...KAYA_AT_FIRE, ...snare, facing: 'down' });
    else if (snare === undefined) people.push(KAYA_AT_FIRE);
  }
  // 에녹 일행: 덩굴을 끊을 때까지 우물가에 묶여 있고, 아침에 에녹과 이야기하면(단계 14) 떠난다.
  if (step <= 14) people.push(ENOK_AT_WELL, ...PILGRIMS_AT_WELL);
  people.push(step <= 13 ? ODEL_BOUND : ODEL_AT_FIRE);
  people.push(...POND_VILLAGERS);
  if (step === 18) people.push(FORK_PILGRIM);
  return people.map(n => ({
    ...n,
    ...(n.id === 'kaya' && step === 1 ? { storyAction: 'bow-aim' } : {}),
    ...(step <= 13 && n.id !== 'kaya' ? { storyAction: 'pond-seated', shadow: false } : {}),
  }));
}

/** 렌이 역참 마당에 있는지 */
export function renInYard(state: QuestState): boolean {
  const step = riverEndStep(state);
  return step !== undefined && step >= 2 && step <= 7;
}

/** 3장 맵이면 그 맵의 사람들, 아니면 undefined (2장 배치를 그대로 쓴다) */
export function chapterThreeNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  // 4장 맵은 4장 모듈이 정한다(story/chapterFour.ts).
  const four = chapterFourNpcs(state, map);
  if (four) return four;
  const step = whiteFlowerStep(state);
  if (map === 'river-road') {
    // 순례자들은 흰 꽃 표식을 본 뒤 풀밭에서 마물에 둘러싸여 있고, 에녹과 이야기를 마치면 연못골 쪽으로 떠난다.
    if (step === undefined || step < 2 || step > 4) return [];
    // 지팡이를 되찾기 전(단계 2~3)에는 빈손 에녹 전용 시트를 쓴다.
    return [step === 4 ? ENOK : ENOK_WITHOUT_STAFF, ...PILGRIMS].map(n => ({ ...n }));
  }
  if (map === 'willow-village') {
    const riverEnd = riverEndStep(state);
    return [{ ...DONA }, { ...ARIN },
      ...(riverEnd === 1 ? [{ ...JOAN_AT_DOCK }] : []),
      ...(renInYard(state) ? [{ ...REN }] : [])];
  }
  if (map === 'in-willow-station') return [{ ...BASQUE }];
  if (map === 'in-willow-inn') return [{ ...WILLOW_INNKEEPER }];
  if (map === 'willow-field' || map === 'pilgrim-road' || map === 'pond-backwood') return [];
  if (map === 'pond-village') return pondNpcs(state);
  return undefined;
}

// ---------------------------------------------------------------- 몬스터

/** 순례자 무리를 둘러싼 여울 미끄럼이 (단계 2 동안) */
export const PILGRIM_RAIDERS: readonly Point[] = [
  { x: PILGRIM_CAMP.x - 330, y: PILGRIM_CAMP.y - 220 },
  { x: PILGRIM_CAMP.x + 360, y: PILGRIM_CAMP.y - 180 },
  { x: PILGRIM_CAMP.x + 40, y: PILGRIM_CAMP.y + 300 },
];
/** 버들밭의 사냥개 우두머리와 따르는 부식의 추적자 (단계 8 동안) */
export const HOUND_PACK: ReadonlyArray<{ key: 'ashen-hound' | 'corrosion-tracker'; x: number; y: number }> = [
  { key: 'ashen-hound', x: ASHEN_PATCH.x, y: ASHEN_PATCH.y - 60 },
  { key: 'corrosion-tracker', x: ASHEN_PATCH.x - 220, y: ASHEN_PATCH.y + 120 },
  { key: 'corrosion-tracker', x: ASHEN_PATCH.x + 240, y: ASHEN_PATCH.y + 160 },
];
/** 사냥개 무리의 레벨: 사냥개는 3장에서 가장 위험한 일반 적이다 */
export const HOUND_LEVEL = 15;
export const PILGRIM_RAIDER_LEVEL = 14;
/** 연못골: 물길을 지키는 수로지기(중급)와 골목의 물풀 덩굴이 */
export const KEEPER_LEVEL = 17;
export const CREEPER_LEVEL = 16;
/** 넘친 물을 따라 골목에 숨어 있던 물풀 덩굴이 (카야와 처음 함께 싸우는 상대, 물길을 다 막을 때까지) */
export const POND_CREEPERS: readonly Point[] = [{ x: 1500, y: 1500 }, { x: 2500, y: 1700 }, { x: 900, y: 1900 }];
/** 정원지기가 물을 부를 때 연못 가장자리에서 기어 올라오는 물풀 덩굴이 자리 (결계 안 위쪽, 연못 기슭) */
export const GARDEN_CREEPER_POINTS: readonly Point[] = [
  { x: GARDEN_ARENA.x - 330, y: POND.y + POND.ry + 80 },
  { x: GARDEN_ARENA.x + 330, y: POND.y + POND.ry + 120 },
  { x: GARDEN_ARENA.x - 120, y: POND.y + POND.ry + 120 },
];

/** 단계 몬스터. id로 같은 맵에서 한 번만 둔다(쓰러뜨린 뒤 같은 방문 중에는 다시 나오지 않는다). */
export type ChapterThreeSpawn = MapEnemySpawn & { level: number; id: string; respawn?: boolean; awake?: boolean };

/** 퀘스트 단계에 따라 맵에 더 나오는 몬스터와 그 레벨 */
export function chapterThreeSpawns(state: QuestState, map: MapId): ChapterThreeSpawn[] {
  // 1장 「셋이서 만드는 등불」의 요정과 「숲에서 들린 소리」의 권속, 6장 「불 켜진 밤」의 짐승, 7장·8장 유적의 석상, 9장·10장 협곡과 늪의 마물도 같은 장부(StoryFoes)로 불러낸다.
  return [...lanternSpawns(state, map), ...forestSpawns(state, map), ...litNightSpawns(state, map), ...chapterSevenSpawns(state, map), ...chapterEightSpawns(state, map), ...chapterNineSpawns(state, map), ...chapterTenSpawns(state, map), ...chapterElevenSpawns(state, map), ...mainSpawns(state, map), ...sideSpawns(state, map), ...chapterFourSpawns(state, map)];
}

function mainSpawns(state: QuestState, map: MapId): ChapterThreeSpawn[] {
  const step = whiteFlowerStep(state);
  if (step === undefined) return [];
  if (map === 'river-road' && step === 2) return PILGRIM_RAIDERS.map((p, i) => ({ key: 'shoal-glider', ...p, level: PILGRIM_RAIDER_LEVEL, id: `raider-${i}` }));
  // 우두머리를 쓰러뜨리면 무리는 더 나오지 않는다(도나에게 "쓰러뜨렸어요"라고 알린다).
  if (map === 'willow-field' && step === 8) return HOUND_PACK.map((p, i) => ({ ...p, level: HOUND_LEVEL, id: `hound-${i}` }));
  if (map === 'pond-village') {
    const garden = gardenStep(state);
    if (garden === undefined || garden === Infinity) return [];
    const spawns: ChapterThreeSpawn[] = [];
    // 수로지기는 지금 막을 물길에 하나만 선다(물길을 하나씩 따라간다).
    const channel = CHANNEL_ORDER.find(id => channelSteps(id).keeper === garden);
    if (channel) spawns.push({ key: 'channel-keeper', ...CHANNELS[channel].keeper, level: KEEPER_LEVEL, id: `keeper-${channel}` });
    if (garden >= 2 && garden <= 9) spawns.push(...POND_CREEPERS.map((p, i) => ({ key: 'pondweed-creeper' as const, ...p, level: CREEPER_LEVEL, id: `creeper-${i}` })));
    return spawns;
  }
  return [];
}

/**
 * 이 처치를 퀘스트에 셀지. 단계 2의 미끄럼이는 순례자를 둘러싼 무리(pilgrimRaider)만 센다:
 * 강가 길에 원래 사는 미끄럼이를 잡아 단계가 넘어가면, 순례자가 아직 둘러싸인 채 까치 이야기를 하게 된다.
 */
export function chapterThreeKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean, trapBound = false): boolean {
  if (!lanternKillCounts(state, map, kind, storyFoe) || !forestKillCounts(state, map, storyFoe) || !chapterSevenKillCounts(state, map, storyFoe)
    || !chapterEightKillCounts(state, map, storyFoe) || !chapterNineKillCounts(state, map, storyFoe) || !chapterTenKillCounts(state, map, storyFoe) || !chapterElevenKillCounts(state, map, storyFoe)) return false;
  // 서브: 꽃 둘레의 무리만, 덫에 묶인 덩굴이만 센다(chapterThreeSides.ts)
  if (!sideKillCounts(state, map, kind, storyFoe, trapBound)) return false;
  // 4장: 수레 둘레와 바위 틈 둘레의 늑대만 센다(chapterFour.ts)
  if (!chapterFourKillCounts(state, map, kind, storyFoe)) return false;
  return storyFoe || !(map === 'river-road' && kind === 'shoal-glider' && whiteFlowerStep(state) === 2);
}

/** 이 맵에서 앞으로 나올 수 있는 이야기 몬스터 전부 (미리 불러 둔다). 이미 마친 퀘스트의 큰 보스는 뺀다. */
export function chapterThreeSpawnsAnyStep(state: QuestState, map: MapId): MapEnemySpawn[] {
  const side = [...sideSpawnsAnyStep(map), ...chapterFourSpawnsAnyStep(map), ...chapterNineSpawnsAnyStep(map)];
  if (map === 'pond-village' && state[GARDEN_QUEST]?.status === 'done') return side;
  if (map === 'river-road') return [{ key: 'shoal-glider', ...PILGRIM_RAIDERS[0] }, ...side];
  if (map === 'willow-field') return [...HOUND_PACK.map(p => ({ ...p })), ...side];
  if (map === 'pond-village') return [{ key: 'channel-keeper', ...CHANNELS.west.keeper }, { key: 'pondweed-creeper', ...POND_CREEPERS[0]! }, { key: 'undying-gardener', x: GARDEN_ARENA.x, y: GARDEN_ARENA.y }, ...side];
  return side;
}

// ---------------------------------------------------------------- 살펴보는 자리

/** 수문을 살펴보는 자리 (수문 바로 아래 물가) */
const sluiceSpot = (id: ChannelId): Point => ({ x: CHANNELS[id].sluice.x + (id === 'north' ? 70 : 0), y: CHANNELS[id].sluice.y + (id === 'north' ? 10 : 70) });
/** 사당 앞마당: 정원지기가 솟아오를 연못 기슭 앞 */
export const SHRINE_YARD: Point = { x: GARDEN_ARENA.x, y: GARDEN_ARENA.y - 60 };
/** 시든 꽃 앞 (꽃잎도 여기 떨어진다) */
const FLOWER_SPOT: Point = { x: WILTED_FLOWER.x, y: WILTED_FLOWER.y + 40 };
/** 오델을 감고 있던 덩굴 (사당 우물가) */
const LOOSE_VINES: Point = { x: ODEL_BOUND.x - 120, y: ODEL_BOUND.y + 80 };

const SPOTS: ReadonlyArray<{ quest: QuestId; step: number; map: MapId; at: Interactable }> = [
  { quest: WHITE_FLOWER_QUEST, step: 0, map: 'river-road', at: { id: 'story-ford-footprints', ...FORD_FOOTPRINTS, radius: 110, markerHeight: 90 } },
  { quest: WHITE_FLOWER_QUEST, step: 1, map: 'river-road', at: { id: 'story-white-flower-mark', x: WHITE_FLOWER_STONE.x, y: WHITE_FLOWER_STONE.y + 60, radius: 110, markerHeight: 196 } },
  { quest: RIVER_END_QUEST, step: 0, map: 'willow-village', at: { id: 'story-willow-dock', ...WILLOW_DOCK_END, radius: 120, markerHeight: 120 } },
  { quest: RIVER_END_QUEST, step: 3, map: 'in-willow-station', at: { id: 'story-linea-letter', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
  { quest: RIVER_END_QUEST, step: 4, map: 'in-willow-station', at: { id: 'story-eila-note', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
  { quest: RIVER_END_QUEST, step: 5, map: 'in-willow-station', at: { id: 'story-fern-note', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
  { quest: GARDEN_QUEST, step: 0, map: 'pond-village', at: { id: 'story-flooded-lane', ...FLOODED_LANE, radius: 120, markerHeight: 100 } },
  { quest: GARDEN_QUEST, step: 3, map: 'pond-village', at: { id: 'story-wilted-flower', ...FLOWER_SPOT, radius: 110, markerHeight: 100 } },
  { quest: GARDEN_QUEST, step: 5, map: 'pond-village', at: { id: 'story-sluice-west', ...sluiceSpot('west'), radius: 120, markerHeight: 150 } },
  { quest: GARDEN_QUEST, step: 7, map: 'pond-village', at: { id: 'story-sluice-north', ...sluiceSpot('north'), radius: 120, markerHeight: 150 } },
  { quest: GARDEN_QUEST, step: 9, map: 'pond-village', at: { id: 'story-sluice-east', ...sluiceSpot('east'), radius: 120, markerHeight: 150 } },
  { quest: GARDEN_QUEST, step: 10, map: 'pond-village', at: { id: 'story-shrine-yard', ...SHRINE_YARD, radius: 130, markerHeight: 110 } },
  { quest: GARDEN_QUEST, step: 12, map: 'pond-village', at: { id: 'story-fallen-petal', ...FLOWER_SPOT, radius: 110, markerHeight: 100 } },
  { quest: GARDEN_QUEST, step: 13, map: 'pond-village', at: { id: 'story-loosened-vines', ...LOOSE_VINES, radius: 110, markerHeight: 120 } },
  { quest: GARDEN_QUEST, step: 17, map: 'pond-village', at: { id: 'story-relay-reply', x: RELAY_BOX.x, y: RELAY_BOX.y + 60, radius: 110, markerHeight: 130 } },
];

/** 살펴보는 자리 위에 띄우는 이름 (장면의 spotLabels) */
export const CHAPTER_THREE_SPOT_LABELS: Record<string, string> = {
  'story-willow-dock': '◆ 강길 끝 나루터',
  'story-linea-letter': '◆ 리네아의 편지',
  'story-eila-note': '◆ 에일라의 쪽지',
  'story-fern-note': '◆ 페른의 쪽지',
  'story-flooded-lane': '◆ 물이 고인 골목',
  'story-wilted-flower': '◆ 시든 흰 꽃',
  'story-sluice-west': '◆ 서쪽 수문',
  'story-sluice-north': '◆ 북쪽 수문',
  'story-sluice-east': '◆ 동쪽 수문',
  'story-shrine-yard': '◆ 연못 사당 앞마당',
  'story-fallen-petal': '◆ 떨어진 꽃잎',
  'story-loosened-vines': '◆ 느슨해진 덩굴',
  'story-relay-reply': '◆ 연못골 역참 상자',
  ...SIDE_SPOT_LABELS,
  ...CHAPTER_FOUR_SPOT_LABELS,
};

/** 지금 단계에서 살펴볼 자리 */
export function chapterThreeSpots(state: QuestState, map: MapId): Interactable[] {
  return [...SPOTS.filter(s => {
    const progress = state[s.quest];
    return s.map === map && progress?.status === 'active' && s.step === (progress.step ?? 0);
  }).map(s => s.at), ...sideSpots(state, map), ...chapterFourSpots(state, map)];
}

const joan = (text: string): DialogueLine => ({ speaker: '조안', portrait: 'joan', text });
const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const narrate = (text: string): DialogueLine => ({ speaker: '바위 여울', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const letter = (text: string): DialogueLine => ({ speaker: '리네아의 편지', portrait: 'linea', illustration: 'linea-letter-willow', text });
const eilaNote = (text: string): DialogueLine => ({ speaker: '에일라의 쪽지', portrait: 'eila', illustration: 'eila-note', text });
const fernNote = (text: string): DialogueLine => ({ speaker: '페른의 쪽지', portrait: 'fern', illustration: 'fern-note', text });
const basqueSays = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });
const kaya = (text: string): DialogueLine => ({ speaker: '카야', portrait: 'kaya', text });
const reply = (text: string): DialogueLine => ({ speaker: '시온의 답장', portrait: 'hero-neutral', text });

export const CHAPTER_THREE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-ford-footprints': [
    narrate('물살이 얕게 바위를 핥는 여울. 큰 짐승 발자국이 물가까지 이어지다가, 물속으로 들어가 사라졌다.'),
    joan('바닥 돌마다 이끼가 끼어서 발 디딜 데가 없어. …건너편은 바위 고원이야. 물은 얕아도 저 벽은 짐승이나 기어오르지 사람은 못 올라.'),
    joan('사람 다리로는 며칠을 돌아가야 해. …미안, 거기까지는 길을 몰라.'),
    hero('(또 끊겼어. …그래도 발자국은 새거야.)'),
    joan('이 지류 따라 조금만 더 올라가면 버들목 나루터야. 거기까지만 안내해 줄게. 그 전에, 여울가를 좀 더 둘러보자.'),
  ],
  'story-white-flower-mark': [
    narrate('여울가 이끼 낀 바위에 흰 꽃 하나가 새겨져 있다. 꽃잎 다섯 장, 끝이 둥글다.'),
    joan('순례자 표식이야. 나루에도 가끔 이걸 지팡이에 단 사람들이 지나갔어.'),
    hero('그럼 여기도 사람이 다니는구나. …잠깐, 저쪽에서 무슨 소리 안 나?'),
    joan('비명이야! 사람들이 둘러싸였어. 가자!'),
  ],
  // 메인 2 · 1 강 끝의 약속: 조안이 삿대를 내려놓는다. 이 자리를 살펴보면 조안이 동료에서 빠져 잔교 끝에 선다.
  'story-willow-dock': [
    scene('강길 끝 나루터', '버들목의 강길은 작은 나루터에서 끝난다. 그 위로는 물살이 바위 협곡 사이로 하얗게 부서진다.'),
    joan('여기서부터는 바위 협곡이라 배도 길도 못 올라가. 내가 약속한 강길 안내는 여기까지야.'),
    scene('강길 끝 나루터', '조안이 잔교 끝으로 걸어가 삿대를 내려놓았다.'),
  ],
  // 메인 2 · 2 역참의 편지 (리네아의 부식 2단계)
  'story-linea-letter': [
    letter('시온에게. 나 리네아야. 에일라 선생님이 매일 일지를 쓰래서, 편지도 일지 쓰듯 써 볼게.'),
    letter('손끝이 둔한 날엔 세레나 아주머니가 증상 칸을 대신 적어 주셔. 창가 메모는 내 자리라 내가 써. 오늘은 참새 세 마리.'),
    letter('테온네 경비대가 매일 아침 집 앞을 지나가. 일부러 큰 소리로 인사하고 가. 시끄러워.'),
    { ...scene('버들목 역참', '끝 무렵, 글씨가 조금씩 흔들린다.'), illustration: 'linea-letter-willow' },
    letter('요즘 손끝이 좀 둔해. 그래서 글씨가 삐뚤어. 손등에 잿빛 점이 몇 개 생겼는데 에일라 선생님이 일지에 적어 두라고 하셨어.'),
    letter('걱정하지 마. 정말로.'),
    hero('(…잿빛 점. 아린의 팔에 번졌다던 것과 같은…)'),
  ],
  'story-eila-note': [
    { ...scene('버들목 역참', '편지 사이에 접힌 쪽지 한 장. 에일라의 단정한 글씨다.'), illustration: 'eila-note' },
    eilaNote('반점이 손끝까지 번졌어. 아직은 늦지 않아.'),
    eilaNote('아우레아의 교단이 있는 땅은 강 건너 남동쪽, 먼 고개 너머야. 창조의 권능을 가진 치유사를 찾아.'),
    eilaNote('그리고 떠날 때 당부한 검사 이야기도 잊지 마. 치유원 쪽에서 권하더라도 절대 응하면 안 돼.'),
    hero('(흰 꽃의 치유사… 에녹 씨가 말한 그분이라면.)'),
  ],
  'story-fern-note': [
    { ...scene('버들목 역참', '맨 아래에 뭉툭한 글씨의 쪽지가 끼어 있다. 물안개 나루까지 편지를 실어 온 페른의 것이다.'), illustration: 'fern-note' },
    fernNote('사람을 찾으려면 라젠이라는 정보상이 제일 빠르다. 강 건너 역참들을 돈다더라. 값은 비싸다. 조심해.'),
    hero('바스크 씨, 라젠이라는 정보상을 아세요?'),
    basqueSays('이름은 들어 봤소. 본 사람은 없지만.'),
    scene('버들목 역참', '시온은 편지를 두 번 읽었다.'),
    hero('검은 짐승 떼를 본 사람이 오면 꼭 남겨 주세요. 저는 치유사부터 찾아볼게요.'),
    basqueSays('그러리다. 길을 찾는다면 마당의 렌한테 지도부터 사시오. 그 편지 날라 온 친구요.'),
    hero('(답장은… 치유사를 찾고 나서 쓰자. 아직은 쓸 말이 없어.)'),
  ],
  // ---- 메인 3 「시들지 않는 정원」 · 1 멈춘 꽃밭
  'story-flooded-lane': [
    scene('연못골', '마을 전체가 꽃밭이다. 넘친 우물물이 골목마다 발목까지 고여 있고, 물이 닿은 자리마다 지붕까지 덩굴이 올랐다.'),
    scene('연못골', '꽃가루가 눈처럼 떠다닌다. 집 앞에, 우물가에, 밭고랑에 사람들이 덩굴과 꽃에 감긴 채 눈을 뜨고 있다.'),
    scene('연못골', '눈동자는 흐릿하고 입꼬리만 가볍게 올라가 있다. 불러도 대답 없이 나른하게 웃기만 한다.'),
    hero('…다들 살아 있어. 그런데 아무도 움직이지 않아.'),
    scene('연못골', '등 뒤에서 활시위를 당기는 소리가 났다.'),
    kaya('움직이지 마.'),
  ],
  // · 2 물길을 따라
  'story-wilted-flower': [
    scene('사당 우물가', '연못 사당 앞마당에 맞닿은 우물. 온 마을이 흐드러지게 핀 가운데, 우물가의 흰 꽃 한 송이만 고개를 꺾고 시들어 있다.'),
    kaya('치유사가 심고 간 꽃이야. 한 달쯤 전에. 온 마을이 저렇게 폈는데, 이것만 시들었어.'),
    scene('사당 우물가', '우물 곁에 묶인 노인이 흐릿한 눈으로 웃으며 중얼거린다.'),
    { speaker: '덩굴에 묶인 노인', portrait: 'odel', text: '아프지 않아… 아무것도 시들지 않아… 그냥 여기 앉아 있어…' },
    kaya('…저렇게 웃고 있는데, 손끝 하나 못 움직여. 촌장님이야.'),
    hero('우물이 넘치는 건… 연못에서 물이 밀려오는 거죠?'),
    kaya('응. 마을 둘레의 큰 물길 셋이 연못으로 물을 대. 연못이 넘치니까 연못 물을 끌어 쓰는 우물도 넘쳐.'),
    kaya('밤마다 연못 위에 뭔가 서 있는 걸 봤어. 사람 키 세 배쯤 되는 게.'),
    kaya('물길마다 커다란 놈이 하나씩 버티고 있어서 수문을 못 내렸어. 혼자서는 못 해.'),
    hero('수문을 다 내리면 물이 멈추겠네요. 같이 해요. 서쪽 물길부터.'),
  ],
  'story-sluice-west': [
    scene('서쪽 수문', '녹슨 손잡이를 힘껏 돌리자 나무 수문이 덜컹 내려앉았다. 연못으로 쏟아지던 물줄기가 가늘어진다.'),
    kaya('하나. 다음은 북쪽 물길이야. 연못 위쪽.'),
  ],
  'story-sluice-north': [
    scene('북쪽 수문', '두 번째 수문이 내려앉았다. 연못 가장자리의 물이 한 뼘쯤 물러난다.'),
    kaya('둘. 남은 건 동쪽 물길이야. 사당 너머.'),
  ],
  'story-sluice-east': [
    scene('동쪽 수문', '세 번째 수문이 내려앉자, 골목마다 고여 있던 물이 천천히 빠지기 시작했다.'),
    kaya('물이 멈췄어. …그런데 사람들은 그대로야.'),
    hero('물을 넘치게 한 게 연못에 있다면, 그걸 멈춰야 해요. 사당 앞으로 가요.'),
  ],
  // · 3 시들지 않는 정원지기 (이 자리를 살펴본 뒤 결계가 서고 정원지기가 솟아오른다)
  'story-shrine-yard': [
    scene('연못 사당 앞마당', '물이 빠져 가는 연못 위로, 사람 키의 세 배쯤 되는 형상이 천천히 몸을 일으켰다.'),
    scene('연못 사당 앞마당', '물과 물풀이 엉겨 굳은 몸에서 물이 쉼 없이 흘러내린다. 얼굴 자리에 맺힌 맑은 물방울 속에 흰 꽃잎 한 장이 떠 있다.'),
    scene('연못 사당 앞마당', '형상은 말없이 연못 물을 시온의 발치로 밀어 보낸다. 차가운 물이 발목을 감고 덩굴처럼 기어오른다.'),
    scene('덩굴에 묶인 사람들', '아프지 않아… 쉬어…'),
    hero('(리네아의 흔들리던 글씨…)'),
    hero('아프지 않다고 사는 게 아니야. 숨만 쉬고 멈춰 있는 건 사는 게 아니야.'),
    kaya('연못 가장자리에서 덩굴이 기어 올라와. 그건 내가 맡을게. 넌 저 큰 놈만 봐!'),
  ],
  'story-fallen-petal': [
    scene('사당 우물가', '흩어진 물이 우물가에 빗물처럼 떨어진다. 물방울에 갇혀 있던 흰 꽃잎이 그제야 시들어, 우물가의 시든 꽃 곁에 내려앉았다.'),
    kaya('…이제야 시드네.'),
    scene('사당 우물가', '사람들을 감고 있던 덩굴이 누렇게 바래며 느슨해진다.'),
    kaya('덩굴이 풀려. 지금이면 끊을 수 있어. 촌장님부터!'),
  ],
  // · 4 다시 흐르는 아침 (이 자리를 살펴보면 아침으로 넘어간다)
  'story-loosened-vines': [
    scene('사당 우물가', '칼끝을 대자 시든 덩굴이 맥없이 끊어졌다. 오델이 길게 숨을 내쉬며 주저앉는다.'),
    scene('사당 우물가', '오델은 숨을 고르고 우물가에 떨어진 흰 꽃잎을 주웠다.'),
    scene('연못골', '시온과 카야는 해가 질 때까지 마을을 돌며 덩굴을 끊었다. 에녹 일행도, 밭고랑의 사람들도 하나둘 풀려났다.'),
    scene('연못골', '풀려난 사람들은 기운이 빠져 일어서지 못했다. 카야가 끓인 약초 차를 한 잔씩 나눠 주었다.'),
    scene('연못골', '다들 같은 말을 했다. 온몸이 따스하게 풀려서, 아픔도 두려움도 잊고 그냥 멈춰 있고 싶었다고.'),
  ],
  // · 5 흰 꽃의 길
  'story-relay-reply': [
    scene('연못골 역참 상자', '다시 열린 역참 상자. 시온은 마음을 담아 적은 답장을 넣었다.'),
    reply('리네아에게. 치유사를 찾았어. 아직 만나지는 못했지만, 길은 알아.'),
    reply('손이 둔한 날엔 우리 엄마한테 써 달라고 해. 글씨 삐뚤어도 난 다 읽어.'),
    reply('조금만 더 기다려. 금방 갈게.'),
    hero('(…늦지 않게 닿기를.)'),
  ],
  // 서브 「아린의 화분」·「카야의 덫」 (chapterThreeSides.ts)
  ...SIDE_INSPECTIONS,
  // 4장 메인 1 「행렬의 뒤」 (chapterFour.ts)
  ...CHAPTER_FOUR_INSPECTIONS,
};

// ---------------------------------------------------------------- 평소 대사

const enok = (text: string, hasStaff = false): DialogueLine => ({ speaker: '에녹', portrait: hasStaff ? 'enok' : 'enok-empty', text });
const basque = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });
/** 평소 대화 끝: 이어서 카운터의 여행 물품이 열린다 (story/talkOffers.ts의 바스크 규칙) */
const BASQUE_SUPPLIES = basque('길 채비가 모자라면 카운터를 보시오. 이 너머로는 물건 파는 데가 드무니.');
const dona = (text: string): DialogueLine => ({ speaker: '도나', portrait: 'dona', text });
const arin = (text: string): DialogueLine => ({ speaker: '아린', portrait: 'arin', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'willow-innkeeper', text });
const ren = (text: string): DialogueLine => ({ speaker: '렌', portrait: 'ren', text });

/** 덩굴에 묶인 연못골 사람들이 나른하게 되뇌는 말, 풀려난 뒤의 말 (사람마다). later는 4장의 서리 수레를 막은 뒤의 말 */
const POND_MURMURS: Record<PondVillagerId, { bound: string; freed: string; later: string }> = {
  'pond-villager-a': { bound: '아프지 않아… 아무것도 시들지 않아…', freed: '몸이 녹은 것처럼 따스했어요. 아픈 데도 무서운 것도 없고… 그냥 멈춰 있고 싶었어요.',
    later: '요즘은 아침마다 제가 물을 길어요. 다리가 아픈데… 아픈 것도 뭐, 나쁘지 않네요.' },
  'pond-villager-b': { bound: '쉬어… 그냥 여기 앉아 있어…', freed: '카야가 차를 끓여 줬어요. 열흘 만에 처음 목을 축이는 것 같아요.',
    later: '카야가 또 차를 끓여 놨어요. 이번 건 너무 써요. 그래도 남기면 혼나요.' },
  'pond-villager-c': { bound: '물이 따뜻해… 아무 데도 안 가도 돼…', freed: '수문은 다시 올렸어요. 물은 이제 제 물길로만 흘러요.',
    later: '저녁마다 수문을 한 바퀴 돌아요. 물소리가 나야 잠이 오더라고요.' },
  'pond-villager-d': { bound: '시들지 않아… 아무것도…', freed: '그분이 심고 간 꽃이 시들어서 그렇게 서운했는데… 시드는 게 맞는 거였나 봐요.',
    later: '꽃이 진 자리는 그냥 뒀어요. 봄에 콩이나 심으려고요. 콩은 시들면 거두면 되잖아요.' },
};
const odel = (text: string): DialogueLine => ({ speaker: '오델', portrait: 'odel', text });
const villager = (text: string): DialogueLine => ({ speaker: '연못골 사람', text });

/** 퀘스트와 상관없이 말을 걸었을 때 (3장 사람만) */
export function chapterThreeDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const side = sideDialogue(npc, state) ?? chapterFourDialogue(npc, state);
  if (side) return side;
  const step = whiteFlowerStep(state) ?? -1;
  const garden = gardenStep(state);
  const bound = pondBound(state);
  switch (npc) {
    // 연못골(메인 3)의 에녹 일행: 묶여 있는 동안은 시온을 알아보지 못하고 나른하게 웃는다.
    case 'enok':
      if (garden !== undefined) return [enok(bound ? '아프지 않아요… 어머니 품 같아요…' : '하얀 샘에서 그분께 여쭤볼 거예요. 꼭.', !bound)];
      return [enok(step <= 2 ? '조심하세요! 저 마물들이 우리를 둘러쌌어요!' : '지팡이들을 저 까치들이 물고 갔어요. 강가 자갈 둑 쪽이에요.', step >= 5)];
    case 'pilgrim-a': case 'pilgrim-b':
      if (garden !== undefined) return [{ speaker: '순례자', text: bound ? '어머니… 따뜻해요… 아무 데도 안 가도 돼요…' : '기운이 조금 돌아왔어요. 에녹이 길을 서두르네요.' }];
      return [{ speaker: '순례자', text: step <= 2 ? '어머니 아우레아시여… 제발 저 마물들을 물리쳐 주세요.' : '흰 꽃의 치유사님이 계신 곳까지는 아직 멀었어요. 그래도 걸어가야지요.' }];
    case 'pond-villager-a': case 'pond-villager-b': case 'pond-villager-c': case 'pond-villager-d':
      return [villager(POND_MURMURS[npc][bound ? 'bound' : state['frost-cart']?.status === 'done' ? 'later' : 'freed'])];
    case 'odel':
      if (bound) return [odel('아프지 않아… 아무것도 시들지 않아… 그냥 여기 앉아 있어…')];
      return [odel(chapterThreeMainThreeDone(state) ? '연못골에 묵어 가게. 불은 늘 피워 두지.' : '몸이 아직 무겁군. 그래도 불 곁에 있으니 살 것 같네.')];
    case 'kaya':
      return [kaya(chapterThreeMainThreeDone(state) ? '둘레 숲은 내가 볼게. 지나가다 목마르면 들러. 물은 내 물통 걸로 줄게.' : '덩굴이 또 기어 나오면 덫부터 놓을 거야.')];
    case 'fork-pilgrim': return [{ speaker: '순례자', portrait: 'fork-pilgrim', text: '하얀 샘까지는 아직 멀어요. 쉬엄쉬엄 가야지요.' }];
    case 'basque': {
      if (chapterThreeMainTwoDone(state)) {
        return [basque('검은 무리 소식은 아직이오. 오면 연못골 역참 상자로도 보내 두리다.'),
          // 라젠 유대의 복선: 렌은 남의 지도는 공짜로 고쳐 준다(docs/story-chapter3.md 지도장수 렌).
          basque('렌 녀석, 떠나기 전에 내 낡은 지도를 공짜로 고쳐 놓고 갔소. 제 지도값은 꼬박꼬박 받으면서.'), BASQUE_SUPPLIES];
      }
      return [basque(step >= 6 ? '뱃사공들 돌아오면 물어봐 두리다. 소식이 오면 역참에 남겨 두겠소.' : '버들목 역참이오. 편지든 소문이든 여기 다 모이지.'), BASQUE_SUPPLIES];
    }
    case 'ren': {
      const riverEnd = riverEndStep(state) ?? -1;
      // 단계 2: 아직 편지를 받기 전이라 시온을 모르는 척한다(겉봉의 이름은 지도를 팔 때 처음 꺼낸다).
      if (riverEnd < 3) return [ren('낯선 얼굴이네. 역참에 강 건너에서 온 편지 묶음을 막 내려놨어. 받을 편지가 있으면 역참지기한테 물어봐.')];
      if (riverEnd < 6) return [ren('편지는 다 읽었어? 천천히 읽고 와. 지도가 필요하면 그때 보자고.')];
      return [ren('지도값은 150골드. 길 잃는 값보다는 싸다니까.')];
    }
    // 2장의 조안은 story/chapterTwo.ts가 정한다. 나루터에서 헤어진 뒤로는 나루의 동쪽 강변 배터 곁에 있다.
    case 'joan':
      if (!joanBackAtFerry(state)) return undefined;
      // 작별 때의 약속("강을 건널 땐 내가 노를 저어 줄게")을 지킨다.
      return [
        joan('왔구나, 시온! 동쪽 강변으로 건너가는 거지? 타, 내가 저어 줄게. 아빠가 손질해 둔 배라 튼튼해.'),
        joan('…시아 소식은 아직이야?'),
        { speaker: '시온', portrait: 'hero-neutral', text: '응, 아직이야. 그래도 동쪽으로 흔적이 이어지고 있어.' },
        joan('그래…. 그래도 밥은 꼭 챙겨 먹고 다녀, 시온. 얼굴이 반쪽이야.'),
      ];
    case 'dona': return [dona(step >= 7 ? '아린이 또 뛰어다니네요. 다 나은 뒤로 하루도 가만있질 않아요.' : '어서 오세요. 강길 따라 먼 곳에서 오셨나 봐요.')];
    case 'arin': {
      // 렌이 역참 마당에 온 뒤로는 지도 귀퉁이 그림 이야기(라젠 유대 "지도 귀퉁이의 그림"의 복선: 물고기·새·나무)
      const riverEnd = riverEndStep(state) ?? -1;
      if (riverEnd >= 2) return [arin('역참 마당 지도 아저씨가 나한테 준 종이 귀퉁이에 물고기를 그려 줬어! 다른 애들은 새랑 나무를 받았대.')];
      return [arin(step >= 6 ? '내 손등 봤어? 꽃 자국! 다 낫고 나면 이렇게 남는대!' : '안녕! 형도 강 건너에서 온 거야?')];
    }
    case 'willow-innkeeper': return [innkeeper(chapterThreeMainOneDone(state) ? '방은 늘 비워 두었소. 쉬어 가시오.' : '버들목 여관이오. 강바람에 지친 몸 쉬어 가기엔 여기가 제일이지.')];
    default: return undefined;
  }
}

/**
 * 버들목 여관 주인에게 쉬어 갈 수 있는지: 버들목에 닿은 뒤(역참의 바스크 단계)부터.
 * 버들밭의 사냥개에게 쓰러져도 강 건너 나루까지 돌아가지 않게 한다. 마지막 단계(하룻밤)에서는 퀘스트 대화가 먼저 끝나 묻지 않는다.
 */
export function willowInnRestOpen(state: QuestState): boolean {
  const step = whiteFlowerStep(state);
  return step !== undefined && step >= 5;
}

// ---------------------------------------------------------------- 렌의 지도값 (라젠 유대 "렌의 외상값"의 시작)

/** 큰 길 지도의 제값과, 수확제 이야기로 깎은 값. 깎아 준 나머지(REN_REMAINDER)를 마저 치를지 고른다. */
export const REN_FULL_PRICE = 300;
export const REN_HALF_PRICE = 150;
export const REN_REMAINDER = REN_FULL_PRICE - REN_HALF_PRICE;

/**
 * 렌에게 깎아 준 반값을 마저 치렀는지('paid') 고맙다고만 했는지('owed'). 퀘스트 저장과 따로 둔다.
 * 지금은 대사만 달라진다. 훗날 렌이 라젠이라는 것이 드러날 때, 'paid'면 유대 "렌의 외상값"이 바로 끝나고
 * 'owed'(또는 고르기 전에 앱이 꺼져 값이 없으면)면 그때 열려 마저 치를 수 있다(docs/story-chapter3.md 지도장수 렌).
 */
export const REN_DEBT_KEY = 'untitled-rpg.ren-debt';
export type RenDebt = 'paid' | 'owed';

export function parseRenDebt(raw: string | null): RenDebt | undefined {
  return raw === 'paid' || raw === 'owed' ? raw : undefined;
}

/**
 * 지도를 산 뒤 렌의 마지막 말: 나머지를 치렀는지에 따라, 끝은 같은 작별 인사.
 * 떠나기 전에 동전을 던져 길을 고른다(정체를 숨길 때는 성물 주사위 대신 평범한 동전, docs/story.md 여섯 유산의 형태).
 */
export function renFarewellLines(debt: RenDebt, canPay = true): DialogueLine[] {
  const farewell = [
    scene('역참 마당', '렌이 동전을 튕겨 손등으로 받았다.'),
    ren('앞면. 오늘은 강 아랫길이네. 이 녀석 말은 늘 맞거든.'),
    ren('또 보자, 로웬 친구. 길이 엇갈리는 건 잘 안 되더라고.'),
  ];
  if (debt === 'paid') {
    return [hero('깎아 주신 만큼은 따로 치를게요. 이야기 값으로 받기엔 너무 많아요.'),
      ren('…거참, 셈이 바른 친구네. 그럼 고맙게 받지. 이건 내가 기억해 둘게.'), ...farewell];
  }
  return [
    hero(canPay ? '고맙습니다. 이 지도, 잘 쓸게요.' : '고맙습니다. …나머지 값은 지금은 모자라요. 다음에 만나면 꼭 드릴게요.'),
    ren('고마우면 됐지. 남은 반값은… 그래, 언젠가 길에서 또 만나면 그때 받지 뭐.'), ...farewell,
  ];
}

// ---------------------------------------------------------------- 조안이 떠난 뒤

/** 동쪽 강변 숲길의 발자국 표지: 조안이 나루로 돌아간 뒤로는 시온 혼자 본다. 그 전에는 undefined(기본 대사). */
export function eastBankTrailDialogue(state: QuestState): DialogueLine[] | undefined {
  if (!joanLeftParty(state)) return undefined;
  return [hero('그 발자국이야. 여기서 강가 길 여울까지 갔다가, 물속으로 사라졌지.'),
    hero('(조안이 처음 짚어 준 자리. …이제 여기서부터는 혼자 간다.)')];
}
