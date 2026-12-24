/**
 * 퍼즐 방이 헤매는 사람에게 한 번 귀띔할 때를 잰다: 실패가 `misses`번 쌓이거나, 나아가지 못한 채 `idleMs`가 지나면.
 * 귀띔한 뒤에는 처음부터 다시 센다. 8장의 무게의 방과 불의 방이 쓴다.
 */
export const PUZZLE_HINT = { misses: 2, idleMs: 40_000 } as const;

export class PuzzleHint {
  private misses = 0;
  private idleMs = 0;

  miss(): void { this.misses++; }

  /** 한 걸음 나아갔다 */
  progress(): void { this.misses = 0; this.idleMs = 0; }

  /** 지금 귀띔할 차례면 true (한 번만) */
  due(stepMs: number): boolean {
    this.idleMs += stepMs;
    if (this.misses < PUZZLE_HINT.misses && this.idleMs < PUZZLE_HINT.idleMs) return false;
    this.progress();
    return true;
  }
}
