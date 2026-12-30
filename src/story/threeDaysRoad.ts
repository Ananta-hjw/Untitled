import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';

/**
 * 「사흘이 걸린 길」 (15장 메인 3 「사흘과 반나절」, docs/story-part3.md 제15장).
 * 바위 협곡 명령서에 찍힌 도장 여섯을, 시각 차례대로 어느 책상의 것인지 맞춘다. 서기관이 일러 준 일의 순서가 실마리다.
 * 맞추고 나면 늦은 책상이 하나도 없다는 것이 드러난다. 고르기는 MatchPuzzle이 맡는다. Phaser를 쓰지 않는다.
 */
export type DeskId = 'intake' | 'articles' | 'muster' | 'supply' | 'seal' | 'courier';
export const THREE_DAYS_SPOT_ID = 'story-three-days-road';
export interface Desk { readonly id: DeskId; readonly name: string }
export const DESKS: readonly Desk[] = [
  { id: 'supply', name: '보급 책상' }, { id: 'seal', name: '인장 책상' }, { id: 'intake', name: '접수 책상' },
  { id: 'courier', name: '전령 책상' }, { id: 'muster', name: '인원 책상' }, { id: 'articles', name: '조항 책상' },
];
export const desk = (id: DeskId): Desk => DESKS.find(d => d.id === id)!;

export interface Stamp extends MatchItem<DeskId> { readonly id: string; readonly from: string; readonly to: string }
export const STAMPS: readonly Stamp[] = [
  { id: 'one', from: '첫날 아침', to: '첫날 저녁', answer: 'intake' },
  { id: 'two', from: '첫날 저녁', to: '이튿날 아침', answer: 'articles' },
  { id: 'three', from: '이튿날 아침', to: '이튿날 저녁', answer: 'muster' },
  { id: 'four', from: '이튿날 저녁', to: '사흗날 아침', answer: 'supply' },
  { id: 'five', from: '사흗날 아침', to: '사흗날 저녁', answer: 'seal' },
  { id: 'six', from: '사흗날 저녁', to: '나흗날 아침', answer: 'courier' },
];

const clerk = (text: string): DialogueLine => say('graben-clerk', '서기관', text);
/** 일의 순서. 단계 2의 대사에서도 말하고, 헤매면 다시 말해 준다 */
export const DESK_ORDER: readonly DialogueLine[] = [
  clerk('조항을 대조해야 몇 명을 보낼지 정합니다. 사람 수를 알아야 짐을 쌉니다.'),
  clerk('인장은 앞의 네 책상이 모두 본 뒤에 찍고, 전령은 인장이 있어야 움직입니다.'),
];
export const DESK_WRONG: readonly DialogueLine[] = [
  hero('(그 책상 일을 하려면 먼저 끝나야 하는 일이 있었는데….)'),
];
export const DESK_DONE: readonly DialogueLine[] = [
  { ...scene('늦은 명령서', '도장 여섯이 제자리에 놓였다. 받은 시각과 넘긴 시각이 한 칸도 비지 않고 이어진다.'), illustration: 'chapter15-stamped-order' },
  hero('…반나절. 반나절. 반나절. 여섯 곳이 다 똑같아요.'),
  clerk('책상마다 반나절이 법에 정한 기한입니다. 어긴 곳은 없습니다.'),
  hero('다들 이만한 종이 한 장 보는 데 꼭 반나절이 걸렸다고요? 한 시간이면 될 것 같은데요.'),
  clerk('…전에는 그랬습니다. 한 시간이면 넘겼지요.'),
  scene('서기관', '서기관이 서랍에서 얇은 종이 한 장을 꺼내 뒤집어 놓는다.'),
  clerk('지난달에 내려온 지침입니다. 「서두르다 잘못 보는 일이 없도록, 모든 책상은 정한 기한을 다 채울 것.」'),
  hero('누가 내린 건데요?'),
  clerk('그것이 이상합니다. 지침에는 내린 사람의 이름을 적게 되어 있는데, 이름이 없습니다.'),
  clerk('법에 맞는 말이라 아무도 묻지 않았습니다. …저도 묻지 않았습니다.'),
  hero('(반나절이 여섯 번. 그래서 사흘.)'),
  clerk('이 종이는 카이렌 님께 드리십시오. 청하신 기록입니다. 이번에는 제가 직접 넘겼다고, 한 시간 만에 넘겼다고 전해 주십시오.'),
];
