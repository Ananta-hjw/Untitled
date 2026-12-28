import { questStep } from './chapterSixParts.ts';
import { lineaSleeps } from './chapterElevenSteps.ts';
import type { QuestState } from './quests.ts';

/**
 * 10장 「불타는 협곡」 (docs/story-part2.md 제10장)의 퀘스트 단계만 읽는다.
 * 앞 장의 모듈(chapterNine·chapterFive·chapterOne …)이 10장 이야기를 통째로 끌어오지 않고 진행만 물을 수 있게 따로 둔다.
 * 사람·자리·대사는 story/chapterTen.ts에 있다.
 */
export const EMBERS_QUEST = 'gorge-embers' as const;
export const WARD_QUEST = 'white-ward' as const;
export const LUGGAGE_QUEST = 'lost-luggage' as const;
/** 카르가스와 마주하는 대사를 이미 보았는지 (쓰러져 다시 찾아오면 곧바로 싸운다) */
export const KARGAS_MET_KEY = 'untitled-rpg.kargas-met';

/** 메인 1 「협곡의 잿불」: 0 덤불 · 1 불길 끊기 · 2 방울 소리 · 3 불티 늑대 · 4 순례자 · 5 카르가스 · 6 뿔 조각 · 7 수레의 사제 */
export const embersStep = (state: QuestState): number | undefined => questStep(state, EMBERS_QUEST);
/** 메인 2 「하얀 병실」: 0 서문의 미렐 · 1 검사 담당 수사 · 2 맑은 샘물 · 3 원장 · 4 새벽의 미렐 · 5 깨어난 리네아 · 6 창가 자리 · 7 사제 · 8 리네아 · 9 미렐 */
export const wardStep = (state: QuestState): number | undefined => questStep(state, WARD_QUEST);
/** 서브 「주인 잃은 짐」: 0~2 짐 셋 찾기 · 3 주인 찾아 주기 · 4 순례자 */
export const luggageStep = (state: QuestState): number | undefined => questStep(state, LUGGAGE_QUEST);

const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;

export const embersDone = (state: QuestState): boolean => embersStep(state) === Infinity;
export const chapterTenDone = (state: QuestState): boolean => wardStep(state) === Infinity;
/** 길을 막은 덤불이 타고 있다 (불길을 끊기 전까지) */
export const brushBurning = (state: QuestState): boolean => between(embersStep(state), 0, 1);
export const kargasActive = (state: QuestState): boolean => embersStep(state) === 5;
/** 카르가스가 쓰러졌다: 협곡의 불길이 잦아든다 */
export const kargasFallen = (state: QuestState): boolean => between(embersStep(state), 6, Infinity);
/** 협곡과 하얀 샘 성읍을 잇는 길이 트였다 */
export const gorgeRoadOpen = embersDone;
/** 기도실에서 밤새 치료하는 동안 (병실의 밤) */
export const wardNight = (state: QuestState): boolean => between(wardStep(state), 2, 3);
/** 그동안 기도실의 문이 닫혀 있다 */
export const prayerRoomClosed = wardNight;
/** 리네아가 하얀 샘 치유원 병실에 누워 있다 */
export const lineaInWard = (state: QuestState): boolean => between(wardStep(state), 4, Infinity);
/** 창가 자리까지 꾸미고 병실에 자리를 잡았다 (로웬 사람들이 소식을 듣는다) */
export const lineaSettled = (state: QuestState): boolean => between(wardStep(state), 7, Infinity);
/** 병실의 리네아의 자세: 새벽에는 잠들어 있고, 깨어난 뒤로는 눈을 뜨고 있다 */
export const wardLineaPose = (state: QuestState): 'unconscious' | 'awake' | undefined =>
  !lineaInWard(state) ? undefined : wardStep(state) === 4 || lineaSleeps(state) ? 'unconscious' : 'awake';
