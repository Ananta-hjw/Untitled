import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 14장 메인 1 「벽에 기댄 손님」의 퍼즐 「같은 이름을 아는 두 사람」 (docs/story-part3.md 제14장).
 * 제3조: 그라벤 사람 둘이 보증하면 들인다. 기사의 보증은 세지 않는다. 라젠을 아는 사람은 많은데 저마다 다른 이름으로 안다.
 * 돌아다니며 어떤 이름으로 아는지 듣고, 같은 이름을 대는 두 사람을 성문의 보증대에 차례로 모신다. 틀려도 잃는 것은 없다.
 */
export const VOUCH_SPOT_ID = 'story-gate-vouch';

export type WitnessId = 'graben-merchant' | 'graben-medic' | 'graben-smith' | 'graben-mason' | 'graben-clerk';
export type RazenAlias = '지도장수 렌' | '못 장수 말린';

export interface Witness {
  readonly id: WitnessId;
  readonly name: string;
  /** 만난 적이 있으면 그때 들은 이름 */
  readonly alias?: RazenAlias;
  /** 기사단 사람의 보증은 세지 않는다 */
  readonly knight?: true;
}
export const WITNESSES: readonly Witness[] = [
  { id: 'graben-merchant', name: '잡화 상인', alias: '지도장수 렌' },
  { id: 'graben-medic', name: '의무병', alias: '지도장수 렌', knight: true },
  { id: 'graben-smith', name: '대장장이', alias: '못 장수 말린' },
  { id: 'graben-mason', name: '석공', alias: '못 장수 말린' },
  { id: 'graben-clerk', name: '서기관' },
];

export type VouchResult = 'first' | 'knight' | 'stranger' | 'other-name' | 'done';

export class VouchPuzzle {
  /** 먼저 모신 한 사람 */
  first?: Witness;
  misses = 0;
  done = false;

  get open(): readonly Witness[] { return WITNESSES.filter(w => w !== this.first); }

  call(id: WitnessId): VouchResult {
    const witness = WITNESSES.find(w => w.id === id)!;
    if (!witness.alias) { this.misses++; return 'stranger'; }
    if (witness.knight) { this.misses++; return 'knight'; }
    if (!this.first) { this.first = witness; return 'first'; }
    if (this.first.alias !== witness.alias) { this.first = undefined; this.misses++; return 'other-name'; }
    this.done = true;
    return 'done';
  }
}

const keeper = (text: string): DialogueLine => say('graben-gatekeeper', '문지기', text);
const razen = (text: string): DialogueLine => say('razen', '라젠', text);

/** 보증대에 한 사람을 모신 뒤의 말. `before`는 먼저 와 있던 사람 */
export function vouchLines(result: VouchResult, called: Witness, before?: Witness): readonly DialogueLine[] {
  switch (result) {
    case 'first': return [
      keeper(`${called.name}께서는 「${called.alias}」이라고 하셨습니다. 적었습니다.`),
      keeper('한 분 더 모셔 오십시오. 이름이 같아야 합니다.'),
    ];
    case 'knight': return [
      keeper('의무병은 기사단 소속입니다. 기사의 보증은 세지 않습니다.'),
      razen('사람은 좋던데. 아깝네.'),
    ];
    case 'stranger': return [
      keeper('서기관께서는 서류를 보셨을 뿐, 이분을 뵌 적은 없다고 하십니다. 보증이 되지 않습니다.'),
      razen('종이는 날 잘 알아. 종이만.'),
    ];
    case 'other-name': return [
      keeper(`앞의 분은 「${before?.alias}」, 이분은 「${called.alias}」. 두 사람을 들이려면 네 분이 필요합니다.`),
      hero('…한 사람이에요. 다시 할게요.'),
    ];
    case 'done': return [
      scene('성문 앞', '석공과 대장장이가 서로를 보더니, 나란히 라젠을 가리킨다. "말린 씨네."'),
      keeper('두 분 모두 「못 장수 말린」이라고 하셨습니다. 들어오십시오, 말린 씨.'),
      hero('…라젠이라고 부를게요.'),
      razen('맘대로 해. 못은 진짜로 팔았어.'),
    ];
  }
}
export const VOUCH_HINT: readonly DialogueLine[] = [
  keeper('성벽에는 두 사람이라고만 적혀 있습니다. 두 이름이라고는 적혀 있지 않습니다.'),
  hero('(같은 이름으로 아는 사람이 둘 있을 거야. 종탑 거리랑 광장에서 한 번씩 물어보자.)'),
];

/** 퍼즐이 도는 동안 저마다 라젠을 두고 하는 말 */
export const WITNESS_TALK: Record<WitnessId, readonly DialogueLine[]> = {
  'graben-merchant': [
    hero('성문 앞에 있는 분, 혹시 아세요? 둥근 지도통을 멘….'),
    say('graben-merchant', '그라벤 상인', '아, 렌! 고원 장터에서 지도를 샀어요. 비싸게 부르고, 웃으면서 반만 깎아 주던데요.'),
  ],
  'graben-medic': [
    hero('성문 앞의 저분, 만난 적 있으세요?'),
    say('graben-medic', '기사단 의무병', '지도장수 렌 씨 아닙니까. 벽 밑에서 길을 잃은 부상자를 데려다주신 적이 있습니다. 데려다준 값은 받아 가셨습니다.'),
  ],
  'graben-smith': [
    hero('성문 앞에 벽을 읽고 있는 사람, 아세요?'),
    say('graben-smith', '그라벤 대장장이', '말린 아니오? 못 장수. 못은 좋은데, 셈이 끝나면 꼭 하나가 모자라. 이상한 일이지.'),
  ],
  'graben-mason': [
    hero('성문 밖 벽에 기대 자던 분, 아는 분이에요?'),
    say('graben-mason', '석공', '말린 아저씨요? 채석장 길에서 못을 팔던데. 형님들이 단골이었어요. 못보다 소문을 더 많이 샀지만.'),
  ],
  'graben-clerk': [
    hero('성문 앞의 손님 말인데요.'),
    say('graben-clerk', '서기관', '통행 서류에서 이름은 보았습니다. 석 장에 이름이 셋이었습니다. 뵌 적은 없습니다.'),
  ],
};
