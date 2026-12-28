/**
 * 「세 군데에서 두드려 보기」 (13장 메인 1 「돌 속의 두드림」): 돌 더미 너머에 갇힌 석공들이 어디 있는지 소리로 찾는다.
 *  - 돌벽 앞 세 자리에서 한 번씩 두드린다. 두드리면 박자마다 땅의 동그라미가 커지다가, 대답이 돌아오는 순간 멈춘다.
 *    그러니 멈춘 동그라미의 테두리 어딘가에 사람들이 있다.
 *  - 세 동그라미의 테두리가 모두 지나는 틈이 답이다. 나머지 틈은 하나만 지나거나 하나도 지나지 않는다.
 *  - 잘못 짚어도 잃는 것은 없다.
 * Phaser를 쓰지 않아 tools/stone-knock.test.mjs가 직접 불러 검사한다. 그림은 world/stages/stoneGorge.ts, 틈 앞의 돌은 world/stoneGorge.ts.
 */
import type { Point } from '../world/maps.ts';

/** 바닥 원근: 세로는 가로보다 짧게 보인다 */
const SQUASH = 0.6;

export const STONE_KNOCK = {
  /** 한 박자의 길이와, 그동안 동그라미가 커지는 거리 */
  beatMs: 260,
  perBeat: 70,
  /** 테두리가 이만큼 가까이 지나면 닿은 것이다 */
  touch: 12,
} as const;

/** 두드리는 세 자리 */
export const KNOCK_SPOTS: readonly Point[] = [{ x: 1390, y: 800 }, { x: 1720, y: 1030 }, { x: 2090, y: 830 }];

export type KnockGapId = 'dry-crack' | 'wet-gap' | 'low-hole' | 'split-rock' | 'root-gap';
export interface KnockGap extends Point { readonly id: KnockGapId; readonly label: string }
/** 돌 더미의 틈. 답은 물 고이는 자리 옆(wet-gap) */
export const KNOCK_GAPS: readonly KnockGap[] = [
  { id: 'dry-crack', label: '마른 금', x: 1494, y: 566 },
  { id: 'wet-gap', label: '물 고인 틈', x: 1640, y: 610 },
  { id: 'low-hole', label: '낮은 구멍', x: 1529, y: 740 },
  { id: 'split-rock', label: '갈라진 바위', x: 1902, y: 621 },
  { id: 'root-gap', label: '뿌리 틈', x: 2072, y: 663 },
];
export const TRAPPED_AT: KnockGap = KNOCK_GAPS[1]!;

/** 바닥에 편 거리 */
export const knockDistance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, (a.y - b.y) / SQUASH);
/** 두드린 자리마다 대답이 돌아온 동그라미의 반지름 (바닥에 편 길이) */
export const answerRadius = (spot: number): number => knockDistance(KNOCK_SPOTS[spot]!, TRAPPED_AT);
/** 이 틈을 지나는 동그라미의 수 */
export const circlesThrough = (gap: Point): number =>
  KNOCK_SPOTS.filter((spot, i) => Math.abs(knockDistance(spot, gap) - answerRadius(i)) <= STONE_KNOCK.touch).length;

/** 땅에 그리는 동그라미 */
export interface KnockRing extends Point { readonly rx: number; readonly ry: number; readonly answered: boolean }

export class StoneKnock {
  misses = 0;
  private found = false;
  private readonly heard = new Set<number>();
  private knocking?: { spot: number; ms: number };

  get solved(): boolean { return this.found; }
  /** 두드리고 대답을 기다리는 중 */
  get waiting(): boolean { return !!this.knocking; }
  /** 세 자리에서 다 대답을 들었다 */
  get ready(): boolean { return this.heard.size === KNOCK_SPOTS.length; }
  heardAt(spot: number): boolean { return this.heard.has(spot); }

  /** 돌을 두드린다. 대답을 기다리는 동안에는 두드리지 않는다. */
  knock(spot: number): boolean {
    if (this.found || this.knocking || !KNOCK_SPOTS[spot]) return false;
    this.knocking = { spot, ms: 0 };
    return true;
  }

  /** 한 박자가 지날 때마다 'beat', 대답이 돌아오면 'answer' */
  step(ms: number): 'beat' | 'answer' | undefined {
    const now = this.knocking;
    if (!now) return undefined;
    const before = Math.floor(now.ms / STONE_KNOCK.beatMs);
    now.ms += ms;
    if (this.radius(now.ms) >= answerRadius(now.spot)) {
      this.heard.add(now.spot);
      this.knocking = undefined;
      return 'answer';
    }
    return Math.floor(now.ms / STONE_KNOCK.beatMs) > before ? 'beat' : undefined;
  }

  get rings(): readonly KnockRing[] {
    const { knocking } = this;
    const ring = (spot: number, r: number, answered: boolean): KnockRing => ({ ...KNOCK_SPOTS[spot]!, rx: r, ry: r * SQUASH, answered });
    const rings = [...this.heard].filter(spot => spot !== knocking?.spot).map(spot => ring(spot, answerRadius(spot), true));
    return knocking ? [...rings, ring(knocking.spot, this.radius(knocking.ms), false)] : rings;
  }

  /** 세 자리에서 다 들은 뒤 틈 하나를 짚는다. 맞으면 true */
  pick(id: KnockGapId): boolean {
    if (!this.ready) return false;
    if (id !== TRAPPED_AT.id) { this.misses++; return false; }
    return this.found = true;
  }

  settle(): void {
    KNOCK_SPOTS.forEach((_, i) => this.heard.add(i));
    this.knocking = undefined;
    this.found = true;
  }

  private radius(ms: number): number { return ms / STONE_KNOCK.beatMs * STONE_KNOCK.perBeat; }
}
