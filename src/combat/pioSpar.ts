/**
 * 12장 서브 「피오와의 겨루기」 (docs/story-part3.md 제12장).
 * 7살 아이에게 실검을 휘두르지 않는다: 피오가 힘껏 휘두르는 목검 세 차례를 막기·패링으로 다치지 않게 받아 내면 이긴다.
 * - 시온이 칼을 휘두르면 브람이 한마디 하며 라운드를 다시 시작한다(무손실).
 * - 피오의 세 차례(위에서 내리치기 · 옆으로 휘두르기 · 크게 찌르기)를 모두 받아 내면 끝난다.
 * Phaser를 쓰지 않아 tools/pio-spar.test.mjs가 직접 검사한다.
 */
export interface PioRound {
  readonly name: string;
  readonly cue: string;
  /** 준비 동작 길이 (ms) */
  readonly windupMs: number;
  /** 막기·패링을 받아 주는 판정 구간 (ms) */
  readonly hitWindowMs: number;
}

export const PIO_ROUNDS: readonly PioRound[] = [
  { name: '첫째 수 · 머리 위 내리치기', cue: '피오: 간다, 형! 이얍!', windupMs: 1150, hitWindowMs: 420 },
  { name: '둘째 수 · 옆으로 휘두르기', cue: '피오: 안 밀리네! 이번엔 옆이야!', windupMs: 980, hitWindowMs: 380 },
  { name: '셋째 수 · 온 힘 다해 찌르기', cue: '피오: 마지막! 브람 아저씨가 가르쳐 준 거!', windupMs: 900, hitWindowMs: 360 },
];

export const PIO_SPAR = {
  introMs: 900,
  gapMs: 1100,
  maxMisses: 3,
} as const;

export type PioSparPhase = 'ready' | 'windup' | 'strike' | 'pause' | 'done' | 'failed';
export type PioSparEvent =
  | { readonly kind: 'windup'; readonly round: number; readonly cue: string }
  | { readonly kind: 'strike'; readonly round: number }
  | { readonly kind: 'guarded'; readonly round: number; readonly perfect: boolean }
  | { readonly kind: 'missed'; readonly misses: number }
  | { readonly kind: 'swung' }
  | { readonly kind: 'done' }
  | { readonly kind: 'failed' };

export interface PioHeroInput {
  readonly blocking: boolean;
  readonly perfectParry: boolean;
  readonly swung: boolean;
}

export class PioSparRun {
  phase: PioSparPhase = 'ready';
  round = 0;
  guarded = 0;
  misses = 0;
  phaseAt: number;
  private hitResolved = false;

  constructor(now: number) {
    this.phaseAt = now;
  }

  get progress(): number {
    return this.done ? 1 : this.guarded / PIO_ROUNDS.length;
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  get currentRound(): PioRound {
    return PIO_ROUNDS[Math.min(this.round, PIO_ROUNDS.length - 1)]!;
  }

  step(now: number, input: PioHeroInput): PioSparEvent[] {
    if (this.phase === 'done' || this.phase === 'failed') return [];
    if (input.swung) {
      this.resetRound(now);
      return [{ kind: 'swung' }];
    }
    const elapsed = now - this.phaseAt;
    if (this.phase === 'ready') {
      if (elapsed < PIO_SPAR.introMs) return [];
      this.phase = 'windup';
      this.phaseAt = now;
      return [{ kind: 'windup', round: this.round, cue: this.currentRound.cue }];
    }
    if (this.phase === 'windup') {
      if (elapsed < this.currentRound.windupMs) return [];
      this.phase = 'strike';
      this.phaseAt = now;
      this.hitResolved = false;
      return [{ kind: 'strike', round: this.round }];
    }
    if (this.phase === 'strike') {
      if (!this.hitResolved && (input.blocking || input.perfectParry)) {
        this.hitResolved = true;
        this.guarded += 1;
        const done = this.guarded >= PIO_ROUNDS.length;
        const ev: PioSparEvent[] = [{ kind: 'guarded', round: this.round, perfect: input.perfectParry }];
        if (done) {
          this.phase = 'done';
          ev.push({ kind: 'done' });
        } else {
          this.round += 1;
          this.phase = 'pause';
          this.phaseAt = now;
        }
        return ev;
      }
      if (elapsed < this.currentRound.hitWindowMs) return [];
      this.misses += 1;
      if (this.misses >= PIO_SPAR.maxMisses) {
        this.phase = 'failed';
        return [{ kind: 'missed', misses: this.misses }, { kind: 'failed' }];
      }
      this.phase = 'pause';
      this.phaseAt = now;
      return [{ kind: 'missed', misses: this.misses }];
    }
    if (this.phase === 'pause') {
      if (elapsed < PIO_SPAR.gapMs) return [];
      this.phase = 'windup';
      this.phaseAt = now;
      return [{ kind: 'windup', round: this.round, cue: this.currentRound.cue }];
    }
    return [];
  }

  private resetRound(now: number): void {
    this.phase = 'pause';
    this.phaseAt = now;
    this.hitResolved = false;
  }
}
