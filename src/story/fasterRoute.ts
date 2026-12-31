import type { Point } from '../world/maps.ts';

/**
 * 「반나절보다 빠른 길」 (16장 서브, docs/story-part4.md). 편지 여섯 통을 돌릴 순서를 짠다.
 * 길목은 한 번씩만 지날 수 있고 두 곳은 막혔다. 더 갈 데가 없으면 처음 자리에서 다시 짠다(잃는 것 없음).
 * 그리기는 world/tableGames/RouteTable.ts.
 */
export type StopId = 'office' | 'infirmary' | 'bakery' | 'smithy' | 'store' | 'tower' | 'gate';
export interface Stop { readonly id: StopId; readonly name: string; readonly at: Point }

/** 청사에서 떠난다. 자리는 지도 위의 가로세로 0~1 */
export const STOPS: readonly Stop[] = [
  { id: 'office', name: '청사', at: { x: 0.12, y: 0.24 } },
  { id: 'tower', name: '종탑지기', at: { x: 0.46, y: 0.14 } },
  { id: 'infirmary', name: '의무실', at: { x: 0.86, y: 0.22 } },
  { id: 'bakery', name: '빵집', at: { x: 0.5, y: 0.5 } },
  { id: 'smithy', name: '대장간', at: { x: 0.88, y: 0.66 } },
  { id: 'store', name: '잡화점', at: { x: 0.14, y: 0.7 } },
  { id: 'gate', name: '성문', at: { x: 0.52, y: 0.88 } },
];
export type Lane = readonly [StopId, StopId];
/** 걸어갈 수 있는 길목 */
export const LANES: readonly Lane[] = [
  ['office', 'tower'], ['office', 'bakery'], ['tower', 'infirmary'], ['tower', 'bakery'], ['infirmary', 'bakery'],
  ['bakery', 'smithy'], ['bakery', 'store'], ['smithy', 'gate'], ['store', 'gate'],
];
/** 막힌 길목 둘 */
export const BLOCKED_LANES: readonly Lane[] = [['office', 'store'], ['infirmary', 'smithy']];

const joins = (lanes: readonly Lane[], a: StopId, b: StopId): boolean => lanes.some(([p, q]) => (p === a && q === b) || (p === b && q === a));

export type RouteMove = 'moved' | 'done' | 'stuck' | 'blocked' | 'far' | 'visited';

export class FasterRoute {
  private path: StopId[] = ['office'];
  retries = 0;

  get route(): readonly StopId[] { return this.path; }
  get here(): StopId { return this.path[this.path.length - 1]!; }
  get done(): boolean { return this.path.length === STOPS.length; }
  /** 지금 자리에서 갈 수 있는 곳 */
  get open(): readonly StopId[] { return STOPS.map(s => s.id).filter(id => !this.path.includes(id) && joins(LANES, this.here, id)); }

  /** 다음 집으로 간다. 갈 데가 없어지면('stuck') 처음 자리로 돌아온다 */
  go(to: StopId): RouteMove {
    if (this.path.includes(to)) return 'visited';
    if (joins(BLOCKED_LANES, this.here, to)) return 'blocked';
    if (!joins(LANES, this.here, to)) return 'far';
    this.path.push(to);
    if (this.done) return 'done';
    if (this.open.length) return 'moved';
    this.reset();
    this.retries++;
    return 'stuck';
  }

  reset(): void { this.path = ['office']; }
}
