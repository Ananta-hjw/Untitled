import { questStep } from './chapterSixParts.ts';
import type { QuestState } from './quests.ts';

/**
 * 15장 「반나절」 (docs/story-part3.md 제15장)의 퀘스트 단계만 읽는다.
 * 순환 참조를 막기 위해 앞 장·월드·무대·사건 모듈은 이 파일만 가져다 진행 상태를 묻는다.
 */
export const BEACON_QUEST = 'dark-beacon' as const;
export const CELLAR_QUEST = 'cellar-people' as const;
export const DAYS_QUEST = 'three-days' as const;
export const MIRROR_QUEST = 'bent-mirror' as const;
export const SIGNALER_QUEST = 'little-signaler' as const;

/** 메인 1 「꺼진 신호대」: 0 숙소의 카이렌 · 1 꺼진 불 읽기 · 2 지붕 위의 떼 · 3 창고 문 · 4 문 앞의 이리스 */
export const beaconStep = (state: QuestState): number | undefined => questStep(state, BEACON_QUEST);
/** 메인 2 「창고 안의 사람들」: 0 요른 · 1 노라 · 2 눈 돌리기 · 3 신호대로 가는 요른 */
export const cellarStep = (state: QuestState): number | undefined => questStep(state, CELLAR_QUEST);
/** 메인 3 「사흘과 반나절」: 0 벽을 내려온 자 · 1 그날 밤의 국 · 2 서기관 · 3 사흘이 걸린 길 · 4 숙소의 카이렌 */
export const daysStep = (state: QuestState): number | undefined => questStep(state, DAYS_QUEST);
/** 서브 「휜 거울 펴기」: 0 휜 거울 · 1 요른 */
export const mirrorStep = (state: QuestState): number | undefined => questStep(state, MIRROR_QUEST);
/** 서브 「꼬마 신호지기」: 0 신호대의 노라 · 1 노라 */
export const signalerStep = (state: QuestState): number | undefined => questStep(state, SIGNALER_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterFifteenStarted = (state: QuestState): boolean => beaconStep(state) !== undefined;
export const chapterFifteenDone = (state: QuestState): boolean => daysStep(state) === Infinity;

/** 떠나기 전의 숙소: 카이렌과 이리스가 채비를 마쳤다 */
export const beforeDeparture = (state: QuestState): boolean => beaconStep(state) === 0;
/** 해받이 마을을 구하는 하루: 그라벤을 떠난 뒤부터 그날 밤의 국까지 */
export const villageRescue = (state: QuestState): boolean =>
  between(beaconStep(state), 1, 4) || between(cellarStep(state), 0, 3) || between(daysStep(state), 0, 1);
/** 카이렌이 광장에 없다: 채비부터 숙소 규칙판에 새 줄을 적을 때까지 */
export const kairenAway = (state: QuestState): boolean => chapterFifteenStarted(state) && !chapterFifteenDone(state);
/** 이리스가 종탑 거리에 없다 */
export const irisAway = (state: QuestState): boolean => beforeDeparture(state) || villageRescue(state);

/** 해 뜰 때의 마을 (창고 문을 열 때까지) */
export const rescueDawn = (state: QuestState): boolean => between(beaconStep(state), 1, 4);
/** 「지붕 위의 떼」와 싸울 차례 */
export const swarmActive = (state: QuestState): boolean => beaconStep(state) === 2;
/** 창고 문이 열려 있다 */
export const cellarOpen = (state: QuestState): boolean => between(beaconStep(state), 4, Infinity);
/** 거울로 놈의 눈을 돌리며 사람들을 건너보낼 차례 */
export const eyeTurnActive = (state: QuestState): boolean => cellarStep(state) === 2;
/** 놈이 절벽에 붙어 마을을 내려다보고 있다 */
export const watcherOnCliff = (state: QuestState): boolean => between(cellarStep(state), 2, 3);
/** 보스와 싸울 해 질 녘 */
export const descenderActive = (state: QuestState): boolean => daysStep(state) === 0;
/** 불이 다시 켜진 그날 밤 */
export const reliefNight = (state: QuestState): boolean => daysStep(state) === 1;
/** 마을이 다시 평소로 돌아왔다 */
export const villageRestored = (state: QuestState): boolean => between(daysStep(state), 2, Infinity);
/** 밭의 셋째 거울이 휘어 있다 (서브 「휜 거울 펴기」를 마치기 전까지) */
export const mirrorBent = (state: QuestState): boolean => chapterFifteenStarted(state) && !between(mirrorStep(state), 1, Infinity);
