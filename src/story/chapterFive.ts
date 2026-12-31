import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapEnemySpawn, MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { WHITE_SPRING_SIGN } from '../world/whiteSpringFork.ts';
import { PILGRIM_CART, PRIEST_AT_CART } from '../world/lilyPilgrimRoad.ts';
import { HOSPICE_GATEKEEPER_SPOT, INN_KEEPER_SPOT, MIREL_AT_TOWN_GATE, PRIEST_IN_TOWN, TOWN_OUTFITTER_FRONT, WHITE_SPRING_INN_ID, WHITE_SPRING_HALL_ID } from '../world/whiteSpringTown.ts';
import {
  ABBESS_SPOT, EXAMINER_SPOT, HEALING_WATCH, MIREL_AFTER, MIREL_AT_SPRING_PATH, MIREL_TREATING, PATIENT_LINE, TREATED_PATIENT,
} from '../world/whiteSpringHospice.ts';
import { CLOUDED_BASIN, CORNER_BED, HOSPICE_HERB_ROOM, HOSPICE_WARD, HOSPICE_PRAYER_ROOM } from '../world/hospiceRooms.ts';
import { leftForWhiteCart } from './chapterNine.ts';
import { visitorCast } from './chapterEleven.ts';
import { CHAPTER_TEN_CAST, whiteSpringCast } from './chapterTen.ts';
import { memoryCast } from './wardMemory.ts';
import { CHAPTER_SIX_INSPECTIONS, CHAPTER_SIX_SPOT_LABELS, chapterSixSpots } from './chapterSix.ts';
import { CLOUDED_FOES, MIREL_AT_SPRING, SPRING_FROM_HOSPICE, SPRING_ROOTS } from '../world/springSource.ts';
import {
  CHAPTER_FIVE_SIDE_CAST, CHAPTER_FIVE_SIDE_INSPECTIONS, CHAPTER_FIVE_SIDE_SPOT_LABELS, type ChapterFiveSideNpcId, chapterFiveSideDialogue,
  chapterFiveSideKillCounts, chapterFiveSideNpcs, chapterFiveSideSpawns, chapterFiveSideSpawnsAnyStep, chapterFiveSideSpots,
} from './chapterFiveSides.ts';

/**
 * 5장 「하얀 샘」 (docs/story-chapter5.md): 메인 1 「백합의 문」, 메인 2 「흐려진 샘」, 메인 3 「하얀 샘의 약속」의 단계, 사람 자리, 살펴보는 자리, 이야기 적, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'lily-gate', 'clouded-spring', 'white-spring-promise'. story/chapterFour.ts가 이 모듈을 불러 5장 맵의 사람과 몬스터, 대사를 합친다
 * (이 모듈은 chapterFour.ts를 부르지 않는다. 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 * 브람과의 작별은 4장 「서리 수레」의 끝에서 이미 했으므로, 5장은 갈림길에 혼자 남은 시온이 하얀 샘 이정표를 보는 데서 시작한다.
 *
 * Phaser를 쓰지 않아 tools/chapter-five.test.mjs가 직접 불러 검사한다.
 */

export const LILY_GATE_QUEST = 'lily-gate' as const;
export const CLOUDED_SPRING_QUEST = 'clouded-spring' as const;
export const SPRING_PROMISE_QUEST = 'white-spring-promise' as const;

/** 5장 맵 */
export const CHAPTER_FIVE_MAPS: ReadonlySet<MapId> = new Set<MapId>(['lily-pilgrim-road', 'white-spring-town', WHITE_SPRING_INN_ID, WHITE_SPRING_HALL_ID, 'white-spring-hospice', HOSPICE_WARD, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, 'spring-source', 'lily-herb-garden']);

/**
 * 「백합의 문」의 단계:
 *  0 갈림길의 하얀 샘 이정표 · 1 순례 수레를 쫓는 물미끄럼이 셋 · 2 수레의 사제 (치유원 문의 증표)
 *  3 치유원 문지기 · 4 마당에서 환자를 연달아 고치는 미렐 (휘청인다) · 5 미렐
 */
export function lilyGateStep(state: QuestState): number | undefined {
  const progress = state[LILY_GATE_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

const atLeast = (state: QuestState, step: number) => (lilyGateStep(state) ?? -1) >= step;
const stepIs = (state: QuestState, from: number, to = from) => {
  const step = lilyGateStep(state);
  return step !== undefined && step >= from && step <= to;
};

/** 갈림길 남동쪽 출구로 백합 순례길에 갈 수 있는지: 하얀 샘 이정표를 살펴본 뒤 */
export function lilyRoadOpen(state: QuestState): boolean {
  return atLeast(state, 1);
}
/** 순례 수레가 길 한가운데 서 있는지 (쫓기는 동안과 사제와 이야기하기 전까지) */
export function pilgrimCartStands(state: QuestState): boolean {
  return stepIs(state, 1, 2);
}
/** 치유원 문을 지날 수 있는지: 문지기에게 증표를 보인 뒤 */
export function hospiceOpen(state: QuestState): boolean {
  return atLeast(state, 4);
}
/** 미렐이 마당에서 환자에게 손을 얹고 있는지 (휘청이기 전까지) */
export function mirelTreating(state: QuestState): boolean {
  return (lilyGateStep(state) ?? Infinity) <= 4;
}
/** 「백합의 문」을 마쳤는지 */
export function lilyGateDone(state: QuestState): boolean {
  return state[LILY_GATE_QUEST]?.status === 'done';
}
/** 성읍 순례자 여관 앞에서 쉬어 갈 수 있는지: 미렐을 만난 뒤 */
export function whiteSpringRestOpen(state: QuestState): boolean {
  return lilyGateDone(state);
}

// ---------------------------------------------------------------- 메인 2 「흐려진 샘」

/**
 * 「흐려진 샘」의 단계:
 *  0 미렐 (편지와 일지) · 1 약초실의 흐려진 샘물 · 2 미렐 (함께 간다, 북쪽 길이 열린다)
 *  3 근원의 권속 셋 · 4~6 물길 셋의 뿌리 · 7 거듭 피어나는 수련 어미 · 8 샘가에 주저앉은 미렐
 */
export function cloudedSpringStep(state: QuestState): number | undefined {
  const progress = state[CLOUDED_SPRING_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

const springAt = (state: QuestState, from: number, to = from) => {
  const step = cloudedSpringStep(state);
  return step !== undefined && step >= from && step <= to;
};

/** 치유원 북쪽 길로 샘의 근원에 오를 수 있는지: 미렐이 함께 가기로 한 뒤 */
export function springOpen(state: QuestState): boolean {
  return (cloudedSpringStep(state) ?? -1) >= 3;
}
/** 미렐이 손님 동료로 함께 싸우는지 (샘의 근원, 단계 3~7) */
export function mirelFightsAlong(state: QuestState, map: MapId): boolean {
  return map === 'spring-source' && springAt(state, 3, 7);
}
/** 수련 어미와 싸울 차례인지 (샘의 근원, 단계 7) */
export function lotusActive(state: QuestState, map: MapId): boolean {
  return map === 'spring-source' && springAt(state, 7);
}
/** 샘의 근원의 일을 하는 동안 쓰러지면 근원 어귀에서 다시 일어난다(성읍까지 내려가지 않는다). 단계 3~7 */
export function springRestart(state: QuestState): Point | undefined {
  return springAt(state, 3, 7) ? { ...SPRING_FROM_HOSPICE } : undefined;
}
/** 「흐려진 샘」을 마쳤는지 */
export function cloudedSpringDone(state: QuestState): boolean {
  return state[CLOUDED_SPRING_QUEST]?.status === 'done';
}

// ---------------------------------------------------------------- 메인 3 「하얀 샘의 약속」

/**
 * 「하얀 샘의 약속」의 단계 (5장의 마지막 메인):
 *  0 검사를 권하는 수사 · 1 구석 병상 · 2 미렐 (곁에서 잇는 치료, 리네아를 데려오기로) · 3 수녀 원장 (순례 수레)
 *  4 광장의 사제 · 5 미렐 (통행 증표) · 6 수녀 원장 (작별) · 7 서문에서 기다리는 미렐
 */
export function springPromiseStep(state: QuestState): number | undefined {
  const progress = state[SPRING_PROMISE_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

const promiseAt = (state: QuestState, from: number, to = from) => {
  const step = springPromiseStep(state);
  return step !== undefined && step >= from && step <= to;
};

/** 미렐이 서문에 내려가 시온을 기다리는지 (원장과 작별하는 동안과 그 뒤, 단계 6~7) */
export function mirelAtTownGate(state: QuestState): boolean {
  return promiseAt(state, 6, 7);
}
/** 「하얀 샘의 약속」을 마쳤는지 (5장 끝) */
export function springPromiseDone(state: QuestState): boolean {
  return state[SPRING_PROMISE_QUEST]?.status === 'done';
}

// ---------------------------------------------------------------- 사람

export type HospicePatientId = 'hospice-patient-a' | 'hospice-patient-b' | 'hospice-patient-c' | 'hospice-patient-seated';
export type ChapterFiveNpcId = 'lily-priest' | 'hospice-gatekeeper' | 'white-spring-innkeeper' | 'white-spring-outfitter' | 'lily-abbess' | 'hospice-examiner' | HospicePatientId | ChapterFiveSideNpcId;

/** 순례 수레의 늙은 사제 */
export const LILY_PRIEST: NpcDef = { id: 'lily-priest', name: '순례 사제', role: '백합 수도회의 늙은 사제', x: PRIEST_AT_CART.x, y: PRIEST_AT_CART.y, height: 142, dialogue: 'npc-lily-priest', facing: 'right' };
/** 외부인을 막는 젊은 수사 */
export const HOSPICE_GATEKEEPER: NpcDef = { id: 'hospice-gatekeeper', name: '치유원 문지기', role: '백합 수도회 수사', x: HOSPICE_GATEKEEPER_SPOT.x, y: HOSPICE_GATEKEEPER_SPOT.y, height: 150, dialogue: 'npc-hospice-gatekeeper', facing: 'down' };
/** 순례자 여관 안주인 (여관 안 카운터 뒤, 카운터 앞에서 말을 건다) */
export const WHITE_SPRING_INNKEEPER: NpcDef = { id: 'white-spring-innkeeper', name: '여관 안주인', role: '순례자 여관', x: INN_KEEPER_SPOT.x, y: INN_KEEPER_SPOT.y, height: 138, dialogue: 'npc-white-spring-innkeeper', facing: 'down', talkOffset: 110 };
/** 순례 용품점 장인 (용품점 문 앞: 순례 물품·장비 강화·장신구) */
export const WHITE_SPRING_OUTFITTER: NpcDef = { id: 'white-spring-outfitter', name: '용품점 장인', role: '순례 용품점 · 대장간', x: TOWN_OUTFITTER_FRONT.x, y: TOWN_OUTFITTER_FRONT.y, height: 146, dialogue: 'npc-white-spring-outfitter', facing: 'down' };
/** 백합 수도회의 늙은 원장 */
export const LILY_ABBESS: NpcDef = { id: 'lily-abbess', name: '수녀 원장', role: '백합 수도회', x: ABBESS_SPOT.x, y: ABBESS_SPOT.y, height: 128, dialogue: 'npc-lily-abbess', facing: 'right' };
/** 메인 3부터 치유원 마당에 서서 사람들에게 검사를 권하는 수사 (공손하고 친절하다) */
export const HOSPICE_EXAMINER: NpcDef = { id: 'hospice-examiner', name: '검사 담당 수사', role: '백합 수도회', x: EXAMINER_SPOT.x, y: EXAMINER_SPOT.y, height: 146, dialogue: 'npc-hospice-examiner', facing: 'left' };
/** 흰 꽃의 치유사 미렐 */
export const MIREL: NpcDef = { id: 'mirel', name: '미렐', role: '흰 꽃의 치유사', x: MIREL_AFTER.x, y: MIREL_AFTER.y, height: 144, dialogue: 'npc-mirel', facing: 'down' };
/** 미렐을 기다리는 줄 (서 있는 순례자들) */
const PATIENTS_IN_LINE: readonly NpcDef[] = (['hospice-patient-a', 'hospice-patient-b', 'hospice-patient-c'] as const).map((id, i) => ({
  id,
  name: '순례자', role: '치료를 기다리는 사람', x: PATIENT_LINE[i]!.x, y: PATIENT_LINE[i]!.y, height: 138, dialogue: `npc-${id}`, facing: 'up-right' as const,
}));
/** 미렐 앞에 앉은 환자 */
const SEATED_PATIENT: NpcDef = {
  id: 'hospice-patient-seated', name: '환자', role: '치료받는 환자', x: TREATED_PATIENT.x, y: TREATED_PATIENT.y,
  height: 132, dialogue: 'npc-hospice-patient-seated', facing: 'left', storyAction: 'seated-rest', shadow: false,
};

/** 5장 사람들의 그림을 미리 불러 둘 때 쓰는 목록 (앉은 자세처럼 늦게 부르는 이야기 자세까지 담는다) */
export const CHAPTER_FIVE_CAST: readonly NpcDef[] = [
  LILY_PRIEST, HOSPICE_GATEKEEPER, WHITE_SPRING_INNKEEPER, WHITE_SPRING_OUTFITTER, LILY_ABBESS, HOSPICE_EXAMINER, MIREL, { ...MIREL, storyAction: 'treat-patient' },
  { ...MIREL, storyAction: 'spring-rest' }, { ...MIREL, storyAction: 'ward-care' }, ...PATIENTS_IN_LINE, SEATED_PATIENT, ...CHAPTER_FIVE_SIDE_CAST,
];
/** 이 모듈이 자리를 정하는 사람 (10장에 하얀 샘에 온 사람들까지) */
export const CHAPTER_FIVE_PEOPLE: ReadonlySet<string> = new Set([...CHAPTER_FIVE_CAST, ...CHAPTER_TEN_CAST].map(d => d.id).concat('lumiera'));

const at = (def: NpcDef, p: Point, facing?: NpcDef['facing']): NpcDef => ({ ...def, x: p.x, y: p.y, ...(facing ? { facing } : {}) });

/** 치유원 마당의 미렐: 환자를 고치는 동안, 샘의 근원에 함께 오르는 동안(북쪽 길목에서 기다린다), 그 밖에는 마당 그늘 */
function hospiceMirel(state: QuestState): NpcDef | undefined {
  if (mirelTreating(state)) return at({ ...MIREL, storyAction: 'treat-patient' }, MIREL_TREATING, 'right');
  // 근원에서는 손님 동료로 따라오고(단계 3~7), 수련 어미가 쓰러진 뒤에는 샘가에 남아 있다(단계 8).
  if (springAt(state, 3, 7)) return at(MIREL, MIREL_AT_SPRING_PATH, 'up-right');
  if (springAt(state, 8)) return undefined;
  // 메인 3: 원장과 작별하는 동안에는 먼저 서문에 내려가 있다.
  if (mirelAtTownGate(state)) return undefined;
  return at(MIREL, MIREL_AFTER, 'down');
}

/** 5장 맵이면 그 맵의 사람들, 아니면 undefined (4장 배치를 그대로 쓴다). 9장에 마중 나간 사제와 10장의 자리 바꿈까지 담는다. */
export function chapterFiveNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  const residents = residentNpcs(state, map);
  if (!residents) return undefined;
  // 10장에 온 사람들과, 11장에 밤마다 들르는 손님, 16장의 며칠 전
  const casts = [whiteSpringCast(state, map), visitorCast(state, map), memoryCast(state, map)].filter(cast => cast !== undefined);
  const gone = leftForWhiteCart(state, map);
  const stand = casts.flatMap(cast => cast.stand).map(s => {
    const placed = at(CHAPTER_FIVE_CAST.find(d => d.id === s.id)!, s.at, s.facing);
    return s.storyAction ? { ...placed, storyAction: s.storyAction } : placed;
  });
  const moved = new Set<string>([...gone, ...casts.flatMap(cast => cast.away), ...stand.map(d => d.id)]);
  return [...residents.filter(d => !moved.has(d.id)), ...stand, ...casts.flatMap(cast => cast.extra)];
}

/** 5장의 이야기가 정한 자리 */
function residentNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  if (!CHAPTER_FIVE_MAPS.has(map)) return undefined;
  const step = lilyGateStep(state);
  if (step === undefined) return [];
  if (map === 'lily-pilgrim-road') return step <= 2 ? [{ ...LILY_PRIEST }] : [];
  if (map === WHITE_SPRING_HALL_ID || map === 'lily-herb-garden' || map === HOSPICE_WARD || map === HOSPICE_HERB_ROOM || map === HOSPICE_PRAYER_ROOM) return [];
  // 샘의 근원: 수련 어미가 쓰러진 뒤 미렐이 샘가에 무릎을 꿇고 숨을 고른다(단계 8).
  if (map === 'spring-source') return springAt(state, 8) ? [at({ ...MIREL, storyAction: 'spring-rest' }, MIREL_AT_SPRING, 'right')] : [];
  // 순례자 여관 안: 카운터 뒤의 안주인
  if (map === WHITE_SPRING_INN_ID) return [{ ...WHITE_SPRING_INNKEEPER }];
  if (map === 'white-spring-town') {
    const people = [{ ...HOSPICE_GATEKEEPER }, { ...WHITE_SPRING_OUTFITTER }];
    // 사제는 시온보다 먼저 성읍에 들어와 광장 우물가에서 쉰다.
    if (step >= 3) people.push(at(LILY_PRIEST, PRIEST_IN_TOWN, 'down-right'));
    // 메인 3의 끝: 해 질 녘 서문에서 미렐이 배웅한다.
    if (mirelAtTownGate(state)) people.push(at(MIREL, MIREL_AT_TOWN_GATE, 'right'));
    // 서브 1 「손등의 흰 꽃」의 테사 (story/chapterFiveSides.ts)
    people.push(...chapterFiveSideNpcs(map, cloudedSpringDone(state)));
    return people;
  }
  // 치유원 마당 (메인 3부터 검사 담당 수사가 동쪽 벽 아래에 선다)
  const mirel = hospiceMirel(state);
  const examiner = springPromiseStep(state) !== undefined ? [{ ...HOSPICE_EXAMINER }] : [];
  return [...(mirel ? [mirel] : []), { ...LILY_ABBESS }, ...examiner, ...PATIENTS_IN_LINE.map(p => ({ ...p })), ...(mirelTreating(state) ? [{ ...SEATED_PATIENT }] : [])];
}

// ---------------------------------------------------------------- 단계 몬스터

/** 순례 수레를 쫓는 물미끄럼이 셋 (단계 1): 수레 둘레 */
export const CART_CHASERS: readonly Point[] = [
  { x: PILGRIM_CART.x + 260, y: PILGRIM_CART.y - 120 },
  { x: PILGRIM_CART.x + 220, y: PILGRIM_CART.y + 170 },
  { x: PILGRIM_CART.x - 80, y: PILGRIM_CART.y + 260 },
];
export const CART_CHASER_LEVEL = 21;

export type ChapterFiveSpawn = MapEnemySpawn & { level: number; id: string };

/** 흐린 물에서 자라난 권속 셋 (메인 2 단계 3): 물풀 덩굴이 둘과 여울 두꺼비 하나 */
export const CLOUDED_FOE_KINDS = ['pondweed-creeper', 'pondweed-creeper', 'shoal-toad'] as const;
export const CLOUDED_FOE_LEVEL = 22;

export function chapterFiveSpawns(state: QuestState, map: MapId): ChapterFiveSpawn[] {
  if (map === 'lily-herb-garden') return chapterFiveSideSpawns(state, map);
  if (map === 'lily-pilgrim-road' && lilyGateStep(state) === 1) {
    return CART_CHASERS.map((p, i) => ({ key: 'shoal-glider', ...p, level: CART_CHASER_LEVEL, id: `cart-chaser-${i}` }));
  }
  if (map === 'spring-source' && springAt(state, 3)) {
    return CLOUDED_FOES.map((p, i) => ({ key: CLOUDED_FOE_KINDS[i]!, ...p, level: CLOUDED_FOE_LEVEL, id: `clouded-foe-${i}` }));
  }
  return [];
}

/**
 * 수레를 쫓는 무리(메인 1 단계 1)와 근원의 권속(메인 2 단계 3)은 단계 몬스터만 센다:
 * 길에 원래 사는 짐승을 잡아도 수레는 여전히 쫓기고, 근원 둘레의 짐승을 잡아도 길목은 그대로 막혀 있다.
 */
export function chapterFiveKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  if (storyFoe) return true;
  if (!chapterFiveSideKillCounts(state, map, storyFoe)) return false;
  if (map === 'lily-pilgrim-road') return lilyGateStep(state) !== 1;
  if (map === 'spring-source') return !springAt(state, 3);
  return true;
}

export function chapterFiveSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map === 'lily-herb-garden') return chapterFiveSideSpawnsAnyStep(map);
  if (map === 'lily-pilgrim-road') return [{ key: 'shoal-glider', ...CART_CHASERS[0]! }];
  // 수련 어미·봉오리·덩굴이
  if (map === 'spring-source') {
    return [
      { key: 'pondweed-creeper', ...CLOUDED_FOES[0]! }, { key: 'shoal-toad', ...CLOUDED_FOES[2]! },
      { key: 'lotus-mother', ...CLOUDED_FOES[2]! }, { key: 'lotus-bud', ...CLOUDED_FOES[2]! },
    ];
  }
  return [];
}

// ---------------------------------------------------------------- 살펴보는 자리

type SpotRow = { quest: typeof LILY_GATE_QUEST | typeof CLOUDED_SPRING_QUEST | typeof SPRING_PROMISE_QUEST; step: number; map: MapId; at: Interactable };
const SPOTS: readonly SpotRow[] = [
  { quest: LILY_GATE_QUEST, step: 0, map: 'white-spring-fork', at: { id: 'story-fork-signpost', x: WHITE_SPRING_SIGN.x, y: WHITE_SPRING_SIGN.y + 60, radius: 120, markerHeight: 150 } },
  { quest: LILY_GATE_QUEST, step: 4, map: 'white-spring-hospice', at: { id: 'story-hospice-healing', ...HEALING_WATCH, radius: 130, markerHeight: 120 } },
  { quest: CLOUDED_SPRING_QUEST, step: 1, map: HOSPICE_HERB_ROOM, at: { id: 'story-clouded-basin', x: CLOUDED_BASIN.x, y: CLOUDED_BASIN.y + 40, radius: 120, markerHeight: 110 } },
  ...SPRING_ROOTS.map((p, i): SpotRow => ({
    quest: CLOUDED_SPRING_QUEST, step: 4 + i, map: 'spring-source', at: { id: `story-spring-root-${i + 1}`, x: p.x, y: p.y + 40, radius: 130, markerHeight: 120 },
  })),
  { quest: SPRING_PROMISE_QUEST, step: 1, map: HOSPICE_WARD, at: { id: 'story-corner-bed', x: CORNER_BED.x, y: CORNER_BED.y + 70, radius: 130, markerHeight: 110 } },
];

export const CHAPTER_FIVE_SPOT_LABELS: Record<string, string> = {
  'story-fork-signpost': '◆ 하얀 샘 이정표',
  'story-hospice-healing': '◆ 줄의 맨 앞',
  'story-clouded-basin': '◆ 흐려진 샘물',
  'story-spring-root-1': '◆ 서쪽 물길의 뿌리',
  'story-spring-root-2': '◆ 동쪽 물길의 뿌리',
  'story-spring-root-3': '◆ 남동쪽 물길의 뿌리',
  'story-corner-bed': '◆ 구석 병상',
  ...CHAPTER_FIVE_SIDE_SPOT_LABELS,
  ...CHAPTER_SIX_SPOT_LABELS,
};

export function chapterFiveSpots(state: QuestState, map: MapId): Interactable[] {
  return SPOTS.filter((s) => {
    const progress = state[s.quest];
    return progress?.status === 'active' && s.map === map && s.step === (progress.step ?? 0);
  }).map(s => ({ ...s.at })).concat(chapterFiveSideSpots(state, map), chapterSixSpots(state, map));
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const mirel = (text: string): DialogueLine => ({ speaker: '미렐', portrait: 'mirel', text });
const abbess = (text: string): DialogueLine => ({ speaker: '수녀 원장', portrait: 'lily-abbess', text });
const priest = (text: string): DialogueLine => ({ speaker: '순례 사제', portrait: 'lily-priest', text });
const gatekeeper = (text: string): DialogueLine => ({ speaker: '치유원 문지기', portrait: 'hospice-gatekeeper', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 안주인', portrait: 'white-spring-innkeeper', text });
const outfitter = (text: string): DialogueLine => ({ speaker: '용품점 장인', portrait: 'white-spring-outfitter', text });
const patient = (id: HospicePatientId, text: string): DialogueLine => ({
  speaker: id === 'hospice-patient-seated' ? '환자' : '순례자', portrait: id, text,
});
const examiner = (text: string): DialogueLine => ({ speaker: '검사 담당 수사', portrait: 'hospice-examiner', text });

export const CHAPTER_FIVE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-fork-signpost': [
    scene('하얀 샘 갈림길', '행렬의 바퀴 자국이 북동쪽 길로 멀어진다. 모닥불 자리에는 재만 남았다.'),
    scene('하얀 샘 갈림길', '남동쪽 이정표에는 「하얀 샘」이라는 글씨 아래 작은 백합 하나가 새겨져 있다. 누군가 그 꽃잎을 손으로 여러 번 쓸어 반들반들하다.'),
    hero('(라젠이 말했지. 미렐 님은 지금도 하얀 샘 치유원에 있다고.)'),
    hero('(에일라 선생님 쪽지도 아직 품에 있어. 창조의 권능을 가진 치유사를 찾으라고… 검사는 절대 받지 말라고.)'),
    hero('(리네아. 조금만 더 기다려.)'),
    scene('하얀 샘 갈림길', '시온은 혼자 남동쪽 길로 걸음을 옮겼다. 길 저편에서 바퀴 삐걱이는 소리와 사람 외침이 바람에 실려 온다.'),
  ],
  'story-hospice-healing': [
    scene('하얀 샘 치유원', '줄의 맨 앞에서 흰 옷의 젊은 치유사가 무릎을 꿇고 앉은 사람의 손을 감싼다. 손바닥 사이로 흰 빛이 꽃잎처럼 번진다.'),
    scene('하얀 샘 치유원', '열이 끓던 아이의 숨이 고르게 잦아든다. 아이의 어머니가 그 자리에 주저앉아 운다. 치유사는 웃으며 다음 사람을 부른다.'),
    scene('하얀 샘 치유원', '또 한 사람. 또 한 사람. 열 번째 사람에게 손을 얹고 일어서던 치유사의 무릎이 꺾였다.'),
    abbess('미렐!'),
    scene('하얀 샘 치유원', '늙은 수녀가 달려와 치유사를 붙잡는다.'),
    abbess('미렐, 오늘은 거기까지.'),
    mirel('…한 사람만 더요. 저 아이는 오늘 밤을 못 넘겨요.'),
    abbess('그 아이는 내가 밤새 지키마. 너는 물부터 마셔.'),
    hero('(이 사람이… 미렐 님.)'),
  ],
  'story-clouded-basin': [
    scene('하얀 샘 치유원', '약초실의 돌 대야에 오늘 아침 떠 온 샘물이 담겨 있다. 맑아야 할 물이 우유를 탄 듯 뿌옇다.'),
    scene('하얀 샘 치유원', '바닥에 검은 실 같은 것이 엉켜 가라앉아 있다. 손가락으로 건드리자 뿌리털처럼 꿈틀하고 오므라든다.'),
    scene('하얀 샘 치유원', '수면에는 금빛 가루가 얇게 떠 있다. 달큰한 꽃 냄새가 코를 찌른다.'),
    hero('(꽃가루…? 물속에서 뭔가 자라고 있어.)'),
  ],
  'story-spring-root-1': [
    scene('샘의 근원', '서쪽 물길 바닥에 팔뚝만 한 검은 뿌리가 박혀 있다. 뿌리 둘레의 물만 유난히 뿌옇다.'),
    scene('샘의 근원', '뿌리는 물길을 거슬러 연못 한가운데 쪽으로 길게 이어져 있다.'),
    mirel('…이거, 살아 있어요. 물을 빨아들이고 뭔가를 대신 내보내고 있어요.'),
  ],
  'story-spring-root-2': [
    scene('샘의 근원', '동쪽 물길의 뿌리 끝에 주먹만 한 분홍 봉오리가 달려 있다. 숨을 쉬듯 조금씩 부풀었다 오므라든다.'),
    scene('샘의 근원', '시온이 칼끝으로 베자 봉오리 속에서 덜 자란 덩굴 한 줄기가 흘러나와 녹아내렸다.'),
    mirel('피기 전에 베어야 해요. 피면… 저런 게 기어 나와요.'),
  ],
  'story-spring-root-3': [
    scene('샘의 근원', '남동쪽 물길의 뿌리를 따라 연못가에 이르자, 연못 한가운데 수레바퀴보다 큰 수련 꽃이 떠 있다.'),
    scene('샘의 근원', '꽃잎이 천천히 열렸다 닫힌다. 열릴 때마다 금빛 가루가 물 위로 흩날린다.'),
    mirel('…저게 물을 흐리고 있었어요. 지는 게 싫어서, 피고 또 피고….'),
    hero('미렐 님은 뒤에 계세요.'),
    mirel('네. 저는 여기 있을게요. 꽃잎을 오므리면 칼이 안 들어가요. 봉오리부터요, 하나도 남기지 말고!'),
  ],
  'story-corner-bed': [
    scene('하얀 샘 치유원', '병실 안쪽 침상에 마른 사내가 누워 있다. 이불 위에 얹은 손이 잿빛으로 가늘다.'),
    scene('하얀 샘 치유원', '사내가 눈을 반쯤 뜨고, 문 쪽을 한 번 살핀 뒤 낮게 중얼거린다.'),
    scene('구석 병상의 사내', '…나도 받았지. 그 뒤로 영 기운이 안 나.'),
    scene('하얀 샘 치유원', '병실 한쪽에서 이불이 바스락거린다. 사내는 다시 눈을 감았다.'),
    hero('(…검사를 받고 나서?)'),
  ],
  // 서브 1·2 (story/chapterFiveSides.ts)
  ...CHAPTER_FIVE_SIDE_INSPECTIONS,
  // 6장 (story/chapterSix.ts)
  ...CHAPTER_SIX_INSPECTIONS,
};

// ---------------------------------------------------------------- 평소 대사

/** 5장 사람과 이야기했을 때 (퀘스트가 맡지 않는 말). 아니면 undefined */
export function chapterFiveDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = lilyGateStep(state);
  if (step === undefined) return undefined;
  const done = step === Infinity;
  // 서브의 말: 테사는 늘, 미렐과 원장은 메인 3이 진행 중이 아닐 때(서브를 마친 뒤의 말이 메인을 마친 뒤의 말보다 나중 일이다)
  const promise = springPromiseStep(state);
  const side = chapterFiveSideDialogue(npc, state);
  if (side && (npc === 'tessa' || promise === undefined || promise === Infinity)) return side;
  if (promise !== undefined) {
    const lines = springPromiseDialogue(npc, promise);
    if (lines) return lines;
  }
  const spring = cloudedSpringStep(state);
  if (spring !== undefined) {
    const lines = cloudedSpringDialogue(npc, spring);
    if (lines) return lines;
  }
  switch (npc) {
    case 'lily-priest':
      if (step <= 2) return [priest('수레 안에는 앓는 순례자가 셋이오. 저것들이 물러나기만 하면 되는데…')];
      return [priest(done ? '미렐 님을 만났다니 다행이오. 우리 수레의 셋도 오늘은 편히 누웠다오.' : '증표는 문지기에게 보이시오. 나는 여기서 숨 좀 돌리고 올라가리다.')];
    case 'hospice-gatekeeper':
      if (step < 3) return [gatekeeper('외부인은 들어갈 수 없습니다. 수도회의 증표가 있으면 모를까.')];
      return [gatekeeper(done ? '미렐 님을 너무 오래 붙잡지는 말아 주십시오. 요즘 낯빛이 안 좋으십니다.' : '증표 확인했습니다. 마당으로 오르시지요.')];
    case 'white-spring-innkeeper':
      return [innkeeper(done ? '먼 데서 오셨지요. 방은 좁아도 이불은 따뜻해요. 쉬었다 가요.' : '순례자 여관이에요. 치유원 줄이 길어서, 다들 여기서 며칠씩 묵고 올라가요.')];
    case 'white-spring-outfitter':
      return [outfitter(done
        ? '먼 길 오시느라 칼날도 갑옷도 꽤 닳았군요. 약초든 장비 손질이든 편히 맡기세요.'
        : '어서 오세요. 순례길 여행 물품도 갖추고 있고, 이가 나간 칼날이나 닳은 가죽도 손봐 드립니다.')];
    case 'lily-abbess':
      if (mirelTreating(state)) return [abbess('줄은 저 끝까지예요. 기다리실 분은 저 그늘에서 기다려 주세요.')];
      return [abbess(done ? '미렐은 오늘도 아침을 걸렀답니다. 말을 걸 거면 이 빵이라도 좀 쥐여 주세요.' : '미렐에게 할 말이 있으면 짧게 해 주세요. 오늘은 이미 넘치게 썼답니다.')];
    case 'mirel':
      if (mirelTreating(state)) return [mirel('조금만 기다려 주세요. 이분 다음에 바로 볼게요.')];
      return done
        ? [mirel('리네아 씨 이야기, 더 들려주세요. 편지가 있다고 하셨죠?'), { speaker: '시온', portrait: 'hero-neutral', text: '네, 품에 잘 챙겨 왔어요. 잠깐 시간 되실 때 보여 드릴게요.' }]
        : [mirel('저를 찾아오셨다고요? 앉으세요. 물 한 잔 드릴게요.')];
    case 'hospice-patient-a':
      return [patient(npc, '사흘을 걸어 왔어요. 미렐 님 손이 닿으면 다 낫는대요.')];
    case 'hospice-patient-b':
      return [patient(npc, '해 뜨기 전부터 줄을 섰어요. 다리는 뻐근하지만, 여기서 기다리는 것만으로 마음이 놓이네요.')];
    case 'hospice-patient-c':
      return [patient(npc, '물 한 모금 나눠 마시면서 기다리고 있어요. 안쪽 분들도 금방 나으실 거라고 하시더라고요.')];
    case 'hospice-patient-seated':
      return [patient(npc, '…따뜻해요. 손이 닿은 데부터.')];
    case 'hospice-examiner':
      return [examiner('백합 수도회에서 몸 안의 흐름을 살피는 일을 맡고 있습니다.')];
    default: return undefined;
  }
}

/** 「흐려진 샘」 동안과 그 뒤의 평소 대사 (퀘스트가 맡지 않는 말). 이 사람이 메인 1의 말을 그대로 하면 undefined */
function cloudedSpringDialogue(npc: NpcId, step: number): DialogueLine[] | undefined {
  const done = step === Infinity;
  switch (npc) {
    case 'mirel':
      if (done) return [mirel('샘물이 맑아지니 손끝이 한결 가벼워요. 리네아 씨 편지랑 쪽지, 오늘 밤에 한 번 더 읽어 볼게요.')];
      if (step >= 3 && step <= 7) return [mirel('샘의 근원은 이 길 위예요. 제가 뒤에서 따라갈게요.')];
      if (step === 8) return [mirel('…조금만요. 숨 좀 고르고요.')];
      return undefined;
    case 'lily-abbess':
      if (done) return [abbess('물이 맑아졌다지요. 고마워요. 미렐이 이번엔 제 발로 걸어 돌아왔네요.')];
      return undefined;
    case 'hospice-patient-a':
      return [patient(npc, done ? '오늘 샘물은 맑대요. 미렐 님 손끝이 다시 환해졌어요.' : '요즘 샘물이 뿌옇대요. 어제는 미렐 님이 쓰러지실 뻔했다던데… 그래도 오늘 또 나오시겠지요.')];
    case 'hospice-patient-b':
      return [patient(npc, done ? '물 냄새부터 달라졌어요. 누가 샘까지 다녀왔다던데, 정말 고마운 분이네요.' : '물을 떠다 마셨는데 어제랑 맛이 다르더라고요. 샘 쪽에 무슨 일이라도 생긴 걸까요?')];
    case 'hospice-patient-c':
      return [patient(npc, done ? '줄이 어제보다 훨씬 빨리 줄어요. 미렐 님 얼굴빛도 한결 나아 보이시네요.' : '원장님이 미렐 님 쉬셔야 한다고 말리시던데, 미렐 님은 끝까지 보겠다고 하시더라고요.')];
    default: return undefined;
  }
}

/** 「하얀 샘의 약속」 동안과 그 뒤(5장 끝)의 평소 대사 (퀘스트가 맡지 않는 말). 이 사람이 앞의 말을 그대로 하면 undefined */
function springPromiseDialogue(npc: NpcId, step: number): DialogueLine[] | undefined {
  const done = step === Infinity;
  switch (npc) {
    case 'hospice-examiner':
      return [examiner(done || step >= 1
        ? '마음이 바뀌시면 언제든 말씀하십시오. 억지로 권하지는 않습니다.'
        : '아프신 분 곁에 계신 분들도 다들 받으십니다. 몸 안의 흐름을 보는 것뿐입니다.')];
    case 'mirel':
      if (done) return [mirel('창가 자리에 새 이불을 깔아 뒀어요. 리네아 씨, 햇볕 좋아하세요?'), { speaker: '시온', portrait: 'hero-neutral', text: '네, 창가에 앉아 있는 걸 참 좋아해요. 분명 기뻐할 거예요.' }];
      if (step === 6) return [mirel('원장님께 인사하고 오세요. 저는 서문에서 기다리고 있을게요.')];
      if (step === 7) return [mirel('…해가 지네요. 로웬은 저쪽이죠?'), { speaker: '시온', portrait: 'hero-neutral', text: '네, 고개 너머 저쪽이에요. 곧 리네아 데리고 다시 올게요.' }];
      if (step === 2 || step === 5) return undefined;
      return [mirel('저는 오늘도 줄 끝까지 볼 거예요. 그래도 원장님 말씀대로 물은 꼬박꼬박 마실게요.')];
    case 'lily-abbess':
      if (done) return [abbess('리네아라는 아이가 오면 제가 먼저 맞아 줄게요. 미렐은 줄에서 손을 못 뗄 테니까요.')];
      if (step === 7) return [abbess('미렐은 벌써 서문으로 내려갔어요. 늦기 전에 작별 인사하고 길을 나서세요.')];
      return undefined;
    case 'lily-priest':
      if (done || step >= 5) return [priest('강 건너 나루에서 하얀 샘까지, 수레는 내가 맡으리다. 그 아이는 누워서만 오면 되오.')];
      return undefined;
    case 'hospice-gatekeeper':
      if (done) return [gatekeeper('증표를 가진 분과 그 일행은 줄을 서지 않고 들어오시면 됩니다.')];
      return undefined;
    case 'hospice-patient-a':
      return [patient(npc, done ? '먼 데서 아픈 아이를 데려온다지요? 미렐 님이 창가 자리를 비워 두셨대요.' : '검사요? 저도 받으라던데… 몸 안의 흐름을 본다나요. 아프지는 않대요.')];
    case 'hospice-patient-b':
      return [patient(npc, done ? '그 아이를 고개 너머에서 데려온다지요. 무사히 도착했으면 좋겠어요, 여기 볕이 참 따뜻하거든요.' : '저 수사님은 어제부터 마당을 도시는 것 같더라고요. 억지로 시키진 않으시던데요.')];
    case 'hospice-patient-c':
      return [patient(npc, done ? '아픈 친구를 여기로 데려온다지요? 미렐 님이 새 이불을 햇볕에 널어 두시던데요.' : '저는 그냥 미렐 님 차례만 기다릴래요. 복잡한 검사는 왠지 떨려서요.')];
    default: return undefined;
  }
}
