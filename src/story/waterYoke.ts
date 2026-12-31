/**
 * 「물 한 통 반」 (16장 서브, docs/story-part4.md). 물통 둘을 지고 야영지 비탈을 오른다.
 * 발이 땅에 닿는 박자에 맞춰 누르면 물통이 잠잠해지고, 어긋나거나 놓치면 흔들려 물이 넘친다. 많이 남길수록 골드가 조금 더 붙는다.
 * 넘어지는 일은 없다. 시계는 놀이가 받은 걸음(ms). 그리기는 world/WaterYokeStage.ts.
 */
export const WATER_YOKE = {
  /** 오르는 걸음 수와, 처음·마지막 걸음의 박자(비탈이 가팔라질수록 빨라진다) */
  steps: 24, slowMs: 760, fastMs: 560,
  /** 발이 닿는 순간에서 이만큼 안이면 잘 맞은 것, 이만큼 안이면 그럭저럭 */
  goodMs: 95, fairMs: 180,
  /** 흔들림(0~1): 한 걸음마다 바뀌는 만큼 */
  calm: 0.34, fair: 0.1, sway: 0.24, wild: 0.3,
  /** 이보다 흔들리면 물이 넘친다. 한 걸음에 넘치는 몫(통) */
  spillAbove: 0.18, spill: 0.075,
} as const;

/** 남긴 물(통)에 따라 더 받는 골드 */
export const WATER_BONUS: readonly { readonly pails: number; readonly gold: number; readonly line: string }[] = [
  { pails: 1.95, gold: 150, line: '두 통 다! 한 방울도 안 흘렸다' },
  { pails: 1.75, gold: 100, line: '두 통 가까이 남았다' },
  { pails: 1.5, gold: 50, line: '한 통 반은 넘겼다' },
  { pails: 0, gold: 0, line: '길이 많이 마셨다' },
];
export const waterResult = (pails: number): typeof WATER_BONUS[number] => WATER_BONUS.find(b => pails >= b.pails)!;

export type StepGrade = 'good' | 'fair' | 'miss';
export interface StepEvent { readonly kind: 'step'; readonly grade: StepGrade; readonly spilled: number }

const beatMs = (step: number): number => WATER_YOKE.slowMs + (WATER_YOKE.fastMs - WATER_YOKE.slowMs) * step / (WATER_YOKE.steps - 1);

export class WaterYokeRun {
  /** 다 디딘 걸음 */
  steps = 0;
  /** 남은 물 (통) */
  pails = 2;
  swing = 0;
  /** 이번 걸음을 시작한 뒤 지난 시간 */
  private at = 0;
  /** 이번 발에 누른 때 (박자까지의 어긋남) */
  private pressed?: number;

  get done(): boolean { return this.steps >= WATER_YOKE.steps; }
  get beat(): number { return beatMs(Math.min(this.steps, WATER_YOKE.steps - 1)); }
  /** 이번 걸음이 땅에 닿기까지 (0~1) */
  get phase(): number { return Math.min(1, this.at / this.beat); }
  /** 비탈을 오른 정도 (0~1) */
  get progress(): number { return this.done ? 1 : (this.steps + this.phase) / WATER_YOKE.steps; }

  /** 발을 맞춘다. 한 걸음에 한 번만 센다 */
  press(): void {
    if (!this.done) this.pressed ??= this.beat - this.at;
  }

  step(ms: number): StepEvent[] {
    const events: StepEvent[] = [];
    let left = ms;
    // 발이 닿은 뒤 fairMs까지 늦게 누른 것도 받아 준다.
    while (left > 0 && !this.done) {
      const end = this.beat + (this.pressed === undefined ? WATER_YOKE.fairMs : 0), use = Math.min(left, Math.max(0, end - this.at));
      this.at += use;
      left -= use;
      if (this.at < end) break;
      events.push(this.land());
    }
    return events;
  }

  private land(): StepEvent {
    const off = this.pressed === undefined ? Infinity : Math.abs(this.pressed), W = WATER_YOKE;
    const grade: StepGrade = off <= W.goodMs ? 'good' : off <= W.fairMs ? 'fair' : 'miss';
    const change = grade === 'good' ? -W.calm : grade === 'fair' ? -W.fair : this.pressed === undefined ? W.sway : W.wild;
    this.swing = Math.min(1, Math.max(0, this.swing + change));
    const spilled = this.swing > W.spillAbove ? W.spill * this.swing : 0;
    this.pails = Math.max(0, this.pails - spilled);
    this.steps++;
    // 늦게 누른 만큼은 다음 걸음에서 이미 지난 시간이다(박자가 밀리지 않는다).
    this.at = Math.max(0, this.at - beatMs(this.steps - 1));
    this.pressed = undefined;
    return { kind: 'step', grade, spilled };
  }
}
