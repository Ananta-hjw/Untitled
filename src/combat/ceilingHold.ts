/**
 * 「천장이 버티는 동안」 (13장 메인 3 「돌을 껴입는 자」의 첫 싸움). 카이렌이 백을 셀 동안 천장을 받치고, 시온은 옛 갱도의 받침돌 셋을 깬다.
 *
 *  - 더미 셋이 갱도를 막고 있다. 더미마다 돌이 두셋 드러나 있는데, 더미를 다 물고 있는 받침돌은 하나뿐이다.
 *    받침돌은 결이 끝에서 끝까지 이어져 있고, 나머지는 중간에 끊겨 있다.
 *  - 파쇄 일격으로만 깨진다. 엉뚱한 돌을 치면 천장이 흔들려 카이렌의 셈이 몇 박자 넘어간다.
 *  - 더미 앞에는 마물이 버티고 있다. 다 물리칠 필요는 없다. 셈이 먼저다.
 *  - 백을 넘기거나 시온이 쓰러지면, 마지막으로 더미를 연 때로 되돌아간다. 잃는 것은 없다.
 *
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/ceiling-hold.test.mjs가 직접 불러 검사한다. 잇는 것은 encounters/CeilingHold.ts, 그림은 world/stages/oldMine.ts.
 */
import type { EnemyKey } from './monsterTypes.ts';

export const CEILING_HOLD = {
  level: 30,
  /** 카이렌이 한 번 세는 동안 */
  beatMs: 1100,
  limit: 100,
  /** 소리 내어 알리는 셈 */
  calls: [30, 50, 70],
  /** 다 나온 뒤 세는 것을 멈추는 수 */
  outAt: 92,
  wrongBeats: 7,
  /** 되돌아갈 때 더미마다 남겨 주는 셈: 이보다 늦게 열었어도 여기서 다시 센다 */
  retryAt: [0, 34, 62],
} as const;

export interface MineFoe { readonly key: EnemyKey; readonly dx: number; readonly dy: number }
export interface MineHeap {
  /** 드러난 돌의 수와 그 가운데 받침돌 */
  readonly stones: number;
  readonly keystone: number;
  /** 더미 앞에서 버티는 마물 (더미에서 잰 자리) */
  readonly foes: readonly MineFoe[];
}
export const MINE_HEAPS: readonly MineHeap[] = [
  { stones: 2, keystone: 1, foes: [{ key: 'ash-roller', dx: -210, dy: -70 }, { key: 'ash-roller', dx: -180, dy: 120 }] },
  { stones: 3, keystone: 0, foes: [{ key: 'rock-shell', dx: -170, dy: 20 }, { key: 'cliff-hawk', dx: -230, dy: -120 }, { key: 'ash-roller', dx: -260, dy: 130 }] },
  { stones: 3, keystone: 2, foes: [{ key: 'ash-roller', dx: -190, dy: -110 }, { key: 'cliff-hawk', dx: -240, dy: 10 }, { key: 'cliff-hawk', dx: -190, dy: 130 }] },
];

const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'], ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
/** 1부터 99까지를 입으로 세는 말 */
export const countWord = (n: number): string => `${TENS[Math.floor(n / 10)]}${ONES[n % 10]}`;

export type CeilingEvent = { kind: 'foes'; heap: number } | { kind: 'call'; count: number } | { kind: 'failed' };
export type StoneStrike = 'broken' | 'wrong' | 'out';

export class CeilingHoldRun {
  /** 연 더미의 수 */
  opened: number;
  private startedAt: number;
  private extra = 0;
  private called = 0;
  private summoned = -1;
  private over = false;

  /** `opened`개를 연 때부터 `count`까지 세었던 것으로 시작한다 */
  constructor(now: number, opened = 0, count = 0) {
    this.opened = opened;
    this.startedAt = now - count * CEILING_HOLD.beatMs;
    this.called = CEILING_HOLD.calls.filter(call => call <= count).length;
  }

  count(now: number): number {
    return Math.min(CEILING_HOLD.limit, Math.floor((now - this.startedAt) / CEILING_HOLD.beatMs) + this.extra);
  }

  get done(): boolean { return this.opened >= MINE_HEAPS.length; }
  get heap(): MineHeap | undefined { return MINE_HEAPS[this.opened]; }
  /** 다시 시작할 때의 셈 */
  retryCount(now: number): number { return Math.min(this.count(now), CEILING_HOLD.retryAt[this.opened] ?? 0); }

  step(now: number): CeilingEvent[] {
    if (this.over || this.done) return [];
    const events: CeilingEvent[] = [], count = this.count(now);
    if (this.summoned < this.opened) {
      this.summoned = this.opened;
      events.push({ kind: 'foes', heap: this.opened });
    }
    while (this.called < CEILING_HOLD.calls.length && count >= CEILING_HOLD.calls[this.called]!) {
      events.push({ kind: 'call', count: CEILING_HOLD.calls[this.called++]! });
    }
    if (count >= CEILING_HOLD.limit) {
      this.over = true;
      events.push({ kind: 'failed' });
    }
    return events;
  }

  /** 지금 더미의 돌 하나를 파쇄 일격으로 쳤다 */
  strike(stone: number): StoneStrike | undefined {
    const { heap } = this;
    if (!heap || this.over) return undefined;
    if (stone !== heap.keystone) {
      this.extra += CEILING_HOLD.wrongBeats;
      return 'wrong';
    }
    this.opened++;
    return this.done ? 'out' : 'broken';
  }
}
