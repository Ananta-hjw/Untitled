import type { Point } from '../world/maps.ts';
import { PuzzleHint } from './puzzleHint.ts';

/**
 * 8장 「잠든 성역」의 불의 방 (docs/story-part2.md 제8장). 입구 화로의 불을 횃대에 옮겨 꺼진 석등 셋을 켠다.
 * 벽 틈에서 바람이 일정한 박자로 불어 든다. 부는 동안 돌기둥 뒤(바람이 가려지는 쪽)에 서 있지 않으면 횃불이 꺼진다.
 * 켠 석등은 꺼지지 않고, 거기서 다시 불을 얻을 수 있다. 셋을 켜면 새김돌을 막은 쇠창살이 올라간다.
 * 메인 3에서는 같은 방에서 리네아의 등불에 불을 옮긴다. 석등이 켜져 있어 바람이 약하다(GENTLE_WIND).
 * 시간은 받은 걸음(ms)으로만 간다. Phaser를 쓰지 않는다(tools/north-sanctum.test.mjs). 그림은 world/stages/fireRoomView.ts.
 */
export interface WindRhythm {
  readonly calmMs: number;
  /** 바람 소리가 먼저 들리는 시간 */
  readonly risingMs: number;
  readonly gustMs: number;
  /** 바람을 이만큼 맞으면 꺼진다 */
  readonly blowOutMs: number;
}
export const SANCTUM_WIND: WindRhythm = { calmMs: 2600, risingMs: 800, gustMs: 1300, blowOutMs: 260 };
export const GENTLE_WIND: WindRhythm = { calmMs: 3400, risingMs: 1000, gustMs: 1100, blowOutMs: 800 };

export const FIRE_ROOM = {
  brazier: { x: 2450, y: 2440 },
  lamps: [{ x: 2960, y: 1900 }, { x: 3150, y: 2170 }, { x: 2930, y: 2460 }],
  /** 바람은 동쪽 벽 틈에서 서쪽으로 분다 */
  crackX: 3216,
  pillars: [{ x: 2580, y: 2430 }, { x: 2720, y: 2290 }, { x: 2960, y: 2190 }, { x: 2860, y: 2010 }, { x: 3090, y: 2370 }],
  pillarSize: { rx: 36, ry: 18 },
  /** 기둥 서쪽으로 바람이 가려지는 넓이 */
  shelter: { length: 175, halfWidth: 44 },
} as const;
const F = FIRE_ROOM;

export type WindPhase = 'calm' | 'rising' | 'gust';
export type FireEvent = 'wind-rises' | 'blown-out' | 'hint';

/** 바람이 기둥에 가려지는 자리인지 */
export const sheltered = ({ x, y }: Point): boolean => F.pillars.some(p =>
  x < p.x && p.x - x <= F.shelter.length && Math.abs(y - p.y) <= F.shelter.halfWidth);

export class FireRoom {
  readonly lit: boolean[] = F.lamps.map(() => false);
  /** 시온이 불붙은 횃대를 들고 있다 */
  flame = false;
  private readonly wind: WindRhythm;
  private windMs = 0;
  private blownMs = 0;
  private readonly hint = new PuzzleHint();

  constructor(wind: WindRhythm = SANCTUM_WIND) {
    this.wind = wind;
  }

  get solved(): boolean { return this.lit.every(Boolean); }

  /** 지금 바람의 단계와 그 안에서 지난 비율 (0~1) */
  get gust(): { readonly phase: WindPhase; readonly t: number } {
    const { calmMs, risingMs, gustMs } = this.wind, at = this.windMs % (calmMs + risingMs + gustMs);
    if (at < calmMs) return { phase: 'calm', t: at / calmMs };
    if (at < calmMs + risingMs) return { phase: 'rising', t: (at - calmMs) / risingMs };
    return { phase: 'gust', t: (at - calmMs - risingMs) / gustMs };
  }

  /** 화로나 켜진 석등에서 불을 얻는다 */
  take(): void {
    this.flame = true;
    this.blownMs = 0;
  }

  /** 들고 있는 불로 석등을 켠다. 불이 없거나 이미 켜져 있으면 false */
  light(index: number): boolean {
    if (!this.flame || this.lit[index] !== false) return false;
    this.lit[index] = true;
    this.hint.progress();
    return true;
  }

  /** hero가 방 밖이면 undefined: 바람은 불지만 불을 끄지 못한다 */
  step(ms: number, hero: Point | undefined): FireEvent | undefined {
    const before = this.gust.phase;
    this.windMs += ms;
    const { phase } = this.gust;
    if (!hero) return undefined;
    if (this.flame) {
      this.blownMs = phase === 'gust' && !sheltered(hero) ? this.blownMs + ms : 0;
      if (this.blownMs >= this.wind.blowOutMs) {
        this.flame = false;
        this.hint.miss();
        return 'blown-out';
      }
    }
    if (before === 'calm' && phase === 'rising') return 'wind-rises';
    return !this.solved && this.hint.due(ms) ? 'hint' : undefined;
  }
}
