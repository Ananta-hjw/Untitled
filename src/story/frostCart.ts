import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapEnemySpawn, MapId, Point } from '../world/maps.ts';
import type { NpcDef } from '../world/npcs.ts';
import type { OpeningStep } from './opening.ts';
import {
  BLIZZARD_ENTRY, CART_GUARD_MARK, FORD, FORD_ROPE, FROZEN_STREAM, HAGEL_ARENA, ORSA_STUCK_CART, PASS_FIRE,
} from '../world/blizzardPass.ts';
import { FORK_CENTER, FORK_MORNING_AT, FORK_SHELTER } from '../world/whiteSpringFork.ts';

/**
 * 4장 메인 3 「서리 수레」 (docs/story-chapter4.md): 단계, 사람 자리, 살펴보는 자리, 단계 몬스터, 평소 대사, 다시 일어날 자리.
 * 퀘스트 정의는 story/quests.ts의 'frost-cart'. 사람(브람·피오·한나·오르사·토마)의 정의는 story/chapterFour.ts에 있고,
 * 이 모듈은 어디에 서는지(id와 자리)만 정한다: chapterFour.ts가 이 모듈을 불러 사람과 몬스터, 대사를 합친다
 * (이 모듈은 chapterFour.ts를 부르지 않는다. 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 * 눈사태 길은 encounters/AvalancheRoad.ts와 story/avalancheRoad.ts, 하겔의 시험은 encounters/HagelTrial.ts와 combat/hagelTrial.ts.
 *
 * Phaser를 쓰지 않아 tools/frost-cart.test.mjs가 직접 불러 검사한다.
 */

export const FROST_CART_QUEST = 'frost-cart' as const;

/**
 * 「서리 수레」의 단계:
 *  0 역참의 브람 (눈보라 고개의 아침으로) · 1 눈사태 길 (수레를 바위 그늘로 세 번) · 2 여울 앞의 토마
 *  3 얼어붙은 여울 (브람이 밧줄을 건다) · 4 여울 얼음 위의 눈더미 두더지 셋 · 5 여울 건너편의 브람 (알리지 않은 길)
 *  6 처진 오르사의 수레 (눈보라가 짙어진다) · 7 하겔의 시험 (중간 보상) · 8 달려온 브람 (고개 마루의 밤으로)
 *  9 모닥불의 브람 (방패 문양, 갈림길의 아침으로) · 10 피오 · 11 한나 · 12 오르사 · 13 브람
 */
export function frostCartStep(state: QuestState): number | undefined {
  const progress = state[FROST_CART_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

const atLeast = (state: QuestState, step: number) => (frostCartStep(state) ?? -1) >= step;
const stepIs = (state: QuestState, from: number, to = from) => {
  const step = frostCartStep(state);
  return step !== undefined && step >= from && step <= to;
};

/** 행렬이 눈보라 고개로 떠났는지 (브람과 첫 대화를 마친 뒤): 역참의 행렬은 비고, 역참 동쪽 길이 열린다 */
export function columnLeftStation(state: QuestState): boolean {
  return atLeast(state, 1);
}
/** 눈사태 길에서 수레를 이끄는 차례인지 (encounters/AvalancheRoad.ts) */
export function avalancheActive(state: QuestState, map: MapId): boolean {
  return map === 'blizzard-pass' && stepIs(state, 1);
}
/** 브람이 여울에 밧줄을 걸었는지: 얇은 얼음이 막던 여울을 건널 수 있다 (살펴본 뒤, 단계 4부터) */
export function fordRoped(state: QuestState): boolean {
  return atLeast(state, 4);
}
/** 여울을 아직 얇은 얼음이 막고 있는지: 「서리 수레」를 받기 전부터 밧줄을 걸기 전까지 (마친 뒤로는 열려 있다) */
export function fordBlocked(state: QuestState): boolean {
  return !fordRoped(state);
}
/** 하겔의 시험을 하는 차례인지 (encounters/HagelTrial.ts) */
export function hagelTrialActive(state: QuestState, map: MapId): boolean {
  return map === 'blizzard-pass' && stepIs(state, 7);
}
/** 눈보라가 짙게 덮었는지: 오르사의 수레를 민 뒤부터 하겔이 물러날 때까지 (단계 7) */
export function blizzardThick(state: QuestState): boolean {
  return stepIs(state, 7);
}
/** 서리 수레가 결계 안에 서 있는지 (하겔의 시험 동안) */
export function frostCartStands(state: QuestState): boolean {
  return stepIs(state, 7);
}
/** 고개 마루의 밤 (하겔이 물러간 그날 밤): 고개에 밤 그늘이 진다 */
export function passNight(state: QuestState): boolean {
  return stepIs(state, 9);
}
/** 고개 마루 모닥불이 타는지 (그날 밤과, 그 뒤 고개를 다시 지날 때의 꺼진 자리는 그리지 않는다) */
export function passFireLit(state: QuestState): boolean {
  return stepIs(state, 9);
}
/** 눈보라 고개 동쪽 끝으로 하얀 샘 갈림길에 갈 수 있는지: 갈림길의 아침에 닿은 뒤 */
export function forkOpen(state: QuestState): boolean {
  return atLeast(state, 10);
}
/** 행렬이 갈림길에 서 있는지 (작별 인사를 하는 동안) */
export function columnAtFork(state: QuestState): boolean {
  return stepIs(state, 10, 13);
}
/** 「서리 수레」를 마쳤는지 (4장 끝) */
export function frostCartDone(state: QuestState): boolean {
  return state[FROST_CART_QUEST]?.status === 'done';
}
/** 갈림길 쉼터에서 쉬어 갈 수 있는지: 행렬과 헤어진 뒤 */
export function forkRestOpen(state: QuestState): boolean {
  return frostCartDone(state);
}
/**
 * 브람이 손님 동료로 함께 걷는지 (entities/companion.ts COMPANIONS.bram): 눈사태 길부터 여울의 두더지를 쫓을 때까지(단계 1~4).
 * 여울을 건넌 뒤(단계 5)부터는 서 있는 사람이고, 하겔의 시험(단계 7)에는 없다.
 */
export function bramWalksAlong(state: QuestState, map: MapId): boolean {
  return map === 'blizzard-pass' && stepIs(state, 1, 4);
}

// ---------------------------------------------------------------- 사람 자리

/** 이 퀘스트에 서는 사람 (정의는 story/chapterFour.ts) */
export type FrostCartPerson = 'bram' | 'pio' | 'hanna' | 'orsa' | 'toma';
export interface FrostCartPlace {
  readonly id: FrostCartPerson;
  readonly at: Point;
  readonly facing: NonNullable<NpcDef['facing']>;
}

const place = (id: FrostCartPerson, at: Point, facing: FrostCartPlace['facing']): FrostCartPlace => ({ id, at: { x: at.x, y: at.y }, facing });

/** 여울 서쪽 기슭에서 기다리는 행렬 (단계 2~4) */
const FORD_WEST: readonly FrostCartPlace[] = [
  place('toma', { x: 1640, y: 1460 }, 'right'),
  place('orsa', { x: 1420, y: 1400 }, 'right'),
  place('hanna', { x: 1500, y: 1650 }, 'up-right'),
  place('pio', { x: 1700, y: 1700 }, 'up-right'),
];
/** 여울을 건넌 행렬 (단계 5): 고개 마루 쪽 비탈 아래, 브람은 여울 동쪽 기슭에 선다 */
const FORD_EAST: readonly FrostCartPlace[] = [
  place('bram', { x: 2330, y: 1150 }, 'left'),
  place('hanna', { x: 2470, y: 760 }, 'down'),
  place('pio', { x: 2600, y: 820 }, 'down-left'),
  place('toma', { x: 2720, y: 720 }, 'down-left'),
  place('orsa', { x: ORSA_STUCK_CART.x + 140, y: ORSA_STUCK_CART.y + 40 }, 'left'),
];
/** 하겔이 물러간 뒤 달려온 브람 (단계 8): 수레가 있던 자리 앞 */
export const BRAM_AFTER_TRIAL: Point = { x: CART_GUARD_MARK.x - 260, y: CART_GUARD_MARK.y + 90 };
/** 고개 마루 모닥불 곁의 브람 (단계 9) */
export const BRAM_AT_FIRE: Point = { x: PASS_FIRE.x + 170, y: PASS_FIRE.y + 50 };
/** 브람과 이야기를 마치고 넘어간 그날 밤, 모닥불 곁에 앉은 시온의 자리 */
export const PASS_NIGHT_AT: Point = { x: PASS_FIRE.x - 170, y: PASS_FIRE.y + 70 };
/** 갈림길에서 작별하는 사람들 (단계 10~13): 북동쪽 길 어귀 */
const AT_FORK: readonly FrostCartPlace[] = [
  place('bram', { x: FORK_CENTER.x + 150, y: FORK_CENTER.y + 90 }, 'left'),
  place('pio', { x: 1900, y: 1000 }, 'left'),
  place('hanna', { x: 2120, y: 920 }, 'left'),
  place('orsa', { x: 2330, y: 1060 }, 'left'),
  place('toma', { x: 2620, y: 780 }, 'left'),
];

/** 지금 단계에 이 맵에 서는 사람들. 이 퀘스트가 정하지 않는 맵이면 undefined (재너미 역참은 chapterFour.ts가 정한다) */
export function frostCartPlaces(state: QuestState, map: MapId): FrostCartPlace[] | undefined {
  if (map !== 'blizzard-pass' && map !== 'white-spring-fork') return undefined;
  const step = frostCartStep(state);
  if (step === undefined || step === Infinity) return [];
  if (map === 'white-spring-fork') return columnAtFork(state) ? [...AT_FORK] : [];
  if (step >= 2 && step <= 4) return [...FORD_WEST];
  if (step === 5) return [...FORD_EAST];
  if (step === 6) return [place('orsa', { x: ORSA_STUCK_CART.x + 140, y: ORSA_STUCK_CART.y + 40 }, 'left')];
  if (step === 8) return [place('bram', BRAM_AFTER_TRIAL, 'right')];
  if (step === 9) return [place('bram', BRAM_AT_FIRE, 'left')];
  return [];
}

/** 처진 오르사의 수레가 여울 동쪽 기슭에 서 있는지 (단계 5~6) */
export function orsaCartStuck(state: QuestState): boolean {
  return stepIs(state, 5, 6);
}
/** 여울 서쪽 기슭에서 기다리는 행렬의 수레가 서 있는지 (단계 2~4) */
export function columnAtFord(state: QuestState): boolean {
  return stepIs(state, 2, 4);
}

// ---------------------------------------------------------------- 단계 몬스터

/** 여울 얼음 위의 눈더미 두더지 셋 (단계 4): 얼음 밑을 파먹던 놈들 */
export const FORD_MOLES: readonly Point[] = [
  { x: FROZEN_STREAM.left + 40, y: FORD.top + 70 },
  { x: FROZEN_STREAM.right - 40, y: FORD.bottom - 60 },
  { x: FROZEN_STREAM.right + 120, y: (FORD.top + FORD.bottom) / 2 },
];
export const FORD_MOLE_LEVEL = 21;

export type FrostCartSpawn = MapEnemySpawn & { level: number; id: string };

export function frostCartSpawns(state: QuestState, map: MapId): FrostCartSpawn[] {
  if (map !== 'blizzard-pass' || frostCartStep(state) !== 4) return [];
  return FORD_MOLES.map((p, i) => ({ key: 'snow-mole', ...p, level: FORD_MOLE_LEVEL, id: `ford-mole-${i}` }));
}

/** 여울의 두더지(단계 4)는 단계 몬스터만 센다 */
export function frostCartKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean): boolean {
  if (storyFoe || map !== 'blizzard-pass' || kind !== 'snow-mole') return true;
  return frostCartStep(state) !== 4;
}

export function frostCartSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  return map === 'blizzard-pass' ? [{ key: 'snow-mole', ...FORD_MOLES[0]! }] : [];
}

// ---------------------------------------------------------------- 살펴보는 자리

const SPOTS: ReadonlyArray<{ step: number; map: MapId; at: Interactable }> = [
  { step: 3, map: 'blizzard-pass', at: { id: 'story-frozen-ford', ...FORD_ROPE, radius: 120, markerHeight: 120 } },
];

export const FROST_CART_SPOT_LABELS: Record<string, string> = {
  'story-frozen-ford': '◆ 얼어붙은 여울',
};

export function frostCartSpots(state: QuestState, map: MapId): Interactable[] {
  const progress = state[FROST_CART_QUEST];
  if (progress?.status !== 'active') return [];
  return SPOTS.filter(s => s.map === map && s.step === (progress.step ?? 0)).map(s => ({ ...s.at }));
}

/** 갈림길 쉼터의 쉬기 자리 (메인 3을 마친 뒤, restPoints.ts의 REST_SPOTS가 쉬어 갈 곳을 고른다) */
export const FORK_REST_SPOT: Interactable = { id: 'rest-fork', x: FORK_SHELTER.x + 90, y: FORK_SHELTER.y + 40, radius: 100, markerHeight: 120 };

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const bram = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });
const pio = (text: string): DialogueLine => ({ speaker: '피오', portrait: 'pio', text });
const hanna = (text: string): DialogueLine => ({ speaker: '한나', portrait: 'hanna', text });
const orsa = (text: string): DialogueLine => ({ speaker: '오르사', portrait: 'orsa', text });
const toma = (text: string): DialogueLine => ({ speaker: '토마', portrait: 'toma', text });
const hagel = (text: string): DialogueLine => ({ speaker: '하겔', portrait: 'hagel', text });

export const FROST_CART_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-frozen-ford': [
    scene('얼어붙은 여울', '개울 한가운데 얕은 여울이 얇은 얼음에 덮여 있다. 얼음 밑으로 물살이 검게 흐른다.'),
    bram('밧줄 잡아라. 이쪽 소나무에 감는다.'),
    scene('얼어붙은 여울', '브람이 굵은 밧줄을 기슭의 소나무에 감고, 반대쪽 끝을 들고 얼음 위로 미끄러지듯 건너간다.'),
    scene('얼어붙은 여울', '그때 얼음 밑에서 무언가 긁는 소리가 났다. 얼음이 군데군데 부풀어 오른다.'),
    bram('두더지다. 얼음 밑을 파먹고 있었군. 수레가 올라서기 전에 쫓아내라!'),
  ],
};

// ---------------------------------------------------------------- 평소 대사

/** 퀘스트와 상관없이 말을 걸었을 때 (이 퀘스트가 맡는 동안만). 아니면 undefined */
export function frostCartDialogue(npc: FrostCartPerson, state: QuestState): DialogueLine[] | undefined {
  const step = frostCartStep(state);
  if (step === undefined || step < 1 || step === Infinity) return undefined;
  switch (npc) {
    case 'bram':
      if (step === 5) return [bram('행렬이 다 건너면 마루까지 간다. 뒤를 부탁한다.')];
      if (step === 8) return [bram('오르사는 무사하다. 마루에서 불 피워 놓을 테니 와라.')];
      if (step === 9) return [bram('…불이나 쬐어라.')];
      return [bram(step >= 10 ? '인사는 짧게 해라. 길게 하면 발이 안 떨어진다.' : '앞은 내가 본다.')];
    case 'pio':
      if (step >= 10) return [pio('형, 하얀 샘은 물이 하얗대? 우유처럼?')];
      if (step === 4) return [pio('얼음에서 튀어나왔어! 형, 조심해!')];
      return [pio(step <= 3 ? '얼음 밑에서 뭐가 긁는 소리 나! 형도 들었어?' : '눈이 너무 와… 엄마 손 놓으면 안 된대.')];
    case 'hanna':
      if (step >= 10) return [hanna('북동쪽 큰 도시에 가면 자리 잡을 수 있겠죠. …그래야죠.')];
      return [hanna('피오, 엄마 곁에 있어. 얼음 근처엔 가지 말고.')];
    case 'orsa':
      if (step >= 10) return [orsa('명부를 다시 셌다오. 한 명도 줄지 않았소.')];
      if (step === 5 || step === 6) return [orsa('바퀴가 눈 구덩이에 빠졌소. …명부를 쥔 수레가 맨 뒤라니.')];
      return [orsa('얼음이 우는구먼. …이 나이에 얼음 위를 걷게 될 줄이야.')];
    case 'toma':
      if (step >= 10) return [toma('바퀴 하나 안 빠지고 여기까지 왔소. 다 젊은이 덕이오.')];
      if (step >= 5) return [toma('얼음은 무사히 건넜소. 이제 마루까지만 버티면 되겠군.')];
      if (step === 4) return [toma('줄이 걸렸소! 놈들만 막아 주면 수레부터 끌고 건너겠소.')];
      return [toma('밧줄 걸리면 우리 수레부터 건너겠소. 무거운 게 먼저 가야 얼음이 버티는지 알지.')];
    default: return undefined;
  }
}

// ---------------------------------------------------------------- 다시 일어날 자리

/**
 * 「서리 수레」를 하는 동안 눈보라 고개에서 쓰러지면 다시 일어날 자리 (story/restPoints.ts STORY_RESTARTS).
 * 눈사태 길(단계 1~2)은 고개 어귀, 여울(3~5)은 여울 서쪽 기슭, 하겔의 시험까지(6~8)는 여울 동쪽 기슭, 그날 밤은 모닥불 곁.
 */
export function frostCartRestart(state: QuestState): { name: string; at: Point } | undefined {
  const step = frostCartStep(state);
  if (step === undefined || step < 1 || step > 9) return undefined;
  if (step <= 2) return { name: '눈보라 고개 어귀', at: { x: BLIZZARD_ENTRY.x + 80, y: BLIZZARD_ENTRY.y } };
  if (step <= 5) return { name: '얼어붙은 여울 서쪽 기슭', at: { x: FORD_ROPE.x - 200, y: FORD_ROPE.y - 40 } };
  if (step <= 8) return { name: '여울 동쪽 기슭', at: { x: FROZEN_STREAM.right + 70, y: HAGEL_ARENA.y - 100 } };
  return { name: '고개 마루 모닥불', at: { ...PASS_NIGHT_AT } };
}

/** 행렬과 함께 눈보라 고개에 들어선 아침의 자리 (단계 0 → 1) */
export const BLIZZARD_MORNING_AT: Point = { x: BLIZZARD_ENTRY.x + 140, y: BLIZZARD_ENTRY.y - 20 };
/** 오르사의 수레를 밀다 눈보라에 갇힌 자리 (단계 6 → 7): 하겔의 결계 서쪽 밖 */
export const BLIZZARD_LOST_AT: Point = { x: FROZEN_STREAM.right + 60, y: HAGEL_ARENA.y - 130 };
export { FORK_MORNING_AT };

// ---------------------------------------------------------------- 하겔의 시험 끝

/**
 * 시온이 수레 앞을 몸으로 막아선 뒤의 짧은 연출 (encounters/HagelTrial.ts가 playScript로 튼다).
 * 방패가 코앞에서 멈추고 수레는 이미 서리로 흩어졌다(연출 전에 그린다). 브람은 눈보라 너머에서 달려오며 말하고,
 * 연출이 끝나면 단계 8에서 수레가 있던 자리 앞에 선다.
 */
export function hagelGuardSteps(): OpeningStep[] {
  return [
    { type: 'caption', text: '방패가 코앞에서 멈췄다', ms: 1400 },
    { type: 'wait', ms: 650 },
    { type: 'say', lines: [
      scene('눈보라 고개', '거대한 방패가 시온의 코앞에서 멈췄다. 등 뒤에서 수레가 서리가 되어 흩어진다.'),
      scene('눈보라 고개', '수레 안에는 아무도 없었다. 오르사도, 명부도, 짐도. 얼음과 흙으로 빚은 껍데기뿐이었다.'),
      hero('…처음부터, 진짜 수레가 아니었어.'),
      bram('그만해, 하겔.'),
      scene('눈보라 고개', '눈보라 너머에서 브람이 달려온다. 거인이 방패를 거두고 천천히 몸을 돌린다.'),
      hagel('오늘은 여기까지.'),
      hagel('…바르덴의 계승자여, 좋은 뒤를 두었군.'),
      scene('눈보라 고개', '눈발이 한 번 크게 일었다가 가라앉았을 때, 거인은 거기 없었다.'),
    ] },
  ];
}
