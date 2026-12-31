import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

/**
 * 16장 「참새 세 마리」의 진행만 읽는다 (docs/story-part4.md 제16장).
 * 앞 장의 모듈이 사람 자리와 밤낮을 물을 때 16장의 대사 전체를 불러오지 않게 떼어 둔다(story/chapterSixteen.ts).
 */
export const SPARROW_QUEST = 'three-sparrows' as const;
export const LINES_QUEST = 'three-lines' as const;
export const GULLY_QUEST = 'blocked-gully' as const;
export const ROUTE_QUEST = 'faster-route' as const;
export const WATER_QUEST = 'pail-and-half' as const;

/** 메인 1 「참새 세 마리」: 0 서기관 · 1 편지 읽기 · 2 겹쳐 보기 · 3 병실의 기억 · 4 이리스 */
export const sparrowStep = (state: QuestState): number | undefined => questStep(state, SPARROW_QUEST);
/** 메인 2 「세 줄이 만나는 곳」: 0 라젠 · 1 소식 값 · 2 저녁의 요른 · 3 지도 위의 세 줄 · 4 숙소의 카이렌 */
export const linesStep = (state: QuestState): number | undefined => questStep(state, LINES_QUEST);
/** 메인 3 「막힘」: 0 모닥불의 이리스 · 1 돌 더미 · 2 따라 걷기 · 3 신발 자국 · 4 구르는 비탈 · 5 끊긴 계단 · 6 숙소의 카이렌 */
export const gullyStep = (state: QuestState): number | undefined => questStep(state, GULLY_QUEST);
/** 서브 「반나절보다 빠른 길」: 0 여섯 통의 길 짜기 · 1 서기관 */
export const routeStep = (state: QuestState): number | undefined => questStep(state, ROUTE_QUEST);
/** 서브 「물 한 통 반」: 0 물통 지고 오르기 · 1 한나 */
export const waterStep = (state: QuestState): number | undefined => questStep(state, WATER_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterSixteenStarted = (state: QuestState): boolean => sparrowStep(state) !== undefined;
export const chapterSixteenDone = (state: QuestState): boolean => gullyStep(state) === Infinity;

/** 하얀 샘 병실의 며칠 전을 보는 동안 (시온은 그 자리에 없다) */
export const wardMemory = (state: QuestState): boolean => sparrowStep(state) === 3;
/** 이리스가 숙소 창가에 있다: 편지를 읽고 겹쳐 보고 이야기를 마칠 때까지 */
export const irisWithLetter = (state: QuestState): boolean => between(sparrowStep(state), 0, 4);
/** 해받이 마을에서 보내는 하룻밤 */
export const jornVisit = (state: QuestState): boolean => between(linesStep(state), 2, 3);
export const jornDusk = (state: QuestState): boolean => linesStep(state) === 2;
/** 카이렌이 숙소에서 기다린다: 순찰 허락을 받을 때와, 계단을 물을 때 */
export const kairenAtDesk = (state: QuestState): boolean => linesStep(state) === 4 || gullyStep(state) === 6;
/** 순찰을 도는 하룻밤: 저녁의 모닥불부터 끊긴 계단까지 */
export const nightPatrol = (state: QuestState): boolean => between(gullyStep(state), 0, 5);
/** 벽 밑 길의 저녁 (돌 더미를 열 때까지) */
export const patrolSupper = (state: QuestState): boolean => between(gullyStep(state), 0, 1);
/** 마른 물골의 입구가 열려 있다 */
export const gullyOpen = (state: QuestState): boolean => between(gullyStep(state), 2, Infinity);
/** 마른 물골의 밤 */
export const gullyNight = (state: QuestState): boolean => between(gullyStep(state), 2, 5);
export const followActive = (state: QuestState): boolean => gullyStep(state) === 2;
export const slopeActive = (state: QuestState): boolean => gullyStep(state) === 4;
/** 이리스가 종탑 거리나 숙소의 제 자리에 없다 (16장이 따로 세운다) */
export const irisOnLeave = (state: QuestState): boolean =>
  irisWithLetter(state) || between(linesStep(state), 0, 4) || between(gullyStep(state), 0, 6);
