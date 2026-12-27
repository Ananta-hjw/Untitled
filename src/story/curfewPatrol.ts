import { STREET_LANDMARK_AT, type StreetLandmarkId } from '../world/grabenStreet.ts';
import type { Point } from '../world/maps.ts';
import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 12장 메인 3 「종이 열 번 울리면」의 놀이 「달라진 것 찾기」 (docs/story-part3.md 제12장).
 * 메인 1 낮 산책에서 이리스가 짚어 준 종탑 거리의 다섯 곳이, 통금 밤에 달라져 있다.
 * 그대로인 곳도 섞여 있어, 낮의 모습과 견주어 골라야 한다(그대로인 곳을 살펴봐도 잃는 것은 없고, 두 번 헛짚으면 이리스가 귀띔한다).
 * 다섯을 모두 살펴보면 성벽 위 전망으로 이어진다. Phaser를 쓰지 않아 테스트가 직접 검사한다.
 */
export type CurfewDecoyId = 'office' | 'store' | 'infirmary' | 'south-lamp';

/** 통금 밤에 살펴볼 수 있는 자리 하나 */
export interface CurfewSpot {
  readonly id: StreetLandmarkId | CurfewDecoyId;
  readonly spotId: string;
  readonly at: Point;
  /** 살펴봤을 때의 대사 */
  readonly nightLines: readonly DialogueLine[];
}

/** 낮과 달라진 자리 */
export interface CurfewDiff extends CurfewSpot {
  readonly id: StreetLandmarkId;
  /** 이리스의 귀띔 (아직 못 찾은 자리를 넌지시 알려 준다) */
  readonly hint: string;
}

const iris = (text: string): DialogueLine => say('iris', '이리스', text);

export const CURFEW_DIFFS: readonly CurfewDiff[] = [
  {
    id: 'fountain', spotId: 'curfew-diff-fountain', at: STREET_LANDMARK_AT.fountain,
    nightLines: [
      scene('광장 분수', '낮에 넘치던 물길이 잠겨 바닥이 말라 있다. 수로 뚜껑이 손가락 두 마디쯤 비뚤어져 있다.'),
      iris('어? 분수 물은 한밤중에도 안 잠그는데. 누가 수로 쪽을 건드렸네.'),
    ],
    hint: '가운데 분수 소리, 지금 안 들리지 않아? 낮에는 찰랑였는데.',
  },
  {
    id: 'board', spotId: 'curfew-diff-board', at: STREET_LANDMARK_AT.board,
    nightLines: [
      scene('현상금 게시판', '게시판 아래 돌바닥에 반쯤 찢긴 순찰 명령서 조각이 떨어져 있다. 날짜가 사흘 전이다.'),
      iris('사흘 전 명령서…? 그거 벽 밑 교대 명령이잖아. 왜 여기 떨어져 있지?'),
    ],
    hint: '현상금 게시판 밑에 뭔가 하얀 종이가 떨어져 있는 것 같아.',
  },
  {
    id: 'smithy', spotId: 'curfew-diff-smithy', at: STREET_LANDMARK_AT.smithy,
    nightLines: [
      scene('종탑 대장간', '모루 옆 물통 가장자리가 젖어 있고, 진흙 묻은 굵은 발자국 둘이 북쪽 쪽문으로 이어진다.'),
      hero('…성 밖 흙이야. 아까 야영지에서 본 거랑 같아.'),
    ],
    hint: '동쪽 대장간 모루 앞 물통 쪽이 유난히 젖어 보여.',
  },
  {
    id: 'lantern', spotId: 'curfew-diff-lantern', at: STREET_LANDMARK_AT.lantern,
    nightLines: [
      scene('종탑 앞 가로등', '다른 가로등은 다 켜져 있는데 이 자리만 꺼져 있다. 기름통 뚜껑이 열려 있고 심지가 꺾여 있다.'),
      iris('일부러 껐네. 여기 불이 꺼지면 저쪽 쪽문 앞이 딱 어두워지거든.'),
    ],
    hint: '종탑 왼쪽 가로등만 유독 어둡지 않아?',
  },
  {
    id: 'side-gate', spotId: 'curfew-diff-side-gate', at: STREET_LANDMARK_AT['side-gate'],
    nightLines: [
      scene('종탑 아래 쪽문', '단단히 채워져 있어야 할 빗장이 반쯤 풀려 틈이 벌어져 있다. 문 너머에서 낮은 발소리가 울린다.'),
      iris('시온, 저기… 쪽문 안쪽에 누가 있어. 여기선 안 보이네. 이따 성벽 위에서 내려다보자.'),
    ],
    hint: '북동쪽 종탑 아래 쪽문 빗장, 낮이랑 좀 달라 보이지 않아?',
  },
];

export const CURFEW_DIFF_COUNT = CURFEW_DIFFS.length;

/** 낮과 그대로인 자리: 수상해 보여도 다섯 곳에 들지 않는다 */
export const CURFEW_DECOYS: readonly CurfewSpot[] = [
  {
    id: 'office', spotId: 'curfew-same-office', at: { x: 460, y: 735 },
    nightLines: [
      scene('서기관 청사', '문은 잠겨 있고, 창 안쪽 책상에 촛불 하나가 켜져 있다.'),
      iris('서기관님은 늘 저래. 통금 종이 울려도 서류는 안 끝나거든. 여긴 그대로야.'),
    ],
  },
  {
    id: 'store', spotId: 'curfew-same-store', at: { x: 420, y: 1535 },
    nightLines: [
      scene('종탑 잡화점', '덧문이 내려져 있고, 문 앞에 빈 바구니가 엎어져 있다.'),
      iris('바구니는 낮에도 저기 엎어져 있었어. 고양이가 못 들어가게 해 두는 거래.'),
    ],
  },
  {
    id: 'infirmary', spotId: 'curfew-same-infirmary', at: { x: 1840, y: 705 },
    nightLines: [
      scene('기사단 의무실', '문틈으로 약초 냄새가 새어 나온다. 안에서 누가 코를 곤다.'),
      iris('의무병이야. 다친 사람 없는 날엔 저렇게 푹 자. 여긴 아무 일 없어.'),
    ],
  },
  {
    id: 'south-lamp', spotId: 'curfew-same-lamp', at: { x: 1440, y: 1895 },
    nightLines: [
      scene('남쪽 가로등', '기름이 넉넉하고, 불빛도 흔들리지 않는다.'),
      iris('이건 멀쩡하네. 다른 가로등도 다 이렇게 켜져 있어야 해.'),
    ],
  },
];

/** 통금 밤에 살펴볼 수 있는 모든 자리 */
export const CURFEW_SPOTS: readonly CurfewSpot[] = [...CURFEW_DIFFS, ...CURFEW_DECOYS];

const isDiff = (id: CurfewSpot['id']): id is StreetLandmarkId => CURFEW_DIFFS.some(d => d.id === id);

/** 통금 밤 「달라진 것 찾기」 진행 상태 */
export class CurfewPatrolRun {
  readonly found = new Set<StreetLandmarkId>();
  /** 살펴본 자리 모두 (그대로인 곳도 한 번 보면 다시 묻지 않는다) */
  readonly checked = new Set<CurfewSpot['id']>();

  get count(): number { return this.found.size; }
  get done(): boolean { return this.found.size >= CURFEW_DIFF_COUNT; }

  /** 자리를 살펴본다. 달라진 곳을 새로 찾았으면 'new', 낮과 그대로면 'same', 이미 본 자리면 'seen' */
  inspect(id: CurfewSpot['id']): 'new' | 'same' | 'seen' {
    if (this.checked.has(id)) return 'seen';
    this.checked.add(id);
    if (!isDiff(id)) return 'same';
    this.found.add(id);
    return 'new';
  }

  /** 아직 못 찾은 첫 자리의 이리스 힌트 */
  nextHint(): string | undefined {
    return CURFEW_DIFFS.find(d => !this.found.has(d.id))?.hint;
  }

  settle(): void {
    for (const d of CURFEW_DIFFS) {
      this.found.add(d.id);
      this.checked.add(d.id);
    }
  }
}
