import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestId, QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId, MapEnemySpawn, Point } from '../world/maps.ts';
import type { NpcDef } from '../world/npcs.ts';
import { WHITE_FLOWER_STONE } from '../world/riverRoad.ts';
import { ASHEN_PATCH } from '../world/willowField.ts';
import { ARIN_POT, WILLOW_WELL } from '../world/willowVillage.ts';
import { FURROW_CREEPERS, POND_FROM_BACKWOOD, SNARE_LINE, SNARE_SPOTS } from '../world/pondVillage.ts';
import { CREEPER_TRAIL, SPRING, SPRING_ARENA, SPRING_OUTLETS, SPRING_SHORE } from '../world/pondBackwood.ts';

/**
 * 3장 서브 퀘스트 둘 (docs/story-chapter3.md "서브 퀘스트 (2개)"):
 *  - 「아린의 화분」(arin-flowerpot): 버들목 → 버들밭 → 강가 길 → 버들목. 메인 2 「강 끝의 약속」을 마친 뒤.
 *  - 「카야의 덫」(kaya-snares): 연못골 → 연못골 뒷숲, 카야와 함께. 메인 3 「시들지 않는 정원」을 마친 뒤.
 * 퀘스트 정의는 story/quests.ts. 사람 배치·살펴보는 자리·단계 몬스터·처치 세기는 story/chapterThree.ts가 이 모듈을 불러 합친다
 * (이 모듈은 chapterThree.ts를 불러오지 않는다: 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 *
 * Phaser를 쓰지 않아 tools/chapter-three-sides.test.mjs가 직접 불러 검사한다.
 */

export const ARIN_QUEST = 'arin-flowerpot' as const;
export const SNARE_QUEST = 'kaya-snares' as const;

function stepOf(state: QuestState, id: QuestId): number | undefined {
  const progress = state[id];
  if (!progress) return undefined;
  return progress.status === 'done' ? Infinity : progress.step ?? 0;
}

/**
 * 「아린의 화분」의 단계:
 *  0 도나 · 1 아린의 꽃삽 (꽃 자국의 약속)
 *  2 아린이 다친 자리 · 3 미끄럼이 셋 · 4 잿빛이 번진 꽃 (버들밭의 흰 꽃)
 *  5 바스크 · 6 표식 돌 둘레의 흰 꽃 · 7 꽃삽을 문 까치 둘 · 8 흰 꽃 캐기 (여울가의 꽃, 중간 보상)
 *  9 아린과 화분에 심기 · 10 도나 · 11 우물물 · 12 아린 (그날 밤이 지나 아침으로) · 13 아린의 그림 · 14 바스크 (리네아 언니에게)
 */
export function arinStep(state: QuestState): number | undefined {
  return stepOf(state, ARIN_QUEST);
}

/** 아린의 화분: 꽃을 심은 뒤(단계 9를 마친 뒤)부터 도나의 집 앞에 놓인다. 아침(단계 13)부터 꽃이 고개를 든다. */
export function arinPot(state: QuestState): 'drooping' | 'upright' | undefined {
  const step = arinStep(state);
  if (step === undefined || step < 10) return undefined;
  return step >= 13 ? 'upright' : 'drooping';
}

/**
 * 「카야의 덫」의 단계:
 *  0 오델 · 1 끊긴 덫줄 (남은 덩굴)
 *  2 덫에 묶인 덩굴이 넷 · 3 카야 (덫 자리로)
 *  4 덩굴이 자국 · 5 막힌 샘터 · 6 샘터 버티기 (숲 아래 샘터, 중간 보상)
 *  7 서쪽 물꼬 · 8 동쪽 물꼬 (아침으로) · 9 모닥불 곁의 카야 (물을 돌려보내다)
 */
export function snareStep(state: QuestState): number | undefined {
  return stepOf(state, SNARE_QUEST);
}

/** 연못골 뒷숲에 들어갈 수 있는지: 「카야의 덫」을 받은 뒤부터 */
export function backwoodOpen(state: QuestState): boolean {
  return snareStep(state) !== undefined;
}

/** 뒷숲에서 카야가 함께 싸우는지 (덩굴이 자국을 따라갈 때부터 물꼬를 다 틀 때까지) */
export function kayaInBackwood(state: QuestState, map: MapId): boolean {
  const step = snareStep(state);
  return map === 'pond-backwood' && step !== undefined && step >= 4 && step <= 8;
}

/** 밭고랑의 덫 자리 셋이 놓여 있는지 (덫에 묶인 덩굴이를 잡는 단계) */
export function snaresSet(state: QuestState, map: MapId): boolean {
  return map === 'pond-village' && snareStep(state) === 2;
}

/** 샘터의 덩굴이 무리를 버틸 차례인지 (뒷숲, 단계 6) */
export function springHoldoutActive(state: QuestState, map: MapId): boolean {
  return map === 'pond-backwood' && snareStep(state) === 6;
}

/** 물꼬를 텄는지 (그리기: 막힌 물풀이 걷히고 개울로 물이 흐른다) */
export function outletOpen(state: QuestState, id: 'west' | 'east'): boolean {
  return (snareStep(state) ?? -1) > (id === 'west' ? 7 : 8);
}

/** 서브의 일을 하는 동안 뒷숲에서 쓰러지면 연못골 북쪽 숲길 입구에서 다시 일어난다 */
export function backwoodRestart(state: QuestState): Point | undefined {
  const step = snareStep(state);
  return step !== undefined && step >= 4 && step <= 8 ? { ...POND_FROM_BACKWOOD } : undefined;
}

// ---------------------------------------------------------------- 사람

/** 「카야의 덫」 동안 카야가 서는 자리 (연못골). 단계 1~3은 덫줄을 친 북쪽 숲 가장자리, 4~8은 뒷숲에 함께 가 있다. */
export const KAYA_AT_NORTH: Point = { x: 1240, y: 650 };

/**
 * 연못골의 카야 자리: undefined면 메인 3이 정한 자리(모닥불 곁), null이면 연못골에 없다(뒷숲에서 함께 싸운다).
 */
export function kayaPondSpot(state: QuestState): Point | null | undefined {
  const step = snareStep(state);
  if (step === undefined || step === 0 || step === Infinity || step >= 9) return undefined;
  if (step <= 3) return KAYA_AT_NORTH;
  return null;
}

/** 카야가 뒷숲으로 앞서 걸어가는 길 (단계 4가 되면 북쪽 숲길로 사라진다) */
export const KAYA_TO_BACKWOOD: readonly Point[] = [{ x: 1100, y: 420 }, { x: 980, y: 170 }];

// ---------------------------------------------------------------- 몬스터

export const ARIN_GLIDER_LEVEL = 15;
export const ARIN_MAGPIE_LEVEL = 15;
export const SNARE_CREEPER_LEVEL = 16;
export const SPRING_CREEPER_LEVEL = 16;
export const SPRING_KEEPER_LEVEL = 17;

/** 버들밭: 잿빛이 번진 흰 꽃 무더기 둘레로 미끄러져 오는 여울 미끄럼이 셋 (단계 3) */
export const ARIN_GLIDERS: readonly Point[] = [
  { x: ASHEN_PATCH.x - 330, y: ASHEN_PATCH.y + 220 }, { x: ASHEN_PATCH.x + 360, y: ASHEN_PATCH.y + 180 }, { x: ASHEN_PATCH.x + 60, y: ASHEN_PATCH.y + 360 },
];
/** 강가 길: 꽃삽을 물고 달아난 물빛 까치 둘 (단계 7) */
export const ARIN_MAGPIES: readonly Point[] = [
  { x: WHITE_FLOWER_STONE.x - 380, y: WHITE_FLOWER_STONE.y + 260 }, { x: WHITE_FLOWER_STONE.x + 340, y: WHITE_FLOWER_STONE.y + 300 },
];

/** 덫이 묶은 적을 붙잡아 두는 시간 (ms). 카야가 싸우며 놓는 덫보다 길다: 시온이 몰아서 친다. */
export const SNARE_BIND_MS = 2600;
/** 걸린 덫이 다시 놓이기까지 (ms) */
export const SNARE_REARM_MS = 1800;
/** 밭고랑 덫 자리의 크기 (타원 반지름) */
export const SNARE_RADIUS = { x: 58, y: 28 } as const;

/** 샘터에서 밀려 올라오는 덩굴이 무리 셋. 마지막 차례에는 샘물을 머금은 수로지기 하나가 함께 일어선다. */
export interface SpringWaveFoe { key: 'pondweed-creeper' | 'channel-keeper'; x: number; y: number; level: number }
export const SPRING_WAVES: readonly (readonly SpringWaveFoe[])[] = [
  [
    { key: 'pondweed-creeper', x: SPRING_ARENA.x - 300, y: SPRING_ARENA.y - 120, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x + 300, y: SPRING_ARENA.y - 120, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x, y: SPRING_ARENA.y - 150, level: SPRING_CREEPER_LEVEL },
  ],
  [
    { key: 'pondweed-creeper', x: SPRING_ARENA.x - 380, y: SPRING_ARENA.y - 40, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x + 380, y: SPRING_ARENA.y - 40, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x - 170, y: SPRING_ARENA.y - 140, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x + 170, y: SPRING_ARENA.y - 140, level: SPRING_CREEPER_LEVEL },
  ],
  [
    { key: 'channel-keeper', x: SPRING_ARENA.x, y: SPRING_ARENA.y - 120, level: SPRING_KEEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x - 340, y: SPRING_ARENA.y - 90, level: SPRING_CREEPER_LEVEL },
    { key: 'pondweed-creeper', x: SPRING_ARENA.x + 340, y: SPRING_ARENA.y - 90, level: SPRING_CREEPER_LEVEL },
  ],
];
/** 한 무리를 다 쓰러뜨린 뒤 다음 무리가 올라오기까지 (ms, 게임 시계) */
export const SPRING_WAVE_GAP_MS = 1600;

/** 다음 무리: 지금 무리를 다 쓰러뜨렸으면 다음 차례, 셋을 다 버텼으면 'done' */
export function nextSpringWave(wave: number, aliveInWave: number): number | 'done' | undefined {
  if (aliveInWave > 0) return undefined;
  return wave + 1 >= SPRING_WAVES.length ? 'done' : wave + 1;
}

/** 단계 몬스터. respawn이면 쓰러져도 다시 나온다(덫 사냥: 묶이지 않은 채 쓰러뜨리면 세지 않으므로 사냥감이 떨어지지 않게). */
export type SideSpawn = MapEnemySpawn & { level: number; id: string; respawn?: boolean };

export function sideSpawns(state: QuestState, map: MapId): SideSpawn[] {
  const arin = arinStep(state);
  if (map === 'willow-field' && arin === 3) return ARIN_GLIDERS.map((p, i) => ({ key: 'shoal-glider', ...p, level: ARIN_GLIDER_LEVEL, id: `arin-glider-${i}` }));
  if (map === 'river-road' && arin === 7) return ARIN_MAGPIES.map((p, i) => ({ key: 'water-magpie', ...p, level: ARIN_MAGPIE_LEVEL, id: `arin-magpie-${i}` }));
  if (snaresSet(state, map)) return FURROW_CREEPERS.map((p, i) => ({ key: 'pondweed-creeper', ...p, level: SNARE_CREEPER_LEVEL, id: `snare-creeper-${i}`, respawn: true }));
  return [];
}

/** 이 맵에서 나올 수 있는 서브 단계 몬스터 전부 (미리 불러 둔다) */
export function sideSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  if (map === 'willow-field') return [{ key: 'shoal-glider', ...ARIN_GLIDERS[0]! }];
  if (map === 'river-road') return [{ key: 'water-magpie', ...ARIN_MAGPIES[0]! }];
  if (map === 'pond-village') return [{ key: 'pondweed-creeper', ...FURROW_CREEPERS[0]! }];
  if (map === 'pond-backwood') return SPRING_WAVES.flat().filter((f, i, all) => all.findIndex(o => o.key === f.key) === i).map(({ key, x, y }) => ({ key, x, y }));
  return [];
}

/**
 * 서브의 처치 목표가 이 처치를 세는지 (false면 세지 않는다).
 *  - 버들밭의 미끄럼이(단계 3), 강가 길의 까치(단계 7): 꽃 둘레에 나온 무리(storyFoe)만 센다. 맵에 원래 사는 무리는 세지 않는다.
 *  - 밭고랑의 덩굴이(카야의 덫 단계 2): 덫에 묶여 있을 때 쓰러뜨려야 센다.
 */
export function sideKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean, trapBound: boolean): boolean {
  const arin = arinStep(state);
  if (map === 'willow-field' && kind === 'shoal-glider' && arin === 3) return storyFoe;
  if (map === 'river-road' && kind === 'water-magpie' && arin === 7) return storyFoe;
  if (map === 'pond-village' && kind === 'pondweed-creeper' && snareStep(state) === 2) return trapBound;
  return true;
}

// ---------------------------------------------------------------- 살펴보는 자리

export type SideSpot = 'arin-hurt-spot' | 'ashen-flowers' | 'mark-stone-flowers' | 'dig-white-flower' | 'willow-well'
  | 'snare-line' | 'creeper-trail' | 'choked-spring' | 'outlet-west' | 'outlet-east';

/** 잿빛이 번진 흰 꽃 무더기 (아린이 다친 자리 곁) */
export const ASHEN_FLOWERS: Point = { x: ASHEN_PATCH.x - 210, y: ASHEN_PATCH.y - 70 };
/** 표식 돌 둘레의 흰 꽃 (표식 돌 왼쪽 앞) */
const STONE_FLOWERS: Point = { x: WHITE_FLOWER_STONE.x - 150, y: WHITE_FLOWER_STONE.y + 90 };

const SPOTS: ReadonlyArray<{ quest: QuestId; step: number; map: MapId; at: Interactable }> = [
  { quest: ARIN_QUEST, step: 2, map: 'willow-field', at: { id: 'story-arin-hurt-spot', x: ASHEN_PATCH.x, y: ASHEN_PATCH.y + 110, radius: 120, markerHeight: 100 } },
  { quest: ARIN_QUEST, step: 4, map: 'willow-field', at: { id: 'story-ashen-flowers', ...ASHEN_FLOWERS, radius: 110, markerHeight: 90 } },
  { quest: ARIN_QUEST, step: 6, map: 'river-road', at: { id: 'story-mark-stone-flowers', ...STONE_FLOWERS, radius: 110, markerHeight: 90 } },
  { quest: ARIN_QUEST, step: 8, map: 'river-road', at: { id: 'story-dig-white-flower', ...STONE_FLOWERS, radius: 110, markerHeight: 90 } },
  { quest: ARIN_QUEST, step: 11, map: 'willow-village', at: { id: 'story-willow-well', x: WILLOW_WELL.x, y: WILLOW_WELL.y + 70, radius: 110, markerHeight: 150 } },
  { quest: SNARE_QUEST, step: 1, map: 'pond-village', at: { id: 'story-snare-line', ...SNARE_LINE, radius: 110, markerHeight: 110 } },
  { quest: SNARE_QUEST, step: 4, map: 'pond-backwood', at: { id: 'story-creeper-trail', ...CREEPER_TRAIL, radius: 120, markerHeight: 90 } },
  { quest: SNARE_QUEST, step: 5, map: 'pond-backwood', at: { id: 'story-choked-spring', ...SPRING_SHORE, radius: 120, markerHeight: 110 } },
  { quest: SNARE_QUEST, step: 7, map: 'pond-backwood', at: { id: 'story-outlet-west', x: SPRING_OUTLETS.west.x, y: SPRING_OUTLETS.west.y + 70, radius: 110, markerHeight: 110 } },
  { quest: SNARE_QUEST, step: 8, map: 'pond-backwood', at: { id: 'story-outlet-east', x: SPRING_OUTLETS.east.x, y: SPRING_OUTLETS.east.y + 70, radius: 110, markerHeight: 110 } },
];

export const SIDE_SPOT_LABELS: Record<string, string> = {
  'story-arin-hurt-spot': '◆ 아린이 다친 자리',
  'story-ashen-flowers': '◆ 흰 꽃 무더기',
  'story-mark-stone-flowers': '◆ 표식 돌 둘레의 흰 꽃',
  'story-dig-white-flower': '◆ 흰 꽃 캐기',
  'story-willow-well': '◆ 마을 우물',
  'story-snare-line': '◆ 카야의 덫줄',
  'story-creeper-trail': '◆ 덩굴이 자국',
  'story-choked-spring': '◆ 막힌 옛 샘',
  'story-outlet-west': '◆ 서쪽 물꼬',
  'story-outlet-east': '◆ 동쪽 물꼬',
};

export function sideSpots(state: QuestState, map: MapId): Interactable[] {
  return SPOTS.filter(s => {
    const progress = state[s.quest];
    return s.map === map && progress?.status === 'active' && s.step === (progress.step ?? 0);
  }).map(s => s.at);
}

/** 밭고랑에 놓인 덫 자리 (그리기와 묶기) */
export function snareTraps(state: QuestState, map: MapId): readonly Point[] {
  return snaresSet(state, map) ? SNARE_SPOTS : [];
}

// ---------------------------------------------------------------- 대사

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string): DialogueLine => ({ speaker, text });
const kaya = (text: string): DialogueLine => ({ speaker: '카야', text });

export const SIDE_INSPECTIONS: Record<string, DialogueLine[]> = {
  // 「아린의 화분」 · 2 버들밭의 흰 꽃
  'story-arin-hurt-spot': [
    scene('버들밭', '잿빛으로 바랜 풀밭 한가운데 큰 그루터기가 있다. 그 둘레에 흰 꽃 무더기가 피어 있다.'),
    scene('버들밭', '가까이 보니 꽃잎마다 잿빛 반점이 번져 있다. 아린의 팔에 번졌다던 그 빛깔이다.'),
    hero('(사냥개들은 사라졌는데… 땅에는 아직 남아 있구나. 리네아의 손등처럼.)'),
    scene('버들밭', '풀숲이 출렁인다. 물기를 머금은 미끄럼이 셋이 꽃 무더기 둘레로 미끄러져 온다.'),
  ],
  'story-ashen-flowers': [
    scene('버들밭', '꽃삽을 흙에 대자 뿌리가 맥없이 부스러진다. 잿빛이 뿌리까지 스며 있다.'),
    hero('이건 못 가져가. 화분에 옮겨도 곧 시들 거야.'),
    hero('(아린한테 시든 꽃을 줄 수는 없어. 역참의 바스크 씨라면 강가 소문을 알지도 몰라.)'),
  ],
  // · 3 여울가의 꽃
  'story-mark-stone-flowers': [
    scene('여울가', '흰 꽃이 새겨진 표식 돌 둘레에 작은 흰 꽃들이 무리 지어 피어 있다. 잿빛 하나 없이 맑다.'),
    hero('여기 있다. 꽃잎 다섯 장… 돌에 새긴 표식이랑 똑같아.'),
    scene('여울가', '꽃삽을 꺼내 무릎을 꿇는 순간, 물방울 깃을 단 까치 둘이 날아들어 반짝이는 꽃삽을 낚아챘다.'),
    hero('앗, 아린의 꽃삽!'),
  ],
  'story-dig-white-flower': [
    scene('여울가', '되찾은 꽃삽으로 흙을 둥글게 파, 흰 꽃 한 포기를 뿌리째 떠냈다. 젖은 흙이 뿌리를 꼭 감싸고 있다.'),
    hero('이 정도면 버들목까지 버티겠지. 아린한테 가자.'),
  ],
  // · 4 리네아 언니에게
  'story-willow-well': [
    scene('버들목 우물', '두레박을 내려 맑은 우물물을 길었다. 아린이 맡긴 작은 물뿌리개에 가득 담는다.'),
  ],
  // 「카야의 덫」 · 1 남은 덩굴
  'story-snare-line': [
    scene('마을 북쪽 숲 가장자리', '나무 사이에 매어 둔 덫줄 두 가닥이 끊겨 늘어져 있다. 끊긴 자리마다 물풀 가닥이 엉겨 있다.'),
    scene('마을 북쪽 숲 가장자리', '젖은 자국이 숲 쪽에서 내려와 밭고랑으로 이어진다.'),
    kaya('봐. 숲에서 내려와. 매일 밤 같은 길로.'),
    kaya('줄로는 안 돼. 덫을 놓고 몰아서 잡자. 밭고랑에 덫 자리 셋을 만들어 둘게.'),
    kaya('덩굴이는 맞으면 몸을 풀어 흩어졌다가 다시 뭉쳐. 덫에 묶여 굳어 있을 때 쳐야 제대로 끝나.'),
    kaya('난 여기서 숲 쪽 길목을 막을게. 넌 밭에서 놈들을 덫 쪽으로 몰아.'),
  ],
  // · 3 숲 아래 샘터
  'story-creeper-trail': [
    scene('연못골 뒷숲', '숲길 위로 젖은 물풀 자국이 굵게 이어진다. 흙이 길게 파였다.'),
    kaya('하나가 아니야. 여럿이 같은 길로 오르내렸어. 샘터 쪽이야.'),
  ],
  'story-choked-spring': [
    scene('옛 샘터', '돌 테두리 안에 물이 가득 고여 있다. 물풀이 뭉쳐 물꼬 두 곳을 꽉 막아, 물이 빠질 데가 없다.'),
    scene('옛 샘터', '고인 물속에서 물풀 덩어리가 천천히 부풀어 오른다. 하나, 둘… 수가 많다.'),
    kaya('고인 물이 놈들을 키우고 있어. 물이 흐르면 못 뭉칠 거야.'),
    kaya('물꼬를 트려면 저것들부터 치워야 해. 올라온다, 시온!'),
  ],
  // · 4 물을 돌려보내다 (동쪽 물꼬를 트면 아침으로 넘어간다)
  'story-outlet-west': [
    scene('서쪽 물꼬', '물풀 뭉치를 칼로 끊어 걷어 내자 막혔던 물이 콸콸 쏟아져 숲 아래 개울로 흘러간다.'),
    kaya('하나. 동쪽도 트자.'),
  ],
  'story-outlet-east': [
    scene('동쪽 물꼬', '두 번째 물꼬가 트이자 샘의 물이 천천히 낮아졌다. 고여 있던 물이 다시 흐르기 시작한다.'),
    scene('옛 샘터', '덜 뭉친 물풀 덩어리들이 흐르는 물에 풀어져 개울 아래로 떠내려간다.'),
    kaya('…흐른다. 이제 뭉칠 데가 없어.'),
    kaya('내려가자. 오늘 밤은 내가 불 지킬게.'),
  ],
};

/** 퀘스트와 상관없이 말을 걸었을 때, 서브가 바꾸는 대사 (없으면 undefined) */
export function sideDialogue(npc: string, state: QuestState): DialogueLine[] | undefined {
  if (npc === 'arin' && state[ARIN_QUEST]?.status === 'done') {
    return [{ speaker: '아린', portrait: 'arin', text: '형, 꽃 아직 잘 있어! 매일 아침 우물물 줘. 반점 언니도 그림 받았을까?' }];
  }
  if (npc === 'kaya' && state[SNARE_QUEST]?.status === 'done') {
    return [kaya('샘터 물은 잘 흐르고 있어. 밭고랑도 조용하고. 깃털, 잃어버리지 마.')];
  }
  return undefined;
}

/** 덫 자리의 위치가 걸을 수 있는 곳인지 등을 검사할 때 쓰는 점들 (테스트) */
export const SIDE_POINTS = { ARIN_POT, WILLOW_WELL, SNARE_LINE, KAYA_AT_NORTH, SPRING } as const;
