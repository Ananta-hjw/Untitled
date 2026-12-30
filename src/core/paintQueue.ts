/**
 * 오래 걸리는 그림 칠하기를 잘게 나눠 프레임 사이에 하는 순서표 (Phaser 없음, tools/paint-queue.test.mjs).
 * 한꺼번에 하면 화면이 멈추므로 한 프레임에 정해진 시간만큼만 하고, 지금 필요한 것은 먼저 끝낸다.
 */
export interface PaintJob {
  /** 한 조각을 칠한다. 다 끝났으면 true */
  step(): boolean;
}

export class PaintQueue {
  private readonly clock: () => number;
  private readonly jobs = new Map<string, PaintJob>();
  /** 앞에서부터 칠할 차례 */
  private order: string[] = [];

  constructor(clock: () => number) { this.clock = clock; }

  get waiting(): number { return this.order.length; }
  /** 앞으로 칠할 것들 (차례대로) */
  get keys(): readonly string[] { return this.order; }

  /** 앞으로 칠할 것들을 새로 정한다. 목록에서 빠진 것은 하던 만큼 남겨 두었다가 다시 부르면 이어서 칠한다. */
  plan(keys: readonly string[], make: (key: string) => PaintJob): void {
    this.order = [...keys];
    for (const key of keys) if (!this.jobs.has(key)) this.jobs.set(key, make(key));
  }

  /** 지금 필요하다: 남은 조각을 바로 다 칠한다 */
  finish(key: string, make: (key: string) => PaintJob): void {
    const job = this.jobs.get(key) ?? make(key);
    while (!job.step());
    this.forget(key);
  }

  /** budgetMs 동안 칠한다(적어도 한 조각). 한 장이 끝나면 화면에 올리는 값이 드니 이번 프레임은 거기서 멈춘다. */
  work(budgetMs: number): void {
    const key = this.order[0], job = key === undefined ? undefined : this.jobs.get(key);
    if (key === undefined || !job) { this.order.shift(); return; }
    const until = this.clock() + budgetMs;
    do {
      if (job.step()) { this.forget(key); return; }
    } while (this.clock() < until);
  }

  private forget(key: string): void {
    this.jobs.delete(key);
    this.order = this.order.filter(k => k !== key);
  }
}
