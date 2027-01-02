import type { EnemyKey } from '../combat/monsterTypes.ts';
import { WARD } from '../combat/wardVisitor.ts';
import { GATE_OUTSIDE, GRABEN_STRETCHER, GRABEN, GRABEN_BARRACKS, BARRACKS_DESK, CARVED_LAWS, WORN_LINE } from '../world/graben.ts';
import { CLOUDED_BASIN, HOSPICE_HERB_ROOM, HOSPICE_PRAYER_ROOM, HOSPICE_WARD } from '../world/hospiceRooms.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { PLATEAU_ENTRY, PLATEAU_FOOT, PLATEAU_PATH, SHIELD_ARENA, SIGNAL_POST, TRACKS_END } from '../world/plateauFoot.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import type { WhiteSpringCast } from './chapterTen.ts';
import {
  PATROL_QUEST, chapterElevenDone, gateStep, irisFightsAlong, patrolStep, visitorStep,
} from './chapterElevenSteps.ts';
import { chapterTwelveDialogue } from './chapterTwelve.ts';
import { partyAtGorge } from './chapterThirteenSteps.ts';
import { kairenAway } from './chapterFifteenSteps.ts';
import { kairenAtDesk } from './chapterSixteenSteps.ts';
import { chapterTwelveStarted } from './chapterTwelveSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import { GATE_ARTICLES } from './gateArticles.ts';
import type { QuestState } from './quests.ts';
import { MASON_SPOT, STONE_INSPECTIONS, STONE_SPOT_LABELS, replyDialogue, stoneSpots } from './stoneLetters.ts';

/**
 * 11장 「법이 새겨진 도시」 (docs/story-part3.md 제11장): 3부의 첫 장이다. 10장 끝의 하얀 병실에서 바로 이어진다.
 * 메인 1 「잠든 병실의 손님」(깨우지 않는 싸움) · 메인 2 「벽 밑의 순찰병」(거울 신호 퍼즐, 방패선) · 메인 3 「새겨진 문」(조항 고르기 퍼즐, 첫 편지),
 * 서브 「할머니의 답장」(story/stoneLetters.ts). 보스는 없다.
 * 단계만 읽는 도우미는 story/chapterElevenSteps.ts, 규칙은 combat/wardVisitor.ts·shieldLine.ts, story/mirrorSignal.ts·gateArticles.ts에 있다.
 * 자리·말·이야기 적은 10장처럼 chapterSix.ts·chapterThree.ts·chapterTwo.ts가 합치고, 하얀 샘의 사람은 chapterFive.ts가 visitorCast로 옮긴다.
 */

// ---------------------------------------------------------------- 자리

/** 물병을 채우고 병실로 돌아올 때, 새벽 병실에서 깨는 자리 */
export const WARD_DAWN: Point = { x: 860, y: 720 };
/** 새벽의 미렐 (침상 발치) */
export const MIREL_AT_DAWN: Point = { x: 700, y: 640 };
/** 기도실의 천사 석상 곁 */
const LUMIERA_IN_PRAYER: Point = { x: 660, y: 610 };

/** 벽 밑 길의 사람들 */
const IRIS_AT_CAMP: Point = { x: 1480, y: 1090 };
const KAIREN_AT_CAMP: Point = { x: 1560, y: 1210 };
const LAME_KNIGHT: Point = { x: 1140, y: 1010 };
const TIRED_KNIGHT: Point = { x: 1190, y: 900 };
/** 모닥불의 밤과 이튿날 아침에 서는 자리, 방패선 어귀, 방패선 뒤의 시온 */
export const CAMP_AT_NIGHT: Point = { x: 1360, y: 1160 };
export const LINE_ENTRY: Point = { x: 1700, y: 1500 };
/** 방패선 한가운데의 카이렌과 그 좌우의 기사들 (싸우는 동안은 무대가 구령에 맞춰 옮긴다) */
export const KAIREN_IN_LINE: Point = { x: SHIELD_ARENA.x + 150, y: SHIELD_ARENA.y - 60 };
export const LINE_KNIGHTS: readonly { readonly id: ChapterElevenNpcId; readonly at: Point }[] = [
  { id: 'graben-knight-c', at: { x: SHIELD_ARENA.x + 230, y: SHIELD_ARENA.y - 170 } },
  { id: 'graben-knight-d', at: { x: SHIELD_ARENA.x + 270, y: SHIELD_ARENA.y + 30 } },
  { id: 'graben-knight-e', at: { x: SHIELD_ARENA.x + 230, y: SHIELD_ARENA.y + 160 } },
];

/** 그라벤 */
const KEEPER_SHUT: Point = { x: 1290, y: 1340 };
const KEEPER_OPEN: Point = { x: 1370, y: 1330 };
const IRIS_AT_GATE: Point = { x: 960, y: 1480 };
const KAIREN_AT_GATE: Point = { x: 1310, y: 1540 };
const LAME_AT_GATE: Point = { x: GRABEN_STRETCHER.x, y: GRABEN_STRETCHER.y + 20 };
const IRIS_AT_LINE: Point = { x: 730, y: 930 };
const KAIREN_AT_LINE: Point = { x: 390, y: 910 };
const KAIREN_IN_SQUARE: Point = { x: 760, y: 780 };
const IRIS_AT_DESK: Point = { x: BARRACKS_DESK.x - 150, y: BARRACKS_DESK.y + 60 };
/** 성문을 지나 광장에 들어선 자리, 숙소의 밤과 아침 */
export const SQUARE_ENTRY: Point = { x: 1100, y: 940 };
export const BARRACKS_AT_NIGHT: Point = { x: 860, y: 700 };

/** 벽 밑 길에서 쓰러지면: 순찰조를 만나기 전에는 길 어귀, 만난 뒤에는 모닥불, 방패선은 그 어귀 */
export function patrolRestart(state: QuestState): Point | undefined {
  const step = patrolStep(state);
  if (step === undefined || step < 1 || step === Infinity) return undefined;
  return step < 3 ? { ...PLATEAU_ENTRY } : step < 7 ? { ...CAMP_AT_NIGHT } : { ...LINE_ENTRY };
}
/** 숙소에서 쉴 수 있게 되기 전에는 성문 앞에서 다시 일어난다 */
export function grabenRestart(state: QuestState): Point | undefined {
  const step = gateStep(state);
  return step !== undefined && step < 3 ? { ...GATE_OUTSIDE } : undefined;
}

// ---------------------------------------------------------------- 사람

export type ChapterElevenNpcId = 'lumiera' | 'iris' | 'graben-gatekeeper' | 'graben-mason'
  | 'graben-knight-a' | 'graben-knight-b' | 'graben-knight-c' | 'graben-knight-d' | 'graben-knight-e';
type Folk = Omit<NpcDef, 'x' | 'y'>;
const knight = (id: ChapterElevenNpcId, name = '그라벤 기사'): Folk =>
  ({ id, name, role: '카이렌의 기사', skin: 'graben-folk', visualSkin: 'graven-knight', height: 150, dialogue: 'npc-graben-knight' });
const FOLK = {
  lumiera: { id: 'lumiera', name: '루미에라', role: '치유원에 들르는 천사', height: 148, dialogue: 'npc-lumiera' },
  iris: { id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris' },
  kairen: { id: 'kairen', name: '카이렌', role: '그라벤 기사단장', skin: 'graben-folk', visualSkin: 'kairen', height: 158, dialogue: 'npc-kairen' },
  'graben-gatekeeper': { id: 'graben-gatekeeper', name: '문지기', role: '그라벤 성문의 문지기', skin: 'graben-folk', visualSkin: 'graben-gatekeeper', height: 152, dialogue: 'npc-graben-gatekeeper' },
  'graben-mason': { id: 'graben-mason', name: '석공', role: '성벽을 고치는 할머니의 아들', visualSkin: 'graben-mason', height: 150, dialogue: 'npc-graben-mason' },
  'graben-knight-a': knight('graben-knight-a', '다친 기사'), 'graben-knight-b': knight('graben-knight-b', '지친 기사'),
  'graben-knight-c': knight('graben-knight-c'), 'graben-knight-d': knight('graben-knight-d'), 'graben-knight-e': knight('graben-knight-e'),
} satisfies Record<ChapterElevenNpcId | 'kairen', Folk>;
const stand = (id: keyof typeof FOLK, at: Point, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x: at.x, y: at.y, facing });

/** 11장이 바꾸는 치유원 병실과 기도실의 사람 (10장의 자리에 더한다) */
export function visitorCast(state: QuestState, map: MapId): WhiteSpringCast | undefined {
  const step = visitorStep(state);
  if (step === undefined) return undefined;
  if (map === 'white-spring-hospice' && step === 3) return { away: ['mirel'], stand: [], extra: [] };
  if (map === HOSPICE_PRAYER_ROOM && step === 4) return { away: [], stand: [], extra: [{ ...stand('lumiera', LUMIERA_IN_PRAYER, 'down-right'), name: '천사' }] };
  if (map !== HOSPICE_WARD) return undefined;
  if (step === 2) return { away: [], stand: [], extra: [{ ...stand('lumiera', WARD.visitor, 'left'), name: '낯선 이', storyAction: 'bedside' }] };
  if (step === 3) return { away: [], stand: [{ id: 'mirel', at: MIREL_AT_DAWN, facing: 'up-left' }], extra: [] };
  return undefined;
}

/** 벽 밑 길에 서 있는 사람 */
function plateauPeople(step: number | undefined): NpcDef[] {
  if (step === undefined || step < 2 || step > 8) return [];
  const wounded = [
    { ...stand('graben-knight-a', LAME_KNIGHT, 'right'), storyAction: 'wounded' },
    stand('graben-knight-b', TIRED_KNIGHT, 'down-right'),
  ];
  if (step === 2) return wounded;
  if (step === 3) return [...wounded, { ...stand('iris', IRIS_AT_CAMP, 'down-left'), name: '정찰병' }];
  if (step < 6) return [...wounded, stand('iris', IRIS_AT_CAMP, 'down-left')];
  if (step === 6) return [...wounded, stand('iris', IRIS_AT_CAMP, 'down-right'), stand('kairen', KAIREN_AT_CAMP, 'left')];
  return [
    stand('kairen', KAIREN_IN_LINE, 'left'), ...LINE_KNIGHTS.map(k => stand(k.id, k.at, 'left')),
    ...(step === 8 ? [stand('iris', { x: SHIELD_ARENA.x - 60, y: SHIELD_ARENA.y - 120 }, 'right')] : []),
  ];
}

function grabenPeople(state: QuestState): NpcDef[] {
  const step = gateStep(state);
  if (step === undefined) return [];
  if (step < 2) {
    return [stand('graben-gatekeeper', KEEPER_SHUT, 'down-left'), stand('iris', IRIS_AT_GATE, 'up-right'), stand('kairen', KAIREN_AT_GATE, 'up-left'), { ...stand('graben-knight-a', LAME_AT_GATE, 'right'), storyAction: 'stretcher', shadow: false }];
  }
  // 13장: 카이렌과 석공은 바위 협곡에 나가 있다.
  if (partyAtGorge(state)) return [stand('graben-gatekeeper', KEEPER_OPEN, 'down-left')];
  const inside = [stand('graben-gatekeeper', KEEPER_OPEN, 'down-left'), stand('graben-mason', MASON_SPOT, 'down')];
  if (step === 2) return [...inside, stand('iris', IRIS_AT_LINE, 'up-left'), stand('kairen', KAIREN_AT_LINE, 'up-right')];
  // 15장: 카이렌은 숙소에서 채비를 하거나 해받이 마을에 가 있다. 16장: 숙소에서 시온을 기다린다.
  return step === Infinity && !kairenAway(state) && !kairenAtDesk(state) ? [...inside, stand('kairen', KAIREN_IN_SQUARE, 'down')] : inside;
}

/** 새 맵 셋의 사람들 (story/chapterTwo.ts가 더한다) */
export function chapterElevenNpcs(state: QuestState, map: MapId): NpcDef[] {
  switch (map) {
    case PLATEAU_FOOT: return plateauPeople(patrolStep(state));
    case GRABEN: return grabenPeople(state);
    case GRABEN_BARRACKS: return !chapterTwelveStarted(state) && gateStep(state) !== undefined && gateStep(state)! >= 3 ? [stand('iris', IRIS_AT_DESK, 'down-right')] : [];
    default: return [];
  }
}

/** 11장에 새로 나오는 사람: 미리 불러 둘 그림과 이름 */
/** 제 원화가 있는 두 사람 (개발용 원화 미리보기 stages/chapterElevenArt.ts) */
export const CHAPTER_ELEVEN_CAST = { iris: FOLK.iris, lumiera: FOLK.lumiera } as const;
export const CHAPTER_ELEVEN_FOLK: readonly NpcDef[] = (Object.keys(FOLK) as (keyof typeof FOLK)[]).map(id => stand(id, { x: 0, y: 0 }));

/** 이 맵에서 이리스가 함께 싸우는지 (손님 동료, entities/companion.ts) */
export const irisBeside = (state: QuestState, map: MapId): boolean => map === PLATEAU_FOOT && irisFightsAlong(state);

// ---------------------------------------------------------------- 이야기 적

export interface ChapterElevenSpawn extends Point { readonly key: EnemyKey; level: number; id: string; awake?: true }
/** 시온의 외침에 벽에서 떨어져 나온 것들 (단계 2). 다친 기사들은 이보다 동쪽의 모닥불 곁에 있다. */
export const ECHO_FOES: readonly (Point & { readonly key: EnemyKey })[] = [
  { key: 'ash-roller', x: 620, y: 700 }, { key: 'cliff-hawk', x: 980, y: 660 }, { key: 'ash-roller', x: 560, y: 980 },
  { key: 'ash-roller', x: 1010, y: 1010 }, { key: 'cliff-hawk', x: 720, y: 1160 },
];
export const ECHO_LEVEL = 28;

export function chapterElevenSpawns(state: QuestState, map: MapId): ChapterElevenSpawn[] {
  if (map !== PLATEAU_FOOT || patrolStep(state) !== 2) return [];
  const slain = state[PATROL_QUEST]?.count ?? 0;
  return ECHO_FOES.map((foe, i): ChapterElevenSpawn => ({ ...foe, level: ECHO_LEVEL, id: `echo-foe-${i}`, awake: true })).slice(slain);
}
/** 그 단계에서는 외침에 깨어난 것만 센다 */
export const chapterElevenKillCounts = (state: QuestState, map: MapId, storyFoe: boolean): boolean =>
  storyFoe || map !== PLATEAU_FOOT || patrolStep(state) !== 2;

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 110, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
export const MIRROR_SIGNAL_ID = 'story-mirror-signal';
export const GATE_ARTICLE_ID = 'story-gate-article';
const VISITOR_SPOTS: readonly SpotRow[] = [
  { step: 1, map: HOSPICE_HERB_ROOM, at: spot('night-water', { x: CLOUDED_BASIN.x, y: CLOUDED_BASIN.y + 40 }) },
];
const PATROL_SPOTS: readonly SpotRow[] = [
  { step: 0, map: PILGRIM_GORGE, at: spot('cold-slope', PLATEAU_PATH, 90) },
  { step: 1, map: PLATEAU_FOOT, at: spot('wall-tracks', TRACKS_END, 90, 130) },
  { step: 4, map: PLATEAU_FOOT, at: spot('mirror-signal', { x: SIGNAL_POST.x - 40, y: SIGNAL_POST.y + 40 }, 150, 90) },
];
const GATE_SPOTS: readonly SpotRow[] = [
  { step: 1, map: GRABEN, at: spot('gate-article', CARVED_LAWS, 150, 130) },
  { step: 2, map: GRABEN, at: spot('worn-line', WORN_LINE, 130) },
];
export const chapterElevenSpots = (state: QuestState, map: MapId): Interactable[] => [
  ...spotsAt(VISITOR_SPOTS, visitorStep(state), map), ...spotsAt(PATROL_SPOTS, patrolStep(state), map), ...spotsAt(GATE_SPOTS, gateStep(state), map),
  ...stoneSpots(state, map),
];
export const CHAPTER_ELEVEN_SPOT_LABELS: Record<string, string> = {
  'story-night-water': '◆ 약초실의 샘물', 'story-cold-slope': '◆ 고원으로 오르는 비탈', 'story-wall-tracks': '◆ 벽 앞의 발자국',
  [MIRROR_SIGNAL_ID]: '◆ 신호대', [GATE_ARTICLE_ID]: '◆ 벽에 새긴 조항', 'story-worn-line': '◆ 닳은 끝 줄', ...STONE_SPOT_LABELS,
};

export const lumiera = (text: string, speaker = '루미에라'): DialogueLine => say('lumiera', speaker, text);
const mirel = (text: string): DialogueLine => say('mirel', '미렐', text);
const linea = (text: string): DialogueLine => say('linea', '리네아', text);
export const iris = (text: string, speaker = '이리스'): DialogueLine => say('iris', speaker, text);
export const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);
export const gatekeeper = (text: string): DialogueLine => say('graben-gatekeeper', '문지기', text);

export const CHAPTER_ELEVEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-night-water': [
    scene('미렐의 약초실', '대야에 물병을 담그자 꼬르륵 소리가 유난히 크다. 치유원은 조용하고, 병실에서 코 고는 소리만 들린다.'),
    scene('미렐의 약초실', '그 소리가 뚝 멎는다.'),
    hero('(…멎었네.)'),
  ],
  'story-cold-slope': [
    scene('고원으로 오르는 비탈', '뜨겁던 바위에 손을 대 본다. 이제 차갑다.'),
    hero('(…이제 올라갈 수 있겠다.)'),
  ],
  'story-wall-tracks': [
    scene('벽 앞의 발자국', '발자국이 네 줄로 나란하다. 벽 앞에서 뚝 끊긴다. 고개를 젖혀도 벽 끝이 보이지 않는다.'),
    hero('시아! …시아!'),
    scene('벽 밑', '메아리만 돌아온다. 벽에 붙어 있던 바위들이 꿈틀거린다.'),
    iris('거기! 소리 지르면 안 돼! …아, 늦었네. 칼 있지?', '낯선 정찰병'),
    iris('뒤에 다친 사람이 둘이야. 이쪽으로만 못 오게 해 줘!', '낯선 정찰병'),
    hero('알겠어! 뒤로 물러서, 내가 막을게!'),
  ],
  // 거울을 다 맞추기 전에는 고르기 창(보는 법, 처음부터)이 열리고, 맞춘 뒤에 이 줄이 나온다(world/stages/plateauFoot.ts).
  [MIRROR_SIGNAL_ID]: [
    scene('신호대', '빛줄기가 바위를 돌아 하늘로 뻗는다. 한참 뒤, 먼 탑 끝이 두 번 반짝인다.'),
    iris('봤대! 두 번이면 「간다」야.'),
    hero('얼마나 걸려?'),
    iris('빨라도 내일 아침. 앉아. 오늘은 내가 밥할게.'),
  ],
  // 고르기 창으로 다룬다(world/stages/graben.ts). 창을 열 수 없을 때만 이 줄을 보인다.
  [GATE_ARTICLE_ID]: GATE_ARTICLES.map(a => scene(`제${a.n}조`, a.text)),
  'story-worn-line': [
    scene('성벽의 끝 줄', '맨 아랫줄 하나만 글자가 닳았다. 「이 법은 …… 때까지 지켜진다.」'),
    hero('여기만 닳았네.'),
    iris('다들 「해가 식을 때까지」라고 읽어.'),
    kairen('저도 그렇게 배웠습니다.'),
    hero('(손끝으로 만져 보니 패인 자리가 둥글다. 비바람은 아닌 것 같은데.)'),
    iris('가자. 방 하나 비워 놨대. 침대가 삐걱거리는데, 뭐, 바닥보다는 나아.'),
  ],
  ...STONE_INSPECTIONS,
};

// ---------------------------------------------------------------- 싸움의 말 (encounters/WardVisitor.ts, ShieldLine.ts)

export const VISITOR_MEETING: readonly DialogueLine[] = [
  scene('치유원 병실', '침상 곁에 누가 서 있다. 등 뒤의 깃털이 유리처럼 달빛을 받는다. 흰 손이 리네아의 가슴께에 얹혀 있다.'),
  hero('…손 떼.'),
  lumiera('쉿. 깨겠어요.', '낯선 이'),
  hero('떼라고 했어.'),
];
export const VISITOR_WAKES: readonly DialogueLine[] = [
  linea('으응… 시온?'),
  hero('(안 돼. 깨웠어… 다시 물러나자.)'),
];
export const VISITOR_LEAVES: readonly DialogueLine[] = [
  scene('치유원 병실', '복도 끝에서 등불이 다가온다.'),
  lumiera('놀라게 할 생각은 없었어요. 잘 자요.', '낯선 이'),
  scene('치유원 병실', '깃털 하나가 떨어지다 녹는다. 창문은 열린 적도 없는 것처럼 닫혀 있다.'),
  mirel('누구 있어요? …칼은 왜 들고 계세요?'),
  hero('누가 리네아한테 손을 댔어요. 방금까지 여기 있었는데.'),
  mirel('…숨은 고른데요. 다친 데도 없고요.'),
  hero('오늘 밤은 여기 있을게요.'),
];

// ---------------------------------------------------------------- 평소 말

/** 11장의 평소 말. 달라지지 않는 사람은 undefined. 의뢰인이 단계마다 하는 말은 퀘스트의 진행 안내(quests.ts의 remindersByStep)에 있다. */
export function chapterElevenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const twelve = chapterTwelveDialogue(npc, state);
  if (twelve) return twelve;
  const reply = replyDialogue(npc, state);
  if (reply) return reply;
  const visitor = visitorStep(state), gate = gateStep(state);
  if (visitor === undefined) return undefined;
  switch (npc) {
    case 'linea':
      if (visitor >= 1 && visitor <= 4) return [scene('창가의 침상', '리네아가 고르게 숨을 쉰다. 이불을 끌어 올려 주었다.')];
      return visitor < Infinity ? undefined : [linea(chapterElevenDone(state) ? '편지 왔어. 천사 얘기부터 읽었어. 두 번 읽었어. …세 번.' : gate !== undefined ? '벌써 왔어? 편지로 하기로 했잖아. …그래도 앉았다 가.' : '아직 안 갔어? 편지지 다 말라.')];
    case 'mirel': return visitor < Infinity ? undefined : [mirel('리네아 씨는 아침마다 첫 번째예요. 걱정 말고 다녀오세요.')];
    case 'lumiera': return [lumiera('다음에 또 만나면, 그때는 앉아서 얘기해요.')];
    case 'lily-abbess': return visitor < Infinity ? undefined
      : [say(npc, '수녀 원장', '천사님은 아무 때나 오셨다 가세요. 그래서 창을 안 잠가 둔답니다.')];
    case 'lily-priest': return gate !== Infinity ? undefined
      : [say(npc, '순례 사제', '그라벤까지 다녀왔구려. 나는 젊을 때 맞는 조항을 못 찾아서 사흘을 문밖에서 잤다오. …아가씨는 오늘도 창가에서 볕을 쬐고 있소.')];
    case 'iris': return gate !== Infinity ? undefined
      : [iris('기사는 조가 짜여야 성벽 밖에 나갈 수 있어. 신청서는 벌써 냈는데… 처리되는 데 며칠 걸린대. 조금만 기다려 줘.')];
    case 'kairen': return gate !== Infinity ? undefined : [kairen('불편한 것이 있으면 말씀하십시오. 제9조에 따라 손님께는 담요가 두 장입니다.')];
    case 'graben-gatekeeper': return gate === undefined || gate === 0 ? undefined : [gatekeeper(gate === 1 ? '조항은 벽에 있습니다. 천천히 읽으십시오.' : gate === Infinity ? '제9조 손님이시군요. 그분은 아직 절고 계십니다. 나갔다 들어오셔도 됩니다.' : '제9조 손님이시군요. 들어가셔도 됩니다.')];
    case 'graben-knight-a': return [scene('다친 기사', gate === undefined ? '괜찮아요. 발목만 빼면요. …이리스가 저를 업고 뛰었어요. 저보다 작으면서.' : '들것이 생각보다 편하네요. 비밀이에요.')];
    case 'graben-knight-b': return [scene('지친 기사', '교대 날은 진작 지났습니다. 양말이 네 켤레째 젖었어요.')];
    case 'graben-knight-c': case 'graben-knight-d': case 'graben-knight-e': return [scene('그라벤 기사', KNIGHT_LINES[npc])];
    default: return undefined;
  }
}

const KNIGHT_LINES = {
  'graben-knight-c': '단장님 구령은 세 가지뿐이에요. 모여, 벌려, 버텨. 말은 짧은데, 그 덕에 여태 안 뚫렸죠.',
  'graben-knight-d': '방패는 자기 앞을 막는 게 아닙니다. 옆 사람 앞을 막는 거예요. 서로 믿고 서는 거죠.',
  'graben-knight-e': '구르는 놈들은 벽에 박으면 뒤집혀요. 매가 떨어뜨린 돌에도요. 고원 길에선 지형부터 살피세요.',
} as const;
