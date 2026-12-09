import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, MapEnemySpawn, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { FORD_FOOTPRINTS, PILGRIM_CAMP, WHITE_FLOWER_STONE } from '../world/riverRoad.ts';
import { ASHEN_PATCH } from '../world/willowField.ts';

/**
 * 3장 메인 1 「흰 꽃 표식」 (docs/story-chapter3.md): 사람 배치, 살펴보는 자리, 단계별 몬스터, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'white-flower-mark'. 2장 함수들(story/chapterTwo.ts)이 3장 맵에서 이 모듈을 부른다.
 *
 * Phaser를 쓰지 않아 tools/chapter-three.test.mjs가 직접 불러 검사한다.
 */

export const WHITE_FLOWER_QUEST = 'white-flower-mark' as const;

/**
 * 「흰 꽃 표식」의 단계:
 *  0 바위 여울의 발자국 · 1 흰 꽃 표식 (끊긴 발자국)
 *  2 순례자를 둘러싼 미끄럼이 · 3 지팡이를 문 까치 · 4 에녹 (흰 꽃 표식, 중간 보상)
 *  5 역참지기 바스크 (버들목)
 *  6 아린 · 7 도나 · 8 버들밭의 사냥개 · 9 도나 · 10 여관 주인과 하룻밤 (꽃 자국)
 */
export function whiteFlowerStep(state: QuestState): number | undefined {
  const progress = state[WHITE_FLOWER_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 3장이 시작됐는지 (2장의 마지막 메인 "다시 뜨는 배"를 마쳤다) */
export function chapterThreeStarted(state: QuestState): boolean {
  return state['rising-boat']?.status === 'done';
}

/** 3장 메인 1을 마쳤는지 (그 뒤의 이야기는 아직 없다) */
export function chapterThreeMainOneDone(state: QuestState): boolean {
  return state[WHITE_FLOWER_QUEST]?.status === 'done';
}

// ---------------------------------------------------------------- 사람

export type WillowResidentId = 'basque' | 'arin' | 'dona' | 'willow-innkeeper';
export type PilgrimId = 'pilgrim-a' | 'pilgrim-b';
export type ChapterThreeNpcId = 'enok' | PilgrimId | WillowResidentId;

export const ENOK: NpcDef = { id: 'enok', name: '에녹', role: '젊은 순례자', x: PILGRIM_CAMP.x, y: PILGRIM_CAMP.y, height: 142, dialogue: 'npc-enok', facing: 'down' };
const ENOK_WITHOUT_STAFF: NpcDef = { ...ENOK, visualSkin: 'mill-apprentice' };
const PILGRIMS: NpcDef[] = [
  { id: 'pilgrim-a', name: '순례자', role: '흰 꽃 순례자', x: PILGRIM_CAMP.x - 130, y: PILGRIM_CAMP.y + 40, height: 140, dialogue: 'npc-pilgrim', facing: 'right' },
  { id: 'pilgrim-b', name: '순례자', role: '흰 꽃 순례자', x: PILGRIM_CAMP.x + 140, y: PILGRIM_CAMP.y + 30, height: 140, dialogue: 'npc-pilgrim', facing: 'left' },
];
export const RIVER_ROAD_PILGRIM_ART = [ENOK, ENOK_WITHOUT_STAFF, ...PILGRIMS];

/** 버들목 역참 안: 카운터 왼쪽 끝, 편지 선반 앞 (실내 원화 좌표) */
export const BASQUE: NpcDef = { id: 'basque', name: '바스크', role: '버들목 역참지기', x: 590, y: 560, height: 148, dialogue: 'npc-basque', facing: 'down-right' };
/** 도나와 아린의 집 앞 마당 */
export const DONA: NpcDef = { id: 'dona', name: '도나', role: '아린의 어머니', x: 2690, y: 2580, height: 140, dialogue: 'npc-dona', facing: 'down' };
export const ARIN: NpcDef = { id: 'arin', name: '아린', role: '버들목의 아이', x: 2930, y: 2600, height: 104, dialogue: 'npc-arin', facing: 'down-left', wander: 90 };
/** 버들목 여관 안: 카운터 왼쪽 끝 */
export const WILLOW_INNKEEPER: NpcDef = { id: 'willow-innkeeper', name: '여관 주인', role: '버들목 여관 주인', x: 670, y: 490, height: 146, dialogue: 'npc-willow-innkeeper', facing: 'down-right' };

/** 퀘스트 추적기·일지가 이름을 찾는 3장 사람들 */
export const CHAPTER_THREE_CAST: readonly NpcDef[] = [ENOK, ...PILGRIMS, BASQUE, DONA, ARIN, WILLOW_INNKEEPER];

/** 3장 맵이면 그 맵의 사람들, 아니면 undefined (2장 배치를 그대로 쓴다) */
export function chapterThreeNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  const step = whiteFlowerStep(state);
  if (map === 'river-road') {
    // 순례자들은 흰 꽃 표식을 본 뒤 풀밭에서 마물에 둘러싸여 있고, 에녹과 이야기를 마치면 연못골 쪽으로 떠난다.
    if (step === undefined || step < 2 || step > 4) return [];
    // 기존 에녹 시트에는 지팡이가 있다. 까치를 잡기 전에는 빈손 임시 그림을 쓴다.
    return [step === 4 ? ENOK : ENOK_WITHOUT_STAFF, ...PILGRIMS].map(n => ({ ...n }));
  }
  if (map === 'willow-village') return [{ ...DONA }, { ...ARIN }];
  if (map === 'in-willow-station') return [{ ...BASQUE }];
  if (map === 'in-willow-inn') return [{ ...WILLOW_INNKEEPER }];
  if (map === 'willow-field') return [];
  return undefined;
}

// ---------------------------------------------------------------- 몬스터

/** 순례자 무리를 둘러싼 여울 미끄럼이 (단계 2 동안) */
export const PILGRIM_RAIDERS: readonly Point[] = [
  { x: PILGRIM_CAMP.x - 330, y: PILGRIM_CAMP.y - 220 },
  { x: PILGRIM_CAMP.x + 360, y: PILGRIM_CAMP.y - 180 },
  { x: PILGRIM_CAMP.x + 40, y: PILGRIM_CAMP.y + 300 },
];
/** 버들밭의 사냥개 우두머리와 따르는 부식의 추적자 (단계 8 동안) */
export const HOUND_PACK: ReadonlyArray<{ key: 'ashen-hound' | 'corrosion-tracker'; x: number; y: number }> = [
  { key: 'ashen-hound', x: ASHEN_PATCH.x, y: ASHEN_PATCH.y - 60 },
  { key: 'corrosion-tracker', x: ASHEN_PATCH.x - 220, y: ASHEN_PATCH.y + 120 },
  { key: 'corrosion-tracker', x: ASHEN_PATCH.x + 240, y: ASHEN_PATCH.y + 160 },
];
/** 사냥개 무리의 레벨: 사냥개는 3장에서 가장 위험한 일반 적이다 */
export const HOUND_LEVEL = 15;
export const PILGRIM_RAIDER_LEVEL = 14;

/** 퀘스트 단계에 따라 맵에 더 나오는 몬스터와 그 레벨 */
export function chapterThreeSpawns(state: QuestState, map: MapId): Array<MapEnemySpawn & { level: number }> {
  const step = whiteFlowerStep(state);
  if (step === undefined) return [];
  if (map === 'river-road' && step === 2) return PILGRIM_RAIDERS.map(p => ({ key: 'shoal-glider', ...p, level: PILGRIM_RAIDER_LEVEL }));
  // 우두머리를 쓰러뜨리면 무리는 더 나오지 않는다(도나에게 "쓰러뜨렸어요"라고 알린다).
  if (map === 'willow-field' && step === 8) return HOUND_PACK.map(p => ({ ...p, level: HOUND_LEVEL }));
  return [];
}

/**
 * 이 처치를 퀘스트에 셀지. 단계 2의 미끄럼이는 순례자를 둘러싼 무리(pilgrimRaider)만 센다:
 * 강가 길에 원래 사는 미끄럼이를 잡아 단계가 넘어가면, 순례자가 아직 둘러싸인 채 까치 이야기를 하게 된다.
 */
export function chapterThreeKillCounts(state: QuestState, map: MapId, kind: string | undefined, pilgrimRaider: boolean): boolean {
  return pilgrimRaider || !(map === 'river-road' && kind === 'shoal-glider' && whiteFlowerStep(state) === 2);
}

/** 이 맵에서 나올 수 있는 3장 단계 몬스터 전부 (미리 불러 둔다) */
export function chapterThreeSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map === 'river-road') return [{ key: 'shoal-glider', ...PILGRIM_RAIDERS[0] }];
  if (map === 'willow-field') return HOUND_PACK.map(p => ({ ...p }));
  return [];
}

// ---------------------------------------------------------------- 살펴보는 자리

export type ChapterThreeSpot = 'ford-footprints' | 'white-flower-mark';

const SPOTS: ReadonlyArray<{ step: number; map: MapId; at: Interactable }> = [
  { step: 0, map: 'river-road', at: { id: 'story-ford-footprints', ...FORD_FOOTPRINTS, radius: 110, markerHeight: 90 } },
  { step: 1, map: 'river-road', at: { id: 'story-white-flower-mark', x: WHITE_FLOWER_STONE.x - 40, y: WHITE_FLOWER_STONE.y + 30, radius: 110, markerHeight: 150 } },
];

/** 지금 단계에서 살펴볼 자리 */
export function chapterThreeSpots(state: QuestState, map: MapId): Interactable[] {
  const progress = state[WHITE_FLOWER_QUEST];
  if (progress?.status !== 'active') return [];
  return SPOTS.filter(s => s.map === map && s.step === (progress.step ?? 0)).map(s => s.at);
}

const joan = (text: string): DialogueLine => ({ speaker: '조안', portrait: 'joan', text });
const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const narrate = (text: string): DialogueLine => ({ speaker: '바위 여울', text });

export const CHAPTER_THREE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-ford-footprints': [
    narrate('물살이 얕게 바위를 핥는 여울. 큰 짐승 발자국이 물가까지 이어지다가, 물속으로 들어가 사라졌다.'),
    joan('바닥 돌마다 이끼가 끼어서 발 디딜 데가 없어. …건너편은 바위 고원이야. 물은 얕아도 저 벽은 짐승이나 기어오르지 사람은 못 올라.'),
    joan('사람 다리로는 며칠을 돌아가야 해. …미안, 거기까지는 길을 몰라.'),
    hero('(또 끊겼다. 하지만 발자국은 아직 새것이야.)'),
    joan('이 지류 따라 조금만 더 올라가면 버들목 나루터야. 거기까지만 안내해 줄게. 그 전에, 여울가를 좀 더 둘러보자.'),
  ],
  'story-white-flower-mark': [
    narrate('여울가 이끼 낀 바위에 흰 꽃 하나가 새겨져 있다. 꽃잎 다섯 장, 끝이 둥글다.'),
    joan('순례자 표식이야. 나루에도 가끔 이걸 지팡이에 단 사람들이 지나갔어.'),
    hero('이 길을 오가는 사람들이 있다는 거네. …저쪽 풀밭에서 무슨 소리가 나.'),
    joan('비명이야! 사람들이 마물한테 둘러싸였어. 가자!'),
  ],
};

// ---------------------------------------------------------------- 평소 대사

const enok = (text: string): DialogueLine => ({ speaker: '에녹', text });
const basque = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });
const dona = (text: string): DialogueLine => ({ speaker: '도나', portrait: 'dona', text });
const arin = (text: string): DialogueLine => ({ speaker: '아린', portrait: 'arin', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'willow-innkeeper', text });

/** 퀘스트와 상관없이 말을 걸었을 때 (3장 사람만) */
export function chapterThreeDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = whiteFlowerStep(state) ?? -1;
  switch (npc) {
    case 'enok': return [enok(step <= 2 ? '조심하세요! 저 마물들이 우리를 둘러쌌어요!' : '지팡이들을 저 까치들이 물고 갔어요. 강가 자갈 둑 쪽이에요.')];
    case 'pilgrim-a': case 'pilgrim-b':
      return [{ speaker: '순례자', text: step <= 2 ? '어머니 아우레아시여… 제발 저 마물들을 물리쳐 주세요.' : '흰 꽃의 치유사님이 계신 곳까지는 아직 멀었어요. 그래도 걸어가야지요.' }];
    case 'basque': return [basque(step >= 6 ? '뱃사공들 돌아오면 물어봐 두리다. 소식이 오면 역참에 남겨 두겠소.' : '버들목 역참이오. 편지든 소문이든 여기 다 모이지.')];
    case 'dona': return [dona('아린이 또 뛰어다니네요. 다 나은 뒤로 하루도 가만있질 않아요.')];
    case 'arin': return [arin('내 손등 봤어? 꽃 자국! 다 낫고 나면 이렇게 남는대!')];
    case 'willow-innkeeper': return [innkeeper(chapterThreeMainOneDone(state) ? '방은 늘 비워 두었소. 쉬어 가시오.' : '버들목 여관이오. 강바람에 지친 몸 쉬어 가기엔 여기가 제일이지.')];
    default: return undefined;
  }
}

/**
 * 버들목 여관 주인에게 쉬어 갈 수 있는지: 버들목에 닿은 뒤(역참의 바스크 단계)부터.
 * 버들밭의 사냥개에게 쓰러져도 강 건너 나루까지 돌아가지 않게 한다. 마지막 단계(하룻밤)에서는 퀘스트 대화가 먼저 끝나 묻지 않는다.
 */
export function willowInnRestOpen(state: QuestState): boolean {
  const step = whiteFlowerStep(state);
  return step !== undefined && step >= 5;
}
