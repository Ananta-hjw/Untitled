import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';
import type { MatchItem } from './matchPuzzle.ts';

/**
 * 12장 메인 2 「벽 밖의 명부」의 퍼즐 「빈칸 채우기」 (docs/story-part3.md 제12장).
 * 수레와 방책을 손보느라 사람들이 흩어진 사이 오르사가 미리 받아 둔 심사 메모 네 장이 섞여 버렸다.
 * 각 사람의 고향과 할 줄 아는 일을 보고 짝을 맞춘다. 답은 하나뿐이며 틀려도 잃는 것은 없다.
 */
export type RosterPersonId = 'hanna' | 'toma' | 'benya' | 'ida';

export interface RosterSlot extends MatchItem<RosterPersonId> {
  readonly id: string;
  /** 심사 서류에 적힐 사람 이름 */
  readonly name: string;
  /** 사람별 힌트(현장에서 들은 이야기) */
  readonly clue: string;
  /** 맞혔을 때의 한 줄 */
  readonly matched: readonly DialogueLine[];
}

export interface RosterNote {
  readonly id: RosterPersonId;
  /** 고르기 창에 보일 "고향 · 할 줄 아는 일" 카드 */
  readonly label: string;
}

const orsa = (text: string): DialogueLine => say('orsa', '오르사', text);

export const ROSTER_NOTES: readonly RosterNote[] = [
  { id: 'toma', label: '방앗간 · 수레바퀴 손질' },
  { id: 'ida', label: '밤나무골 · 염소 치기' },
  { id: 'hanna', label: '강둑 · 죽과 빵 굽기' },
  { id: 'benya', label: '포구 · 그물 깁기' },
];

export const ROSTER_SLOTS: readonly RosterSlot[] = [
  {
    id: 'slot-hanna', name: '한나', answer: 'hanna',
    clue: '피오 어머니. 모닥불 앞에서 행렬 식구들 끼니를 늘 챙긴다.',
    matched: [orsa('한나, 강둑 출신, 죽과 빵. 맞소. 서릿재 고갯길에서도 그 손이 다들 살렸지.')],
  },
  {
    id: 'slot-toma', name: '토마', answer: 'toma',
    clue: '애들 셋을 태운 수레꾼. 고갯길마다 바퀴살을 깎고 조였다.',
    matched: [orsa('토마, 방앗간, 수레바퀴. 맞소. 삐걱거리는 바퀴는 그 사람이 제일 잘 알지.')],
  },
  {
    id: 'slot-benya', name: '베냐', answer: 'benya',
    clue: '손끝에 굵은 실 굳은살이 박혀 있다. 물가에서 살았다고 했다.',
    matched: [orsa('베냐, 포구, 그물 깁기. 맞소. 천막 찢어진 것도 그 손으로 다 꿰맸다오.')],
  },
  {
    id: 'slot-ida', name: '이다', answer: 'ida',
    clue: '밤나무 숲 아래에서 자랐고, 행렬 뒤에서 염소를 몰고 왔다.',
    matched: [orsa('이다, 밤나무골, 염소 치기. 맞소. 이제 빈칸이 하나도 없구려.')],
  },
];

export const ROSTER_WRONG: Record<RosterPersonId, readonly DialogueLine[]> = {
  hanna: [orsa('강둑에서 솥을 걸던 건 피오 어머니 쪽이오. 다시 보시구려.')],
  toma: [orsa('방앗간에서 바퀴살을 깎던 건 수레꾼 쪽이오. 한 번 더 확인해 보시오.')],
  benya: [orsa('포구에서 그물을 깁던 사람 손은 실 자국이 뚜렷하오. 다른 칸일 게요.')],
  ida: [orsa('밤나무골에서 염소를 데리고 온 아이 쪽 메모구려. 다른 사람과 바뀌었소.')],
};

export const ROSTER_DONE: readonly DialogueLine[] = [
  scene('오르사의 명부', '네 칸이 모두 채워졌다. 종이를 넘기다 맨 뒷줄에 낯익은 글씨가 눈에 띈다.'),
  hero('…「시온, 로웬」?'),
  orsa('갈림길에서 적어 둔 거요. 행렬 사람이 아니면 어떻소. 내 명부인데.'),
  orsa('서류가 다 갖춰졌소. 종탑 거리의 서기관에게 가져다주겠소? 이번에는 빈칸으로 돌려받지 않을 게요.'),
];

export const ROSTER_PUZZLE_ID = 'story-roster-blanks' as const;
