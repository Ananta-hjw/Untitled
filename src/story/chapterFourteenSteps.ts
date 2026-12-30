import { questStep } from './chapterSixParts.ts';
import { beforeDeparture, chapterFifteenStarted } from './chapterFifteenSteps.ts';
import { wearerStep } from './chapterThirteenSteps.ts';
import { curfewNight } from './chapterTwelveSteps.ts';
import type { QuestState } from './quests.ts';

/**
 * 14장 「반만 읽은 편지」 (docs/story-part3.md 제14장)의 퀘스트 단계만 읽는다.
 * 순환 참조를 막기 위해 앞 장·월드·무대·사건 모듈은 이 파일만 가져다 진행 상태를 묻는다.
 */
export const GUEST_QUEST = 'leaning-guest' as const;
export const SUN_QUEST = 'sun-village' as const;
export const LETTER_QUEST = 'half-read-letter' as const;
export const PARCEL_QUEST = 'sealed-parcel' as const;
export const LADLE_QUEST = 'ladle-and-half' as const;

/** 메인 1 「벽에 기댄 손님」: 0 성문 밖의 라젠 · 1 두 사람의 보증 · 2 광장의 라젠(첫 줄) · 3 이리스(편지) · 4 카이렌(휴가) */
export const guestStep = (state: QuestState): number | undefined => questStep(state, GUEST_QUEST);
/** 메인 2 「해받이 마을」: 0 요른 · 1 거울 밭의 이리스 · 2 저녁상 · 3 불빛 말 · 4 덧문이 열리는 동안 · 5 노라(글자 노래) · 6 옛 돌 · 7 어귀의 이리스 */
export const sunStep = (state: QuestState): number | undefined => questStep(state, SUN_QUEST);
/** 메인 3 「반만 읽은 편지」: 0 거리의 라젠 · 1 옛 글자 · 2 라젠(읽힌 반) · 3 숙소 책상 · 4 종탑 위 · 5 이리스(열 번째 종) */
export const letterStep = (state: QuestState): number | undefined => questStep(state, LETTER_QUEST);
/** 서브 「봉한 꾸러미」: 0 낯선 나그네 · 1 베냐 · 2 라젠 */
export const parcelStep = (state: QuestState): number | undefined => questStep(state, PARCEL_QUEST);
/** 서브 「국자 하나 반」: 0 국 솥 · 1 이리스 · 2 한나 */
export const ladleStep = (state: QuestState): number | undefined => questStep(state, LADLE_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const chapterFourteenStarted = (state: QuestState): boolean => guestStep(state) !== undefined;
export const chapterFourteenDone = (state: QuestState): boolean => letterStep(state) === Infinity;

/** 라젠이 재너미 뒷방을 떠나 그라벤에 와 있다: 13장의 마지막 아침부터 */
export const razenAtGraben = (state: QuestState): boolean => between(wearerStep(state), 6, Infinity);
/** 라젠의 보증인을 찾는 동안 */
export const vouching = (state: QuestState): boolean => guestStep(state) === 1;

/** 해받이 마을에 머무는 이틀: 이리스는 그라벤에 없다 */
export const villageStay = (state: QuestState): boolean => between(sunStep(state), 0, 7);
/** 저녁상을 차린 뒤의 해 질 녘 */
export const villageDusk = (state: QuestState): boolean => sunStep(state) === 2;
/** 불빛 말을 주고받고 벽타기와 싸우는 밤 */
export const villageNight = (state: QuestState): boolean => between(sunStep(state), 3, 4);
/** 「덧문이 열리는 동안」 싸울 차례 */
export const shutterActive = (state: QuestState): boolean => sunStep(state) === 4;

/** 마을에서 돌아온 저녁의 그라벤 */
export const letterDusk = (state: QuestState): boolean => between(letterStep(state), 0, 3);
/** 이리스와 종탑에 오르는 밤 */
export const towerNight = (state: QuestState): boolean => between(letterStep(state), 4, 5);
/** 통금 종이 울린 뒤의 그라벤: 가게가 닫히고, 쉬거나 성 밖으로 나갈 수 없다 (12장의 순찰, 14장의 종탑) */
export const grabenNight = (state: QuestState): boolean => curfewNight(state) || towerNight(state);

/** 해받이 마을로 가는 길이 막힌 까닭. 열려 있으면 undefined */
export function villageRoadBlock(state: QuestState): string | undefined {
  if (villageStay(state)) return undefined;
  if (chapterFifteenStarted(state)) return beforeDeparture(state) ? '카이렌과 이리스가 숙소에서 기다린다. 함께 가자' : undefined;
  const letter = letterStep(state);
  return letter === undefined ? '벽 그늘로 이어지는 좁은 길이다. 아직은 이쪽으로 갈 일이 없다'
    : letter === Infinity ? '해받이 마을로 가는 길이다. 기사들이 모이는 대로 함께 가자'
    : '해가 기울었다. 해받이 마을에는 다음에 들르자';
}
