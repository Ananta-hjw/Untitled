import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import { NORTH_RUINS } from '../world/northRuins.ts';
import {
  DEEP_DOOR, EMPTY_LANTERN_PLACE, EYE_NICHE, LANTERN_NICHE, MURAL, NORTH_SANCTUM, ORWEN_SEAT, SANCTUM_CENTER, SANCTUM_ENTRY, SOCKETS, STAIR_MARKS,
  VERNEL_IN_LANTERNS, WARDEN_KNEEL,
} from '../world/northSanctum.ts';
import type { NpcId } from '../world/npcs.ts';
import { VERNEL_BY_FIRE } from './chapterSeven.ts';
import { hero, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import { DOOR_SOCKETS } from './fourSockets.ts';
import type { QuestState } from './quests.ts';

/**
 * 8장 「천 년을 지킨 자」 (docs/story-part2.md 제8장): 돌문이 열린 그날부터 이튿날 낮까지. 시온이 안쪽 성소로 내려가
 * 방마다의 장치를 풀고, 천 년을 지킨 석주 파수꾼과 노기사를 만난다.
 * 메인 1 「잠든 성역」 · 메인 2 「천 년을 지킨 자」 · 메인 3 「등불 하나」, 서브 「두 번째 벼림」(story/forgeBellows.ts).
 * 방의 규칙은 story/weightRoom.ts·fireRoom.ts·fourSockets.ts, 사람 배치·자리·평소 말은 story/chapterSix.ts가,
 * 이야기 적은 story/chapterThree.ts가 합친다. 퀘스트 정의는 quests.ts, 그림은 world/stages/northSanctum.ts에 있다.
 */
export const SLEEPING_SANCTUM_QUEST = 'sleeping-sanctum' as const;
export const THOUSAND_YEARS_QUEST = 'thousand-years' as const;
export const ONE_LANTERN_QUEST = 'one-lantern' as const;

/** 메인 1: 0 계단의 벽 · 1 벽화 · 2 무게의 방 · 3 불의 방 · 4 가운데 방의 돌들 · 5 네 홈의 문 · 6 등불의 방 · 7 베르넬 */
export const sleepingSanctumStep = (state: QuestState): number | undefined => questStep(state, SLEEPING_SANCTUM_QUEST);
/** 메인 2: 0 돌기둥 · 1 석주 파수꾼 · 2 무릎 꿇은 파수꾼 · 3 노기사 · 4 닫힌 문 · 5 베르넬 */
export const thousandYearsStep = (state: QuestState): number | undefined => questStep(state, THOUSAND_YEARS_QUEST);
/** 메인 3: 0 헤르만 · 1 리네아 · 2 첫 우물 · 3 빈자리의 등불 · 4 노기사의 잔 · 5 파수꾼의 손 · 6 베르넬 */
export const oneLanternStep = (state: QuestState): number | undefined => questStep(state, ONE_LANTERN_QUEST);

const reached = (step: number | undefined, at: number): boolean => step !== undefined && step >= at;

export const chapterEightDone = (state: QuestState): boolean => oneLanternStep(state) === Infinity;
/** 돌문 안으로 들어갈 수 있다 */
export const sanctumOpen = (state: QuestState): boolean => sleepingSanctumStep(state) !== undefined;
/** 무게의 방: 지금 풀고 있다 / 풀어서 쇠창살이 올라갔다 */
export const weightRoomActive = (state: QuestState): boolean => sleepingSanctumStep(state) === 2;
export const weightRoomSolved = (state: QuestState): boolean => reached(sleepingSanctumStep(state), 3);
/** 불의 방 */
export const fireRoomActive = (state: QuestState): boolean => sleepingSanctumStep(state) === 3;
export const fireRoomSolved = (state: QuestState): boolean => reached(sleepingSanctumStep(state), 4);
/** 네 홈의 문 */
export const socketDoorActive = (state: QuestState): boolean => sleepingSanctumStep(state) === 5;
export const socketDoorOpen = (state: QuestState): boolean => reached(sleepingSanctumStep(state), 6);
/** 석주 파수꾼이 성소 가운데에 웅크려 있다 / 깨어나 싸운다 / 무릎을 꿇었다 */
export const wardenActive = (state: QuestState): boolean => thousandYearsStep(state) === 1;
export const wardenKneels = (state: QuestState): boolean => reached(thousandYearsStep(state), 2);
/** 노기사가 눈을 뜨는 이야기 / 이름을 안 뒤 */
export const orwenMet = (state: QuestState): boolean => reached(thousandYearsStep(state), 4);
/** 리네아의 등불에 불을 옮겨 줄 끝까지 가져가는 중 / 놓았다 */
export const carryingLastLantern = (state: QuestState): boolean => oneLanternStep(state) === 3;
export const lastLanternPlaced = (state: QuestState): boolean => reached(oneLanternStep(state), 4);
/** 노기사의 잔에 우물물이 차 있다 */
export const cupFilled = (state: QuestState): boolean => reached(oneLanternStep(state), 5);

const LANTERN_HALL_RESTART: Point = { x: SANCTUM_CENTER.x, y: 1660 };
/** 성소에서 쓰러지면 계단 아래(파수꾼과 싸우는 동안은 등불의 방)에서 다시 일어난다. 성소에 들어가 보기 전과 나온 뒤에는 쉰 곳을 따른다. */
export function sanctumRestart(state: QuestState): Point | undefined {
  const watch = thousandYearsStep(state);
  if (watch !== undefined) return watch === Infinity ? undefined : { ...LANTERN_HALL_RESTART };
  return reached(sleepingSanctumStep(state), 1) ? { ...SANCTUM_ENTRY } : undefined;
}

// ---------------------------------------------------------------- 베르넬의 자리

const VERNEL_MOVES: readonly (RowenMove & { readonly quest: 'sanctum' | 'watch' | 'lantern' })[] = [
  { quest: 'sanctum', id: 'vernel', steps: [7], map: NORTH_SANCTUM, at: VERNEL_IN_LANTERNS, facing: 'down-left' },
  { quest: 'watch', id: 'vernel', steps: [0, 1, 2, 3, 4, 5], map: NORTH_SANCTUM, at: VERNEL_IN_LANTERNS, facing: 'down-left' },
  { quest: 'lantern', id: 'vernel', steps: [0, 1, 2, 3, 4, 5, 6], map: NORTH_RUINS, at: VERNEL_BY_FIRE, facing: 'left' },
];
export function chapterEightMoves(state: QuestState): RowenMove[] {
  const steps = { sanctum: sleepingSanctumStep(state), watch: thousandYearsStep(state), lantern: oneLanternStep(state) };
  return VERNEL_MOVES.filter(m => movesAt([m], steps[m.quest]).length > 0).slice(-1);
}

// ---------------------------------------------------------------- 이야기 적

export interface SanctumSpawn extends Point { readonly key: EnemyKey; level: number; id: string; awake: true }
/** 새김돌 둘을 찾고 나오면 가운데 방에서 깨어나는 돌들. 셋째 새김돌은 딱정벌레가 등에 이고 있다. */
export const HUB_GUARDS: readonly SanctumSpawn[] = [
  { key: 'moss-statue', x: 1490, y: 2110, level: 25, id: 'hub-guard-0', awake: true },
  { key: 'moss-statue', x: 1940, y: 2010, level: 25, id: 'hub-guard-1', awake: true },
  { key: 'ward-beetle', x: 1716, y: 1960, level: 26, id: 'hub-guard-2', awake: true },
];
/** 이번 단계에 아직 쓰러뜨리지 못한 이야기 적 (다시 들어와도 남은 수만 나온다) */
export function chapterEightSpawns(state: QuestState, map: MapId): SanctumSpawn[] {
  if (map !== NORTH_SANCTUM || sleepingSanctumStep(state) !== 4) return [];
  return HUB_GUARDS.slice(state[SLEEPING_SANCTUM_QUEST]?.count ?? 0).map(foe => ({ ...foe }));
}
export function chapterEightKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  return map !== NORTH_SANCTUM || storyFoe || chapterEightSpawns(state, map).length === 0;
}

// ---------------------------------------------------------------- 살펴보는 자리

const spot = (id: string, at: Point, markerHeight = 150, radius = 115): Interactable => ({ id: `story-${id}`, x: at.x, y: at.y, radius, markerHeight });
const below = (at: Point, dy: number): Point => ({ x: at.x, y: at.y + dy });
const inSanctum = (step: number, at: Interactable): SpotRow => ({ step, map: NORTH_SANCTUM, at });

/** 퍼즐을 풀어야 닿는 새김돌과 줄 끝의 빈자리: 단계의 자리지만 맵 연출이 때를 보아 내놓는다(MapStage.liveSpots). */
export const EYE_STONE_SPOT = spot('eye-stone', below(EYE_NICHE.stone, 20), 110);
export const LANTERN_STONE_SPOT = spot('lantern-stone', below(LANTERN_NICHE.stone, 20), 110);
export const LAST_LANTERN_SPOT = spot('last-lantern', { x: EMPTY_LANTERN_PLACE.x + 85, y: EMPTY_LANTERN_PLACE.y + 20 }, 110);
/** 네 홈의 자리 이름 (고르기는 world/stages/northSanctum.ts가 연다) */
export const socketSpotId = (index: number): string => `story-door-socket-${index}`;

const SANCTUM_SPOTS: readonly SpotRow[] = [
  inSanctum(0, spot('stair-marks', below(STAIR_MARKS, 45))),
  inSanctum(1, spot('sanctum-mural', below(MURAL, 45), 170, 130)),
  ...SOCKETS.map((at, i) => inSanctum(5, { ...spot('', below(at, 45), 160, 62), id: socketSpotId(i) })),
  inSanctum(6, spot('lantern-hall', { x: SANCTUM_CENTER.x, y: 1500 }, 120, 140)),
];
const WATCH_SPOTS: readonly SpotRow[] = [
  inSanctum(0, spot('sanctum-pillar', below(SANCTUM_CENTER, 60), 260, 140)),
  inSanctum(2, spot('kneeling-warden', below(WARDEN_KNEEL, 60), 240, 140)),
  inSanctum(3, spot('old-knight', { x: ORWEN_SEAT.x - 20, y: ORWEN_SEAT.y + 55 }, 190, 130)),
  inSanctum(4, spot('deep-door', below(DEEP_DOOR, 50), 210, 130)),
];
const LANTERN_SPOTS: readonly SpotRow[] = [
  { step: 2, map: 'village-north', at: spot('well-water', { x: 0, y: 0 }, 130, 120) },
  inSanctum(4, spot('knight-cup', { x: ORWEN_SEAT.x - 20, y: ORWEN_SEAT.y + 55 }, 190, 130)),
  inSanctum(5, spot('warden-hands', below(WARDEN_KNEEL, 60), 240, 140)),
];

/** `well`은 시온의 집 뒤 첫 우물의 자리 (story/chapterSix.ts의 FIRST_WELL) */
export function chapterEightSpots(state: QuestState, map: MapId, well: Point): Interactable[] {
  return [
    ...spotsAt(SANCTUM_SPOTS, sleepingSanctumStep(state), map), ...spotsAt(WATCH_SPOTS, thousandYearsStep(state), map),
    ...spotsAt(LANTERN_SPOTS, oneLanternStep(state), map).map(s => s.id === 'story-well-water' ? { ...s, x: well.x, y: well.y + 25 } : s),
  ];
}

export const CHAPTER_EIGHT_SPOT_LABELS: Record<string, string> = {
  'story-stair-marks': '◆ 벽의 빗금',
  'story-sanctum-mural': '◆ 두 폭의 벽화',
  ...Object.fromEntries(DOOR_SOCKETS.map((socket, i) => [socketSpotId(i), `◆ ${socket.name}`])),
  'story-eye-stone': '◆ 눈 감은 새김돌',
  'story-lantern-stone': '◆ 등불 새김돌',
  'story-lantern-hall': '◆ 가득한 등불',
  'story-last-lantern': '◆ 줄 끝의 빈자리',
  'story-sanctum-pillar': '◆ 성소 가운데의 돌기둥',
  'story-kneeling-warden': '◆ 무릎 꿇은 파수꾼',
  'story-old-knight': '◆ 노기사',
  'story-deep-door': '◆ 닫힌 문',
  'story-well-water': '◆ 첫 우물의 물',
  'story-knight-cup': '◆ 노기사의 잔',
  'story-warden-hands': '◆ 파수꾼의 손',
};

/** 노기사가 눈을 뜨고 다시 감는 줄 (그림을 바꾼다) */
export const ORWEN_WAKES_LINE = 2;
export const ORWEN_SLEEPS_LINE = 17;
const knight = (text: string): DialogueLine => ({ speaker: '노기사', portrait: 'orwen', text });
const orwen = (text: string): DialogueLine => ({ speaker: '오르웬', portrait: 'orwen', text });

export const CHAPTER_EIGHT_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-stair-marks': [
    scene('계단의 벽', '벽에 짧은 금이 빼곡하다. 다섯 개마다 하나씩 가로로 그었다.'),
    hero('(날짜를 센 거야. …끝이 없네.)'),
    scene('계단의 벽', '한참 내려가자 금이 뚝 끊긴다. 그 아래로는 빈 벽뿐이다.'),
    hero('(세는 걸 그만뒀어.)'),
  ],
  'story-sanctum-mural': [
    scene('두 폭의 벽화', '왼쪽 그림. 눈을 뜬 사람 곁에서 석상이 눈을 감고 있다.'),
    scene('두 폭의 벽화', '오른쪽 그림. 사람이 등을 돌렸다. 석상이 눈을 떴다.'),
    hero('보고 있으면 자고, 안 보면 깬다…? 나 지금 등 돌리고 있는데.'),
    hero('(아무것도 없네. 좌우에 방이 하나씩 있어. 서쪽부터 보자.)'),
  ],
  'story-eye-stone': [
    scene('벽감', '쇠창살 안쪽에 주먹만 한 새김돌이 놓여 있다. 눈 하나가 새겨져 있다.'),
    hero('(누가 지켜보고 있으면 쉬고, 아무도 없으면 네가 지켜라. …그런 말이 새겨져 있었던 거구나.)'),
  ],
  'story-lantern-stone': [
    scene('벽감', '두 번째 새김돌. 등불 하나가 새겨져 있다. 손때가 묻어 모서리가 둥글다.'),
    scene('가운데 방 쪽', '돌이 돌바닥을 긁는 소리가 난다. 하나가 아니다.'),
    hero('(깨어났어. 나가자.)'),
  ],
  // 네 홈은 고르기 창으로 다룬다(world/stages/northSanctum.ts). 창을 열 수 없을 때만 이 줄을 보인다.
  ...Object.fromEntries(DOOR_SOCKETS.map((socket, i) => [socketSpotId(i), [scene(socket.name, socket.look)]])),
  'story-lantern-hall': [
    scene('등불의 방', '녹슨 등불이 방을 가득 채웠다. 줄을 맞춰 놓은 것도, 급히 놓고 간 것도 있다.'),
    hero('(석판에 있던 그 등불이야. 마을 사람들이 정말로 두고 갔어.)'),
    scene('등불의 방', '안쪽일수록 새것이다. 가장 안쪽 줄은 몇 개를 채우지 못하고 끝났다. 문 안쪽 바닥에는 무거운 것을 밀어 닫은 자국이 길게 패어 있다.'),
    hero('(안에서 닫은 거야. …아무도 안 오게 된 다음에.)'),
  ],
  'story-sanctum-pillar': [
    scene('성소 가운데의 돌기둥', '둥근 방 한가운데에 돌기둥이 서 있다. 천장에는 닿지 않는다.'),
    hero('(기둥이 왜 혼자 서 있지. …받치는 것도 없는데.)'),
    scene('성소 가운데의 돌기둥', '기둥의 이끼 사이로 두 개의 불빛이 켜진다.'),
    hero('기둥이 아니야…!'),
  ],
  'story-kneeling-warden': [
    scene('무릎 꿇은 파수꾼', '파수꾼이 벽 앞에 무릎을 꿇고 있다. 두 눈의 불빛이 시온을 한 번 보고, 꺼진다.'),
    hero('(진 게 아니야. …비켜 준 거야.)'),
    scene('무릎 꿇은 파수꾼', '가슴에서 주먹만 한 돌이 굴러떨어진다. 아직 따뜻하다.'),
    scene('무릎 꿇은 파수꾼', '돌을 집어 들자, 칼집 속의 칼이 낮게 운다. 돌 쪽으로 가만히 끌린다.'),
    hero('(…붙으려고 하네.)'),
  ],
  'story-old-knight': [
    scene('성소의 벽', '벽에 기대앉은 노기사가 있다. 무릎에는 투구, 허리에는 찌그러진 잔. 망토 위로 먼지가 눈처럼 쌓였다.'),
    hero('…저기요. 살아 계세요?'),
    scene('성소의 벽', '먼지가 흘러내린다. 눈이 아주 천천히 열린다.'),
    knight('…오래… 기다렸군. 우물 곁의… 아이인가.'),
    hero('우물이요? 저희 집 뒤에 있어요. 제가 돌보는데요.'),
    knight('…그런가. 돌보는가. (주름진 입가가 조금 움직인다.) 물은… 아직 맑은가.'),
    hero('네. 맑아요.'),
    knight('…됐다. 그것으로 됐다.'),
    hero('누구세요? 왜 여기 혼자….'),
    orwen('…오르웬. 남은 건… 이름뿐이군.'),
    scene('성소의 벽', '투구가 무릎에서 미끄러진다. 시온이 받아 들자 두 손이 닿는다. 손끝이 따뜻해진다. 리네아의 방에서처럼.'),
    orwen('(손을 거둔다.) …그만. 지금은… 그 힘을 깨우지 마라. 들으려는 자들이 있다.'),
    hero('힘이요? 누가 듣는데요?'),
    orwen('저 문 너머에… 내가 남긴 것이 있다.'),
    orwen('네 손이 빛을 쥐게 될 때… 다시 오너라.'),
    hero('잠깐만요. 아직 하나도….'),
    orwen('그 돌은… 가져가라. 그것도… 지키라고 만든 것이다.'),
    scene('성소의 벽', '눈이 감긴다. 숨소리가 돌 긁는 소리처럼 낮아진다.'),
    hero('…주무세요. 제가 보고 있을게요. 조금만.'),
  ],
  'story-deep-door': [
    scene('닫힌 문', '손잡이도, 글자도, 표식도 없다. 손을 대자 벽보다 차갑다.'),
    hero('(빛을 쥐면, 이라고 했지. …등불 얘기는 아닌 것 같아.)'),
  ],
  'story-well-water': [
    scene('오래된 첫 우물', '두레박을 내려 물을 한 병 길었다. 바닥의 돌까지 훤히 비친다.'),
    hero('(맑아요, 라고 했으니까. 직접 드려야지.)'),
  ],
  'story-last-lantern': [
    scene('등불의 방', '마지막 줄의 빈자리에 리네아의 등불을 놓았다. 묵은 녹 사이에서 혼자 노랗다.'),
    hero('(한 칸 채웠어.)'),
  ],
  'story-knight-cup': [
    scene('성소의 벽', '찌그러진 잔을 헹구고 우물물을 채워 손 닿는 곳에 두었다. 노기사는 깨지 않는다.'),
    hero('저희 집 물이에요. 맑아요.'),
  ],
  'story-warden-hands': [
    scene('무릎 꿇은 파수꾼', '파수꾼의 손이 어제와 다르다. 바람이 드는 쪽을 막듯, 오르웬 앞에 둥글게 놓여 있다.'),
    hero('(…쉬라고 했더니.)'),
  ],
};

/** 가운데 방의 돌들을 다 물리치면 딱정벌레의 등에서 셋째 새김돌이 떨어진다 (world/stages/northSanctum.ts가 보여 준다) */
export const WELL_STONE_LINES: readonly DialogueLine[] = [
  scene('부서진 딱정벌레', '등딱지 사이에서 새김돌 하나가 굴러 나온다. 우물이 새겨져 있다.'),
  hero('눈, 등불, 우물. …북쪽 문에 홈이 있었지.'),
];

// ---------------------------------------------------------------- 평소 말

/** 유적 안쪽을 본 뒤의 평소 말. 달라지지 않는 사람은 undefined (7장의 말이 이어진다). */
export function chapterEightDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const forged = questStep(state, 'second-forging') === Infinity;
  if (npc === 'doran' && forged) {
    return [
      say('doran', '도란', '칼은 어떠냐. 휘두를 때 손이 덜 흔들리지?'),
      hero('네, 훨씬 가볍고 단단해졌어요. 고맙습니다, 아저씨.'),
      say('doran', '도란', '그럼 됐다. 날은 봐 줄 테니 자주 들러라.'),
    ];
  }
  const step = oneLanternStep(state);
  if (step === undefined) return undefined;
  // 0~1은 유적에서 돌아온 날 저녁, 2부터는 물을 길어 다시 올라가는 이튿날.
  const done = step === Infinity, nextDay = step >= 2;
  switch (npc) {
    case 'vernel':
      return [say('vernel', '베르넬', done ? '등불 기름만 채우고 내려갈 거야. …한 시간만 더 있다가.' : '촌장님께 먼저 말씀드려. 나는 모닥불 곁에서 기록 좀 정리하고 내려갈게.')];
    case 'herman':
      return done
        ? [say('herman', '헤르만', '날이 풀리면 이 늙은이도 한번 올라가 봐야겠네. 인사가 너무 늦었으니.')]
        : [say('herman', '헤르만', '그분 곁이 춥지는 않던가.'), hero('돌벽 사이라 서늘했어요. 내일 등불이랑 맑은 물 챙겨서 다시 올라가 보려고요.')];
    case 'linea':
      return [say('linea', '리네아', nextDay ? '감자 할아버지한테 안부 전해 줘.' : '왔구나. 촌장님부터 뵙고 와. 나 안 자고 기다릴게.')];
    case 'serena':
      if (!nextDay) return undefined;
      return step === 2
        ? [say('serena', '세레나', '오늘도 북쪽에 가니? 빵 챙겨 가. 넉넉히 싸 뒀어.'), hero('고마워요, 엄마. 잘 챙겨 갈게요.')]
        : [say('serena', '세레나', '우물가에 한참 서 있더구나. …목마른 사람이라도 만났니?'), hero('네… 아주 오래 기다린 분께 우리 마을 물 좀 떠 드리려고요.')];
    case 'ruan':
      return step < 1 ? undefined : [say('ruan', '루안', '돌로 된 놈이 무릎을 꿇었다고? …허. 나는 평생 그런 상대는 못 만나 봤다.')];
    case 'eila':
      return !nextDay ? undefined : [say('eila', '에일라', '오늘 페른이 온다지. 리네아 짐에 여분 약초까지 꼼꼼히 챙겨 뒀단다.')];
    case 'teon':
      if (!nextDay) return undefined;
      return done
        ? [say('teon', '테온', '페른 아저씨한테 수레 돌려줬어. 흠집 하나 없이 지켰다고 칭찬받았다니까.')]
        : [say('teon', '테온', '북쪽 문은 오늘도 열어 뒀어. …안에 사람이 있었다며? 이제 빗장도 함부로 못 걸겠네.'), hero('응, 우리 마을을 지켜 주던 분이었어. 고마워, 테온.')];
    case 'rosetta':
      return !nextDay ? undefined : [say('rosetta', '로제타', '베르넬이 어젯밤에 안 내려왔어. …설마 거기서 잔 거니? 빵이라도 좀 가져다줘.'), hero('하하, 올라가는 길에 꼭 챙겨다 줄게요, 아주머니.')];
    case 'fern':
      return done ? [say('fern', '페른', '어이, 시온! 이야기는 에일라 씨한테 들었어. 아가씨 태울 자리는 푹신하게 깔아 두지. 그 전에 필요한 거 있으면 골라 봐.')] : undefined;
    default:
      return undefined;
  }
}

