/**
 * 축제 놀이 「호박 베기」의 규칙 (story/festivalGames.ts). 도란이 던진 것이 시온 앞의 고리에 닿는 순간에 맞춰 벤다.
 * 시간은 놀이가 시작한 뒤의 ms. Phaser를 쓰지 않는다(tools/festival-games.test.mjs).
 */
export const PUMPKIN = {
  durationMs: 45000,
  pumpkins: 16,
  pots: 6,
  /** 첫 호박이 고리에 닿는 때와 마지막 것이 닿는 때 */
  firstAt: 2200, lastAt: 43500,
  /** 날아오는 시간: 처음에는 느리고 갈수록 빨라진다 */
  flightMs: [1250, 860],
  perfectMs: 85, looseMs: 210,
  /** 헛손질한 뒤 다시 벨 수 있을 때까지 */
  whiffMs: 340,
  score: { perfect: 3, loose: 1, pot: -2 },
} as const;

export type ThrownKind = 'pumpkin' | 'pot';
export type SlashResult = 'perfect' | 'loose' | 'pot' | 'whiff';
export interface Thrown {
  readonly kind: ThrownKind;
  /** 고리에 닿는 때 */
  readonly at: number;
  readonly flightMs: number;
  /** 벤 결과. 놓치거나 지나보낸 것은 'missed' */
  result?: Exclude<SlashResult, 'whiff'> | 'missed';
  resolvedAt?: number;
}

/** 던질 것의 차례. 첫 셋은 모두 호박이라 손을 익힐 수 있고, 냄비끼리 잇달아 오지 않는다. */
export function pumpkinThrows(rand: () => number): Thrown[] {
  const total = PUMPKIN.pumpkins + PUMPKIN.pots;
  const pots = new Set<number>();
  // 셋째 뒤의 자리를 냄비 수만큼 나눈 칸마다 하나씩 (칸의 끝 두 자리는 비워 냄비가 잇달아 오지 않게)
  const span = (total - 3) / PUMPKIN.pots;
  for (let i = 0; i < PUMPKIN.pots; i++) pots.add(3 + Math.floor(i * span + rand() * (span - 2)));
  const gap = (PUMPKIN.lastAt - PUMPKIN.firstAt) / (total - 1);
  return Array.from({ length: total }, (_, i) => {
    const t = i / (total - 1);
    return {
      kind: pots.has(i) ? 'pot' : 'pumpkin',
      at: Math.round(PUMPKIN.firstAt + gap * i + (i === 0 || i === total - 1 ? 0 : (rand() - 0.5) * gap * 0.55)),
      flightMs: Math.round(PUMPKIN.flightMs[0] + (PUMPKIN.flightMs[1] - PUMPKIN.flightMs[0]) * t),
    };
  });
}

export class PumpkinRun {
  readonly thrown: Thrown[];
  t = 0;
  score = 0;
  private lockedUntil = 0;

  constructor(rand: () => number = Math.random) {
    this.thrown = pumpkinThrows(rand);
  }

  get over(): boolean { return this.t >= PUMPKIN.durationMs; }
  get leftMs(): number { return Math.max(0, PUMPKIN.durationMs - this.t); }

  step(ms: number): void {
    this.t = Math.min(PUMPKIN.durationMs, this.t + ms);
    for (const item of this.thrown) {
      if (!item.result && this.t > item.at + PUMPKIN.looseMs) this.resolve(item, 'missed');
    }
  }

  /** 지금 벤다. 손이 묶여 있으면 undefined */
  slash(): SlashResult | undefined {
    if (this.over || this.t < this.lockedUntil) return undefined;
    const near = this.thrown.filter(i => !i.result && Math.abs(i.at - this.t) <= PUMPKIN.looseMs)
      .sort((a, b) => Math.abs(a.at - this.t) - Math.abs(b.at - this.t))[0];
    if (!near) {
      this.lockedUntil = this.t + PUMPKIN.whiffMs;
      return 'whiff';
    }
    const result = near.kind === 'pot' ? 'pot' : Math.abs(near.at - this.t) <= PUMPKIN.perfectMs ? 'perfect' : 'loose';
    this.resolve(near, result);
    this.score = Math.max(0, this.score + PUMPKIN.score[result]);
    return result;
  }

  private resolve(item: Thrown, result: Thrown['result']): void {
    item.result = result;
    item.resolvedAt = this.t;
  }
}
