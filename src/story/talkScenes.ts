import { BARRACKS_AT_NIGHT, CAMP_AT_NIGHT, LINE_ENTRY, SQUARE_ENTRY } from './chapterEleven.ts';
import { GATE_QUEST, PATROL_QUEST, VISITOR_QUEST, patrolStep, visitorStep } from './chapterElevenSteps.ts';
import { CAMP_ERRAND_AT, GORGE_DUSK_AT, MINE_YARD } from './chapterThirteen.ts';
import { KEYSTONE_QUEST, KNOCK_QUEST, WEARER_QUEST, keystoneStep, knockStep, wearerStep } from './chapterThirteenSteps.ts';
import { MINE_ENTRY, OLD_MINE, GORGE_FROM_CAMP, STONE_GORGE } from '../world/stoneGorge.ts';
import { SQUARE_AFTER_CURFEW, STREET_CURFEW_START } from './chapterTwelve.ts';
import { CURFEW_QUEST, ROSTER_QUEST, curfewStep } from './chapterTwelveSteps.ts';
import { GRABEN_STREET, STREET_FROM_GRABEN } from '../world/grabenStreet.ts';
import { GATE_OUTSIDE, GRABEN, GRABEN_BARRACKS } from '../world/graben.ts';
import { PLATEAU_ENTRY, PLATEAU_FOOT } from '../world/plateauFoot.ts';
import { TOWN_ARRIVAL, WARD_AT_NIGHT, YARD_ARRIVAL } from './chapterTen.ts';
import { EMBERS_QUEST, WARD_QUEST, wardStep } from './chapterTenSteps.ts';
import { HOSPICE_WARD } from '../world/hospiceRooms.ts';
import { TOWER_NIGHT_AT, VILLAGE_ARRIVAL, VILLAGE_NIGHT_AT } from './chapterFourteen.ts';
import { GUEST_QUEST, LETTER_QUEST, SUN_QUEST } from './chapterFourteenSteps.ts';
import { BARRACKS_BY_DAY, PATROL_SUPPER_AT, VILLAGE_DUSK_AT, VILLAGE_MORNING_AT } from './chapterSixteen.ts';
import { GULLY_QUEST, LINES_QUEST, SPARROW_QUEST } from './chapterSixteenSteps.ts';
import { DRY_GULLY, GULLY_ENTRY } from '../world/dryGully.ts';
import { CELLAR_RETRY, DESCENDER_RETRY, RESCUE_ARRIVAL, STREET_NEXT_DAY } from './chapterFifteen.ts';
import { BEACON_QUEST, CELLAR_QUEST, DAYS_QUEST } from './chapterFifteenSteps.ts';
import { CELLAR_ENTRY, JORN_CELLAR } from '../world/jornCellar.ts';
import { SUNLIT_VILLAGE } from '../world/sunlitVillage.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { InspectSpot, QuestDef, QuestState, TalkResult } from './quests.ts';
import { REST_POINTS, type RestPointId } from './restPoints.ts';
import { FERRY_INN, FERRY_NIGHT_START, RIVERBANK_HERO, mistIslandStep, mistWeaverStep } from './chapterTwo.ts';
import { GARDEN_QUEST, gardenStep, joanLeftParty } from './chapterThree.ts';
import { FOREST_VOICE_QUEST, HERO_BY_TEON, forestVoiceStep } from './forestVoice.ts';
import { PIE_CHASE_START, PIE_CHASE_STEP, pumpkinPieStep } from './pumpkinPie.ts';
import { HERO_AT_YARD, THREE_LANTERNS_QUEST, threeLanternsStep } from './threeLanterns.ts';
import { arinStep, snareStep } from './chapterThreeSides.ts';
import { NIGHT_BELL_MORNING, THAT_NIGHT_CAPTION, THAT_NIGHT_MORNING } from './nightBell.ts';
import { EVAN_AT_JOAN, HOLDOUT_START, ISLAND_LANDING } from '../world/mistIsland.ts';
import { ARIN_POT, WILLOW_DOCK_END } from '../world/willowVillage.ts';
import { POND_FIRE, SOUTHEAST_FORK } from '../world/pondVillage.ts';
import { REFUGEE_QUEST, STATION_MORNING_AT, STATION_QUEST, refugeeStep, rockfallStands, stationStep } from './chapterFour.ts';
import { CAMP_FIRE, PRACTICE_BARRICADE } from '../world/refugeeCamp.ts';
import { CLOUDED_SPRING_QUEST, LILY_GATE_QUEST, SPRING_PROMISE_QUEST } from './chapterFive.ts';
import { HOSPICE_MORNING_AT } from '../world/whiteSpringHospice.ts';
import { TOWN_GATE_DUSK } from '../world/whiteSpringTown.ts';
import { HILL_ARRIVAL, HOME_MORNING_AT, LANTERN_BOX_QUEST, RETURN_SQUARE_QUEST, returnSquareStep } from './chapterSix.ts';
import { HERO_AT_DUSK, HERO_BY_CART, LINEA_OUTING_QUEST, lineaOutingStep } from './lineaOuting.ts';
import { LIT_NIGHT_QUEST, MORNING_AFTER, NIGHT_START, litNightStep } from './litNight.ts';
import { ONE_LANTERN_QUEST, oneLanternStep } from './chapterEight.ts';
import { EAST_BANK_LANDING, FERRY_ARRIVAL, LOWER_ROAD_QUEST, OVER_PASS_QUEST, PASS_ARRIVAL, SQUARE_ARRIVAL, lowerRoadStep, overPassStep } from './chapterNine.ts';
import { GORGE_ENTRY, GORGE_REST, PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { INNER_SOUND_QUEST, THREE_TABLETS_QUEST } from './chapterSeven.ts';
import { NORTH_RUINS } from '../world/northRuins.ts';
import { BLIZZARD_LOST_AT, BLIZZARD_MORNING_AT, FORK_MORNING_AT, FROST_CART_QUEST, PASS_NIGHT_AT, fordRoped, frostCartStep } from './frostCart.ts';

/** 화면이 어두워졌다 밝아지며 넘어갈 때 가운데 뜨는 글(배를 타고 건너면 그 배의 그림). */
export interface SceneCaption {
  readonly title: string;
  readonly sub: string;
  readonly boat?: 'island' | 'rescue' | 'east-bank' | 'joan-solo';
  /** 도착한 맵에 머무는 동안은 밤이다. 나갔다 오면 이야기의 시간으로 돌아온다. */
  readonly night?: boolean;
}

/**
 * 대화나 살펴보기로 퀘스트가 넘어간 뒤 장면이 이어서 하는 연출.
 * - `morning`: (쉼터를 저장하고) 어두워졌다가 다른 곳·다른 때로 넘어간다.
 * - `night`: 그 자리에서 하룻밤을 보낸다.
 * - `travel`: 그 맵의 그 자리로 다시 들어간다(권속이 일어서는 갈림길).
 * - `reenter`: 지금 맵의 지금 자리로 다시 들어간다(창고 문이 열린다).
 * - `cutscene`: 정해진 연출을 튼다.
 * - `callout`: 알림 글을 바꾼다.
 * - `joan-joins`: 조안이 동료가 되어 동쪽 강변으로 건너간다.
 * - `dissolve-sia`, `joan-stays`: 시아의 환영이 흩어진다, 조안이 동료에서 빠져 잔교 끝에 선다.
 * 장면은 고른 것을 순서대로 하기만 한다.
 */
export type TalkScene =
  | { readonly kind: 'morning'; readonly at: Point; readonly map: MapId; readonly caption: SceneCaption; readonly rest?: RestPointId }
  | { readonly kind: 'night'; readonly rest: RestPointId }
  | { readonly kind: 'travel'; readonly map: MapId; readonly at: Point }
  | { readonly kind: 'reenter' }
  | { readonly kind: 'cutscene'; readonly id: 'night-bell' | 'river-wake' | 'dull-bell' }
  | { readonly kind: 'callout'; readonly text: string }
  | { readonly kind: 'joan-joins' }
  | { readonly kind: 'dissolve-sia' }
  | { readonly kind: 'joan-stays' };

const morning = (at: Point, map: MapId, caption: SceneCaption, rest?: RestPointId): TalkScene =>
  ({ kind: 'morning', at: { x: at.x, y: at.y }, map, caption, ...(rest ? { rest } : {}) });

/**
 * 단계의 `morning`: 여관에서 쉬고 아침을 맞는다(`wake`가 있으면 강가에서 깬다).
 * 물약 병이 커지는 보상이 함께 오면 그 알림을 닫은 뒤에 하므로 따로 둔다.
 */
export function stepMorningScene(result: TalkResult | undefined): TalkScene | undefined {
  const step = result?.stepDone;
  if (!step?.morning) return undefined;
  return step.wake
    ? morning(RIVERBANK_HERO, 'ferry-village', step.wake, 'ferry-inn')
    : morning(REST_POINTS['ferry-inn'].at, FERRY_INN, THAT_NIGHT_MORNING, 'ferry-inn');
}

/** 대화로 단계를 마친 뒤, 완료 보상보다 먼저 하는 연출. `state`는 대화가 반영된 퀘스트 상태. */
export function talkStepScenes(result: TalkResult | undefined, state: QuestState, map: MapId): TalkScene[] {
  const step = result?.stepDone;
  const scenes: TalkScene[] = [];
  if (!result) return scenes;
  // 1장 「셋이서 만드는 등불」: 가지를 다 찾으면 셋이 리네아의 집 앞으로 돌아온다.
  if (result.progressed?.id === THREE_LANTERNS_QUEST && threeLanternsStep(state) === 6) {
    scenes.push(morning(HERO_AT_YARD, 'village-north', { title: '리네아의 집 앞', sub: '셋이 모여 등불 뼈대를 묶는다' }));
  }
  // 1장 「숲에서 들린 소리」: 릭을 부축해 남문 안 광장의 테온에게 돌아온다.
  if (result.progressed?.id === FOREST_VOICE_QUEST && forestVoiceStep(state) === 7) {
    scenes.push(morning(HERO_BY_TEON, 'village', { title: '남문 안 광장', sub: '릭을 부축해 마을로 돌아왔다' }));
  }
  // 그 자리에서 하룻밤을 보내는 단계(고개의 쉼터, 버들목 여관)
  if (step?.night) scenes.push({ kind: 'night', rest: map === 'in-willow-inn' ? 'willow-inn' : 'shelter' });
  // 퀘스트 13·15: 모르간의 밀수선으로 안개 속을 건넌다.
  if (step?.cutscene === 'island-crossing') {
    scenes.push(morning(ISLAND_LANDING, 'mist-island', { title: '안개섬', sub: '모르간이 안개 속으로 노를 저었다', boat: 'island' }));
  }
  if (step?.cutscene === 'return-crossing') {
    scenes.push(morning(RIVERBANK_HERO, 'ferry-village', { title: '다시 뜨는 배', sub: '깨어난 사람들을 싣고 나루로 돌아왔다', boat: 'rescue' }));
  }
  // 퀘스트 14: 모르간과 말을 마치면 권속이 일어선다(갈림길에서 종을 메고 버티기를 시작한다).
  if (result.progressed?.id === 'mist-weaver' && mistWeaverStep(state) === 1 && map === 'mist-island') {
    scenes.push({ kind: 'travel', map: 'mist-island', at: { ...HOLDOUT_START } });
  }
  // 퀘스트 6: 방을 얻으면 여관의 밤, 물가에서 깨우면 깨어나는 연출. 퀘스트 12: 대장간의 둔한 종소리.
  if (step?.cutscene === 'night-bell' || step?.cutscene === 'river-wake' || step?.cutscene === 'dull-bell') {
    scenes.push({ kind: 'cutscene', id: step.cutscene });
  }
  // 3장 메인 2: 나루터에서 작별한 조안이 작은 배를 저어 물길을 내려간다.
  if (result.progressed?.id === 'river-end-promise' && step?.npc === 'joan') {
    scenes.push(morning({ x: WILLOW_DOCK_END.x - 120, y: WILLOW_DOCK_END.y }, 'willow-village', { title: '강 끝의 약속', sub: '조안이 작은 배를 저어 물길을 내려갔다', boat: 'joan-solo' }));
  }
  // 서브 「아린의 화분」: 화분에 물을 준 밤이 지나 아침이 된다(꽃이 고개를 든다).
  if (result.progressed?.id === 'arin-flowerpot' && step?.npc === 'arin' && arinStep(state) === 13) {
    scenes.push(morning({ x: ARIN_POT.x - 130, y: ARIN_POT.y + 70 }, 'willow-village', { title: '이튿날 아침', sub: '도나의 집 앞 · 아린의 화분' }));
  }
  // 4장 메인 1: 야영지에 닿은 날 밤으로, 탈영병을 보낸 밤이 지나 아침으로 넘어간다.
  if (result.progressed?.id === REFUGEE_QUEST && step?.npc === 'bram' && refugeeStep(state) === 8) {
    scenes.push(morning({ x: CAMP_FIRE.x + 120, y: CAMP_FIRE.y - 200 }, 'refugee-camp', { title: '그날 밤', sub: '모닥불이 잦아든 피난민 야영지' }));
  }
  if (result.progressed?.id === REFUGEE_QUEST && step?.npc === 'deserter-a' && refugeeStep(state) === 11) {
    scenes.push(morning({ x: PRACTICE_BARRICADE.x - 420, y: PRACTICE_BARRICADE.y + 160 }, 'refugee-camp', { title: '이튿날 아침', sub: '무너진 길 앞 · 피난민 야영지' }));
  }
  // 4장 메인 2: 모닥불의 브람과 이야기를 마치면 행렬과 함께 고개를 넘어 재너미 역참의 아침으로.
  if (result.progressed?.id === STATION_QUEST && step?.npc === 'bram' && stationStep(state) === 1) {
    scenes.push(morning(STATION_MORNING_AT, 'jaeneomi-station', { title: '재너미 역참', sub: '행렬과 함께 고개를 넘었다' }));
  }
  // 4장 메인 3: 행렬과 함께 눈보라 고개의 아침으로, 오르사의 수레를 밀다 눈보라 속으로,
  // 하겔이 물러간 그날 밤 고개 마루의 모닥불로, 방패 문양을 본 다음 날 아침 하얀 샘 갈림길로.
  if (result.progressed?.id === FROST_CART_QUEST) {
    const frost = frostCartStep(state);
    if (frost === 1) scenes.push(morning(BLIZZARD_MORNING_AT, 'blizzard-pass', { title: '눈보라 고개', sub: '행렬과 함께 마지막 고개에 들어섰다' }));
    if (frost === 7) scenes.push(morning(BLIZZARD_LOST_AT, 'blizzard-pass', { title: '눈보라', sub: '한 걸음 앞도 보이지 않는다 · 행렬을 놓쳤다' }));
    if (frost === 9) scenes.push(morning(PASS_NIGHT_AT, 'blizzard-pass', { title: '그날 밤', sub: '고개 마루의 모닥불' }));
    if (frost === 10) scenes.push(morning(FORK_MORNING_AT, 'white-spring-fork', { title: '하얀 샘 갈림길', sub: '고개를 넘었다' }));
  }
  // 8장 메인 3: 리네아와 약속한 밤이 지나 이튿날 아침 집에서 눈을 뜬다.
  if (result.progressed?.id === ONE_LANTERN_QUEST && oneLanternStep(state) === 2) {
    scenes.push(morning(HOME_MORNING_AT, 'in-home', { title: '이튿날 아침', sub: '시온의 집 · 리네아의 등불을 챙겼다' }, 'home'));
  }
  // 9장 메인 1: 하룻밤이 지나 떠나는 아침으로, 리네아를 업고 광장으로, 페른의 수레와 고개 쉼터로.
  if (result.progressed?.id === OVER_PASS_QUEST) {
    const pass = overPassStep(state);
    if (pass === 1) scenes.push(morning(HERO_AT_DUSK, 'in-linea', { title: '떠나는 아침', sub: '리네아의 집' }));
    if (pass === 3) scenes.push(morning(SQUARE_ARRIVAL, 'village', { title: '로웬 마을 광장', sub: '리네아를 업고 페른의 수레까지 내려왔다' }));
    if (pass === 6) scenes.push(morning(PASS_ARRIVAL, 'east-pass', { title: '고개의 쉼터', sub: '해 질 녘 · 페른의 수레가 멈춰 섰다' }));
  }
  // 9장 메인 2: 하얀 수레와 함께 협곡 어귀로, 모닥불의 밤이 지나 새벽으로.
  if (result.progressed?.id === LOWER_ROAD_QUEST) {
    const road = lowerRoadStep(state);
    if (road === 1) scenes.push(morning(GORGE_ENTRY, PILGRIM_GORGE, { title: '순례 협곡', sub: '하얀 수레와 함께 순례자 아랫길로 내려섰다' }));
    if (road === 5) scenes.push(morning(GORGE_REST, PILGRIM_GORGE, { title: '새벽', sub: '순례 협곡 · 무언가가 내려온다' }, 'pilgrim-gorge'));
  }
  // 6장 메인 3: 도란의 손수레를 끌고 리네아의 집 앞으로.
  if (result.progressed?.id === LINEA_OUTING_QUEST && lineaOutingStep(state) === 3) {
    scenes.push(morning(HERO_BY_CART, 'village-north', { title: '리네아의 집 앞', sub: '리네아가 손수레에 올랐다' }));
  }
  // 6장 메인 4: 횃불을 켜 두고 밤을 맞고, 밤을 지킨 뒤 아침을 맞는다.
  if (result.progressed?.id === LIT_NIGHT_QUEST) {
    const night = litNightStep(state);
    if (night === 8) scenes.push(morning(NIGHT_START, 'village-north', { title: '그날 밤', sub: '마을 북쪽 · 횃불 셋이 켜져 있다' }));
    if (night === 12) scenes.push(morning(MORNING_AFTER, 'village-north', { title: '이튿날 아침', sub: '마을 북쪽 · 횃불은 꺼지지 않았다' }));
  }
  // 10장 메인 2: 서문 → 치유원 마당 → 그날 밤의 병실 → 새벽
  if (result.progressed?.id === WARD_QUEST) {
    const ward = wardStep(state);
    if (ward === 1) scenes.push(morning(YARD_ARRIVAL, 'white-spring-hospice', { title: '하얀 샘 치유원', sub: '리네아를 부축해 마당에 올랐다' }));
    if (ward === 2) scenes.push(morning(WARD_AT_NIGHT, HOSPICE_WARD, { title: '그날 밤', sub: '치유원 병실 · 기도실에서 치료가 시작됐다' }, 'white-spring-inn'));
    if (ward === 4) scenes.push(morning(WARD_AT_NIGHT, HOSPICE_WARD, { title: '새벽', sub: '치유원 병실 · 창이 밝아 온다' }));
  }
  // 11장 메인 1: 리네아가 잠들면 모두 잠든 밤으로.
  if (result.progressed?.id === VISITOR_QUEST && visitorStep(state) === 1) {
    scenes.push(morning(WARD_AT_NIGHT, HOSPICE_WARD, { title: '모두 잠든 밤', sub: '치유원 병실 · 코 고는 소리만 들린다' }, 'white-spring-inn'));
  }
  // 11장 메인 2: 모닥불의 밤이 지나 아침으로, 기사단장의 뒤를 따라 방패선으로.
  if (result.progressed?.id === PATROL_QUEST) {
    const patrol = patrolStep(state);
    if (patrol === 6) scenes.push(morning(CAMP_AT_NIGHT, PLATEAU_FOOT, { title: '이튿날 아침', sub: '벽 밑 · 동쪽에서 말발굽 소리가 들린다' }));
    if (patrol === 7) scenes.push({ kind: 'travel', map: PLATEAU_FOOT, at: { ...LINE_ENTRY } });
  }
  // 12장 메인 3: 통금 종이 열 번 울리면 종탑 거리가 통금 밤으로 넘어간다.
  if (result.progressed?.id === CURFEW_QUEST && curfewStep(state) === 1) {
    scenes.push(morning(STREET_CURFEW_START, GRABEN_STREET, { title: '통금의 밤', sub: '그라벤 종탑 거리 · 종이 열 번 울렸다' }));
  }
  // 15장 메인 1: 명령을 기다리지 않고 숙소를 나서, 해 뜰 때 마을에 닿는다.
  if (result.progressed?.id === BEACON_QUEST && step?.npc === 'kairen') {
    scenes.push(morning(RESCUE_ARRIVAL, SUNLIT_VILLAGE, { title: '해 뜰 때', sub: '해받이 마을 어귀 · 사람 소리도, 마물 소리도 없다' }));
  }
  // 15장 메인 2: 노라의 말을 듣고 창고를 나선다.
  if (result.progressed?.id === CELLAR_QUEST && step?.npc === 'nora') {
    scenes.push({ kind: 'travel', map: SUNLIT_VILLAGE, at: { ...CELLAR_RETRY } });
  }
  // 16장 메인 2: 요른의 공책을 보고 마을에서 하룻밤 잔다.
  if (result.progressed?.id === LINES_QUEST && step?.npc === 'jorn') {
    scenes.push(morning(VILLAGE_MORNING_AT, SUNLIT_VILLAGE, { title: '이튿날 아침', sub: '해받이 마을 거울 밭 · 탁자에 지도를 폈다' }));
  }
  // 13장 메인 1: 신고를 읽고 곧바로 바위 협곡으로.
  if (result.progressed?.id === KNOCK_QUEST && knockStep(state) === 1) {
    scenes.push(morning(GORGE_FROM_CAMP, STONE_GORGE, { title: '바위 협곡', sub: '그날 한낮 · 그라벤 석공들의 채석장' }, 'graben-camp'));
  }
  // 13장 메인 2: 버팀목을 얻으러 야영지로, 파쇄 일격을 배워 다시 협곡으로.
  if (result.progressed?.id === KEYSTONE_QUEST) {
    const keystone = keystoneStep(state);
    if (keystone === 3) scenes.push(morning(CAMP_ERRAND_AT, 'graben-camp', { title: '그날 오후', sub: '성벽 밖 야영지 · 버팀목을 얻으러 왔다' }));
    if (keystone === 5) scenes.push(morning(MINE_YARD, STONE_GORGE, { title: '해 지기 전', sub: '바위 협곡 · 버팀목을 싣고 돌아왔다' }));
  }
  // 13장 메인 3: 석공들과 저녁을 먹고, 이튿날 아침 그라벤으로.
  if (result.progressed?.id === WEARER_QUEST && wearerStep(state) === 6) {
    scenes.push(morning(SQUARE_AFTER_CURFEW, GRABEN, { title: '이튿날 아침', sub: '그라벤 성문 광장 · 석공들과 함께 돌아왔다' }, 'graben-barracks'));
  }
  // 퀘스트 11: 고백한 모르간을 데리고 강가의 에반에게 간다.
  if (step?.moveTo === 'riverbank') {
    scenes.push(morning(RIVERBANK_HERO, 'ferry-village', { title: '강가', sub: '모르간을 데리고 에반에게 갔다' }));
  }
  return scenes;
}

/** 퀘스트를 마치고 보상을 준 뒤에 하는 연출. `next`는 이어서 받은 퀘스트. */
export function completionScenes(completed: QuestDef, next?: QuestDef): TalkScene[] {
  switch (completed.id) {
    // 퀘스트 14를 마치면 깨어난 사람들을 배에 태운 모래톱으로 옮긴다(퀘스트 15 단계 0: 모래톱의 모르간).
    case 'mist-weaver':
      return [morning(ISLAND_LANDING, 'mist-island', { title: '모래톱', sub: '깨어난 사람들을 배에 태웠다' })];
    // 퀘스트 15: 조안과 배를 타고 동쪽 강변에 내려 2장을 마친다.
    case 'rising-boat':
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 2장 끝 → 3장 ${next?.title ?? ''}` },
        { kind: 'joan-joins' },
      ];
    // 3장 메인 3: 남동쪽 갈림길에서 교단 방면을 바라보며 3장을 마친다.
    case GARDEN_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 3장 끝${next ? ` → 4장 ${next.title}` : ''}` },
        morning({ x: SOUTHEAST_FORK.x - 140, y: SOUTHEAST_FORK.y + 40 }, 'pond-village', { title: '남동쪽 갈림길', sub: '교단의 땅으로 가는 길' }),
      ];
    // 4장 메인 3: 갈림길에서 행렬과 헤어지며 4장을 마친다.
    case FROST_CART_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 4장 끝${next ? ` → ${next.title}` : ''}` },
        morning(FORK_MORNING_AT, 'white-spring-fork', { title: '하얀 샘 갈림길', sub: '행렬은 북동쪽으로 떠났다' }),
      ];
    // 5장 메인 1: 미렐과 이야기를 마치면 성읍 여관에서 하룻밤을 묵고, 이튿날 아침 치유원 마당으로(메인 2 단계 0).
    case LILY_GATE_QUEST:
      return [morning(HOSPICE_MORNING_AT, 'white-spring-hospice', { title: '이튿날 아침', sub: '하얀 샘 치유원' }, 'white-spring-inn')];
    // 5장 메인 2: 맑아진 샘을 뒤로하고 하룻밤을 보낸 뒤, 이튿날 아침 치유원 마당으로(메인 3 단계 0).
    case CLOUDED_SPRING_QUEST:
      return [morning(HOSPICE_MORNING_AT, 'white-spring-hospice', { title: '이튿날 아침', sub: '하얀 샘 치유원 · 맑아진 물이 다시 흐른다' })];
    // 5장 메인 3: 해 질 녘 서문에서 미렐의 배웅을 받고 북서쪽(로웬)을 바라보며 5장을 마친다. 장 끝 카드가 뒤따른다.
    case SPRING_PROMISE_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 5장 끝${next ? ` → ${next.title}` : ''}` },
        morning(TOWN_GATE_DUSK, 'white-spring-town', { title: '하얀 샘 성읍 서문', sub: '해 질 녘 · 이제 집으로 돌아갈 차례' }),
      ];
    // 6장 메인 1: 집에서 하룻밤을 자고 이튿날 아침 침대 앞에서 눈을 뜬다(메인 2 단계 0: 세레나).
    case RETURN_SQUARE_QUEST:
      return [morning(HOME_MORNING_AT, 'in-home', { title: '이튿날 아침', sub: '시온의 집' }, 'home')];
    // 6장 메인 2·3: 하룻밤이 지나 이튿날 아침 침대 앞에서 눈을 뜬다.
    case LANTERN_BOX_QUEST:
    case LINEA_OUTING_QUEST:
      return [morning(HOME_MORNING_AT, 'in-home', { title: '이튿날 아침', sub: '시온의 집' }, 'home')];
    // 6장 메인 4: 베르넬과 내일을 약속하고 푹 잔 뒤, 이튿날 아침 집에서 7장을 연다. 장 끝 카드가 뒤따른다.
    case LIT_NIGHT_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 6장 끝${next ? ` → ${next.title}` : ''}` },
        morning(HOME_MORNING_AT, 'in-home', { title: '이튿날 아침', sub: '시온의 집' }, 'home'),
      ];
    // 7장 메인 2: 모닥불 곁에서 빵을 먹고 쉰 뒤(쉴 수 있는 자리가 된다) 돌문으로 간다.
    case THREE_TABLETS_QUEST:
      return [morning(REST_POINTS['north-ruins'].at, NORTH_RUINS, { title: '한낮이 지난 무렵', sub: '북쪽 유적 · 앞뜰의 모닥불' }, 'north-ruins')];
    // 7장 메인 3: 시온이 돌문 안으로 들어서며 7장을 마친다. 장 끝 카드가 뒤따른다.
    case INNER_SOUND_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 7장 끝${next ? ` → ${next.title}` : ''}` }];
    // 8장 메인 3: 모닥불 앞에서 페른의 손종 소리를 들으며 8장을 마친다. 장 끝 카드가 뒤따른다.
    case ONE_LANTERN_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 8장 끝${next ? ` → ${next.title}` : ''}` }];
    // 9장 메인 2: 붉은 협곡 앞에서 9장을 마치고, 10장 연출·불길·카르가스 그림을 불러오도록 협곡에 다시 들어선다. 장 끝 카드가 뒤따른다.
    case LOWER_ROAD_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 9장 끝${next ? ` → ${next.title}` : ''}` },
        { kind: 'reenter' },
      ];
    // 10장 메인 1: 두 순례자까지 태우고 하얀 샘 성읍 서문에 닿는다.
    case EMBERS_QUEST:
      return [morning(TOWN_ARRIVAL, 'white-spring-town', { title: '하얀 샘 성읍 서문', sub: '해 지기 전 · 하얀 수레가 닿았다' }, 'white-spring-inn')];
    // 10장 메인 2: 떠나기 전날 밤, 리네아의 침상 곁에서 2부를 마친다. 2부 끝 카드가 뒤따른다.
    case WARD_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 2부 끝${next ? ` → ${next.title}` : ''}` },
        morning(WARD_AT_NIGHT, HOSPICE_WARD, { title: '그날 밤', sub: '치유원 병실 · 맞은편 벽에 새 등불이 걸려 있다', night: true }, 'white-spring-inn'),
      ];
    // 11장 메인 2: 들것을 메고 벽을 따라 그라벤의 성문 앞에 닿는다.
    case PATROL_QUEST:
      return [morning(GATE_OUTSIDE, GRABEN, { title: '그라벤', sub: '다친 기사를 메고 벽을 따라 걸었다 · 법을 새긴 성벽 앞' })];
    // 11장 메인 3: 첫 편지를 쓴 밤이 지나 숙소에서 아침을 맞으며 11장을 마친다. 장 끝 카드가 뒤따른다.
    case GATE_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 11장 끝${next ? ` → ${next.title}` : ''}` },
        morning(BARRACKS_AT_NIGHT, GRABEN_BARRACKS, { title: '이튿날 아침', sub: '기사단 숙소 · 편지를 부쳤다' }, 'graben-barracks'),
      ];
    // 12장 메인 2: 야영지 서류 접수를 마치고 해 질 녘 종탑 거리로 넘어간다. 야영지 모닥불도 쉬는 곳이 된다.
    case ROSTER_QUEST:
      return [morning(STREET_FROM_GRABEN, GRABEN_STREET, { title: '해 질 녘', sub: '그라벤 종탑 거리 · 곧 통금 종이 울린다' }, 'graben-camp')];
    // 12장 메인 3: 바위 협곡 토벌 명령서를 받으며 12장을 마친다. 장 끝 카드가 뒤따른다.
    case CURFEW_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 12장 끝${next ? ` → ${next.title}` : ''}` }];
    // 13장 메인 2: 깬 벽 안쪽의 옛 갱도로 함께 들어선다.
    case KEYSTONE_QUEST:
      return [{ kind: 'travel', map: OLD_MINE, at: { ...MINE_ENTRY } }];
    // 13장 메인 3: 성문에 와 있는 손님 이야기를 들으며 13장을 마친다. 장 끝 카드가 뒤따른다.
    case WEARER_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 13장 끝${next ? ` → ${next.title}` : ''}` }];
    // 14장 메인 1: 이틀의 휴가를 받아 그날 오후 해받이 마을에 닿는다.
    case GUEST_QUEST:
      return [morning(VILLAGE_ARRIVAL, SUNLIT_VILLAGE, { title: '그날 오후', sub: '해받이 마을 · 벽 그늘 아래 거울이 반짝인다' }, 'graben-barracks')];
    // 14장 메인 2: 마을을 나서 저녁의 종탑 거리로 돌아온다.
    case SUN_QUEST:
      return [morning(STREET_FROM_GRABEN, GRABEN_STREET, { title: '그날 저녁', sub: '그라벤 종탑 거리 · 휴가의 마지막 밤' }, 'graben-barracks')];
    // 14장 메인 3: 켜지지 않는 불을 보고 카이렌을 깨우러 간 새벽의 숙소에서 14장을 마친다. 밤은 숙소를 나설 때까지 이어지고, 장 끝 카드가 뒤따른다.
    case LETTER_QUEST:
      return [
        { kind: 'callout', text: `퀘스트 완료: ${completed.title} · 14장 끝${next ? ` → ${next.title}` : ''}` },
        morning(BARRACKS_AT_NIGHT, GRABEN_BARRACKS, { title: '해 뜨기 전', sub: '그라벤 기사단 숙소 · 기사들이 하나둘 일어난다', night: true }, 'graben-barracks'),
      ];
    // 15장 메인 1: 열린 문으로 함께 들어선다.
    case BEACON_QUEST:
      return [{ kind: 'travel', map: JORN_CELLAR, at: { ...CELLAR_ENTRY } }];
    // 15장 메인 2: 해가 기울 때까지 쉬고 신호대 아래에 선다.
    case CELLAR_QUEST:
      return [morning(DESCENDER_RETRY, SUNLIT_VILLAGE, { title: '해 질 녘', sub: '해받이 마을 신호대 · 벽 위에서 돌 긁는 소리가 난다' })];
    // 15장 메인 3: 숙소 규칙판에 새 줄을 적으며 15장과 3부를 마친다. 장 끝 카드가 뒤따른다.
    case DAYS_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 15장 끝 · 3부 끝${next ? ` → ${next.title}` : ''}` }];
    // 16장 메인 1: 이리스가 앉혀서 밥부터 먹이고, 그다음에 라젠을 찾아간다.
    case SPARROW_QUEST:
      return [morning(STREET_NEXT_DAY, GRABEN_STREET, { title: '밥을 먹고', sub: '그라벤 종탑 거리 · 이리스와 라젠을 찾아간다' }, 'graben-barracks')];
    // 16장 메인 2: 밤 순찰조가 되어 벽 밑의 모닥불로.
    case LINES_QUEST:
      return [morning(PATROL_SUPPER_AT, PLATEAU_FOOT, { title: '그날 저녁', sub: '벽 밑 길 · 순찰조의 모닥불' }, 'graben-barracks')];
    // 16장 메인 3: 카이렌이 「막힘」 두 글자를 내려다보며 16장을 마친다. 장 끝 카드가 뒤따른다.
    case GULLY_QUEST:
      return [{ kind: 'callout', text: `퀘스트 완료: ${completed.title} · 16장 끝${next ? ` → ${next.title}` : ''}` }];
    // 퀘스트 8을 마치면 그날 밤으로 넘어간다(퀘스트 9: 진짜 종소리에 토비가 사라진다).
    case 'two-bells':
      return [morning(FERRY_NIGHT_START, 'ferry-village', THAT_NIGHT_CAPTION)];
    // 종소리의 밤이 끝나면 여관에서 아침을 맞는다.
    case 'night-bell':
      return [morning(REST_POINTS['ferry-inn'].at, FERRY_INN, NIGHT_BELL_MORNING, 'ferry-inn')];
    default:
      return [];
  }
}

/**
 * 살펴보기로 단계가 넘어간 뒤의 연출. `islandBefore`는 살펴보기 전 안개섬 퀘스트의 단계,
 * `state`는 살펴보기가 반영된 상태.
 */
export function inspectScenes(spot: InspectSpot, islandBefore: number | undefined, state: QuestState): TalkScene[] {
  const pond = { x: POND_FIRE.x + 150, y: POND_FIRE.y + 130 };
  switch (spot) {
    // 6장 메인 1: 성읍 서문 밖 길을 나서면 돌아오는 여정은 보여 주지 않고 몇 주 뒤 동쪽 개울가 언덕에 선다.
    // 로웬이 가까우니 쉬는 곳은 시온의 집으로 바꿔 둔다.
    case 'west-gate-road':
      return returnSquareStep(state) === 1
        ? [morning(HILL_ARRIVAL, 'east-stream', { title: '동쪽 개울가 언덕', sub: '몇 주의 길 끝에 · 로웬이 보인다' }, 'home')]
        : [];
    // 6장 메인 3: 우물가에서 쉬고 해가 지기 전에 리네아의 방으로 돌아온다.
    case 'outing-well':
      return [morning(HERO_AT_DUSK, 'in-linea', { title: '해 질 녘', sub: '리네아의 집 · 해 지기 전에 돌아왔다' })];
    // 11장: 비탈을 올라 사흘 뒤 벽 밑으로, 신호를 보낸 날 밤의 모닥불로, 열린 성문 안으로, 숙소의 밤으로.
    case 'cold-slope':
      return [morning(PLATEAU_ENTRY, PLATEAU_FOOT, { title: '사흘 뒤', sub: '바위 고원 · 벽 밑 길' })];
    case 'mirror-signal':
      return [morning(CAMP_AT_NIGHT, PLATEAU_FOOT, { title: '그날 밤', sub: '벽 밑 · 순찰조의 모닥불' })];
    case 'gate-article':
      return [{ kind: 'travel', map: GRABEN, at: { ...SQUARE_ENTRY } }];
    case 'worn-line':
      return [morning(BARRACKS_AT_NIGHT, GRABEN_BARRACKS, { title: '그날 밤', sub: '기사단 숙소 · 성벽 밖에 불빛이 늘어서 있다' }, 'graben-barracks')];
    // 12장 메인 3: 종탑 위의 밤을 지나 이튿날 아침 성문 광장의 카이렌에게로.
    case 'bell-tower':
      return [morning(SQUARE_AFTER_CURFEW, GRABEN, { title: '이튿날 아침', sub: '그라벤 성문 광장 · 카이렌을 만나자' })];
    // 13장: 벽이 무너지면 갱도로 들어가는 길이 열리고, 발톱 자국을 살핀 뒤 해 질 녘 협곡 어귀로.
    case 'mine-wall':
      return [{ kind: 'reenter' }];
    case 'claw-marks':
      return [morning(GORGE_DUSK_AT, STONE_GORGE, { title: '해 질 녘', sub: '바위 협곡 · 석공들이 솥을 걸었다' })];
    // 14장: 보증을 받아 함께 성문 안으로, 저녁상을 물리고 신호대의 밤으로, 편지를 부치고 종탑의 밤으로.
    case 'gate-vouch':
      return [{ kind: 'travel', map: GRABEN, at: { ...SQUARE_ENTRY } }];
    case 'supper-table':
      return [morning(VILLAGE_NIGHT_AT, SUNLIT_VILLAGE, { title: '그날 밤', sub: '해받이 마을 신호대 · 멀리 종탑의 불이 깜빡인다' })];
    case 'letter-desk':
      return [morning(TOWER_NIGHT_AT, GRABEN_STREET, { title: '통금이 가까운 밤', sub: '그라벤 종탑 거리 · 이리스와 같은 조가 되었다' })];
    // 15장 메인 3: 국을 먹고 이튿날 그라벤으로 돌아온다.
    case 'supper-again':
      return [morning(STREET_NEXT_DAY, GRABEN_STREET, { title: '이튿날', sub: '그라벤 종탑 거리 · 명령서보다 먼저 돌아왔다' }, 'graben-barracks')];
    // 16장: 겹친 편지 너머의 며칠 전, 다시 숙소. 라젠의 소식을 듣고 저녁의 해받이 마을, 이튿날의 숙소. 열린 돌 더미 안, 사흘째 낮의 숙소.
    case 'sparrow-overlay':
      return [morning(WARD_AT_NIGHT, HOSPICE_WARD, { title: '며칠 전', sub: '하얀 샘 치유원 병실 · 리네아의 창가' })];
    case 'ward-memory':
      return [morning(BARRACKS_BY_DAY, GRABEN_BARRACKS, { title: '다시, 그라벤', sub: '기사단 숙소 · 겹친 편지를 손에 들고' }, 'graben-barracks')];
    case 'razen-price':
      return [morning(VILLAGE_DUSK_AT, SUNLIT_VILLAGE, { title: '그날 저녁', sub: '해받이 마을 · 이리스와 반나절을 걸었다' })];
    case 'three-lines':
      return [morning(BARRACKS_BY_DAY, GRABEN_BARRACKS, { title: '이튿날 낮', sub: '그라벤 기사단 숙소 · 카이렌이 서류를 보고 있다' }, 'graben-barracks')];
    case 'gully-rocks':
      return [morning(GULLY_ENTRY, DRY_GULLY, { title: '그날 밤', sub: '마른 물골 · 돌 더미 뒤에 골짜기가 있었다' })];
    case 'broken-stairs':
      return [morning(BARRACKS_BY_DAY, GRABEN_BARRACKS, { title: '사흘째 낮', sub: '그라벤 기사단 숙소 · 순찰을 마치고 돌아왔다' }, 'graben-barracks')];
    // 9장 메인 1: 찻물을 마시고 쉼터에서 하룻밤, 이튿날 나루로. 강을 건너면 하얀 수레가 기다리는 동쪽 강변.
    case 'dor-tea':
      return [morning(FERRY_ARRIVAL, 'ferry-village', { title: '이튿날 한낮', sub: '물안개 나루 · 강바람이 분다' }, 'shelter')];
    case 'river-crossing':
      return [morning(EAST_BANK_LANDING, 'east-bank', { title: '동쪽 강변', sub: '하얀 수레가 기다리고 있다' })];
    // 9장 메인 2: 승강대로 절벽을 올라 윗길에서 밤을 지낸다.
    case 'cart-hoist':
      return [morning(GORGE_REST, PILGRIM_GORGE, { title: '그날 밤', sub: '순례 협곡 윗길 · 모닥불을 피웠다' })];
    // 1장 서브 「사라지는 호박파이」: 통 뒤에서 지켜보다 여관을 나서면 두건 쓴 사람이 광장을 걷고 있다.
    case 'pie-barrel':
      return pumpkinPieStep(state) === PIE_CHASE_STEP
        ? [morning(PIE_CHASE_START, 'village', { title: '여관 앞', sub: '두건 쓴 사람이 파이를 들고 광장으로 걸어간다' })]
        : [];
    // 퀘스트 13: 시아의 환영은 웃으며 흩어진다.
    case 'sia-illusion':
      return [{ kind: 'dissolve-sia' }];
    // 3장 메인 2: 강길 끝 나루터에 닿으면 조안이 동료에서 빠져 잔교 끝에 선다.
    case 'willow-dock':
      return joanLeftParty(state) ? [{ kind: 'joan-stays' }] : [];
    // 3장 메인 3: 느슨해진 덩굴을 끊으면 사람들을 꺼내고, 약초 차를 나눈 다음 날 아침으로 넘어간다.
    case 'loosened-vines':
      return gardenStep(state) === 14 ? [morning(pond, 'pond-village', { title: '다시 흐르는 아침', sub: '덩굴을 끊고 사람들을 꺼냈다 · 연못골' })] : [];
    // 서브 「카야의 덫」: 동쪽 물꼬까지 트면 연못골로 내려가 아침을 맞는다.
    case 'outlet-east':
      return snareStep(state) === 9 ? [morning(pond, 'pond-village', { title: '다시 흐르는 샘', sub: '물꼬를 트고 연못골로 내려왔다' })] : [];
    // 퀘스트 13: 고치를 찾으면 에반과 모르간을 사당 마당으로 불러온다.
    case 'island-cocoons':
      return islandBefore === 4 && mistIslandStep(state) === 5
        ? [morning({ x: EVAN_AT_JOAN.x - 40, y: EVAN_AT_JOAN.y + 150 }, 'mist-island', { title: '사당 마당', sub: '에반과 모르간을 불러왔다' })]
        : [];
    // 4장 메인 1: 바위 더미를 깨면 길이 열린 야영지로 다시 들어간다(바위를 치우고 막지 않는다).
    case 'camp-rockfall':
      return !rockfallStands(state) ? [{ kind: 'reenter' }] : [];
    // 4장 메인 3: 브람이 여울에 밧줄을 걸면 얇은 얼음이 막던 여울로 다시 들어간다(두더지가 얼음 위로 나온다).
    case 'frozen-ford':
      return fordRoped(state) ? [{ kind: 'reenter' }] : [];
    // 퀘스트 11: 종을 찾으면 등 뒤에서 창고 문이 열린다(모르간이 들어와 있고, 일꾼들은 물러났다).
    case 'warehouse-bell':
      return state['missing-bronze']?.step === 3 ? [{ kind: 'reenter' }] : [];
    default:
      return [];
  }
}
