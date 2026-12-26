import type { Point } from '../world/maps.ts';
import type { EnemyKey } from './monsterTypes.ts';

/**
 * 방패선 (11장 메인 2 「벽 밑의 순찰병」의 마지막 싸움). 카이렌의 구령에 맞춰 서면 기사들이 막아 준다.
 *
 *  - 몰려온 마물과 싸우는 사이(melee) 카이렌이 구령을 부른다(call). 땅에 설 자리가 뜨고, 잠시 뒤 구르미 떼가 휩쓸고 지나간다(rush).
 *  - 「모여!」는 방패선 한가운데, 「벌려!」는 바깥 자리, 「버텨!」는 지금 선 자리를 떠나지 않는 것.
 *  - 떼가 지나는 동안 자리에 있었으면 covered(기사들이 막는다), 아니면 exposed(혼자 맞는다). 실패는 시온이 쓰러질 때뿐이다.
 *  - 구령을 다 마치고 남은 마물까지 물리치면 끝난다. 자리를 지킬 때마다 카이렌이 앞의 마물을 벤다(저울 베기).
 *
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/shield-line.test.mjs가 직접 불러 검사한다. 잇는 것은 encounters/ShieldLine.ts, 그림은 world/stages/plateauFoot.ts.
 */
export type ShieldOrder = 'gather' | 'spread' | 'hold';
export const ORDER_CALLS: Readonly<Record<ShieldOrder, string>> = { gather: '모여!', spread: '벌려!', hold: '버텨!' };

export const SHIELD_LINE = {
  level: 28,
  /** 설 자리의 크기 */
  mark: { rx: 86, ry: 50 },
  /** 바깥 자리까지의 거리 */
  spread: 330,
  meleeMs: 6500,
  /** 마물이 다 쓰러지면 이만큼만 더 있다가 부른다 */
  breatherMs: 1200,
  rushMs: 900,
  /** 「버텨!」는 오래 지나간다 */
  holdRushMs: 1700,
  damageScale: 1,
  damage: 78,
  push: 1.8,
  /** 저울 베기: 방패선 앞의 마물에게 (주인공의 한 칼에 견준 배율) */
  scales: { reach: 420, damage: 3 },
} as const;

export interface ShieldRound {
  readonly order: ShieldOrder;
  readonly callMs: number;
  /** 「벌려!」의 바깥 자리: -1은 서쪽, 1은 동쪽 */
  readonly side?: -1 | 1;
  readonly foes: readonly { readonly key: EnemyKey; readonly dx: number; readonly dy: number }[];
}
const roller = (dx: number, dy: number) => ({ key: 'ash-roller', dx, dy } as const);
const hawk = (dx: number, dy: number) => ({ key: 'cliff-hawk', dx, dy } as const);

/** 구령의 차례. foes는 그 구령 앞의 싸움에 몰려오는 마물 (결계 가운데에서 잰 자리) */
export const SHIELD_ROUNDS: readonly ShieldRound[] = [
  { order: 'gather', callMs: 2400, foes: [roller(-420, -120), roller(-400, 130)] },
  { order: 'spread', side: 1, callMs: 2300, foes: [hawk(-300, -190)] },
  { order: 'hold', callMs: 1700, foes: [roller(-440, 0)] },
  { order: 'spread', side: -1, callMs: 2000, foes: [roller(-400, -150), hawk(-320, 190)] },
  { order: 'gather', callMs: 1900, foes: [] },
  { order: 'hold', callMs: 1500, foes: [roller(-420, 110), hawk(-300, -170)] },
];

export type ShieldPhase = 'melee' | 'call' | 'rush' | 'last' | 'done';
export type ShieldEvent = { kind: 'foes'; round: ShieldRound } | { kind: 'call'; round: ShieldRound; mark: Point } | { kind: 'rush' }
  | { kind: 'covered'; order: ShieldOrder } | { kind: 'exposed'; order: ShieldOrder } | { kind: 'done' };

export function onMark(mark: Point, at: Point): boolean {
  return ((at.x - mark.x) / SHIELD_LINE.mark.rx) ** 2 + ((at.y - mark.y) / SHIELD_LINE.mark.ry) ** 2 <= 1;
}

export class ShieldLineRun {
  phase: ShieldPhase = 'melee';
  phaseAt: number;
  index = 0;
  mark?: Point;
  /** 자리를 지킨 횟수 */
  covered = 0;
  private readonly center: Point;
  private called = false;
  private left = false;
  private clearedAt?: number;

  constructor(now: number, center: Point) {
    this.center = center;
    this.phaseAt = now;
  }

  get round(): ShieldRound { return SHIELD_ROUNDS[Math.min(this.index, SHIELD_ROUNDS.length - 1)]!; }
  get progress(): number { return this.index / SHIELD_ROUNDS.length; }
  get rushMs(): number { return this.round.order === 'hold' ? SHIELD_LINE.holdRushMs : SHIELD_LINE.rushMs; }

  /** foesLeft는 아직 서 있는 마물의 수 */
  step(now: number, hero: Point, foesLeft: number): ShieldEvent[] {
    const elapsed = now - this.phaseAt, { round } = this;
    switch (this.phase) {
      case 'melee': {
        if (!this.called) { this.called = true; return round.foes.length ? [{ kind: 'foes', round }] : []; }
        this.clearedAt = foesLeft ? undefined : this.clearedAt ?? now;
        if (elapsed < SHIELD_LINE.meleeMs && (this.clearedAt === undefined || now - this.clearedAt < SHIELD_LINE.breatherMs)) return [];
        this.mark = this.markFor(round, hero);
        this.enter('call', now);
        return [{ kind: 'call', round, mark: this.mark }];
      }
      case 'call':
        if (elapsed < round.callMs) return [];
        this.left = false;
        this.enter('rush', now);
        return [{ kind: 'rush' }];
      case 'rush': return this.rush(now, elapsed, hero);
      case 'last':
        if (foesLeft) return [];
        this.enter('done', now);
        return [{ kind: 'done' }];
      case 'done': return [];
    }
  }

  private rush(now: number, elapsed: number, hero: Point): ShieldEvent[] {
    const { order } = this.round, events: ShieldEvent[] = [];
    if (!this.left && !onMark(this.mark!, hero)) {
      this.left = true;
      events.push({ kind: 'exposed', order });
    }
    if (elapsed < this.rushMs) return events;
    if (!this.left) { this.covered++; events.push({ kind: 'covered', order }); }
    this.index++;
    this.called = false;
    this.clearedAt = this.mark = undefined;
    this.enter(this.index >= SHIELD_ROUNDS.length ? 'last' : 'melee', now);
    return events;
  }

  private markFor({ order, side }: ShieldRound, hero: Point): Point {
    if (order === 'hold') return { x: hero.x, y: hero.y };
    return order === 'gather' ? { ...this.center } : { x: this.center.x + SHIELD_LINE.spread * (side ?? 1), y: this.center.y };
  }

  private enter(phase: ShieldPhase, now: number): void {
    this.phase = phase;
    this.phaseAt = now;
  }
}
