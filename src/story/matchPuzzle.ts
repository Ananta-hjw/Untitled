/**
 * 물건을 차례로 하나씩 보여 주고 어디에(누구에게) 둘지 고르는 퍼즐. 틀려도 잃는 것 없이 다시 고른다.
 * 10장의 창가 자리 꾸미기(story/windowSeat.ts)와 주인 잃은 짐(story/lostLuggage.ts)이 쓴다. Phaser를 쓰지 않는다.
 */
export interface MatchItem<P extends string> {
  readonly id: string;
  readonly answer: P;
}

export class MatchPuzzle<P extends string, T extends MatchItem<P>> {
  private readonly items: readonly T[];
  private readonly places: readonly P[];
  private placed = 0;
  misses = 0;

  constructor(items: readonly T[], places: readonly P[]) {
    this.items = items;
    this.places = places;
  }

  /** 지금 둘 물건. 다 두었으면 undefined */
  get current(): T | undefined { return this.items[this.placed]; }
  get done(): boolean { return this.placed >= this.items.length; }
  /** 이미 제자리에 둔 물건 */
  get settled(): readonly T[] { return this.items.slice(0, this.placed); }
  /** 아직 비어 있는 자리 */
  get open(): readonly P[] { return this.places.filter(place => !this.settled.some(item => item.answer === place)); }

  /** 맞으면 제자리에 두고 true */
  place(place: P): boolean {
    if (this.current?.answer !== place) { this.misses++; return false; }
    this.placed++;
    return true;
  }

  /** 이미 끝낸 퍼즐로 만든다 (다시 들어온 방) */
  settle(): void { this.placed = this.items.length; }
}
