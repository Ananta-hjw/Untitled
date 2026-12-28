import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

/**
 * 13장 「받침돌 하나」 (docs/story-part3.md 제13장)의 퀘스트 단계만 읽는다.
 * 순환 참조를 막기 위해 앞 장·월드·무대·사건 모듈은 이 파일만 가져다 진행 상태를 묻는다.
 */
export const KNOCK_QUEST = 'knock-in-stone' as const;
export const KEYSTONE_QUEST = 'keystone' as const;
export const WEARER_QUEST = 'stone-wearer' as const;
export const TOWER_QUEST = 'stone-tower' as const;

/** 메인 1 「돌 속의 두드림」: 0 카이렌(광장) · 1 금 간 벽 · 2 두드림 · 3 틈 너머 · 4 언덕이 움직인다 · 5 카이렌 */
export const knockStep = (state: QuestState): number | undefined => questStep(state, KNOCK_QUEST);
/** 메인 2 「받침돌 하나」: 0 석공 · 1 결 읽기 · 2 카이렌 · 3 토마 · 4 브람(파쇄 일격) · 5 금 간 벽 깨기 · 6 석공 */
export const keystoneStep = (state: QuestState): number | undefined => questStep(state, KEYSTONE_QUEST);
/** 메인 3 「돌을 껴입는 자」: 0 카이렌(갱도) · 1 천장이 버티는 동안 · 2 늙은 석공 · 3 보스 · 4 발톱 자국 · 5 카이렌(해 질 녘) · 6 문지기 */
export const wearerStep = (state: QuestState): number | undefined => questStep(state, WEARER_QUEST);
/** 서브 「돌탑 내기」: 0 돌탑 쌓기 · 1 늙은 석공 */
export const towerStep = (state: QuestState): number | undefined => questStep(state, TOWER_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterThirteenStarted = (state: QuestState): boolean => knockStep(state) !== undefined;
export const chapterThirteenDone = (state: QuestState): boolean => wearerStep(state) === Infinity;

/** 바위 협곡으로 가는 길이 열렸다: 카이렌과 출발한 뒤부터 */
export const gorgeOpen = (state: QuestState): boolean => between(knockStep(state), 1, Infinity);
/** 카이렌, 이리스, 석공이 그라벤을 떠나 협곡에 나와 있다: 출발부터 이튿날 아침 돌아올 때까지 */
export const partyAtGorge = (state: QuestState): boolean => gorgeOpen(state) && (wearerStep(state) ?? 0) < 6;
/** 옛 갱도의 금 간 벽을 깼다 */
export const mineOpen = (state: QuestState): boolean => between(keystoneStep(state), 6, Infinity);
/** 갇힌 석공들이 나왔다 */
export const masonsFree = (state: QuestState): boolean => between(wearerStep(state), 2, Infinity);

/** 돌 언덕이 몸을 일으킨 짧은 싸움 (메인 1 단계 4) */
export const hillStirs = (state: QuestState): boolean => knockStep(state) === 4;
/** 카이렌이 천장을 받치는 동안 (메인 3 단계 1) */
export const ceilingHeld = (state: QuestState): boolean => wearerStep(state) === 1;
/** 돌을 껴입는 자와 싸울 차례 (메인 3 단계 3) */
export const stoneCladActive = (state: QuestState): boolean => wearerStep(state) === 3;
/** 돌을 다 잃은 놈이 빈터에 쓰러져 있다 (단계 4~5. 이튿날에는 치웠다) */
export const stoneCladFallen = (state: QuestState): boolean => between(wearerStep(state), 4, 5);
/** 싸움이 끝난 날 해 질 녘 (메인 3 단계 5) */
export const gorgeDusk = (state: QuestState): boolean => wearerStep(state) === 5;
