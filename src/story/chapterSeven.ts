import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import {
  ANCIENT_ORES, BEETLE_PASS, DOOR_STATUES, ENTRANCE_STELE, HALL_DIVIDERS, NORTH_RUINS, PULLEY, PULLEY_GATE, RUINS_CAMPFIRE, RUINS_ENTRY, STATUE_ROW, STONE_DOOR,
  TABLETS, TERRACE_OPENING, WAKING_STATUES, WEST_OPENING,
} from '../world/northRuins.ts';
import type { NpcId } from '../world/npcs.ts';
import { VILLAGE_GATES } from '../world/villagePerimeter.ts';
import { hero, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import { PUZZLE_STATUES } from './statuePuzzle.ts';
import type { QuestState } from './quests.ts';

/**
 * 7장 「북쪽 유적의 문」 (docs/story-part2.md 제7장): 불 켜진 밤의 이튿날 하루. 시온과 베르넬이 마을 북쪽의 옛 유적에 들어가
 * 세 석판을 읽고 돌문을 연다. 8장은 그날 저녁 돌문 안에서 이어진다.
 * 메인 1 「석비의 문」 · 메인 2 「세 개의 석판」 · 메인 3 「안쪽의 소리」, 서브 「도란의 새 벼림」.
 * 베르넬은 옛 글자를 읽지 못하고 싸우지도 않는다. 석상 병사는 권속이 아니라 명령이 새겨진 돌이다.
 * 사람 배치·살펴보는 자리·평소 말은 story/chapterSix.ts가, 이야기 적은 story/chapterThree.ts가 합친다.
 * 이 모듈은 다른 장의 모듈을 가져오지 않는다. 퀘스트 정의는 quests.ts, 그림은 world/stages/northRuins.ts에 있다.
 */
export const RUINS_STELE_QUEST = 'ruins-stele' as const;
export const THREE_TABLETS_QUEST = 'three-tablets' as const;
export const INNER_SOUND_QUEST = 'inner-sound' as const;
export const NEW_FORGING_QUEST = 'new-forging' as const;

/** 메인 1: 0 리네아 · 1 베르넬(마을 북쪽 끝) · 2 석비 · 3 서리 박쥐 · 4 늘어선 석상 · 5 깨어난 석상 · 6 베르넬 */
export const ruinsSteleStep = (state: QuestState): number | undefined => questStep(state, RUINS_STELE_QUEST);
/** 메인 2: 0 첫째 석판 · 1 딱정벌레 · 2 둘째 석판 · 3 베르넬 · 4 탁본 지키기 · 5 셋째 석판 · 6 도르래 · 7 모닥불 */
export const threeTabletsStep = (state: QuestState): number | undefined => questStep(state, THREE_TABLETS_QUEST);
/** 메인 3: 0 돌문 · 1 석상 셋 · 2 깨어난 석상과 딱정벌레 · 3 열린 돌문 · 4 문 너머의 소리 · 5 베르넬 */
export const innerSoundStep = (state: QuestState): number | undefined => questStep(state, INNER_SOUND_QUEST);
const newForgingStep = (state: QuestState): number | undefined => questStep(state, NEW_FORGING_QUEST);

export const chapterSevenDone = (state: QuestState): boolean => innerSoundStep(state) === Infinity;

/** 베르넬에게 빈 수첩을 받았다: 북쪽 문이 열리고 마물 수첩을 쓴다 */
export const ruinsOpen = (state: QuestState): boolean => (ruinsSteleStep(state) ?? 0) >= 2;
export const notebookOpen = ruinsOpen;

/** 딱정벌레가 쌓은 돌더미가 서쪽 회랑의 안쪽 길을 막고 있다 */
export const passBlocked = (state: QuestState): boolean => (threeTabletsStep(state) ?? 0) < 2;
/** 도르래를 돌려 쇠창살 문을 올렸다 (한 번 열면 앞뜰과 동쪽 회랑이 바로 이어진다) */
export const pulleyGateOpen = (state: QuestState): boolean => (threeTabletsStep(state) ?? 0) >= 7;
/** 베르넬이 앞뜰에 모닥불을 피웠다 */
export const ruinsFireLit = pulleyGateOpen;
/** 모닥불에서 쉴 수 있다 */
export const ruinsRestOpen = (state: QuestState): boolean => threeTabletsStep(state) === Infinity;
/** 셋째 석판을 떠내는 베르넬을 지키는 중 (scenes/game/encounters/TabletRubbing.ts) */
export const rubbingActive = (state: QuestState): boolean => threeTabletsStep(state) === 4;
/** 석상 셋을 돌려 맞추는 중 / 맞췄다 */
export const puzzleActive = (state: QuestState): boolean => innerSoundStep(state) === 1;
export const puzzleSolved = (state: QuestState): boolean => (innerSoundStep(state) ?? 0) >= 2;
/** 돌문이 열렸다 */
export const stoneDoorOpen = (state: QuestState): boolean => (innerSoundStep(state) ?? 0) >= 3;
/** 늘어선 석상 가운데 둘이 깨어나 자리가 비었다 */
export const statuesWoke = (state: QuestState): boolean => (ruinsSteleStep(state) ?? 0) >= 5;
/** 이 광석을 이미 캤는지 */
export const oreMined = (state: QuestState, index: number): boolean => (newForgingStep(state) ?? 0) > index;
export const oresShown = (state: QuestState): boolean => newForgingStep(state) !== undefined;

/** 셋째 석판 앞에서 쓰러지면 돌아오는 자리 (동쪽 회랑 어귀. 앞뜰에서는 멀리 돌아와야 한다) */
const EAST_HALL_RESTART: Point = { x: HALL_DIVIDERS.east + 170, y: 1190 };
/** 유적의 일을 하는 동안 쓰러지면 앞뜰 어귀(셋째 석판을 볼 때는 동쪽 회랑)에서 다시 일어난다. 모닥불에서 쉰 뒤에는 쉰 곳을 따른다. */
export function ruinsRestart(state: QuestState): Point | undefined {
  if (!ruinsOpen(state) || ruinsRestOpen(state)) return undefined;
  const step = threeTabletsStep(state) ?? 0;
  return { ...(step >= 3 && step <= 6 ? EAST_HALL_RESTART : RUINS_ENTRY) };
}

/** 앞뜰 모닥불의 "쉬기" 자리 (메인 2를 마친 뒤 world/stages/northRuins.ts가 내놓는다) */
export const RUINS_REST_SPOT: Interactable = { id: 'rest-ruins', x: RUINS_CAMPFIRE.x, y: RUINS_CAMPFIRE.y + 50, radius: 110, markerHeight: 130 };

// ---------------------------------------------------------------- 베르넬의 자리

/** 마을 북쪽 문 앞 */
const VERNEL_AT_GATE: Point = { x: (VILLAGE_GATES.north.left + VILLAGE_GATES.north.right) / 2 + 40, y: VILLAGE_GATES.north.y + 230 };
const VERNEL_BY_STELE: Point = { x: ENTRANCE_STELE.x + 190, y: ENTRANCE_STELE.y + 45 };
const VERNEL_IN_WEST_HALL: Point = { x: WEST_OPENING.left - 70, y: 1470 };
const VERNEL_BY_FIRST_TABLET: Point = { x: TABLETS[0]!.x + 220, y: TABLETS[0]!.y + 70 };
const VERNEL_BY_SECOND_TABLET: Point = { x: TABLETS[1]!.x + 210, y: TABLETS[1]!.y + 80 };
/** 셋째 석판 앞: 여기서 탁본을 뜬다 */
export const VERNEL_AT_RUBBING: Point = { x: TABLETS[2]!.x - 90, y: TABLETS[2]!.y + 65 };
export const VERNEL_BY_FIRE: Point = { x: RUINS_CAMPFIRE.x + 130, y: RUINS_CAMPFIRE.y - 30 };
const VERNEL_BY_DOOR: Point = { x: STONE_DOOR.x + 290, y: STONE_DOOR.y + 170 };

const passMiddle = (BEETLE_PASS.top + BEETLE_PASS.bottom) / 2;

/** 단계가 바뀌어 옮겨 갈 때 지나는 길목(문과 통로)까지 적은 베르넬의 자리 */
export interface VernelMove extends RowenMove { readonly quest: 'stele' | 'tablets' | 'sound'; readonly via?: readonly Point[] }
const vernel = (quest: VernelMove['quest'], steps: readonly number[], at: Point, facing: RowenMove['facing'], via?: readonly Point[], map: MapId = NORTH_RUINS): VernelMove =>
  ({ quest, id: 'vernel', steps, map, at, facing, via });

export const VERNEL_MOVES: readonly VernelMove[] = [
  vernel('stele', [0, 1], VERNEL_AT_GATE, 'down-left', undefined, 'village-north'),
  vernel('stele', [2, 3], VERNEL_BY_STELE, 'left'),
  vernel('stele', [4, 5, 6], VERNEL_IN_WEST_HALL, 'up-right', [{ x: 1000, y: 1720 }, { x: 610, y: 1690 }, { x: 600, y: 1480 }]),
  vernel('tablets', [0, 1], VERNEL_BY_FIRST_TABLET, 'left', [{ x: 1010, y: 1380 }, { x: 1010, y: 1000 }]),
  vernel('tablets', [2], VERNEL_BY_SECOND_TABLET, 'left', [{ x: 1010, y: passMiddle }, { x: 1250, y: passMiddle }]),
  vernel('tablets', [3, 4, 5, 6], VERNEL_AT_RUBBING, 'up-right', [{ x: 1700, y: passMiddle }, { x: 2420, y: passMiddle }]),
  vernel('tablets', [7], VERNEL_BY_FIRE, 'left', [{ x: (PULLEY_GATE.left + PULLEY_GATE.right) / 2, y: 1350 }, { x: (PULLEY_GATE.left + PULLEY_GATE.right) / 2, y: 1680 }]),
  vernel('sound', [0, 1, 2, 3, 4, 5, Infinity], VERNEL_BY_DOOR, 'up-left', [{ x: (TERRACE_OPENING.left + TERRACE_OPENING.right) / 2, y: 780 }]),
];

export function chapterSevenMoves(state: QuestState): VernelMove[] {
  const steps = { stele: ruinsSteleStep(state), tablets: threeTabletsStep(state), sound: innerSoundStep(state) };
  // 뒤의 퀘스트일수록 이긴다.
  const move = VERNEL_MOVES.filter(m => movesAt([m], steps[m.quest]).length > 0).at(-1);
  return move ? [move] : [];
}

// ---------------------------------------------------------------- 이야기 적

export const RUINS_FOE_LEVEL = 23;
export const RUINS_ELITE_LEVEL = 24;
interface RuinsFoe extends Point { readonly key: EnemyKey }

/** 앞뜰 위를 맴도는 서리 박쥐 넷 (메인 1 단계 3) */
export const COURT_BATS: readonly RuinsFoe[] =
  [{ x: 1180, y: 1880 }, { x: 860, y: 1740 }, { x: 1990, y: 1880 }, { x: 640, y: 1840 }].map(at => ({ key: 'frost-bat', ...at }));
/** 깨어난 석상 병사 둘: 늘어선 석상 자리에 그대로 서 있다 (메인 1 단계 5) */
export const WOKEN_STATUES: readonly RuinsFoe[] = WAKING_STATUES.map(i => ({ key: 'moss-statue', ...STATUE_ROW[i]! }));
/** 안쪽 길을 막은 낡은 결계 딱정벌레 (메인 2 단계 1) */
export const PASS_BEETLE: RuinsFoe = { key: 'ward-beetle', x: BEETLE_PASS.x - 170, y: passMiddle + 40 };
/** 돌문이 풀리며 깨어난 석상 둘과 딱정벌레 (메인 3 단계 2) */
export const DOOR_GUARDS: readonly RuinsFoe[] = [
  { key: 'moss-statue', x: 1450, y: 640 }, { key: 'moss-statue', x: 1990, y: 660 }, { key: 'ward-beetle', x: 1716, y: 780 },
];

/** awake: 잠든 채 서 있지 않고 나오자마자 깨어난다 (이끼 낀 석상 병사) */
export interface RuinsSpawn extends RuinsFoe { level: number; id: string; awake?: boolean }

const wave = (id: string, foes: readonly RuinsFoe[], count: number): RuinsSpawn[] =>
  foes.map((foe, i) => ({ ...foe, level: foe.key === 'ward-beetle' ? RUINS_ELITE_LEVEL : RUINS_FOE_LEVEL, id: `${id}-${i}` })).slice(count);

/** 이번 단계에 아직 쓰러뜨리지 못한 이야기 적 (다시 들어와도 남은 수만 나온다) */
export function chapterSevenSpawns(state: QuestState, map: MapId): RuinsSpawn[] {
  if (map !== NORTH_RUINS) return [];
  const count = (id: typeof RUINS_STELE_QUEST | typeof THREE_TABLETS_QUEST | typeof INNER_SOUND_QUEST) => state[id]?.count ?? 0;
  if (ruinsSteleStep(state) === 3) return wave('court-bat', COURT_BATS, count(RUINS_STELE_QUEST));
  if (ruinsSteleStep(state) === 5) return wave('woken-statue', WOKEN_STATUES, count(RUINS_STELE_QUEST));
  if (threeTabletsStep(state) === 1) return wave('pass-beetle', [PASS_BEETLE], 0);
  if (innerSoundStep(state) === 2) return wave('door-guard', DOOR_GUARDS, count(INNER_SOUND_QUEST)).map(foe => ({ ...foe, awake: true }));
  return [];
}

/** 유적의 처치 단계는 그 단계가 부른 적만 센다. 회랑에 원래 있던 몬스터는 세지 않는다. */
export function chapterSevenKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  return map !== NORTH_RUINS || storyFoe || chapterSevenSpawns(state, map).length === 0;
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 150, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
const below = (at: Point, dy: number): Point => ({ x: at.x, y: at.y + dy });

const STELE_SPOTS: readonly SpotRow[] = [
  { step: 2, map: NORTH_RUINS, at: spot('ruins-stele', below(ENTRANCE_STELE, 40), 190) },
  { step: 4, map: NORTH_RUINS, at: spot('statue-row', { x: (STATUE_ROW[0]!.x + STATUE_ROW[3]!.x) / 2, y: STATUE_ROW[0]!.y + 150 }, 170, 140) },
];
const TABLET_SPOTS: readonly SpotRow[] = [
  { step: 0, map: NORTH_RUINS, at: spot('ruins-tablet-1', below(TABLETS[0]!, 45)) },
  { step: 2, map: NORTH_RUINS, at: spot('ruins-tablet-2', below(TABLETS[1]!, 45)) },
  { step: 5, map: NORTH_RUINS, at: spot('ruins-tablet-3', { x: TABLETS[2]!.x + 50, y: TABLETS[2]!.y + 45 }) },
  { step: 6, map: NORTH_RUINS, at: spot('ruins-pulley', below(PULLEY, 40), 170) },
];
/** 돌려 맞출 석상의 자리 이름 (고르기는 world/stages/northRuins.ts가 연다) */
export const puzzleSpotId = (index: number): string => `story-door-statue-${index}`;
const SOUND_SPOTS: readonly SpotRow[] = [
  { step: 0, map: NORTH_RUINS, at: spot('stone-door', below(STONE_DOOR, 55), 210) },
  ...DOOR_STATUES.map((at, i): SpotRow => ({ step: 1, map: NORTH_RUINS, at: { ...spot('', below(at, 45), 180), id: puzzleSpotId(i) } })),
  { step: 3, map: NORTH_RUINS, at: spot('open-door', below(STONE_DOOR, 55), 210) },
  { step: 4, map: NORTH_RUINS, at: spot('beyond-door', below(STONE_DOOR, 40), 210) },
];
const ORE_SPOTS: readonly SpotRow[] =
  ANCIENT_ORES.map((at, i): SpotRow => ({ step: i, map: NORTH_RUINS, at: spot(`ancient-ore-${i + 1}`, below(at, 20), 90) }));

export function chapterSevenSpots(state: QuestState, map: MapId): Interactable[] {
  return [
    ...spotsAt(STELE_SPOTS, ruinsSteleStep(state), map), ...spotsAt(TABLET_SPOTS, threeTabletsStep(state), map),
    ...spotsAt(SOUND_SPOTS, innerSoundStep(state), map), ...spotsAt(ORE_SPOTS, newForgingStep(state), map),
  ];
}

export const CHAPTER_SEVEN_SPOT_LABELS: Record<string, string> = {
  'story-ruins-stele': '◆ 입구의 석비',
  'story-statue-row': '◆ 늘어선 석상',
  'story-ruins-tablet-1': '◆ 첫째 석판',
  'story-ruins-tablet-2': '◆ 둘째 석판',
  'story-ruins-tablet-3': '◆ 셋째 석판',
  'story-ruins-pulley': '◆ 녹슨 도르래',
  'story-stone-door': '◆ 닫힌 돌문',
  ...Object.fromEntries(PUZZLE_STATUES.map((statue, i) => [puzzleSpotId(i), `◆ ${statue.name}`])),
  'story-open-door': '◆ 열린 돌문',
  'story-beyond-door': '◆ 문 너머의 어둠',
  'story-ancient-ore-1': '◆ 고대 광석',
  'story-ancient-ore-2': '◆ 고대 광석',
  'story-ancient-ore-3': '◆ 고대 광석',
};

const vernelSays = (text: string): DialogueLine => say('vernel', '베르넬', text);

export const CHAPTER_SEVEN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-ruins-stele': [
    scene('입구의 석비', '이끼 아래에 서신의 것과 똑같은 표식이 새겨져 있다.'),
    vernelSays('선 하나까지 똑같아. 서신을 쓴 사람이 이 문도 세운 거야.'),
    hero('그럼 여기서 우리 마을로 온 거네요.'),
    vernelSays('아니면 우리 마을에서 여기로 왔거나. …시온, 위!'),
  ],
  'story-statue-row': [
    scene('늘어선 석상', '창을 든 석상이 줄지어 서 있다. 이끼가 어깨까지 덮였는데, 발밑의 돌바닥만 깨끗하다.'),
    hero('이상하네. 발밑에만 먼지가 없어.'),
    scene('늘어선 석상', '가운데 두 석상의 가슴에서 낡은 문양이 희미하게 도드라진다.'),
  ],
  'story-ruins-tablet-1': [
    { ...scene('첫째 석판', '사람들이 우물 둘레에 집을 짓고 있다. 갑옷을 입은 한 사람이 그 옆에서 돌을 나른다.'), illustration: 'ruins-tablet-0' },
    hero('이 우물… 우리 마을 첫 우물이랑 닮았어요.'),
    vernelSays('나도 그 생각 했어. 칼 든 사람이 돌을 나르네. 싸우러 온 게 아니었던 거야.'),
    vernelSays('다음 석판은 안쪽인데, 길이 막혔어. 돌더미 뒤에서 뭔가 꿈틀거려.'),
  ],
  'story-ruins-tablet-2': [
    { ...scene('둘째 석판', '갑옷 입은 사람이 돌문 앞에 앉아 있다. 사람들이 그 앞에 등불을 두고 간다.'), illustration: 'ruins-tablet-1' },
    hero('같은 사람이에요. 문을 등지고 산길 쪽을 보고 있네.'),
    vernelSays('다들 집으로 돌아가는데, 이 사람만 남은 거지. …등불은 고맙다는 뜻이었을까, 미안하다는 뜻이었을까.'),
    hero('…둘 다였을 것 같아요. 지켜 줘서 고맙고, 혼자 남겨 둬서 미안하고.'),
  ],
  'story-ruins-tablet-3': [
    { ...scene('셋째 석판', '우물 앞에 작은 사람이 서 있다. 그런데 얼굴이 있어야 할 자리가 비어 있다.'), illustration: 'ruins-tablet-2' },
    hero('…얼굴 자리가 비어 있어요. 깎인 게 아니라, 처음부터 안 새긴 것처럼.'),
    vernelSays('응, 나도 등골이 서늘하네. …탁본은 다 떴어. 여기 돌벽은 추우니까 나가서 천천히 보자. 저기 도르래, 돌아갈까?'),
    hero('네, 일단 저 도르래부터 돌려 볼게요.'),
  ],
  'story-ruins-pulley': [
    hero('(녹이 슬었지만 줄은 멀쩡하네. 힘껏 돌리면….)'),
    scene('녹슨 도르래', '쇠사슬이 울며 쇠창살 문이 올라간다. 문 너머로 앞뜰의 햇빛이 쏟아져 들어온다.'),
    vernelSays('입구 바로 옆이었잖아! 빙 돌아왔네. …불 피워 둘게. 빵 먹자.'),
  ],
  'story-stone-door': [
    scene('닫힌 돌문', '사람 키의 두 배는 되는 돌문이다. 손잡이도 틈도 없다. 가운데에 서신의 표식이 크게 새겨져 있다.'),
    vernelSays('밀어서 열리는 문이 아니야. 봐, 저 석상들 받침이 둥글어. 돌아가게 만든 거야.'),
    hero('어느 쪽을 보게 돌려야 하는데요?'),
    vernelSays('여기서 보이는 건 셋뿐이야. 서쪽의 우물 돋을새김, 동쪽의 산길, 그리고 이 문. …석판이 셋이었지?'),
    hero('아, 방금 본 석판 그림대로 석상을 맞추라는 거군요. 해 볼게요!'),
  ],
  // 석상 셋은 고르기 창으로 돌린다(world/stages/northRuins.ts). 창을 열 수 없을 때만 이 줄을 보인다.
  ...Object.fromEntries(PUZZLE_STATUES.map((statue, i) => [puzzleSpotId(i), [scene(statue.name, statue.look)]])),
  'story-open-door': [
    scene('열린 돌문', '돌문이 천천히 벽 속으로 미끄러져 들어갔다. 안쪽에서 차고 마른 공기가 흘러나온다.'),
    hero('천 년 넘게 닫혀 있던 문인데… 안쪽 벽에도 글자가 가득해요.'),
    vernelSays('이걸 다…. 마을 기록에는 한 줄도 없던 이야기야. 시온, 조심해서 같이 들어가 보자.'),
  ],
  'story-beyond-door': [
    hero('(바람 소리인가. …아니야.)'),
    scene('문 너머의 어둠', '깊은 곳에서 돌이 돌을 긁는 소리가 난다. 멈췄다가, 다시 난다. 숨을 쉬는 것처럼.'),
    hero('(누가 있어.)'),
  ],
  'story-ancient-ore-1': [scene('고대 광석', '무너진 벽 틈에 검푸른 쇳돌이 박혀 있다. 칼등으로 두드려 떼어 냈다. 천 년이 지났는데 녹 하나 없다.')],
  'story-ancient-ore-2': [scene('고대 광석', '석상의 부러진 받침에서 쇳돌 하나를 파냈다. 묵직하고 차갑다.')],
  'story-ancient-ore-3': [
    scene('고대 광석', '벽 아래 굴러 있던 마지막 쇳돌을 주웠다. 주머니가 어깨를 당긴다.'),
    hero('이 정도면 되겠지. 도란 아저씨한테 가져가자.'),
  ],
};

// ---------------------------------------------------------------- 평소 말

/** 유적에 가는 날의 평소 말. 달라지지 않는 사람은 undefined. 단계마다의 재촉은 퀘스트의 진행 안내에 있다. */
export function chapterSevenDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = ruinsSteleStep(state);
  if (step === undefined) return undefined;
  const forged = newForgingStep(state) === Infinity;
  switch (npc) {
    case 'linea':
      return [say('linea', '리네아', chapterSevenDone(state) ? '돌문이 열렸다고? …그림으로 그려 줘. 못 그려도 돼.' : '두 사람 몫으로 보고 와. 나는 여기서 기다리는 연습 중이야.')];
    case 'vernel':
      return step < 1 ? [vernelSays('리네아한테 인사는 했어? 하고 와. 나는 여기서 짐 챙기고 있을게.')] : undefined;
    case 'doran':
      return [say('doran', '도란', forged ? '네 쇠 두 덩이는 선반에 잘 있다. 묶어 줄 것만 있으면 되는데, 그게 뭔지를 모르겠군.' : '유적에 간다며. 돌을 보거든 두드려 봐라. 소리가 맑으면 쇠다.')];
    case 'teon':
      return [say('teon', '테온', '북쪽 문 빗장은 내가 풀어 뒀어. 해 지면 도로 걸 거니까, 그 전에 와.')];
    case 'ruan':
      return [say('ruan', '루안', '돌로 된 곳에서는 발소리부터 들어라. 네 것이 아닌 소리가 하나라도 섞이면 멈춰.')];
    case 'herman':
      return [say('herman', '헤르만', '우리 집안이 서신을 지킨 게 몇 대인지도 모르네. 그 문이 정말 거기 있었다니.')];
    case 'serena':
      return [say('serena', '세레나', '도시락 대신 빵은 베르넬이 챙긴댔지? 저녁은 집에서 먹자.')];
    case 'rosetta':
      return [say('rosetta', '로제타', '베르넬이 새벽부터 빵을 여섯 개나 사 갔어. 둘이 간다더니, 누가 넷을 먹는 거야?')];
    case 'eila':
      return [say('eila', '에일라', '내일이면 페른이 돌아온다지. 리네아 짐은 다 꾸려 뒀단다.')];
    default:
      return undefined;
  }
}
