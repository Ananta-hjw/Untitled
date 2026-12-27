import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

/**
 * 12장 「벽 안쪽의 하루」 (docs/story-part3.md 제12장)의 퀘스트 단계만 읽는다.
 * 순환 참조를 막기 위해 앞 장·월드·무대 모듈은 이 파일만 가져다 진행 상태를 묻는다.
 */
export const TOKEN_QUEST = 'seventh-token' as const;
export const ROSTER_QUEST = 'outer-roster' as const;
export const CURFEW_QUEST = 'ten-bells' as const;
export const SOCK_QUEST = 'ninth-sock' as const;
export const PIO_SPAR_QUEST = 'pio-spar' as const;

/** 메인 1 「제 발로 걷는 날」: 0 다친 기사 · 1 서기관(제7조 증표) · 2 이리스(낮의 종탑 거리) · 3 첫 현상금(벽 밑 길) · 4 이리스(보고) */
export const tokenStep = (state: QuestState): number | undefined => questStep(state, TOKEN_QUEST);
/** 메인 2 「벽 밖의 명부」: 0 브람 재회 · 1 오르사 · 2 빈칸 채우기 · 3 서기관(접수) · 4 두 군데의 틈 · 5 오르사 */
export const rosterStep = (state: QuestState): number | undefined => questStep(state, ROSTER_QUEST);
/** 메인 3 「종이 열 번 울리면」: 0 이리스(해 질 녘) · 1 달라진 것 찾기(통금 밤) · 2 성벽 위 전망 · 3 종탑 위 · 4 카이렌(아침) */
export const curfewStep = (state: QuestState): number | undefined => questStep(state, CURFEW_QUEST);
/** 서브 1 「아홉 번째 양말」: 0 숙소 규칙판 · 1 카이렌 · 2 지친 기사 */
export const sockStep = (state: QuestState): number | undefined => questStep(state, SOCK_QUEST);
/** 서브 2 「피오와의 겨루기」: 0 목검 받아내기 · 1 피오 */
export const pioSparStep = (state: QuestState): number | undefined => questStep(state, PIO_SPAR_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterTwelveStarted = (state: QuestState): boolean => tokenStep(state) !== undefined;
export const chapterTwelveDone = (state: QuestState): boolean => curfewStep(state) === Infinity;

/** 종탑 거리가 열렸다: 메인 1 단계 1(서기관에게 증표 받으러 갈 때)부터 */
export const grabenStreetOpen = (state: QuestState): boolean => between(tokenStep(state), 1, Infinity);
/** 성벽 밖 야영지가 열렸다: 메인 2 시작부터 */
export const grabenCampOpen = (state: QuestState): boolean => rosterStep(state) !== undefined;
/** 현상금 게시판(나머지 의뢰)이 열렸다: 메인 1 완료부터 */
export const bountyBoardOpen = (state: QuestState): boolean => tokenStep(state) === Infinity;
/** 야영지 둘레 현상금(5·6번)과 야영지 휴식이 열렸다: 메인 2 완료부터 */
export const campBountiesOpen = (state: QuestState): boolean => rosterStep(state) === Infinity;

/** 첫 현상금(메인 1 단계 3) 동안 벽 밑 길에서 이리스가 함께 싸운다 */
export const firstBountyActive = (state: QuestState): boolean => tokenStep(state) === 3;
/** 메인 2 「두 군데의 틈」 버티기 단계 */
export const twoGapsActive = (state: QuestState): boolean => rosterStep(state) === 4;
/** 메인 2 버티기 동안 브람이 손님 동료로 함께 싸운다 */
export const bramGuardsCamp = (state: QuestState): boolean => twoGapsActive(state);
/** 서브 「피오와의 겨루기」 진행 단계 */
export const pioSparActive = (state: QuestState): boolean => pioSparStep(state) === 0;

/** 메인 3 해 질 녘 (종탑 거리에서 이리스와 만나기 직전) */
export const curfewDusk = (state: QuestState): boolean => curfewStep(state) === 0;
/** 메인 3 통금 밤 (달라진 다섯 곳 · 성벽 위 · 종탑 위) */
export const curfewNight = (state: QuestState): boolean => between(curfewStep(state), 1, 3);
