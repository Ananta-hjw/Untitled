import type { MapId, Point } from '../world/maps.ts';
import { INTERIORS, interiorArtPoint, interiorShop } from '../world/interiors.ts';
import { FERRY_NIGHT_START, ferryNight, islandRestart } from './chapterTwo.ts';
import { pondRestart } from './chapterThree.ts';
import { backwoodRestart } from './chapterThreeSides.ts';
import { chapterPhase } from './chapterOne.ts';
import { PASS_FIRE } from '../world/eastPass.ts';
import { POND_FIRE } from '../world/pondVillage.ts';
import { CAMP_FIRE } from '../world/refugeeCamp.ts';
import { FORK_REST_SPOT, frostCartRestart } from './frostCart.ts';
import { springRestart } from './chapterFive.ts';
import { litNight, litNightRestart } from './litNight.ts';
import { sanctumRestart } from './chapterEight.ts';
import { GORGE_REST_SPOT, gorgeRestart } from './chapterNine.ts';
import { BARRACKS_AT_NIGHT, grabenRestart, patrolRestart } from './chapterEleven.ts';
import { chapterThirteenRestart } from './chapterThirteen.ts';
import { chapterTwelveRestart } from './chapterTwelve.ts';
import { chapterFourteenRestart } from './chapterFourteen.ts';
import { chapterFifteenRestart } from './chapterFifteen.ts';
import { chapterSixteenRestart } from './chapterSixteen.ts';
import { grabenNight, villageNight } from './chapterFourteenSteps.ts';
import { GRABEN_CAMP, GRABEN_CAMP_REST_AT } from '../world/grabenCamp.ts';
import { embersRestart } from './chapterTen.ts';
import { GORGE_REST, PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { BARRACKS_REST_SPOT, GRABEN, GRABEN_BARRACKS } from '../world/graben.ts';
import { PLATEAU_FOOT } from '../world/plateauFoot.ts';
import { NORTH_SANCTUM } from '../world/northSanctum.ts';
import { RUINS_REST_SPOT, ruinsRestart } from './chapterSeven.ts';
import { NORTH_RUINS, RUINS_CAMPFIRE } from '../world/northRuins.ts';
import type { QuestState } from './quests.ts';

/**
 * 쉬어 갈 수 있는 곳 (저장 지점).
 *
 * 여관의 로제타나 고개 쉼터의 도르에게 말을 건 뒤 "쉬어 가기"를 고르거나, 시온의 집 침대 앞에서 "쉬기"를 누르면
 * 체력이 다 차고, 다음에 처음 화면에서 시작하기를 누를 때 그 자리에서 시작한다.
 * 레벨·퀘스트·아이템은 원래 바로바로 저장되므로, 여기서 저장하는 것은 "다시 시작할 자리"뿐이다.
 * 습격의 밤에는 쉴 수 없다(여관은 피난처라 쉴 때가 아니다).
 * 이 파일은 Phaser를 쓰지 않아 tools/rest-points.test.mjs가 직접 불러 검사한다.
 */

export type RestPointId = 'inn' | 'home' | 'shelter' | 'ferry-inn' | 'willow-inn' | 'pond-village' | 'refugee-camp' | 'jaeneomi-tavern'
  | 'white-spring-fork' | 'white-spring-inn' | 'north-ruins' | 'pilgrim-gorge' | 'graben-barracks' | 'graben-camp';

export type RestKind = 'seat' | 'camp' | 'sleep';

export interface RestPoint {
  id: RestPointId;
  /** 처음 화면 등에 보여 줄 장소 이름 */
  name: string;
  map: MapId;
  /** 쉬기 연출 종류 (집 침대·야외 모닥불·여관 잠) */
  kind: RestKind;
  /** 다시 시작할 때 서는 자리 */
  at: { x: number; y: number };
}

const home = INTERIORS.find((i) => i.id === 'home')!;
const rosetta = interiorShop('inn');

export const REST_POINTS: Record<RestPointId, RestPoint> = {
  // 로제타의 카운터 바로 앞
  inn: { id: 'inn', name: '여관', map: 'in-inn', kind: 'sleep', at: { x: rosetta.x, y: rosetta.y + rosetta.talkOffset + 40 } },
  // 시온의 집 침대 앞 (원화 좌표)
  home: { id: 'home', name: '시온의 집', map: 'in-home', kind: 'seat', at: interiorArtPoint(home, 1000, 530) },
  // 2장: 동쪽 고갯길의 돌 쉼터, 도르의 모닥불 앞 (퀘스트 "고개의 쉼터" 뒤로 도르에게 말해 쉬어 간다)
  shelter: { id: 'shelter', name: '고개 쉼터', map: 'east-pass', kind: 'camp', at: { x: PASS_FIRE.x - 70, y: PASS_FIRE.y + 80 } },
  // 2장: 물안개 나루 여관 안 (퀘스트 "밤의 종소리"를 마친 뒤 여관 주인에게 말해 쉬어 간다).
  'ferry-inn': { id: 'ferry-inn', name: '물안개 나루 여관', map: 'in-ferry-inn', kind: 'sleep', at: { x: 860, y: 700 } },
  // 3장: 버들목 여관, 여관 주인 카운터 앞 (메인 1 "흰 꽃 표식"의 하룻밤 뒤로 쉬어 간다)
  'willow-inn': { id: 'willow-inn', name: '버들목 여관', map: 'in-willow-inn', kind: 'sleep', at: { x: 745, y: 700 } },
  // 3장: 연못골 촌장 오델의 집 앞 모닥불 (메인 3 "시들지 않는 정원"을 마친 뒤 오델에게 말해 쉬어 간다)
  'pond-village': { id: 'pond-village', name: '연못골 모닥불', map: 'pond-village', kind: 'camp', at: { x: POND_FIRE.x - 70, y: POND_FIRE.y + 80 } },
  // 4장: 피난민 야영지 모닥불 (메인 1 "행렬의 뒤"를 마친 뒤 한나에게 말해 쉬어 간다)
  'refugee-camp': { id: 'refugee-camp', name: '피난민 야영지 모닥불', map: 'refugee-camp', kind: 'camp', at: { x: CAMP_FIRE.x + 40, y: CAMP_FIRE.y + 130 } },
  // 4장: 재너미 주막 안, 카운터 앞 (메인 2 "역참의 정보상"에서 뒷방이 열린 뒤 주막 주인에게 말해 쉬어 간다)
  'jaeneomi-tavern': { id: 'jaeneomi-tavern', name: '재너미 주막', map: 'in-jaeneomi-tavern', kind: 'sleep', at: { x: 500, y: 674 } },
  // 4장: 하얀 샘 갈림길의 바위 그늘 (메인 3 "서리 수레"를 마친 뒤 그 자리의 "쉬기"로 쉬어 간다)
  'white-spring-fork': { id: 'white-spring-fork', name: '하얀 샘 갈림길 쉼터', map: 'white-spring-fork', kind: 'camp', at: { x: FORK_REST_SPOT.x, y: FORK_REST_SPOT.y + 70 } },
  // 5장: 하얀 샘 성읍 순례자 여관 안, 화롯가 (메인 1 "백합의 문"을 마친 뒤 카운터의 여관 안주인에게 말해 쉬어 간다)
  'white-spring-inn': { id: 'white-spring-inn', name: '하얀 샘 순례자 여관', map: 'in-white-spring-inn', kind: 'sleep', at: { x: 860, y: 700 } },
  // 7장: 북쪽 유적 앞뜰의 모닥불 (메인 2 "세 개의 석판"을 마친 뒤 그 자리의 "쉬기"로 쉬어 간다)
  'north-ruins': { id: 'north-ruins', name: '북쪽 유적 모닥불', map: NORTH_RUINS, kind: 'camp', at: { x: RUINS_CAMPFIRE.x - 70, y: RUINS_CAMPFIRE.y + 80 } },
  'pilgrim-gorge': { id: 'pilgrim-gorge', name: '순례 협곡 야영 자리', map: PILGRIM_GORGE, kind: 'camp', at: { ...GORGE_REST } },
  // 11장: 그라벤 기사단 숙소 (메인 3 "새겨진 문"을 마친 뒤 침상의 "쉬기"로 쉬어 간다)
  'graben-barracks': { id: 'graben-barracks', name: '그라벤 기사단 숙소', map: GRABEN_BARRACKS, kind: 'sleep', at: { ...BARRACKS_AT_NIGHT } },
  // 12장: 성벽 밖 야영지 모닥불 (메인 2 "벽 밖의 명부"를 마친 뒤 한나에게 말해 쉬어 간다)
  'graben-camp': { id: 'graben-camp', name: '성벽 밖 야영지 모닥불', map: GRABEN_CAMP, kind: 'camp', at: { ...GRABEN_CAMP_REST_AT } },
};

/** 이 맵에 쉴 곳이 있으면 그 연출 종류를 돌려준다 (RestStage.preloadRestArt가 미리 그림을 읽는다) */
export function restKindForMap(map: MapId): RestKind | undefined {
  for (const point of Object.values(REST_POINTS)) {
    if (point.map === map) return point.kind;
  }
  return undefined;
}

/** 시온의 집 침대 앞의 "쉬기" 자리 */
export const HOME_BED_SPOT = { id: 'rest-home', ...interiorArtPoint(home, 1000, 520), radius: 95, markerHeight: 150 };

/**
 * 사람 없이 그 자리의 "쉬기"로 쉬는 곳(자리 id → 쉬는 곳). 시온의 집 침대, 하얀 샘 갈림길 쉼터, 북쪽 유적의 모닥불.
 * 갈림길 쉼터의 자리는 메인 3을 마친 뒤에만 무대(world/stages/whiteSpringFork.ts)가 내놓는다.
 */
export const REST_SPOTS: Readonly<Record<string, RestPointId>> = {
  [HOME_BED_SPOT.id]: 'home',
  [FORK_REST_SPOT.id]: 'white-spring-fork',
  [RUINS_REST_SPOT.id]: 'north-ruins',
  [GORGE_REST_SPOT.id]: 'pilgrim-gorge',
  [BARRACKS_REST_SPOT.id]: 'graben-barracks',
};

const clinic = INTERIORS.find((i) => i.id === 'clinic')!;

/**
 * 치유소 아래쪽 빈 침대 옆의 "치료받기" 자리 (에일라·리네아 간호 동선과 겹치지 않게 아래쪽 침대 옆에 둔다).
 * 체력을 다 채우고 잿빛 나방의 둔화를 풀지만, 다시 시작할 자리는 저장하지 않는다(저장은 집과 여관).
 * 습격의 밤에도 치료는 받을 수 있다.
 */
export const CLINIC_BED_SPOT = { id: 'heal-clinic', ...interiorArtPoint(clinic, 515, 675), radius: 75, markerHeight: 150 };

/**
 * 약초 기운: 치유소에서 치료받으면 최대 체력이 기본의 HERB_BONUS_RATIO만큼 오르고 그만큼 채워진다.
 * 시간으로 끝나지 않고, 처음으로 체력이 깎일 때(맞을 때) 사라진다. 맵을 옮겨도 이어지고,
 * 쓰러지거나 게임을 다시 켜면 사라진다. 여러 번 치료받아도 겹치지 않는다.
 */
export const HERB_BONUS_RATIO = 0.1;

/** 기본 최대 체력에 붙는 약초 기운의 양 */
export function herbBonus(baseMaxHp: number): number {
  return Math.max(1, Math.round(baseMaxHp * HERB_BONUS_RATIO));
}

/** 지금 쉴 수 있는지. 습격의 밤과 나루의 밤(퀘스트 6 "밤의 종소리", 퀘스트 9 "그날 밤에도"), 6장의 불 켜진 밤에는 쉴 수 없다. */
export function canRest(state: QuestState): boolean {
  return chapterPhase(state) !== 'raid' && !ferryNight(state) && !litNight(state) && !grabenNight(state) && !villageNight(state);
}

export const REST_SAVE_KEY = 'untitled-rpg.rest';

export function serializeRestPoint(id: RestPointId): string {
  return JSON.stringify({ version: 1, point: id });
}

/** 저장된 값에서 쉰 곳을 읽는다. 모르는 값이나 깨진 값은 버린다(새 게임처럼 시온의 집 앞에서 시작). */
export function parseRestPoint(raw: string | null): RestPoint | undefined {
  if (!raw) return undefined;
  try {
    const data: unknown = JSON.parse(raw);
    const id = (data as { point?: unknown })?.point;
    return typeof id === 'string' && Object.hasOwn(REST_POINTS, id) ? REST_POINTS[id as RestPointId] : undefined;
  } catch {
    return undefined;
  }
}


/** 이야기가 정한, 쉰 곳 대신 다시 일어날 자리 */
export interface StoryRestart {
  readonly name: string;
  readonly map: MapId;
  readonly at: Point;
  /** 종소리의 밤에만: 깨어날 때의 말(wakeLines)이 핀의 밤 대사를 고른다 */
  readonly id?: 'ferry-night';
}

/**
 * 쓰러졌을 때 다시 일어날 자리는 지금 맵이 아니라 퀘스트 상태로 정해진다(docs/refactor-plan.md 3-2).
 * 위에서부터 처음 맞는 규칙을 따르고, 어느 것도 맞지 않으면 undefined: 마지막으로 쉰 곳(없으면 시온의 집 앞)에서 일어난다.
 * 새 장의 "일하는 동안에는 여기서 일어난다" 규칙은 이 목록에 한 줄 더한다.
 */
const STORY_RESTARTS: readonly ((state: QuestState, currentMap?: MapId) => StoryRestart | undefined)[] = [
  // 종소리의 밤에 쓰러지면 밤의 나루(여관 문 앞)에서 다시 일어난다. 대낮의 다른 맵으로 가지 않는다.
  state => ferryNight(state) ? { name: '물안개 나루 여관 문 앞', map: 'ferry-village', at: { ...FERRY_NIGHT_START }, id: 'ferry-night' } : undefined,
  // 안개섬의 일을 하는 동안에는 섬의 모래톱(배와 사람들 곁)에서 다시 일어난다.
  state => at('안개섬 모래톱', 'mist-island', islandRestart(state)),
  // 3장 메인 3: 연못골의 일을 하는 동안에는 연못골 어귀에서 다시 일어난다(버들목까지 되돌아가지 않는다).
  state => at('연못골 어귀', 'pond-village', pondRestart(state)),
  // 4장 메인 3: 눈보라 고개를 넘는 동안에는 고개 안(어귀·여울 기슭·고개 마루)에서 다시 일어난다.
  state => { const r = frostCartRestart(state); return r && at(r.name, 'blizzard-pass', r.at); },
  // 5장 메인 2: 샘의 근원의 일을 하는 동안에는 근원 어귀에서 다시 일어난다(성읍 여관까지 내려가지 않는다).
  state => at('샘의 근원 어귀', 'spring-source', springRestart(state)),
  // 6장 메인 4: 횃불을 켜 둔 밤에는 촌장의 집 앞길에서 다시 일어난다.
  state => at('촌장의 집 앞길', 'village-north', litNightRestart(state)),
  // 7장: 유적의 모닥불에서 쉴 수 있게 되기 전에는 앞뜰 어귀(또는 동쪽 회랑)에서 다시 일어난다.
  state => at('북쪽 유적', NORTH_RUINS, ruinsRestart(state)),
  // 8장: 안쪽 성소를 살피는 동안은 계단 아래(파수꾼과 싸우는 동안은 등불의 방)에서 다시 일어난다.
  state => at('안쪽 성소', NORTH_SANCTUM, sanctumRestart(state)),
  // 9장: 하얀 수레를 데리고 협곡을 지나는 동안은 어귀(승강대에 오른 뒤에는 야영 자리)에서 다시 일어난다.
  state => at('순례 협곡', PILGRIM_GORGE, gorgeRestart(state)),
  // 10장 메인 1: 불길을 끊기 전에는 야영 자리, 끊은 뒤에는 풀밭 어귀(카르가스의 결계 바로 바깥)에서 다시 일어난다.
  state => at('순례 협곡', PILGRIM_GORGE, embersRestart(state)),
  // 11장: 벽 밑 길에서는 어귀나 순찰조의 모닥불, 숙소에 묵기 전에는 그라벤 성문 앞에서 다시 일어난다.
  state => at('벽 밑 길', PLATEAU_FOOT, patrolRestart(state)),
  state => at('그라벤 성문 앞', GRABEN, grabenRestart(state)),
  // 12장: 성벽 밖 야영지의 「두 군데의 틈」 버티기 중에는 모닥불 앞에서 다시 일어난다.
  state => at('성벽 밖 야영지', GRABEN_CAMP, chapterTwelveRestart(state)),
  // 13장: 석공들을 구하는 동안은 협곡 어귀(보스와 싸울 차례에는 결계 바로 바깥)에서 다시 일어난다.
  state => at('바위 협곡', 'stone-gorge', chapterThirteenRestart(state)),
  // 14장: 신호대의 밤에는 신호대 앞, 종탑의 밤에는 종탑 앞에서 다시 일어난다.
  chapterFourteenRestart,
  // 15장: 해받이 마을에서 보내는 하루에는 그 단계의 자리에서 다시 일어난다.
  chapterFifteenRestart,
  // 16장: 하얀 샘의 기억, 해받이 마을의 하룻밤, 벽 밑의 밤에는 그 단계의 자리에서 다시 일어난다.
  chapterSixteenRestart,
  // 3장 선택 서브 「카야의 덫」: 뒷숲 사건 중(연못골/뒷숲에서만 적용해 4~12장 부활을 가로채지 않는다).
  (state, map) => (map === undefined || map === 'pond-village' || map === 'pond-backwood')
    ? at('연못골 북쪽 숲길 입구', 'pond-village', backwoodRestart(state))
    : undefined,
];

function at(name: string, map: MapId, point: Point | undefined): StoryRestart | undefined {
  return point ? { name, map, at: { x: point.x, y: point.y } } : undefined;
}

export function storyRestart(state: QuestState, currentMap?: MapId): StoryRestart | undefined {
  for (const rule of STORY_RESTARTS) {
    const restart = rule(state, currentMap);
    if (restart) return restart;
  }
  return undefined;
}
