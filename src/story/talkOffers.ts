import type { ShopId } from '../items/inventory.ts';
import type { MapId } from '../world/maps.ts';
import { APOTHECARY_ID } from '../world/jaeneomiStation.ts';
import { FESTIVAL_EVE_QUEST, festivalEveStep, festivalGamesOpen, type FestivalGameId } from './festivalGames.ts';
import { mindTrainingOpen } from './mindTraining.ts';
import type { QuestState } from './quests.ts';
import { canRest, type RestPointId } from './restPoints.ts';
import { ruanDuelReady } from './returnedSword.ts';
import { bellowsReady } from './forgeBellows.ts';
import { cartRideReady } from './lineaOuting.ts';
import { OVER_PASS_QUEST, crossingReady, overPassStep } from './chapterNine.ts';
import { FERRY_SMITHY, fernShopOpen, ferryInnRestOpen, kiteFlightReady, martaShopOpen, shelterRestOpen } from './chapterTwo.ts';
import { joanBackAtFerry, pondRestOpen, willowInnRestOpen, type RenDebt } from './chapterThree.ts';
import { STATION_QUEST, campRestOpen, renDebtOpen, stationRestOpen, stationStep } from './chapterFour.ts';
import { lilyGateDone, whiteSpringRestOpen } from './chapterFive.ts';
import { campBountiesOpen, curfewNight } from './chapterTwelveSteps.ts';
import { grabenNight } from './chapterFourteenSteps.ts';

/**
 * 대화가 끝난 뒤 이어서 여는 것: 상점(메리나·페른·버들목 역참·하얀 샘), 대장간, 치료(에일라·약초 할머니·마그다·수녀 원장), 쉬어 가기, 조안의 배, 핀의 연.
 * 사람(말을 건 자리의 id)과 맵, 퀘스트 상태, 이번 대화의 결과로 정한다. 장면은 고른 것을 열기만 한다.
 */
export type TalkOffer =
  | { readonly kind: 'item-shop'; readonly shop: ShopId }
  | { readonly kind: 'fern-shop' }
  | { readonly kind: 'white-spring-shop' }
  | { readonly kind: 'gear-shop'; readonly shop: 'doran' | 'marta' | 'white-spring' | 'graben' }
  | { readonly kind: 'heal'; readonly healer: Healer }
  | { readonly kind: 'kite' }
  /** 1장 축제 전야의 놀이. shop이 있으면 놀이와 가게 중에서 고른다. */
  | { readonly kind: 'festival-game'; readonly game: FestivalGameId; readonly shop?: Extract<TalkOffer, { kind: 'item-shop' | 'gear-shop' }> }
  /** 6장 「바람 쐬는 날」의 손수레 밀기 */
  | { readonly kind: 'cart-ride' }
  | { readonly kind: 'river-crossing' }
  | { readonly kind: 'forge-bellows' }
  | { readonly kind: 'joan-boat' }
  | { readonly kind: 'bram-rematch' }
  /** 6장 서브 「돌아온 제자의 검」의 친선 대련 */
  | { readonly kind: 'ruan-duel' }
  | { readonly kind: 'ren-debt' }
  | { readonly kind: 'mind-training' }
  | { readonly kind: 'rest'; readonly point: RestPointId };

/** 치료해 주는 사람: 로웬 에일라, 2장 나루 약초 할머니, 4장 재너미 마그다, 5장 하얀 샘 수녀 원장, 12장 그라벤 의무병 */
export type Healer = 'eila' | 'herbalist' | 'magda' | 'abbess' | 'graben';

/** 이번 대화가 퀘스트를 어떻게 움직였는지 (story/quests.ts의 TalkResult 중 필요한 것만). */
export interface TalkOutcome {
  readonly accepted?: { readonly id: string };
  readonly progressed?: { readonly id: string };
  readonly completed?: { readonly id: string };
}

/**
 * 평소 대화: 퀘스트를 받거나 진행하거나 끝내지 않은 대화. 진행 안내(재촉 대사)도 평소 대화로 본다.
 * 퀘스트가 아무 말도 하지 않은 대화만 보는 규칙(메리나, 로제타)은 `talk`가 없는지를 본다.
 */
function plain(talk: TalkOutcome | undefined): boolean {
  return !talk?.accepted && !talk?.progressed && !talk?.completed;
}

/** 축제 놀이가 열린 광장 */
function festivalSquare(map: MapId, quests: QuestState): boolean {
  return map === 'village' && festivalGamesOpen(quests);
}

/** 퀘스트 상태 밖의 저장에서 오는 것 (장면이 읽어 넘긴다) */
export interface OfferFlags {
  /** 4장: 야영지의 브람이 재대결을 청한다 (combat/bramDuel.ts의 rematchOffered) */
  readonly bramRematch?: boolean;
  /** 3장에서 렌에게 남긴 지도값을 치렀는지 (story/chapterThree.ts의 REN_DEBT_KEY). 값이 없으면 외상으로 본다. */
  readonly renDebt?: RenDebt;
}

interface OfferRule {
  readonly who: string;
  readonly when: (map: MapId, quests: QuestState, talk: TalkOutcome | undefined, flags: OfferFlags) => boolean;
  readonly offer: TalkOffer;
}

/** 위에서부터 처음 맞는 규칙 하나만 쓴다. 한 사람에게 규칙이 둘이면 서로 겹치지 않는다. */
export const TALK_OFFERS: readonly OfferRule[] = [
  // 1장 축제 전야의 광장: 도란과 메리나는 놀이와 가게 중에서 고르고, 시아는 반딧불이 잡기를 청한다.
  { who: 'npc-doran', when: (map, q, talk) => plain(talk) && festivalSquare(map, q),
    offer: { kind: 'festival-game', game: 'pumpkin', shop: { kind: 'gear-shop', shop: 'doran' } } },
  { who: 'npc-merina', when: (map, q, talk) => plain(talk) && festivalSquare(map, q),
    offer: { kind: 'festival-game', game: 'bells', shop: { kind: 'item-shop', shop: 'merina' } } },
  { who: 'npc-sia', when: (map, q, talk) => festivalSquare(map, q) && (festivalEveStep(q) ?? 0) > 0
      && (plain(talk) || talk?.progressed?.id === FESTIVAL_EVE_QUEST), offer: { kind: 'festival-game', game: 'fireflies' } },
  // 6장 서브 「돌아온 제자의 검」: 수련검을 받아 왔으면 마음속 수련보다 먼저 대련을 묻는다.
  { who: 'npc-ruan', when: (map, q, talk) => plain(talk) && ruanDuelReady(q, map), offer: { kind: 'ruan-duel' } },
  // 루안: 「늘어난 마물」 뒤 평소 대화 뒤 마음속 수련 (습격의 밤에는 하지 않는다).
  { who: 'npc-ruan', when: (_m, q, talk) => plain(talk) && mindTrainingOpen(q), offer: { kind: 'mind-training' } },
  // 메리나: 퀘스트와 상관없는 평소 대화 뒤 잡화점.
  { who: 'npc-merina', when: (map, q, talk) => !talk && !festivalSquare(map, q), offer: { kind: 'item-shop', shop: 'merina' } },
  // 3장: 버들목 역참 안의 바스크. 평소 대화 뒤 카운터의 여행 물품(4장 길에는 상점이 없다).
  { who: 'npc-basque', when: (map, _q, talk) => plain(talk) && map === 'in-willow-station', offer: { kind: 'item-shop', shop: 'willow' } },
  // 5장: 하얀 샘 성읍 순례 용품점 장인. 평소 대화 뒤 순례 물품·장비 강화·순례 장신구.
  { who: 'npc-white-spring-outfitter', when: (map, _q, talk) => plain(talk) && map === 'white-spring-town', offer: { kind: 'white-spring-shop' } },
  // 12장: 그라벤 종탑 거리의 잡화점·대장간·의무실 (통금 밤에는 열지 않는다).
  { who: 'npc-graben-merchant', when: (map, q, talk) => plain(talk) && map === 'graben-street' && !grabenNight(q), offer: { kind: 'item-shop', shop: 'graben' } },
  { who: 'npc-graben-smith', when: (map, q, talk) => plain(talk) && map === 'graben-street' && !grabenNight(q), offer: { kind: 'gear-shop', shop: 'graben' } },
  { who: 'npc-graben-medic', when: (map, q, talk) => plain(talk) && map === 'graben-street' && !grabenNight(q), offer: { kind: 'heal', healer: 'graben' } },
  // 3장 메인 2 뒤 나루의 조안: 작별 때 약속대로 동쪽 강변으로 건네준다.
  // 9장: 리네아와 함께 건널 차례면 여느 뱃길 대신 강 건너기 놀이를 권한다.
  // 9장: 리네아와 나루에 닿아 함께 건널 차례(단계 9~12)에는 혼자 동쪽 강변으로 건너가는 일반 뱃길을 열지 않는다.
  { who: 'npc-joan', when: (map, q, talk) => map === 'ferry-village' && crossingReady(q) && (plain(talk) || talk?.progressed?.id === OVER_PASS_QUEST), offer: { kind: 'river-crossing' } },
  { who: 'npc-joan', when: (map, q, talk) => {
    const pass = overPassStep(q);
    const waitingWithLinea = pass !== undefined && pass >= 9 && pass <= 12;
    return plain(talk) && map === 'ferry-village' && joanBackAtFerry(q) && !waitingWithLinea;
  }, offer: { kind: 'joan-boat' } },
  // 페른: "남문의 수레"를 끝낸 대화, "행상인의 짐"을 끝낸 대화, 그 뒤의 평소 대화 뒤에 수레(상점).
  { who: 'npc-fern', when: (_m, q, talk) => fernShopOpen(q)
      && (plain(talk) || talk?.completed?.id === 'fern-cart' || talk?.completed?.id === 'fern-cover'), offer: { kind: 'fern-shop' } },
  // 마르타: "멈춘 나루" 뒤 대장간 안의 평소 대화 뒤에 청동 장비.
  { who: 'npc-marta', when: (map, q, talk) => plain(talk) && map === FERRY_SMITHY && martaShopOpen(q), offer: { kind: 'gear-shop', shop: 'marta' } },
  // 8장 서브 「두 번째 벼림」: 대장간의 도란. 맡긴 직후에도, 나중에 다시 말을 걸어도 풀무를 밟겠는지 먼저 묻는다.
  { who: 'npc-doran', when: (map, q, talk) => map === 'in-smithy' && bellowsReady(q) && (plain(talk) || talk?.accepted?.id === 'second-forging'), offer: { kind: 'forge-bellows' } },
  // 도란: 대장간 안의 평소 대화 뒤, 그리고 "담금질 재료"를 끝낸 직후(무료 강화를 보여 준다).
  { who: 'npc-doran', when: (map, q, talk) => (map === 'in-smithy' && plain(talk)) || ((map === 'in-smithy' || festivalSquare(map, q)) && talk?.completed?.id === 'doran-gel'),
    offer: { kind: 'gear-shop', shop: 'doran' } },
  // 에일라: 치유소나 리네아의 집에서 평소 대화 뒤 치료.
  { who: 'npc-eila', when: (map, _q, talk) => plain(talk) && (map === 'in-clinic' || map === 'in-linea'), offer: { kind: 'heal', healer: 'eila' } },
  // 2장 나루 약초 가게 할머니: 안개가 걷히기 전부터도 약초방 안에서 치료와 물약 병 충전을 도와준다.
  { who: 'npc-herbalist-elder', when: (map, q, talk) => plain(talk) && map === 'in-ferry-herbalist-shop' && q['still-ferry']?.status === 'done',
    offer: { kind: 'heal', healer: 'herbalist' } },
  // 마그다: 4장 재너미 약방 안의 평소 대화 뒤 치료(에일라와 같다).
  { who: 'npc-magda', when: (map, _q, talk) => plain(talk) && map === APOTHECARY_ID, offer: { kind: 'heal', healer: 'magda' } },
  // 5장 하얀 샘 치유원 수녀 원장: 「백합의 문」 뒤 치유원 마당에서 평소 대화 뒤 치료와 물약 병 충전.
  { who: 'npc-lily-abbess', when: (map, q, talk) => plain(talk) && map === 'white-spring-hospice' && lilyGateDone(q),
    offer: { kind: 'heal', healer: 'abbess' } },
  // 서브 9: 윗선착장의 핀에게 연 띄우기.
  { who: 'npc-finn', when: (map, q, talk) => plain(talk) && map === 'ferry-village' && kiteFlightReady(q), offer: { kind: 'kite' } },
  // 6장 메인 3: 집 앞 손수레에 앉은 리네아.
  { who: 'npc-linea', when: (map, q, talk) => plain(talk) && map === 'village-north' && cartRideReady(q), offer: { kind: 'cart-ride' } },
  { who: 'npc-dor', when: (_m, q, talk) => plain(talk) && shelterRestOpen(q), offer: { kind: 'rest', point: 'shelter' } },
  { who: 'npc-odel', when: (_m, q, talk) => plain(talk) && pondRestOpen(q), offer: { kind: 'rest', point: 'pond-village' } },
  { who: 'npc-fog-innkeeper', when: (_m, q, talk) => plain(talk) && ferryInnRestOpen(q), offer: { kind: 'rest', point: 'ferry-inn' } },
  { who: 'npc-willow-innkeeper', when: (_m, q, talk) => plain(talk) && willowInnRestOpen(q), offer: { kind: 'rest', point: 'willow-inn' } },
  // 4장·12장: 고갯길 결투에서 졌으면 야영지(4장·12장, 12장은 명부 완료 뒤)나 재너미 역참의 브람이 다시 겨뤄 보자고 한다.
  { who: 'npc-bram', when: (map, q, talk, flags) => plain(talk) && !!flags.bramRematch
      && (map === 'refugee-camp' || map === 'jaeneomi-station' || (map === 'graben-camp' && campBountiesOpen(q))),
    offer: { kind: 'bram-rematch' } },
  // 4장: 「행렬의 뒤」를 마친 뒤 야영지 모닥불의 한나에게 (행렬이 역참으로 옮긴 뒤로는 야영지에 아무도 없다).
  { who: 'npc-hanna', when: (map, q, talk) => plain(talk) && map === 'refugee-camp' && campRestOpen(q), offer: { kind: 'rest', point: 'refugee-camp' } },
  // 12장: 「벽 밖의 명부」를 마친 뒤 성벽 밖 야영지 모닥불의 한나에게.
  { who: 'npc-hanna', when: (map, q, talk) => plain(talk) && map === 'graben-camp' && campBountiesOpen(q) && !grabenNight(q), offer: { kind: 'rest', point: 'graben-camp' } },
  // 4장 메인 2: 뒷방이 열린 뒤 재너미 주막 주인에게.
  { who: 'npc-tavern-keeper', when: (_m, q, talk) => plain(talk) && stationRestOpen(q), offer: { kind: 'rest', point: 'jaeneomi-tavern' } },
  // 5장 메인 1: 「백합의 문」을 마친 뒤 하얀 샘 성읍 순례자 여관 안주인에게.
  { who: 'npc-white-spring-innkeeper', when: (_m, q, talk) => plain(talk) && whiteSpringRestOpen(q), offer: { kind: 'rest', point: 'white-spring-inn' } },
  // 4장 메인 2: 라젠이 렌이었다고 밝힌 직후(이미 치렀으면 그 말만), 그 뒤로는 외상이 남은 동안 평소 대화 뒤에 렌의 외상값.
  { who: 'npc-razen', when: (map, q, talk, flags) => renDebtOpen(q, map)
      && ((talk?.progressed?.id === STATION_QUEST && stationStep(q) === 8) || (plain(talk) && flags.renDebt !== 'paid')),
    offer: { kind: 'ren-debt' } },
  // 로제타: 퀘스트와 상관없는 평소 대화 뒤 (습격의 밤에는 묻지 않는다).
  { who: 'npc-rosetta', when: (_m, q, talk) => !talk && canRest(q), offer: { kind: 'rest', point: 'inn' } },
];

/** `who`(말을 건 자리의 id)와의 대화가 끝난 뒤 열 것. 없으면 undefined. */
export function talkOffer(who: string, map: MapId, quests: QuestState, talk: TalkOutcome | undefined, flags: OfferFlags = {}): TalkOffer | undefined {
  return TALK_OFFERS.find(rule => rule.who === who && rule.when(map, quests, talk, flags))?.offer;
}

/** 쉬어 가기 창의 글. 요약의 체력 줄은 장면이 붙인다. */
export interface RestOfferText {
  readonly title: string;
  readonly text: string;
  /** 다음 시작 위치로 보이는 이름 */
  readonly place: string;
  readonly hint: string;
  readonly yes: string;
}

const INN_HINT = '숙박은 무료이며, 쉬고 일어나도 현재 진행 중인 일과 시간은 그대로 유지됩니다.';
const FREE_REST_HINT = '휴식은 무료이며, 쉬고 일어나도 현재 진행 중인 일과 시간은 그대로 유지됩니다.';

export const REST_OFFER_TEXT: Readonly<Record<Exclude<RestPointId, 'home'>, RestOfferText>> = {
  inn: { title: '여관에서 잠자기', text: '로제타가 정성껏 펴 둔 침구에서 잠시 숨을 돌린다.', place: '로웬 마을 여관', hint: INN_HINT, yes: '잠자기' },
  shelter: { title: '고개 쉼터에서 쉬어 가기', text: '도르가 모닥불에 장작을 한 아름 더 얹는다.', place: '동쪽 고갯길 고개 쉼터', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'ferry-inn': { title: '나루 여관에서 잠자기', text: '여관 주인이 강 쪽 창을 닫고 방을 내준다.', place: '물안개 나루 여관', hint: INN_HINT, yes: '잠자기' },
  'willow-inn': { title: '버들목 여관에서 잠자기', text: '여관 주인이 버드나무 가지가 스치는 창을 닫고 따뜻한 찻주전자를 내려놓는다.', place: '버들목 여관', hint: FREE_REST_HINT, yes: '잠자기' },
  'pond-village': { title: '연못골 모닥불에서 쉬어 가기', text: '오델이 모닥불에 마른 갈대를 얹고 자리를 내준다.', place: '연못골 모닥불', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'jaeneomi-tavern': { title: '재너미 주막에서 잠자기', text: '주막 주인이 아궁이에 장작을 넣고 국 냄새가 밴 방을 내준다.', place: '재너미 주막', hint: FREE_REST_HINT, yes: '잠자기' },
  'white-spring-fork': { title: '갈림길 쉼터에서 쉬어 가기', text: '바위 그늘에 눈을 쓸어 내고, 남은 장작에 불을 붙인다.', place: '하얀 샘 갈림길 쉼터', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'north-ruins': { title: '유적 모닥불에서 쉬어 가기', text: '베르넬이 피워 둔 불이 아직 살아 있다. 식은 빵을 불가에 올려 둔다.', place: '북쪽 유적 앞뜰', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'graben-barracks': { title: '기사단 숙소에서 잠자기', text: '침대가 삐걱거린다. 접어 둔 담요가 두 장 있다.', place: '그라벤 기사단 숙소', hint: FREE_REST_HINT, yes: '잠자기' },
  'graben-camp': { title: '성벽 밖 야영지에서 쉬어 가기', text: '한나가 바람막이 천막 안쪽에 담요를 펴고 데워 둔 죽을 한 그릇 건넨다.', place: '성벽 밖 야영지 모닥불', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'pilgrim-gorge': { title: '협곡 모닥불에서 쉬어 가기', text: '사그라든 불씨에 마른 가지를 얹는다. 절벽 아래로 바람 소리가 지나간다.', place: '순례 협곡 야영 자리', hint: FREE_REST_HINT, yes: '쉬어 가기' },
  'white-spring-inn': { title: '순례자 여관에서 잠자기', text: '여관 안주인이 화덕에 장작을 얹고, 담요와 따뜻한 보리차를 내준다.', place: '하얀 샘 순례자 여관', hint: FREE_REST_HINT, yes: '잠자기' },
  'refugee-camp': { title: '야영지 모닥불에서 쉬어 가기', text: '한나가 모닥불 가에 자리를 내주며 김이 모락모락 나는 죽 한 그릇을 건넨다.', place: '피난민 야영지 모닥불', hint: FREE_REST_HINT, yes: '쉬어 가기' },
};
