import type { LevelRange } from '../combat/monsterLevel.ts';
import type { EnemyKey } from '../combat/monsterTypes.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, Point } from '../world/maps.ts';
import type { NpcDef } from '../world/npcs.ts';
import { LINEA_YARD } from '../world/villageLayout.ts';
import { HERO_NAME, type DialogueLine } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';

/**
 * 1장 메인 「셋이서 만드는 등불」 (docs/story-chapter1.md): 하늘 등불의 뼈대로 쓸 버들가지를 구하러 셋이 동쪽 개울가로 나간다.
 * 시아와 리네아는 동문 병사가 보이는 개울 입구에서 기다리고, 시온이 가지를 모으다 깜빡이 요정에게 빼앗긴다.
 * 하나는 물에 젖는데 시아가 그것을 고른다: 축제에서 시아의 등불만 불이 붙지 않는 까닭이다(story/festival.ts).
 *
 * 단계: 0 개울 입구의 시아 · 1 버들가지 · 2 가지 묶기(요정이 채 감) · 3 요정 셋 · 4 떨어진 가지 · 5 시아 · 6 리네아 집 앞의 리네아
 * 퀘스트 정의는 quests.ts에 있다. 이 파일은 Phaser를 쓰지 않아 tools/three-lanterns.test.mjs가 직접 불러 검사한다.
 */
export const THREE_LANTERNS_QUEST: QuestId = 'three-lanterns';

/** 진행 중인 단계 (받지 않았거나 마쳤으면 undefined) */
export function threeLanternsStep(state: QuestState): number | undefined {
  const progress = state[THREE_LANTERNS_QUEST];
  return progress && progress.status !== 'done' ? progress.step ?? 0 : undefined;
}

/** 셋이 개울가에 나와 있는 동안 (받은 뒤부터 가지를 다 찾아 돌아가기 전까지) */
export function atStream(state: QuestState): boolean {
  const step = threeLanternsStep(state);
  return step !== undefined && step <= 5;
}

// ---------------------------------------------------------------- 사람

/** 개울 입구에서 기다리는 자리 (로웬 동문에서 막 나온 곳) */
export const SIA_AT_STREAM: Point = { x: 430, y: 1010 };
export const LINEA_AT_STREAM: Point = { x: 640, y: 1180 };
/** 등불을 만드는 리네아의 집 앞, 화면이 밝아질 때 시온이 서는 자리 */
export const LINEA_AT_YARD: Point = { x: LINEA_YARD.x - 60, y: LINEA_YARD.y + 60 };
export const SIA_AT_YARD: Point = { x: LINEA_YARD.x + 190, y: LINEA_YARD.y + 70 };
export const HERO_AT_YARD: Point = { x: LINEA_YARD.x + 65, y: LINEA_YARD.y + 170 };
/** 퀘스트를 받은 뒤 둘이 북쪽 마을을 떠나는 길 (가운데 길로 나와 광장 쪽으로) */
export const LEAVE_FOR_STREAM_PATH: readonly Point[] = [{ x: 1534, y: 1359 }, { x: 1534, y: 1940 }];

/** 첫날의 사람들에서 시아와 리네아만 이 퀘스트의 자리로 옮긴다. everyone은 마을 사람 전체. */
export function placeLanternMakers(people: NpcDef[], everyone: readonly NpcDef[], state: QuestState, map: MapId | undefined): NpcDef[] {
  if (threeLanternsStep(state) === undefined) return people;
  const [home, sia, linea] = atStream(state)
    ? ['east-stream', SIA_AT_STREAM, LINEA_AT_STREAM] as const
    : ['village-north', SIA_AT_YARD, LINEA_AT_YARD] as const;
  const others = people.filter(n => n.id !== 'sia' && n.id !== 'linea');
  if (map !== undefined && map !== home) return others;
  const stand = (id: 'sia' | 'linea', at: Point, facing: NpcDef['facing']): NpcDef =>
    ({ ...everyone.find(n => n.id === id)!, ...at, facing, wander: undefined });
  return [...others, stand('sia', sia, atStream(state) ? 'down-right' : 'left'), stand('linea', linea, atStream(state) ? 'up-left' : 'right')];
}

// ---------------------------------------------------------------- 개울가의 마물

/** 이 퀘스트 동안의 개울가 레벨. 원래(7~9)는 숲을 막 다녀온 시온에게 높다. */
export const LANTERN_STREAM_LEVELS: LevelRange = { min: 5, max: 5 };

/** 퀘스트 때문에 이 맵의 레벨 범위가 달라지면 그 범위 */
export function lanternAreaLevels(state: QuestState, map: MapId): LevelRange | undefined {
  return map === 'east-stream' && atStream(state) ? LANTERN_STREAM_LEVELS : undefined;
}

/** 가지를 채 간 깜빡이 요정 셋 (가지를 묶던 나무 둘레) */
export const TWIG_THIEVES: readonly Point[] = [{ x: 1400, y: 1800 }, { x: 1700, y: 1780 }, { x: 1560, y: 1650 }];

export interface LanternSpawn extends Point { key: EnemyKey; level: number; id: string }

export function lanternSpawns(state: QuestState, map: MapId): LanternSpawn[] {
  if (map !== 'east-stream' || threeLanternsStep(state) !== 3) return [];
  // 다시 들어와도 아직 쫓지 못한 수만 나온다.
  return TWIG_THIEVES.slice(state[THREE_LANTERNS_QUEST]!.count)
    .map((p, i, left) => ({ key: 'blink-fairy', ...p, level: LANTERN_STREAM_LEVELS.max, id: `twig-thief-${TWIG_THIEVES.length - left.length + i}` }));
}

/** 가지를 채 간 요정만 센다 (개울가에 원래 사는 요정은 세지 않는다). */
export function lanternKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean): boolean {
  return storyFoe || !(map === 'east-stream' && kind === 'blink-fairy' && threeLanternsStep(state) === 3);
}

// ---------------------------------------------------------------- 살펴보는 자리

export const LANTERN_SPOTS = {
  'lantern-twigs': { id: 'story-lantern-twigs', x: 930, y: 640, radius: 95, markerHeight: 70 },
  'lantern-bundle': { id: 'story-lantern-bundle', x: 1495, y: 1990, radius: 95, markerHeight: 70 },
  // 돌 파수꾼이 오가는 길목
  'lantern-dropped': { id: 'story-lantern-dropped', x: 2392, y: 1270, radius: 95, markerHeight: 70 },
} satisfies Record<string, Interactable>;

export const LANTERN_SPOT_LABELS: Readonly<Record<string, string>> = {
  'story-lantern-twigs': '◆ 버들가지',
  'story-lantern-bundle': '◆ 가지 묶을 자리',
  'story-lantern-dropped': '◆ 떨어진 가지',
};

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });

export const LANTERN_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-lantern-twigs': [
    hero('가늘고 잘 휘어. 등불 뼈대로 딱이야.'),
    hero('세 가지면 되겠다. 저 아래 큰 나무 그늘에서 묶어 가자.'),
  ],
  'story-lantern-bundle': [
    hero('이 정도로 묶으면 됐… 어? 가지가 떠다녀?'),
    { speaker: '시아', portrait: 'sia', text: '오빠! 요정이야! 내 등불 들고 간다!' },
  ],
  'story-lantern-dropped': [
    hero('찾았다, 마지막 가지. 하필 돌 파수꾼이 도는 길목에 떨어뜨렸네.'),
    hero('…이건 푹 젖었어. 물웅덩이에 빠졌었나 봐.'),
  ],
};
