import type { Point } from '../world/maps.ts';

/**
 * 「세 줄이 만나는 곳」 (16장 메인 2, docs/story-part4.md). 지도에 옮긴 흔적 넷 가운데 하나는 다른 짐승의 것이다.
 * 모양을 보고 그 하나를 치운 뒤, 남은 셋이 향한 쪽으로 줄을 돌리면 세 줄이 한 점에서 만난다.
 * 날짜가 아니라 모양과 방향으로 가린다. 그리기는 world/tableGames/LinesTable.ts.
 */
export type TraceId = 'tracks' | 'claws' | 'notebook' | 'frame';

/** 지도의 여덟 방향. 0이 동쪽이고 시계 방향으로 45°씩 */
export const HEADINGS = ['동', '남동', '남', '남서', '서', '북서', '북', '북동'] as const;

export interface Trace {
  readonly id: TraceId;
  readonly name: string;
  /** 무슨 모양인지 (다른 짐승을 가리는 실마리) */
  readonly shape: string;
  /** 어디로 향했는지 */
  readonly way: string;
  /** 지도 위의 자리 (가로세로 0~1) */
  readonly at: Point;
  /** 향한 쪽. 다른 짐승의 흔적에는 없다 */
  readonly heading?: number;
  readonly start: number;
}

export const TRACES: readonly Trace[] = [
  { id: 'tracks', name: '벽 밑 길의 발자국', shape: '네 줄로 나란하다', way: '벽 앞에서 북동쪽으로 비껴 끊겼다', at: { x: 0.26, y: 0.6 }, heading: 7, start: 2 },
  { id: 'claws', name: '채석장 바위턱의 발톱 자국', shape: '발톱 넷이 나란하다', way: '서쪽으로 기어올랐다', at: { x: 0.86, y: 0.32 }, heading: 4, start: 1 },
  { id: 'notebook', name: '요른의 공책', shape: '검은 줄이 줄지어 지난다', way: '셋째 거울에서 북서쪽 바위로 사라진다', at: { x: 0.66, y: 0.84 }, heading: 5, start: 0 },
  { id: 'frame', name: '휜 거울 테의 발톱 자국', shape: '훨씬 굵고 깊으며, 나란한 줄이 없다', way: '아래로 후려쳤다', at: { x: 0.86, y: 0.7 }, start: 6 },
];
/** 지도의 가로세로 비 (0~1 좌표를 화면에 놓을 때) */
export const MAP_ASPECT = 2;
/** 세 줄이 만나는 곳: 이리스가 늘 등을 기대던 돌 더미 */
export const MEETING_POINT: Point = { x: 0.4, y: 0.32 };

/** 방향이 화면에서 가리키는 쪽 */
export const headingVector = (heading: number): Point =>
  ({ x: Math.cos(heading * Math.PI / 4), y: Math.sin(heading * Math.PI / 4) });

export class ThreeLines {
  private readonly headings = new Map<TraceId, number>(TRACES.map(t => [t.id, t.start]));
  private removed = false;
  misses = 0;

  /** 지도에 남은 흔적 */
  get traces(): readonly Trace[] { return this.removed ? TRACES.filter(t => t.heading !== undefined) : TRACES; }
  /** 다른 짐승의 흔적을 치웠다 */
  get sorted(): boolean { return this.removed; }
  get done(): boolean { return this.removed && this.traces.every(t => this.fits(t.id)); }
  heading(id: TraceId): number { return this.headings.get(id)!; }
  fits(id: TraceId): boolean { return this.heading(id) === TRACES.find(t => t.id === id)!.heading; }

  /** 다른 짐승의 것으로 보고 치운다. 맞으면 true */
  dismiss(id: TraceId): boolean {
    this.removed ||= TRACES.find(t => t.id === id)!.heading === undefined;
    if (!this.removed) this.misses++;
    return this.removed;
  }

  /** 줄을 한 칸(45°) 돌린다 */
  turn(id: TraceId): void {
    if (this.removed) this.headings.set(id, (this.heading(id) + 1) % HEADINGS.length);
  }
}
