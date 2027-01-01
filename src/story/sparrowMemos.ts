/** 창에 겹쳐 볼 때 첫 장을 기준으로 두고, 두 번째와 세 번째 장을 맞춘다. */
export const MEMO_ORDINALS = ['첫째 장', '둘째 장', '셋째 장'] as const;
export type MemoIndex = 0 | 1 | 2;
export interface MemoPose {
  readonly turns: number;
  readonly flipped: boolean;
}

export const MEMO_TARGETS: readonly [MemoPose, MemoPose, MemoPose] = [
  { turns: 0, flipped: false },
  { turns: 1, flipped: false },
  { turns: 3, flipped: true },
];

export class SparrowMemos {
  current: MemoIndex = 0;
  readonly poses: [MemoPose, MemoPose, MemoPose] = [
    { turns: 0, flipped: false },
    { turns: 0, flipped: false },
    { turns: 0, flipped: false },
  ];

  selectNext(): void { this.current = this.current === 0 ? 1 : this.current === 1 ? 2 : 0; }

  rotate(): void {
    const { turns, flipped } = this.poses[this.current];
    this.poses[this.current] = { turns: (turns + 1) % 4, flipped };
  }

  flip(): void {
    const { turns, flipped } = this.poses[this.current];
    // 그릴 때 회전 뒤 로컬 X축 반전을 적용하므로, 화면상 좌우 반전은 (4 - turns) % 4와 같다.
    this.poses[this.current] = { turns: (4 - turns) % 4, flipped: !flipped };
  }

  get matched(): boolean {
    return this.poses.every(({ turns, flipped }, i) =>
      turns === MEMO_TARGETS[i]!.turns && flipped === MEMO_TARGETS[i]!.flipped);
  }
}
