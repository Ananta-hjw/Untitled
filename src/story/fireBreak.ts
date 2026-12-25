/**
 * 10장 메인 1 「협곡의 잿불」의 퍼즐 불길 끊기 (docs/story-part2.md 제10장).
 * 마른 풀밭을 칸으로 나눈다. 한 칸을 벨 때마다 불도 바람을 타고 한 칸 번진다(동쪽과 위아래로, 바람이 부는 서쪽으로는 되돌아가지 않는다).
 * 불이 옮겨붙을 풀이 없어지면 불길이 끊긴다. 수레가 있는 동쪽 끝 칸에 닿거나 낫질을 다 쓰면 처음부터 다시 한다(잃는 것은 없다).
 * Phaser를 쓰지 않아 tools/chapter-ten.test.mjs가 직접 불러 검사한다. 그림은 world/stages/gorgeEmbers.ts가 그린다.
 */

/** `F` 불 · `#` 돌바닥(불이 못 건넌다) · `.` 마른 풀. 가장 적게 베면 네 번에 끊긴다. */
export const FIRE_FIELD: readonly string[] = [
  '.......',
  'F......',
  '.##..#.',
  'F......',
  '.......',
];
export const FIELD_COLS = FIRE_FIELD[0]!.length;
export const FIELD_ROWS = FIRE_FIELD.length;
/** 불이 들이닥치기 전에 벨 수 있는 횟수 */
export const FIELD_CUTS = 5;

export type FieldCell = 'grass' | 'stone' | 'fire' | 'cut';
export interface CellAt { readonly col: number; readonly row: number }
export type CutResult = 'nothing' | 'cut' | 'held' | 'reached' | 'spent';

/** 이렇게 베면 네 번에 끊긴다 (이미 끊어 낸 풀밭을 다시 그릴 때와 테스트가 쓴다) */
export const HOLDING_CUTS: readonly CellAt[] = [{ col: 1, row: 0 }, { col: 2, row: 1 }, { col: 3, row: 3 }, { col: 3, row: 4 }];

const CELL_OF: Record<string, FieldCell> = { F: 'fire', '#': 'stone', '.': 'grass' };
/** 바람은 동쪽으로 분다 */
const SPREAD = [[1, 0], [0, 1], [0, -1]] as const;

export class FireBreak {
  private cells: FieldCell[][] = [];
  /** 남은 낫질 */
  left = FIELD_CUTS;
  held = false;

  constructor() { this.reset(); }

  reset(): void {
    this.cells = FIRE_FIELD.map(row => [...row].map(mark => CELL_OF[mark]!));
    this.left = FIELD_CUTS;
    this.held = false;
  }

  at(col: number, row: number): FieldCell | undefined { return this.cells[row]?.[col]; }

  /** 다음에 옮겨붙을 칸 */
  next(): CellAt[] {
    const next = new Map<string, CellAt>();
    this.each((col, row, cell) => {
      if (cell !== 'fire') return;
      for (const [dc, dr] of SPREAD) {
        if (this.at(col + dc, row + dr) === 'grass') next.set(`${col + dc},${row + dr}`, { col: col + dc, row: row + dr });
      }
    });
    return [...next.values()];
  }

  /** 한 칸을 벤다. 이어서 불이 한 칸 번진다. */
  cut(col: number, row: number): CutResult {
    if (this.held || this.left <= 0 || this.at(col, row) !== 'grass') return 'nothing';
    this.cells[row]![col] = 'cut';
    this.left--;
    const caught = this.next();
    for (const cell of caught) this.cells[cell.row]![cell.col] = 'fire';
    if (caught.some(cell => cell.col === FIELD_COLS - 1)) return 'reached';
    if (!this.next().length) { this.held = true; return 'held'; }
    return this.left > 0 ? 'cut' : 'spent';
  }

  each(visit: (col: number, row: number, cell: FieldCell) => void): void {
    this.cells.forEach((line, row) => line.forEach((cell, col) => visit(col, row, cell)));
  }
}
