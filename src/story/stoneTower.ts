/**
 * 「돌탑 내기」 (13장 서브): 늙은 석공이 고른 돌 일곱 개를 차례로 쌓는다.
 *  - 돌마다 넓적한 면이 어느 쪽인지, 어느 쪽이 무거운지 다르다. 그대로 놓을지 뒤집어 놓을지와 놓을 자리를 고른다.
 *  - 좁은 면이 아래로 가면 무너진다. 뒤집으면 무거운 쪽도 반대로 간다.
 *  - 무거운 쪽으로 탑이 기운다. 자리를 반대로 비켜 놓으면 덜 기운다. 기운 만큼은 다음 돌에서 되돌려야 한다.
 *  - 기울기가 TOWER_LIMIT을 넘으면 무너져 처음부터 쌓는다. 잃는 것은 없다.
 * Phaser를 쓰지 않아 tools/stone-tower.test.mjs가 직접 불러 검사한다. 그림은 world/stages/stoneGorge.ts.
 */
export interface TowerStone {
  readonly name: string;
  /** 넓적한 면이 지금 위를 보고 있다 (뒤집어 놓아야 한다) */
  readonly wideUp: boolean;
  /** 무거운 쪽: 음수는 왼쪽, 양수는 오른쪽. 크기가 클수록 무겁다 */
  readonly heavy: -2 | -1 | 0 | 1 | 2;
}
export const TOWER_STONES: readonly TowerStone[] = [
  { name: '맷돌만 한 돌', wideUp: false, heavy: 1 },
  { name: '거북 등 같은 돌', wideUp: true, heavy: 0 },
  { name: '한쪽이 두툼한 돌', wideUp: false, heavy: -2 },
  { name: '붉은 줄이 간 돌', wideUp: true, heavy: -1 },
  { name: '감자처럼 생긴 돌', wideUp: true, heavy: 2 },
  { name: '모서리가 깨진 돌', wideUp: false, heavy: 2 },
  { name: '손바닥만 한 돌', wideUp: true, heavy: 1 },
];
export const TOWER_LIMIT = 1;

export type TowerPlace = -1 | 0 | 1;
export const TOWER_PLACES: readonly { readonly place: TowerPlace; readonly label: string }[] =
  [{ place: -1, label: '왼쪽으로' }, { place: 0, label: '가운데로' }, { place: 1, label: '오른쪽으로' }];

const HEAVY_TEXT = { '-2': '왼쪽이 아주 무겁다', '-1': '왼쪽이 조금 무겁다', 0: '무게가 고르다', 1: '오른쪽이 조금 무겁다', 2: '오른쪽이 아주 무겁다' } as const;
export const stoneText = ({ name, wideUp, heavy }: TowerStone): string =>
  `${name} · 넓적한 면이 ${wideUp ? '위' : '아래'} · ${HEAVY_TEXT[heavy]}`;

export interface LaidStone { readonly flipped: boolean; readonly place: TowerPlace }
export type TowerResult = 'laid' | 'done' | 'narrow' | 'leaned';

export class StoneTower {
  misses = 0;
  lean = 0;
  private laidStones: LaidStone[] = [];

  get laid(): readonly LaidStone[] { return this.laidStones; }
  get next(): TowerStone | undefined { return TOWER_STONES[this.laidStones.length]; }
  get done(): boolean { return this.laidStones.length >= TOWER_STONES.length; }

  lay(flipped: boolean, place: TowerPlace): TowerResult {
    const stone = this.next;
    if (!stone) return 'done';
    if (stone.wideUp !== flipped) return this.fall('narrow');
    const lean = this.lean + (flipped ? -stone.heavy : stone.heavy) + place;
    if (Math.abs(lean) > TOWER_LIMIT) return this.fall('leaned');
    this.lean = lean;
    this.laidStones = [...this.laidStones, { flipped, place }];
    return this.done ? 'done' : 'laid';
  }

  settle(): void {
    while (this.next) {
      const stone = this.next, tilt = this.lean + (stone.wideUp ? -stone.heavy : stone.heavy);
      this.lay(stone.wideUp, Math.max(-1, Math.min(1, -tilt)) as TowerPlace);
    }
  }

  private fall(why: 'narrow' | 'leaned'): TowerResult {
    this.misses++;
    this.lean = 0;
    this.laidStones = [];
    return why;
  }
}
