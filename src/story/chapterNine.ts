import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { EscortRoute } from '../combat/wagonEscort.ts';
import { PASS_FIRE } from '../world/eastPass.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import { mapPoint } from '../world/mapScale.ts';
import { NPCS, type NpcDef, type NpcId } from '../world/npcs.ts';
import { CAMP_WAGON, GORGE_ENTRY, GORGE_FIRE, GORGE_REST, HOIST_LEVER, PILGRIM_GORGE } from '../world/pilgrimGorge.ts';
import { hero, inRoom, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import { embersDone, embersStep, kargasFallen } from './chapterTenSteps.ts';
import type { DialogueLine } from './dialogues.ts';
import { JAM_FOES, SWAMP_MAP, bellringerDialogue, bellringerInspections, bellringerLabels, bellringerSpots, jamSpawnsLeft } from './changedBellringer.ts';
import type { QuestState } from './quests.ts';

/**
 * 9장 「하얀 수레」 (docs/story-part2.md 제9장): 페른이 돌아온 다음 날부터 며칠. 리네아를 하얀 샘으로 데려가는 길이다. 보스는 없다.
 * 메인 1 「강과 고개를 넘어」(로웬 → 고개 쉼터 → 나루 → 동쪽 강변) · 메인 2 「순례자 아랫길」(순례 협곡), 서브 「달라진 종지기」(story/changedBellringer.ts).
 * 놀이와 퍼즐의 규칙은 story/riverCrossing.ts·careSteps.ts·cartHoist.ts·logJam.ts, 수레 호위는 combat/wagonEscort.ts에 있다.
 * 로웬의 사람 자리·살펴보는 자리·평소 말은 story/chapterSix.ts가, 바깥 맵의 사람은 story/chapterTwo.ts가, 이야기 적은 story/chapterThree.ts가 합친다.
 */
export const OVER_PASS_QUEST = 'over-the-pass' as const;
export const LOWER_ROAD_QUEST = 'pilgrim-lower-road' as const;

/** 메인 1: 0 리네아(전날 저녁) · 1 세레나 · 2 에일라 · 3 루안 · 4 테온 · 5 페른 · 6 도르 · 7 리네아 · 8 찻물 · 9 에반 · 10 모르간 · 11 조안 · 12 강 건너기 · 13 사제 · 14 리네아 */
export const overPassStep = (state: QuestState): number | undefined => questStep(state, OVER_PASS_QUEST);
/** 메인 2: 0 사제(강변) · 1 그을린 바위 · 2 수레 호위 · 3 승강대 · 4 리네아(밤) · 5 새벽의 불티 늑대 · 6 발작 · 7 불길 · 8 사제 */
export const lowerRoadStep = (state: QuestState): number | undefined => questStep(state, LOWER_ROAD_QUEST);
const between = (step: number | undefined, from: number, to = from): boolean => step !== undefined && step >= from && step <= to;
const reached = (step: number | undefined, at: number): boolean => step !== undefined && step >= at;

export const chapterNineDone = (state: QuestState): boolean => lowerRoadStep(state) === Infinity;
/** 리네아가 페른의 수레에 올라 집을 비웠다 */
export const lineaDeparted = (state: QuestState): boolean => reached(overPassStep(state), 3);
/** 페른의 수레가 로웬을 떠났다 */
export const fernDeparted = (state: QuestState): boolean => reached(overPassStep(state), 6);
/** 페른의 수레가 쉼터 앞 / 나루에 서 있다 */
export const fernAtPass = (state: QuestState): boolean => between(overPassStep(state), 6, 8);
export const fernAtFerry = (state: QuestState): boolean => reached(overPassStep(state), 9);
/** 조안의 배로 강을 건널 차례 */
export const crossingReady = (state: QuestState): boolean => overPassStep(state) === 12;
/** 하얀 수레가 동쪽 강변에 와 있다 (협곡으로 떠나기 전까지) */
export const wagonAtEastBank = (state: QuestState): boolean => reached(overPassStep(state), 13) && !reached(lowerRoadStep(state), 1);
/** 순례 협곡으로 내려갈 수 있다 */
export const gorgeOpen = (state: QuestState): boolean => reached(lowerRoadStep(state), 1);
export const escortActive = (state: QuestState): boolean => lowerRoadStep(state) === 2;
export const hoistActive = (state: QuestState): boolean => lowerRoadStep(state) === 3;
/** 승강대가 맞춰져 위아래를 오간다 */
export const hoistOpen = (state: QuestState): boolean => reached(lowerRoadStep(state), 4);
export const gorgeNight = (state: QuestState): boolean => lowerRoadStep(state) === 4;
export const gorgeRestOpen = (state: QuestState): boolean => reached(lowerRoadStep(state), 5);
/** 불길을 본 뒤부터 카르가스가 쓰러질 때까지: 윗길 북쪽 하늘이 붉다 */
export const gorgeBurning = (state: QuestState): boolean => reached(lowerRoadStep(state), 7) && !kargasFallen(state);

/** 협곡에서 쓰러지면: 승강대를 오르기 전에는 어귀에서, 오른 뒤에는 야영 자리에서 다시 일어난다 */
export function gorgeRestart(state: QuestState): Point | undefined {
  const step = lowerRoadStep(state);
  if (!between(step, 1, 8)) return undefined;
  return step! >= 4 ? { ...GORGE_REST } : { ...GORGE_ENTRY };
}

// ---------------------------------------------------------------- 자리

/** 고개 쉼터의 저녁: 페른의 수레와 사람들 */
export const PASS_ARRIVAL: Point = { x: 1980, y: 1760 };
export const FERN_CART_AT_PASS: Point = { x: 2240, y: 1830 };
const FERN_AT_PASS: Point = { x: 2210, y: 1910 };
export const LINEA_BY_PASS_FIRE: Point = { x: PASS_FIRE.x + 130, y: PASS_FIRE.y + 60 };
/** 도르가 늘어놓은 세 단지 */
export const TEA_TABLE: Point = { x: 1560, y: 1660 };

/** 나루의 낮: 조안의 배터 앞 */
export const FERRY_ARRIVAL: Point = { x: 2600, y: 2140 };
export const FERN_CART_AT_FERRY: Point = { x: 2420, y: 1960 };
const FERN_AT_FERRY: Point = { x: 2400, y: 2040 };
export const LINEA_AT_FERRY: Point = { x: 2750, y: 2210 };

/** 동쪽 강변: 하얀 수레와 사제 */
export const EAST_BANK_LANDING: Point = { x: 700, y: 640 };
export const WAGON_AT_EAST_BANK: Point = { x: 1080, y: 690 };
const PRIEST_AT_EAST_BANK: Point = { x: 900, y: 660 };
export const LINEA_AT_EAST_BANK: Point = { x: 1230, y: 720 };

/** 협곡: 수레가 단계마다 서 있는 자리 */
export const WAGON_AT_ENTRY: Point = { x: 470, y: 2085 };
export const WAGON_AT_HOIST: Point = { x: 2560, y: 1760 };
/** 호위하는 동안 수레가 가는 길. 비탈은 길 전체를 1로 본 몫이다. */
export const ESCORT_ROUTE: EscortRoute = {
  path: [WAGON_AT_ENTRY, { x: 900, y: 1960 }, { x: 1400, y: 1900 }, { x: 1800, y: 2050 }, { x: 2250, y: 2120 }, { x: 2470, y: 1980 }, WAGON_AT_HOIST],
  slopes: [{ from: 0.2, to: 0.34 }, { from: 0.72, to: 0.86 }],
  // 짐승들은 절벽 쪽에서 뛰어 내려온다.
  // 앞이 단단한 바위 등딱지는 수레를 오래 세우므로 마지막 무리에 하나만 둔다.
  waves: [
    { from: 0.08, foes: [{ key: 'iron-scale-lizard', x: 860, y: 1640 }, { key: 'iron-scale-lizard', x: 1010, y: 1690 }], call: '절벽에서 뛰어 내려온다!' },
    { from: 0.36, foes: [{ key: 'iron-scale-lizard', x: 1470, y: 1600 }, { key: 'iron-scale-lizard', x: 1620, y: 1640 }], call: '또 온다! 수레 곁에서 떨어지지 말자' },
    { from: 0.58, foes: [{ key: 'iron-scale-lizard', x: 2010, y: 1650 }, { key: 'iron-scale-lizard', x: 2200, y: 1640 }] },
    { from: 0.87, foes: [{ key: 'iron-scale-lizard', x: 2440, y: 1600 }, { key: 'iron-scale-lizard', x: 2560, y: 1570 }, { key: 'rock-shell', x: 2880, y: 1760 }], call: '승강대가 보인다! 마지막이다' },
  ],
};
export const WAGON_ON_UPPER_ROAD: Point = { x: 2170, y: 830 };
/** 단계 0~3 아래, 4~5 야영 자리, 6부터 윗길에 멈춰 섰다 (호위 중에는 호위가 정한다). 10장에서 협곡을 빠져나가면 없다. */
export function wagonSpot(state: QuestState): Point | undefined {
  const step = lowerRoadStep(state);
  if (!reached(step, 1) || embersDone(state)) return undefined;
  return step! <= 2 ? WAGON_AT_ENTRY : step === 3 ? WAGON_AT_HOIST : step! <= 5 ? CAMP_WAGON : WAGON_ON_UPPER_ROAD;
}
/** 아랫길은 동쪽으로, 윗길은 서쪽으로 간다 (수레 그림과 끌채의 방향) */
export const wagonHeading = (state: QuestState): 1 | -1 => reached(lowerRoadStep(state), 4) ? -1 : 1;
/** 사제는 수레 끌채 앞에 선다 */
export const priestAt = (wagon: Point, heading: 1 | -1): Point => ({ x: wagon.x + heading * 165, y: wagon.y + 30 });
const LINEA_BY_GORGE_FIRE: Point = { x: 2380, y: 740 };
export const GORGE_REST_SPOT: Interactable = { id: 'rest-gorge', x: GORGE_FIRE.x, y: GORGE_FIRE.y + 55, radius: 110, markerHeight: 130 };
/** 리네아를 업고 내려온 광장 */
export const SQUARE_ARRIVAL: Point = mapPoint({ x: 1500, y: 1520 });

// ---------------------------------------------------------------- 로웬 사람들의 자리 (story/chapterSix.ts가 합친다)

const DEPARTURE_MOVES: readonly RowenMove[] = [
  { id: 'serena', steps: [1, 2], map: 'in-linea', at: inRoom('linea', 1105, 635), facing: 'left' },
  { id: 'eila', steps: [1, 2], map: 'in-linea', at: inRoom('linea', 860, 690), facing: 'right' },
];
export const chapterNineMoves = (state: QuestState): RowenMove[] => movesAt(DEPARTURE_MOVES, overPassStep(state));

// ---------------------------------------------------------------- 바깥 맵의 사람들 (story/chapterTwo.ts가 합친다)

const fern = (at: Point): NpcDef => ({ id: 'fern', name: '페른', role: '떠돌이 행상인', ...at, height: 150, dialogue: 'npc-fern', facing: 'down' });
const priest = (at: Point, facing: NpcDef['facing']): NpcDef =>
  ({ id: 'lily-priest', name: '순례 사제', role: '하얀 수레의 사제', ...at, height: 142, dialogue: 'npc-lily-priest', facing });
const linea = (at: Point, storyAction: NpcDef['storyAction'] = 'cart-seat-down'): NpcDef => {
  const def = NPCS.find(n => n.id === 'linea')!;
  return { ...def, ...at, inside: undefined, area: undefined, wander: undefined, duty: undefined, facing: 'down', role: '하얀 샘으로 가는 길', storyAction };
};

/** 단계에 맞춰 그 맵에 더 서는 사람들 */
export function whiteCartPeople(state: QuestState, map: MapId): NpcDef[] {
  const pass = overPassStep(state), road = lowerRoadStep(state);
  switch (map) {
    case 'east-pass':
      return fernAtPass(state) ? [fern(FERN_AT_PASS), linea(LINEA_BY_PASS_FIRE, 'cart-seat-left')] : [];
    case 'ferry-village':
      return [...(fernAtFerry(state) ? [fern(FERN_AT_FERRY)] : []), ...(between(pass, 9, 12) ? [linea(LINEA_AT_FERRY)] : [])];
    case 'east-bank':
      return wagonAtEastBank(state) ? [priest(PRIEST_AT_EAST_BANK, 'left'), linea(LINEA_AT_EAST_BANK)] : [];
    case PILGRIM_GORGE: {
      const wagon = wagonSpot(state);
      if (!wagon) return [];
      return [priest(priestAt(wagon, wagonHeading(state)), wagonHeading(state) > 0 ? 'right' : 'left'), ...(road === 4 ? [linea(LINEA_BY_GORGE_FIRE)] : [])];
    }
    default:
      return [];
  }
}

/** 수레를 따라나서 제자리를 비운 사람들 */
export function leftForWhiteCart(state: QuestState, map: MapId): ReadonlySet<string> {
  const gone = new Set<string>();
  if (map === 'village' && fernDeparted(state)) gone.add('fern');
  if (map === 'white-spring-town' && overPassStep(state) !== undefined && !embersDone(state)) gone.add('lily-priest');
  return gone;
}

/** 9장이 바꾼 그 맵의 사람들: 떠난 사람을 빼고 따라온 사람을 더한다 */
export function withWhiteCart(state: QuestState, map: MapId, people: readonly NpcDef[]): NpcDef[] {
  const extra = whiteCartPeople(state, map), gone = leftForWhiteCart(state, map);
  if (!extra.length && !gone.size) return [...people];
  return [...people.filter(n => !gone.has(n.id) && !extra.some(e => e.id === n.id)), ...extra];
}

// ---------------------------------------------------------------- 이야기 적

export interface ChapterNineSpawn extends Point { readonly key: EnemyKey; level: number; id: string; awake?: true; respawn?: boolean }
export const GORGE_FOE_LEVEL = 26;
/** 새벽에 야영 자리로 내려오는 불티 늑대 셋 */
export const DAWN_WOLVES: readonly Point[] = [{ x: 1960, y: 700 }, { x: 2060, y: 900 }, { x: 1880, y: 840 }];
/** 협곡의 불길이 잡힌 뒤(10장 메인 1) 윗길 서쪽을 떠도는 무리 */
const ROAMING_WOLVES: readonly Point[] = [{ x: 1180, y: 560 }, { x: 1300, y: 960 }, { x: 960, y: 760 }];

export function chapterNineSpawns(state: QuestState, map: MapId): ChapterNineSpawn[] {
  if (map === SWAMP_MAP) return jamSpawnsLeft(state).map((foe, i) => ({ ...foe, id: `jam-foe-${i}` }));
  if (map !== PILGRIM_GORGE) return [];
  if (lowerRoadStep(state) === 5) {
    const slain = state[LOWER_ROAD_QUEST]?.count ?? 0;
    return DAWN_WOLVES.map((at, i): ChapterNineSpawn => ({ key: 'ember-wolf', ...at, level: GORGE_FOE_LEVEL, id: `dawn-wolf-${i}`, awake: true })).slice(slain);
  }
  return embersDone(state) ? ROAMING_WOLVES.map((at, i) => ({ key: 'ember-wolf', ...at, level: GORGE_FOE_LEVEL, id: `gorge-wolf-${i}` })) : [];
}

/** 이야기 적을 세는 단계에서는 그 적만 센다 */
export function chapterNineKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  if (storyFoe) return true;
  if (map === PILGRIM_GORGE) return lowerRoadStep(state) !== 5;
  return map !== SWAMP_MAP || jamSpawnsLeft(state).length === 0;
}

/** 그림을 미리 불러 둘 적 */
export function chapterNineSpawnsAnyStep(map: MapId): Array<Point & { key: EnemyKey }> {
  if (map === PILGRIM_GORGE) return [{ key: 'ember-wolf', ...DAWN_WOLVES[0]! }];
  return map === SWAMP_MAP ? [{ ...JAM_FOES[0]! }] : [];
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 130, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });

export const SCORCHED_ROCK: Point = { x: 760, y: 1880 };
export const FIT_SPOT: Point = { x: WAGON_ON_UPPER_ROAD.x + 40, y: WAGON_ON_UPPER_ROAD.y + 95 };
export const FIRE_LOOKOUT: Point = { x: 1880, y: 640 };
export const TEA_SPOT_ID = 'story-dor-tea';
export const HOIST_SPOT_ID = 'story-cart-hoist';
export const FIT_SPOT_ID = 'story-linea-fit';

const PASS_SPOTS: readonly SpotRow[] = [{ step: 8, map: 'east-pass', at: spot('dor-tea', TEA_TABLE, 90) }];
const GORGE_SPOTS: readonly SpotRow[] = [
  { step: 1, map: PILGRIM_GORGE, at: spot('scorched-rock', SCORCHED_ROCK) },
  { step: 3, map: PILGRIM_GORGE, at: spot('cart-hoist', HOIST_LEVER, 150, 80) },
  { step: 6, map: PILGRIM_GORGE, at: spot('linea-fit', FIT_SPOT, 210, 130) },
  { step: 7, map: PILGRIM_GORGE, at: spot('gorge-fire', FIRE_LOOKOUT, 130, 140) },
];
export function chapterNineSpots(state: QuestState, map: MapId): Interactable[] {
  return [...spotsAt(PASS_SPOTS, overPassStep(state), map), ...spotsAt(GORGE_SPOTS, lowerRoadStep(state), map), ...bellringerSpots(state, map)];
}

export const CHAPTER_NINE_SPOT_LABELS: Record<string, string> = {
  [TEA_SPOT_ID]: '◆ 도르의 약초 단지',
  'story-scorched-rock': '◆ 그을린 바위',
  [HOIST_SPOT_ID]: '◆ 순례 승강대의 손잡이',
  [FIT_SPOT_ID]: '◆ 멈춰 선 수레',
  'story-gorge-fire': '◆ 붉어진 하늘',
  ...bellringerLabels,
};

export const CHAPTER_NINE_INSPECTIONS: Record<string, DialogueLine[]> = {
  // 찻물·승강대·발작은 고르기 창으로 다룬다(world/stages). 창을 열 수 없을 때만 이 줄을 보인다.
  [TEA_SPOT_ID]: [scene('도르의 약초 단지', '뚜껑 색이 다른 단지 셋이 나란히 놓여 있다.')],
  [HOIST_SPOT_ID]: [scene('순례 승강대', '굵은 밧줄이 절벽 위 도르래를 지나 돌 바구니에 묶여 있다.')],
  [FIT_SPOT_ID]: [scene('하얀 수레', '포장 안쪽에서 밭은 숨소리가 들린다.')],
  'story-scorched-rock': [
    scene('그을린 바위', '길가 바위 한쪽이 새까맣게 그을렸다. 비가 여러 번 왔을 텐데 손끝에 검댕이 그대로 묻어난다.'),
    hero('(모닥불 자리는 아니야. 바위가 녹았다가 굳었어.)'),
    scene('그을린 바위', '바위 아래로 짐승 발자국이 어지럽다. 도마뱀도, 등딱지도, 모두 절벽 쪽에서 뛰어 내려왔다.'),
    hero('(절벽 위, 북쪽이야. …사냥을 나온 게 아니라 도망쳐 온 것 같아.)'),
    say('lily-priest', '순례 사제', '작년까지만 해도 짐승 하나 없던 길이라오. 서두르는 게 좋겠소.'),
  ],
  'story-gorge-fire': [
    scene('협곡 북쪽', '바위 절벽 위로 불기둥이 솟는다. 늦게 온 소리가 가슴을 때린다. 짐승의 소리다. 크다.'),
    scene('협곡 북쪽', '돌 부스러기가 길 위로 쏟아진다. 자갈 하나하나에 불티가 붙어 있다.'),
    hero('(늑대들이 도망친 게 저거였어.)'),
    scene('협곡 북쪽', '연기 사이로 구부러진 뿔 그림자가 한 번 스치고, 절벽 너머로 사라진다.'),
    hero('(하얀 샘으로 가는 길이 저 앞인데.)'),
  ],
  ...bellringerInspections,
};

/** 맞는 단지를 달였을 때 */
export const TEA_LINES: readonly DialogueLine[] = [
  scene('도르의 모닥불', '붉은 뿌리를 잘게 부수어 끓인다. 김에서 흙냄새와 단내가 같이 난다.'),
  say('linea', '리네아', '…맵다. 근데 손끝까지 가. 봐, 손톱이 분홍색이야.'),
  say('dor', '도르', '허허, 맞게 골랐구먼. 나는 꼭 반대로 고르는데.'),
  scene('접은 종이', '리네아가 종이를 펴고, 시온이 숯연필로 첫 줄을 긋는다. 하나, 고개 꼭대기 바람.'),
  say('linea', '리네아', '하나 했다. …나 여기까지 온 거, 태어나서 제일 멀리 온 거야.'),
];

/** 성읍으로 이어지는 서쪽 길. 9장이 끝나면 수레를 두고 시온이 먼저 앞을 보러 간다. 길이 트이면 드나드는 길목이 된다(world/stages/pilgrimGorge.ts). */
export const whiteSpringRoadText = (state: QuestState): string => embersStep(state) !== undefined
  ? kargasFallen(state) ? '하얀 샘 성읍으로 이어지는 길이다. 이제 막는 것이 없다. 수레를 부르러 가자.'
    : '하얀 샘 성읍으로 이어지는 길이다. 혼자 가 봐야 소용없다. 수레가 지나갈 수 있어야 한다.'
  : '하얀 샘 성읍으로 이어지는 길이다. 순례 수레가 앞장서야 갈 수 있다.';

/** 강을 건넌 뒤. 부딪힌 횟수에 따라 리네아의 첫마디가 달라진다. */
export function crossingEndLines(bumps: number): DialogueLine[] {
  return [
    say('linea', '리네아', bumps === 0 ? '한 번도 안 부딪혔어! 물이 하나도 안 튀었는데?'
      : bumps === 1 ? '재밌었어. 딱 한 번 쿵 했는데, 그게 제일 좋았어.'
      : bumps <= 3 ? '재밌었어. 두 번째 쿵이 제일 좋았어.' : '치마가 다 젖었어. …그래도 재밌었어. 진짜야.'),
    say('joan', '조안', bumps <= 3 ? '처음치고 잘하네. 다음엔 노도 맡겨 볼까.' : '괜찮아. 배는 부딪히라고 단단한 거야.'),
    scene('접은 종이', '시온이 젖은 손을 닦고 둘째 줄을 긋는다. 둘, 강 위의 종소리.'),
    say('joan', '조안', '리네아. 나도 한참을 못 깨어나다가 저 종소리에 눈을 떴어. …그러니까 너도 금방이야.'),
    say('linea', '리네아', '…응. 고마워요, 언니.'),
  ];
}

/** 강 한가운데서 (world/RiverCrossingStage.ts가 말풍선으로 띄운다) */
export const BELL_WORDS = { joan: '다들 조용. …들려?', linea: '들려. 물 위로 걸어오는 것 같아.' } as const;

/** 발작을 달래는 한 단계마다 이어지는 줄 (world/stages/pilgrimGorge.ts가 고르기 뒤에 보인다) */
export const FIT_LINES: readonly (readonly DialogueLine[])[] = [
  [
    scene('하얀 수레', '이불을 둥글게 말아 목 뒤를 받친다. 걸리던 숨이 조금 길어진다.'),
    hero('(됐어. 다음은….)'),
  ],
  [
    scene('하얀 수레', '두 손을 감싸 쥐고 입김을 분다. 얼음을 쥔 것 같다.'),
    hero('(전에는 손끝이 따뜻해졌는데. …지금은 아무것도 안 나와.)'),
    hero('(부른다고 오는 게 아니구나. 그럼 내 손으로 덥히면 돼.)'),
  ],
  [
    hero('리네아. 나랑 같이 세자. 하나….'),
    say('linea', '리네아', '…두울.'),
    hero('셋.'),
    say('linea', '리네아', '…열까지 가면, 거짓말로 하나 더 세 줘.'),
    hero('열하나까지 셀게.'),
    scene('하얀 수레', '일곱을 셀 즈음 손끝의 떨림이 잦아든다. 리네아가 눈을 뜬다.'),
    say('linea', '리네아', '에일라 선생님이 가르쳐 주신 거지. 다 티 나.'),
    hero('응. 외우느라 혼났어.'),
    say('lily-priest', '순례 사제', '(이마의 땀을 닦으며) …잘했소. 나는 기도밖에 못 했구려.'),
  ],
];

// ---------------------------------------------------------------- 평소 말

/** 리네아가 길을 떠난 무렵의 평소 말. 달라지지 않는 사람은 undefined (8장의 말이 이어진다). */
export function chapterNineDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = overPassStep(state);
  if (step === undefined) return undefined;
  const changed = bellringerDialogue(npc, state);
  if (changed) return changed;
  const road = lowerRoadStep(state);
  const eve = step === 0, morning = step >= 1 && step <= 5, away = step >= 6;
  switch (npc) {
    case 'linea': return lineaLines(step, road);
    case 'serena':
      return eve ? undefined : [say('serena', '세레나', away ? '…밥을 넷이서 먹다가, 셋이서 먹다가. 오늘은 상이 넓구나. 둘 다 끼니 거르지 마.'
        : '담요 하나 더 넣었어. 무거워도 가져가. 산은 밤이 추워.')];
    case 'eila':
      return eve ? [say('eila', '에일라', '내일 아침에 떠나는 걸로 하자. 오늘은 리네아를 일찍 재워.')]
        : [say('eila', '에일라', away ? '차례는 안 잊었지? 고개, 손끝, 숨. …물약 병은 채워 갈래?' : '고개, 손끝, 숨. 잊지 마. 그리고 검사는 절대 안 돼.')];
    case 'ruan':
      return eve ? undefined : [say('ruan', '루안', away ? '벌써 돌아왔나? …아, 들른 거군. 수레 곁을 오래 비우지 마라.' : '수레에서 떨어지지 마라. 도망치는 놈을 쫓아가고 싶을 때가 제일 위험하다.')];
    case 'teon':
      return eve ? undefined : [say('teon', '테온', away ? '등불? 밤마다 켜. 셋 다. 너희가 어디서 봐도 보이게.' : '남문은 열어 둘게. 돌아올 때까지.')];
    case 'herman':
      return eve ? undefined : [say('herman', '헤르만', away ? '그분께 두 사람이 길을 떠났다고 말씀드려야겠네. 베르넬 편에라도.' : '잘 다녀오게. 리네아가 힘들다고 하면 무리하지 말고 쉬어 가고.')];
    case 'doran':
      return eve ? undefined : [say('doran', '도란', away ? '수레바퀴 소리는 안 나더냐. …안 나면 됐다.' : '페른 녀석 수레 바퀴, 어젯밤에 다시 조여 놨다. 말은 하지 마라.')];
    case 'rosetta':
      return eve ? undefined : [say('rosetta', '로제타', away ? '리네아 방 창가에 화분을 갖다 놨어. 돌아왔을 때 허전하지 않게.' : '리네아 주려고 구운 거야. 부서지기 쉬우니까 네가 들어.')];
    case 'merina':
      return eve ? undefined : [say('merina', '메리나', away ? '리네아는 잘 가고 있대? 편지라도 오면 나도 보여 줘!' : '멀미약 챙겼어? 해독초는? …나 왜 내가 떠나는 것 같지.')];
    case 'vernel':
      return eve ? undefined : [say('vernel', '베르넬', '사본 챙겼지? 바깥에서 옛 글자 아는 사람 만나면 꼭 보여 줘. 나는 등불 기름 채우러 간다.')];
    case 'fern':
      return fernLines(step);
    case 'dor':
      return step < 6 ? undefined : [say('dor', '도르', step <= 8 ? '아가씨 손 봤나. 산 타는 사람 손은 아니더구먼. 따뜻하게 해 줘.'
        : '그 아가씨, 웃는 얼굴이 자네가 말하던 그대로더군. 내려올 때 또 들르게.')];
    case 'evan':
      return step < 9 ? undefined : [say('evan', '에반', step <= 12 ? '물이 순한 날이다. 서두르지 마라. 강은 어디 안 가.'
        : '그 아이는 잘 건너갔느냐? 강 가운데서 종소리도 들었겠지. 요즘은 매일 울린다.')];
    case 'joan':
      return step < 9 ? undefined : [say('joan', '조안', step <= 10 ? '그 애가 리네아지? 네가 배에서 하도 얘기해서 처음 보는 것 같지가 않다.'
        : step <= 12 ? '준비되면 말해. 자리는 가운데가 제일 덜 흔들려.' : '배는 여기 둘게. 언제든 건네줄 테니까 다녀와.')];
    case 'morgan':
      return step < 9 ? undefined : [say('morgan', '모르간', step <= 10 ? '새 종 줄은 삼을 다섯 겹으로 꼬았소. 이번엔 안 끊어지오. 끊어지면 내가 매달리지.'
        : '망루는 해 지면 오르고 해 뜨면 내려오오. …삯은 없소. 안 받기로 했소.')];
    case 'lily-priest':
      return priestLines(step, road);
    default:
      return undefined;
  }
}

function lineaLines(step: number, road: number | undefined): DialogueLine[] | undefined {
  const linea = (text: string) => [say('linea', '리네아', text)];
  if (road === 4) return linea('불은 이만하면 됐어. 이리 와서 앉아.');
  if (road !== undefined && road >= 5) return undefined;
  if (step === 0) return undefined;
  if (step <= 2) return linea('다 챙겼어. 옷이랑 일기장, 숯연필. 나머지는 네가 들어.');
  if (step <= 8) return linea('불이 가까우니까 좋다. 근데 손끝은 아직 시려.');
  if (step <= 12) return linea('물 냄새가 나. 책에는 강이 파랗다고만 써 있었는데.');
  return linea('하얀 수레다. 정말 하얘. …여기, 백합 그림도 있어.');
}

function fernLines(step: number): DialogueLine[] {
  const text = step <= 2 ? '아가씨 자리는 제일 안쪽에 만들어 뒀어. 짐짝 취급은 안 하지, 암.'
    : step <= 5 ? '아가씨는 벌써 탔어. 인사 다 했으면 가자고. 필요한 거 있으면 지금 골라.'
      : step <= 8 ? '오늘은 여기까지. 수레도 숨을 돌려야 하거든. 필요한 거 있어?'
        : '나는 여기서 장사 좀 하다가 돌아갈게. 강 건너는 하얀 수레가 나보다 나을 거야. 필요한 거 있어?';
  return [say('fern', '페른', text)];
}

function priestLines(step: number, road: number | undefined): DialogueLine[] {
  const priest = (text: string) => [say('lily-priest', '순례 사제', text)];
  if (road === undefined || road === 0) return priest(step <= 13 ? '로웬의 치유사가 보낸 편지를 받고 내려와 있었다오.' : '짐은 다 실었소. 떠날 때 말하시오.');
  if (road <= 1) return priest('이 앞은 순례자 아랫길이오. 눈은 없지만, 비탈이 둘 있다오.');
  if (road === 2) return priest('비탈에서는 나 혼자 힘으로는 못 올라간다오. 뒤에서 밀어 주시오.');
  if (road === 3) return priest('균형돌의 점이 무게라오. 표지에 적힌 대로 셈하면 맞을 거요.');
  if (road <= 5) return priest('나는 수레 곁에서 자리다. 젊은 사람들은 이야기 나누시오.');
  return priest('아가씨 곁에 있어 주시오. 길은 내가 보리다.');
}
