import { mapLength, mapPoint } from '../world/mapScale.ts';
import { FORD_TRACKS, SIA_THREAD_ROCK, SONG_WALL } from '../world/abandonedFoundry.ts';
import type { MapId } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import type { DialogueLine } from './dialogues.ts';
import type { Obstacle } from '../world/obstacles.ts';
import { currentObjective, questDef, type InspectSpot, type QuestId, type QuestState } from './quests.ts';
import type { Interactable, StorySpotArt } from '../world/interactables.ts';
import type { Sentry } from '../world/stealth.ts';
import { PASS_KILN } from '../world/eastPass.ts';
import { chapterEightDone } from './chapterEight.ts';
import { fernDeparted, withWhiteCart } from './chapterNine.ts';
import { chapterElevenNpcs } from './chapterEleven.ts';
import { chapterThirteenNpcs } from './chapterThirteen.ts';
import { chapterFourteenNpcs } from './chapterFourteen.ts';
import { chapterFifteenNpcs } from './chapterFifteen.ts';
import { chapterSixteenNpcs } from './chapterSixteen.ts';
import { chapterTwelveNpcs } from './chapterTwelve.ts';
import { gorgePilgrims } from './chapterTen.ts';
import { chapterSixDialogue, chapterSixStarted } from './chapterSix.ts';
import { CHAPTER_THREE_INSPECTIONS, JOAN_AT_FERRY, chapterThreeDialogue, chapterThreeNpcs, chapterThreeSpots, joanBackAtFerry, joanLeftParty } from './chapterThree.ts';
import { BELL_CARRY_PATH, EVAN_AT_JOAN, FORK, ISLAND_LANDING, MORGAN_AT_JOAN, SHRINE_LAMP_SPOT, SIA_ILLUSION, cocoonAt } from '../world/mistIsland.ts';

/**
 * 2장 "물안개 나루의 종소리"의 로웬 쪽 진행 (docs/story-chapter2.md).
 * 이 파일은 Phaser를 쓰지 않아 tools/chapter-two.test.mjs가 직접 불러 검사한다.
 *
 * - 2장은 1장 마지막 메인 퀘스트 "도란의 검"을 받은 습격 다음 날 아침에서 바로 이어진다. 그날 아침 떠돌이 행상인 페른이
 *   광장의 남문 안쪽에 수레를 세워 둔다.
 * - 퀘스트 1 "남문의 수레": 페른을 만나고, 수레를 덮쳤던 잿빛 나방(남쪽 들판에 남은 넷)을 쫓고, 다시 페른에게 간다.
 *   끝나면 페른의 수레(상점, items/inventory.ts의 SHOP_STOCK.fern)가 열린다.
 * - 수레는 나방에 차양이 삭은 그림(damaged)이다. 덮개를 갈아 주는 서브 퀘스트("행상인의 짐")가 생기면 고친 그림으로 바꾼다.
 */

/** 2장이 시작됐는지 (1장의 마지막 메인 퀘스트를 끝냈다) */
export function chapterTwoStarted(state: QuestState): boolean {
  return state['first-sword']?.status === 'done';
}

/** 2장의 마지막 메인 퀘스트 "다시 뜨는 배"를 마쳤는지 (그 뒤는 3장 메인 1 "흰 꽃 표식", story/chapterThree.ts) */
export function chapterTwoFinished(state: QuestState): boolean {
  return state['rising-boat']?.status === 'done';
}

/** 지금 만든 마지막 메인 퀘스트(16장 메인 3 「막힘」)를 마친 뒤 이어지는 메인 퀘스트가 없을 때 퀘스트 목록에 남기는 안내 */
export const CHAPTER_END_NOTE = '◆ 16장 「참새 세 마리」 끝 · 다음 이야기는 준비 중입니다';

/** 페른의 수레: 광장의 남문 안쪽, 남문 오른쪽 기둥 위(북동쪽)의 빈 풀밭. 발 위치(아래 가운데)와 화면 너비. */
export const FERN_CART = { ...mapPoint({ x: 1470, y: 1420 }), width: mapLength(220) };

/** 수레 바퀴와 짐칸이 땅에 닿는 자리. 지나갈 수 없다. */
export const FERN_CART_FOOTPRINT: Obstacle = { x: FERN_CART.x, y: FERN_CART.y - mapLength(28), rx: mapLength(90), ry: mapLength(30), shape: 'rect' };

/** 페른은 수레 앞(남쪽)에 서서 손님을 맞는다. 걷지 않는다. */
export const FERN: NpcDef = {
  id: 'fern', name: '페른', role: '떠돌이 행상인', area: 'village', ...mapPoint({ x: 1470, y: 1490 }),
  height: 150, dialogue: 'npc-fern', facing: 'down',
};

/**
 * 물안개 나루의 사람들 (퀘스트 5 "멈춘 나루"부터). 바깥 사람들은 제자리에 서서 말을 건다.
 * 에반은 아래 잔교 곁 강가 바위에서 강만 보고, 마르타는 대장간 앞, 모르간은 우물가에서 쌀과 등불을 나눠 준다.
 * 서로의 대화 자리는 대화가 닿는 거리(110px)의 두 배보다 멀리 둔다.
 */
export const FERRY_OUTSIDE_PEOPLE: NpcDef[] = [
  { id: 'evan', name: '에반', role: '나루의 사공', x: 3060, y: 2480, height: 148, dialogue: 'npc-evan', facing: 'right', storyAction: 'riverbank-sit' },
  { id: 'morgan', name: '모르간', role: '나루의 후원자', x: 1720, y: 1660, height: 150, dialogue: 'npc-morgan', facing: 'right' },
  // 서브 퀘스트 "엉킨 그물"의 의뢰인: 어부의 집 앞 그물 건조대 곁 강가
  { id: 'ferry-fisher', name: '나루 어부', role: '실종된 어부의 동료', x: 2300, y: 2440, height: 146, dialogue: 'npc-ferry-fisher', facing: 'down-right' },
];
export const FISHING_ELDER: NpcDef = {
  id: 'fishing-elder', name: '낚시 노인', role: '강가의 낚시꾼', x: 3080, y: 2845, height: 138,
  dialogue: 'npc-fishing-elder', facing: 'down-right', storyAction: 'fish-idle', talkOffsetX: -42,
};

/**
 * 나루 여관(in-ferry-inn, 실내 원화의 픽셀 좌표) 안의 여관 주인과 아들 핀.
 * 여관 주인은 술병 선반과 카운터 사이에 서서 카운터 앞에서 말을 받고(카운터가 다리를 가린다),
 * 핀은 오른쪽 난로 곁 탁자 옆에 서 있다.
 */
export const FERRY_INN_PEOPLE: NpcDef[] = [
  { id: 'fog-innkeeper', name: '여관 주인', role: '핀의 아버지', x: 300, y: 470, height: 148, dialogue: 'npc-fog-innkeeper', facing: 'down', talkOffset: 110 },
  { id: 'finn', name: '핀', role: '여관의 소년', x: 1200, y: 610, height: 116, dialogue: 'npc-finn', facing: 'down-left' },
  // 핀의 어머니(서브 퀘스트 "새는 지붕"): 안쪽 벽 아래, 비 새는 자리를 올려다본다
  { id: 'innkeeper-wife', name: '핀의 어머니', role: '나루 여관 안주인', x: 760, y: 440, height: 138, dialogue: 'npc-innkeeper-wife', facing: 'down' },
];

/** 마르타의 대장간(in-ferry-marta-smithy) 안: 마르타는 모루 오른쪽에 서서 손님을 맞는다. 화덕은 왼쪽 안쪽이다. */
export const FERRY_SMITHY: MapId = 'in-ferry-marta-smithy';
export const FERRY_SMITHY_PEOPLE: NpcDef[] = [
  { id: 'marta', name: '마르타', role: '대장장이', x: 720, y: 600, height: 138, dialogue: 'npc-marta', facing: 'left' },
];
/** 서브 6 "마르타의 풀무": 섬에서 돌아온 토비가 화로 왼쪽에서 풀무를 밟는다 (실내 원화 좌표, 다시 뜨는 배 단계 2부터) */
export const TOBY_FORGE = { x: 150, y: 565 };
export const TOBY_AT_FORGE: NpcDef = { id: 'toby', name: '토비', role: '마르타의 견습생', ...TOBY_FORGE, height: 128, dialogue: 'npc-toby',
  facing: 'right', storyAction: 'bellows' };

export const FERRY_WITNESS_POSES: Partial<Record<NpcId, readonly string[]>> = {
  evan: ['riverbank-rise', 'riverbank-point', 'riverbank-warn'],
  'fisher-daughter': ['fidget-twine', 'tell-story', 'lower-gaze'],
  'herbalist-elder': ['add-herb', 'offer-cup', 'reassuring-nod'],
};

/**
 * 퀘스트 7 "사라진 다섯"의 증인들 (실내 원화 좌표): 어부의 딸은 어부의 집 깔개 앞에서 아버지의 찌를 쥐고,
 * 약초 가게 할머니는 카운터 뒤에서 찻잔을 준비하며(카운터 앞에서 말을 받는다), 방앗간 젊은이는 작업대 앞에 서 있다.
 */
export const FERRY_HOUSE_PEOPLE: Partial<Record<MapId, NpcDef[]>> = {
  'in-ferry-fisherman-house': [
    { id: 'fisher-daughter', name: '어부의 딸', role: '실종된 어부의 가족', x: 700, y: 620, height: 130, dialogue: 'npc-fisher-daughter', facing: 'down', storyAction: 'hold-float' },
  ],
  'in-ferry-herbalist-shop': [
    { id: 'herbalist-elder', name: '약초 가게 할머니', role: '나루의 약초 상인', x: 420, y: 495, height: 124, dialogue: 'npc-herbalist-elder', facing: 'down', talkOffset: 105, storyAction: 'prepare-cup' },
  ],
  'in-ferry-watermill': [
    { id: 'mill-apprentice', name: '방앗간 젊은이', role: '방앗간 일꾼', x: 850, y: 640, height: 142, dialogue: 'npc-mill-apprentice', facing: 'right' },
  ],
};

/**
 * 퀘스트 8 "두 개의 종소리": 해 질 무렵 모르간의 창고 뒤(북쪽, 망루와 창고 사이) 갈대밭에서 가짜 종을 울리는 사내.
 * 창고 그림의 위 끝(1186)보다 북쪽이라 지붕에 가리지 않는다. 붙잡히면 모르간이 창고 쪽으로 데려간다(BELL_RINGER_LEAVE).
 */
export const BELL_RINGER_SPOT = { x: 2960, y: 1165 };
export const BELL_RINGER: NpcDef = {
  id: 'bell-ringer', name: '종을 울리던 사내', role: '창고 뒤의 사내', ...BELL_RINGER_SPOT, height: 146,
  dialogue: 'npc-bell-ringer', facing: 'down-left', storyAction: 'ring',
};

/**
 * 서브 7 "약값"의 의뢰인: 나루의 작은 집(in-ferry-village-house-a)의 침대에 누워 있다 (실내 원화 좌표).
 * 누운 그림(bed-rest)을 침대 위에 겹쳐 그리고, 말을 거는 자리는 침대 앞(talkOffset)이다.
 */
export const BELL_RINGER_MOTHER: NpcDef = {
  id: 'bell-ringer-mother', name: '사내의 어머니', role: '가짜 종 사내의 어머니', x: 1212, y: 450, height: 136,
  // 침대(깊이 535) 위, 침대 발치의 궤짝(깊이 593)보다는 뒤에 그린다.
  dialogue: 'npc-bell-ringer-mother', facing: 'left', storyAction: 'bed-rest', talkOffset: 180, talkOffsetX: -90, depthOffset: 110,
};

export const FERRY_PEOPLE: NpcDef[] = [BELL_RINGER_MOTHER, ...FERRY_OUTSIDE_PEOPLE, FISHING_ELDER, ...FERRY_INN_PEOPLE, ...FERRY_SMITHY_PEOPLE, TOBY_AT_FORGE,
  ...Object.values(FERRY_HOUSE_PEOPLE).flat() as NpcDef[],
  // 사내의 종 울리기와 붙잡히는 자세를 미리 읽어 둔다(붙잡히는 자세는 대화 동안 보인다).
  BELL_RINGER, { ...BELL_RINGER, storyAction: 'caught' },
  // 퀘스트 11·12와 서브 7: 모르간의 고백·배 손질, 종을 쳐 버리는 방앗간 젊은이, 사내의 어머니
  { ...FERRY_OUTSIDE_PEOPLE[1], storyAction: 'confession-kneel' }, { ...FERRY_OUTSIDE_PEOPLE[1], storyAction: 'boat-work' },
  { id: 'mill-apprentice', name: '방앗간 젊은이', role: '방앗간 일꾼', x: 0, y: 0, height: 142, dialogue: 'npc-mill-apprentice', storyAction: 'bell-strike' },
  { id: 'mill-apprentice', name: '방앗간 젊은이', role: '방앗간 일꾼', x: 0, y: 0, height: 142, dialogue: 'npc-mill-apprentice', storyAction: 'head-bowed' },
  { ...BELL_RINGER, storyAction: 'head-bowed' },
  { id: 'marta', name: '마르타', role: '대장장이', x: 0, y: 0, height: 138, dialogue: 'npc-marta', storyAction: 'bell-repair' },];

/**
 * 퀘스트 8에서 붙잡히는 대화의 대사별 자세 (대화 중에는 시계가 멈추므로 대사마다 한 장씩):
 * 종을 치다(0) → 놀람(1~2) → 놋쇠 종을 내림(3~4) → 시선을 피함(5~6) → 고개를 숙이고 침묵(7~).
 */
export const BELL_RINGER_CAUGHT_POSES = ['ring', 'caught-startle', 'caught-startle', 'caught-lower-bell', 'caught-lower-bell',
  'caught-look-down', 'caught-look-down', 'caught-silent'];
/** 모르간에게 끌려가는 길: 창고 뒤에서 서쪽으로 돌아 창고 서쪽 모퉁이 앞까지 (창고 벽을 가로지르지 않는다) */
export const BELL_RINGER_LEAVE_PATH = [{ x: 2540, y: 1180 }, { x: 2540, y: 1480 }];

/** 퀘스트 8의 단계 (진행 중일 때만) */
export function twoBellsStep(state: QuestState): number | undefined {
  const p = state['two-bells'];
  return p?.status === 'active' ? (p.step ?? 0) : undefined;
}

/** 해 질 무렵의 나루: 퀘스트 8(단계 1~) 또는 퀘스트 15 2단계(저녁의 모르간) 동안 바깥에 노을이 진다. */
export function ferryDusk(state: QuestState): boolean {
  return (twoBellsStep(state) ?? 0) >= 1 || risingBoatStep(state) === 2;
}
export const FERRY_INN: MapId = 'in-ferry-inn';

/** 마르타의 대장간(장비 상점)이 열렸는지: 퀘스트 5 "멈춘 나루"에서 마르타를 도운 뒤 */
export function martaShopOpen(state: QuestState): boolean {
  return state['still-ferry']?.status === 'done';
}

/** 나루에 도착할 때가 됐는지: 퀘스트 5 "멈춘 나루"를 받았다(고개의 쉼터를 끝냈다) */
export function ferryOpen(state: QuestState): boolean {
  return !!state['still-ferry'];
}

/**
 * 퀘스트 6 "밤의 종소리"의 밤 (여관에서 잠든 뒤부터 핀을 달랠 때까지). 단계 번호를 돌려준다.
 *  1: 잠든 여관 주인이 강으로 걸어가고, 시온이 길을 막는 안개 환영과 싸운다
 *  2: 여관 주인이 물가에서 안개 길에 발을 올리려 한다 (말을 걸어 깨운다)
 *  3: 깨어난 아버지를 핀이 끌어안고 운다 (핀을 달랜다)
 */
export function ferryNightStep(state: QuestState): number | undefined {
  const progress = state['night-bell'];
  if (progress?.status !== 'active' || !progress.step) return undefined;
  return progress.step;
}

/**
 * 퀘스트 9 "그날 밤에도"의 밤 (마르타의 외침부터 강가의 에반과 이야기할 때까지). 단계 번호를 돌려준다.
 *  0: 대장간 앞의 마르타, 1: 토비의 발자국, 2: 발자국을 가리는 안개 환영, 3: 강가로 이어진 발자국, 4: 강가의 에반
 * 에반과 이야기하면 날이 밝는다(단계 5는 아침의 대장간).
 */
export function thatNightStep(state: QuestState): number | undefined {
  const progress = state['that-night'];
  if (progress?.status !== 'active' || (progress.step ?? 0) > 4) return undefined;
  return progress.step ?? 0;
}

/** 나루의 밤인지: 퀘스트 6 "밤의 종소리"의 밤 또는 퀘스트 9 "그날 밤에도"의 밤 */
export function ferryNight(state: QuestState): boolean {
  return ferryNightStep(state) !== undefined || thatNightStep(state) !== undefined;
}

/** 여관 문 앞(바깥): 여관 주인이 잠든 채 나서는 자리, 핀이 아버지를 부르며 서 있는 자리 */
export const FERRY_INN_DOOR = { x: 2160, y: 1372 };
/**
 * 종소리의 밤에 시온이 서는 자리: 여관의 밤 연출이 끝나 바깥으로 나온 곳(여관 문 앞 왼쪽 아래).
 * 밤 동안 쓰러지면 마지막으로 쉰 곳(대낮의 고개 쉼터나 로웬)이 아니라 여기서 다시 시작한다.
 */
export const FERRY_NIGHT_START = { x: FERRY_INN_DOOR.x - 90, y: FERRY_INN_DOOR.y + 60 };
/**
 * 물가: 방앗간 아래, 아래 잔교 바로 위의 풀밭 강둑 끝. 여관 주인이 멈춰 서고, 그 앞 강 위로 안개가 길처럼 깔린다.
 * 방앗간 그림의 아래 끝(1870)보다 앞이라 지붕에 가려지지 않는다. 잠든 걸음은 벽을 넘지 않으므로 방앗간 서쪽으로 돌아간다.
 */
export const FERRY_RIVERBANK = { x: 3040, y: 1985 };
export const FERRY_SLEEPWALK_PATH = [{ x: 2420, y: 1500 }, { x: 2600, y: 1930 }, FERRY_RIVERBANK];
/** 안개 길: 강둑 끝에서 동쪽 강 위로 뻗는다 (그림 효과, 발 디딜 곳이 아니다) */
export const FERRY_FOG_PATH = { x: FERRY_RIVERBANK.x + 70, y: FERRY_RIVERBANK.y - 8, length: 560 };
/** 길을 막는 안개 환영 셋 (퀘스트 6) */
export const FERRY_NIGHT_PHANTOMS = [{ x: 2470, y: 1690 }, { x: 2700, y: 1960 }, { x: 2880, y: 2000 }];
export const FERRY_NIGHT_LEVEL = 11;
/** 퀘스트 9의 밤: 대장간 앞에서 토비를 찾는 마르타 (대장간 문 오른쪽 앞) */
export const MARTA_NIGHT = { x: 1420, y: 1480 };
/** 토비의 발자국: 대장간 앞에서 광장을 지나(1) 강가의 에반 곁 물가까지(2) */
export const TOBY_TRAIL = [{ x: 1900, y: 1900 }, { x: 3070, y: 2380 }] as const;
/** 발자국을 가리는 안개 환영 셋 (퀘스트 9) */
export const TOBY_TRAIL_PHANTOMS = [{ x: 2260, y: 2020 }, { x: 2520, y: 2140 }, { x: 2740, y: 2260 }];

/** 맵 정의 말고 이야기가 세우는 사람들. 9장에서는 하얀 수레를 따라 자리를 옮긴 사람을 빼고 더한다. */
export const chapterTwoNpcs = (state: QuestState, map: MapId): NpcDef[] => [...withWhiteCart(state, map, residentNpcs(state, map)), ...gorgePilgrims(state, map), ...chapterElevenNpcs(state, map), ...chapterTwelveNpcs(state, map), ...chapterThirteenNpcs(state, map), ...chapterFourteenNpcs(state, map), ...chapterFifteenNpcs(state, map), ...chapterSixteenNpcs(state, map)];

/** 2장에 더하는 사람들: 로웬 광장의 페른, 물안개 나루 사람들 (밤에는 여관 주인과 핀만 밖에 있다) */
function residentNpcs(state: QuestState, map: MapId): NpcDef[] {
  // 3장 맵(강가 길, 버들목, 버들밭과 그 실내)의 사람들은 story/chapterThree.ts가 정한다.
  const three = chapterThreeNpcs(state, map);
  if (three) return three;
  if (!chapterTwoStarted(state)) return [];
  // 6~8장: 페른은 수레를 테온에게 맡겨 두고 강 건너로 물건을 떼러 갔다가, 8장이 끝나면 돌아와 수레를 다시 연다.
  if (map === 'village') return chapterSixStarted(state) && !chapterEightDone(state) ? [] : [{ ...FERN }];
  if (!ferryOpen(state)) return [];
  // 퀘스트 9의 밤: 대장간 앞의 마르타와 강가의 에반만 밖에 있다. 실내는 비어 있다.
  if (thatNightStep(state) !== undefined) {
    if (map !== 'ferry-village') return [];
    const [evan] = FERRY_OUTSIDE_PEOPLE;
    const marta = { ...FERRY_SMITHY_PEOPLE[0], ...MARTA_NIGHT, facing: 'down' as const };
    delete marta.talkOffset;
    return [marta, { ...evan }];
  }
  const night = ferryNightStep(state);
  if (night !== undefined) {
    if (map !== 'ferry-village') return [];
    const [innkeeper, finn] = FERRY_INN_PEOPLE;
    // 핀은 여관 문 앞에서 아버지를 부르다가, 아버지가 깨어나면 물가로 달려와 끌어안는다(그림에 아버지도 함께 있다).
    if (night === 3) return [{ ...finn, ...FERRY_RIVERBANK, facing: 'down', storyAction: 'hug-father', role: '여관의 소년' }];
    return [
      { ...innkeeper, ...(night === 1 ? FERRY_INN_DOOR : FERRY_RIVERBANK), facing: 'right', talkOffset: 0 },
      { ...finn, x: FERRY_INN_DOOR.x - 150, y: FERRY_INN_DOOR.y + 20, facing: 'right', storyAction: 'warn-father' },
    ];
  }
  if (map === 'mist-island') return islandNpcs(state);
  if (map === 'ferry-village') {
    const people = state['still-ferry']?.status === 'done' ? [...FERRY_OUTSIDE_PEOPLE, FISHING_ELDER] : FERRY_OUTSIDE_PEOPLE;
    // 퀘스트 8: 해 질 무렵 창고 뒤 갈대밭에서 사내가 종을 울린다(붙잡을 때까지).
    const ringer = twoBellsStep(state) === 1 ? [BELL_RINGER] : [];
    // 서브 9: 연을 날리는 동안 핀은 윗선착장 끝에서 얼레를 들고 기다린다.
    const kite = kiteFinnOutside(state) ? [{ ...FERRY_INN_PEOPLE[1], ...FINN_KITE_SPOT, facing: 'right' as const, storyAction: 'kite-ready', role: '연 날리는 소년' }] : [];
    // 3장 메인 2에서 버들목 나루터에서 헤어진 조안은 나루로 돌아와 동쪽 강변 배터 곁에 선다.
    const joan = joanBackAtFerry(state) ? [JOAN_AT_FERRY] : [];
    return riverbankPlacement(state, bronzePlacement(state, map, [...people, ...ringer, ...kite, ...joan].map(n => ({ ...n }))));
  }
  if (map === FERRY_INN) return FERRY_INN_PEOPLE.filter(n => n.id !== 'finn' || !kiteFinnOutside(state)).map(n => ({ ...n }));
  if (map === FERRY_SMITHY) return [...FERRY_SMITHY_PEOPLE, ...(tobyAtForge(state) ? [TOBY_AT_FORGE] : [])].map(n => ({ ...n }));
  const house = FERRY_HOUSE_PEOPLE[map];
  return bronzePlacement(state, map, house ? house.map(n => ({ ...n })) : []);
}

/** 퀘스트 6의 밤에 나루에 나오는 안개 환영 (여관 주인을 쫓는 동안만, 남은 처치 수만큼 배치) */
export function ferryNightSpawns(state: QuestState, map: MapId): Array<{ key: 'mist-phantom'; x: number; y: number }> {
  if (map !== 'ferry-village') return [];
  // 퀘스트 6: 여관 주인을 쫓는 동안, 퀘스트 9: 토비의 발자국을 가리는 동안
  const [points, slain] = ferryNightStep(state) === 1 ? [FERRY_NIGHT_PHANTOMS, state['night-bell']?.count ?? 0]
    : thatNightStep(state) === 2 ? [TOBY_TRAIL_PHANTOMS, state['that-night']?.count ?? 0] : [[], 0];
  const remain = Math.max(0, points.length - slain);
  return points.slice(points.length - remain).map(p => ({ key: 'mist-phantom', ...p }));
}

/** 서브 퀘스트 "새는 지붕"으로 여관 지붕을 고쳤는지 (나루 여관 그림을 고친 그림으로 바꾼다) */
export function ferryInnRepaired(state: QuestState): boolean {
  return state['leaky-roof']?.status === 'done';
}

/**
 * 나루 여관에서 쉬어 갈 수 있는지: "밤의 종소리"를 끝낸 뒤 여관 주인에게 말하면 묻는다.
 * 그 전에는 여관에서 자는 첫 밤이 곧 종소리의 밤이라(퀘스트 6), 미리 묵어 가며 밤을 보내지 않게 한다.
 */
export function ferryInnRestOpen(state: QuestState): boolean {
  return state['night-bell']?.status === 'done' && !ferryNight(state) && !ferryDusk(state);
}

/** 수레가 광장에 있는지 (9장에서 리네아를 태우고 떠난다) */
export function fernCartVisible(state: QuestState, map: MapId): boolean {
  return chapterTwoStarted(state) && map === 'village' && !fernDeparted(state);
}

/** 수레 그림 상태: 서브 퀘스트 "행상인의 짐"으로 덮개를 갈면 고친 수레 */
export function fernCartState(state: QuestState): 'damaged' | 'repaired' {
  return state['fern-cover']?.status === 'done' ? 'repaired' : 'damaged';
}

/** 페른의 수레(상점)가 열렸는지: 퀘스트 1 "남문의 수레"를 끝냈다 */
export function fernShopOpen(state: QuestState): boolean {
  return state['fern-cart']?.status === 'done';
}

/**
 * 동쪽 고갯길은 "떠날 채비"(마을 사람들과의 인사)를 마쳐야 열린다.
 * 그 전에는 동쪽 개울가에서 넘어가지 못해, 이야기가 보내기 전에 도르나 빈 나루를 먼저 만나지 않는다.
 */
export function eastPassOpen(state: QuestState): boolean {
  return state.farewell?.status === 'done';
}

/** 나루 북쪽 끝 흙길(버려진 주물터)은 퀘스트 10 "마르타의 노래"를 받은 뒤에 열린다. 그 전에는 갈 이유가 없다. */
export function foundryOpen(state: QuestState): boolean {
  return !!state['marta-song'];
}

/** 퀘스트 11 "사라진 청동"의 id */
export const MISSING_BRONZE_QUEST = 'missing-bronze';

/**
 * 모르간 창고 뒷문(나루 ↔ 갈대밭 늪 지름길)은 퀘스트 11 "사라진 청동"이 끝난 뒤에만 열 수 있다
 * (docs/metroidvania-design.md 4-2). 퀘스트 11에서 이 뒷문이 늪으로 이어진다는 것을 알아낸다.
 * 그 전에는 늪 쪽 빗장이 안에서 질려 있어 열리지 않고, 예전에 열어 둔 저장도 닫힌 것으로 본다.
 */
export function ferryBackGateUnlocked(state: QuestState): boolean {
  return state[MISSING_BRONZE_QUEST]?.status === 'done';
}


// ---------------------------------------------------------------- 퀘스트 11 "사라진 청동", 12 "종의 혀", 서브 7 "약값"

/** 모르간의 창고 안 (실내 원화 좌표) */
export const WAREHOUSE: MapId = 'in-ferry-morgan-warehouse';
/** 운반 장부: 왼쪽 안쪽 밀가루 자루 위. 살펴보는 자리는 자루 앞 */
export const WAREHOUSE_LEDGER = { x: 500, y: 548 };
/** 천을 덮은 청동 종과 밀랍 자루: 오른쪽 안쪽, 상자 더미와 술통 사이의 구석 */
export const WAREHOUSE_BELL = { x: 1248, y: 482 };
/**
 * 창고를 지키는 일꾼 둘 (world/stealth.ts의 제자리 감시자). 걷지 않고 고개만 돌린다.
 *  - 왼쪽 일꾼: 장부 쪽(왼쪽)을 보다가, 앞쪽 왼편(왼쪽 아래)을 보고, 창고 가운데(오른쪽)를 본다.
 *  - 오른쪽 일꾼: 종이 있는 구석(오른쪽 위)을 보다가, 가운데(왼쪽)를 보고, 발밑(아래)을 본다.
 * 들어오는 자리(문 안쪽)는 어느 쪽에서도 보이지 않는다. tools/stealth.test.mjs가 한 번도 들키지 않고
 * 장부와 종까지 가는 길이 있는지 시간까지 따져 검사한다.
 */
export const WAREHOUSE_SENTRIES: Sentry[] = [
  { id: 'guard-warehouse-left', x: 600, y: 600, turns: [{ facing: 'left', ms: 3000 }, { facing: 'down-left', ms: 2000 }, { facing: 'right', ms: 3000 }] },
  { id: 'guard-warehouse-right', x: 1180, y: 630, turns: [{ facing: 'up-right', ms: 3000 }, { facing: 'left', ms: 3000 }, { facing: 'down', ms: 2000 }] },
];
/** 일꾼 둘의 모습: 왼쪽은 남색 니트 모자와 가죽 앞치마, 오른쪽은 녹색 조끼 (WAREHOUSE_SENTRIES와 같은 순서) */
export const WAREHOUSE_WORKERS: Array<Omit<NpcDef, 'id' | 'x' | 'y'>> = [
  { name: '창고 일꾼', role: '모르간의 일꾼', height: 146, dialogue: 'npc-warehouse-worker', skin: 'warehouse-worker-a' },
  { name: '창고 일꾼', role: '모르간의 일꾼', height: 144, dialogue: 'npc-warehouse-worker', skin: 'warehouse-worker-b' },
];

/** 퀘스트 11의 단계 (진행 중일 때만) */
export function missingBronzeStep(state: QuestState): number | undefined {
  const p = state['missing-bronze'];
  return p?.status === 'active' ? (p.step ?? 0) : undefined;
}
/** 퀘스트 12의 단계 (진행 중일 때만) */
export function bellTongueStep(state: QuestState): number | undefined {
  const p = state['bell-tongue'];
  return p?.status === 'active' ? (p.step ?? 0) : undefined;
}

/** 창고에 숨어드는 중인지: 퀘스트 11에서 장부와 종을 찾는 동안(단계 1~2) 창고 안 */
export function warehouseStealth(state: QuestState, map: MapId): boolean {
  const step = missingBronzeStep(state);
  return map === WAREHOUSE && (step === 1 || step === 2);
}

/** 퀘스트 11(마르타와 이야기한 뒤) 전에는 모르간의 창고 문 앞에 일꾼이 지키고 있어 들어갈 수 없다. */
export function warehouseDoorBlock(state: QuestState, target: MapId): DialogueLine[] | undefined {
  if (target !== WAREHOUSE) return undefined;
  if (state['missing-bronze']?.status === 'done' || (missingBronzeStep(state) ?? -1) >= 1) return undefined;
  return [{ speaker: '시온', portrait: 'hero-neutral', text: '창고 문 앞에 일꾼이 서서 지키고 있다. 지금은 함부로 들어갈 수 없어.' }];
}

/** 들켰을 때: 일꾼의 외침, 그리고 창고 문 밖(나루)으로 쫓겨난다. 찾아낸 것은 그대로 기억한다. */
export const WAREHOUSE_CAUGHT_LINES: DialogueLine[] = [
  { speaker: '창고 일꾼', text: '거기 누구야! 여긴 모르간 나리 창고다. 나가!' },
  { speaker: '시온', portrait: 'hero-neutral', text: '(들켰다. 일단 나가서 다시 들어가자. 일꾼들이 고개를 돌리는 틈을 노려야 해.)' },
];

/** 창고에서 고백하는 모르간 (종을 찾은 뒤, 문 안쪽) */
export const WAREHOUSE_MORGAN = { x: 749, y: 660 };
/** 강가의 에반 곁: 모르간이 서는 자리. 퀘스트 11 뒤에는 여기서 배를 손본다. */
export const RIVERBANK_MORGAN = { x: 2840, y: 2570 };
/** 퀘스트 11에서 모르간을 데리고 강가로 옮겨 갈 때 시온이 서는 자리 */
export const RIVERBANK_HERO = { x: 2960, y: 2630 };
/** 퀘스트 12에서 모르간이 기다리는 갈대밭 늪 입구 (나루 남서쪽 길로 들어온 곳의 오른쪽 위) */
export const SWAMP_MORGAN = { x: 420, y: 860 };
/** 종의 추가 박혀 있는 진흙 (늪 동쪽, 창고 뒷문으로 나가는 길목) */
export const BELL_CLAPPER = { x: 1800, y: 830 };

/** 사내의 어머니와(서브 7 뒤) 돌아온 사내: 나루의 작은 집 안 (실내 원화 좌표) */
export const RINGER_HOME: MapId = 'in-ferry-village-house-a';
/** 돌아온 아들: 어머니의 침대 앞에서 고개를 숙이고 있다. */
const RINGER_AT_HOME: NpcDef = { ...BELL_RINGER, x: 880, y: 600, facing: 'right', storyAction: 'head-bowed', role: '돌아온 아들' };

/** 퀘스트 11·12와 서브 7에 따라 나루 사람들이 서는 자리. chapterTwoNpcs가 부른다. */
function bronzePlacement(state: QuestState, map: MapId, people: NpcDef[]): NpcDef[] {
  const bronze = missingBronzeStep(state);
  const tongue = bellTongueStep(state);
  const confessed = state['missing-bronze']?.status === 'done' || (bronze !== undefined && bronze >= 4);
  // 모르간: 우물가 → (종을 찾으면) 창고 → 강가의 에반 곁 → (퀘스트 12에서 늪까지 앞장서는 동안) 늪 입구 → 다시 강가에서 배 손질
  const inSwamp = tongue !== undefined && tongue >= 2 && tongue <= 4;
  if (map === 'ferry-village') {
    return people.flatMap(n => {
      if (n.id !== 'morgan') return [n];
      if (bronze === 3 || inSwamp) return [];
      if (!confessed) return [n];
      return [{ ...n, ...RIVERBANK_MORGAN, facing: 'right' as const, role: '사공의 길잡이',
        storyAction: bronze === 4 || tongue === 1 ? undefined : 'boat-work' }];
    });
  }
  if (map === WAREHOUSE && bronze === 3) {
    return [...people, { ...FERRY_OUTSIDE_PEOPLE[1], ...WAREHOUSE_MORGAN, facing: 'up', storyAction: 'confession-kneel' }];
  }
  if (map === 'reed-swamp' && inSwamp) return [...people, { ...FERRY_OUTSIDE_PEOPLE[1], ...SWAMP_MORGAN, facing: 'right' }];
  if (map === RINGER_HOME && state['missing-bronze']?.status === 'done') {
    return [...people, { ...BELL_RINGER_MOTHER }, ...(state['medicine-debt']?.status === 'done' ? [{ ...RINGER_AT_HOME }] : [])];
  }
  return people;
}

/** 진흙 아가리가 깨어 늪의 다른 마물이 숨은 때: 입구의 모르간을 만날 때(단계 2)부터 추를 메고 나갈 때(4)까지 (맵을 다시 열지 않고 이어진다) */
export function swampHushed(state: QuestState, map: MapId): boolean {
  const step = bellTongueStep(state);
  return map === 'reed-swamp' && step !== undefined && step >= 2 && step <= 4;
}

/** 종의 추를 메고 늪을 빠져나갈 차례인지 (story/swampEscape.ts) */
export function swampEscapeActive(state: QuestState, map: MapId): boolean {
  return map === 'reed-swamp' && bellTongueStep(state) === 4;
}

/** 떠날 채비 전 동쪽 고갯길 통로에 닿았을 때 시온이 자연스럽게 되돌아서는 대사. */
export function eastPassBlockedDialogue(state: QuestState): DialogueLine[] {
  const text = state['fern-cart']?.status === 'done'
    ? '인사도 안 하고 갈 수는 없지. 스승님, 어머니, 리네아…. 얼굴은 보고 가자.'
    : chapterTwoStarted(state)
      ? '고개 너머까지 갈 일은 없지. 그보다 남문 쪽이 시끄럽다던데, 거기부터 가 보자.'
      : state['village-raid']?.status === 'done'
    ? (state['first-sword']
      ? '리네아를 저렇게 두고 어딜 가. 대장간이랑 마을 사람들부터 보고 오자.'
      : '시아도 못 찾았고 리네아도 저런데 어딜 가. 마을 사람들부터 보고 오자.')
      : state['festival-eve']?.status === 'done'
        ? '안 돼. 다들 저기 있는데 나 혼자 어딜 가!'
        : '고개 너머는 다음에. 해 지기 전에 들어오라고 하셨잖아.';
  return [{ speaker: '시온', portrait: 'hero-neutral', text }];
}

/**
 * 2장 "떠날 채비" 이후 로웬에서 바뀌는 평소 대사. 퀘스트와 상관없이 말을 걸 때 나온다(1장 습격 뒤 대사보다 먼저).
 * 페른에게 동쪽 소식을 듣기 전(남문의 수레 진행 중)에는 1장 회복 대사를 그대로 유지한다.
 */
export function chapterTwoDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const six = chapterSixDialogue(npc, state);
  if (six) return six;
  const three = chapterThreeDialogue(npc, state);
  if (three) return three;
  if (state['fern-cart']?.status !== 'done') return undefined;
  // 종소리의 밤: 여관 문 앞의 핀은 아버지를 따라가 달라고 한다.
  const night = ferryNightStep(state);
  if (npc === 'finn' && (night === 1 || night === 2)) {
    return [{ speaker: '핀', portrait: 'finn', text: night === 1
      ? '형, 아빠를 따라가 줘! 안개 속에 뭔가 있어. 나는… 다리가 안 움직여.'
      : '아빠가 물가에 서 있어! 형, 빨리 깨워 줘!' }];
  }
  if (npc === 'finn' && state['still-ferry']?.status === 'done' && state['night-bell']?.status === 'active' && !night) {
    return [{ speaker: '핀', portrait: 'finn', text: '형, 아빠한테 방 달라고 해. 그리고 귀 꼭 막아.' }];
  }
  // 안개를 잣는 자의 끝: 고치에서 막 풀린 조안의 첫 말은 에반과의 대화(퀘스트)에서 듣는다.
  if (npc === 'joan' && mistWeaverStep(state) === 2) {
    return [
      { speaker: '사당 마당', text: '조안이 눈을 반쯤 떴다. 아직 꿈속인 듯, 곁에 있는 에반의 소매만 더듬어 찾는다.' },
      { speaker: '시온', portrait: 'hero-neutral', text: '(…숨소리가 고르다. 에반 할아버지께 먼저 가 보자.)' },
    ];
  }
  const departed = state.farewell?.status === 'done';
  const missingStep = state['missing-five']?.status === 'done' ? Infinity : state['missing-five']?.status === 'active' ? (state['missing-five'].step ?? 0) : -1;
  const mistCleared = state['mist-weaver']?.status === 'done';
  const ferryRestored = state['rising-boat']?.status === 'done' || (risingBoatStep(state) ?? 0) >= 2;
  const lines: Partial<Record<NpcId, DialogueLine[]>> = {
    ...(departed ? {
      vernel: [{ speaker: '베르넬', portrait: 'vernel', text: '유적 길? 돌이 생각보다 커서 한참 걸리겠어. 네가 돌아올 때쯤엔 뚫어 놓을게.' }],
      teon: [{ speaker: '테온', portrait: 'teon', text: '이번엔 여기 남을게. 남은 사람들은 내가 지킨다. …그러니까 너는 뒤돌아보지 말고 가.' }],
      linea: [{ speaker: '리네아', portrait: 'linea', text: '오늘 뭐 먹었는지까지 다 일지에 적어 둘게. 돌아오면 끝까지 읽어야 해.' }],
      herman: [{ speaker: '헤르만', portrait: 'herman', text: '마을 걱정은 말게. 고개 너머에서도 부디 몸 조심하게나.' }],
      serena: [
        { speaker: '세레나', portrait: 'serena', text: '잠깐 들른 거야? 밥은 먹었고? …리네아는 엄마가 보고 있으니까 한술 뜨고 가.' },
        { speaker: '시온', portrait: 'hero-neutral', text: '네, 잠깐 얼굴만 뵈러 왔어요. 엄마도 끼니 거르지 마세요.' },
      ],
      ruan: [{ speaker: '루안', portrait: 'ruan', text: state['refugee-column']?.status === 'done'
        ? '오랜만이구나. 어깨에 힘이 빠졌어. …길에서 좋은 걸 배운 모양이다.'
        : '이제 앉았다 일어나는 건 혼자 한다. …너는 급할 때 숨부터 멈추더라. 그것만 고쳐라.' }],
      eila: state['lily-gate']?.status === 'done'
        ? [{ speaker: '에일라', portrait: 'eila', text: '하얀 샘의 치유사를 만났다고? 다행이구나, 정말. 리네아는 내가 매일 보고 있으니 걱정 마.' }]
        : [
            { speaker: '에일라', portrait: 'eila', text: '리네아는 내가 매일 보고 있어. 너는? 물약 병은 안 비었니?' },
            { speaker: '시온', portrait: 'hero-neutral', text: '아직 넉넉해요. 리네아 잘 부탁드려요, 선생님.' },
          ],
      doran: [{ speaker: '도란', portrait: 'doran', text: '밖에 좀 돌아다니더니 눈매가 달라졌군. 칼 무뎌졌으면 이리 내.' }],
      merina: [
        { speaker: '메리나', portrait: 'merina', text: '시온! 밖에서는 약초 구하기 힘들지? 잔뜩 말려 뒀으니까 챙겨 가.' },
        { speaker: '시온', portrait: 'hero-neutral', text: '고마워요, 메리나 누나. 들른 김에 넉넉히 챙겨 갈게요.' },
      ],
      rosetta: [
        { speaker: '로제타', portrait: 'rosetta', text: '어머, 시온! 눈 밑이 시커멓네. 방 비었으니까 한숨 자고 가.' },
        { speaker: '시온', portrait: 'hero-neutral', text: '고맙습니다, 아주머니. 시간 되면 잠깐 눈 좀 붙이고 갈게요.' },
      ],
    } : {}),
    ...(state['night-bell']?.status === 'done' && !ferryInnRepaired(state) ? {
      // 종소리의 밤: 그날 밤 솜을 끼고 깊이 잠들어 남편이 나가는 줄도 몰랐다.
      'innkeeper-wife': [
        { speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: '그날 밤 일은 핀한테 들었어요. 저는 솜을 꼭 끼고 자느라… 그이가 나가는 줄도 몰랐어요.' },
        { speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: '오늘부터는 제가 문 앞에 누워 잘 거예요. 나가려면 저를 밟고 나가라지요.' },
      ],
    } : ferryInnRepaired(state) ? {
      'innkeeper-wife': state['night-bell']?.status === 'done'
        ? [
          { speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: '지붕도 고쳐 주시고, 그이까지 데려와 주시고…. 오늘 저녁은 그냥 드세요. 돈 받으면 제가 혼나요.' },
        ]
        : [{ speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: '이제 물받이 대야를 치웠어요. 밤에 똑똑 소리가 안 나니까 어찌나 좋은지.' }],
    } : {}),
    // 종소리의 밤 끝에 핀이 "아는 걸 다 말해 주겠다"고 했다. 그 이야기(퀘스트 8)는 가족들을 다 만난 뒤에 듣는다.
    ...(state['night-bell']?.status === 'done' ? {
      finn: [{ speaker: '핀', portrait: 'finn', text: state['that-night'] && thatNightStep(state) === undefined
        ? '토비 형까지 갔대… 그 아저씨를 잡았는데도. 형, 강 쪽 종소리는 진짜였어. 오늘 밤도 귀 꼭 막아.'
        : state['two-bells']?.status === 'done'
        ? '그 아저씨를 잡았는데도… 강 쪽 종소리는 진짜 같았어. 형, 오늘 밤도 귀 꼭 막아.'
        : state['missing-five']?.status === 'done'
        ? '형, 사람들 얘기 다 들었지? …나도 아무한테도 말 안 한 게 있어. 조금만 더 생각해 보고 말해 줄게.'
        : '사라진 사람들 집부터 가 봐. 다들 그날 밤 뭘 들었는지… 그다음에 내가 본 거 말해 줄게.' }],
    } : {}),
    // 퀘스트 8에서 사내를 데려간 뒤 모르간은 앞장서 마을을 달랜다(아직 좋은 사람으로 보인다).
    ...((twoBellsStep(state) ?? 0) >= 2 || state['two-bells']?.status === 'done' ? {
      morgan: [{ speaker: '모르간', portrait: 'morgan', text: state['that-night'] && thatNightStep(state) === undefined
        ? '토비까지… 그, 쌀과 등불은 계속 나눠 드리겠습니다. 곧, 곧 괜찮아질 겁니다.'
        : '그놈 일은 제가 맡았습니다. 마을을 겁준 대가는 단단히 치르게 하지요. 이제 곧 괜찮아질 겁니다.' }],
    } : {}),
    // 퀘스트 11 자백 뒤(step 4~5 및 완료 후): 모르간은 강가에서 배를 손본다. 추와 귀마개 이야기는 마르타가 종의 추를 확인한 뒤부터 한다.
    ...((missingBronzeStep(state) ?? -1) >= 4 || state['missing-bronze']?.status === 'done' ? (() => {
      const bellProgress = state['bell-tongue'];
      const clapperKnown = bellProgress?.status === 'done' || (bellProgress?.status === 'active' && (bellProgress.step ?? 0) >= 1);
      const clapperAsked = bellProgress?.status === 'done' || (bellProgress?.status === 'active' && (bellProgress.step ?? 0) >= 2);
      const evanHeard = (missingBronzeStep(state) ?? -1) >= 5 || state['missing-bronze']?.status === 'done';
      return {
        morgan: [{ speaker: '모르간', portrait: 'morgan', text: bellProgress?.status === 'done'
          ? '배 바닥은 다 메웠소. 말뚝 물길은 내 손이 기억하지. 섬까지는… 내가 젓겠소.'
          : clapperAsked ? '배 바닥을 손보는 중이오. …추 이야기라면, 내가 늪에 버린 거요.'
          : evanHeard ? '배 바닥부터 손보고 있소. 대장간 준비가 끝나면 언제든 노를 잡겠소.'
          : '…에반 어른께 먼저 말씀드리겠소. 물길은 내가 다 털어놓을 테니.' }],
        evan: [{ speaker: '에반', portrait: 'evan', text: bellProgress?.status === 'done'
          ? '준비되는 대로 뜨자. …내 딸이 거기 있다.'
          : clapperKnown ? '추를 달고 귀마개만 되면 나도 간다. 그때까지 배는 내가 보고 있으마.'
          : '배는 내가 보고 있으마. 대장간 준비가 끝나는 대로 바로 뜨자.' }],
      };
    })() : {}),
    ...(state['missing-bronze']?.status === 'done' ? {
      'bell-ringer-mother': [{ speaker: '사내의 어머니', portrait: 'bell-ringer-mother', text: state['medicine-debt']?.status === 'done'
        ? '약이 잘 들어요. 아들이 요즘은 일찍 들어와요. 고마워요, 젊은이.'
        : '우리 아들이 자꾸 늦게 오네요. 내 약 때문에 무리하는 건 아닌지….' }],
      ...(state['medicine-debt']?.status === 'done' ? {
        'bell-ringer': [{ speaker: '종을 울리던 사내', portrait: 'bell-ringer', text: '…어머니 약값은 제가 벌어서 갚겠습니다. 이번엔 정직하게요.' }],
      } : {}),
    } : {}),
    ...(state['kite-again']?.status === 'done' ? {
      finn: [{ speaker: '핀', portrait: 'finn', text: '형, 우리 연 봤지? 섬보다 높이 떴어! 다음엔 아빠도 데려와서 같이 날릴 거야.' }],
    } : {}),
    ...(state['river-angler']?.status === 'done' ? {
      'fishing-elder': [{ speaker: '낚시 노인', portrait: 'fishing-elder', text: '새벽 종소리 듣고 나서 던지면 잘 물어. 옛날에도 꼭 그랬지. 다음엔 자네도 한 대 들고 오게.' }],
    } : {}),
    ...(state['tangled-nets']?.status === 'done' ? {
      'ferry-fisher': [{ speaker: '나루 어부', portrait: 'ferry-fisher', text: '그물은 다 말려 놨어. 이제 저놈의 안개만 없어지면 되는데.' }],
    } : {}),
    ...(missingStep > 1 ? {
      'fisher-daughter': [{ speaker: '어부의 딸', portrait: 'fisher-daughter', text: '아빠가 강에서 잃은 형 이름을 부르며 나가셨어요…. 제발 무사히 돌아오셔야 할 텐데.' }],
    } : {}),
    ...(missingStep > 2 ? {
      'herbalist-elder': [{ speaker: '약초 가게 할머니', portrait: 'herbalist-elder', text: '영감이 먼저 간 딸아이를 찾는다고 문을 열었지…. 내가 조금만 더 붙잡았어야 했는데.' }],
    } : {}),
    ...(missingStep > 3 ? {
      'mill-apprentice': [{ speaker: '방앗간 젊은이', portrait: 'mill-apprentice', text: '형이 군대에서 돌아오지 못한 친구 이름을 부르며 나갔어요…. 꼭 찾아 주세요, 부탁드립니다.' }],
    } : {}),
    // 퀘스트 14 "안개를 잣는 자" 뒤: 에반·모르간과 마을 사람들은 귀환 직후 안개가 걷힌 것을 안다.
    ...(mistCleared ? {
      ...(state['kite-again']?.status !== 'done' ? {
        finn: [{ speaker: '핀', portrait: 'finn', text: '안개가 다 걷혔어! 토비 형도 돌아왔고… 형, 진짜 고마워!' }],
      } : {}),
      'ferry-fisher': [{ speaker: '나루 어부', portrait: 'ferry-fisher', text: '안개가 걷히니 강바람이 이렇게 시원한 줄 몰랐어. 다들 무사히 돌아와서 정말 다행이야.' }],
      'fisher-daughter': [{ speaker: '어부의 딸', portrait: 'fisher-daughter', text: '아빠가 돌아왔어요! 아직 기운이 없으시지만… 이제 정말 괜찮대요.' }],
      'herbalist-elder': [{ speaker: '약초 가게 할머니', portrait: 'herbalist-elder', text: '영감이 무사히 돌아왔어. 아직 쉬고 있지만 숨소리가 고르구나. …정말 고맙네.' }],
      'mill-apprentice': [{ speaker: '방앗간 젊은이', portrait: 'mill-apprentice', text: '형이 돌아왔어요! 아직 눕혀 뒀는데, 금방 기운 차릴 거예요. 정말 감사합니다.' }],
      evan: [{ speaker: '에반', portrait: 'evan', text: joanBackAtFerry(state)
        ? '조안이 왔다. 들어오자마자 노부터 잡더구나. …강 건널 거면 그 애한테 말해라.'
        : joanLeftParty(state)
          ? '배는 다시 뜬다. 조안은 아직 버들목이냐? …서두를 건 없다고 전해라.'
          : state['rising-boat']?.status === 'done'
            ? '배는 다시 뜬다. 잘 다녀와라. …조안, 끼니 거르지 말고.'
            : '조안이 배고프다는구나. …살았다는 소리지.' }],
      ...(risingBoatStep(state) === 2 ? {
        joan: [{ speaker: '조안', portrait: 'joan', text: '봐, 나 이제 혼자 서. 저녁에 모르간 아저씨가 할 말이 있대. 너도 와.' }],
      } : {}),
      morgan: [{ speaker: '모르간', portrait: 'morgan', text: state['rising-boat']?.status === 'done' || risingBoatStep(state) === 3
        ? '갚아야 할 빚이 많소. 곡식은 굶는 집부터 보냈고, 밤엔 망루에 오르오. 낮엔 여섯 집을 돌고 나루 수리도 거들지. …문을 안 열어 주는 집도 있더군. 내일 또 가 볼 거요.'
        : '다들 돌아왔소. …이제 내 차례요.' }],
    } : {}),
    ...(ferryRestored ? {
      ...(state['kite-again']?.status !== 'done' ? {
        finn: [{ speaker: '핀', portrait: 'finn', text: '토비 형 왔어! 나 어젯밤에 귀 안 막고 잤다? 진짜로!' }],
      } : {}),
      'fog-innkeeper': [{ speaker: '여관 주인', portrait: 'fog-innkeeper', text: '어제는 창을 열어 놓고 잤다네. 물소리가 나더군. …맞아, 원래 이런 소리였지.' }],
      'innkeeper-wife': [{ speaker: '핀의 어머니', portrait: 'innkeeper-wife', text: ferryInnRepaired(state)
        ? '지붕도 안 새고, 그이도 밤새 코 골고. 요즘은 다들 늦잠을 자서 탈이에요.'
        : '핀이 어젯밤엔 코를 다 골더라고요. 얼마 만인지 몰라요.' }],
      'ferry-fisher': [{ speaker: '나루 어부', portrait: 'ferry-fisher', text: '오랜만에 그물 던졌더니 장화가 올라왔어. 한 짝만. 그래도 좋더라고!' }],
      'mill-apprentice': [{ speaker: '방앗간 젊은이', portrait: 'mill-apprentice', text: '형이 누워서도 잔소리예요. 방아는 그렇게 돌리는 게 아니라나. …대장간 일은, 정말 죄송했어요.' }],
      'fisher-daughter': [{ speaker: '어부의 딸', portrait: 'fisher-daughter', text: '아빠가 제가 기운 그물을 보더니 다 틀렸대요. 처음부터 다시 배우고 있어요!' }],
      'herbalist-elder': [{ speaker: '약초 가게 할머니', portrait: 'herbalist-elder', text: '영감이 눈뜨자마자 국부터 찾지 뭔가. 사십 년을 살아도 그 소리가 제일 먼저야. …고맙구나.' }],
      marta: [{ speaker: '마르타', portrait: 'marta', text: '습기가 빠지니 불이 잘 붙는다. …칼 이리 내 봐라. 온 김에 보자.' }],
    } : {}),
  };
  return lines[npc];
}

/** 퀘스트 1의 나방 쫓기 단계인지 (남쪽 들판에 잿빛 나방 넷이 남아 있다) */
export function fernMothHunt(state: QuestState): boolean {
  const progress = state['fern-cart'];
  if (progress?.status !== 'active') return false;
  return currentObjective(questDef('fern-cart'), progress).monster === 'ashen-moth';
}

/** 서브 퀘스트 9 "다시 나는 연": 핀이 연을 날리는 윗선착장 끝 (강 위로 바람이 트여 있다) */
export const FINN_KITE_SPOT = { x: 3480, y: 1050 };

/** 서브 9를 받은 뒤 끝날 때까지 핀은 여관이 아니라 윗선착장에 있다. */
export function kiteFinnOutside(state: QuestState): boolean {
  return state['kite-again']?.status === 'active' || state['kite-again']?.status === 'ready';
}

/** 서브 9의 연 날리기 단계인지 (핀에게 말을 걸면 연을 띄운다) */
export function kiteFlightReady(state: QuestState): boolean {
  const progress = state['kite-again'];
  return progress?.status === 'active' && currentObjective(questDef('kite-again'), progress).spot === 'finn-kite';
}

/** 서브 퀘스트 8 "강가의 낚시꾼": 아래 선착장(나루 동쪽 강) 둘레 물속의 물 마물 셋. 선착장 가장자리에서 칼이 닿는 물속이다. */
export const RIVER_ANGLER_POINTS = [{ x: 3230, y: 2240 }, { x: 3660, y: 2240 }, { x: 3600, y: 2005 }];
/** 강가의 낚시꾼의 물 마물 레벨 (안개를 잣는 자 뒤라 늪보다 조금 높다) */
export const RIVER_ANGLER_LEVEL = 12;

/** 서브 퀘스트 8의 물 마물 잡기 단계인지 */
export function riverAnglerHunt(state: QuestState): boolean {
  const progress = state['river-angler'];
  if (progress?.status !== 'active') return false;
  return currentObjective(questDef('river-angler'), progress).monster === 'river-fish-hunter';
}

/** 강가의 낚시꾼을 받을 수 있거나 하는 중이면 나루에서 물 마물 그림을 미리 불러 둔다(받자마자 맵을 다시 열지 않고 나타난다). */
export function riverAnglerPreload(state: QuestState, map: MapId): Array<{ key: 'river-fish-hunter' }> {
  return map === 'ferry-village' && state['mist-weaver']?.status === 'done' && state['river-angler']?.status !== 'done'
    ? [{ key: 'river-fish-hunter' }] : [];
}

/** 물 마물 잡기 단계 동안 나루에 나오는 물 마물 (보통 몬스터처럼 다시 솟아난다) */
export function riverAnglerSpawns(state: QuestState, map: MapId): Array<{ key: 'river-fish-hunter'; x: number; y: number }> {
  if (map !== 'ferry-village' || !riverAnglerHunt(state) || ferryNight(state)) return [];
  return RIVER_ANGLER_POINTS.map(p => ({ key: 'river-fish-hunter', ...p }));
}

/** 갈대밭 늪의 갈대 묶음 셋 (서브 퀘스트 "새는 지붕", 줍는 차례대로) */
export const REED_BUNDLES = [{ x: 560, y: 620 }, { x: 1150, y: 1240 }, { x: 1900, y: 640 }];
/** 갈대밭 늪 물가의 엉킨 그물 셋 (서브 퀘스트 "엉킨 그물", 푸는 차례대로) */
export const TANGLED_NETS = [{ x: 1000, y: 760 }, { x: 1480, y: 980 }, { x: 1620, y: 560 }];

/**
 * 살펴보기 자리에 함께 그리는 소품 그림 (보일 때만). 텍스처 키, 원본 파일, 화면 너비.
 * 갈대 묶음은 src/assets/maps/ferry-village/quest-art/leaking-roof/, 그물은 reed-swamp/quest-art/tangled-nets/.
 */
export const STORY_SPOT_ART: Record<string, readonly StorySpotArt[]> = {
  'story-toby-trail-1': [{ key: 'quest-barefoot-1', width: 96, flat: true }],
  'story-toby-trail-2': [{ key: 'quest-barefoot-2', width: 84, flat: true }],
  'story-bronze-shard': [{ key: 'quest-bronze-shard', width: 42, flat: true }],
  'story-reed-kite': [
    { key: 'quest-reed-kite', width: 72, dx: -31, dy: -16 },
    { key: 'quest-muddy-brass-bell', width: 48, flat: true, dx: 32, dy: 17 },
  ],
  ...Object.fromEntries([1, 2, 3, 4, 5].map(i =>
    [`story-pass-herb-${i}`, [{ key: `quest-pass-herb-${i % 2 + 1}`, width: 58 }]])),

  ...Object.fromEntries(REED_BUNDLES.map((_, i) => [`story-reed-bundle-${i + 1}`, [{ key: 'quest-reed-bundle', width: 200 }]])),
  ...Object.fromEntries(TANGLED_NETS.map((_, i) => [`story-tangled-net-${i + 1}`, [{ key: `quest-net-${i + 1}`, width: 190 }]])),
};

/** 고갯길 약초 다섯 포기 (서브 퀘스트 "쉼터의 약초", 캐는 차례대로) */
export const PASS_HERBS = [{ x: 700, y: 1100 }, { x: 1500, y: 2750 }, { x: 2300, y: 1250 }, { x: 3300, y: 2700 }, { x: 4180, y: 1380 }];

/**
 * 2장의 살펴보기 자리. 그 퀘스트의 그 단계일 때만 그 맵에 나타난다.
 *  - 고개 꼭대기(퀘스트 4): 고갯길이 동쪽 절벽 모서리 아래로 사라지는 곳
 *  - 대장간 화덕(퀘스트 5): 마르타의 대장간 안, 왼쪽 안쪽의 화덕과 풀무 앞
 *  - 핀의 연(퀘스트 5): 갈대밭 늪 동쪽 끝 덤불 곁 진흙
 */
const STORY_SPOTS: ReadonlyArray<{ quest: QuestId; map: MapId; spot: InspectSpot; at: Interactable }> = [
  { quest: 'pass-shelter', map: 'east-pass', spot: 'pass-summit', at: { id: 'story-pass-summit', x: 4560, y: 990, radius: 110, markerHeight: 55 } },
  // 대장간 안 왼쪽 안쪽의 화덕과 풀무 앞 (실내 원화 좌표)
  { quest: 'still-ferry', map: 'in-ferry-marta-smithy', spot: 'ferry-forge', at: { id: 'story-ferry-forge', x: 340, y: 590, radius: 110, markerHeight: 150 } },
  { quest: 'still-ferry', map: 'reed-swamp', spot: 'reed-kite', at: { id: 'story-reed-kite', x: 1780, y: 1250, radius: 110, markerHeight: 90 } },
  // 퀘스트 9: 대장간 앞에서 강가까지 이어진 토비의 맨발 자국
  ...TOBY_TRAIL.map((p, i) => ({
    quest: 'that-night' as const, map: 'ferry-village' as const, spot: `toby-trail-${i + 1}` as InspectSpot,
    at: { id: `story-toby-trail-${i + 1}`, ...p, radius: 100, markerHeight: 55 },
  })),
  // 퀘스트 8: 붙잡힌 사내가 서 있던 진흙 (초록 녹이 슨 청동 부스러기)
  { quest: 'two-bells', map: 'ferry-village', spot: 'bronze-shard', at: { id: 'story-bronze-shard', x: BELL_RINGER_SPOT.x - 20, y: BELL_RINGER_SPOT.y + 20, radius: 100, markerHeight: 55 } },
  // 퀘스트 10: 주물터 가는 길의 여울가 발자국, 물가 바위의 실, 주물터 벽의 노래 (world/abandonedFoundry.ts)
  { quest: 'marta-song', map: 'abandoned-foundry', spot: 'ford-tracks', at: { id: 'story-ford-tracks', x: FORD_TRACKS.x, y: FORD_TRACKS.y - 40, radius: 120, markerHeight: 60 } },
  { quest: 'marta-song', map: 'abandoned-foundry', spot: 'sia-thread', at: { id: 'story-sia-thread', x: SIA_THREAD_ROCK.x + 10, y: SIA_THREAD_ROCK.y + 45, radius: 100, markerHeight: 110 } },
  { quest: 'marta-song', map: 'abandoned-foundry', spot: 'song-wall', at: { id: 'story-song-wall', x: SONG_WALL.x, y: SONG_WALL.y + 60, radius: 120, markerHeight: 240 } },
  // 퀘스트 11: 창고의 운반 장부와 안쪽 구석의 천 덮인 종, 퀘스트 12: 진흙 속의 종 추
  { quest: 'missing-bronze', map: WAREHOUSE, spot: 'warehouse-ledger', at: { id: 'story-warehouse-ledger', ...WAREHOUSE_LEDGER, radius: 90, markerHeight: 120 } },
  { quest: 'missing-bronze', map: WAREHOUSE, spot: 'warehouse-bell', at: { id: 'story-warehouse-bell', ...WAREHOUSE_BELL, radius: 90, markerHeight: 150 } },
  { quest: 'bell-tongue', map: 'reed-swamp', spot: 'bell-clapper', at: { id: 'story-bell-clapper', ...BELL_CLAPPER, radius: 110, markerHeight: 70 } },
  // 서브 퀘스트 "새는 지붕": 갈대밭 늪의 묶어 둔 갈대 세 묶음, "엉킨 그물": 물가 마물 곁에 엉킨 그물 셋
  ...REED_BUNDLES.map((p, i) => ({
    quest: 'leaky-roof' as const, map: 'reed-swamp' as const, spot: `reed-bundle-${i + 1}` as InspectSpot,
    at: { id: `story-reed-bundle-${i + 1}`, ...p, radius: 100, markerHeight: 70 },
  })),
  ...TANGLED_NETS.map((p, i) => ({
    quest: 'tangled-nets' as const, map: 'reed-swamp' as const, spot: `tangled-net-${i + 1}` as InspectSpot,
    at: { id: `story-tangled-net-${i + 1}`, ...p, radius: 110, markerHeight: 90 },
  })),
  // 서브 퀘스트 "쉼터의 약초": 고갯길의 바위 그늘·절벽 밑 다섯 곳. 지금 캘 차례인 한 포기만 보인다.
  ...PASS_HERBS.map((p, i) => ({
    quest: 'dor-herbs' as const, map: 'east-pass' as const, spot: `pass-herb-${i + 1}` as InspectSpot,
    at: { id: `story-pass-herb-${i + 1}`, ...p, radius: 100, markerHeight: 55 },
  })),
];

export function chapterTwoSpots(state: QuestState, map: MapId): Interactable[] {
  return [...chapterThreeSpots(state, map), ...[...STORY_SPOTS, ...ISLAND_SPOTS].filter(s => {
    const progress = state[s.quest];
    return s.map === map && progress?.status === 'active' && currentObjective(questDef(s.quest), progress).spot === s.spot;
  }).map(s => s.at)];
}

const HERB_LINES = [
  '바위 그늘에 잎이 톱니 같은 풀이 숨어 있다. 윗잎만 조심스레 땄다.',
  '절벽 밑 물기 젖은 흙에 약초가 두 포기 붙어 자란다. 한 포기만 남기고 땄다.',
  '마른 덤불 사이로 톱니 잎이 고개를 내밀었다. 서리를 맞아 향이 짙다.',
  '바위틈에서 약초를 땄다. 손끝에 쌉싸름한 냄새가 오래 남는다.',
  '고개 동쪽 끝 바위 아래, 마지막 한 포기. 이제 쉼터로 돌아가자.',
];

const REED_LINES = [
  '누군가 베어 묶어 둔 갈대 한 묶음. 잘 말라 가볍다. 어깨에 둘러멨다.',
  '물가 언덕에 갈대 묶음이 기대어 있다. 진흙을 털어 내고 챙겼다.',
  '늪 동쪽 덤불 곁의 마지막 한 묶음. 이만하면 지붕 한쪽은 덮겠다.',
];
const NET_LINES = [
  '갈대 뿌리에 그물이 칭칭 감겨 있다. 찢기지 않게 매듭을 하나씩 풀어 걷었다.',
  '그물 코마다 진흙과 물풀이 엉겨 있다. 마물이 물고 늘어진 자국도 있다. 천천히 풀어 냈다.',
  '마지막 그물은 부표까지 엉켜 있었다. 부표째 풀어 말아 들었다.',
];

export const CHAPTER_TWO_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-warehouse-ledger': [
    { speaker: '모르간의 창고', text: '밀가루 자루 위에 두꺼운 장부가 펼쳐져 있다. 쌀, 등불 기름, 그리고 날짜마다 같은 줄.' },
    { speaker: '모르간의 창고', text: '"청동 한 점 — 뒷문 → 늪 → 창고." "노란 밀랍 두 자루 — 대장간." 날짜는 첫 실종이 있기 며칠 전이다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(뒷문으로 늪을 돌아 날랐어. 안쪽 구석을 봐야겠다.)' },
  ],
  'story-warehouse-bell': [
    { speaker: '모르간의 창고', text: '구석의 천을 들추자 초록 녹이 슨 청동이 드러났다. 사람 키만 한 종이다. 종 입 안이 텅 비어 있다.' },
    { speaker: '모르간의 창고', text: '곁의 자루에는 노란 밀랍 덩어리가 들어 있다. 핀이 본 사내들 귀의 그것이다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(사당의 종… 그리고 마르타 할머니의 밀랍. 둘 다 여기 있었어.)' },
    { speaker: '모르간의 창고', text: '그때 등 뒤에서 창고 문이 열렸다.' },
  ],
  'story-bell-clapper': [
    { speaker: '갈대밭 늪', text: '진흙 속에 무언가가 박혀 있다. 팔뚝만 한 청동 추다.' },
    { speaker: '갈대밭 늪', text: '끌어올리자 추 끝이 녹 사이로 희미하게 빛났다. 종의 혀다. 끈으로 묶어 등에 멨다. 걸음이 묵직해진다.' },
    { speaker: '갈대밭 늪', text: '그때 발밑의 진흙이 크게 부풀었다. 쇠 냄새를 맡던 것이 눈을 떴다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(…저걸 칼로? 안 돼. 뛰자. 서쪽 입구, 모르간 씨한테!)' },
  ],
  ...Object.fromEntries(REED_LINES.map((text, i) => [`story-reed-bundle-${i + 1}`, [{ speaker: '갈대밭 늪', text }]])),
  ...Object.fromEntries(NET_LINES.map((text, i) => [`story-tangled-net-${i + 1}`, [{ speaker: '갈대밭 물가', text }]])),
  ...Object.fromEntries(HERB_LINES.map((text, i) => [`story-pass-herb-${i + 1}`, [{ speaker: '고갯길 약초', text }]])),
  'story-pass-summit': [
    { speaker: '고개 꼭대기', text: '아침 해가 고개 너머에서 떠올랐다. 그 아래로 넓은 강이 굽이쳐 흐른다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '저 지붕들이 물안개 나루구나. …해가 떴는데 안개가 그대로네.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '배가 한 척도 안 떠 있어. 다 묶여 있네.' },
  ],
  'story-ferry-forge': [
    { speaker: '대장간 화덕', text: '풀무를 밟을 때마다 화덕의 숯이 붉게 살아난다. 열기에 얼굴이 달아오른다.' },
    { speaker: '대장간 화덕', text: '화덕 뒤 벽에 누렇게 바랜 그림이 걸려 있다. 커다란 종이다. 둘레에 알 수 없는 옛 글자가 빙 둘러 새겨져 있다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '대장간에 웬 종 그림이지. 마르타 할머니께 여쭤봐야겠다.' },
  ],
  'story-toby-trail-1': [
    { speaker: '광장의 흙길', text: '젖은 흙에 작은 맨발 자국이 찍혀 있다. 비틀거리지도, 서두르지도 않은 일정한 걸음이다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '앓던 애가 이렇게 반듯하게 걸을 리가 없어. …자면서 걸어간 거야. 강 쪽이다.' },
  ],
  'story-toby-trail-2': [
    { speaker: '강가', text: '맨발 자국이 물가까지 곧게 이어지다가, 물에 닿는 곳에서 끊겼다. 미끄러진 자국도, 허우적거린 흔적도 없다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '빠진 게 아니야. 여관 아저씨처럼 안개 위로 걸어갔어. …에반 할아버지라면 봤을지도 몰라.' },
  ],
  'story-bronze-shard': [
    { speaker: '창고 뒤 갈대밭', text: '사내가 서 있던 진흙에 손톱만 한 쇳조각이 박혀 있다. 초록 녹이 두껍게 슨 청동 부스러기다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '놋쇠 종이랑은 색이 달라. 청동인가? 엄청 오래돼 보이는데…. 이게 왜 여기 있지?' },
    { speaker: '시온', portrait: 'hero-neutral', text: '일단 챙기자. 핀이 기다리겠다.' },
  ],
  'story-ford-tracks': [
    { speaker: '여울가', text: '물가 진흙에 커다란 짐승 발자국이 줄지어 찍혀 있다. 발톱 자국이 깊다. 무언가 무거운 것을 지고 걸은 듯 뒷발이 더 깊이 박혔다.' },
    { speaker: '여울가', text: '발자국은 개울 둑을 따라 큰 강으로 향한다. 개울물이 큰 강에 드는 자리에서 자국이 물에 잠긴다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '에반 할아버지가 본 데가 여기구나. 여기서 큰 강을 건넜어. …이 깊은 발자국이, 등에 뭘 진 그놈이겠지.' },
  ],
  'story-sia-thread': [
    { speaker: '물가 바위', text: '물가 바위 모서리에 실 한 가닥이 걸려 바람에 흔들린다. 바위에 쓸려 끊어진 듯 끝이 해져 있다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '…이 색. 그날 밤 골목에서 주운 시아의 머리끈이랑 같아.' },
    { speaker: '물가 바위', text: '시온은 실을 조심스레 풀어 한참 손에 쥐고 있었다. 그리고 말없이 품에 넣었다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(…아직 아무것도 모르는 거야. 그래도, 이 길이 맞아.)' },
  ],
  'story-song-wall': [
    { speaker: '주물터 벽', text: '무너진 공방 벽에 연장걸이가 남아 있다. 이끼를 걷어 내자 가운데 돌판에 옛 글씨가 새겨져 있다.' },
    { speaker: '주물터 벽', text: '"청동이 잠들면 안개가 깬다 / 꿈을 잣는 손이 사람을 부른다"' },
    { speaker: '주물터 벽', text: '"혀를 단 청동이 다시 울면 / 안개는 다시 긴 잠에 든다"' },
    { speaker: '시온', portrait: 'hero-neutral', text: '꿈을 잣는 손이 사람을 부른다…. 이거였어. 밤마다 부르던 게. 마르타 할머니한테 가자.' },
  ],
  'story-reed-kite': [
    { speaker: '갈대밭 진흙', text: '갈대 끝에 빨간 연이 걸려 있다. 살살 풀어 내리자, 발밑 진흙 속에서 무언가가 반짝인다.' },
    { speaker: '갈대밭 진흙', text: '손바닥만 한 놋쇠 종이다. 흔들자 둔하고 짧은 소리가 난다. 진흙이 묻었을 뿐 녹슬지 않았다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '버린 지 얼마 안 됐네. 누가 이런 데다 종을…? 일단 연부터. 핀이 목 빠지게 기다리겠다.' },
  ],
};

/** 고개 쉼터에서 쉬어 갈 수 있는지: "고개의 쉼터"를 끝낸 뒤 도르에게 말하면 묻는다 */
export function shelterRestOpen(state: QuestState): boolean {
  return state['pass-shelter']?.status === 'done';
}

// ---------------------------------------------------------------- 퀘스트 13 "안개섬", 14 "안개를 잣는 자", 15 "다시 뜨는 배"

/** 진행 중인 퀘스트의 단계 (진행 중이 아니면 undefined) */
function activeStep(state: QuestState, id: QuestId): number | undefined {
  const p = state[id];
  return p?.status === 'active' ? (p.step ?? 0) : undefined;
}
export const mistIslandStep = (state: QuestState) => activeStep(state, 'mist-island');
export const mistWeaverStep = (state: QuestState) => activeStep(state, 'mist-weaver');
export const risingBoatStep = (state: QuestState) => activeStep(state, 'rising-boat');

/** 조안: 구출되기 전에는 고치 속, 퀘스트 15에서 나루에 돌아와 일어서고, 끝나면 동료가 된다(entities/companion.ts). */
export const JOAN: NpcDef = { id: 'joan', name: '조안', role: '에반의 딸', x: 0, y: 0, height: 142, dialogue: 'npc-joan', facing: 'down' };
/** 퀘스트 15의 나루 강가: 부축받아 서는 조안(에반과 한 그림), 이튿날 아침 길잡이로 나서는 조안 */
export const JOAN_RIVERBANK = { x: 3060, y: 2480 };
export const FISHER_REUNION = { x: 3030, y: 2575 };
export const JOAN_MORNING = { x: 2650, y: 2720 };
/** 나루 강가에서 안개섬으로 가는 배 (퀘스트 13에서 건너간 뒤로) */
export const FERRY_ISLAND_BOAT: Interactable = {
  id: 'ferry-island-boat', x: 3160, y: 2720, radius: 110, markerHeight: 120,
  enter: { to: 'mist-island', at: { ...ISLAND_LANDING }, label: '배를 타고 안개섬으로', boat: true },
};

/** 섬에 건너간 뒤로(퀘스트 13 단계 2부터) 나루와 섬을 배로 오갈 수 있다. */
export function islandOpen(state: QuestState): boolean {
  const step = mistIslandStep(state);
  return (step !== undefined && step >= 2) || state['mist-island']?.status === 'done';
}

/** 섬의 일(퀘스트 13 단계 2 ~ 퀘스트 15 단계 0)이 끝나기 전에는 모래톱의 배로 돌아가지 않는다. */
export function islandBoatBlock(state: QuestState, from: MapId, to: MapId): DialogueLine[] | undefined {
  if (from !== 'mist-island' || to !== 'ferry-village') return undefined;
  if (state['rising-boat']?.status === 'done' || (risingBoatStep(state) ?? 0) >= 1) return undefined;
  if (!islandOpen(state)) return undefined;
  return [{ speaker: '모르간', portrait: 'morgan', text: state['mist-weaver']?.status === 'done' || mistWeaverStep(state) === 2
    ? '사람들을 다 태우고 함께 갑시다. 모래톱에서 기다리겠소.'
    : '종을 걸기 전엔 못 돌아가오. 섬 사람들을… 두고 갈 수는 없소.' }];
}

/** 섬의 일을 하는 동안 쓰러지면 섬의 모래톱에서 다시 일어난다(배와 사람들이 거기 있다). */
export function islandRestart(state: QuestState): { x: number; y: number } | undefined {
  const onIsland = (mistIslandStep(state) ?? -1) >= 2 || mistWeaverStep(state) !== undefined || risingBoatStep(state) === 0;
  return onIsland ? { ...ISLAND_LANDING } : undefined;
}

/** 버티기 보스전을 할 차례인지: 퀘스트 14 단계 1, 안개섬 */
export function holdoutActive(state: QuestState, map: MapId): boolean {
  return map === 'mist-island' && mistWeaverStep(state) === 1;
}

/** 고치가 풀렸는지(버티기를 마친 뒤): 고치 대신 깨어난 사람들을 그린다. */
/** 서브 10 "사당의 등불"로 사당 안 등잔에 불을 붙였는지 (에반에게 알리는 단계부터) */
export function shrineLit(state: QuestState): boolean {
  const q = state['shrine-lantern'];
  return q?.status === 'done' || (q?.status === 'active' && (q.step ?? 0) >= 3);
}

/** 토비가 대장간 풀무로 돌아왔는지: 조안이 혼자 일어선 날(다시 뜨는 배 단계 2)부터 */
export function tobyAtForge(state: QuestState): boolean {
  return state['rising-boat']?.status === 'done' || (risingBoatStep(state) ?? 0) >= 2;
}

export function cocoonsReleased(state: QuestState): boolean {
  return state['mist-weaver']?.status === 'done' || mistWeaverStep(state) === 2;
}
/** 고치가 섬에 있는지: 퀘스트 15가 시작되면 깨어난 사람들은 모래톱 배로 옮겨진다. */
export function cocoonsOnIsland(state: QuestState): boolean {
  return !(state['rising-boat']?.status === 'done' || risingBoatStep(state) !== undefined);
}

/** 모래톱 곁: 섬을 둘러보는 동안 종을 지키는 에반과 모르간 */
const LANDING_EVAN = { x: ISLAND_LANDING.x + 220, y: ISLAND_LANDING.y - 120 };
const LANDING_MORGAN = { x: ISLAND_LANDING.x + 300, y: ISLAND_LANDING.y + 60 };

/** 안개섬의 사람들: 퀘스트 13~15의 단계에 따라 */
export function islandNpcs(state: QuestState): NpcDef[] {
  const [evan, morgan] = FERRY_OUTSIDE_PEOPLE;
  const q13 = mistIslandStep(state), q14 = mistWeaverStep(state), q15 = risingBoatStep(state);
  const atLanding = [{ ...evan, ...LANDING_EVAN, facing: 'up-right' as const, storyAction: undefined },
    { ...morgan, ...LANDING_MORGAN, facing: 'up' as const, storyAction: undefined }];
  const atJoan = [{ ...evan, ...EVAN_AT_JOAN, facing: 'right' as const, storyAction: 'cocoon-kneel' },
    { ...morgan, ...MORGAN_AT_JOAN, facing: 'left' as const, storyAction: undefined }];
  if (q13 !== undefined && q13 >= 2) return q13 === 5 ? atJoan : atLanding;
  if (q14 === 0) return atJoan;
  // 버티기: 에반과 모르간은 갈림길에서 종을 메고 올라온다(combat/MistHoldout.ts가 움직인다).
  if (q14 === 1) return [{ ...evan, ...BELL_CARRY_PATH[0], facing: 'up' as const, storyAction: undefined },
    { ...morgan, x: BELL_CARRY_PATH[0].x + 90, y: BELL_CARRY_PATH[0].y + 20, facing: 'up' as const, storyAction: undefined }];
  if (q14 === 2) return [{ ...evan, ...EVAN_AT_JOAN, facing: 'right' as const, storyAction: undefined },
    { ...JOAN, x: cocoonAt('joan').x, y: cocoonAt('joan').y, facing: 'left' as const, storyAction: 'awaken' },
    { ...morgan, ...MORGAN_AT_JOAN, facing: 'left' as const, storyAction: undefined }];
  if (q15 === 0) return [{ ...morgan, ...LANDING_MORGAN, facing: 'left' as const, storyAction: undefined }];
  return [];
}

/** 퀘스트 13~15 동안 나루 강가의 사람들: 섬에 간 에반·모르간은 빠지고, 돌아온 뒤 조안이 선다. */
export function riverbankPlacement(state: QuestState, people: NpcDef[]): NpcDef[] {
  const q15 = risingBoatStep(state);
  const away = islandOpen(state) && (state['rising-boat']?.status !== 'done' && (q15 === undefined || q15 === 0));
  if (away) return people.filter(n => n.id !== 'evan' && n.id !== 'morgan');
  // 단계 1: 에반이 조안을 부축해 세운다(한 그림). 단계 2: 저녁의 모르간(배 손질을 멈춘다). 단계 3: 아침의 조안.
  if (q15 === 1) return [...people.filter(n => n.id !== 'evan'), { ...JOAN, ...JOAN_RIVERBANK, facing: 'down-left', storyAction: 'supported-stand' }];
  // 단계 2에는 혼자 일어선 조안도 강가에 서 있다(서브 10 "사당의 등불"을 부탁한다). 에반과 겹치지 않게 서쪽 자리에 둔다.
  if (q15 === 2) return [...people.map(n => n.id === 'morgan' ? { ...n, storyAction: 'confession-kneel' } : n.id === 'evan' ? { ...n, storyAction: undefined } : n),
    { ...JOAN, ...JOAN_MORNING, facing: 'right' }];
  if (q15 === 3) return [...people.map(n => n.id === 'evan' ? { ...n, storyAction: undefined, facing: 'left' as const } : n),
    { ...JOAN, ...JOAN_MORNING, facing: 'right' }];
  if (state['rising-boat']?.status === 'done') {
    return people.map(n => n.id === 'evan' || n.id === 'morgan' ? { ...n, storyAction: undefined } : n);
  }
  return people;
}

/** 퀘스트 13의 섬 살펴보기 자리 */
export const ISLAND_SPOTS: ReadonlyArray<{ quest: QuestId; map: MapId; spot: InspectSpot; at: Interactable }> = [
  // 서브 6: 고갯길 도르의 숯가마 앞에서 숯 자루를 챙긴다.
  { quest: 'marta-bellows', map: 'east-pass', spot: 'pass-charcoal', at: { id: 'story-pass-charcoal', x: PASS_KILN.x, y: PASS_KILN.y + 80, radius: 120, markerHeight: 150 } },
  { quest: 'mist-island', map: 'mist-island', spot: 'island-fork', at: { id: 'story-island-fork', ...FORK, radius: 130, markerHeight: 150 } },
  { quest: 'mist-island', map: 'mist-island', spot: 'sia-illusion', at: { id: 'story-sia-illusion', ...SIA_ILLUSION, radius: 125, markerHeight: 175 } },
  // 서브 10: 사당 계단 앞에서 안쪽 등잔에 불을 붙인다.
  { quest: 'shrine-lantern', map: 'mist-island', spot: 'shrine-lantern', at: { id: 'story-shrine-lantern', ...SHRINE_LAMP_SPOT, radius: 120, markerHeight: 280 } },
  { quest: 'mist-island', map: 'mist-island', spot: 'island-cocoons', at: { id: 'story-island-cocoons', x: cocoonAt('missing-fisher').x + 20, y: cocoonAt('missing-fisher').y + 70, radius: 120, markerHeight: 200 } },
];

export const ISLAND_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-pass-charcoal': [
    { speaker: '도르의 숯가마', text: '흙으로 쌓은 둥근 가마가 아직 따뜻하다. 아궁이 곁에 도르가 묶어 둔 숯 자루 셋이 기대어 있다.' },
    { speaker: '도르의 숯가마', text: '자루를 열자 단단하게 구워진 참나무 숯이 맑은 소리를 낸다. 두 자루는 어깨에, 한 자루는 손에 들었다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(어깨 빠지겠다. …그래도 이만하면 한동안 불 걱정은 없겠지.)' },
  ],
  'story-shrine-lantern': [
    { speaker: '섬의 사당', text: '사당 안쪽 마루에 그을린 놋쇠 등잔이 놓여 있다. 오래 비어 있던 접시에 먼지와 마른 이슬 자국이 앉았다.' },
    { speaker: '섬의 사당', text: '시온이 기름을 붓고 쑥 심지를 꽂아 불을 붙였다. 맑은 연기가 한 줄 피어오르고, 작은 불꽃이 흔들리다 곧게 선다.' },
    { speaker: '섬의 사당', text: '불빛이 사당 문 밖 마당까지 번졌다. 강 건너 나루에서도 보일 것이다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '(켜졌다. …에반 할아버지한테도 보일까.)' },
  ],
  'story-island-fork': [
    { speaker: '갈림길', text: '길이 둘로 갈린다. 두 길 입구마다 물결무늬를 새긴 표지석이 서 있다. 둘 다 오른쪽을 가리킨다.' },
    { speaker: '갈림길', text: '시온이 등불을 들어 왼쪽 표지석을 비추었다. 돌 뒤로 길고 검은 그림자가 풀밭에 드리운다.' },
    { speaker: '갈림길', text: '오른쪽 표지석에도 같은 빛을 비추었다. 이끼도, 금도 똑같이 보인다. 그런데 발밑에는 아무것도 드리우지 않는다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '…그림자가 없어. 할머니 말씀이 이거였구나. 오른쪽은 가짜야. 왼쪽으로 가자.' },
  ],
  'story-sia-illusion': [
    { speaker: '안개 속', text: '길 옆 안개 속에 작은 아이가 서 있다. 머리끈을 질끈 묶은 아이가 시온을 보고 손을 흔든다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '…시아?' },
    { speaker: '안개 속', text: '한 발을 내딛다 멈췄다. 등불을 들어 발밑을 비춘다. 곁의 마른 나무 뒤로는 긴 그림자가 진다. 아이의 발밑에는 아무것도 없다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '…시아는 여기 없어.' },
    { speaker: '안개 속', text: '아이가 웃었다. 그리고 안개처럼 흩어졌다.' },
  ],
  'story-island-cocoons': [
    { speaker: '사당 마당', text: '사당 둘레에 사람 크기의 안개 고치가 여섯 개 놓여 있다. 안에서 사람들이 숨을 쉬며 잠들어 있다. 고치의 이슬이 입술을 적신다.' },
    { speaker: '사당 마당', text: '가장 먼저 사라진 어부의 고치는 거의 투명하다. 그는 몰라보게 야위었다.' },
    { speaker: '시온', portrait: 'hero-neutral', text: '꿈꾸는 얼굴인데… 점점 말라 가고 있어. 이대로 두면 안 돼. 에반 할아버지! 모르간 씨!' },
  ],
};
Object.assign(CHAPTER_TWO_INSPECTIONS, ISLAND_INSPECTIONS, CHAPTER_THREE_INSPECTIONS);
