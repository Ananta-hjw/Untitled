import type { DialogueLine } from './dialogues.ts';
import { HERO_NAME } from './dialogues.ts';
import type { QuestState } from './quests.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapEnemySpawn, MapId, Point } from '../world/maps.ts';
import type { NpcId } from '../world/npcs.ts';

/**
 * 4장 서브 1 「목검 하나」와 서브 2 「흩어진 이름」 (docs/story-chapter4.md "서브 퀘스트 (2개)"):
 * 단계, 살펴보는 자리, 단계 몬스터와 처치 규칙, 살펴보기 대사, 마친 뒤의 평소 대사.
 * 퀘스트 정의는 story/quests.ts의 'wooden-sword', 'scattered-names'. story/chapterFour.ts가 이 모듈을 불러 합친다
 * (이 모듈은 chapterFour.ts를 부르지 않는다. 서로 부르면 Node가 모듈을 읽는 순서에 걸린다).
 *
 * 두 서브는 행렬이 재너미 역참에 자리를 잡은 뒤(역참의 정보상 단계 5)부터 받고, 행렬이 역참을 떠나면(서리 수레 단계 1) 더는 받지 않는다.
 * 받은 뒤 마치지 않았으면 브람이 떠나기를 미룬다(서리 수레 단계 0의 waitWhile). 구한 사람들은 조사 대화에 붙인 장면 그림으로 보여 준다.
 *
 * Phaser를 쓰지 않아 tools/chapter-four-sides.test.mjs가 직접 불러 검사한다.
 */

export const WOODEN_SWORD_QUEST = 'wooden-sword' as const;
export const SCATTERED_NAMES_QUEST = 'scattered-names' as const;

/**
 * 「목검 하나」의 단계:
 *  0 막대기를 휘두르는 피오 · 1 마구간 곁의 토마 (마른 물푸레) · 2 물푸레 둘레의 눈더미 두더지 둘
 *  3 마른 물푸레 가지 · 4 역참의 브람 (말없이 깎는다) · 5 피오 (목검과 첫 연습)
 */
export function woodenSwordStep(state: QuestState): number | undefined {
  const p = state[WOODEN_SWORD_QUEST];
  if (!p) return undefined;
  return p.status === 'done' ? Infinity : p.step ?? 0;
}

/**
 * 「흩어진 이름」의 단계:
 *  0 역참지기 고드 (도착 장부) · 1 바위 틈 둘레의 서리 늑대 둘 · 2 바위 틈에 갇힌 노인 (쓰러진 나무를 함께 민다)
 *  3 속 빈 소나무 둘레의 서리 늑대 셋 · 4 속 빈 소나무의 소년 · 5 주막 주인 (신발값 40골드)
 *  6 북쪽 비탈 어귀의 소녀 (염소) · 7 오르사 (이름 옆의 점)
 */
export function scatteredNamesStep(state: QuestState): number | undefined {
  const p = state[SCATTERED_NAMES_QUEST];
  if (!p) return undefined;
  return p.status === 'done' ? Infinity : p.step ?? 0;
}

/** 신발을 되찾는 값 (주막 주인에게 치른다) */
export const SHOE_PRICE = 40;

// ---------------------------------------------------------------- 자리 (world/frostRidgeRoad.ts의 소품 곁)

/** 고갯길 남쪽 비탈의 마른 물푸레 (나무 발치 앞) */
export const DRY_ASH: Point = { x: 700, y: 1720 };
/** 고갯길 서쪽 길가 바위의 골짜기 틈: 쓰러진 나무에 갇힌 노인 */
export const RAVINE_CREVICE: Point = { x: 420, y: 960 };
/** 고갯길 남쪽 끝의 속 빈 소나무: 숨은 소년 */
export const HOLLOW_PINE: Point = { x: 960, y: 2190 };
/** 재너미 역참 북쪽 비탈 어귀 (전령 초소 이정표 아래): 염소를 찾던 소녀 */
export const GOAT_SLOPE: Point = { x: 1700, y: 400 };

// ---------------------------------------------------------------- 몬스터

/** 마른 물푸레 둘레의 눈더미 두더지 둘 (목검 하나 단계 2) */
export const ASH_MOLES: readonly Point[] = [{ x: 480, y: 1560 }, { x: 920, y: 1700 }];
/** 바위 틈 둘레의 서리 늑대 둘 (흩어진 이름 단계 1) */
export const CREVICE_WOLVES: readonly Point[] = [{ x: 640, y: 1000 }, { x: 300, y: 1120 }];
/** 속 빈 소나무 둘레의 서리 늑대 셋 (흩어진 이름 단계 3) */
export const PINE_WOLVES: readonly Point[] = [{ x: 700, y: 2050 }, { x: 1180, y: 2050 }, { x: 950, y: 1900 }];
export const SIDE_FOE_LEVEL = 19;

/** 단계 몬스터. id로 같은 맵에서 한 번만 둔다(chapterFour.ts의 ChapterFourSpawn과 같은 모양). */
export type SideSpawn = MapEnemySpawn & { level: number; id: string };

/** 두 서브의 단계에 따라 서릿재 고갯길에 더 나오는 몬스터 */
export function chapterFourSideSpawns(state: QuestState, map: MapId): SideSpawn[] {
  if (map !== 'frost-ridge-road') return [];
  const out: SideSpawn[] = [];
  if (woodenSwordStep(state) === 2) out.push(...ASH_MOLES.map((p, i) => ({ key: 'snow-mole' as const, ...p, level: SIDE_FOE_LEVEL, id: `ash-mole-${i}` })));
  const names = scatteredNamesStep(state);
  if (names === 1) out.push(...CREVICE_WOLVES.map((p, i) => ({ key: 'frost-wolf' as const, ...p, level: SIDE_FOE_LEVEL, id: `crevice-wolf-${i}` })));
  if (names === 3) out.push(...PINE_WOLVES.map((p, i) => ({ key: 'frost-wolf' as const, ...p, level: SIDE_FOE_LEVEL, id: `pine-wolf-${i}` })));
  return out;
}

/** 이 맵에서 나올 수 있는 서브 단계 몬스터 전부 (미리 불러 둔다) */
export function chapterFourSideSpawnsAnyStep(map: MapId): MapEnemySpawn[] {
  return map === 'frost-ridge-road' ? [{ key: 'snow-mole', ...ASH_MOLES[0]! }] : [];
}

/**
 * 이 처치를 퀘스트에 셀지. 서브의 처치 단계는 단계 몬스터만 센다: 고갯길에 원래 사는 늑대를 잡아
 * 바위 틈이나 소나무 둘레가 치워진 셈이 되면, 노인과 소년이 아직 늑대에게 몰린 채 남는다.
 */
export function chapterFourSideKillCounts(state: QuestState, map: MapId, kind: string | undefined, storyFoe: boolean): boolean {
  if (storyFoe || map !== 'frost-ridge-road') return true;
  if (kind === 'snow-mole' && woodenSwordStep(state) === 2) return false;
  const names = scatteredNamesStep(state);
  return !(kind === 'frost-wolf' && (names === 1 || names === 3));
}

// ---------------------------------------------------------------- 살펴보는 자리

const SPOTS: ReadonlyArray<{ quest: typeof WOODEN_SWORD_QUEST | typeof SCATTERED_NAMES_QUEST; step: number; map: MapId; at: Interactable }> = [
  { quest: WOODEN_SWORD_QUEST, step: 3, map: 'frost-ridge-road', at: { id: 'story-dry-ash', ...DRY_ASH, radius: 120, markerHeight: 220 } },
  { quest: SCATTERED_NAMES_QUEST, step: 2, map: 'frost-ridge-road', at: { id: 'story-ravine-elder', ...RAVINE_CREVICE, radius: 120, markerHeight: 130 } },
  { quest: SCATTERED_NAMES_QUEST, step: 4, map: 'frost-ridge-road', at: { id: 'story-hollow-pine', ...HOLLOW_PINE, radius: 120, markerHeight: 220 } },
  { quest: SCATTERED_NAMES_QUEST, step: 6, map: 'jaeneomi-station', at: { id: 'story-goat-girl', ...GOAT_SLOPE, radius: 120, markerHeight: 110 } },
];

export const CHAPTER_FOUR_SIDE_SPOT_LABELS: Record<string, string> = {
  'story-dry-ash': '◆ 마른 물푸레',
  'story-ravine-elder': '◆ 바위 틈의 신음 소리',
  'story-hollow-pine': '◆ 속 빈 소나무',
  'story-goat-girl': '◆ 비탈 어귀의 발자국',
};

/** 지금 단계에서 살펴볼 자리 */
export function chapterFourSideSpots(state: QuestState, map: MapId): Interactable[] {
  return SPOTS.filter(s => {
    const p = state[s.quest];
    return s.map === map && p?.status === 'active' && (p.step ?? 0) === s.step;
  }).map(s => ({ ...s.at }));
}

// ---------------------------------------------------------------- 대사

const hero = (text: string): DialogueLine => ({ speaker: HERO_NAME, portrait: 'hero-neutral', text });
const scene = (speaker: string, text: string, illustration?: DialogueLine['illustration']): DialogueLine =>
  ({ speaker, text, ...(illustration ? { illustration } : {}) });
const pio = (text: string): DialogueLine => ({ speaker: '피오', portrait: 'pio', text });
const orsa = (text: string): DialogueLine => ({ speaker: '오르사', portrait: 'orsa', text });
const bram = (text: string): DialogueLine => ({ speaker: '브람', portrait: 'bram', text });

export const CHAPTER_FOUR_SIDE_INSPECTIONS: Record<string, DialogueLine[]> = {
  'story-dry-ash': [
    scene('서릿재 고갯길', '남쪽 비탈에 잎을 다 떨군 물푸레가 서 있다. 겨울을 몇 번 넘긴 가지가 뼈처럼 하얗게 말라 있다.'),
    hero('이거다. 두드려 보니 쇠처럼 운다.'),
    scene('서릿재 고갯길', '시온이 팔뚝만 한 가지를 골라 칼등으로 쳐서 꺾는다. 결이 곧고, 옹이가 없다.'),
    hero('(피오 키에 맞추면 이 정도. …브람 씨한테 가져가자.)'),
  ],
  'story-ravine-elder': [
    scene('서릿재 고갯길', '길가 바위 사이 좁은 골짜기 틈에서 가는 신음이 새어 나온다. 쓰러진 소나무가 틈의 입구를 비스듬히 막고 있다.'),
    scene('갇힌 노인', '…거기 누구요. 늑대가 아니면… 이 나무 좀 같이 밀어 주시오. 혼자서는 꿈쩍을 안 하오.'),
    hero('제가 이쪽을 들게요. 하나, 둘—'),
    scene('서릿재 고갯길', '둘이 함께 어깨를 대자 언 줄기가 삐걱거리며 옆으로 굴러 내린다. 노인이 지팡이를 짚고 기어 나온다.', 'ravine-elder-rescue'),
    scene('구한 노인', '행렬 뒤에서 미끄러져 굴렀다오. 늑대가 밤새 틈 앞을 서성이더군. …오르사가 날 찾았다고? 그 사람 명부, 참 질기지.', 'ravine-elder-rescue'),
    hero('역참까지는 길이 평평해요. 천천히 내려가세요. 행렬이 거기 있어요.'),
  ],
  'story-hollow-pine': [
    scene('서릿재 고갯길', '밑동이 텅 빈 늙은 소나무. 구멍 안에서 이가 딱딱 부딪히는 소리가 난다.'),
    hero('늑대는 갔어. 나와도 돼. 오르사 할머니가 네 이름을 들고 기다리셔.'),
    scene('숨은 소년', '…명부 할머니가? 나, 나 줄 서다가 늑대 소리 듣고 도망쳤어요. 다들 나 버리고 간 줄 알았어요.'),
    hero('아무도 안 버렸어. 이름이 아직 거기 있는걸.'),
    scene('서릿재 고갯길', '소년이 시온의 소매를 꼭 쥐고 구멍에서 나온다. 두 사람은 역참으로 가는 길 어귀까지 함께 걷는다.', 'hollow-pine-boy'),
  ],
  'story-goat-girl': [
    scene('재너미 역참', '북쪽 비탈 어귀의 눈 위에 작은 발자국과 염소 발굽 자국이 엉켜 빙빙 돈다. 바위 뒤에서 훌쩍이는 소리.'),
    scene('염소 찾던 소녀', '…얼룩이가 없어졌어요. 늑대 소리에 줄을 끊고 달아났어요. 찾을 때까지 안 돌아갈 거예요.'),
    hero('저기 좀 봐. 이정표 뒤에서 뭔가 우는데.'),
    scene('재너미 역참', '전령 초소 이정표 뒤 덤불에서 얼룩 염소가 고개를 내민다. 소녀가 달려가 목을 끌어안는다.', 'goat-girl-reunion'),
    scene('염소 찾던 소녀', '얼룩아! …오르사 할머니한테 혼나겠다. 같이 가 줄래요?', 'goat-girl-reunion'),
    { speaker: '시온', portrait: 'hero-neutral', text: '응, 걱정 마. 내가 같이 가서 잘 말씀드릴게.', illustration: 'goat-girl-reunion' },
  ],
};

/** 서브를 마친 뒤 역참에서의 평소 대사. 행렬이 떠난 뒤(서리 수레)의 대사는 frostCart.ts가 정한다. */
export function chapterFourSideDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  switch (npc) {
    case 'pio':
      if (woodenSwordStep(state) === Infinity) return [pio('형, 봐! 막을 때는 발을 이렇게 벌리는 거지? 브람 아저씨는 아무 말도 안 하는데, 그래도 고개는 끄덕였어.')];
      return undefined;
    case 'orsa':
      if (scatteredNamesStep(state) === Infinity) return [orsa('넷의 이름 옆에 점을 찍고 나니 마음이 놓이는구먼. 오늘은 푹 자겠소.')];
      return undefined;
    case 'bram':
      if (woodenSwordStep(state) === Infinity) return [bram('…피오 녀석, 칼끝을 사람한테 안 겨누더군. 그거면 됐다.')];
      return undefined;
    default: return undefined;
  }
}
