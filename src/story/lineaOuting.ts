import type { MapId, Point } from '../world/maps.ts';
import { NPCS, type NpcDef, type NpcId } from '../world/npcs.ts';
import { LINEA_YARD } from '../world/villageLayout.ts';
import { poseOnRoad, type CartRoad } from './cartRide.ts';
import { hero, inRoom, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import { RICK } from './forestVoice.ts';
import type { InspectSpot, QuestState } from './quests.ts';

/**
 * 6장 메인 3 「바람 쐬는 날」 (docs/story-part2.md 제6장): 몇 주째 창으로만 바깥을 보던 리네아를 손수레에 태워 마을을 한 바퀴 돈다.
 * 싸움은 없다. 단계: 0 리네아 · 1 에일라의 허락 · 2 도란의 손수레 · 3 손수레 밀기(놀이) · 4 첫 우물가 · 5 해 질 녘의 리네아
 * 퀘스트 정의는 quests.ts, 밀기 규칙은 cartRide.ts, 수레 그림은 world/stages/lineaOuting.ts에 있다.
 */
export const LINEA_OUTING_QUEST = 'linea-outing' as const;

export const lineaOutingStep = (state: QuestState): number | undefined => questStep(state, LINEA_OUTING_QUEST);

/** 손수레를 밀 차례 */
export const cartRideReady = (state: QuestState): boolean => lineaOutingStep(state) === 3;

/** 리네아가 집에 없다: 손수레에 앉아 마당(3)이나 우물가(4)에 있다. */
export const lineaIsOut = (state: QuestState): boolean => cartRideReady(state) || lineaOutingStep(state) === 4;

// ---------------------------------------------------------------- 자리와 길

/** 리네아의 집 앞에서 동쪽 길로 나가 치유소와 촌장의 집 앞을 지나 첫 우물까지, 마을 북쪽 한 바퀴 */
export const CART_ROAD: CartRoad = {
  path: [
    { x: 620, y: 1420 }, { x: 1480, y: 1425 }, { x: 2080, y: 1490 }, { x: 2400, y: 1440 }, { x: 2430, y: 780 },
    { x: 2100, y: 715 }, { x: 1750, y: 720 }, { x: 1480, y: 735 }, { x: 1240, y: 690 },
  ],
  rough: [[330, 560], [1180, 1420], [2060, 2290], [2830, 3030]],
  stops: [860, 1700, 2570, 3230],
};
const START = CART_ROAD.path[0]!;
export const CART_AT_WELL = CART_ROAD.path.at(-1)!;

/** 이 단계에 수레가 서 있는 자리. 없으면 수레도 없다. */
export function cartParkedAt(state: QuestState): Point | undefined {
  const step = lineaOutingStep(state);
  return step === 3 ? START : step === 4 ? CART_AT_WELL : undefined;
}

/** 도란에게 수레를 빌린 뒤 화면이 밝아질 때 시온이 서는 자리 (수레 뒤) */
export const HERO_BY_CART: Point = { x: START.x - 130, y: START.y + 60 };
/** 해 질 녘 리네아의 방 */
export const HERO_AT_DUSK: Point = inRoom('linea', 900, 760);

const CART_SEAT = 'cart-seat';
const SERENA_IN_YARD: Point = { x: LINEA_YARD.x + 20, y: LINEA_YARD.y - 90 };

const MOVES: readonly RowenMove[] = [
  { id: 'linea', steps: [3], map: 'village-north', at: START, facing: 'down', action: CART_SEAT },
  { id: 'linea', steps: [4], map: 'village-north', at: CART_AT_WELL, facing: 'down', action: CART_SEAT },
  { id: 'serena', steps: [3, 4], map: 'village-north', at: SERENA_IN_YARD, facing: 'down' },
  { id: 'serena', steps: [5], map: 'in-linea', at: inRoom('linea', 1105, 635), facing: 'right' },
];
export const outingMoves = (state: QuestState): RowenMove[] => movesAt(MOVES, lineaOutingStep(state));

/** 길가에서 인사하는 사람. `CART_ROAD.stops`와 차례가 같다. `from`은 수레가 멈춘 자리에서 떨어진 거리다. */
export interface Greeting {
  readonly npc: NpcId;
  readonly from: Point;
  readonly facing: NonNullable<NpcDef['facing']>;
  readonly says: string;
  readonly linea: string;
}
export const GREETINGS: readonly Greeting[] = [
  { npc: 'rosetta', from: { x: 60, y: 150 }, facing: 'up', says: '어머, 리네아! 볕 쬐러 나왔구나.', linea: '아주머니! 여관 지붕, 여기서도 보여요!' },
  { npc: 'rick', from: { x: 90, y: -120 }, facing: 'down', says: '리, 리네아 씨! 길에 돌은 다 치워 뒀어요!', linea: '아까 지나온 데 돌 있던데요?' },
  { npc: 'eila', from: { x: 40, y: -95 }, facing: 'down', says: '뺨에 빛이 도네. 우물까지만이다?', linea: '네, 선생님. 우물까지만!' },
  { npc: 'herman', from: { x: -40, y: 140 }, facing: 'up', says: '허허, 마을이 다 환해지는구먼.', linea: '촌장님, 저 이따 걸어서도 올 거예요.' },
];

/** 손수레를 미는 동안에만 길가에 서 있는 사람 */
export function greeterDef({ npc, from, facing }: Greeting, index: number): NpcDef {
  const base = npc === RICK.id ? RICK : NPCS.find(n => n.id === npc)!, at = poseOnRoad(CART_ROAD.path, CART_ROAD.stops[index]!);
  return { ...base, id: `cart-greeter-${npc}` as NpcId, skin: base.skin ?? npc as NpcDef['skin'], area: 'village-north', inside: undefined, x: at.x + from.x, y: at.y + from.y, facing, wander: undefined, duty: undefined, storyAction: undefined, talkOffset: 0, talkOffsetX: 0 };
}

// ---------------------------------------------------------------- 살펴보는 자리와 대사

/** 놀이를 마치면 센다(살펴보는 자리가 아니다) */
export const CART_RIDE_SPOT: InspectSpot = 'linea-ride';

const SPOTS: readonly SpotRow[] = [
  // 수레 곁: 평소의 우물 살펴보기보다 수레 쪽에 가깝다.
  { step: 4, map: 'village-north', at: { id: 'story-outing-well', x: CART_AT_WELL.x - 90, y: CART_AT_WELL.y - 40, radius: 120, markerHeight: 130 } },
];
export const OUTING_SPOT_LABELS: Record<string, string> = { 'story-outing-well': '◆ 우물가에서 쉬기' };
export const outingSpots = (state: QuestState, map: MapId) => spotsAt(SPOTS, lineaOutingStep(state), map);

const linea = (text: string): DialogueLine => say('linea', '리네아', text);

export const OUTING_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-outing-well': [
    scene('오래된 첫 우물', '우물가에 수레를 세웠다. 바람이 지나가자 리네아가 눈을 감는다.'),
    linea('…풀 냄새. 이거 잊고 있었네.'),
    linea('여기서 셋이 등불 얘기 했었는데. 시아가 버들가지 세 번이나 세고도 모자랐던 날.'),
    hero('네가 묶는 법 다시 가르쳐 줬잖아. 내가 묶은 건 다 풀린다고.'),
    linea('지금도 풀릴걸.'),
    hero('…리네아. 어제 등불 상자를 열었어. 시아 등불이 거기 있었어.'),
    linea('…그 애가 넣어 두고 간 거야?'),
    hero('쪽지도 있었어. 번져서 다는 못 읽었는데, 「등불은 그때 같이」라고.'),
    scene('오래된 첫 우물', '리네아는 한참 우물 안을 들여다본다. 물에 하늘이 동그랗게 떠 있다.'),
    linea('그럼 됐어. 같이 띄우겠다는 거잖아. …나도 얼른 나아야겠다. 둘이서 띄우면 시아가 화낼 거야.'),
    hero('응. 셋이서 띄우자.'),
    linea('해 지기 전에 한 바퀴 더! …는 욕심이지? 알았어, 들어갈게.'),
  ],
};

/** 우물에 닿았을 때 리네아가 하는 말. 덜컹한 횟수로 달라진다. */
export function rideEndLines(jolts: number): DialogueLine[] {
  const remark = jolts === 0 ? '한 번도 안 덜컹거렸어! 시온, 수레꾼 해도 되겠다.'
    : jolts <= 2 ? `다 왔다! 엉덩이는 ${jolts === 1 ? '한 번' : '두 번'}밖에 안 떴어. 일지에 적어 둘게.`
      : `${jolts}번. 내가 다 셌어. …시온, 나 환자야.`;
  if (jolts === 0) {
    return [linea(remark), hero('아까부터 엄청 조심해서 밀었거든. 어때, 바깥 바람 좋지?'), linea('응, 정말 좋다. 나오길 잘했어.')];
  }
  if (jolts <= 2) {
    return [linea(remark), hero('그 정도면 선방한 거 아니야? 돌아갈 땐 아예 안 흔들리게 해 줄게.')];
  }
  return [linea(remark), hero('미안…. 돌아갈 땐 안 덜컹거리게 할게.'), linea('농담이야. 이렇게 웃은 거 오랜만이야.')];
}

/** 외출하는 날과 그 뒤의 평소 말. 달라지지 않는 사람은 undefined. */
export function outingDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = lineaOutingStep(state);
  if (step === undefined) return undefined;
  const done = step === Infinity, dusk = step >= 4;
  switch (npc) {
    // 외출하는 날 리네아가 단계마다 하는 말은 퀘스트의 진행 안내(quests.ts의 remindersByStep)에 있다.
    case 'linea':
      return done ? [linea('어제 일지, 두 쪽이나 썼어. 「맑음, 바람 조금, 사람 많음」.')] : undefined;
    case 'serena':
      if (done) return [say('serena', '세레나', '어제는 국을 한 그릇 다 비웠어. 몇 주 만인지 몰라.')];
      if (step === 3 || step === 4) return [say('serena', '세레나', '천천히 다녀와. 엄마는 이불 좀 털어 놓을게.')];
      if (step === 5) return [say('serena', '세레나', '바람 냄새를 잔뜩 묻혀 왔네. 어서 가 봐. 할 말이 많은 얼굴이야.')];
      return [say('serena', '세레나', '리네아가 바깥에 나가고 싶어 하지? 요 며칠 계속 창가에만 앉아 있더라.'), hero('네, 잠시라도 바람 좀 쐬게 해 주고 싶어서요.')];
    case 'eila':
      return step <= 1
        ? [say('eila', '에일라', '리네아가 오늘은 창가에 앉아 있더구나. 무슨 일 있니?'), hero('날씨가 좋아서 잠깐 바깥바람이라도 쐬어 줄까 해서요.')]
        : [say('eila', '에일라', '아주 천천히야. 해 지기 전에 들어오고.')];
    case 'doran':
      return done || step <= 2 ? undefined : [say('doran', '도란', '바퀴에 가죽을 두 겹 감았다. 그래도 자갈길에서는 살살 밀어라.')];
    case 'rosetta':
      if (step < 2) return undefined;
      return [say('rosetta', '로제타', dusk ? '리네아 웃는 소리, 여관까지 들리더라. 얼마 만이야, 정말.' : '리네아가 바람을 쐰다고? 길가에 나가 있을게!')];
    case 'herman':
      return [say('herman', '헤르만', dusk ? '손수레 지나간 자국이 아직 그대로더군. 비 오기 전까지는 두려고 하네.' : '날이 좋구먼. 아픈 사람한테는 볕이 보약이지.')];
    case 'vernel':
      return [say('vernel', '베르넬', '돌무더기가 생각보다 커. 하루만 더 줘. 내일이면 입구가 보일 거야.')];
    default:
      return undefined;
  }
}
