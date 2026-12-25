import { PuzzleHint } from './puzzleHint.ts';

/**
 * 순례 승강대의 균형돌 (9장 메인 2 「순례자 아랫길」). 바구니에 돌을 담아 수레와 무게를 맞춘 뒤 손잡이를 당긴다.
 * 무게는 돌에 새긴 점으로, 수레의 무게는 곁의 표지로 읽는다: 빈 수레 여덟, 탄 사람 셋, 짐 한 자루에 하나.
 * 가벼우면 꿈쩍도 않고 무거우면 멈춤쇠가 걸린다. 다시 담으면 되므로 실패가 없다.
 * Phaser를 쓰지 않아 tools/white-cart.test.mjs가 직접 불러 검사한다.
 */
export const HOIST_LOAD = { wagon: 8, rider: 3, sack: 1 } as const;
/** 수레에 실린 것: 리네아 한 사람, 짐 두 자루 */
export const RIDERS = 1;
export const SACKS = 2;
export const HOIST_NEED = HOIST_LOAD.wagon + HOIST_LOAD.rider * RIDERS + HOIST_LOAD.sack * SACKS;
/** 균형돌의 무게 (돌에 새긴 점의 수) */
export const STONES = [6, 5, 4, 3] as const;

export type HoistPull = 'light' | 'heavy' | 'level';

export class CartHoist {
  private readonly loaded = STONES.map(() => false);
  private readonly hint = new PuzzleHint();
  solved = false;

  inBasket(stone: number): boolean { return this.loaded[stone] ?? false; }
  get weight(): number { return STONES.reduce<number>((sum, stone, i) => sum + (this.loaded[i] ? stone : 0), 0); }

  /** 돌을 바구니에 담거나 꺼낸다. 담았으면 true */
  toggle(stone: number): boolean {
    if (this.solved || !(stone in this.loaded)) return false;
    return this.loaded[stone] = !this.loaded[stone];
  }

  pull(): HoistPull {
    if (this.weight === HOIST_NEED) { this.solved = true; return 'level'; }
    this.hint.miss();
    return this.weight < HOIST_NEED ? 'light' : 'heavy';
  }

  /** 헤매는 동안 사제가 거들 차례면 true */
  hintDue(stepMs: number): boolean { return !this.solved && this.hint.due(stepMs); }
}
