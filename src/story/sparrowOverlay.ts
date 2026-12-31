/**
 * 「겹쳐 보기」 (16장 메인 1, docs/story-part4.md). 리네아가 보낸 얇은 종이 석 장을 돌리고 뒤집어 겹친다.
 * 첫 장은 그대로 두고 둘째·셋째 장을 맞춘다. 참새 셋이 모두 겹치면 흩어진 획이 모여 문장이 되고,
 * 석 장의 점이 한데 만나는 밤이 셋 나온다. 틀려도 잃는 것이 없다. 그리기는 world/tableGames/SparrowTable.ts.
 */
export type Turn = 0 | 1 | 2 | 3;
/** 종이 한 장의 놓인 모양: 뒤집고(flipped) 나서 시계 방향으로 turn × 90° 돌린 것 */
export interface SheetPose { readonly turn: Turn; readonly flipped: boolean }

/** 책상에 흩어진 처음 모양 */
export const SHEET_START: readonly SheetPose[] = [
  { turn: 0, flipped: false }, { turn: 3, flipped: false }, { turn: 1, flipped: true },
];
export const LETTER_SENTENCE = '시아가 왔었다';

/** 달력의 칸 (열 0~6, 줄 0~4) */
export type NightCell = `${number}-${number}`;
/** 장마다 찍힌 점: 꽃이 시든 날, 창문 끈이 다시 묶인 날, 반점이 번지지 않고 몸이 편했던 날 */
export const NIGHT_DOTS: readonly (readonly NightCell[])[] = [
  ['1-0', '3-1', '4-2', '0-3', '5-4'],
  ['1-0', '6-0', '4-2', '2-3', '5-4'],
  ['1-0', '5-1', '4-2', '3-4', '5-4'],
];
/** 석 장의 점이 모두 만나는 밤 */
export const meetingNights = (dots = NIGHT_DOTS): readonly NightCell[] =>
  dots[0]!.filter(night => dots.every(sheet => sheet.includes(night)));

export const HINT_AFTER = 3;

export class SparrowOverlay {
  private poses: SheetPose[] = [...SHEET_START];
  misses = 0;
  done = false;

  get sheets(): readonly SheetPose[] { return this.poses; }
  get aligned(): boolean { return this.poses.every(p => p.turn === 0 && !p.flipped); }
  get hinting(): boolean { return this.misses >= HINT_AFTER; }

  /** 보이는 그대로 시계 방향으로 한 번 돌린다 */
  turn(sheet: 1 | 2): void {
    const { turn, flipped } = this.poses[sheet]!;
    this.poses[sheet] = { turn: ((turn + 1) % 4) as Turn, flipped };
  }

  /** 보이는 그대로 왼쪽과 오른쪽을 바꿔 뒤집는다 */
  flip(sheet: 1 | 2): void {
    const { turn, flipped } = this.poses[sheet]!;
    this.poses[sheet] = { turn: ((4 - turn) % 4) as Turn, flipped: !flipped };
  }

  /** 창에 대 본다. 참새 셋이 모두 겹쳤으면 true */
  hold(): boolean {
    if (this.aligned) this.done = true;
    else this.misses++;
    return this.done;
  }
}
