import { TOMA_AT_CAMP } from './chapterTwelve.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { KAIREN_HOLDS_AT, TRAPPED_MASONS_AT } from '../world/oldMine.ts';
import { FALLEN_AT, GORGE_FROM_CAMP, MINE_WALL_FRONT, NARROW_GAP, OLD_MINE, STONE_GORGE, TOWER_SPOT } from '../world/stoneGorge.ts';
import { hero, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import {
  chapterThirteenDone, chapterThirteenStarted, keystoneStep, knockStep, partyAtGorge, towerStep, wearerStep,
} from './chapterThirteenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';

/**
 * 13장 「받침돌 하나」 (docs/story-part3.md 제13장): 바위 협곡에 갇힌 석공 다섯을 구하고, 브람에게 파쇄 일격을 배우고, 돌을 껴입는 자를 쓰러뜨린다.
 * 사람과 자리, 살펴보는 자리의 대사, 평소 말. 단계는 chapterThirteenSteps.ts, 퍼즐은 stoneKnock.ts·stoneGrain.ts·stoneTower.ts,
 * 싸움은 scenes/game/encounters/{HillStirs,CeilingHold,StoneClad}.ts.
 */

export const MASON_CARRIES_SUPPORT = 'carry-support';

export type QuarryMasonId = 'old-mason' | 'quarry-mason-1' | 'quarry-mason-2' | 'quarry-mason-3' | 'quarry-mason-4';
export type ChapterThirteenNpcId = QuarryMasonId;

type Folk = Omit<NpcDef, 'x' | 'y'>;
const quarryMason = (id: QuarryMasonId, name = '석공', role = '채석장의 석공'): Folk =>
  ({ id, name, role, visualSkin: id, height: 150, dialogue: 'npc-old-mason' });
const FOLK = {
  kairen: { id: 'kairen', name: '카이렌', role: '그라벤 기사단장', skin: 'graben-folk', visualSkin: 'kairen', height: 158, dialogue: 'npc-kairen' },
  iris: { id: 'iris', name: '이리스', role: '그라벤 정찰병', skin: 'graben-folk', visualSkin: 'iris', height: 145, dialogue: 'npc-iris' },
  'graben-mason': { id: 'graben-mason', name: '석공', role: '성벽을 고치는 할머니의 아들', visualSkin: 'graben-mason', height: 150, dialogue: 'npc-graben-mason' },
  'old-mason': quarryMason('old-mason', '늙은 석공', '석공들의 맏형'),
  'quarry-mason-1': quarryMason('quarry-mason-1'),
  'quarry-mason-2': quarryMason('quarry-mason-2'),
  'quarry-mason-3': quarryMason('quarry-mason-3'),
  'quarry-mason-4': quarryMason('quarry-mason-4', '다리 다친 석공'),
} satisfies Record<QuarryMasonId | 'kairen' | 'iris' | 'graben-mason', Folk>;
type FolkId = keyof typeof FOLK;
const stand = (id: FolkId, x: number, y: number, facing: NpcDef['facing'] = 'down'): NpcDef => ({ ...FOLK[id], x, y, facing });

/** 협곡과 갱도에 세우는 사람 (그림 미리 읽기, 무대가 맡는 사람) */
export const CHAPTER_THIRTEEN_FOLK: readonly NpcDef[] = (Object.keys(FOLK) as FolkId[]).map(id => stand(id, 0, 0));

// ---------------------------------------------------------------- 자리

/** 놈이 다시 웅크린 뒤, 버팀목을 싣고 돌아온 뒤, 석공들이 나온 뒤에 서는 옛 갱도 앞 */
export const MINE_YARD: Point = { x: 760, y: 860 };
/** 버팀목을 얻으러 간 야영지 */
export const CAMP_ERRAND_AT: Point = { x: TOMA_AT_CAMP.x + 130, y: TOMA_AT_CAMP.y + 70 };
export const GORGE_DUSK_AT: Point = { x: 330, y: 1800 };
/** 발톱 자국을 살피고, 쓰러뜨린 놈 곁에 선 이리스 */
const CLAW_MARKS_AT: Point = { x: FALLEN_AT.x - 60, y: FALLEN_AT.y + 40 };
/** 보스의 결계 바로 바깥: 쓰러지면 여기서 다시 일어난다 */
const CLAD_RETRY_AT: Point = { x: 1500, y: 1640 };

/** 쓰러졌을 때 다시 일어날 자리 (버팀목을 얻으러 야영지에 간 동안은 야영지의 쉬는 자리를 쓴다) */
export function chapterThirteenRestart(state: QuestState): Point | undefined {
  const keystone = keystoneStep(state);
  if (!partyAtGorge(state) || keystone === 3 || keystone === 4) return undefined;
  return wearerStep(state) === 3 ? { ...CLAD_RETRY_AT } : { ...GORGE_FROM_CAMP };
}

// ---------------------------------------------------------------- 사람

const YARD_MASONS = (): NpcDef[] => [
  stand('old-mason', 760, 790), stand('quarry-mason-1', 1010, 780, 'down-left'), stand('quarry-mason-2', 1090, 920, 'left'),
  stand('quarry-mason-3', 900, 1010, 'up'), stand('quarry-mason-4', 1180, 800, 'down-left'),
];

function gorgePeople(state: QuestState): NpcDef[] {
  const knock = knockStep(state), keystone = keystoneStep(state), wearer = wearerStep(state);
  if (wearer !== undefined) {
    // 갱도 안에 있는 동안 협곡은 비어 있다.
    if (wearer < 2) return [];
    if (wearer < 5) return [
      ...YARD_MASONS(), stand('graben-mason', 640, 900, 'right'), stand('kairen', 500, 820, 'down-right'),
      wearer === 4 ? stand('iris', CLAW_MARKS_AT.x - 170, CLAW_MARKS_AT.y + 90, 'up-right') : stand('iris', 560, 1010, 'right'),
    ];
    if (wearer === 5) return [
      stand('kairen', 500, 1690, 'down-left'), stand('iris', 830, 1600, 'left'), stand('graben-mason', 960, 1500, 'down'),
      stand('old-mason', 1080, 1600, 'left'), stand('quarry-mason-1', 1000, 1720, 'up'),
      stand('quarry-mason-2', 1200, 1700, 'up-left'), stand('quarry-mason-3', 1140, 1500, 'down-left'),
      { ...stand('quarry-mason-4', 1260, 1580, 'left'), storyAction: 'rest' },
    ];
    return [stand('old-mason', TOWER_SPOT.x - 190, TOWER_SPOT.y - 70, 'down-right'), stand('quarry-mason-1', 560, 1210, 'right'), stand('quarry-mason-2', 1220, 1090, 'left')];
  }
  if (keystone !== undefined || knock === 5) return [
    stand('kairen', 560, 880, 'down-right'), stand('iris', 460, 1010, 'right'),
    keystone !== undefined && keystone >= 5 ? stand('graben-mason', 860, 700, 'down-left') : stand('graben-mason', 950, 980, 'down-left'),
  ];
  if (knock === undefined || knock < 1) return [];
  if (knock === 1) return [stand('graben-mason', 850, 690, 'left'), stand('kairen', 520, 860, 'up-right'), stand('iris', 660, 960, 'up')];
  return [stand('graben-mason', 1560, 920, 'up-right'), stand('iris', 1870, 880, 'up-left'), stand('kairen', 1540, 1140, 'up-right')];
}

function minePeople(state: QuestState): NpcDef[] {
  const wearer = wearerStep(state);
  if (wearer !== 0 && wearer !== 1) return [];
  const { x, y } = TRAPPED_MASONS_AT;
  return [
    stand('kairen', KAIREN_HOLDS_AT.x, KAIREN_HOLDS_AT.y, 'right'), stand('iris', 440, 880, 'up-right'), { ...stand('graben-mason', 430, 570, 'down-right'), storyAction: MASON_CARRIES_SUPPORT },
    stand('old-mason', x, y - 30, 'left'), stand('quarry-mason-1', x + 90, y - 110, 'left'), stand('quarry-mason-2', x - 30, y + 110, 'left'),
    stand('quarry-mason-3', x + 120, y + 30, 'left'), { ...stand('quarry-mason-4', x + 60, y + 170, 'up-left'), storyAction: 'rest' },
  ];
}

/** 13장이 세우는 사람 (story/chapterTwo.ts가 더한다. 협곡에 나간 사람을 그라벤에서 빼는 것은 chapterEleven.ts와 chapterTwelve.ts) */
export function chapterThirteenNpcs(state: QuestState, map: MapId): NpcDef[] {
  return map === STONE_GORGE ? gorgePeople(state) : map === OLD_MINE ? minePeople(state) : [];
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 110, radius = 105): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
export const STONE_TOWER_ID = 'story-stone-tower';
export const MINE_WALL_ID = 'story-mine-wall';
const KNOCK_SPOT_ROWS: readonly SpotRow[] = [
  { step: 1, map: STONE_GORGE, at: spot('gorge-cracked-wall', MINE_WALL_FRONT, 210) },
  { step: 3, map: STONE_GORGE, at: spot('narrow-gap', { x: NARROW_GAP.x, y: NARROW_GAP.y + 26 }, 130) },
];
const KEYSTONE_SPOT_ROWS: readonly SpotRow[] = [
  { step: 5, map: STONE_GORGE, at: { ...spot('mine-wall', MINE_WALL_FRONT, 210), needs: 'shatter' } },
];
const WEARER_SPOT_ROWS: readonly SpotRow[] = [{ step: 4, map: STONE_GORGE, at: spot('claw-marks', CLAW_MARKS_AT, 170, 125) }];
const TOWER_SPOT_ROWS: readonly SpotRow[] = [{ step: 0, map: STONE_GORGE, at: spot('stone-tower', { x: TOWER_SPOT.x, y: TOWER_SPOT.y + 34 }, 150) }];

export const chapterThirteenSpots = (state: QuestState, map: MapId): Interactable[] => [
  ...spotsAt(KNOCK_SPOT_ROWS, knockStep(state), map), ...spotsAt(KEYSTONE_SPOT_ROWS, keystoneStep(state), map),
  ...spotsAt(WEARER_SPOT_ROWS, wearerStep(state), map), ...spotsAt(TOWER_SPOT_ROWS, towerStep(state), map),
];
export const CHAPTER_THIRTEEN_SPOT_LABELS: Record<string, string> = {
  'story-gorge-cracked-wall': '◆ 금 간 벽', 'story-narrow-gap': '◆ 물 고인 틈', [MINE_WALL_ID]: '◆ 금 간 벽',
  'story-claw-marks': '◆ 쓰러진 짐승', [STONE_TOWER_ID]: '◆ 돌탑 자리',
};

const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);
export const gorgeIris = (text: string): DialogueLine => say('iris', '이리스', text);
export const gorgeMason = (text: string): DialogueLine => say('graben-mason', '석공', text);
const trapped = (text: string): DialogueLine => scene('갇힌 석공', text);
export const oldMason = (text: string): DialogueLine => say('old-mason', '늙은 석공', text);

export const CHAPTER_THIRTEEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-gorge-cracked-wall': [
    scene('금 간 벽', '절벽 아래를 막은 돌벽에 굵은 금이 갔다. 틈으로 서늘한 바람이 샌다.'),
    hero('여기 금이 갔는데요.'),
    gorgeMason('옛 갱도예요. 위험해서 막아 놨어요. 금은 갔어도 두꺼워서 못 깨요. 저도 해 봤어요.'),
    gorgeMason('형님들은 저쪽, 무너진 갱도에 있어요. 저 돌 더미 너머요.'),
  ],
  'story-narrow-gap': [
    hero('들리세요? 그라벤에서 왔어요!'),
    trapped('…누구요? 밥때 됐소?'),
    hero('네. 빵이랑 물 넣을게요. 몇 분이세요?'),
    trapped('다섯. 다섯 다 있소. 하나는 다리를 좀 다쳤고.'),
    gorgeIris('다행이다…. 조금만 참으세요, 금방 꺼내 드릴게요!'),
    trapped('천천히 하시오. 여기 천장이 성질이 급해.'),
    scene('바위 협곡', '등 뒤에서 돌이 구르는 소리가 난다. 빈터의 돌 언덕이 천천히 숨을 쉰다.'),
    gorgeIris('시온. 뒤에 저 언덕… 아까도 저기 있었어?'),
    hero('…아니. 움직이고 있어! 이리스, 조심해!'),
  ],
  [MINE_WALL_ID]: [
    scene('금 간 벽', '한 번에 무너진다. 안쪽에서 찬 바람이 밀려 나온다.'),
    gorgeMason('이걸 한 번에…. 저 망치 그만둘까요?'),
    hero('아니요, 결 보는 법 알려 주신 덕분이에요. …그런데 저 언덕은 안 깨네요.'),
    gorgeMason('이쪽은 바위가 달라서 안 울려요.'),
  ],
  'story-claw-marks': [
    { ...scene('쓰러진 짐승', '돌을 다 잃은 짐승이 모로 누워 있다. 돌에 덮여 있던 옆구리에, 잿빛으로 삭은 발톱 자국 넷이 나란하다.'), illustration: 'stone-clad-claw-marks' },
    hero('…이거, 그 검은 짐승들 발톱이랑 같아.'),
    gorgeIris('벽 밑에서 본 발자국이 지난달이었어. 이 자국도 그쯤 된 것 같아.'),
    gorgeIris('이 상처 가리려고 돌을 껴입기 시작했나 봐.'),
    hero('…보지 말라고 했었어. 이거였구나.'),
    hero('어디로 갔는지는?'),
    gorgeIris('…돌에는 안 적혀 있네. 미안.'),
    hero('아니야. 지나간 건 맞잖아. 그거면 됐어.'),
  ],
  [STONE_TOWER_ID]: [scene('돌탑 자리', '제각각으로 생긴 돌 일곱 개가 놓여 있다.')],
};

// ---------------------------------------------------------------- 무대와 싸움이 쓰는 대사

/** 두드림: 처음 자리에 다가섰을 때, 두 번 헛짚었을 때, 찾았을 때 */
export const KNOCK_LINES = {
  opening: [
    scene('돌 더미', '돌 더미 너머에서 작은 소리가 난다. 똑. 똑똑.'),
    gorgeIris('들었어? 방금 저거!'),
    gorgeMason('우리끼리 쓰는 신호예요. "여기 있다." …살아 있어요.'),
    hero('다행이다…! 그럼 어딘지 찾을 수 있겠네요.'),
    gorgeMason('이쪽에서 두드리면 저쪽도 두드려요. 대답이 늦을수록 먼 거예요. 세 군데서 재 보면 어디 있는지 나와요.'),
    hero('알겠어요. 세 자리에서 두드려 볼게요.'),
  ],
  hint: [gorgeMason('세 동그라미가 다 닿는 데를 찾아요. 하나만 닿는 데는 아니에요.')],
  wrong: [scene('돌 더미', '귀를 대 보았다. 바람 소리만 난다.')],
  found: [gorgeMason('거기예요. 물 고이는 자리 옆이네. 역시 형님들이야.')],
} as const satisfies Record<string, readonly DialogueLine[]>;

/** 결 읽기: 처음, 틀렸을 때, 갈랐을 때, 그리고 통돌에 칼이 튕겼을 때 */
export const GRAIN_LINES = {
  opening: [
    gorgeMason('돌도 나무처럼 결이 있어요. 물을 부으면 젖은 데가 먼저 마르는 줄이 보여요. 거기가 결이에요.'),
    gorgeMason('그 줄 끝에 서서 치면 갈라져요. 떠 놓은 돌 셋, 해 보세요.'),
    hero('물 마르는 줄 끝이요? 알겠어요, 저 돌 셋부터 해 볼게요.'),
  ],
  chip: [gorgeMason('겉만 튀었어요. 돌이 "거기 아니야" 한 거예요.')],
  split: [gorgeMason('맞아요, 거기. 저는 그거 보는 데 삼 년 걸렸는데. 좀 억울하네.')],
  ready: [gorgeMason('이제 저거요. 안에 있는 받침돌이랑 똑같은 통돌이에요. 저게 갈라져야 받침돌도 갈라져요.')],
  bounced: [
    scene('통돌', '마른 줄 끝을 정확히 쳤다. 쩡, 소리만 나고 칼이 튕겨 나온다.'),
    hero('자리는 맞죠?'),
    gorgeMason('자리는 맞아요. 힘이 돌 속까지 안 들어가요. 그건 제가 가르칠 줄 몰라요. 저는 망치라서.'),
    hero('(그럼 누구한테…. 단장님께 말해 보자.)'),
  ],
} as const satisfies Record<string, readonly DialogueLine[]>;

export const TOWER_LINES = {
  narrow: [scene('돌탑', '좁은 면이 아래로 가자 돌이 빙그르르 돌더니 와르르 무너진다.'), oldMason('넓적한 면이 아래요. 무거운 쪽은 가운데로 놓으시오!')],
  leaned: [scene('돌탑', '탑이 기우뚱하더니 한쪽으로 쏟아진다.'), oldMason('넓적한 면이 아래요. 무거운 쪽은 가운데로 놓으시오!')],
  done: [scene('돌탑', '일곱 번째 돌이 얹힌다. 아무도 숨을 쉬지 않는다. …서 있다.')],
} as const satisfies Record<string, readonly DialogueLine[]>;

/** 언덕이 움직인 짧은 싸움이 끝날 때 */
export const HILL_LINES: readonly DialogueLine[] = [
  gorgeMason('천장에서 돌가루 떨어져요! 저놈이 움직이면 갱도가 같이 울려요!'),
  kairen('물러나십시오. 여기서 싸우면 안의 사람이 다칩니다.'),
];
/** 셋째 받침돌을 깼을 때. 센 수를 말로 바꿔 넣는다. */
export const ceilingOutLines = (count: string): DialogueLine[] => [
  kairen(`${count}. …다 나오셨습니까.`),
  gorgeIris('다섯! 다 나왔어요!'),
];

/** 13장의 끝: 성문에서 잠든 손님(라젠)이 남긴 말. 렌에게 남긴 지도값에 따라 달라진다. */
export const gateVisitorLines = (debt: 'paid' | 'owed' | undefined): DialogueLine[] => [
  say('graben-gatekeeper', '문지기', debt === 'paid' ? '반값까지 마저 치른 손님이라고 하면 아실 거라고 하셨습니다.' : '외상값 이야기를 하면 아실 거라고 하셨습니다.'),
  hero('…아.'),
];

// ---------------------------------------------------------------- 평소 말

const MASON_CHATTER: Record<Exclude<QuarryMasonId, 'old-mason'>, string> = {
  'quarry-mason-1': '사흘 동안 천장만 보고 있었더니, 하늘이 이렇게 높은 줄 몰랐소.',
  'quarry-mason-2': '빵을 넣어 준 게 그쪽이오? 다섯이서 나눠 먹느라 싸울 뻔했소.',
  'quarry-mason-3': '기사단장이 맨손으로 천장을 받치는 걸 봤소. 말해도 아무도 안 믿을 거요.',
  'quarry-mason-4': '다리는 멀쩡한 게 하나 더 있소. 걱정 마시오.',
};

export function chapterThirteenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (!chapterThirteenStarted(state)) return undefined;
  const knock = knockStep(state) ?? 0, keystone = keystoneStep(state), wearer = wearerStep(state);
  const away = partyAtGorge(state), done = chapterThirteenDone(state);
  switch (npc) {
    case 'kairen':
      if (wearer !== undefined) return [kairen(done ? '채석장 신고는 이제 제 책상으로 바로 옵니다. 석공 분들이 그렇게 정하셨습니다.' : '문지기가 손님을 찾고 있습니다. 가 보십시오.')];
      if (keystone !== undefined) return [kairen(keystone === 3 || keystone === 4 ? '이쪽은 저희가 지키겠습니다. 다녀오십시오.' : '갱도 안의 두드림은 고릅니다. 아직 괜찮습니다.')];
      return [kairen(knock === 0 ? '준비가 되시면 말씀하십시오. 바로 출발합니다.' : '사람부터 꺼내겠습니다. 언덕은 그다음입니다.')];
    case 'iris':
      if (done) return [gorgeIris('석공 아저씨들이 성벽에 우리 이름 새겨 준대. 아주 작게. 규정에 안 걸리게.')];
      if (wearer !== undefined) return [gorgeIris(wearer >= 6 ? '문지기 아저씨가 너 찾던데? 누가 왔나 봐.' : wearer === 5 ? '배고프다. 저쪽에서 국 끓이는 냄새 나.' : wearer === 4 ? '이제 안 움직여. 옆구리에 뭐가 있어, 가까이 가서 봐.' : '아저씨들은 내가 볼게. 넌 앞만 봐!')];
      if (keystone !== undefined) return [gorgeIris(keystone >= 5 ? '버팀목 다 내렸어. 이제 저 벽만 어떻게 하면 되는데.' : '저 언덕, 진짜 숨 쉬어. 세어 봤는데 하나에 열둘쯤.')];
      return [gorgeIris(knock === 0 ? '물이랑 빵 챙겼어. 다섯 명이니까 넉넉하게 열 명분!' : knock === 1 ? '저쪽 금 간 벽부터 살펴보자.' : knock >= 3 ? '물 고이는 틈 쪽이야! 얼른 가서 불러 보자.' : '쉿. 두드리는 소리 놓치겠다.')];
    case 'graben-mason':
      if (done) return [gorgeMason('형님들이 저보고 두드리는 박자가 급하대요. 사흘이나 기다린 사람들이 할 말이에요?'), hero('하하, 그만큼 반가우셨나 보죠. 다들 무사하셔서 다행이에요.')];
      if (wearer !== undefined) return [gorgeMason(wearer >= 6 ? '형님들은 채석장에 다시 나갔어요. 하루만 쉬라고 했더니 하루 쉬었대요. 갱도 안에서.' : '형님들 얼굴 보니까 다리에 힘이 풀려요.')];
      if (keystone !== undefined) return [gorgeMason(keystone >= 5 ? '벽 두께는 제가 재 봤어요. 어른 팔 하나예요.' : '받침돌만 한 번에 깨면 돼요. 한 번에요.')];
      return knock === 0 ? undefined : [gorgeMason(knock === 1 ? '안쪽 벽에 금이 갔는데 너무 두꺼워요. 일단 살펴봐 주세요.' : knock >= 3 ? '물 고이는 틈이에요! 거기다 말을 걸면 들릴 거예요.' : '세 자리에서 다 두드려 봐요. 대답이 올 때까지 기다리고요.')];
    case 'graben-gatekeeper':
      if (knock === 0 && keystone === undefined && wearer === undefined) return undefined;
      return [say(npc, '문지기', away ? '단장님은 바위 협곡에 나가 계십니다. 명령서는 제가 맡아 두었습니다. 날짜도 적어 두었습니다.'
        : done ? '벽에 기대 주무시던 분은 일어나셨습니다. 조항은 아직 못 찾으셨습니다.' : '손님을 찾는 분이 와 계십니다.')];
    case 'toma':
      return keystone === undefined || keystone < 4 ? undefined
        : [say(npc, '토마', done ? '남은 통나무는 돌려받았소. 석공들이 새 나무까지 한 아름 얹어 줬구려.' : '버팀목은 다 실어 보냈소. 수레야 뭐, 하루 더 쉬는 거지.')];
    case 'bram':
      return keystone === undefined || keystone < 5 ? undefined
        : [say(npc, '브람', done ? '한 번에 깼다더군. …두 번 칠 생각은 안 했겠지.' : '모으는 동안은 못 피한다. 아무 때나 쓰지 마라.')];
    case 'pio':
      return keystone === undefined || keystone < 5 ? undefined
        : [say(npc, '피오', done ? '형! 파쇄 일격으로 사람 구했다며! 그 이름 내가 지은 거야! 다 말하고 다녔어!' : '나도 연습할래! 에잇, 파쇄다! …막대기가 부러졌어.')];
    case 'old-mason':
      if (wearer === undefined) return undefined;
      if (towerStep(state) === Infinity) {
        return [oldMason('다림추는 잘 쓰고 있소? 매달아만 둬도 마음이 반듯해진다오.'), hero('네, 잘 챙기고 있어요. 어르신도 무리하지 마세요.')];
      }
      return [oldMason(done ? '갱도는 닫았소. 이제 하늘 아래서만 캘 거요.' : wearer === 5 ? '국이 다 됐소. 다섯 그릇 끓이던 걸 열 그릇 끓이려니 솥이 모자라는군.' : wearer === 4 ? '돌을 다 벗겼구먼. 옆구리에 뭐가 보일 걸세.' : '저놈이 다시 돌을 집기 전에 치시오.')];
    case 'quarry-mason-2':
      return [scene('석공', MASON_CHATTER[npc]), hero('다들 맛있게 드셨다니 다행이에요. 몸은 이제 괜찮으세요?')];
    case 'quarry-mason-1': case 'quarry-mason-3': case 'quarry-mason-4':
      return [scene('석공', MASON_CHATTER[npc])];
    default:
      return undefined;
  }
}
