// 처음 열 때 만드는 창 (Phaser 없음, tools/lazy-panel.test.mjs).
// 창 하나는 글자만 수십~백수십 개라, 맵에 들어갈 때마다 모두 만들면 그만큼 멈칫한다. 대부분은 그 맵에서 열리지도 않는다.

/** 창을 쓰는 쪽이 아는 것: 이미 만들었으면 그것(made), 지금 필요하면 만들어서(get) */
export interface PanelHandle<T> {
  /** 이미 만든 창. 열려 있는지 묻거나 내용을 새로 그릴 때 쓴다(아직 없으면 할 일이 없다). */
  readonly made: T | undefined;
  /** 창을 연다: 아직 없으면 지금 만든다. */
  get(): T;
}

export class LazyPanel<T extends { layout(width: number): void }> implements PanelHandle<T> {
  private panel?: T;
  private width?: number;
  private readonly make: () => T;

  constructor(make: () => T) {
    this.make = make;
  }

  get made(): T | undefined { return this.panel; }

  get(): T {
    if (!this.panel) {
      this.panel = this.make();
      if (this.width !== undefined) this.panel.layout(this.width);
    }
    return this.panel;
  }

  /** 화면 너비가 바뀌었다. 아직 없는 창은 만들 때 이 너비로 자리를 잡는다. */
  layout(width: number): void {
    this.width = width;
    this.panel?.layout(width);
  }
}
