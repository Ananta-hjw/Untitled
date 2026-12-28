import type { EnemyKey } from './monsterTypes.ts';
import type { Point } from '../world/maps.ts';
import { CAMP_DEFENSE_Y, EAST_GAP, WEST_GAP } from '../world/grabenCamp.ts';

/**
 * 12장 메인 2 「벽 밖의 명부」의 싸움 「두 군데의 틈」 (docs/story-part3.md 제12장).
 * 신호를 올리고 그라벤 기사단이 도착할 때까지 야영지 방책의 두 틈을 버틴다.
 * - 서쪽 틈(WEST_GAP): 브람이 자리 잡고 무거운 마물(잿돌 구르미·바위 등딱지)을 막아 선다.
 * - 동쪽 틈(EAST_GAP): 시온이 맡아 빠른 마물(서리 늑대·벼랑 매)이 야영지 안으로 뚫지 못하게 막는다.
 * - 마물이 방어선 안쪽(y <= breachY)으로 maxBreaches번 뚫거나 시온이 쓰러지면 잔광 없이(무손실) 다시 한다.
 * Phaser를 쓰지 않아 tools/two-gaps.test.mjs가 직접 검사한다.
 */
export interface GapSpawn {
  readonly lane: 'west' | 'east';
  readonly key: EnemyKey;
  readonly at: Point;
  readonly level: number;
}

export const TWO_GAPS = {
  level: 29,
  /** 이 세로선을 넘어 북쪽(야영지 안쪽)으로 들어가면 틈이 뚫린 것이다 */
  breachY: CAMP_DEFENSE_Y,
  /** 세 마리가 야영지로 뚫고 들어가면 실패(무손실 재시작) */
  maxBreaches: 3,
  waveGapMs: 1400,
  /** 서쪽 틈을 지키는 브람의 고정 자리 (ArenaPost와 같은 역할) */
  bramPost: { x: WEST_GAP.x + 20, y: WEST_GAP.y + 40, radius: 340 } as const,
} as const;

export const TWO_GAPS_WAVES: readonly (readonly GapSpawn[])[] = [
  [
    { lane: 'west', key: 'ash-roller', at: { x: WEST_GAP.x - 40, y: WEST_GAP.y + 220 }, level: TWO_GAPS.level },
    { lane: 'east', key: 'frost-wolf', at: { x: EAST_GAP.x + 20, y: EAST_GAP.y + 210 }, level: TWO_GAPS.level },
    { lane: 'east', key: 'frost-wolf', at: { x: EAST_GAP.x - 60, y: EAST_GAP.y + 260 }, level: TWO_GAPS.level },
  ],
  [
    { lane: 'west', key: 'rock-shell', at: { x: WEST_GAP.x - 30, y: WEST_GAP.y + 240 }, level: TWO_GAPS.level },
    { lane: 'west', key: 'ash-roller', at: { x: WEST_GAP.x + 50, y: WEST_GAP.y + 260 }, level: TWO_GAPS.level },
    { lane: 'east', key: 'cliff-hawk', at: { x: EAST_GAP.x + 40, y: EAST_GAP.y + 220 }, level: TWO_GAPS.level },
    { lane: 'east', key: 'frost-wolf', at: { x: EAST_GAP.x - 40, y: EAST_GAP.y + 250 }, level: TWO_GAPS.level },
  ],
  [
    { lane: 'west', key: 'rock-shell', at: { x: WEST_GAP.x - 20, y: WEST_GAP.y + 230 }, level: TWO_GAPS.level + 1 },
    { lane: 'east', key: 'ember-wolf', at: { x: EAST_GAP.x + 30, y: EAST_GAP.y + 220 }, level: TWO_GAPS.level + 1 },
    { lane: 'east', key: 'cliff-hawk', at: { x: EAST_GAP.x - 50, y: EAST_GAP.y + 250 }, level: TWO_GAPS.level },
  ],
];

export type TwoGapsEvent =
  | { readonly kind: 'spawn'; readonly wave: number; readonly spawns: readonly GapSpawn[] }
  | { readonly kind: 'breach'; readonly count: number; readonly foeId: string }
  | { readonly kind: 'failed' }
  | { readonly kind: 'done' };

export class TwoGapsRun {
  wave = -1;
  breaches = 0;
  done = false;
  failed = false;
  private nextWaveAt: number | undefined;
  private readonly breachedIds = new Set<string>();

  constructor(now: number) {
    this.nextWaveAt = now + 700;
  }

  get progress(): number {
    if (this.done) return 1;
    if (this.wave < 0) return 0;
    return Math.min(0.95, (this.wave + 0.5) / TWO_GAPS_WAVES.length);
  }

  step(now: number, aliveFoes: readonly { readonly id: string; readonly y: number }[]): TwoGapsEvent[] {
    if (this.done || this.failed) return [];
    const events: TwoGapsEvent[] = [];
    for (const foe of aliveFoes) {
      if (foe.y <= TWO_GAPS.breachY && !this.breachedIds.has(foe.id)) {
        this.breachedIds.add(foe.id);
        this.breaches += 1;
        events.push({ kind: 'breach', count: this.breaches, foeId: foe.id });
        if (this.breaches >= TWO_GAPS.maxBreaches) {
          this.failed = true;
          events.push({ kind: 'failed' });
          return events;
        }
      }
    }
    if (this.nextWaveAt !== undefined) {
      if (now < this.nextWaveAt) return events;
      this.nextWaveAt = undefined;
      this.wave += 1;
      events.push({ kind: 'spawn', wave: this.wave, spawns: TWO_GAPS_WAVES[this.wave]! });
      return events;
    }
    if (aliveFoes.length === 0) {
      if (this.wave >= TWO_GAPS_WAVES.length - 1) {
        this.done = true;
        events.push({ kind: 'done' });
      } else {
        this.nextWaveAt = now + TWO_GAPS.waveGapMs;
      }
    }
    return events;
  }
}
