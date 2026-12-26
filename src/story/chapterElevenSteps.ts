import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

/**
 * 11장 「법이 새겨진 도시」 (docs/story-part3.md 제11장)의 퀘스트 단계만 읽는다. 앞 장의 모듈이 11장 이야기를 통째로
 * 끌어오지 않고 진행만 물을 수 있게 따로 둔다. 사람·자리·대사는 story/chapterEleven.ts에 있다.
 */
export const VISITOR_QUEST = 'ward-visitor' as const;
export const PATROL_QUEST = 'wall-patrol' as const;
export const GATE_QUEST = 'carved-gate' as const;
export const REPLY_QUEST = 'grandma-reply' as const;

/** 메인 1 「잠든 병실의 손님」: 0 리네아 · 1 약초실의 물병 · 2 병실의 손님 · 3 새벽의 미렐 · 4 기도실의 천사 · 5 리네아의 배웅 */
export const visitorStep = (state: QuestState): number | undefined => questStep(state, VISITOR_QUEST);
/** 메인 2 「벽 밑의 순찰병」: 0 협곡 비탈 · 1 끊긴 발자국 · 2 마물 · 3 이리스 · 4 거울 신호 · 5 모닥불 · 6 카이렌 · 7 방패선 · 8 카이렌 */
export const patrolStep = (state: QuestState): number | undefined => questStep(state, PATROL_QUEST);
/** 메인 3 「새겨진 문」: 0 문지기 · 1 조항 고르기 · 2 닳은 끝 줄 · 3 숙소의 밤, 이리스 */
export const gateStep = (state: QuestState): number | undefined => questStep(state, GATE_QUEST);
/** 서브 「할머니의 답장」: 0 석공 · 1 돌 글자 맞추기 · 2 석공 */
export const replyStep = (state: QuestState): number | undefined => questStep(state, REPLY_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterElevenDone = (state: QuestState): boolean => gateStep(state) === Infinity;
/** 모두 잠든 병실의 밤 (물병을 채우러 간 때부터 낯선 이가 물러날 때까지) */
export const visitorNight = (state: QuestState): boolean => between(visitorStep(state), 1, 2);
/** 낯선 이가 리네아의 침상 곁에 서 있다 */
export const visitorHere = (state: QuestState): boolean => visitorStep(state) === 2;
/** 리네아가 잠들어 있다 (그날 밤과 이튿날 새벽) */
export const lineaSleeps = (state: QuestState): boolean => between(visitorStep(state), 1, 4);
/** 협곡의 비탈이 식어 바위 고원으로 오를 수 있다 */
export const slopeCooled = (state: QuestState): boolean => patrolStep(state) !== undefined;
export const plateauOpen = (state: QuestState): boolean => between(patrolStep(state), 1, Infinity);
/** 순찰조가 벽 밑 길에 있는 동안 (맵의 마물 대신 이야기의 마물만 나온다) */
export const patrolOnPlateau = (state: QuestState): boolean => between(patrolStep(state), 1, 8);
/** 순찰조의 모닥불을 피운 밤 */
export const patrolNight = (state: QuestState): boolean => patrolStep(state) === 5;
export const shieldLineActive = (state: QuestState): boolean => patrolStep(state) === 7;
/** 이리스가 함께 싸우는 동안 */
export const irisFightsAlong = (state: QuestState): boolean => patrolStep(state) === 2 || shieldLineActive(state);
/** 그라벤의 성문이 열렸다 */
export const grabenGateOpen = (state: QuestState): boolean => between(gateStep(state), 2, Infinity);
/** 숙소에서 보내는 첫 밤 */
export const barracksNight = (state: QuestState): boolean => gateStep(state) === 3;
