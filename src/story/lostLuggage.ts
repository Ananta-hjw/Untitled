import { hero, questStep, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import { LUGGAGE_QUEST, luggageStep } from './chapterTenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcId } from '../world/npcs.ts';
import { PILGRIM_GORGE } from '../world/pilgrimGorge.ts';

/**
 * 10장 서브 「주인 잃은 짐」 (docs/story-part2.md 제10장): 탄 수레에서 던져진 짐 셋을 협곡에서 찾아, 안에 든 물건을 보고 주인을 찾아 준다.
 * 메인 1을 마친 뒤 성읍 여관 앞의 순례자가 부탁한다. 닫히지 않는다. 규칙은 story/matchPuzzle.ts, 고르기 창과 짐 그림은 world/stages/whiteWard.ts와 gorgeEmbers.ts.
 */
export type LuggageOwner = 'gorge-pilgrim' | 'gorge-grandma' | 'cart-driver';
export const LUGGAGE_OWNERS: readonly { readonly id: LuggageOwner; readonly label: string }[] = [
  { id: 'cart-driver', label: '수레 몰이꾼' }, { id: 'gorge-pilgrim', label: '순례자' }, { id: 'gorge-grandma', label: '순례자 할머니' },
];

export interface Luggage extends MatchItem<LuggageOwner> {
  readonly name: string;
  /** 안에 든 물건 (고르기 창의 귀띔 줄) */
  readonly inside: string;
  /** 협곡에 떨어진 자리 */
  readonly at: Point;
  readonly found: readonly DialogueLine[];
  readonly returned: readonly DialogueLine[];
}

const driver = (text: string): DialogueLine => say('cart-driver', '수레 몰이꾼', text);
const pilgrim = (text: string): DialogueLine => say('gorge-pilgrim', '순례자', text);
const grandma = (text: string): DialogueLine => say('gorge-grandma', '순례자 할머니', text);

/** 짐 셋. 겉보기로는 주인을 틀리기 쉽다(뜨개 보따리는 할머니의 것이 아니다). */
export const LUGGAGE: readonly Luggage[] = [
  { id: 'bundle', name: '둥근 천 보따리', answer: 'cart-driver', inside: '굵은 바늘과 반쯤 뜬 양말, 말굽 긁는 쇠갈고리가 들어 있다.', at: { x: 1700, y: 1190 },
    found: [
      scene('둥근 천 보따리', '탄 수레 곁에 보따리 하나가 굴러 있다. 겉만 그을렸다.'),
      scene('둥근 천 보따리', '굵은 바늘과 반쯤 뜬 양말이 나온다. 그 밑에 말굽 긁는 쇠갈고리가 있다.'),
      hero('(뜨개질이면 할머니 건가? …그런데 이 갈고리는 뭐지.)'),
    ],
    returned: [
      driver('내 거 맞소. …뭘 그리 보시오. 말이 쉬는 동안 손이 놀면 아깝잖소.'),
      grandma('나보다 낫네. 코가 아주 고르잖아.'),
      driver('…한 켤레 뜨면 드리리다. 발이 차 보이시던데.'),
    ] },
  { id: 'case', name: '납작한 가죽 가방', answer: 'gorge-grandma', inside: '같은 글씨로 쓴 편지가 한 묶음 들어 있다. 뜯지 않은 것도 있다.', at: { x: 600, y: 390 },
    found: [
      scene('납작한 가죽 가방', '바위 틈에 가죽 가방이 끼어 있다. 짐승이 물어 온 모양인지 잇자국이 있다.'),
      scene('납작한 가죽 가방', '편지가 한 묶음 들어 있다. 봉투마다 같은 글씨로 「그라벤에서」라고 적혀 있다. 몇 통은 뜯지도 않았다.'),
      hero('(안 읽은 편지를 들고 다닌다…? 읽어 주는 사람이 없었나.)'),
    ],
    returned: [
      grandma('…있었구나. 우리 아들 편지야. 그라벤에서 성벽 고치는 일을 해.'),
      hero('안 뜯은 게 있던데요.'),
      grandma('눈이 어두워서. 장날마다 읽어 줄 사람을 찾거든. 그러다 밀렸지.'),
      pilgrim('할머니, 그걸 왜 이제 말씀하세요. 이리 주세요. 제가 오늘 다 읽어 드릴게요.'),
    ] },
  { id: 'box', name: '얇은 나무 상자', answer: 'gorge-pilgrim', inside: '붓과 물감 접시, 그리다 만 하얀 성읍 그림이 들어 있다.', at: { x: 3080, y: 1000 },
    found: [
      scene('얇은 나무 상자', '끊어진 다리 가까이까지 상자가 미끄러져 왔다. 모서리가 깨졌지만 뚜껑은 닫혀 있다.'),
      scene('얇은 나무 상자', '붓 두 자루와 파란 물이 밴 접시. 그 밑에 그리다 만 그림이 있다. 하얀 성벽과, 아직 비어 있는 문.'),
      scene('얇은 나무 상자', '귀퉁이에 작게 적혀 있다. 「닿으면 마저 그릴 것.」'),
    ],
    returned: [
      pilgrim('그림! …안 탔네요. 다 탄 줄 알았는데.'),
      hero('문만 비어 있던데요.'),
      pilgrim('와 본 적이 없으니까요. 보고 그리려고 남겨 놨어요. …이제 그릴 수 있네.'),
    ] },
];

/** 틀린 사람에게 내밀었을 때 */
export const LUGGAGE_REFUSALS: Record<LuggageOwner, DialogueLine> = {
  'cart-driver': driver('내 건 아니오. 나는 글씨도 그림도 손에 안 맞소.'),
  'gorge-pilgrim': pilgrim('제 건 아니에요. 제 짐에서는 물감 냄새가 날 거예요.'),
  'gorge-grandma': grandma('내 건 아니야. 바늘이고 붓이고, 눈이 어두워서 놓은 지 십 년은 됐어.'),
};

/** 성읍 여관 앞, 세 사람 가운데의 짐을 내려놓은 자리 */
export const LUGGAGE_RETURN: Point = { x: 1050, y: 1420 };
export const LUGGAGE_RETURN_ID = 'story-luggage-return';

const spot = (id: string, at: Point, radius = 105): Interactable => ({ id: `story-${id}`, ...at, radius, markerHeight: 90 });
const SPOTS: readonly SpotRow[] = [
  ...LUGGAGE.map((bag, i): SpotRow => ({ step: i, map: PILGRIM_GORGE, at: spot(`luggage-${i + 1}`, bag.at) })),
  { step: 3, map: 'white-spring-town', at: spot('luggage-return', LUGGAGE_RETURN, 90) },
];
export const luggageSpots = (state: QuestState, map: MapId): Interactable[] => spotsAt(SPOTS, luggageStep(state), map);
/** 이 짐이 아직 협곡에 놓여 있는지 */
export const bagLies = (state: QuestState, i: number): boolean => luggageStep(state) === i;

export const LUGGAGE_SPOT_LABELS: Record<string, string> = {
  'story-luggage-1': '◆ 그을린 보따리', 'story-luggage-2': '◆ 바위 틈의 가방', 'story-luggage-3': '◆ 나무 상자', [LUGGAGE_RETURN_ID]: '◆ 찾아온 짐 셋',
};
export const LUGGAGE_INSPECTIONS: Record<string, DialogueLine[]> = {
  ...Object.fromEntries(LUGGAGE.map((bag, i) => [`story-luggage-${i + 1}`, [...bag.found]])),
  [LUGGAGE_RETURN_ID]: [scene('찾아온 짐', '짐 셋이 나란히 놓여 있다.')],
};

/** 서브를 하는 동안 세 사람의 말. 짐의 주인을 짐작할 실마리가 들어 있다. */
export function luggageDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = questStep(state, LUGGAGE_QUEST);
  const done = step === Infinity;
  switch (npc) {
    case 'gorge-pilgrim':
      // 짐을 찾는 동안의 말과 실마리는 퀘스트의 진행 안내(quests.ts의 remindersByStep)에 있다.
      return !done ? undefined : [pilgrim('문 색깔은 정했어요. 흰색인 줄 알았는데, 저녁에는 노랗더라고요.')];
    case 'gorge-grandma':
      return [grandma(done ? '아들이 겨울에 온대. 석 달 전 편지에 그렇게 써 있더라고. …큰일 날 뻔했지.'
        : '밥은 먹고 다니지? 여기 국이 맛있어. …바늘귀는 안 보여도 국물은 보이거든.')];
    case 'cart-driver':
      return [driver(done ? '발에 맞는지 봐야 하는데 할머니가 아까워서 안 신으시오.' : '사람을 부르러 성읍까지 달려왔더니, 줄을 끊고 달아난 말이 먼저 와 있더이다. 나보다 낫소. …손이 허전하구려.')];
    default: return undefined;
  }
}
/** 서브 의뢰인의 말 (story/quests.ts) */
export const luggagePilgrim = pilgrim;
export const luggageGrandma = grandma;
export const luggageDriver = driver;
