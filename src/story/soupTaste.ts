import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 14장 서브 「국자 하나 반」의 놀이 (docs/story-part3.md 제14장): 짠 국 한 솥에 세 가지를 더 넣어 간과 건더기를 맞춘다.
 * 넣을 때마다 맛이 바뀌고, 세 번 넣어도 맞지 않으면 남겨 둔 국으로 다시 한다. 같은 것을 또 넣어도 된다.
 */
export type SoupThing = 'water' | 'potato' | 'milk' | 'bread';
interface Taste { readonly salt: number; readonly body: number }
export const SOUP = {
  start: { salt: 10, body: 3 },
  adds: 3,
  /** 간은 딱 맞아야 하고 건더기는 이 사이면 된다 */
  salt: 4,
  body: [4, 6],
} as const;
export const SOUP_THINGS: Record<SoupThing, Taste & { readonly name: string; readonly label: string }> = {
  water: { name: '물', label: '물 한 바가지', salt: -3, body: -1 },
  potato: { name: '감자', label: '감자 세 알', salt: -1, body: 2 },
  milk: { name: '염소젖', label: '이다네 염소젖', salt: -2, body: 1 },
  bread: { name: '빵', label: '굳은 빵 부스러기', salt: 0, body: 2 },
};
export const SOUP_ORDER: readonly SoupThing[] = ['water', 'potato', 'milk', 'bread'];

export type SoupVerdict = 'more' | 'salty' | 'bland' | 'thin' | 'thick' | 'right';

export class SoupPot {
  added: SoupThing[] = [];
  misses = 0;

  get salt(): number { return this.added.reduce((sum, id) => sum + SOUP_THINGS[id].salt, SOUP.start.salt as number); }
  get body(): number { return this.added.reduce((sum, id) => sum + SOUP_THINGS[id].body, SOUP.start.body as number); }

  add(id: SoupThing): SoupVerdict {
    this.added.push(id);
    if (this.added.length < SOUP.adds) return 'more';
    const verdict = this.salt > SOUP.salt ? 'salty' : this.salt < SOUP.salt ? 'bland'
      : this.body < SOUP.body[0] ? 'thin' : this.body > SOUP.body[1] ? 'thick' : 'right';
    if (verdict !== 'right') { this.added = []; this.misses++; }
    return verdict;
  }
}

/** 한 가지를 넣고 맛을 본 말 */
export const tasteText = (salt: number): string => salt >= 9 ? '아직도 짜다.' : salt >= 7 ? '물을 한 사발 마시고 싶은 맛이다.' : salt >= 5 ? '조금만 더 하면 되겠다.' : '이제 짜지는 않다.';

export const SOUP_SPOT_ID = 'story-camp-soup';
const hanna = (text: string): DialogueLine => say('hanna', '한나', text);
export const SOUP_LINES: Record<Exclude<SoupVerdict, 'more'>, readonly DialogueLine[]> = {
  salty: [scene('국 솥', '세 가지를 다 넣고 떠 본다. 짜다.'), hanna('남겨 둔 국으로 다시 해 봐요. 아직 많아요. 아무도 안 드셔서.')],
  bland: [scene('국 솥', '세 가지를 다 넣고 떠 본다. 맹물 맛이 난다.'), hanna('어머, 이번엔 너무 갔네요. 다시 해요.')],
  thin: [scene('국 솥', '간은 맞다. 그런데 국자로 떠도 건더기가 없다.'), hanna('이러면 돌아서자마자 배고파요. 다시 해요.')],
  thick: [scene('국 솥', '간은 맞다. 그런데 국자가 선다.'), hanna('이건 국이 아니라 떡이에요. 다시 해요.')],
  right: [
    scene('국 솥', '세 가지를 다 넣고 떠 본다. 따뜻하고, 구수하고, 끝에 짠맛이 살짝 남는다.'),
    hanna('이거예요! 이리스 씨 아버님 솜씨도 남아 있고요.'),
    { ...scene('솥뚜껑', '뚜껑 안쪽에 쪽지가 붙어 있다. 「소금은 한 숟갈.」'), illustration: 'chapter14-soup-note' },
    hero('…한 숟갈? 이게요?'),
    hanna('숟가락이 얼마나 큰 걸까요. 이리스 씨한테 한번 물어봐 주실래요? 저 궁금해서 잠 못 자요.'),
  ],
};
export const SOUP_HINT: readonly DialogueLine[] = [hanna('물만 부으면 싱겁고, 빵만 넣으면 뻑뻑해요. 하나씩 골고루 넣어 보면 어때요?')];
