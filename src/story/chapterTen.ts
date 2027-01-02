import type { EnemyKey } from '../combat/monsterTypes.ts';
import { CLOUDED_BASIN, HOSPICE_HERB_ROOM, HOSPICE_WARD } from '../world/hospiceRooms.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import { NPCS, type NpcDef, type NpcId } from '../world/npcs.ts';
import { GORGE_REST, KARGAS_ARENA, PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { MIREL_AT_TOWN_GATE } from '../world/whiteSpringTown.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import {
  EMBERS_QUEST, chapterTenDone, embersDone, embersStep, lineaInWard, lineaSettled, wardLineaPose, wardStep,
} from './chapterTenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import { rickSays } from './litNight.ts';
import { LUGGAGE_INSPECTIONS, LUGGAGE_SPOT_LABELS, luggageDialogue, luggageSpots } from './lostLuggage.ts';
import type { QuestState } from './quests.ts';

/**
 * 10장 「불타는 협곡」 (docs/story-part2.md 제10장): 9장 끝에서 바로 이어진다. 2부의 마지막 장이다.
 * 메인 1 「협곡의 잿불」(불길 끊기 퍼즐, 발 묶인 순례자, 보스 카르가스) · 메인 2 「하얀 병실」(창가 자리 꾸미기 퍼즐, 싸움 없음), 서브 「주인 잃은 짐」(story/lostLuggage.ts).
 * 단계만 읽는 도우미는 story/chapterTenSteps.ts, 퍼즐 규칙은 story/fireBreak.ts·windowSeat.ts, 보스는 combat/kargas.ts에 있다.
 * 자리·말·이야기 적은 9장처럼 chapterSix.ts·chapterThree.ts·chapterTwo.ts가 합치고, 하얀 샘의 사람은 chapterFive.ts가 whiteSpringCast로 옮긴다.
 */

// ---------------------------------------------------------------- 자리

/** 불길 끊기의 풀밭 (왼쪽 위와 한 칸의 크기, 7×5칸). 불은 서쪽에서 수레가 선 동쪽으로 번진다. */
export const FIRE_FIELD_AT = { left: 1240, top: 610, width: 100, height: 72 } as const;
/** 풀밭 서쪽에 협곡을 가로지른 불길: 끊기 전에는 지나갈 수 없다 */
export const FIRE_LINE_X = 1170;
const BRUSH: Point = { x: 1990, y: 640 };

export const BURNT_CART: Point = { x: 1860, y: 1150 };
const SMOKE_BELL: Point = { x: 1660, y: 530 };
const PILGRIM_IN_SMOKE: Point = { x: 1570, y: 400 };
const GRANDMA_IN_SMOKE: Point = { x: 1790, y: 400 };
/** 카르가스가 쓰러진 자리의 뿔 조각 */
export const HORN_SHARD: Point = { x: KARGAS_ARENA.x - 40, y: KARGAS_ARENA.y + 20 };
/** 결계 안쪽 이만큼(반지름의 비율) 다가서면 깨어난다 */
export const KARGAS_WAKE_WITHIN = 0.62;
/** 카르가스에게 쓰러지면 다시 일어나는 자리 */
const EMBERS_RETRY: Point = { x: 1900, y: 720 };

/** 성읍 서문에 닿은 하얀 수레와 리네아 (메인 2 단계 0) */
export const WAGON_AT_TOWN_GATE: Point = { x: 830, y: 1400 };
export const LINEA_AT_TOWN_GATE: Point = { x: 660, y: 1420 };
export const TOWN_ARRIVAL: Point = { x: 420, y: 1400 };
/** 치유원 마당에서 검사 담당 수사를 만날 때 */
export const LINEA_IN_YARD: Point = { x: 1740, y: 1350 };
export const YARD_ARRIVAL: Point = { x: 1620, y: 1450 };
/** 병실: 볕이 드는 창가의 리네아의 침상, 그 곁의 미렐, 기도실 문 앞의 원장 */
export const LINEA_BED: Point = { x: 563, y: 530 };
const MIREL_BY_BED: Point = { x: 700, y: 640 };
const ABBESS_BY_DOOR: Point = { x: 868, y: 590 };
export const WARD_AT_NIGHT: Point = { x: 770, y: 700 };
export const WINDOW_SEAT: Point = { x: 420, y: 600 };
export const WINDOW_SEAT_ID = 'story-window-seat';
export const FIRE_BREAK_ID = 'story-fire-break';

/** 성읍 여관 앞에 모인 세 사람 (메인 1을 마친 뒤) */
const PILGRIM_IN_TOWN: Point = { x: 1220, y: 1430 };
const GRANDMA_IN_TOWN: Point = { x: 905, y: 1520 };
const DRIVER_IN_TOWN: Point = { x: 1040, y: 1240 };

/** 협곡과 성읍 서문을 잇는 길 (지도의 칸이 떨어져 있어 맵 출구 대신 길목을 눌러 오간다) */
export const TOWN_TO_GORGE: Interactable = { id: 'town-gorge-road', x: 340, y: 1530, radius: 100, markerHeight: 100,
  enter: { to: PILGRIM_GORGE, at: { x: 340, y: 680 }, label: '순례 협곡으로', inward: true, button: '가기' } };
export const GORGE_TO_TOWN: Interactable['enter'] = { to: 'white-spring-town', at: { x: 420, y: 1370 }, label: '하얀 샘 성읍으로', inward: true, button: '가기' };

/** 협곡의 일을 하다 쓰러지면: 불길을 끊기 전에는 야영 자리, 끊은 뒤에는 풀밭 어귀 */
export function embersRestart(state: QuestState): Point | undefined {
  const step = embersStep(state);
  if (step === undefined || step === Infinity) return undefined;
  return step < 2 ? { ...GORGE_REST } : { ...EMBERS_RETRY };
}

// ---------------------------------------------------------------- 사람

export type ChapterTenNpcId = 'gorge-pilgrim' | 'gorge-grandma' | 'cart-driver';
const folk = (id: ChapterTenNpcId, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], ...at, facing });
/** 10장 신규 주민 셋: 전용 초상화와 8방향 걷기 원화를 쓴다 */
const FOLK: Record<ChapterTenNpcId, Omit<NpcDef, 'x' | 'y'>> = {
  'gorge-pilgrim': { id: 'gorge-pilgrim', name: '순례자', role: '그림 그리는 순례자', height: 138, dialogue: 'npc-gorge-pilgrim' },
  'gorge-grandma': { id: 'gorge-grandma', name: '순례자 할머니', role: '그라벤에 아들이 있는 순례자', height: 126, dialogue: 'npc-gorge-grandma' },
  'cart-driver': { id: 'cart-driver', name: '수레 몰이꾼', role: '탄 순례 수레의 몰이꾼', height: 146, dialogue: 'npc-cart-driver' },
};

/** 협곡에 서 있는 사람 (사제와 수레는 story/chapterNine.ts) */
export function gorgePilgrims(state: QuestState, map: MapId): NpcDef[] {
  const step = embersStep(state);
  if (map !== PILGRIM_GORGE || step === undefined || step < 2 || step === Infinity) return [];
  return [folk('gorge-pilgrim', PILGRIM_IN_SMOKE), folk('gorge-grandma', GRANDMA_IN_SMOKE, 'down-left')];
}

export interface CastStand { readonly id: NpcId; readonly at: Point; readonly facing: NpcDef['facing']; readonly storyAction?: NpcDef['storyAction'] }
/** 10장이 바꾸는 하얀 샘 맵의 사람들: 자리를 비운 사람, 옮겨 선 사람, 더 온 사람 */
export interface WhiteSpringCast { readonly away: readonly NpcId[]; readonly stand: readonly CastStand[]; readonly extra: readonly NpcDef[] }

const seatedLinea = (at: Point): NpcDef => ({ ...NPCS.find(n => n.id === 'linea')!, ...at, inside: undefined, area: undefined, wander: undefined, duty: undefined, facing: 'down', role: '하얀 샘에 온 리네아', storyAction: 'cart-seat-down' });
const lineaInBed = (state: QuestState): NpcDef => ({ ...seatedLinea({ x: LINEA_BED.x - 6, y: LINEA_BED.y - 62 }), storyAction: wardLineaPose(state), shadow: false, depthOffset: 64, labelOffset: 92, talkOffset: 144 });

export function whiteSpringCast(state: QuestState, map: MapId): WhiteSpringCast | undefined {
  const step = wardStep(state);
  switch (map) {
    case 'white-spring-town':
      if (!embersDone(state)) return undefined;
      return {
        away: [],
        stand: step === 0 ? [{ id: 'mirel', at: MIREL_AT_TOWN_GATE, facing: 'right' }] : [],
        extra: [folk('gorge-pilgrim', PILGRIM_IN_TOWN), folk('gorge-grandma', GRANDMA_IN_TOWN), folk('cart-driver', DRIVER_IN_TOWN), ...(step === 0 ? [seatedLinea(LINEA_AT_TOWN_GATE)] : [])],
      };
    case 'white-spring-hospice':
      if (step === undefined) return undefined;
      return {
        // 서문에 나와 있거나, 기도실에서 치료하거나, 병실에 있는 동안 마당은 비어 있다.
        away: [...(step === 0 || (step >= 2 && step <= 4) ? ['mirel' as const] : []), ...(step === 2 || step === 3 ? ['lily-abbess' as const] : [])],
        stand: [],
        extra: step === 1 ? [seatedLinea(LINEA_IN_YARD)] : [],
      };
    case HOSPICE_WARD:
      if (step === undefined) return undefined;
      return {
        away: [],
        stand: [
          ...(step === 2 || step === 3 ? [{ id: 'lily-abbess' as const, at: ABBESS_BY_DOOR, facing: 'down-left' as const }] : []),
          ...(step === 4 ? [{ id: 'mirel' as const, at: MIREL_BY_BED, facing: 'up-left' as const, storyAction: 'ward-care' as const }] : []),
        ],
        extra: lineaInWard(state) ? [lineaInBed(state)] : [],
      };
    default: return undefined;
  }
}

/** 이 모듈이 하얀 샘 맵에 더 세우는 사람의 id와, 미리 불러 둘 그림 */
export const CHAPTER_TEN_FOLK: readonly NpcDef[] = [folk('gorge-pilgrim', PILGRIM_IN_TOWN), folk('gorge-grandma', GRANDMA_IN_TOWN), folk('cart-driver', DRIVER_IN_TOWN)];
export const CHAPTER_TEN_CAST: readonly NpcDef[] = [
  ...CHAPTER_TEN_FOLK, seatedLinea(LINEA_AT_TOWN_GATE), { ...seatedLinea(LINEA_BED), storyAction: 'awake' },
];

// ---------------------------------------------------------------- 이야기 적

/** 순례자를 에워싼 불티 늑대 셋 */
export const SMOKE_WOLVES: readonly Point[] = [{ x: 1450, y: 540 }, { x: 1690, y: 680 }, { x: 1900, y: 540 }];
export const SMOKE_WOLF_LEVEL = 27;
export interface ChapterTenSpawn extends Point { readonly key: EnemyKey; level: number; id: string; awake?: true }

export function chapterTenSpawns(state: QuestState, map: MapId): ChapterTenSpawn[] {
  if (map !== PILGRIM_GORGE || embersStep(state) !== 3) return [];
  const slain = state[EMBERS_QUEST]?.count ?? 0;
  return SMOKE_WOLVES.map((at, i): ChapterTenSpawn => ({ key: 'ember-wolf', ...at, level: SMOKE_WOLF_LEVEL, id: `smoke-wolf-${i}`, awake: true })).slice(slain);
}
/** 에워싼 늑대를 쫓는 단계에서는 그 늑대만 센다 */
export const chapterTenKillCounts = (state: QuestState, map: MapId, storyFoe: boolean): boolean =>
  storyFoe || map !== PILGRIM_GORGE || embersStep(state) !== 3;

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 120, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
const EMBERS_SPOTS: readonly SpotRow[] = [
  { step: 0, map: PILGRIM_GORGE, at: spot('burning-brush', BRUSH) },
  { step: 1, map: PILGRIM_GORGE, at: spot('fire-break', BRUSH, 120, 70) },
  { step: 2, map: PILGRIM_GORGE, at: spot('smoke-bell', SMOKE_BELL, 120, 130) },
  { step: 6, map: PILGRIM_GORGE, at: spot('horn-shard', HORN_SHARD, 90) },
];
const WARD_SPOTS: readonly SpotRow[] = [
  { step: 2, map: HOSPICE_HERB_ROOM, at: spot('spring-bowl', { x: CLOUDED_BASIN.x, y: CLOUDED_BASIN.y + 40 }, 110) },
  { step: 6, map: HOSPICE_WARD, at: spot('window-seat', WINDOW_SEAT, 150, 90) },
];
export const chapterTenSpots = (state: QuestState, map: MapId): Interactable[] =>
  [...spotsAt(EMBERS_SPOTS, embersStep(state), map), ...spotsAt(WARD_SPOTS, wardStep(state), map), ...luggageSpots(state, map)];

export const CHAPTER_TEN_SPOT_LABELS: Record<string, string> = {
  'story-burning-brush': '◆ 길을 막은 불', [FIRE_BREAK_ID]: '◆ 마른 풀밭', 'story-smoke-bell': '◆ 연기 속 방울 소리', 'story-horn-shard': '◆ 식은 뿔 조각',
  'story-spring-bowl': '◆ 맑은 샘물', [WINDOW_SEAT_ID]: '◆ 리네아의 창가', ...LUGGAGE_SPOT_LABELS,
};

const priest = (text: string): DialogueLine => say('lily-priest', '순례 사제', text);
const abbess = (text: string): DialogueLine => say('lily-abbess', '수녀 원장', text);
const mirel = (text: string): DialogueLine => say('mirel', '미렐', text);
const linea = (text: string): DialogueLine => say('linea', '리네아', text);
const kargas = (text: string): DialogueLine => ({ speaker: '카르가스', portrait: 'kargas', text });
export const smokePilgrim = (text: string): DialogueLine => say('gorge-pilgrim', '순례자', text);
export const smokeGrandma = (text: string): DialogueLine => say('gorge-grandma', '순례자 할머니', text);

export const CHAPTER_TEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-burning-brush': [
    scene('마른 풀밭', '길을 따라 불이 번져 온다. 바람은 동쪽, 수레가 있는 쪽으로 분다.'),
    hero('(다 끌 수는 없어. …탈 걸 없애면 돼.)'),
    scene('마른 풀밭', '풀을 베어 낸 자리는 불이 건너지 못한다. 대신 한 자리를 베는 사이 불도 한 칸씩 다가온다.'),
    hero('(바위가 있는 데는 안 베어도 되겠다. 틈만 막자.)'),
  ],
  // 끊기 전에는 고르기 창(요령, 처음부터)이 열리고, 끊은 뒤에 이 줄이 나온다(world/stages/gorgeEmbers.ts).
  [FIRE_BREAK_ID]: [
    scene('마른 풀밭', '불길이 베어 낸 자리 앞에서 머뭇거리다 하나둘 주저앉는다. 검은 그루터기에서 연기만 오른다.'),
    priest('(수레 쪽에서) 꺼졌소! 젊은이, 길이 났소!'),
    scene('협곡의 연기', '딸랑. 연기 저편에서 작은 방울 소리가 난다.'),
    hero('(…누가 있어.)'),
  ],
  'story-smoke-bell': [
    scene('협곡의 연기', '딸랑, 딸랑. 누군가 일부러 흔드는 소리다. 소리를 따라가자 바위에 등을 붙인 두 사람이 보인다.'),
    smokePilgrim('오지 마세요! …어, 사람이네. 사람이에요, 할머니!'),
    smokeGrandma('이틀을 굶었더니 헛것이 보이나 했지.'),
    scene('협곡의 연기', '낮게 으르렁거리는 소리. 연기 속에서 불티 세 쌍이 이쪽을 본다.'),
    hero('뒤에 계세요. 움직이지 말고요.'),
  ],
  'story-horn-shard': [
    scene('재투성이 바닥', '커다란 몸이 재가 되어 무너진다. 그 속에서 낮은 소리가 새어 나온다.'),
    kargas('…춥군. 고원에서는… 한 번도 추운 적이 없었는데.'),
    scene('재투성이 바닥', '바람이 재를 쓸어 가고, 부러진 뿔 한 조각만 남는다. 방금까지 타오르던 것이 돌처럼 차갑다.'),
    hero('(고원. …끊어진 다리 옆, 그 비탈 위쪽이야.)'),
    hero('(나중에. 지금은 리네아부터.)'),
  ],
  'story-spring-bowl': [
    scene('미렐의 약초실', '돌 대야에 오늘 떠 온 샘물이 찰랑인다. 바닥의 조약돌까지 훤히 보인다.'),
    scene('미렐의 약초실', '그릇에 물을 가득 떴다. 두 걸음 만에 조금 흘렸다. 손이 떨린다.'),
    hero('(…리네아는 날마다 이랬겠구나.)'),
  ],
  // 고르기 창으로 다룬다(world/stages/whiteWard.ts). 창을 열 수 없을 때만 이 줄을 보인다.
  [WINDOW_SEAT_ID]: [scene('창가의 침상', '리네아가 가져온 물건들이 침상 끝에 놓여 있다.')],
  ...LUGGAGE_INSPECTIONS,
};

/** 카르가스와 마주할 때 (scenes/game/encounters/Kargas.ts) */
export const KARGAS_MEETING: readonly DialogueLine[] = [
  scene('순례 협곡', '바위인 줄 알았던 것이 고개를 든다. 뿔 끝에 불이 붙는다.'),
  kargas('하나냐. 수레는.'),
  hero('여기서부터는 못 가.'),
  kargas('카르가스라 불린다. 다들 그 말을 했다. 그러고는 뛰더군.'),
  hero('난 안 뛰어.'),
  kargas('…그래? 그럼 재미있겠구나.'),
];

// ---------------------------------------------------------------- 평소 말

/**
 * 10장의 평소 말. 달라지지 않는 사람은 undefined (9장의 말이 이어진다).
 * 의뢰인(순례 사제·미렐·순례자)이 단계마다 하는 말은 퀘스트의 진행 안내(quests.ts의 remindersByStep)에 있다.
 */
export function chapterTenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = embersStep(state);
  if (step === undefined) return undefined;
  const ward = wardStep(state);
  switch (npc) {
    case 'gorge-pilgrim':
      if (step < Infinity) {
        return step <= 3 ? [smokePilgrim('저기 와요! 저기, 연기 뒤에!')]
          : step === 5 ? [smokePilgrim('저희는 여기 가만히 있을게요. 진짜로 가만히요.')]
            : [smokePilgrim('조용해졌어요. …끝난 거예요?'), hero('네, 이제 괜찮아요. 다들 무사해서 다행이에요.')];
      }
      return luggageDialogue(npc, state);
    case 'gorge-grandma':
      if (step < Infinity) return [smokeGrandma(step <= 3 ? '방울은 내가 흔들었어. 팔 빠지는 줄 알았네.' : '총각, 다녀와. 밥은 못 해 주지만 기다려는 줄게.')];
      return luggageDialogue(npc, state);
    case 'cart-driver': return luggageDialogue(npc, state);
    case 'lily-priest':
      if (ward === undefined) return undefined;
      if (ward > 0 && ward < 7) {
        return [priest('아가씨는 잘 들어갔소? 나는 바퀴에 낀 재부터 털어야겠소.'), hero('네, 미렐 님께서 창가 자리에 눕혀 주셨어요. 정말 고맙습니다, 사제님.')];
      }
      return [priest(ward === 0 ? '미렐 님이 벌써 나와 계시는구려. 아가씨 곁에 있어 주시오. 짐은 내가 내리리다.' : '그라벤 쪽 길은 나도 젊을 때 두어 번 가 봤을 뿐이라오. 물은 넉넉히 가져가시오.')];
    case 'fern':
      return ward === undefined || ward < 7 ? undefined
        : [say(npc, '페른', '아가씨가 창가 자리에 잘 누웠다며? 하얀 수레 쪽 사람들한테 들었어. 나는 안개도 걷혔겠다, 한철은 여기서 팔 생각이야. 필요한 거 있으면 골라 봐.')];
    case 'linea': return ward === undefined ? undefined : lineaLines(ward);
    case 'mirel': return chapterTenDone(state) ? [mirel('아침은 먹었어요. 정말이에요. …반은요.')] : undefined;
    case 'lily-abbess':
      if (ward === undefined) return undefined;
      return [abbess(ward === 0 ? '서문에 하얀 수레가 닿았다고 들었어요. 안으로 모시고 오세요.'
        : ward === 1 ? '수사님이 마당에 계시니 인사만 나누고 들어오세요. 병실 자리는 다 마련해 두었답니다.'
        : ward === 2 ? '약초실 대야의 물이 제일 맑아요. 천천히 떠 오세요.'
        : ward <= 4 ? '미렐은 병실에 있어요. 밤을 꼬박 새웠지요.'
        : ward === 5 ? '리네아 씨가 깼어요. 어서 병실로 가 보세요.'
        : ward === 6 ? '창가 자리 정리가 끝나면 마당까지 웃음소리가 들리겠네요.'
        : '병실이 환해졌어요. 웃음소리가 마당까지 들리던걸요.')];
    case 'hospice-examiner':
      if (ward === undefined || ward < 2) return undefined;
      return [
        say('hospice-examiner', '검사 담당 수사', '그 아가씨는 좀 어떻습니까. …아니요, 권하려는 게 아닙니다. 그냥 궁금해서요.'),
        hero('다행히 안정을 찾고 있어요. 신경 써 주셔서 감사합니다.'),
      ];
    case 'hospice-patient-a': case 'hospice-patient-b': case 'hospice-patient-c':
      if (ward === undefined) return undefined;
      return [say(npc, '순례자', ward < 7 ? PATIENTS_ARRIVAL[npc] : PATIENTS_AFTER[npc])];
    default: return lineaSettled(state) ? rowenNews(npc) : undefined;
  }
}

/** 리네아가 하얀 수레로 도착한 직후 줄을 선 순례자들의 말 */
const PATIENTS_ARRIVAL = {
  'hospice-patient-a': '하얀 수레가 닿았대요. 협곡에 불이 났다던데, 그걸 뚫고 왔다면서요?',
  'hospice-patient-b': '수레에 탄 아가씨가 꽤 힘들어 보이던데… 미렐 님 곁에 왔으니 이제 괜찮겠지요.',
  'hospice-patient-c': '수레 바퀴에 잿가루가 잔뜩 묻어 있더라고요. 정말 고생 많으셨겠어요.',
} as const;

/** 리네아가 깨어난 뒤 줄을 선 순례자들의 말 */
const PATIENTS_AFTER = {
  'hospice-patient-a': '창가 자리 아가씨 보셨어요? 아침에 저한테 손을 흔들어 줬어요.',
  'hospice-patient-b': '미렐 님이 앞으로 아침마다 창가 자리부터 들르신대요. 줄이 좀 늦어져도 괜찮아요. 다들 그러자고 했어요.',
  'hospice-patient-c': '저도 나으면 그 하얀 수레를 타고 집에 갈래요. 올 때는 사흘을 걸었거든요.',
} as const;

/** 시온에게서 리네아가 창가 자리에 안착했다는 소식을 들은 로웬과 나루 사람들 */
function rowenNews(npc: NpcId): DialogueLine[] | undefined {
  switch (npc) {
    case 'serena': return [
      say(npc, '세레나', '리네아가 창가 자리에 잘 닿았다니 이제야 마음이 놓인다. 아침에 나도 모르게 그릇을 넷 꺼내 놓고 혼자 웃었지 뭐니.'),
      hero('금방 다 같이 둘러앉을 날이 올 거예요, 엄마.'),
    ];
    case 'eila': return [
      say(npc, '에일라', '병이 멈췄다니, 그 말을 얼마나 기다렸는지 몰라. 먼 길 고생 많았다, 시온. 물약 병은 비지 않았니?'),
      hero('아직 넉넉해요. 선생님께서 적어 주신 쪽지 덕분에 미렐 님이 바로 알아봐 주셨어요.'),
    ];
    case 'ruan': return [
      say(npc, '루안', '끝까지 데려다주고 왔구나. 누굴 지키며 걷는 칼이 제일 무거운 법이지. 어깨 좀 돌려 봐라, 잔뜩 뭉쳤을 거다.'),
    ];
    case 'teon': return [
      say(npc, '테온', '리네아 병실 창가에도 등불을 걸어 뒀다며? 우리 마을 셋에 거기 하나까지, 이제 등불이 넷이네!'),
      hero('응, 밤에도 무섭지 않게 창가에 걸어 뒀어. 로웬 횃불들도 잘 부탁해.'),
    ];
    case 'herman': return [
      say(npc, '헤르만', '베르넬 편에 성역의 그분께도 소식을 전했네. 자네가 벗을 끝까지 데려다주었다고 말일세. 잘했네, 시온.'),
    ];
    case 'doran': return [
      say(npc, '도란', '무사히 닿았으면 됐다. 그 손수레 안 뜯고 대장간 뒤에 고이 모셔 뒀다. 리네아 돌아오면 또 태우라고 할 거 아니냐.'),
    ];
    case 'rosetta': return [
      say(npc, '로제타', '어머, 거기 밥이 그렇게 맛있대? 잘 먹는 건 좋은데 왜 괜히 섭섭하지. 돌아오기만 해 봐, 내가 두 배로 맛있게 차려 줄 거야!'),
      hero('하하, 리네아도 아주머니 국이 제일 그립다고 했어요.'),
    ];
    case 'merina': return [
      say(npc, '메리나', '리네아한테 편지 쓸 거지? 내 얘기도 한 줄만 넣어 줘. 가게는 그대로고, 나는 더 예뻐졌다고!'),
      hero('알겠어요, 잊지 말고 꼭 적어 보낼게요.'),
    ];
    case 'rick': return [rickSays('시온 씨! 저 오늘도 횃불 당번이에요. 이제 기름도 거의 안 흘려요. 진짜예요!')];
    case 'evan': return [say(npc, '에반', '하얀 샘까지 무사히 닿았다고 들었네. 참 다행이야. 나중에 데리러 갈 때도 내가 천천히 저어 주마.')];
    case 'joan': return [
      say(npc, '조안', '리네아 잘 지낸다며? 강 건널 때 눈빛 보니까 금방 기운 차릴 것 같았어. 다음엔 둘이 나란히 앉아서 건너자!'),
      hero('응, 그때는 나도 편하게 앉아서 갈게. 고마워, 조안.'),
    ];
    default: return undefined;
  }
}

/** 5·8단계는 퀘스트 대사가 맡고, 2·3단계에는 리네아가 자리에 없다 */
function lineaLines(ward: number): DialogueLine[] | undefined {
  if (ward === 0) return [linea('문이 정말 하얗다. …시온, 나 머리 이상하지 않아?'), hero('아니, 하나도 안 이상해. 먼 길 오느라 고생했어, 리네아.')];
  if (ward === 1) return [linea('저분이 그 검사하는 분이야? 생각보다 순하게 생겼네.')];
  if (ward === 4) return [scene('창가의 침상', '리네아가 고르게 숨을 쉬며 깊이 잠들어 있다. 미렐에게 밤새 있었던 이야기를 먼저 듣자.')];
  if (ward === 6) return [linea('등불은 안 뜨거운 데, 물병은 가까운 데, 종이는 창 쪽. 일기장은 비밀.')];
  if (ward === 7) return [linea('광장 다녀와. 나는 여기서 숨 쉬고 있을게. 그게 요즘 내 일이야.')];
  if (ward === 9) return [linea('미렐 님한테 인사하고 가. 나한테는 편지로 하고.')];
  return undefined;
}
