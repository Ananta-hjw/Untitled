import type { DialogueLine } from './dialogues.ts';
import { hero, say, scene } from './chapterSixParts.ts';

/**
 * 7장 메인 3 「안쪽의 소리」의 석상 퍼즐: 돌문 앞의 석상 셋을 세 석판의 그림대로 돌린다.
 *  - 갑옷 입은 석상은 돌문을 등지고 산길을 본다(둘째 석판: 문 앞에 앉아 있었다).
 *  - 등불을 든 석상은 돌문을 본다(둘째 석판: 사람들이 문 앞에 등불을 두고 갔다).
 *  - 작은 석상은 우물을 본다(셋째 석판: 우물 앞에 서 있었다).
 * 셋을 다 돌렸는데 맞지 않으면 한 번 틀린 것으로 치고, 여러 번 틀리면 베르넬이 귀띔한다.
 * 이 모듈은 Phaser를 쓰지 않아 tools/north-ruins.test.mjs가 직접 불러 검사한다. 석상은 world/stages/northRuins.ts가 그린다.
 */
export type StatueGaze = 'well' | 'road' | 'door';

export const STATUE_GAZES: readonly { readonly id: StatueGaze; readonly label: string }[] = [
  { id: 'well', label: '우물 쪽' }, { id: 'road', label: '산길 쪽' }, { id: 'door', label: '돌문 쪽' },
];

export interface PuzzleStatue {
  readonly name: string;
  readonly look: string;
  readonly answer: StatueGaze;
}

/** 왼쪽부터 */
export const PUZZLE_STATUES: readonly PuzzleStatue[] = [
  { name: '등불을 든 석상', look: '두 손으로 작은 등불을 받쳐 들었다.', answer: 'door' },
  { name: '작은 석상', look: '아이만 한 석상이다. 얼굴이 있어야 할 자리가 매끈하다.', answer: 'well' },
  { name: '갑옷 입은 석상', look: '무릎에 칼을 얹고 앉아 있다. 등이 넓다.', answer: 'road' },
];

/** 이만큼 틀리면 그때부터 귀띔한다 */
export const HINT_AFTER_MISSES = 2;

export type PuzzleTurn = 'turned' | 'missed' | 'hint' | 'solved';

export class StatuePuzzle {
  readonly gazes: (StatueGaze | undefined)[] = PUZZLE_STATUES.map(() => undefined);
  private misses = 0;

  get solved(): boolean {
    return PUZZLE_STATUES.every((statue, i) => this.gazes[i] === statue.answer);
  }

  turn(index: number, gaze: StatueGaze): PuzzleTurn {
    this.gazes[index] = gaze;
    if (this.solved) return 'solved';
    if (this.gazes.some(g => g === undefined)) return 'turned';
    this.misses += 1;
    return this.misses > HINT_AFTER_MISSES ? 'hint' : 'missed';
  }
}

const label = (gaze: StatueGaze): string => STATUE_GAZES.find(g => g.id === gaze)!.label;

/** 석상을 돌린 뒤의 대사 */
export function puzzleLines(index: number, gaze: StatueGaze, turn: PuzzleTurn): DialogueLine[] {
  const { name } = PUZZLE_STATUES[index]!;
  const turned = scene(name, `받침이 무겁게 갈리며 석상이 돌아간다. 이제 ${label(gaze)}을 바라본다.`);
  switch (turn) {
    case 'turned': return [turned];
    case 'missed': return [turned, hero('…아무 일도 없네. 석판 그림이랑 다른가?')];
    case 'hint': return [turned, say('vernel', '베르넬', '둘째 석판을 떠올려 봐. 갑옷 입은 사람은 문을 보고 있지 않았어. 등지고 앉아 있었지.')];
    case 'solved': return [
      turned,
      scene('돌문', '발밑에서 무언가 맞물리는 소리가 난다. 돌문 위의 표식에 앉은 먼지가 우수수 떨어진다.'),
      say('vernel', '베르넬', '맞았어! …어, 시온. 저쪽 석상도 움직이는데?'),
      hero('저건 제가 안 돌렸어요. 뒤로 물러나요!'),
    ];
  }
}
