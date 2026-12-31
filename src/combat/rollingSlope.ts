/**
 * 「구르는 비탈」 (16장 메인 3, docs/story-part4.md). 놀란 벼랑 매가 돌을 떨어뜨리고, 그 돌에 잠든 잿돌 구르미가 깬다.
 *
 * 묻는 것 하나: 굴러 내려오는 놈을 무엇에 부딪히게 할까.
 * 구르미는 배가 드러나기 전에는 칼을 튕긴다. 매가 떨군 돌, 파쇄 일격으로 세운 바위 턱, 골짜기의 벽, 정밀 패링이 놈을 뒤집는다.
 * 구르기와 돌의 규칙은 plateauFoes.ts, 싸움의 흐름은 scenes/game/encounters/RollingSlope.ts.
 */
export const ROLLING_SLOPE = {
  level: 34,
  /** 떼와 떼 사이의 숨 고르기 */
  gapMs: 1500,
  waves: [{ rollers: 1, hawks: 1 }, { rollers: 2, hawks: 1 }, { rollers: 3, hawks: 1 }],
} as const;

export interface SlopeWave { readonly rollers: number; readonly hawks: number }
const sizeOf = ({ rollers, hawks }: SlopeWave): number => rollers + hawks;
const TOTAL = ROLLING_SLOPE.waves.reduce((sum, wave) => sum + sizeOf(wave), 0);

export type SlopeEvent = { readonly kind: 'wave'; readonly index: number; readonly wave: SlopeWave } | { readonly kind: 'done' };

export class RollingSlopeRun {
  /** 지금 떼의 차례. 쓰러지면 여기서 다시 한다 */
  wave: number;
  private left = 0;
  private callAt?: number;

  constructor(now: number, wave = 0) {
    this.wave = wave;
    this.callAt = now;
  }

  /** 진행 막대의 떼 경계 */
  static get marks(): readonly number[] {
    let sum = 0;
    return ROLLING_SLOPE.waves.slice(0, -1).map(wave => (sum += sizeOf(wave)) / TOTAL);
  }

  get progress(): number {
    const done = ROLLING_SLOPE.waves.slice(0, this.wave).reduce((sum, wave) => sum + sizeOf(wave), 0);
    const current = ROLLING_SLOPE.waves[this.wave];
    return Math.min(1, (done + (current && this.callAt === undefined ? sizeOf(current) - this.left : 0)) / TOTAL);
  }

  felled(): void { this.left = Math.max(0, this.left - 1); }

  step(now: number): SlopeEvent | undefined {
    if (this.callAt !== undefined) {
      if (now < this.callAt) return undefined;
      const wave = ROLLING_SLOPE.waves[this.wave]!;
      this.callAt = undefined;
      this.left = sizeOf(wave);
      return { kind: 'wave', index: this.wave, wave };
    }
    if (this.left > 0 || this.wave >= ROLLING_SLOPE.waves.length) return undefined;
    this.wave++;
    if (this.wave >= ROLLING_SLOPE.waves.length) return { kind: 'done' };
    this.callAt = now + ROLLING_SLOPE.gapMs;
    return undefined;
  }
}
