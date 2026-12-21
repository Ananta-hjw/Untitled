/**
 * 공명 게이지와 효과 계산. 게이지는 소수 오차가 없도록 구슬 조각(parts) 단위의 정수로 센다.
 * 이야기 진행으로 능력이 늘면 다른 ResonancePower를 넘기기만 하면 된다.
 * Phaser를 쓰지 않아 tools/resonance.test.mjs가 직접 불러 검사한다.
 */

export interface ResonancePower {
  /** 구슬 수와, 구슬 하나를 채우는 조각 수 */
  orbs: number;
  parts: number;
  /** 패링 한 번에 차는 조각 수 */
  perParry: number;
  /** 공명 한 번에 쓰는 조각 수 */
  cost: number;
  durationMs: number;
  /** 주는 피해 배율, 받는 피해 배율 */
  damageScale: number;
  takenScale: number;
  /** 이동 속도 배율 (걷기·달리기) */
  speedScale: number;
}

/**
 * 이야기로 공명이 자라는 한 걸음: 적힌 값만 그 값으로 바꾼다(더하지 않는다).
 * 퀘스트 단계의 rewardResonance에 두고, 마친 단계의 것들을 순서대로 grownResonance에 넘긴다.
 */
export type ResonanceGrowth = Partial<Pick<ResonancePower, 'perParry' | 'durationMs' | 'damageScale' | 'takenScale' | 'speedScale'>>;

/** 기본 공명에 자란 걸음들을 순서대로 덮어쓴 공명 */
export function grownResonance(base: ResonancePower, growths: readonly ResonanceGrowth[]): ResonancePower {
  return growths.reduce<ResonancePower>((power, growth) => ({ ...power, ...growth }), { ...base });
}

/** 두 공명이 같은지 (강화 카드를 띄울지 고를 때) */
export function sameResonance(a: ResonancePower, b: ResonancePower): boolean {
  return (Object.keys(a) as (keyof ResonancePower)[]).every(key => a[key] === b[key]);
}

/** 공명 강화 카드의 줄 (바뀐 것만): 이름, 전, 후, 변화 */
export interface ResonanceGrowthRow { label: string; before: string; after: string; change: string }

export function resonanceGrowthRows(before: ResonancePower, after: ResonancePower): ResonanceGrowthRow[] {
  const rows: ResonanceGrowthRow[] = [];
  const percent = (scale: number) => Math.round((scale - 1) * 100);
  const signed = (n: number, unit: string) => `${n > 0 ? '+' : ''}${n}${unit}`;
  if (after.durationMs !== before.durationMs) {
    const sec = (ms: number) => Math.round(ms / 100) / 10;
    rows.push({ label: '공명 지속', before: `${sec(before.durationMs)}초`, after: `${sec(after.durationMs)}초`, change: signed(Math.round((after.durationMs - before.durationMs) / 100) / 10, '초') });
  }
  if (after.perParry !== before.perParry) {
    rows.push({ label: '패링 한 번 충전', before: `${before.perParry}조각`, after: `${after.perParry}조각`, change: signed(after.perParry - before.perParry, '조각') });
  }
  if (after.damageScale !== before.damageScale) {
    rows.push({ label: '주는 피해', before: `+${percent(before.damageScale)}%`, after: `+${percent(after.damageScale)}%`, change: signed(percent(after.damageScale) - percent(before.damageScale), '%p') });
  }
  if (after.takenScale !== before.takenScale) {
    const cut = (scale: number) => Math.round((1 - scale) * 100);
    rows.push({ label: '받는 피해 감소', before: `${cut(before.takenScale)}%`, after: `${cut(after.takenScale)}%`, change: signed(cut(after.takenScale) - cut(before.takenScale), '%p') });
  }
  if (after.speedScale !== before.speedScale) {
    rows.push({ label: '이동 속도', before: `+${percent(before.speedScale)}%`, after: `+${percent(after.speedScale)}%`, change: signed(percent(after.speedScale) - percent(before.speedScale), '%p') });
  }
  return rows;
}

export const RESONANCE_SAVE_KEY = 'untitled-rpg.resonance';

export function maxCharge(power: ResonancePower): number {
  return power.orbs * power.parts;
}

/** 패링 한 번: 조각을 채우고 가득 차면 더 늘지 않는다. */
export function chargeOnParry(charge: number, power: ResonancePower): number {
  return Math.min(maxCharge(power), charge + power.perParry);
}

export function canResonate(charge: number, power: ResonancePower, active: boolean): boolean {
  return !active && charge >= power.cost;
}

/** 구슬마다 얼마나 찼는지 (0~1, 왼쪽부터) */
export function orbFill(charge: number, power: ResonancePower): number[] {
  return Array.from({ length: power.orbs }, (_, i) => Math.min(1, Math.max(0, charge - i * power.parts) / power.parts));
}

/** 공명 중 받는 피해: 방어력으로 줄인 피해에 배율을 곱하되 최소 1 */
export function resonanceTaken(damage: number, active: boolean, power: ResonancePower): number {
  return active ? Math.max(1, Math.round(damage * power.takenScale)) : damage;
}

/** 공명 중 이동 속도 배율 (공명이 아니면 1) */
export function resonanceSpeed(active: boolean, power: ResonancePower): number {
  return active ? power.speedScale : 1;
}

/** 저장된 게이지 읽기: 숫자가 아니거나 범위를 벗어나면 0 */
export function parseCharge(raw: string | null, power: ResonancePower): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 && value <= maxCharge(power) ? value : 0;
}
