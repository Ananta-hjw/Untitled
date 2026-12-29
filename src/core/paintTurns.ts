/**
 * 글자를 새로 그리는 일을 프레임마다 하나씩 나눠 하는 차례표 (Phaser 없음, tools/paint-turns.test.mjs).
 * 글자 하나를 다시 그리면 그림 한 장을 새로 올리는 값이 든다. 패링 한 번에 배너·연격·등급·태세 글자가 한꺼번에
 * 바뀌면 그 프레임이 늦어 화면이 툭 끊기므로, 몇 프레임에 걸쳐 하나씩 그린다.
 */

/** 한 걸음. 글자를 실제로 새로 그렸으면 true */
export type PaintStep = () => boolean | void;

export class PaintTurns {
  /** 넣은 순서대로 기다린다 */
  private readonly jobs = new Map<string, PaintStep[]>();

  has(key: string): boolean { return this.jobs.has(key); }

  /** 할 일을 넣는다. 같은 이름으로 기다리던 것은 차례를 지킨 채 새 것으로 바뀐다. */
  put(key: string, ...steps: PaintStep[]): void {
    this.jobs.set(key, steps);
  }

  drop(key: string): void { this.jobs.delete(key); }

  clear(): void { this.jobs.clear(); }

  /** 한 프레임에 한 번: 글자를 하나 새로 그릴 때까지만 한다. 그릴 것이 없던 걸음은 값이 들지 않으니 이어서 한다. */
  work(): void {
    while (this.next()) if (this.step()) return;
  }

  /** 기다리는 것을 지금 모두 한다 (화면 표시를 통째로 숨기기 전에) */
  flush(): void {
    while (this.next()) this.step();
  }

  private next(): string | undefined {
    return this.jobs.keys().next().value;
  }

  private step(): boolean {
    const key = this.next()!, steps = this.jobs.get(key)!;
    const step = steps.shift();
    // 걸음 안에서 같은 이름으로 다시 넣을 수 있으므로, 끝난 일은 부르기 전에 뺀다.
    if (!steps.length) this.jobs.delete(key);
    return step?.() === true;
  }
}
