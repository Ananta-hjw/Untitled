import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import { INTERIORS, interiorArtPoint } from '../world/interiors.ts';
import { mapPoint } from '../world/mapScale.ts';
import type { MapId, Point } from '../world/maps.ts';
import { NPCS, type NpcDef, type NpcId } from '../world/npcs.ts';
import { TOWN_GATE_DUSK } from '../world/whiteSpringTown.ts';

/**
 * 6장 「돌아온 로웬」 (docs/story-part2.md 제6장). 1부를 마친 시온이 로웬으로 돌아온다.
 * 이 모듈은 1~5장 모듈을 가져오지 않는다(순환을 막는다). 로웬 사람 배치는 story/chapterOne.ts가,
 * 살펴보는 자리·이름·대사는 story/chapterTwo.ts·story/chapterFive.ts가 이것을 먼저 묻고 합친다.
 */

export const RETURN_SQUARE_QUEST = 'return-square' as const;

/** 메인 1 「다시 밟는 광장」의 단계 (마쳤으면 Infinity, 받지 않았으면 undefined) */
export function returnSquareStep(state: QuestState): number | undefined {
  const progress = state[RETURN_SQUARE_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 6장이 시작되었다(메인 1을 받았다). 로웬 사람들이 복구된 마을의 자리로 돌아간다. */
export function chapterSixStarted(state: QuestState): boolean {
  return returnSquareStep(state) !== undefined;
}

export function returnSquareDone(state: QuestState): boolean {
  return returnSquareStep(state) === Infinity;
}

// ---------------------------------------------------------------- 자리

/** 단계 0: 하얀 샘 성읍 서문 밖으로 이어지는 길(5장 끝 장면이 끝난 자리 곁) */
export const WEST_GATE_ROAD: Point = { x: TOWN_GATE_DUSK.x + 60, y: TOWN_GATE_DUSK.y + 10 };
/** 단계 1: 동쪽 개울가의 로웬 쪽 언덕. 성읍 서문을 떠나면 몇 주 뒤 이 언덕에서 깨어난다(HILL_ARRIVAL). */
export const ROWEN_HILL: Point = mapPoint({ x: 380, y: 860 });
export const HILL_ARRIVAL: Point = mapPoint({ x: 560, y: 950 });

/** 돌아온 날의 리네아는 잠들어 있다: 재회는 메인 2에서 한다(그때 이 조건에 메인 2의 단계를 더한다). */
export function lineaAsleep(state: QuestState): boolean {
  return (returnSquareStep(state) ?? 0) >= 1;
}

const home = INTERIORS.find(i => i.id === 'home')!;
/** 세레나는 시온의 집 화덕과 식탁 사이에서 저녁을 짓는다(침대의 쉬기 자리와 문에서 떨어진 곳). */
export const SERENA_AT_HOME: Point = interiorArtPoint(home, 318, 465);

/** 6장 동안 자리를 지키는 사람(수련장의 루안, 남문의 테온) */
const STAYS_PUT = new Set<NpcId>(['ruan', 'teon']);

/**
 * 6장 로웬 사람 배치. `people`은 이 맵의 기본 사람(도란은 망치질), `linea`는 리네아의 집 침상에 잠든 리네아.
 * 습격 뒤의 맡은 일(수리·경계 표시)은 끝났고, 시아는 없고, 세레나는 시온의 집, 에일라는 치유소에 있다.
 */
export function chapterSixRowenNpcs(people: readonly NpcDef[], map: MapId | undefined, linea: NpcDef | undefined): NpcDef[] {
  const placed = people
    .filter(n => n.id !== 'sia' && n.id !== 'linea' && n.id !== 'serena')
    .map(n => STAYS_PUT.has(n.id) ? { ...n, wander: undefined } : n);
  const serena = NPCS.find(n => n.id === 'serena')!;
  const extra: NpcDef[] = [];
  if (map === undefined || map === 'in-home') {
    extra.push({ ...serena, inside: 'home', ...SERENA_AT_HOME, wander: undefined, facing: 'up-left', storyAction: 'cook-at-hearth' });
  }
  if (linea && (map === undefined || map === 'in-linea')) extra.push(linea);
  return [...placed, ...extra];
}

// ---------------------------------------------------------------- 살펴보는 자리

type SpotRow = { step: number; map: MapId; at: Interactable };
const SPOTS: readonly SpotRow[] = [
  { step: 0, map: 'white-spring-town', at: { id: 'story-west-gate-road', ...WEST_GATE_ROAD, radius: 130, markerHeight: 120 } },
  { step: 1, map: 'east-stream', at: { id: 'story-rowen-hill', ...ROWEN_HILL, radius: 130, markerHeight: 110 } },
];

export const CHAPTER_SIX_SPOT_LABELS: Record<string, string> = {
  'story-west-gate-road': '◆ 서쪽으로 가는 길',
  'story-rowen-hill': '◆ 로웬이 보이는 언덕',
};

export function chapterSixSpots(state: QuestState, map: MapId): Interactable[] {
  const step = returnSquareStep(state);
  return SPOTS.filter(s => s.map === map && s.step === step).map(s => ({ ...s.at }));
}

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });

export const CHAPTER_SIX_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-west-gate-road': [
    scene('하얀 샘 성읍', '서문 밖으로 순례길이 노을 속에 길게 뻗어 있다. 저 길 끝에 강이 있고, 고개가 있고, 그 너머에 로웬이 있다.'),
    hero('(리네아. 이제 데리러 갈게.)'),
    scene('하얀 샘 성읍', '시온은 뒤를 한 번 돌아보고, 서쪽으로 걸음을 옮겼다.'),
  ],
  'story-rowen-hill': [
    hero('…다 왔다. 몇 주 만이지.'),
    {
      ...scene('동쪽 개울가 언덕', '언덕 아래로 로웬의 지붕들이 보인다. 무너졌던 남문 자리에 새 나무 기둥이 서 있고, 광장 쪽에서 연기가 몇 줄 오른다.'),
      illustration: 'rowen-homecoming',
    },
    hero('연기가 곧게 오르네. 다들… 무사하구나.'),
    hero('(여관부터 들르자. 로제타 아주머니는 남문을 드나드는 사람을 제일 먼저 아니까.)'),
  ],
};

// ---------------------------------------------------------------- 평소 대사

const say = (npc: NpcId, speaker: string, text: string): DialogueLine => ({ speaker, portrait: npc as DialogueLine['portrait'], text });

/**
 * 6장 로웬 사람과 이야기했을 때의 평소 말(퀘스트가 맡지 않는 말). 아니면 undefined.
 * 시온이 언덕에 닿기 전(성읍 서문)에는 로웬이 1부 끝의 모습 그대로이므로 말하지 않는다.
 */
export function chapterSixDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = returnSquareStep(state);
  if (step === undefined || step < 1) return undefined;
  const done = step === Infinity;
  switch (npc) {
    case 'rosetta':
      return [say('rosetta', '로제타', step <= 2 ? '어머, 시온! 이리 와 봐, 얼굴 좀 보자.'
        : done ? '오늘 밤은 집에서 자야지? 그래도 방은 언제든 비워 둘게.' : '루안 영감이 수련장에서 기다릴 거야. 네 발소리를 매일 남문 쪽으로 듣고 있었다니까.')];
    case 'ruan':
      if (step < 3) return [say('ruan', '루안', '…로제타한테 먼저 얼굴 보여라. 너 떠나고 매일 남문을 내다보더구나.')];
      return [say('ruan', '루안', done ? '대련은 언제든 좋다. 다리가 시원찮아도 칼은 아직 쥔다.' : '마을부터 둘러보고 오너라. 도란 영감이 네 칼을 보고 싶어 할 거다.')];
    case 'doran':
      if (step < 4) return [say('doran', '도란', '돌아왔냐! 칼은 이따 보자. 루안 영감한테 먼저 인사드려.')];
      return [say('doran', '도란', '북쪽 유적 돌 이야기는 잊지 마라. 쓸 만하면 그 칼, 한 번 더 벼려 주마.')];
    case 'teon':
      if (step < 5) return [say('teon', '테온', '시온! 이따 남문에 들러. 할 말이 있어.')];
      return [say('teon', '테온', '페른 아저씨는 수레를 맡겨 두고 강 건너로 물건 떼러 갔어. 수레는 내가 지키고 있지.')];
    case 'eila':
      if (step < 6) return [say('eila', '에일라', '시온…! 무사했구나. 마을 분들께 먼저 인사드리고 와. 나는 여기 있을게.')];
      return [say('eila', '에일라', done ? '순례 수레 이야기, 리네아에게는 내가 천천히 할게. 너는 오늘 푹 쉬어.' : '어머니께 어서 가 보렴. 기다리고 계셔.')];
    case 'serena':
      if (!done) return [scene('시온의 집', '화덕 앞에서 누군가 등을 보인 채 냄비를 젓고 있다.'), hero('(마을 분들께 먼저 인사드리고 오자.)')];
      return [say('serena', '세레나', '밥 더 먹어. 오늘은 아무 생각 말고 푹 자는 거야.')];
    case 'herman':
      return [say('herman', '헤르만', done ? '하얀 샘 이야기는 에일라에게 들었다. 고생 많았구나.' : '돌아왔구나. 어머니부터 뵙거라. 할 이야기는 그다음이다.')];
    case 'vernel':
      return [say('vernel', '베르넬', '북쪽 유적 길 말이야, 드디어 치웠어. 나중에 들러. 보여 줄 게 있어.')];
    case 'merina':
      return [say('merina', '메리나', '어서 와! 가게는 그대로야. 필요한 거 있으면 말해.')];
    case 'linea':
      return [
        scene('리네아의 집', '리네아가 잠들어 있다. 머리맡에 펼쳐진 일지는 오늘 날짜에서 글씨가 끊겨 있다.'),
        hero(done ? '(깨우지 말자. 내일 아침에 엄마랑 같이 오자.)' : '(…많이 야위었네. 깨우지 말자.)'),
      ];
    default:
      return undefined;
  }
}
