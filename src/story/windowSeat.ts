import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';

/**
 * 10장 메인 2 「하얀 병실」의 퍼즐 창가 자리 꾸미기: 리네아가 말로 일러 준 대로 물건 넷을 침상 둘레에 둔다.
 * 규칙은 story/matchPuzzle.ts, 고르기 창과 그림은 world/stages/whiteWard.ts.
 */
export type SeatPlace = 'sill' | 'table' | 'nail' | 'pillow';
export const SEAT_PLACES: readonly { readonly id: SeatPlace; readonly label: string }[] = [
  { id: 'sill', label: '창틀 위' }, { id: 'table', label: '머리맡 탁자' }, { id: 'nail', label: '맞은편 벽의 못' }, { id: 'pillow', label: '베개 밑' },
];

export interface SeatItem extends MatchItem<SeatPlace> {
  readonly ask: string;
  /** 리네아가 원하는 자리 (고르기 창의 귀띔 줄) */
  readonly wish: string;
  readonly fits: readonly DialogueLine[];
  readonly wrong: Partial<Record<SeatPlace, string>>;
}

const linea = (text: string): DialogueLine => say('linea', '리네아', text);

export const SEAT_ITEMS: readonly SeatItem[] = [
  { id: 'lantern', answer: 'nail', ask: '새 등불은 어디에 둘까?', wish: '등불은 누워서 보이는 데. 근데 볕은 안 돼. 밀랍 녹아.',
    fits: [scene('새 등불', '맞은편 벽의 못에 등불을 건다. 침상에 누우면 똑바로 보이는 자리다.'), linea('응, 거기. 눈 떠도 보이고, 돌아누워도 보여.')],
    wrong: { sill: '거기는 볕 들잖아. 시아가 알면 난리 난다?', table: '너무 가까워. 자다가 팔로 치면 어떡해.', pillow: '등불을 깔고 자라고?' } },
  { id: 'bottle', answer: 'table', ask: '물병은 어디에 둘까?', wish: '물병은 손 뻗으면 닿아야 해. 밤에 혼자 마실 거야.',
    fits: [scene('물병', '머리맡 탁자에 물병과 잔을 놓는다. 리네아가 누운 채 팔을 뻗어 본다. 손끝이 잔에 닿는다.'), linea('닿는다. 이제 자는 사람 안 깨워도 돼.')],
    wrong: { sill: '창틀은 일어나 앉아야 닿아. 밤에는 그게 제일 힘들어.', pillow: '물난리 나겠다. 나 여기서 자야 하거든?', nail: '물병을 못에 걸어? …한번 해 봐. 구경은 할래.' } },
  { id: 'paper', answer: 'sill', ask: '줄을 그은 종이는 어디에 둘까?', wish: '종이는 창 쪽. 눈 뜨면 제일 먼저 보고 싶어.',
    fits: [scene('접은 종이', '줄 셋을 그은 종이를 펴서 창틀에 세운다. 맨 아래 넷째 줄이 볕에 환하다.'), linea('넷, 다음에는 셋이서. …좋다. 매일 읽을 거야.')],
    wrong: { table: '물 쏟으면 다 번져. 숯연필이란 말이야.', pillow: '접으면 안 돼. 펴 놓고 볼 거야.', nail: '거긴 이제 등불 자리야.' } },
  { id: 'diary', answer: 'pillow', ask: '일기장은 어디에 둘까?', wish: '일기장은… 아무도 못 보는 데. 너도 안 돼.',
    fits: [scene('일기장', '눈을 감고 일기장을 베개 밑에 밀어 넣는다.'), hero('안 봤어.'), linea('알아. 봤으면 귀가 빨개졌을걸.')],
    wrong: { sill: '창틀? 지나가는 사람 다 읽으라고?', table: '미렐 님이 물 갈아 주러 오신단 말이야. 거긴 다 보여.', nail: '벽에 걸면 전시야, 그거.' } },
];
export const SEAT_WRONG = '음, 거긴 아니야.';

/** 다 꾸민 뒤 */
export const SEAT_DONE: readonly DialogueLine[] = [
  linea('다 됐다. 우리 집 같아. 천장만 빼고.'),
  hero('천장은 어떻게 못 해.'),
  linea('괜찮아. 높아서 좋아. …사제님이 아침에 너 찾으셨대. 광장에 계신다던데.'),
];
