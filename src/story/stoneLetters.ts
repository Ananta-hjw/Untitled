import { hero, questStep, say, scene, spotsAt, type SpotRow } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';
import type { QuestState } from './quests.ts';
import { GRABEN, LOOSE_STONES, MASON_YARD } from '../world/graben.ts';
import type { Interactable } from '../world/interactables.ts';
import type { MapId } from '../world/maps.ts';
import type { NpcId } from '../world/npcs.ts';

/**
 * 11장 서브 「할머니의 답장」 (docs/story-part3.md 제11장): 하얀 샘의 할머니가 그라벤에서 성벽을 고치는 아들에게 처음으로 보내는 답장을
 * 전하고, 빼낸 순서를 잊은 돌 넷을 글이 되게 맞춘다. 「주인 잃은 짐」을 마친 사람만 받는다. 닫히지 않는다.
 * 규칙은 story/matchPuzzle.ts(칸을 차례로 하나씩 채운다), 고르기 창과 돌 그림은 world/stages/graben.ts.
 */
export type StoneId = 'load' | 'to-one' | 'road-first' | 'yield';
/** 땅에 흩어 놓은 차례 (답의 차례가 아니다) */
export const LETTER_STONES: readonly { readonly id: StoneId; readonly text: string }[] = [
  { id: 'road-first', text: '길을 먼저' }, { id: 'yield', text: '내준다' }, { id: 'load', text: '짐을 든' }, { id: 'to-one', text: '이에게는' },
];
export const stoneText = (id: StoneId): string => LETTER_STONES.find(s => s.id === id)!.text;

export interface StoneSlot extends MatchItem<StoneId> { readonly name: string }
export const STONE_SLOTS: readonly StoneSlot[] = [
  { id: 'slot-1', name: '첫째 칸', answer: 'load' }, { id: 'slot-2', name: '둘째 칸', answer: 'to-one' },
  { id: 'slot-3', name: '셋째 칸', answer: 'road-first' }, { id: 'slot-4', name: '넷째 칸', answer: 'yield' },
];

export const mason = (text: string): DialogueLine => say('graben-mason', '석공', text);
/** 이 돌을 엉뚱한 칸에 끼웠을 때 */
export const STONE_WRONG: Readonly<Record<StoneId, readonly DialogueLine[]>> = {
  load: [mason('「짐을 든」…. 그 돌은 뒤에 누가 와야 말이 되는데요.')],
  'to-one': [mason('「이에게는」부터 시작하는 법은 없어요. 앞에 어떤 이인지 나와야죠.')],
  'road-first': [mason('「길을 먼저」라…. 누구한테 어쩌라는 건지 아직 모르겠어요.')],
  yield: [mason('「내준다」는 끝에 오는 말이에요. 법은 다 그렇게 끝나거든요.')],
};
export const STONES_DONE: readonly DialogueLine[] = [
  scene('성벽의 빈자리', '돌 넷이 차례로 맞아 들어간다. 「짐을 든 이에게는 길을 먼저 내준다.」'),
  mason('맞다, 이거였어요! 광장 계단 옆에 있던 줄이에요. 어릴 때부터 봤으면서.'),
  hero('좋은 법이네요.'),
  mason('작아서 아무도 안 읽어요. 그래도 다들 지켜요.'),
];

export const STONES_ID = 'story-stone-letters';
const SPOTS: readonly SpotRow[] = [
  { step: 1, map: GRABEN, at: { id: STONES_ID, ...LOOSE_STONES, radius: 100, markerHeight: 100 } },
];
const step = (state: QuestState): number | undefined => questStep(state, 'grandma-reply');
export const stoneSpots = (state: QuestState, map: MapId): Interactable[] => spotsAt(SPOTS, step(state), map);
export const STONE_SPOT_LABELS: Record<string, string> = { [STONES_ID]: '◆ 빼낸 돌 넷' };
export const STONE_INSPECTIONS: Record<string, DialogueLine[]> = { [STONES_ID]: [scene('빼낸 돌', '글자가 새겨진 돌 넷이 땅에 놓여 있다.')] };
export const MASON_SPOT = MASON_YARD;

/** 답장을 전하기 앞뒤의 평소 말 */
export function replyDialogue(npc: NpcId, state: QuestState): DialogueLine[] | undefined {
  const at = step(state);
  if (npc === 'graben-mason') {
    if (at === undefined) return [mason('조심하세요, 돌 떨어져요. …아니, 오늘은 안 떨어져요. 버릇이라서.')];
    if (at === 1) return [mason('돌은 저기 마당에 늘어놨어요. 읽어 보면 차례가 보일 거예요. 저는 하도 봐서 안 보여요.')];
    if (at === Infinity) return [mason('봄까지 석 달이에요. 어머니 국을 먹으려면 이 벽부터 끝내야 해요.')];
    return undefined;
  }
  if (npc === 'gorge-grandma' && at !== undefined) {
    return [say(npc, '순례자 할머니', at === Infinity ? '전해 줬어? 뭐래? …봄에 온대? 거봐, 어미 말은 듣는다니까.' : '그라벤 가면 돌가루 뒤집어쓴 애를 찾아. 이마가 나를 닮았어.')];
  }
  return undefined;
}
