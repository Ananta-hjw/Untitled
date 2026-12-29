import type { EnemyKey } from '../combat/monsterTypes.ts';
import { mapPoint } from '../world/mapScale.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { hero, inRoom, movesAt, questStep, say, scene, spotsAt, type RowenMove, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { QuestState } from './quests.ts';

/**
 * 6장 메인 4 「불 켜진 밤」 (docs/story-part2.md 제6장): 베르넬이 치운 돌무더기에 살던 짐승들이 마을로 내려온다.
 * 횃불 셋을 켜 두고 하룻밤을 버틴다. 1장에서 무너졌던 마을이 이번에는 스스로 버텨 낸다.
 * 단계: 0 테온 · 1 베르넬 · 2 루안과 병사들 · 3 세 번째 베기 · 4~6 횃불 셋 · 7 테온(밤으로) · 8 첫 무리 · 9 꺼진 횃불 · 10 둘째 무리 · 11 테온(아침으로) · 12 베르넬
 * 퀘스트 정의는 quests.ts, 횃불 그림과 안내는 world/stages/litNight.ts에 있다.
 */
export const LIT_NIGHT_QUEST = 'lit-night' as const;

export const litNightStep = (state: QuestState): number | undefined => questStep(state, LIT_NIGHT_QUEST);

const between = (state: QuestState, from: number, to: number): boolean => {
  const step = litNightStep(state);
  return step !== undefined && step >= from && step <= to;
};

/** 횃불을 켜고 버티는 밤 */
export const litNight = (state: QuestState): boolean => between(state, 8, 11);
/** 테온이 시온 곁에서 함께 싸운다 (손님 동료) */
export const teonFightsAlong = (state: QuestState, map: MapId): boolean => map === 'village-north' && between(state, 8, 10);

// ---------------------------------------------------------------- 자리

/** 횃불 셋: 우물가, 참나무 곁, 치유소 옆 */
export const TORCHES: readonly Point[] = [{ x: 1210, y: 655 }, { x: 1960, y: 660 }, { x: 2985, y: 745 }];
/** 밤바람에 꺼지는 횃불(참나무 곁). 릭이 지킨다. */
const BLOWN_TORCH = 1;
/** 촌장 집과 치유소 사이, 발톱 자국을 처음 보여 주는 자리. */
export const NORTH_WALL_TRACE_X = 1828;
const TEON_NORTH: Point = { x: 1790, y: 860 };
const RICK_BY_TORCH: Point = { x: TORCHES[BLOWN_TORCH]!.x - 82, y: TORCHES[BLOWN_TORCH]!.y + 46 };
const RICK_AT_TRAINING: Point = mapPoint({ x: 880, y: 940 });
/** 이튿날 아침 북쪽 담장 앞의 베르넬 */
const VERNEL_NORTH: Point = { x: 2680, y: 860 };
/** 화면이 밝아질 때 시온이 서는 자리: 밤이 되었을 때와 이튿날 아침 */
export const NIGHT_START: Point = { x: 1690, y: 930 };
export const MORNING_AFTER: Point = mapPoint({ x: 415, y: 660 });
/** 밤에 쓰러지면 다시 일어나는 자리 (촌장의 집 앞길) */
const NIGHT_RESTART: Point = { x: 1420, y: 990 };

export const litNightRestart = (state: QuestState): Point | undefined => litNight(state) ? { ...NIGHT_RESTART } : undefined;

/** 이 횃불에 불이 붙어 있는지 */
export function torchLit(state: QuestState, index: number): boolean {
  const step = litNightStep(state) ?? 0;
  if (step === Infinity) return false;
  return step > 4 + index && !(step === 9 && index === BLOWN_TORCH);
}
/** 횃불대가 서 있는지 (루안과 이야기한 뒤부터 일이 끝날 때까지) */
export const torchesStand = (state: QuestState): boolean => between(state, 3, 12);

const MOVES: readonly RowenMove[] = [
  { id: 'teon', steps: [0], map: 'village-north', at: { x: NORTH_WALL_TRACE_X + 25, y: 486 }, facing: 'up-left' },
  { id: 'teon', steps: [1, 2, 3, 4, 5, 6, 7, 11], map: 'village-north', at: TEON_NORTH, facing: 'down-right' },
  { id: 'ruan', steps: [7], map: 'village-north', at: { x: TEON_NORTH.x - 270, y: TEON_NORTH.y + 60 }, facing: 'right' },
  { id: 'herman', steps: [8, 9, 10, 11], map: 'in-chief', at: inRoom('chief', 650, 705), facing: 'down' },
  { id: 'vernel', steps: [12], map: 'village-north', at: VERNEL_NORTH, facing: 'down-left' },
];
export const litNightMoves = (state: QuestState): RowenMove[] => movesAt(MOVES, litNightStep(state));

/** 수련장에서 루안에게 세 번째 베기를 배우는 순찰 병사들의 자리 (광장의 병사 둘) */
const TRAINEES: Readonly<Record<string, Point>> = {
  'guard-plaza-west': mapPoint({ x: 800, y: 1010 }), 'guard-plaza-east': mapPoint({ x: 930, y: 1040 }),
};
/** 이날의 병사: 낮에는 수련장에 모이고, 밤에는 남문과 광장 길목을 지키느라 마을 북쪽에는 없다. 평소대로면 그대로 돌려준다. */
export function litNightGuard(guard: NpcDef, state: QuestState): NpcDef | undefined {
  if (guard.area === 'village-north') return litNight(state) ? undefined : guard;
  const at = between(state, 2, 3) ? TRAINEES[guard.id] : undefined;
  return at ? { ...guard, x: at.x, y: at.y, wander: undefined, facing: 'up-right' } : guard;
}

/** 이 밤의 릭: 낮에는 수련장에서 루안에게 배우고, 저녁부터는 횃불을 지킨다. 남문을 지킬 때면 undefined. */
export function rickOnDuty(state: QuestState): {
  readonly map: 'village' | 'village-north'; readonly at: Point; readonly facing: NonNullable<NpcDef['facing']>;
  readonly action?: 'rick-oil-can' | 'rick-torch-watch' | 'rick-torch-check';
} | undefined {
  if (between(state, 2, 3)) {
    return { map: 'village', at: RICK_AT_TRAINING, facing: 'left', action: litNightStep(state) === 3 ? 'rick-oil-can' : undefined };
  }
  if (between(state, 4, 7)) return { map: 'village-north', at: RICK_BY_TORCH, facing: 'down-right', action: 'rick-oil-can' };
  if (litNight(state)) {
    return { map: 'village-north', at: RICK_BY_TORCH, facing: 'up-right',
      action: torchLit(state, BLOWN_TORCH) ? 'rick-torch-watch' : 'rick-torch-check' };
  }
}

// ---------------------------------------------------------------- 돌무더기의 짐승들

export const BEAST_LEVEL = 23;
interface Beast extends Point { readonly key: EnemyKey }
const lizard = (x: number, y: number): Beast => ({ key: 'iron-scale-lizard', x, y });
const shell = (x: number, y: number): Beast => ({ key: 'rock-shell', x, y });
/** 단계마다 담을 넘어오는 짐승 (첫 무리, 바람에 불이 꺼진 뒤의 둘째 무리) */
export const BEAST_WAVES: Readonly<Record<number, readonly Beast[]>> = {
  8: [lizard(2070, 560), lizard(2470, 830), lizard(3010, 500), lizard(3040, 900), lizard(2250, 1050)],
  10: [shell(2130, 620), lizard(2420, 820), shell(2960, 860), lizard(3020, 560), lizard(2700, 1060)],
};

export interface BeastSpawn extends Beast { level: number; id: string }

/** 이번 단계에 아직 쫓아내지 못한 짐승 (다시 들어와도 남은 수만 나온다) */
export function litNightSpawns(state: QuestState, map: MapId): BeastSpawn[] {
  const step = litNightStep(state), wave = map === 'village-north' && step !== undefined ? BEAST_WAVES[step] : undefined;
  if (!wave) return [];
  return wave.map((beast, i) => ({ ...beast, level: BEAST_LEVEL, id: `lit-night-${step}-${i}` })).slice(state[LIT_NIGHT_QUEST]!.count);
}

// ---------------------------------------------------------------- 살펴보는 자리와 대사

const torchSpot = (id: string, index: number) => ({ id: `story-${id}`, x: TORCHES[index]!.x, y: TORCHES[index]!.y + 35, radius: 110, markerHeight: 175 });
const SPOTS: readonly SpotRow[] = [
  { step: 4, map: 'village-north', at: torchSpot('north-torch-1', 0) },
  { step: 5, map: 'village-north', at: torchSpot('north-torch-2', 1) },
  { step: 6, map: 'village-north', at: torchSpot('north-torch-3', 2) },
  { step: 9, map: 'village-north', at: torchSpot('north-torch-out', BLOWN_TORCH) },
];
export const LIT_NIGHT_SPOT_LABELS: Record<string, string> = {
  'story-north-torch-1': '◆ 우물가 횃불',
  'story-north-torch-2': '◆ 참나무 곁 횃불',
  'story-north-torch-3': '◆ 치유소 옆 횃불',
  'story-north-torch-out': '◆ 꺼진 횃불',
};
export const litNightSpots = (state: QuestState, map: MapId) => spotsAt(SPOTS, litNightStep(state), map);

const teon = (text: string): DialogueLine => say('teon', '테온', text);
export const rickSays = (text: string): DialogueLine => ({ speaker: '릭', portrait: 'rick', text });

export const LIT_NIGHT_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-north-torch-1': [
    scene('우물가 횃불', '기름 먹인 천에 불씨를 대자 불이 천천히 올라붙는다. 우물물에 불빛이 어린다.'),
    hero('하나.'),
  ],
  'story-north-torch-2': [
    rickSays('기름은 넉넉히 부어 뒀어요! …조금 흘렸지만요.'),
    hero('둘. 이쪽은 바람이 드네. 릭, 잘 봐 줘.'),
  ],
  'story-north-torch-3': [
    scene('치유소 옆 횃불', '불이 붙자 치유소 창 안에서 누군가 촛불을 들어 보인다. 에일라다.'),
    hero('셋. 이제 테온한테 가자.'),
  ],
  'story-north-torch-out': [
    rickSays('바, 바람에 꺼졌어요! 제가 붙들고 있을 테니까 불씨 좀요!'),
    hero('릭, 뒤로 물러나 있어도 돼.'),
    rickSays('안 물러날래요. …불은 제가 맡았으니까요.'),
    scene('참나무 곁 횃불', '횃불이 다시 타오른다. 담장 너머에서 돌 구르는 소리가 난다.'),
    hero('큰 녀석들이 온다. 테온, 왼쪽을 부탁해!'),
  ],
};

/** 짐승 소동이 난 날과 그 뒤의 평소 말. 달라지지 않는 사람은 undefined. 테온·루안·베르넬의 재촉은 퀘스트의 진행 안내에 있다. */
export function litNightDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = litNightStep(state);
  if (step === undefined) return undefined;
  const done = step === Infinity, night = litNight(state), after = done || step === 12;
  // 루안과 설 자리를 정하기 전에는 횃불을 켠다는 것을 아직 아무도 모른다(바람을 쐰 이튿날의 말이 이어진다).
  const planned = step >= 3;
  switch (npc) {
    case 'rick':
      if (!after && !night && step < 2) {
        return [rickSays('북쪽이 소란하다면서요? 저, 저도 갈까요?'), hero('아니, 릭은 남문 쪽을 잘 봐 줘. 북쪽은 테온이랑 같이 가 볼게.')];
      }
      return [rickSays(after ? '횃불, 아침까지 다 켜져 있었어요. …한 번 꺼진 건 비밀로 해 주세요.'
        : night ? '불은 제가 볼게요. 시온 씨는 앞만 보세요!'
          : step >= 4 ? '기름통 무거워요…. 그래도 창보다는 마음이 편해요.'
            : '루안 어르신이 기름통을 들라고 하셨어요. 창보다 어려운 일이래요.')];
    case 'teon':
      return after ? [teon('밤새 하나도 못 잤는데 이상하게 안 졸려. 오늘 밤도 횃불은 켜 둘 거야.')] : undefined;
    case 'ruan':
      return after ? [say('ruan', '루안', '밤새 길목에 서 있었는데, 나한테까지 온 녀석이 하나도 없더구나. …잘했다.')] : undefined;
    case 'vernel':
      return step === 0 ? [say('vernel', '베르넬', '북쪽 담장에서 테온이 너를 찾더라. …나한테도 할 말이 있는 얼굴이던데.')] : undefined;
    case 'herman':
      return [say('herman', '헤르만', after ? '습격 뒤로 밤이 오는 게 무서웠는데… 어젯밤은 오랜만에 불빛을 보며 잠들었네.'
        : night ? '우리는 안에 있겠네. 불빛이 창으로 다 보이는구먼. 든든하네.' : '화분을 다 엎어 놨더군. 짐승이라 다행이지, 또 그날 밤인 줄 알았네.')];
    case 'eila':
      return [say('eila', '에일라', after ? '다친 사람이 없어서 할 일이 없었어. 이런 밤만 있으면 좋겠구나.'
        : night ? '문은 열어 둘게. 다치면 바로 들어와.' : '밤새 담장 쪽이 시끄럽더라. 다들 조심해야 할 텐데.')];
    case 'serena':
      if (!planned) return undefined;
      if (after) return [say('serena', '세레나', '창으로 다 봤어. 불빛 앞에 서 있는 네 등이 아버지랑 똑같더라.'), hero('…엄마, 무사히 지나갔으니까 이제 걱정 마세요.')];
      return [say('serena', '세레나', night ? '엄마는 괜찮아. 어서 가 봐, 다들 기다리잖니.' : '다치지 마. 저녁은 따뜻하게 데워 둘게.')];
    case 'linea':
      return !planned ? undefined : [say('linea', '리네아', after ? '밤에 창문이 환했어. 무섭지 않은 밤은 오랜만이라, 일지에 「밝음」이라고 적었어.'
        : night ? '창으로 횃불 셋 다 보여. 세고 있을게. 꺼지면 소리 지를 거야.' : '오늘 밤에 불을 켠다며? 잘 보이게 침대를 창가로 돌려 달라고 했어.')];
    case 'rosetta':
      return !planned ? undefined : [say('rosetta', '로제타', after ? '밤새 지킨 사람들 아침은 전부 여관에서 낸다! 너도 먹고 가.' : '밤참은 내가 만들어 둘게. 다들 배고프면 못 버텨.')];
    case 'doran':
      return after ? [say('doran', '도란', '횃불대, 내가 한나절 내내 두드린 거다. 바람에 자빠진 건 하나도 없지?'), hero('하나도 안 흔들렸어요. 아저씨 솜씨 덕분에 든든했어요.')] : undefined;
    default:
      return undefined;
  }
}
