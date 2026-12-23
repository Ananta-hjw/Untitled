import type { MapId, Point } from '../world/maps.ts';
import type { NamedNpcId, NpcDef, NpcId } from '../world/npcs.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { InspectSpot, QuestId, QuestState } from './quests.ts';

/**
 * 1장 「축제 전야」의 놀이 셋 (docs/story-chapter1.md 축제 놀이): 도란의 호박 베기, 메리나의 방울 맞히기, 시아의 반딧불이 잡기.
 * 반딧불이 잡기만 메인 단계이고 나머지는 하고 싶은 만큼 한다. 져도 이야기는 이어진다.
 *
 * 이 파일은 누가 어디에 서는지, 등급과 상금, 최고 기록 저장, 대사를 정한다(Phaser 없음, tools/festival-games.test.mjs).
 * 놀이마다의 규칙은 story/pumpkinSlash.ts·bellToss.ts·fireflyCatch.ts, 그림은 world/festivalGames/에 있다.
 */
export const FESTIVAL_EVE_QUEST: QuestId = 'festival-eve';
/** 반딧불이 잡기를 마치면 적는 살펴보기 이름 (메인 단계 1) */
export const FIREFLY_SPOT: InspectSpot = 'festival-fireflies';

export type FestivalGameId = 'pumpkin' | 'bells' | 'fireflies';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold';
export const MEDALS: readonly Medal[] = ['none', 'bronze', 'silver', 'gold'];
export const MEDAL_NAME: Readonly<Record<Medal, string>> = { none: '참가', bronze: '동', silver: '은', gold: '금' };
/** 그 등급을 처음 받았을 때까지의 상금 합계. 등급을 올리면 모자란 만큼만 더 준다. */
export const MEDAL_GOLD: Readonly<Record<Medal, number>> = { none: 0, bronze: 10, silver: 20, gold: 30 };

/** 축제 전야의 단계 (받지 않았거나 마쳤으면 undefined): 0 시아와 이야기 · 1 반딧불이 잡기 · 2 로제타에게 말하기 */
export function festivalEveStep(state: QuestState): number | undefined {
  const progress = state[FESTIVAL_EVE_QUEST];
  return progress && progress.status !== 'done' ? progress.step ?? 0 : undefined;
}

/** 광장에서 놀이가 열려 있는 동안 */
export function festivalGamesOpen(state: QuestState): boolean {
  return festivalEveStep(state) !== undefined;
}

/** 시아와 놀아 주었고, 로제타에게 말하면 잔치가 시작된다. */
export function feastReady(state: QuestState): boolean {
  return festivalEveStep(state) === 2;
}

// ---------------------------------------------------------------- 놀이

export interface FestivalGameDef {
  readonly id: FestivalGameId;
  /** 놀이를 여는 사람 */
  readonly host: Extract<NamedNpcId, 'doran' | 'merina' | 'sia'>;
  readonly title: string;
  /** 놀이의 단위 (점 · 마리) */
  readonly unit: string;
  readonly rules: string;
  /** 동·은·금에 필요한 점수 */
  readonly grades: readonly [number, number, number];
  /** 처음 할 때만 하는 말 */
  readonly intro: readonly DialogueLine[];
  readonly results: Readonly<Record<Medal, readonly DialogueLine[]>>;
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const doran = (text: string): DialogueLine => ({ speaker: '도란', portrait: 'doran', text });
const merina = (text: string): DialogueLine => ({ speaker: '메리나', portrait: 'merina', text });
const sia = (text: string): DialogueLine => ({ speaker: '시아', portrait: 'sia', text });

export const FESTIVAL_GAMES: Readonly<Record<FestivalGameId, FestivalGameDef>> = {
  pumpkin: {
    id: 'pumpkin', host: 'doran', title: '호박 베기', unit: '점', grades: [16, 28, 40],
    rules: '날아온 호박이 고리에 딱 맞을 때 화면을 누르세요(키보드 J).\n딱 맞음 3점 · 어긋남 1점 · 냄비 −2점. 45초, 호박 열여섯 개.',
    intro: [
      hero('그거 그냥 칼로 썰면 안 돼요?'),
      doran('축제에 재미없는 소리 마라. 아, 냄비는 베지 말고.'),
      hero('…냄비를 왜 던져요?'),
      doran('손에 잡히면 날아가는 거지! 하하!'),
    ],
    results: {
      none: [doran('호박이 웃겠다. 숨 고르고 다시 와라.')],
      bronze: [doran('절반은 네가 벴고, 절반은 땅이 깼군. 나쁘지 않다.')],
      silver: [doran('호오, 손목이 제법이야. 오늘 국은 네 덕에 빨리 끓겠다.')],
      gold: [doran('허, 돌덩이를 두부처럼 써네. 검 버리고 부엌으로 가도 되겠다.')],
    },
  },
  bells: {
    id: 'bells', host: 'merina', title: '방울 맞히기', unit: '점', grades: [6, 11, 16],
    rules: '과녁이 방울에 겹칠 때 화면을 누르면 콩주머니를 던집니다(키보드 J).\n큰 방울 1 · 작은 방울 2 · 금방울 3 · 등불 −1점. 콩주머니 열 개.',
    intro: [
      merina('콩주머니 열 개. 방울만 맞혀. 등불 맞히면 리네아한테 네가 직접 말하고.'),
      hero('그게 제일 무서운데요.'),
    ],
    results: {
      none: [merina('방울이 아니라 바람을 맞혔네. 콩주머니는 얼마든지 있어.')],
      bronze: [merina('오, 소리는 났다! 한 번 더 할래?')],
      silver: [merina('제법인데? 옆집 꼬마들이 보면 분해하겠다.')],
      gold: [merina('잠깐, 너 작년에 몰래 연습했지? …했네.')],
    },
  },
  fireflies: {
    id: 'fireflies', host: 'sia', title: '반딧불이 잡기', unit: '마리', grades: [10, 18, 26],
    rules: '걸어서(조이스틱·방향 키) 빛나는 반딧불이에 다가가면 손에 담습니다.\n어두울 때는 못 잡아요. 60초 동안 시아보다 많이! 져도 괜찮습니다.',
    intro: [],
    results: { none: [], bronze: [], silver: [], gold: [] },
  },
};

export function medalFor(id: FestivalGameId, score: number): Medal {
  return MEDALS[FESTIVAL_GAMES[id].grades.filter(need => score >= need).length]!;
}

/** 놀이가 끝난 뒤의 대사. 반딧불이는 시아보다 많이 잡았는지로 갈린다. */
export function resultLines(id: FestivalGameId, medal: Medal, won: boolean): readonly DialogueLine[] {
  if (id !== 'fireflies') return FESTIVAL_GAMES[id].results[medal];
  return won
    ? [sia('말도 안 돼… 한 판 더! 아니, 내일 해! 내일 꼭 다시 해!')]
    : [sia('이겼다! 내일 설거지는 오빠야. 약속했다?')];
}

/**
 * 반딧불이를 처음 놓아주는 장면. 줄 번호에 맞춰 놀이 화면이 반딧불이를 날려 보내고(release), 풀숲에 숨긴다(hide).
 * 반딧불이는 꺼지거나 사라지지 않고 풀 사이에서 희미하게 숨을 쉰다(사라지는 빛은 소멸의 권속 몫으로 남겨 둔다).
 */
export const RELEASE_LINES: readonly DialogueLine[] = [
  sia('이제 놓아주자. 하나, 둘… 우와.'),
  hero('저러다 별까지 가겠다.'),
  sia('어? 왜 다 숨지?'),
  hero('추운가 보지. 이리 와, 감기 걸려.'),
  sia('응. 오빠, 손 줘 봐. 축제 리본! 내가 묶었으니까 안 풀려.'),
];
export const RELEASE_CUES: Readonly<Record<number, 'release' | 'hide'>> = { 0: 'release', 2: 'hide' };

// ---------------------------------------------------------------- 자리

interface HostPlace { readonly at: Point; readonly facing: NpcDef['facing']; /** 놀이를 하는 동안 시온이 서는 자리 */ readonly hero: Point; readonly camera: Point }
/** 방울을 건 줄의 두 장대 (메리나의 놀이) */
export const BELL_POLES: readonly [Point, Point] = [{ x: 1880, y: 1120 }, { x: 2240, y: 1120 }];
/** 반딧불이가 모인 풀밭 (북쪽 길에서 내려오면 바로 왼쪽) */
export const FIREFLY_AREA = { x: 1480, y: 640, rx: 400, ry: 205 } as const;

export const FESTIVAL_PLACES: Readonly<Record<FestivalGameId, HostPlace>> = {
  pumpkin: { at: { x: 1250, y: 1600 }, facing: 'right', hero: { x: 1690, y: 1650 }, camera: { x: 1470, y: 1570 } },
  bells: { at: { x: 2320, y: 1190 }, facing: 'left', hero: { x: 2060, y: 1330 }, camera: { x: 2060, y: 1090 } },
  fireflies: { at: { x: 1560, y: 700 }, facing: 'down', hero: { x: 1420, y: 700 }, camera: { x: FIREFLY_AREA.x, y: FIREFLY_AREA.y - 20 } },
};

export function festivalHostGame(id: NpcId): FestivalGameDef | undefined {
  return Object.values(FESTIVAL_GAMES).find(g => g.host === id);
}

/** 호박 더미 (도란 곁). 발자국은 PUMPKIN_PILE_FOOTPRINT */
export const PUMPKIN_PILE: readonly (Point & { readonly size: number })[] = [{ x: 1136, y: 1556, size: 58 }, { x: 1184, y: 1566, size: 64 }, { x: 1156, y: 1588, size: 70 }];
export const PUMPKIN_PILE_FOOTPRINT = { x: 1160, y: 1574, rx: 56, ry: 22 } as const;
/** 전야가 되는 순간 광장에 있으면 저마다 가게와 북쪽 길에서 걸어 나온다 (첫 자리에서 시작해 놀이 자리로). */
export const FESTIVAL_WALK_IN: Readonly<Record<FestivalGameDef['host'], readonly Point[]>> = {
  doran: [{ x: 640, y: 2100 }, { x: 1100, y: 2080 }, { x: 1090, y: 1740 }, { x: 1250, y: 1690 }],
  merina: [{ x: 2392, y: 1090 }],
  sia: [{ x: 1534, y: 430 }],
};

/** 놀이를 여는 사람이 광장에 선 모습. everyone은 마을 사람 전체. */
export function festivalHosts(everyone: readonly NpcDef[]): NpcDef[] {
  return Object.values(FESTIVAL_GAMES).map(({ id, host }) => {
    const { inside: _inside, talkOffset: _y, talkOffsetX: _x, ...def } = everyone.find(n => n.id === host)!;
    return { ...def, area: 'village', ...FESTIVAL_PLACES[id].at, facing: FESTIVAL_PLACES[id].facing, wander: undefined, storyAction: undefined };
  });
}

/** 축제 전야 동안 도란·메리나·시아를 가게와 집에서 광장으로 옮긴다. */
export function placeFestivalHosts(people: NpcDef[], everyone: readonly NpcDef[], state: QuestState, map: MapId | undefined): NpcDef[] {
  if (!festivalGamesOpen(state)) return people;
  const others = people.filter(n => !festivalHostGame(n.id));
  return map === undefined || map === 'village' ? [...others, ...festivalHosts(everyone)] : others;
}

/** 축제 전야 동안 놀이를 여는 사람의 평소 대사 (이어서 놀이를 할지 묻는다) */
export function festivalInvite(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  if (!festivalGamesOpen(state)) return undefined;
  if (npc === 'doran') return [doran('왔냐! 올해 호박은 돌덩이 같다. 내가 던질 테니 네가 베어 봐라.')];
  if (npc === 'merina') return [merina('방울 맞히기 하고 가! 약초가 필요하면 그것도 꺼내 줄게.')];
  if (npc === 'sia') {
    return [sia(feastReady(state) ? '오빠, 한 판 더 할까? 내일 설거지 걸고!' : '오빠, 빨리! 반딧불이 다 날아가겠어!')];
  }
  return undefined;
}

// ---------------------------------------------------------------- 최고 기록

export const FESTIVAL_GAMES_SAVE_KEY = 'untitled-rpg.festival-games';
/** 놀이마다의 최고 점수. 한 번도 하지 않은 놀이는 없다. */
export type FestivalRecords = Partial<Record<FestivalGameId, number>>;

export function parseFestivalRecords(raw: string | null): FestivalRecords {
  try {
    const best = (JSON.parse(raw ?? 'null') as { best?: Record<string, unknown> } | null)?.best ?? {};
    return Object.fromEntries(Object.keys(FESTIVAL_GAMES)
      .filter(id => Number.isInteger(best[id]) && (best[id] as number) >= 0).map(id => [id, best[id]]));
  } catch {
    return {};
  }
}

export function serializeFestivalRecords(best: FestivalRecords): string {
  return JSON.stringify({ version: 1, best });
}

/** 한 판의 결과를 기록에 더한다. gold는 이번에 새로 오른 등급의 상금이다. */
export function recordFestivalGame(best: FestivalRecords, id: FestivalGameId, score: number): { best: FestivalRecords; medal: Medal; gold: number; isBest: boolean } {
  const kept = Math.max(0, score), before = best[id];
  const medal = medalFor(id, kept);
  const owed = MEDAL_GOLD[medal] - (before === undefined ? 0 : MEDAL_GOLD[medalFor(id, before)]);
  return { best: { ...best, [id]: Math.max(before ?? 0, kept) }, medal, gold: Math.max(0, owed), isBest: before === undefined || kept > before };
}

/** 놀이 안내 창 아래의 등급과 최고 기록 */
export function gradeText(id: FestivalGameId, best: number | undefined): string {
  const { grades, unit } = FESTIVAL_GAMES[id];
  const need = `동 ${grades[0]} · 은 ${grades[1]} · 금 ${grades[2]}${unit}`;
  return best === undefined ? need : `${need} | 최고 ${best}${unit} (${MEDAL_NAME[medalFor(id, best)]})`;
}
