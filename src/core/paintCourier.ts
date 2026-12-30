/**
 * 배경 일꾼들에게 그림 칠하기를 맡기고 받아 두는 심부름꾼 (Phaser 없음, tools/paint-courier.test.mjs).
 * 일꾼마다 한 번에 한 장씩, 먼저 쓸 것부터 맡긴다. 다 된 그림은 부르는 쪽이 한 장씩 가져가 화면에 올린다.
 */
export type PaintLane<T> = (key: string) => Promise<T | undefined>;

export class PaintCourier<T extends { close(): void }> {
  private readonly idle: PaintLane<T>[];
  /** 아직 맡기지 않은 것 (먼저 쓸 것부터) */
  private order: string[] = [];
  private readonly away = new Set<string>();
  private wanted = new Set<string>();
  private readonly done = new Map<string, T>();
  private readonly lost: string[] = [];

  constructor(lanes: readonly PaintLane<T>[]) { this.idle = [...lanes]; }

  /** 아직 가져가지 않은 장 수 (맡긴 것, 맡길 것, 다 된 것) */
  get waiting(): number { return this.wanted.size; }

  /** 앞으로 쓸 것들을 새로 정한다. 목록에서 빠진 것은 그만두고, 이미 맡겼으면 돌아올 때 버린다. */
  plan(keys: readonly string[]): void {
    this.wanted = new Set(keys);
    for (const [key, item] of this.done) if (!this.wanted.has(key)) { this.done.delete(key); item.close(); }
    this.lost.length = 0;
    this.order = keys.filter(key => !this.away.has(key) && !this.done.has(key));
    this.send();
  }

  /** 다 된 그림을 가져간다. 이름을 대면 그 그림을(없으면 이제 필요 없다고 보고 맡긴 것도 거둔다), 아니면 먼저 온 것을 준다. */
  take(key?: string): { key: string; item: T } | undefined {
    const picked = key ?? this.done.keys().next().value;
    if (picked === undefined) return undefined;
    const item = this.done.get(picked);
    this.done.delete(picked);
    this.wanted.delete(picked);
    this.order = this.order.filter(k => k !== picked);
    return item && { key: picked, item };
  }

  /** 일꾼이 못 칠한 것: 부르는 쪽이 직접 칠한다 */
  takeLost(): string[] {
    const lost = this.lost.splice(0).filter(key => this.wanted.has(key));
    for (const key of lost) this.wanted.delete(key);
    return lost;
  }

  private send(): void {
    while (this.idle.length && this.order.length) {
      const lane = this.idle.shift()!, key = this.order.shift()!;
      this.away.add(key);
      void lane(key).catch(() => undefined).then(item => {
        this.idle.push(lane);
        this.away.delete(key);
        if (!item) this.lost.push(key);
        else if (this.wanted.has(key)) this.done.set(key, item);
        else item.close();
        this.send();
      });
    }
  }
}
