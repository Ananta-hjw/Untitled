import { hero, inRoom, movedNpc, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import { mentorCordDialogue, returnedSwordDialogue } from './returnedSword.ts';
import { LIT_NIGHT_INSPECTIONS, LIT_NIGHT_SPOT_LABELS, litNightDialogue, litNightGuard, litNightMoves, litNightStep, teonFightsAlong, litNightSpots } from './litNight.ts';
import { OUTING_INSPECTIONS, OUTING_SPOT_LABELS, outingDialogue, outingMoves, outingSpots } from './lineaOuting.ts';
import { CHAPTER_EIGHT_INSPECTIONS, CHAPTER_EIGHT_SPOT_LABELS, chapterEightDialogue, chapterEightMoves, chapterEightSpots } from './chapterEight.ts';
import { CHAPTER_ELEVEN_INSPECTIONS, CHAPTER_ELEVEN_SPOT_LABELS, chapterElevenDialogue, chapterElevenSpots } from './chapterEleven.ts';
import { CHAPTER_SIXTEEN_INSPECTIONS, CHAPTER_SIXTEEN_SPOT_LABELS, chapterSixteenDialogue, chapterSixteenSpots } from './chapterSixteen.ts';
import { CHAPTER_FIFTEEN_INSPECTIONS, CHAPTER_FIFTEEN_SPOT_LABELS, chapterFifteenDialogue, chapterFifteenSpots } from './chapterFifteen.ts';
import { CHAPTER_FOURTEEN_INSPECTIONS, CHAPTER_FOURTEEN_SPOT_LABELS, chapterFourteenDialogue, chapterFourteenSpots } from './chapterFourteen.ts';
import { CHAPTER_THIRTEEN_INSPECTIONS, CHAPTER_THIRTEEN_SPOT_LABELS, chapterThirteenDialogue, chapterThirteenSpots } from './chapterThirteen.ts';
import { CHAPTER_TWELVE_INSPECTIONS, CHAPTER_TWELVE_SPOT_LABELS, chapterTwelveSpots } from './chapterTwelve.ts';
import { CHAPTER_TEN_INSPECTIONS, CHAPTER_TEN_SPOT_LABELS, chapterTenDialogue, chapterTenSpots } from './chapterTen.ts';
import { CHAPTER_NINE_INSPECTIONS, CHAPTER_NINE_SPOT_LABELS, chapterNineDialogue, chapterNineMoves, chapterNineSpots, lineaDeparted } from './chapterNine.ts';
import {
  CHAPTER_SEVEN_INSPECTIONS, CHAPTER_SEVEN_SPOT_LABELS, chapterSevenDialogue, chapterSevenMoves, chapterSevenSpots,
} from './chapterSeven.ts';
import type { QuestState } from './quests.ts';
import { GUARDS, isGuardId } from '../world/guards.ts';
import type { Interactable } from '../world/interactables.ts';
import { mapPoint } from '../world/mapScale.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { TOWN_GATE_DUSK } from '../world/whiteSpringTown.ts';

/**
 * 6장 「돌아온 로웬」 (docs/story-part2.md 제6장). 1부를 마친 시온이 로웬으로 돌아온다.
 * 이 모듈은 1~5장 모듈을 가져오지 않는다(순환을 막는다). 로웬 사람 배치는 story/chapterOne.ts가,
 * 살펴보는 자리·이름·대사는 story/chapterTwo.ts·story/chapterFive.ts가 이것을 먼저 묻고 합친다.
 * 메인 3 「바람 쐬는 날」은 story/lineaOuting.ts에, 메인 4 「불 켜진 밤」은 story/litNight.ts에 있고, 여기서 합친다.
 * 이어지는 7장·8장(story/chapterSeven.ts·chapterEight.ts)도 같은 로웬에서 시작하므로 사람 자리·살펴보는 자리·평소 말을 여기서 함께 합친다.
 */

export const RETURN_SQUARE_QUEST = 'return-square' as const;

/** 메인 1 「다시 밟는 광장」의 단계 (마쳤으면 Infinity, 받지 않았으면 undefined) */
export const returnSquareStep = (state: QuestState): number | undefined => questStep(state, RETURN_SQUARE_QUEST);

/** 6장이 시작되었다(메인 1을 받았다). 로웬 사람들이 복구된 마을의 자리로 돌아간다. */
export function chapterSixStarted(state: QuestState): boolean {
  return returnSquareStep(state) !== undefined;
}

export function returnSquareDone(state: QuestState): boolean {
  return returnSquareStep(state) === Infinity;
}

export const LANTERN_BOX_QUEST = 'lantern-box' as const;

/** 메인 2 「등불 상자와 첫 빛」의 단계 (마쳤으면 Infinity, 받지 않았으면 undefined) */
export const lanternBoxStep = (state: QuestState): number | undefined => questStep(state, LANTERN_BOX_QUEST);


// ---------------------------------------------------------------- 자리

/** 단계 0: 하얀 샘 성읍 서문 밖으로 이어지는 길(5장 끝 장면이 끝난 자리 곁) */
export const WEST_GATE_ROAD: Point = { x: TOWN_GATE_DUSK.x + 60, y: TOWN_GATE_DUSK.y + 10 };
/** 단계 1: 동쪽 개울가의 로웬 쪽 언덕. 성읍 서문을 떠나면 몇 주 뒤 이 언덕에서 깨어난다(HILL_ARRIVAL). */
export const ROWEN_HILL: Point = mapPoint({ x: 380, y: 860 });
export const HILL_ARRIVAL: Point = mapPoint({ x: 560, y: 950 });

/** 돌아온 날의 리네아는 잠들어 있다. 이튿날 세레나와 함께 찾아가면(메인 2 단계 1) 깨어 있고, 그 뒤로는 앉아 있다. */
export function lineaAsleep(state: QuestState): boolean {
  return (returnSquareStep(state) ?? 0) >= 1 && (lanternBoxStep(state) ?? 0) < 1;
}

/** 세레나는 시온의 집 화덕 앞에서 음식을 짓는다(침대의 쉬기 자리와 문에서 떨어진 곳). */
export const SERENA_AT_HOME: Point = inRoom('home', 318, 465);
/** 메인 2가 시작된 아침에는 식탁 오른쪽에서 죽 그릇을 싼다. */
const SERENA_BY_TABLE: Point = inRoom('home', 448, 520);
/** 메인 2 단계 0: 이튿날 아침 눈을 뜬 자리(침대 앞) */
export const HOME_MORNING_AT: Point = inRoom('home', 1000, 640);
/** 메인 2 단계 4: 등불 상자(집 안 구석의 나무 상자) 앞과 그 곁의 세레나 */
export const LANTERN_BOX_ART_AT: Point = inRoom('home', 996, 735);
export const LANTERN_BOX: Point = inRoom('home', 910, 771);
export const SERENA_BY_BOX: Point = inRoom('home', 1075, 668);
/** 메인 2 단계 1~3: 리네아의 침상 곁 세레나, 단계 2: 리네아를 살피러 온 에일라 */
export const SERENA_AT_LINEA: Point = inRoom('linea', 1105, 635);
export const EILA_AT_LINEA: Point = inRoom('linea', 930, 680);
/** 메인 2 단계 5~6: 촌장의 집 안의 헤르만 */
export const HERMAN_AT_HOME: Point = inRoom('chief', 650, 705);
/** 메인 2 단계 3: 시온의 집 뒤 오래된 첫 우물. 평소의 우물 살펴보기(world/maps.ts의 rowen-first-well)와 같은 자리다. */
export const FIRST_WELL: Point = mapPoint({ x: 830, y: 474 });
/** 우물을 살펴보는 동안 다가오는 세레나와, 집으로 돌아가는 길 */
export const SERENA_AT_WELL: Point = { x: FIRST_WELL.x - 150, y: FIRST_WELL.y + 40 };
export const SERENA_HOME_PATH: readonly Point[] = [{ x: SERENA_AT_WELL.x, y: 780 }, { x: 540, y: 780 }];

/** 6장 동안 자리를 지키는 사람(수련장의 루안, 남문의 테온) */
const STAYS_PUT = new Set<NpcId>(['ruan', 'teon']);

const SERENA_HOME: RowenMove = { id: 'serena', steps: [], map: 'in-home', at: SERENA_AT_HOME, facing: 'up-left', action: 'cook-at-hearth' };
/** 메인 2의 단계에 맞춰 옮기는 사람 */
const LANTERN_MOVES: readonly RowenMove[] = [
  { id: 'serena', steps: [0], map: 'in-home', at: SERENA_BY_TABLE, facing: 'down-left', action: 'wrap-porridge' },
  { id: 'serena', steps: [1, 2, 3], map: 'in-linea', at: SERENA_AT_LINEA, facing: 'right' },
  { id: 'serena', steps: [4], map: 'in-home', at: SERENA_BY_BOX, facing: 'down-right' },
  { id: 'eila', steps: [2], map: 'in-linea', at: EILA_AT_LINEA, facing: 'right' },
  { id: 'herman', steps: [5, 6], map: 'in-chief', at: HERMAN_AT_HOME, facing: 'down' },
];

/**
 * 6장 로웬 사람 배치. `people`은 이 맵의 기본 사람(도란은 망치질), `linea`는 리네아의 집 침상에 잠든 리네아.
 * 습격 뒤의 맡은 일(수리·경계 표시)은 끝났고, 시아는 없고, 세레나는 시온의 집, 에일라는 치유소에 있다.
 * 메인 퀘스트 동안에는 단계에 맞는 자리로 옮긴다(LANTERN_MOVES, outingMoves, litNightMoves, chapterSevenMoves, chapterEightMoves, chapterNineMoves). 리네아가 외출하거나 길을 떠나면 침상은 빈다.
 */
export function chapterSixRowenNpcs(people: readonly NpcDef[], map: MapId | undefined, linea: NpcDef | undefined, state: QuestState): NpcDef[] {
  const moved = [SERENA_HOME, ...movesAt(LANTERN_MOVES, lanternBoxStep(state)), ...outingMoves(state), ...litNightMoves(state), ...chapterSevenMoves(state), ...chapterEightMoves(state), ...chapterNineMoves(state)]
    .reduce((places, move) => places.set(move.id, move), new Map<NpcId, RowenMove>());
  const placed = people
    .filter(n => n.id !== 'sia' && n.id !== 'linea' && !moved.has(n.id))
    // 테온은 밤에 시온 곁의 동료로 싸운다(마을 사람으로는 어디에도 없다).
    .filter(n => n.id !== 'teon' || !teonFightsAlong(state, 'village-north'))
    .flatMap(n => (n.id.startsWith('guard-') ? litNightGuard(n, state) : n) ?? [])
    .map(n => STAYS_PUT.has(n.id) ? { ...n, wander: undefined } : n);
  const extra = [...moved.values()].filter(m => map === undefined || map === m.map).map(movedNpc);
  if (linea && !moved.has('linea') && !lineaDeparted(state) && (map === undefined || map === 'in-linea')) extra.push(linea);
  return [...placed, ...extra];
}

// ---------------------------------------------------------------- 살펴보는 자리

const RETURN_SPOTS: readonly SpotRow[] = [
  { step: 0, map: 'white-spring-town', at: { id: 'story-west-gate-road', ...WEST_GATE_ROAD, radius: 130, markerHeight: 120 } },
  { step: 1, map: 'east-stream', at: { id: 'story-rowen-hill', ...ROWEN_HILL, radius: 130, markerHeight: 110 } },
];
const LANTERN_SPOTS: readonly SpotRow[] = [
  // 물건 앞 한 걸음 안쪽: 같은 자리의 평소 우물 살펴보기보다 늘 가깝다.
  { step: 3, map: 'village-north', at: { id: 'story-first-well', ...FIRST_WELL, y: FIRST_WELL.y + 25, radius: 120, markerHeight: 130 } },
  { step: 4, map: 'in-home', at: { id: 'story-lantern-box', ...LANTERN_BOX, radius: 100, markerHeight: 90 } },
];

export const CHAPTER_SIX_SPOT_LABELS: Record<string, string> = {
  'story-west-gate-road': '◆ 서쪽으로 가는 길',
  'story-rowen-hill': '◆ 로웬이 보이는 언덕',
  'story-first-well': '◆ 오래된 첫 우물',
  'story-lantern-box': '◆ 등불 상자',
  ...OUTING_SPOT_LABELS,
  ...LIT_NIGHT_SPOT_LABELS,
  ...CHAPTER_SEVEN_SPOT_LABELS,
  ...CHAPTER_EIGHT_SPOT_LABELS,
  ...CHAPTER_NINE_SPOT_LABELS,
  ...CHAPTER_TEN_SPOT_LABELS,
  ...CHAPTER_ELEVEN_SPOT_LABELS,
  ...CHAPTER_TWELVE_SPOT_LABELS,
  ...CHAPTER_THIRTEEN_SPOT_LABELS,
  ...CHAPTER_FOURTEEN_SPOT_LABELS, ...CHAPTER_FIFTEEN_SPOT_LABELS, ...CHAPTER_SIXTEEN_SPOT_LABELS,
};

export function chapterSixSpots(state: QuestState, map: MapId): Interactable[] {
  return [...spotsAt(RETURN_SPOTS, returnSquareStep(state), map), ...spotsAt(LANTERN_SPOTS, lanternBoxStep(state), map), ...outingSpots(state, map), ...litNightSpots(state, map), ...chapterSevenSpots(state, map),
    ...chapterEightSpots(state, map, FIRST_WELL), ...chapterNineSpots(state, map), ...chapterTenSpots(state, map), ...chapterElevenSpots(state, map), ...chapterTwelveSpots(state, map), ...chapterThirteenSpots(state, map), ...chapterFourteenSpots(state, map), ...chapterFifteenSpots(state, map), ...chapterSixteenSpots(state, map)];
}

const serenaSays = (text: string): DialogueLine => say('serena', '세레나', text);

// 등불 상자 시트는 이 두 대사 줄에서 뚜껑을 바꾼다.
export const LANTERN_BOX_OPEN_LINE = 2;
export const LANTERN_BOX_CLOSE_LINE = 11;

export const CHAPTER_SIX_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-west-gate-road': [
    scene('하얀 샘 성읍', '서문 밖으로 순례길이 노을 속에 길게 뻗어 있다. 저 길 끝에 강이 있고, 고개가 있고, 그 너머에 로웬이 있다.'),
    hero('(리네아. 이제 데리러 갈게.)'),
    scene('하얀 샘 성읍', '시온은 뒤를 한 번 돌아보고, 서쪽으로 걸음을 옮겼다.'),
  ],
  'story-rowen-hill': [
    hero('…다 왔다. 몇 주 만이지.'),
    {
      ...scene('동쪽 개울가 언덕', '언덕 아래로 로웬의 지붕들이 보인다. 무너졌던 남문 자리에 새 나무 기둥이 서 있고, 광장 쪽에서 연기가 몇 줄 오른다.'),
      illustration: 'rowen-homecoming',
    },
    hero('연기가 곧게 오르네. 다들… 무사하구나.'),
    hero('(여관부터 들르자. 로제타 아주머니는 남문을 드나드는 사람을 제일 먼저 아니까.)'),
  ],
  // 둘째 줄부터 세레나가 우물가에 와 있다(world/stages/rowen.ts의 FIRST_WELL_STAGE).
  'story-first-well': [
    scene('오래된 첫 우물', '두레박을 내리자 차고 맑은 물이 올라온다. 물에 비친 얼굴이 잠깐 흔들린다.'),
    serenaSays('여기 있었구나. 속상하거나 마음이 복잡할 때면 꼭 이 우물가로 왔지.'),
    hero('…아까 리네아가 그렇게 힘들어하는 걸 보니까, 잠깐 바람 좀 쐬고 싶었어요.'),
    serenaSays('알아. 네가 어릴 때 아버지 따라 여기 앉아 있던 모습이 아직도 선해. 마을이 처음 설 때 판 우물이라 집안 대대로 지켜 온 자리잖니.'),
    hero('제가 없는 동안은 누가 돌봤어요?'),
    serenaSays('엄마가 했지. 두레박줄도 새로 갈아 뒀어. …조금 진정됐니? 그럼 슬슬 들어가자. 리네아 짐 싸는 것 좀 같이 도와줘야지.'),
    hero('네, 엄마. 같이 들어가요.'),
  ],
  'story-lantern-box': [
    serenaSays('리네아가 일지를 읽어 줬잖니. 「셋이서 등불 띄우기」. 가는 길에 여분 등불이라도 하나 쥐여 주려고.'),
    serenaSays('시아가 올 때까지는 안 열려고 했는데….'),
    {
      ...scene('시온의 집', '뚜껑을 열자 밀랍 냄새가 난다. 맨 위에, 불을 붙인 적 없는 작은 하늘 등불이 놓여 있다.'),
      illustration: 'sia-recovered-lantern',
    },
    hero('이거… 시아 거예요. 그날 들고 있던.'),
    serenaSays('안에 뭐가 들었어. …종이야.'),
    {
      ...scene('시온의 집', '급히 쓴 글씨다. 밀랍에 잉크가 번져 군데군데만 읽힌다.'),
      illustration: 'sia-wax-note',
    },
    { ...scene('시아의 쪽지', '엄마, 오빠, 언니. 미안…\n…꼭 고칠 방법 찾아서…\n…등불은 그때 같이…'), illustration: 'sia-wax-note' },
    scene('시온의 집', '두 사람은 한동안 말이 없다.'),
    serenaSays('…말없이 간 게 아니었네. 우리가 상자를 안 열어 본 거였어.'),
    hero('시아는 돌아올 생각이었어요. 처음부터.'),
    serenaSays('쪽지는 엄마가 갖고 있을게. 등불은 도로 넣어 두자. 이건 셋이서 띄워야지.'),
    scene('시온의 집', '세레나는 새 등불 하나를 꺼내 리네아의 짐에 넣고, 상자를 조용히 닫았다.'),
  ],
  ...OUTING_INSPECTIONS,
  ...LIT_NIGHT_INSPECTIONS,
  ...CHAPTER_SEVEN_INSPECTIONS,
  ...CHAPTER_EIGHT_INSPECTIONS,
  ...CHAPTER_NINE_INSPECTIONS,
  ...CHAPTER_TEN_INSPECTIONS,
  ...CHAPTER_ELEVEN_INSPECTIONS,
  ...CHAPTER_TWELVE_INSPECTIONS,
  ...CHAPTER_THIRTEEN_INSPECTIONS,
  ...CHAPTER_FOURTEEN_INSPECTIONS, ...CHAPTER_FIFTEEN_INSPECTIONS, ...CHAPTER_SIXTEEN_INSPECTIONS,
};

// ---------------------------------------------------------------- 평소 대사

/** 복구된 마을을 지키는 병사들의 말. 습격 뒤의 말(chapterOne.ts)을 대신한다. */
function guardDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const guard = isGuardId(npc) ? GUARDS.find(g => g.id === npc) : undefined;
  if (!guard) return undefined;
  const lit = litNightStep(state) ?? 0;
  const text = lit === 12 || lit === Infinity ? '횃불은 이제 밤마다 켜 둡니다. 다들 그 불빛을 봐야 잠이 온다더군요.'
    : lit >= 8 ? '이쪽 길목은 저희가 지키겠습니다. 북쪽을 부탁드립니다!'
      : lit >= 3 ? '세 번째 베기, 저희도 오늘 안에 몸에 붙여 보겠습니다.'
        : guard.gate === 'south' ? '남문 기둥은 새로 세웠습니다. 테온 대장님이 하루에 세 번은 두드려 보십니다.'
          : '순찰 중입니다. 지붕도 담장도 거의 다 고쳤습니다. 마을이 다시 마을 같아졌지요.';
  return [{ speaker: guard.name, portrait: 'soldier', text }];
}

/** 돌아온 이튿날(메인 2)부터 달라지는 평소 말. 달라지지 않는 사람은 undefined. */
function lanternDayDialogue(npc: NpcId, step: number): DialogueLine[] | undefined {
  switch (npc) {
    case 'rosetta':
      return [say('rosetta', '로제타', '리네아를 데려간다며? 길에서 먹을 건 내가 챙겨 줄게. 너는 네 몸이나 챙겨.')];
    case 'eila':
      return [say('eila', '에일라', step < 1 ? '리네아는 아직 자고 있을 거야. 어머니랑 같이 가 보렴.'
        : step < 3 ? '리네아부터 만나 보렴. 나도 곧 들를게.' : '리네아는 며칠 푹 쉬게 하자. 떠나는 날까지 내가 매일 들를게.')];
    case 'herman':
      return [say('herman', '헤르만', step === 6 ? '서신 사본은 베르넬이 갖고 있네. 광장에 있을 게야.' : '어머니와 리네아부터 챙기게. 내 이야기는 급하지 않네.')];
    case 'vernel':
      return [say('vernel', '베르넬', '줄 게 있는데, 급한 일부터 보고 와. 나는 광장에 있을게.')];
    case 'linea':
      return step < 1
        ? [scene('리네아의 집', '리네아가 아직 잠들어 있다. 창으로 아침 볕이 든다.'), hero('(어머니가 죽을 싸고 계셨지. 같이 오자.)')]
        : [say('linea', '리네아', '나 괜찮아. 일지도 다시 펼쳤고. …시온 손, 아직도 따뜻한 것 같아.')];
    default:
      return undefined;
  }
}

/**
 * 6장 로웬 사람과 이야기했을 때의 평소 말(퀘스트가 맡지 않는 말). 아니면 undefined.
 * 시온이 언덕에 닿기 전(성읍 서문)에는 로웬이 1부 끝의 모습 그대로이므로 말하지 않는다.
 */
export function chapterSixDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = returnSquareStep(state);
  if (step === undefined || step < 1) return undefined;
  const done = step === Infinity;
  const lantern = lanternBoxStep(state);
  // 뒤의 날일수록 먼저 묻는다.
  const next = returnedSwordDialogue(npc, state) ?? chapterSixteenDialogue(npc, state) ?? chapterFifteenDialogue(npc, state) ?? chapterFourteenDialogue(npc, state) ?? chapterThirteenDialogue(npc, state) ?? chapterElevenDialogue(npc, state) ?? chapterTenDialogue(npc, state) ?? chapterNineDialogue(npc, state) ?? chapterEightDialogue(npc, state) ?? chapterSevenDialogue(npc, state) ?? litNightDialogue(npc, state) ?? outingDialogue(npc, state)
    ?? mentorCordDialogue(npc, state) ?? guardDialogue(npc, state) ?? (lantern === undefined ? undefined : lanternDayDialogue(npc, lantern));
  if (next) return next;
  switch (npc) {
    case 'rosetta':
      return [say('rosetta', '로제타', step <= 2 ? '어머, 시온! 이리 와 봐, 얼굴 좀 보자.'
        : step > 3 ? '루안 영감, 너 보고 나더니 목소리부터 커졌더라. 한 바퀴 돌고 얼른 집에 가 봐. 어머니 기다리셔.' : '루안 영감이 수련장에서 기다릴 거야. 네 발소리를 매일 남문 쪽으로 듣고 있었다니까.')];
    case 'ruan':
      if (step < 3) return [say('ruan', '루안', '…로제타한테 먼저 얼굴 보여라. 너 떠나고 매일 남문을 내다보더구나.')];
      return [say('ruan', '루안', done ? '대련은 언제든 좋다. 다리가 시원찮아도 칼은 아직 쥔다.'
        : step > 4 ? '도란 영감이 칼을 보더니 혀를 차더냐. 허, 그만큼 휘둘렀다는 뜻이다. 다 돌았으면 집으로 가거라.' : '마을부터 둘러보고 오너라. 도란 영감이 네 칼을 보고 싶어 할 거다.')];
    case 'doran':
      if (step < 4) return [say('doran', '도란', '오, 진짜 돌아왔구나! 칼은 이따 제대로 보자. 루안 영감한테 먼저 인사드려라.')];
      return [say('doran', '도란', '북쪽 유적 돌 이야기는 잊지 마라. 쓸 만하면 그 칼, 한 번 더 벼려 주마.')];
    case 'teon':
      if (step < 5) return [say('teon', '테온', '시온! 무사히 돌아왔네! 이따 남문에 꼭 들러, 전할 소식이 있어.')];
      return [say('teon', '테온', '페른 아저씨는 수레를 맡겨 두고 강 건너로 물건 떼러 갔어. 수레는 내가 지키고 있지.')];
    case 'eila':
      if (step < 6) return [say('eila', '에일라', '시온…! 무사했구나. 마을 분들께 먼저 인사드리고 와. 나는 여기 있을게.')];
      return [say('eila', '에일라', '어머니께 어서 가 보렴. 기다리고 계셔.')];
    case 'herman':
      return [say('herman', '헤르만', '무사히 돌아왔구먼, 참 반갑네. 어머니부터 뵙고 오게. 할 이야기는 그다음일세.')];
    case 'vernel':
      return [say('vernel', '베르넬', '오랜만이야, 시온! 북쪽 유적 길, 거의 다 치워 놨어. 인사 돌고 나중에 꼭 들러.')];
    case 'merina':
      return [say('merina', '메리나', '어머, 시온! 몇 주 만이야? 얼굴이 많이 탔네. 필요한 거 있으면 언제든 들러!')];
    case 'linea':
      return [
        scene('리네아의 집', '리네아가 잠들어 있다. 머리맡에 펼쳐진 일지는 오늘 날짜에서 글씨가 끊겨 있다.'),
        hero('(…많이 야위었네. 깨우지 말자.)'),
      ];
    default:
      return undefined;
  }
}
