import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapEnemySpawn, MapId, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { GARDEN_PESTS, OLD_LILY_LAMP, WITHERED_SPOT } from '../world/lilyHerbGarden.ts';

/**
 * 5장 서브 1 「손등의 흰 꽃」과 서브 2 「백합 수도회의 약초밭」 (docs/story-chapter5.md "서브 퀘스트 (2개)"):
 * 단계, 사람, 살펴보는 자리, 단계 몬스터와 처치 규칙, 살펴보기 대사, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'white-flower-letters', 'abbess-herb-garden'. story/chapterFive.ts가 이 모듈을 불러 합친다
 * (이 모듈은 chapterFive.ts를 부르지 않는다. 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 *
 * 두 서브는 「흐려진 샘」을 마친 뒤에 받는다. 서브 1에서 미렐이 연못골 사람들의 편지에 손을 멈추는 것은,
 * 메인 2의 끝에서 정원지기의 흰 꽃잎이 자기 것이었다는 걸 안 뒤라서다.
 *
 * Phaser를 쓰지 않아 tools/chapter-five-sides.test.mjs가 직접 불러 검사한다.
 */

export const FLOWER_LETTERS_QUEST = 'white-flower-letters' as const;
export const HERB_GARDEN_QUEST = 'abbess-herb-garden' as const;

/**
 * 「손등의 흰 꽃」의 단계:
 *  0 치유원 마당의 미렐 (감사 편지 묶음, 연못골 편지에서 손이 멈춘다) · 1 수녀 원장 (답장 쓸 종이)
 *  2 미렐 (답장 묶음) · 3 성읍 여관 앞의 테사
 */
export function flowerLettersStep(state: QuestState): number | undefined {
  const p = state[FLOWER_LETTERS_QUEST];
  if (!p) return undefined;
  return p.status === 'done' ? Infinity : p.step ?? 0;
}

/**
 * 「백합 수도회의 약초밭」의 단계:
 *  0 약초밭을 갉는 권속 셋 · 1 시든 이랑 · 2 백합이 새겨진 옛 돌등 · 3 수녀 원장
 */
export function herbGardenStep(state: QuestState): number | undefined {
  const p = state[HERB_GARDEN_QUEST];
  if (!p) return undefined;
  return p.status === 'done' ? Infinity : p.step ?? 0;
}

/** 성읍 동문 밖 약초밭에 갈 수 있는지: 원장에게서 서브 2를 받은 뒤 */
export function herbGardenOpen(state: QuestState): boolean {
  return herbGardenStep(state) !== undefined;
}

// ---------------------------------------------------------------- 사람

/** 성읍 여관 앞의 테사: 버들목 빨래터 아낙. 순회 치유 때 미렐에게 나아 손등에 흰 꽃 자국이 남았다 (연못골 마을 사람 그림을 빌린다) */
export const TESSA_SPOT: Point = { x: 1250, y: 1180 };
export const TESSA: NpcDef = {
  id: 'tessa', visualSkin: 'pond-villager-d', name: '테사', role: '손등에 흰 꽃 자국이 있는 순례자',
  x: TESSA_SPOT.x, y: TESSA_SPOT.y, height: 138, dialogue: 'npc-tessa', facing: 'down-left',
};
export type ChapterFiveSideNpcId = 'tessa';
export const CHAPTER_FIVE_SIDE_CAST: readonly NpcDef[] = [TESSA];

/** 「흐려진 샘」을 마친 뒤 성읍에 서는 서브 사람들 (테사는 답장을 받은 뒤에도 여관 앞에 남는다) */
export function chapterFiveSideNpcs(state: QuestState, map: MapId, cloudedDone: boolean): NpcDef[] {
  if (map !== 'white-spring-town' || !cloudedDone) return [];
  return [{ ...TESSA }];
}

// ---------------------------------------------------------------- 단계 몬스터

/** 약초밭을 갉는 권속 셋 (서브 2 단계 0): 샘 껍질 달팽이 둘과 물풀 덩굴이 하나 */
export const GARDEN_PEST_KINDS = ['spring-snail', 'spring-snail', 'pondweed-creeper'] as const;
export const GARDEN_PEST_LEVEL = 22;

export type SideSpawn = MapEnemySpawn & { level: number; id: string };

export function chapterFiveSideSpawns(state: QuestState, map: MapId): SideSpawn[] {
  if (map !== 'lily-herb-garden' || herbGardenStep(state) !== 0) return [];
  return GARDEN_PESTS.map((p, i) => ({ key: GARDEN_PEST_KINDS[i]!, ...p, level: GARDEN_PEST_LEVEL, id: `garden-pest-${i}` }));
}

/** 이 맵에서 나올 수 있는 서브 단계 몬스터 전부 (미리 불러 둔다) */
export function chapterFiveSideSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map !== 'lily-herb-garden') return [];
  return [{ key: 'spring-snail', ...GARDEN_PESTS[0]! }, { key: 'pondweed-creeper', ...GARDEN_PESTS[2]! }];
}

/** 약초밭의 처치 단계는 단계 몬스터만 센다 (약초밭에는 원래 사는 짐승이 없지만, 들여온 짐승이 섞여도 밭은 그대로 갉힌다) */
export function chapterFiveSideKillCounts(state: QuestState, map: MapId, storyFoe: boolean): boolean {
  if (storyFoe || map !== 'lily-herb-garden') return true;
  return herbGardenStep(state) !== 0;
}

// ---------------------------------------------------------------- 살펴보는 자리

export type ChapterFiveSideSpot = 'withered-rows' | 'old-lily-lamp';

const SPOTS: ReadonlyArray<{ quest: typeof HERB_GARDEN_QUEST; step: number; map: MapId; at: Interactable }> = [
  { quest: HERB_GARDEN_QUEST, step: 1, map: 'lily-herb-garden', at: { id: 'story-withered-rows', ...WITHERED_SPOT, radius: 140, markerHeight: 90 } },
  { quest: HERB_GARDEN_QUEST, step: 2, map: 'lily-herb-garden', at: { id: 'story-old-lily-lamp', x: OLD_LILY_LAMP.x, y: OLD_LILY_LAMP.y + 70, radius: 120, markerHeight: 230 } },
];

export const CHAPTER_FIVE_SIDE_SPOT_LABELS: Record<string, string> = {
  'story-withered-rows': '◆ 시든 이랑',
  'story-old-lily-lamp': '◆ 백합이 새겨진 옛 돌등',
};

export function chapterFiveSideSpots(state: QuestState, map: MapId): Interactable[] {
  return SPOTS.filter(s => {
    const p = state[s.quest];
    return s.map === map && p?.status === 'active' && (p.step ?? 0) === s.step;
  }).map(s => ({ ...s.at }));
}

// ---------------------------------------------------------------- 대사

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const tessa = (text: string): DialogueLine => ({ speaker: '테사', text });
const mirel = (text: string): DialogueLine => ({ speaker: '미렐', portrait: 'mirel', text });
const abbess = (text: string): DialogueLine => ({ speaker: '수녀 원장', text });

export const CHAPTER_FIVE_SIDE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-withered-rows': [
    scene('백합 약초밭', '아래쪽 이랑 둘의 동쪽 절반이 누렇게 시들었다. 다른 이랑의 약초는 푸른데, 여기만 잎끝이 말려 있다.'),
    scene('백합 약초밭', '흙을 헤집자 가는 검은 실 같은 것이 뿌리마다 엉켜 나온다. 샘의 근원 물길에 박혀 있던 그 뿌리털이다.'),
    hero('(흐린 물을 받아 쓰던 동안 여기까지 번졌구나. 물이 맑아졌어도 흙에 남은 건 그대로야.)'),
    scene('백합 약초밭', '시온이 검은 뿌리털을 한 줌씩 뽑아 밭둑에 모은다. 뽑힌 자리의 흙이 조금 밝아진다.'),
    hero('(뿌리털은 다 걷어 냈어. 시든 약초가 다시 살지는 원장님께 여쭤봐야겠다.)'),
  ],
  'story-old-lily-lamp': [
    scene('백합 약초밭', '동쪽 밭둑에 이끼 낀 돌등이 서 있다. 등잔을 올리던 자리는 비었고, 몸돌에 백합 한 송이가 새겨져 있다.'),
    scene('백합 약초밭', '새김은 닳아 손끝으로 더듬어야 겨우 꽃잎이 짚인다. 받침돌에는 글씨가 있었던 자국만 남았다.'),
    hero('(성읍의 어느 등보다 오래돼 보여. 치유원 마당의 백합 부조와 같은 꽃이야.)'),
    scene('백합 약초밭', '돌등 발치에 누군가 놓고 간 들꽃 한 줌이 말라 있다.'),
  ],
};

/** 「흐려진 샘」을 마친 뒤 두 서브의 평소 대사 (퀘스트가 맡지 않는 말). 아니면 undefined */
export function chapterFiveSideDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const letters = flowerLettersStep(state);
  const garden = herbGardenStep(state);
  switch (npc) {
    case 'tessa':
      if (letters === Infinity) return [tessa('답장, 몇 번을 읽었는지 몰라요. 버들목에 돌아가면 빨래터에서 소리 내서 읽어 줄 거예요.')];
      if (letters !== undefined) return [tessa('미렐 님은 줄에서 손을 못 떼시잖아요. 편지만이라도 꼭 전해 주세요.')];
      return [tessa('버들목에서 왔어요. 치유원 줄이 너무 길어서… 여기서 며칠째 기다리고 있어요.')];
    case 'mirel':
      if (letters === Infinity) return [mirel('받은 편지는 하나도 안 버려요. 약초실 상자에 다 넣어 두었어요. 연못골 편지는… 맨 위에요.')];
      return undefined;
    case 'lily-abbess':
      if (garden === Infinity) return [abbess('약초밭이 다시 푸르다오. 그 돌등 이야기는… 미렐 앞에서는 꺼내지 마시오. 또 가 보겠다고 조를 테니.')];
      return undefined;
    default: return undefined;
  }
}
