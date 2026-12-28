/**
 * 바뀌지 않은 도형을 다시 계산하지 않게 적어 두는 테이프 (Phaser 없음, tools/draw-tape.test.mjs).
 *
 * Phaser의 Graphics는 그대로 있는 그림도 프레임마다 원호를 100마디로 나누고 다각형을 삼각형으로 쪼갠다.
 * 체력 막대와 공명 구슬처럼 거의 바뀌지 않는 그림이 그 비용의 대부분이었다. 명령이 지난 프레임과 같으면
 * 한 번 계산해 둔 삼각형을 그대로 다시 내고, 화면 위치만 옮겨졌으면 꼭짓점만 민다.
 */

/** 그림을 화면에 놓는 변환 (a~d: 크기와 회전, e·f: 위치) */
export interface DrawMatrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

export class DrawTape {
  /** 이어 붙인 삼각형들: 꼭짓점 번호, 좌표(x, y), 색 */
  readonly indexes: number[] = [];
  readonly colors: number[] = [];
  private readonly vertices: number[] = [];
  private readonly moved: number[] = [];
  private readonly tintedBuf: number[] = [];
  private readonly commands: unknown[] = [];
  private at?: DrawMatrix;
  private look = NaN;

  /** 명령이 지난번과 같으면 true. 다르면 새 명령을 외우고 적어 둔 삼각형을 버린다. */
  unchanged(commands: readonly unknown[]): boolean {
    const old = this.commands, { length } = commands;
    let same = old.length === length;
    for (let i = 0; same && i < length; i++) same = old[i] === commands[i];
    if (same) return true;
    old.length = length;
    for (let i = 0; i < length; i++) old[i] = commands[i];
    this.at = undefined;
    return false;
  }

  /**
   * 적어 둔 삼각형을 이 자리에 다시 쓸 수 있는가.
   * 위치(e·f), 축 정렬 확대/축소(카메라 줌 펀치 등 a·d), 투명도 감소(페이드아웃 look <= this.look)는
   * 삼각형을 다시 쪼개지 않고 꼭짓점·알파만 갱신해 재사용한다.
   */
  fits({ a, b, c, d }: DrawMatrix, look: number): boolean {
    const { at } = this;
    if (!at) return false;
    const alphaOk = this.look === look || (this.look > 0.001 && look >= 0 && look <= this.look + 1e-6);
    if (!alphaOk) return false;
    if (at.a === a && at.b === b && at.c === c && at.d === d) return true;
    return at.b === 0 && at.c === 0 && b === 0 && c === 0 && at.a !== 0 && at.d !== 0;
  }

  /** 새로 적기 시작한다. 이어서 add로 도형을 차례로 넣는다. */
  begin({ a, b, c, d, e, f }: DrawMatrix, look: number): void {
    this.indexes.length = this.vertices.length = this.colors.length = 0;
    this.at = { a, b, c, d, e, f };
    this.look = look;
  }

  add(indexes: ArrayLike<number>, vertices: ArrayLike<number>, colors: ArrayLike<number>): void {
    const first = this.vertices.length / 2;
    for (let i = 0; i < indexes.length; i++) this.indexes.push(first + indexes[i]!);
    for (let i = 0; i < vertices.length; i++) this.vertices.push(vertices[i]!);
    for (let i = 0; i < colors.length; i++) this.colors.push(colors[i]!);
  }

  /** 지금 자리와 확대/축소 배율에 맞춘 꼭짓점 좌표 */
  placed({ a, d, e, f }: DrawMatrix): readonly number[] {
    const { vertices, moved, at } = this;
    if (!at) return vertices;
    const sx = at.a !== 0 ? a / at.a : 1;
    const sy = at.d !== 0 ? d / at.d : 1;
    const sameScale = sx === 1 && sy === 1;
    const dx = e - at.e, dy = f - at.f;
    if (sameScale && dx === 0 && dy === 0) return vertices;
    moved.length = vertices.length;
    if (sameScale) {
      for (let i = 0; i < vertices.length; i += 2) {
        moved[i] = vertices[i]! + dx;
        moved[i + 1] = vertices[i + 1]! + dy;
      }
    } else {
      const ox = at.e, oy = at.f;
      for (let i = 0; i < vertices.length; i += 2) {
        moved[i] = (vertices[i]! - ox) * sx + e;
        moved[i + 1] = (vertices[i + 1]! - oy) * sy + f;
      }
    }
    return moved;
  }

  /** 지금 투명도(look)에 맞춘 정점 색 배열(ABGR의 상위 알파 바이트만 조정). */
  tinted(look: number): readonly number[] {
    if (this.look === look || this.look <= 0.001) return this.colors;
    const ratio = Math.max(0, Math.min(1, look / this.look));
    const { colors, tintedBuf } = this;
    tintedBuf.length = colors.length;
    for (let i = 0; i < colors.length; i++) {
      const c = colors[i]!;
      const a = Math.round(((c >>> 24) & 0xff) * ratio);
      tintedBuf[i] = ((a << 24) | (c & 0xffffff)) >>> 0;
    }
    return tintedBuf;
  }
}
