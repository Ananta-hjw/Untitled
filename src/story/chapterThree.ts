import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, MapEnemySpawn, Point } from '../world/maps.ts';
import type { NpcDef, NpcId } from '../world/npcs.ts';
import { FORD_FOOTPRINTS, PILGRIM_CAMP, WHITE_FLOWER_STONE } from '../world/riverRoad.ts';
import { ASHEN_PATCH } from '../world/willowField.ts';
import { WILLOW_DOCK_END } from '../world/willowVillage.ts';

/**
 * 3장 메인 1 「흰 꽃 표식」·메인 2 「강 끝의 약속」 (docs/story-chapter3.md): 사람 배치, 살펴보는 자리, 단계별 몬스터, 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'white-flower-mark'·'river-end-promise'. 2장 함수들(story/chapterTwo.ts)이 3장 맵에서 이 모듈을 부른다.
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

/** 3장 메인 1을 마쳤는지 */
export function chapterThreeMainOneDone(state: QuestState): boolean {
  return state[WHITE_FLOWER_QUEST]?.status === 'done';
}

export const RIVER_END_QUEST = 'river-end-promise' as const;

/**
 * 「강 끝의 약속」의 단계:
 *  0 강길 끝 나루터까지 걷기 · 1 조안과의 대화 (중간 보상, 조안이 떠난다)
 *  2 바스크 (편지 묶음) · 3 리네아의 편지 · 4 에일라의 쪽지 · 5 페른의 쪽지
 *  6 렌 (지도값, 수확제 이야기) · 7 렌에게 지도 사기 · 8 바스크 (연못골 소식)
 */
export function riverEndStep(state: QuestState): number | undefined {
  const progress = state[RIVER_END_QUEST];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/** 3장 메인 2를 마쳤는지 (그 뒤의 이야기는 아직 없다) */
export function chapterThreeMainTwoDone(state: QuestState): boolean {
  return state[RIVER_END_QUEST]?.status === 'done';
}

/** 조안이 동료에서 빠졌는지: 강길 끝 나루터에 닿은 뒤(단계 1)부터. 단계 1에는 나루터에 서 있고, 그 뒤로는 나루로 돌아간다. */
export function joanLeftParty(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 1;
}

/** 조안이 물안개 나루에 돌아가 있는지 (나루터에서 헤어진 뒤): 동쪽 강변으로 가는 배터 곁의 단골이 된다. */
export function joanBackAtFerry(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 2;
}

/** 렌의 큰 길 지도를 샀는지: 월드맵에 남동쪽 길(순례자 길 · 연못골)이 표시된다. */
export function renMapBought(state: QuestState): boolean {
  return (riverEndStep(state) ?? -1) >= 8;
}

// ---------------------------------------------------------------- 사람

export type WillowResidentId = 'basque' | 'arin' | 'dona' | 'willow-innkeeper';
export type PilgrimId = 'pilgrim-a' | 'pilgrim-b';
export type ChapterThreeNpcId = 'enok' | PilgrimId | 'ren' | WillowResidentId;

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

/**
 * 지도장수 렌 (정체는 라젠, docs/story-chapter3.md "지도장수 렌"): 역참 마당, 역참 문 오른쪽의 빈터.
 * 평범한 여행자 차림의 라젠 그림을 쓴다. 편지 묶음이 닿은 날(단계 2)부터 지도를 판 뒤 떠날 때까지(단계 7) 있다.
 */
export const REN: NpcDef = { id: 'ren', visualSkin: 'razen', name: '렌', role: '떠돌이 지도장수', x: 1120, y: 1090, height: 150, dialogue: 'npc-ren', facing: 'down-left' };
/** 지도를 판 렌은 서쪽 강가 길로 걸어 나간다(다음 역참으로). */
export const REN_LEAVE_PATH: readonly Point[] = [{ x: 1120, y: 1600 }, { x: 90, y: 1600 }];
/** 강길 끝 나루터: 조안이 잔교 끝에 서고, 시온은 그 앞에서 살펴본다 */
export const JOAN_DOCK: Point = { x: 4140, y: 1590 };
const JOAN_AT_DOCK: NpcDef = { id: 'joan', name: '조안', role: '에반의 딸', ...JOAN_DOCK, height: 142, dialogue: 'npc-joan', facing: 'left' };
/** 나루로 돌아간 조안: 물안개 나루 아래 선착장, 동쪽 강변으로 가는 배터 곁 */
export const JOAN_FERRY_DOCK: Point = { x: 3000, y: 2120 };
export const JOAN_AT_FERRY: NpcDef = { id: 'joan', name: '조안', role: '나루의 뱃사공', ...JOAN_FERRY_DOCK, height: 142, dialogue: 'npc-joan', facing: 'right' };
/** 역참 안 카운터 앞 탁자: 편지 묶음을 읽는 자리 (실내 원화 좌표) */
export const LETTER_TABLE: Point = { x: 820, y: 640 };

/** 퀘스트 추적기·일지가 이름을 찾는 3장 사람들 */
export const CHAPTER_THREE_CAST: readonly NpcDef[] = [ENOK, ...PILGRIMS, BASQUE, DONA, ARIN, WILLOW_INNKEEPER, REN];

/** 렌이 역참 마당에 있는지 */
export function renInYard(state: QuestState): boolean {
  const step = riverEndStep(state);
  return step !== undefined && step >= 2 && step <= 7;
}

/** 3장 맵이면 그 맵의 사람들, 아니면 undefined (2장 배치를 그대로 쓴다) */
export function chapterThreeNpcs(state: QuestState, map: MapId): NpcDef[] | undefined {
  const step = whiteFlowerStep(state);
  if (map === 'river-road') {
    // 순례자들은 흰 꽃 표식을 본 뒤 풀밭에서 마물에 둘러싸여 있고, 에녹과 이야기를 마치면 연못골 쪽으로 떠난다.
    if (step === undefined || step < 2 || step > 4) return [];
    // 기존 에녹 시트에는 지팡이가 있다. 까치를 잡기 전에는 빈손 임시 그림을 쓴다.
    return [step === 4 ? ENOK : ENOK_WITHOUT_STAFF, ...PILGRIMS].map(n => ({ ...n }));
  }
  if (map === 'willow-village') {
    const riverEnd = riverEndStep(state);
    return [{ ...DONA }, { ...ARIN },
      ...(riverEnd === 1 ? [{ ...JOAN_AT_DOCK }] : []),
      ...(renInYard(state) ? [{ ...REN }] : [])];
  }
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

export type ChapterThreeSpot = 'ford-footprints' | 'white-flower-mark' | 'willow-dock' | 'linea-letter' | 'eila-note' | 'fern-note';

const SPOTS: ReadonlyArray<{ quest: QuestId; step: number; map: MapId; at: Interactable }> = [
  { quest: WHITE_FLOWER_QUEST, step: 0, map: 'river-road', at: { id: 'story-ford-footprints', ...FORD_FOOTPRINTS, radius: 110, markerHeight: 90 } },
  { quest: WHITE_FLOWER_QUEST, step: 1, map: 'river-road', at: { id: 'story-white-flower-mark', x: WHITE_FLOWER_STONE.x, y: WHITE_FLOWER_STONE.y + 60, radius: 110, markerHeight: 196 } },
  { quest: RIVER_END_QUEST, step: 0, map: 'willow-village', at: { id: 'story-willow-dock', ...WILLOW_DOCK_END, radius: 120, markerHeight: 120 } },
  { quest: RIVER_END_QUEST, step: 3, map: 'in-willow-station', at: { id: 'story-linea-letter', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
  { quest: RIVER_END_QUEST, step: 4, map: 'in-willow-station', at: { id: 'story-eila-note', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
  { quest: RIVER_END_QUEST, step: 5, map: 'in-willow-station', at: { id: 'story-fern-note', ...LETTER_TABLE, radius: 110, markerHeight: 110 } },
];

/** 살펴보는 자리 위에 띄우는 이름 (장면의 spotLabels) */
export const CHAPTER_THREE_SPOT_LABELS: Record<string, string> = {
  'story-willow-dock': '◆ 강길 끝 나루터',
  'story-linea-letter': '◆ 리네아의 편지',
  'story-eila-note': '◆ 에일라의 쪽지',
  'story-fern-note': '◆ 페른의 쪽지',
};

/** 지금 단계에서 살펴볼 자리 */
export function chapterThreeSpots(state: QuestState, map: MapId): Interactable[] {
  return SPOTS.filter(s => {
    const progress = state[s.quest];
    return s.map === map && progress?.status === 'active' && s.step === (progress.step ?? 0);
  }).map(s => s.at);
}

const joan = (text: string): DialogueLine => ({ speaker: '조안', portrait: 'joan', text });
const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const narrate = (text: string): DialogueLine => ({ speaker: '바위 여울', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const letter = (text: string): DialogueLine => ({ speaker: '리네아의 편지', portrait: 'linea', text });
const eilaNote = (text: string): DialogueLine => ({ speaker: '에일라의 쪽지', portrait: 'eila', text });
const fernNote = (text: string): DialogueLine => ({ speaker: '페른의 쪽지', portrait: 'fern', text });
const basqueSays = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });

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
  // 메인 2 · 1 강 끝의 약속: 조안이 삿대를 내려놓는다. 이 자리를 살펴보면 조안이 동료에서 빠져 잔교 끝에 선다.
  'story-willow-dock': [
    scene('강길 끝 나루터', '버들목의 강길은 작은 나루터에서 끝난다. 그 위로는 물살이 바위 협곡 사이로 하얗게 부서진다.'),
    joan('여기서부터는 바위 협곡이라 배도 길도 못 올라가. 내가 약속한 강길 안내는 여기까지야.'),
    scene('강길 끝 나루터', '조안이 잔교 끝으로 걸어가 삿대를 내려놓았다.'),
  ],
  // 메인 2 · 2 역참의 편지 (리네아의 부식 2단계)
  'story-linea-letter': [
    letter('시온에게. 나 리네아야. 에일라 선생님이 매일 일지를 쓰래서, 편지도 일지 쓰듯 써 볼게.'),
    letter('손끝이 둔한 날엔 세레나 아주머니가 증상 칸을 대신 적어 주셔. 창가 메모는 내 자리라 내가 써. 오늘은 참새 세 마리.'),
    letter('테온네 경비대가 매일 아침 집 앞을 지나가. 일부러 큰 소리로 인사하고 가. 시끄러워.'),
    scene('리네아의 편지', '끝 무렵, 글씨가 조금씩 흔들린다.'),
    letter('요즘 손끝이 좀 둔해. 그래서 글씨가 삐뚤어. 손등에 잿빛 점이 몇 개 생겼는데 에일라 선생님이 일지에 적어 두라고 하셨어.'),
    letter('걱정하지 마. 정말로.'),
    hero('(…잿빛 점. 아린의 팔에 번졌다던 것과 같은…)'),
  ],
  'story-eila-note': [
    scene('에일라의 쪽지', '편지 사이에 접힌 쪽지 한 장. 에일라의 단정한 글씨다.'),
    eilaNote('반점이 손끝까지 번졌어. 아직은 늦지 않아.'),
    eilaNote('아우레아의 교단이 있는 땅은 강 건너 남동쪽, 먼 고개 너머야. 창조의 권능을 가진 치유사를 찾아.'),
    eilaNote('그리고 떠날 때 당부한 검사 이야기도 잊지 마. 치유원 쪽에서 권하더라도 절대 응하면 안 돼.'),
    hero('(흰 꽃의 치유사… 에녹 씨가 말한 그분이라면.)'),
  ],
  'story-fern-note': [
    scene('페른의 쪽지', '맨 아래에 뭉툭한 글씨의 쪽지가 끼어 있다. 물안개 나루까지 편지를 실어 온 페른의 것이다.'),
    fernNote('사람을 찾으려면 라젠이라는 정보상이 제일 빠르다. 강 건너 역참들을 돈다더라. 값은 비싸다. 조심해.'),
    hero('바스크 씨, 라젠이라는 정보상을 아세요?'),
    basqueSays('이름은 들어 봤소. 본 사람은 없지만.'),
    scene('버들목 역참', '시온은 편지를 두 번 읽었다.'),
    hero('그 무리를 본 사람이 오면 소식 남겨 주세요. 그동안 저는 리네아에게 시간을 벌어 줄 사람을 찾아볼게요.'),
    basqueSays('그러리다. 길을 찾는다면 마당의 렌한테 지도부터 사시오. 그 편지 날라 온 친구요.'),
    hero('(답장은… 치유사를 찾고 나서 쓰자. 아직은 쓸 말이 없어.)'),
  ],
};

// ---------------------------------------------------------------- 평소 대사

const enok = (text: string): DialogueLine => ({ speaker: '에녹', text });
const basque = (text: string): DialogueLine => ({ speaker: '바스크', portrait: 'basque', text });
const dona = (text: string): DialogueLine => ({ speaker: '도나', portrait: 'dona', text });
const arin = (text: string): DialogueLine => ({ speaker: '아린', portrait: 'arin', text });
const innkeeper = (text: string): DialogueLine => ({ speaker: '여관 주인', portrait: 'willow-innkeeper', text });
const ren = (text: string): DialogueLine => ({ speaker: '렌', portrait: 'razen', text });

/** 퀘스트와 상관없이 말을 걸었을 때 (3장 사람만) */
export function chapterThreeDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const step = whiteFlowerStep(state) ?? -1;
  switch (npc) {
    case 'enok': return [enok(step <= 2 ? '조심하세요! 저 마물들이 우리를 둘러쌌어요!' : '지팡이들을 저 까치들이 물고 갔어요. 강가 자갈 둑 쪽이에요.')];
    case 'pilgrim-a': case 'pilgrim-b':
      return [{ speaker: '순례자', text: step <= 2 ? '어머니 아우레아시여… 제발 저 마물들을 물리쳐 주세요.' : '흰 꽃의 치유사님이 계신 곳까지는 아직 멀었어요. 그래도 걸어가야지요.' }];
    case 'basque': {
      if (chapterThreeMainTwoDone(state)) {
        return [basque('검은 무리 소식은 아직이오. 오면 연못골 역참 상자로도 보내 두리다.'),
          // 라젠 유대의 복선: 렌은 남의 지도는 공짜로 고쳐 준다(docs/story-chapter3.md 지도장수 렌).
          basque('렌 녀석, 떠나기 전에 내 낡은 지도를 공짜로 고쳐 놓고 갔소. 제 지도값은 꼬박꼬박 받으면서.')];
      }
      return [basque(step >= 6 ? '뱃사공들 돌아오면 물어봐 두리다. 소식이 오면 역참에 남겨 두겠소.' : '버들목 역참이오. 편지든 소문이든 여기 다 모이지.')];
    }
    case 'ren': {
      const riverEnd = riverEndStep(state) ?? -1;
      // 단계 2: 아직 편지를 받기 전이라 시온을 모르는 척한다(겉봉의 이름은 지도를 팔 때 처음 꺼낸다).
      if (riverEnd < 3) return [ren('낯선 얼굴이네. 역참에 강 건너에서 온 편지 묶음을 막 내려놨어. 받을 편지가 있으면 역참지기한테 물어봐.')];
      if (riverEnd < 6) return [ren('편지는 다 읽었어? 천천히 읽고 와. 지도가 필요하면 그때 보자고.')];
      return [ren('지도값은 150골드. 길 잃는 값보다는 싸다니까.')];
    }
    // 2장의 조안은 story/chapterTwo.ts가 정한다. 나루터에서 헤어진 뒤로는 나루의 동쪽 강변 배터 곁에 있다.
    case 'joan':
      if (!joanBackAtFerry(state)) return undefined;
      // 작별 때의 약속("강을 건널 땐 내가 노를 저어 줄게")을 지킨다.
      return [joan('왔구나, 시온! 동쪽 강변으로 건너가는 거지? 타, 내가 저어 줄게. 아빠가 손질해 둔 배라 튼튼해.'),
        joan('…시아는 아직이야? 서두르지 마. 강은 기다려 주지 않아도, 길은 기다려 줘.')];
    case 'dona': return [dona('아린이 또 뛰어다니네요. 다 나은 뒤로 하루도 가만있질 않아요.')];
    case 'arin': {
      // 렌이 역참 마당에 온 뒤로는 지도 귀퉁이 그림 이야기(라젠 유대 "지도 귀퉁이의 그림"의 복선: 물고기·새·나무)
      const riverEnd = riverEndStep(state) ?? -1;
      if (riverEnd >= 2) return [arin('역참 마당 지도 아저씨가 내 지도 귀퉁이에 물고기를 그려 줬어! 다른 애들은 새랑 나무를 받았대.')];
      return [arin('내 손등 봤어? 꽃 자국! 다 낫고 나면 이렇게 남는대!')];
    }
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

// ---------------------------------------------------------------- 렌의 지도값 (라젠 유대 "렌의 외상값"의 시작)

/** 큰 길 지도의 제값과, 수확제 이야기로 깎은 값. 깎아 준 나머지(REN_REMAINDER)를 마저 치를지 고른다. */
export const REN_FULL_PRICE = 300;
export const REN_HALF_PRICE = 150;
export const REN_REMAINDER = REN_FULL_PRICE - REN_HALF_PRICE;

/**
 * 렌에게 깎아 준 반값을 마저 치렀는지('paid') 고맙다고만 했는지('owed'). 퀘스트 저장과 따로 둔다.
 * 지금은 대사만 달라진다. 훗날 렌이 라젠이라는 것이 드러날 때, 'paid'면 유대 "렌의 외상값"이 바로 끝나고
 * 'owed'(또는 고르기 전에 앱이 꺼져 값이 없으면)면 그때 열려 마저 치를 수 있다(docs/story-chapter3.md 지도장수 렌).
 */
export const REN_DEBT_KEY = 'untitled-rpg.ren-debt';
export type RenDebt = 'paid' | 'owed';

export function parseRenDebt(raw: string | null): RenDebt | undefined {
  return raw === 'paid' || raw === 'owed' ? raw : undefined;
}

/**
 * 지도를 산 뒤 렌의 마지막 말: 나머지를 치렀는지에 따라, 끝은 같은 작별 인사.
 * 떠나기 전에 동전을 던져 길을 고른다(정체를 숨길 때는 성물 주사위 대신 평범한 동전, docs/story.md 여섯 유산의 형태).
 */
export function renFarewellLines(debt: RenDebt, canPay = true): DialogueLine[] {
  const farewell = [
    scene('역참 마당', '렌이 동전을 튕겨 손등으로 받았다.'),
    ren('앞면. 오늘은 강 아랫길이네. 이 녀석 말은 늘 맞거든.'),
    ren('또 보자, 로웬 친구. 길이 엇갈리는 건 잘 안 되더라고.'),
  ];
  if (debt === 'paid') {
    return [hero('깎아 주신 만큼은 따로 치를게요. 이야기 값으로 받기엔 너무 많아요.'),
      ren('…거참, 셈이 바른 친구네. 그럼 고맙게 받지. 이건 내가 기억해 둘게.'), ...farewell];
  }
  return [
    hero(canPay ? '고맙습니다. 이 지도, 잘 쓸게요.' : '고맙습니다. …나머지 값은 지금은 모자라요. 다음에 만나면 꼭 드릴게요.'),
    ren('고마우면 됐지. 남은 반값은… 그래, 언젠가 길에서 또 만나면 그때 받지 뭐.'), ...farewell,
  ];
}

// ---------------------------------------------------------------- 조안이 떠난 뒤

/** 동쪽 강변 숲길의 발자국 표지: 조안이 나루로 돌아간 뒤로는 시온 혼자 본다. 그 전에는 undefined(기본 대사). */
export function eastBankTrailDialogue(state: QuestState): DialogueLine[] | undefined {
  if (!joanLeftParty(state)) return undefined;
  return [hero('발톱 자국이 깊어. 강가 길 바위 여울까지 이어지다 물속으로 사라진 그 발자국이야.'),
    hero('(조안이 처음 짚어 준 자리. …이제 여기서부터는 혼자 간다.)')];
}
