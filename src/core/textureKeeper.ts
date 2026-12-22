/**
 * 맵을 옮겨 다닐 때 어떤 그림을 GPU에 남길지 정한다 (Phaser 없음, tools/texture-keeper.test.mjs).
 * 지금 맵과 바로 앞 맵이 쓰는 그림만 남긴다. 바로 앞 맵까지 남기는 것은 집과 마을을 드나들 때마다 다시 읽지 않기 위해서다.
 */
export class TextureKeeper {
  private map?: string;
  private current = new Set<string>();
  private previous = new Set<string>();

  /** 맵에 들어온다. 같은 맵을 다시 여는 것(쉬기, 다시 시작)은 이동으로 치지 않는다. */
  enter(map: string): void {
    if (map === this.map) return;
    this.map = map;
    this.previous = this.current;
    this.current = new Set();
  }

  /** 지금 맵이 이 그림을 쓴다. */
  need(key: string): void {
    this.current.add(key);
  }

  /** 불러 둔 그림 가운데 지금 맵도 바로 앞 맵도 쓰지 않는 것 */
  stale(loaded: Iterable<string>): string[] {
    return [...loaded].filter(key => !this.current.has(key) && !this.previous.has(key));
  }
}
