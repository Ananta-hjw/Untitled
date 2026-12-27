import { STREET_LANDMARK_AT, type StreetLandmarkId } from '../world/grabenStreet.ts';
import type { Point } from '../world/maps.ts';
import { hero, say, scene } from './chapterSixParts.ts';
import type { DialogueLine } from './dialogues.ts';

/**
 * 12장 메인 3 「종이 열 번 울리면」의 놀이 「달라진 것 찾기」 (docs/story-part3.md 제12장).
 * 메인 1 낮 산책에서 이리스가 짚어 준 종탑 거리의 다섯 곳이, 통금 밤에 달라져 있다.
 * 다섯을 모두 살펴보면 성벽 위 전망으로 이어진다. Phaser를 쓰지 않아 테스트가 직접 검사한다.
 */
export interface CurfewDiff {
  readonly id: StreetLandmarkId;
  readonly spotId: string;
  readonly label: string;
  readonly at: Point;
  /** 낮에 살펴봤을 때의 모습 */
  readonly dayNote: string;
  /** 통금 밤에 달라진 점을 찾았을 때의 대사 */
  readonly nightLines: readonly DialogueLine[];
  /** 이리스의 귀띔 (아직 못 찾은 자리를 넌지시 알려 준다) */
  readonly hint: string;
}

const iris = (text: string): DialogueLine => say('iris', '이리스', text);

export const CURFEW_DIFFS: readonly CurfewDiff[] = [
  {
    id: 'fountain', spotId: 'curfew-diff-fountain', label: '◆ 마른 분수', at: STREET_LANDMARK_AT.fountain,
    dayNote: '맑은 물이 찰랑이는 광장 분수다.',
    nightLines: [
      scene('광장 분수', '낮에 넘치던 물길이 잠겨 바닥이 말라 있다. 수로 뚜껑이 손가락 두 마디쯤 비뚤어져 있다.'),
      iris('어? 분수 물은 한밤중에도 안 잠그는데. 누가 수로 쪽을 건드렸네.'),
    ],
    hint: '가운데 분수 소리, 지금 안 들리지 않아? 낮에는 찰랑였는데.',
  },
  {
    id: 'board', spotId: 'curfew-diff-board', label: '◆ 찢긴 명령서', at: STREET_LANDMARK_AT.board,
    dayNote: '시민들이 붙인 현상금 의뢰서가 빽빽하다.',
    nightLines: [
      scene('현상금 게시판', '게시판 아래 돌바닥에 반쯤 찢긴 순찰 명령서 조각이 떨어져 있다. 날짜가 사흘 전이다.'),
      iris('사흘 전 명령서…? 그거 벽 밑 교대 명령이잖아. 왜 여기 떨어져 있지?'),
    ],
    hint: '현상금 게시판 밑에 뭔가 하얀 종이가 떨어져 있는 것 같아.',
  },
  {
    id: 'smithy', spotId: 'curfew-diff-smithy', label: '◆ 젖은 발자국', at: STREET_LANDMARK_AT.smithy,
    dayNote: '대장간 화덕은 밤에도 식지 않게 재로 덮어 둔다.',
    nightLines: [
      scene('종탑 대장간', '모루 옆 물통 가장자리가 젖어 있고, 진흙 묻은 굵은 발자국 둘이 북쪽 쪽문으로 이어진다.'),
      hero('…성 밖 흙이야. 아까 야영지에서 본 거랑 같아.'),
    ],
    hint: '동쪽 대장간 모루 앞 물통 쪽이 유난히 젖어 보여.',
  },
  {
    id: 'lantern', spotId: 'curfew-diff-lantern', label: '◆ 꺼진 가로등', at: STREET_LANDMARK_AT.lantern,
    dayNote: '종탑 계단 앞 가로등. 통금 종이 울리면 불을 켠다.',
    nightLines: [
      scene('종탑 앞 가로등', '다른 가로등은 다 켜져 있는데 이 자리만 꺼져 있다. 기름통 뚜껑이 열려 있고 심지가 꺾여 있다.'),
      iris('일부러 껐네. 여기 불이 꺼지면 저쪽 쪽문 앞이 딱 어두워지거든.'),
    ],
    hint: '종탑 왼쪽 가로등만 유독 어둡지 않아?',
  },
  {
    id: 'side-gate', spotId: 'curfew-diff-side-gate', label: '◆ 풀린 쪽문 빗장', at: STREET_LANDMARK_AT['side-gate'],
    dayNote: '종탑 동쪽의 작은 쪽문. 늘 빗장이 단단히 채워져 있다.',
    nightLines: [
      scene('종탑 아래 쪽문', '단단히 채워져 있어야 할 빗장이 반쯤 풀려 틈이 벌어져 있다. 문 너머에서 낮은 발소리가 울린다.'),
      iris('시온, 저기… 쪽문 안쪽에서 누가 만나고 있어. 성벽 위 전망으로 올라가 보자!'),
    ],
    hint: '북동쪽 종탑 아래 쪽문 빗장, 낮이랑 좀 달라 보이지 않아?',
  },
];

export const CURFEW_DIFF_COUNT = CURFEW_DIFFS.length;

/** 통금 밤 「달라진 것 찾기」 진행 상태 */
export class CurfewPatrolRun {
  readonly found = new Set<StreetLandmarkId>();

  get count(): number { return this.found.size; }
  get done(): boolean { return this.found.size >= CURFEW_DIFF_COUNT; }

  /** 자리를 살펴본다. 새로 찾았으면 'new', 이미 본 자리면 'seen' */
  inspect(id: StreetLandmarkId): 'new' | 'seen' {
    if (this.found.has(id)) return 'seen';
    this.found.add(id);
    return 'new';
  }

  /** 아직 못 찾은 첫 자리의 이리스 힌트 */
  nextHint(): string | undefined {
    return CURFEW_DIFFS.find(d => !this.found.has(d.id))?.hint;
  }

  settle(): void {
    for (const d of CURFEW_DIFFS) this.found.add(d.id);
  }
}
