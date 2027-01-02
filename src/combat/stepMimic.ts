/**
 * 길드 보스 「흉내 내는 자」의 규칙. 묻는 것은 하나다: 나는 저것에게 무엇을 가르쳤는가.
 *
 * 1. 귀 기울이기(listen): 시온을 거울처럼 따라 걸으며, 시온이 한 동작을 차례로 셋 외운다. 그동안은 칼이 그대로 든다.
 * 2. 되돌려 치기(recite): 외운 셋을 같은 차례로 친다.
 *      베기(cut)    금빛 일격. 정밀 패링으로 답한다.
 *      회피(roll)   안개 몸으로 곧게 가로지른다. 구르거나 옆으로 비킨다 (바닥 공격).
 *      막기(guard)  칼을 받아 낼 채비를 하고 선다. 건드리면 곧바로 되받아 친다. 내버려 두는 것이 답이다.
 *      큰 동작(heavy) 붉은 회전. 차지 패링하거나 벗어난다. 시온의 3타, 일섬, 파쇄 일격이 이것이 된다.
 *    셋을 모두 맞받으면 크게 무너진다.
 * 3. 같은 것 셋을 가르치면 제 발에 걸려 넘어진다. 한 가지에 한 번뿐이다. 그 뒤의 같은 것 셋과, 한 번 모두 맞받힌 차례는 가운데를 제멋대로 바꾼다.
 * 4. 2페이즈에는 거꾸로, 더 빠르게 치고, 마지막 것을 한 번 더 친다.
 * 5. 체력이 echo.at 아래로 처음 떨어지면 결계 한가운데에서 소리 고리 셋을 울린다. 고리 사이의 틈은 시온이 방금 동작한 박자다.
 *
 * Phaser를 쓰지 않아 tools/step-mimic.test.mjs가 직접 검사한다. 기술은 combat/bosses/StepMimicSkills.ts, 싸움은 encounters/StepMimic.ts.
 */
import { insideArena, type Arena } from './bossArena.ts';

export type MimicStep = 'cut' | 'roll' | 'guard' | 'heavy';
export const MIMIC_STEPS: readonly MimicStep[] = ['cut', 'roll', 'guard', 'heavy'];

export const STEP_MIMIC = {
  name: '흉내 내는 자',
  level: 33,
  hp: 13000,
  firstSkillMs: 700,
  /** 값이 둘이면 [1페이즈, 2페이즈] */
  restMs: [320, 200],
  notes: 3,
  listen: {
    /** 시온이 가만히 있어도 이만큼 지나면 모자란 것을 제 기억으로 채우고 시작한다 */
    ms: [3400, 2600],
    /** 같은 동작을 이만큼 지나야 다시 센다 */
    gapMs: 330,
    /** 셋을 외우고 숨을 들이쉬는 틈 */
    learnedMs: 420,
    near: 150, far: 300, speed: 250,
  },
  cut: { windupMs: [500, 410], strikeMs: 130, closeSpeed: 330, stopAt: 120, lunge: 170, reach: 92, rx: 92, ry: 64, damageScale: 0.9 },
  /** 시온에게 회피를 가르치게 했다면 회피가 식는 중이기 쉽다: 굳은 뒤(lockMs)에는 걸어서도 비켜설 수 있어야 한다 */
  roll: { windupMs: [640, 540], lockMs: 340, strikeMs: 270, length: 640, halfWidth: 54, near: 130, damageScale: 1, push: 1.5 },
  guard: { windupMs: [900, 760], settleMs: 150, riposteMs: 300 },
  heavy: { windupMs: [760, 640], strikeMs: 190, rx: 215, ry: 132, near: 1.3, damageScale: 1.35, push: 1.8 },
  /** 타와 타 사이 */
  gapMs: [170, 110],
  breathMs: [1050, 850],
  fallMs: [2300, 2000],
  tripMs: 2700,
  echo: { at: 0.28, leapMs: 460, windupMs: 700, rings: 3, gap: { min: 620, max: 1150 }, speed: 430, half: 34, maxR: 760, damageScale: 0.85, fallMs: 3000 },
  damageTaken: { open: 1.35, body: 1 },
} as const;

/** 시온이 한 동작을 차례로 외운다 */
export class StepMemory {
  readonly steps: MimicStep[] = [];
  /** 동작 사이의 틈 (소리 고리의 박자가 된다) */
  gaps: number[] = [];
  private lastAt = -Infinity;
  private last?: MimicStep;

  /** 외웠으면 true. 방금 한 것과 같은 동작이 곧바로 또 들리면 하나로 친다 */
  hear(step: MimicStep, time: number): boolean {
    const since = time - this.lastAt;
    if (since < STEP_MIMIC.listen.gapMs && (step === this.last || step === 'cut')) return false;
    if (this.steps.length >= STEP_MIMIC.notes) return false;
    if (Number.isFinite(since)) this.gaps = [...this.gaps, since].slice(-(STEP_MIMIC.echo.rings - 1));
    this.lastAt = time;
    this.last = step;
    this.steps.push(step);
    return true;
  }

  get full(): boolean { return this.steps.length >= STEP_MIMIC.notes; }
  clear(): void { this.steps.length = 0; }
}

const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))]!;

/** 덜 들었으면 지난번 것에서 이어 채우고, 그것도 없으면 아무렇게나 */
export function fillSteps(heard: readonly MimicStep[], before: readonly MimicStep[], roll: () => number): MimicStep[] {
  const steps = [...heard];
  while (steps.length < STEP_MIMIC.notes) steps.push(before[steps.length] ?? pick(MIMIC_STEPS, roll()));
  return steps;
}

/** 같은 것 셋인지 */
export const allSame = (steps: readonly MimicStep[]): boolean => steps.every(step => step === steps[0]);

/** 되돌려 칠 차례. 같은 것 셋과 이미 맞받힌 차례(stale)는 가운데를 바꾼다. 2페이즈는 거꾸로 치고 마지막을 한 번 더 친다 */
export function recital(steps: readonly MimicStep[], phase: number, roll: () => number, stale = false): MimicStep[] {
  const mixed = stale || allSame(steps) ? [steps[0]!, pick(MIMIC_STEPS.filter(step => step !== steps[1]), roll()), steps[2]!] : [...steps];
  if (phase < 2) return mixed;
  const back = mixed.reverse();
  return [...back, back[back.length - 1]!];
}

/** 소리 고리 셋이 울리는 때 (첫 고리부터의 시간). 시온의 박자를 따르되, 읽을 수 있는 만큼만 */
export function ringTimes(gaps: readonly number[]): number[] {
  const { rings, gap } = STEP_MIMIC.echo, times = [0];
  for (let i = 1; i < rings; i++) times.push(times[i - 1]! + Math.max(gap.min, Math.min(gap.max, gaps[i - 1] ?? (gap.min + gap.max) / 2)));
  return times;
}

interface Point { readonly x: number; readonly y: number }
/** 바닥의 세로는 이만큼 눌려 보인다 */
export const SQUASH = 0.6;

/** 안개 몸이 지나는 줄 안인지. wide는 줄의 반너비 */
export function inLane(from: Point, aim: Point, length: number, at: Point, wide: number = STEP_MIMIC.roll.halfWidth): boolean {
  const dx = at.x - from.x, dy = at.y - from.y, along = dx * aim.x + dy * aim.y;
  return along >= -40 && along <= length + 40 && Math.abs(dx * aim.y - dy * aim.x) <= wide;
}

/** 붉은 회전의 안인지. scale은 반지름의 배율 */
export function inSpin(from: Point, at: Point, scale = 1): boolean {
  const { rx, ry } = STEP_MIMIC.heavy;
  return ((at.x - from.x) / (rx * scale)) ** 2 + ((at.y - from.y) / (ry * scale)) ** 2 <= 1;
}

/** 소리 고리의 한가운데에서 잰 거리 (고리는 바닥에 눕는다) */
export const ringDistance = (center: Point, at: Point): number => Math.hypot(at.x - center.x, (at.y - center.y) / SQUASH);

/** 결계 안에서 곧게 갈 수 있는 거리 */
export function runInside(arena: Arena | undefined, from: Point, aim: Point, want: number): number {
  if (!arena) return want;
  let run = 0;
  while (run < want && insideArena(arena, from.x + aim.x * (run + 20), from.y + aim.y * (run + 20), 0.96)) run += 20;
  return Math.max(120, Math.min(want, run));
}
