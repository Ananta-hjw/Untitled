/** 창이 열려 있는 한 프레임에 창이 볼 수 있는 입력. 함수로 된 것은 부를 때 그 눌림을 쓴다. */
export interface OverlayInput {
  /** 이번 프레임의 길이 (ms) */
  readonly step: number;
  /** Esc */
  readonly escape: boolean;
  /** 창을 여닫는 단축키: 캐릭터 창의 탭(C, I), 전체 지도(M), 퀘스트 창(O) */
  readonly character?: 'status' | 'items';
  readonly map: boolean;
  readonly quest: boolean;
  /** 대화 키 (E, Enter) */
  talk(): boolean;
  /** 대화 키나 공격 키 (E, Enter, Space, J) */
  confirm(): boolean;
  /** Enter만 */
  enter(): boolean;
}

/** 열려 있는 동안 게임을 멈추는 창 하나 */
export interface Overlay {
  readonly isOpen: boolean;
  /** 맨 위에 열려 있는 동안 프레임마다 */
  update(input: OverlayInput): void;
  /** 안드로이드의 뒤로 가기 */
  back(): void;
}

/**
 * 게임을 멈추는 창들의 목록. 앞에 있을수록 먼저다(둘이 겹쳐 열리면 앞의 것이 입력을 받는다).
 * "열린 창이 있는가", "입력은 누가 받는가", "뒤로 가기는 무엇을 닫는가"가 모두 이 목록 하나를 따른다.
 * 그래서 새 창은 목록에 한 줄만 더하면 된다. Phaser를 모른다.
 */
export class OverlayStack {
  private readonly overlays: readonly Overlay[];

  constructor(overlays: readonly Overlay[]) {
    this.overlays = overlays;
  }

  get isOpen(): boolean { return !!this.top; }

  private get top(): Overlay | undefined {
    for (const overlay of this.overlays) if (overlay.isOpen) return overlay;
    return undefined;
  }

  /** 열린 창이 이 프레임을 맡았으면 true (게임은 멈춘다) */
  update(input: OverlayInput): boolean {
    const { top } = this;
    top?.update(input);
    return !!top;
  }

  /** 뒤로 가기를 열린 창이 받았으면 true */
  back(): boolean {
    const { top } = this;
    top?.back();
    return !!top;
  }
}

/**
 * 장면이 다시 시작되면 새로 만들어지는 창을 목록에 담는다: 창은 늘 지금 것을 꺼내 쓰고, 아직 없으면 닫힌 것으로 본다.
 */
export function overlay<T extends { readonly isOpen: boolean }>(
  panel: () => T | undefined,
  update: (panel: T, input: OverlayInput) => void,
  back: (panel: T) => void,
): Overlay {
  return {
    get isOpen() { return !!panel()?.isOpen; },
    update: input => update(panel()!, input),
    back: () => back(panel()!),
  };
}
