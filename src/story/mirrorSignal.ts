/**
 * 「거울 신호」 (11장 메인 2 「벽 밑의 순찰병」): 신호대의 거울 셋을 돌려 햇빛을 그라벤의 망루까지 보낸다.
 *  - 첫 거울은 늘 해를 받는다. 거울은 받은 빛을 제가 보는 쪽(여덟 방향)으로 곧게 보낸다.
 *  - 빛은 바위에 막히고, 거울에 닿으면 그 거울이 보는 쪽으로 다시 나간다. 망루 칸에 닿으면 끝난다.
 *  - 곧장 가는 길은 바위에 막혀 있어 다른 거울을 거쳐 돌아가야 한다.
 * Phaser를 쓰지 않아 tools/mirror-signal.test.mjs가 직접 불러 검사한다. 판의 자리는 world/plateauFoot.ts의 MIRROR_FIELD, 그림은 world/stages/plateauFoot.ts.
 */
export interface Cell { readonly col: number; readonly row: number }
export const BOARD = { cols: 8, rows: 6 } as const;
/** 0이 북쪽, 시계 방향으로 45도씩 */
export const FACINGS: readonly Cell[] = [
  { col: 0, row: -1 }, { col: 1, row: -1 }, { col: 1, row: 0 }, { col: 1, row: 1 },
  { col: 0, row: 1 }, { col: -1, row: 1 }, { col: -1, row: 0 }, { col: -1, row: -1 },
];
export const FACING_NAMES = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽'] as const;

export const MIRRORS: readonly (Cell & { readonly start: number })[] = [
  { col: 1, row: 4, start: 1 }, { col: 5, row: 0, start: 4 }, { col: 5, row: 4, start: 3 },
];
export const MIRROR_ROCKS: readonly Cell[] = [{ col: 3, row: 2 }, { col: 6, row: 3 }, { col: 2, row: 1 }, { col: 3, row: 5 }];
/** 망루로 이어지는 칸 (판의 오른쪽 위) */
export const TOWER: Cell = { col: 7, row: 0 };

const same = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row;

export interface Beam {
  /** 빛이 꺾이는 칸들. 첫 칸은 첫 거울 */
  readonly path: readonly Cell[];
  readonly end: 'tower' | 'rock' | 'away' | 'loop';
}

export class MirrorSignal {
  readonly facings: number[] = MIRRORS.map(m => m.start);

  /** 거울을 시계 방향으로 한 칸(45도) 돌린다 */
  turn(index: number): void {
    this.facings[index] = (this.facings[index]! + 1) % FACINGS.length;
  }

  get beam(): Beam {
    const path: Cell[] = [MIRRORS[0]!], lit = new Set<number>([0]);
    let mirror = 0;
    for (;;) {
      const way = FACINGS[this.facings[mirror]!]!;
      let at = path[path.length - 1]!;
      for (;;) {
        const next = { col: at.col + way.col, row: at.row + way.row };
        if (next.col < 0 || next.row < 0 || next.col >= BOARD.cols || next.row >= BOARD.rows) return { path: [...path, next], end: 'away' };
        at = next;
        if (same(at, TOWER)) return { path: [...path, at], end: 'tower' };
        if (MIRROR_ROCKS.some(rock => same(rock, at))) return { path: [...path, at], end: 'rock' };
        const hit = MIRRORS.findIndex(m => same(m, at));
        if (hit < 0) continue;
        path.push(at);
        if (lit.has(hit)) return { path, end: 'loop' };
        lit.add(hit);
        mirror = hit;
        break;
      }
    }
  }

  get solved(): boolean { return this.beam.end === 'tower'; }

  settle(): void { this.facings.splice(0, 3, 2, 2, 0); }
}
