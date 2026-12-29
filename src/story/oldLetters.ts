import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';

/**
 * 14장 메인 3 「반만 읽은 편지」의 퍼즐 「옛 글자 맞추기」 (docs/story-part3.md 제14장).
 * 해받이 마을의 글자 노래로 뜻을 들은 네 글자를, 서신 사본에서 모양만 보고 읽는다. 모양은 `strokes`로 그린다(stages/oldLetterArt.ts).
 */
export type LetterMeaning = 'child' | 'wake' | 'bring' | 'place' | 'water' | 'keep';

/** 가로세로 -1~1의 칸에 그은 획. 점은 한 점짜리 획이다. */
export type Stroke = readonly (readonly [number, number])[];
export interface OldLetter extends MatchItem<LetterMeaning> {
  readonly id: 'child' | 'wake' | 'bring' | 'place';
  readonly strokes: readonly Stroke[];
  readonly matched: readonly DialogueLine[];
}

const razen = (text: string): DialogueLine => say('razen', '라젠', text);

/** 노래의 차례(아이, 깨어나다, 데려오다, 이곳)가 아니라 서신에 적힌 차례 */
export const OLD_LETTERS: readonly OldLetter[] = [
  { id: 'wake', answer: 'wake', strokes: [[[-0.9, 0], [-0.45, 0.35], [0, 0.45], [0.45, 0.35], [0.9, 0]], [[-0.35, 0.9], [0.4, -0.8]]],
    matched: [razen('감은 눈에 빗금. "깨어나다". 좋아, 첫 줄 바로 다음이 이거야.')] },
  { id: 'child', answer: 'child', strokes: [[[-0.9, 0.1], [0, -0.8], [0.9, 0.1]], [[0, 0.5]]],
    matched: [razen('지붕 아래 점. "아이". 아이가 깨어난다는 건가? …아니, 사이가 비어 있네.')] },
  { id: 'place', answer: 'place', strokes: [[[-0.8, 0.9], [-0.8, -0.8], [0.8, -0.8], [0.8, 0.9]], [[0, -0.35], [0, 0.9]]],
    matched: [razen('문 가운데 선 하나. "여기, 이곳". 뒤에 표식이 하나 붙어 있는데.'), hero('(…저 표식. 북쪽 유적 돌문에도 똑같이 새겨져 있었어. 베르넬 아저씨가 뜬 석판 그림의 그 문이야.)')] },
  { id: 'bring', answer: 'bring', strokes: [[[-0.7, 0.8], [-0.75, 0.1], [-0.4, -0.6], [-0.15, 0.1], [-0.3, 0.8]], [[0.2, 0.8], [0.15, 0.1], [0.45, -0.6], [0.75, 0.1], [0.65, 0.8]]],
    matched: [razen('발자국이 둘 나란히. "데려오다". 끝.')] },
];

export const MEANINGS: readonly { readonly id: LetterMeaning; readonly text: string }[] = [
  { id: 'water', text: '물' }, { id: 'child', text: '아이' }, { id: 'bring', text: '데려오다' },
  { id: 'keep', text: '지키다' }, { id: 'wake', text: '깨어나다' }, { id: 'place', text: '이곳' },
];
export const LETTER_WRONG: readonly DialogueLine[] = [razen('노래를 다시 불러 봐. 부끄러우면 속으로.')];
/** 헤맬 때: 지금 글자가 노래의 어느 줄인지 */
export const LETTER_HINT: Record<OldLetter['id'], readonly DialogueLine[]> = {
  wake: [hero('(감은 눈처럼 생겼어. 노래에서는 뭐라고 했더라. 그만 자고….)')],
  child: [hero('(지붕이 있고, 아래에 콩알만 한 점.)')],
  place: [hero('(문처럼 생겼어. 가운데 누가 서 있고.)')],
  bring: [hero('(발자국 둘. 손을 잡고….)')],
};
export const LETTERS_DONE: readonly DialogueLine[] = [
  scene('서신 사본', '넷째 글자의 뜻을 적어 넣는다. 라젠이 종이를 집어 들고 눈으로 한 번 훑더니, 웃지 않는다.'),
];

/** 해받이 마을 아이들의 글자 노래 */
export const LETTER_SONG: readonly string[] = [
  '지붕 아래 점 하나, 콩알만 한 우리 아이.', '감은 눈에 빗금 하나, 그만 자고 일어나.',
  '발자국이 둘 나란히, 손을 잡고 데려와.', '문 가운데 선 하나, 여기가 우리 집.',
];
export const OLD_LETTERS_SPOT_ID = 'story-old-letters';
