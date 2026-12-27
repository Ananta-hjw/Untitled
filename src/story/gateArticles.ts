import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 11장 메인 3 「새겨진 문」의 퍼즐 「나를 들여보낼 조항」: 성벽에 새긴 조항 다섯 가운데 시온이 들어갈 수 있는 하나를 고른다.
 * 틀려도 잃는 것은 없다. 읽고 말하는 창은 world/stages/graben.ts가 연다. Phaser를 쓰지 않는다.
 */
export interface GateArticle {
  readonly n: number;
  readonly text: string;
  /** 이 조항을 댔을 때 (정답이면 문이 열린다) */
  readonly answer: readonly DialogueLine[];
  readonly right?: true;
}

const keeper = (text: string): DialogueLine => say('graben-gatekeeper', '문지기', text);
const iris = (text: string): DialogueLine => say('iris', '이리스', text);
const kairen = (text: string): DialogueLine => say('kairen', '카이렌', text);
const knight = (text: string): DialogueLine => scene('다친 기사', text);

export const GATE_ARTICLES: readonly GateArticle[] = [
  { n: 3, text: '그라벤 사람 둘이 보증하는 이는 들인다. 기사의 보증은 세지 않는다.', answer: [
    keeper('보증할 분이 계십니까. 두 분이어야 합니다.'),
    iris('나! 그리고 단장님! …아, 기사는 안 세지. 하필 나는 안 되네.'),
  ] },
  { n: 7, text: '그라벤에서 내준 증표를 지닌 이는 들인다.', answer: [
    hero('이거요. 나무패가 있어요.'),
    keeper('…이건 하얀 샘의 나무패입니다. 글씨는 곱습니다만.'),
  ] },
  { n: 9, text: '다친 그라벤 사람을 데려온 이는, 그가 제 발로 걸을 때까지 손님이다.', right: true, answer: [
    hero('다친 사람을 데려왔어요. 저 사람이 다시 걸을 때까지, 저는 손님이에요.'),
    keeper('제9조, 맞습니다. 들어가십시오.'),
    knight('그럼 저 천천히 걸을게요.'),
    kairen('들었습니다.'),
    knight('…빨리 낫겠습니다.'),
    scene('그라벤의 성문', '빗장 셋이 차례로 풀린다. 문이 안쪽으로 천천히 열린다.'),
  ] },
  { n: 12, text: '성벽을 고치러 온 이는 들인다. 연장을 보인다.', answer: [
    hero('연장이라면… 이거요.'),
    keeper('그건 칼입니다.'),
  ] },
  { n: 15, text: '그라벤에서 태어난 이는 언제든 들인다.', answer: [
    hero('로웬에서 태어났는데요.'),
    keeper('로웬은 그라벤이 아닙니다.'),
  ] },
];

/** 두 번 틀리면 이리스가 넌지시 알려 준다 */
export const GATE_HINT: readonly DialogueLine[] = [
  scene('그라벤의 성문', '이리스가 하늘을 본다. 들것을 본다. 다시 하늘을 본다.'),
  iris('아, 무겁다. 이 들것, 누가 여기까지 같이 들고 와 줬더라?'),
];
