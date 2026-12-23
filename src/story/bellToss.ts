/**
 * 축제 놀이 「방울 맞히기」의 규칙 (story/festivalGames.ts). 과녁이 저절로 움직이고, 누르면 그 자리로 콩주머니가 날아간다.
 * 좌표는 두 장대 가운데 아래를 (0, 0)으로 한 px, 시간은 놀이가 시작한 뒤의 ms. Phaser를 쓰지 않는다.
 */
export const BELLS = {
  durationMs: 60000,
  bags: 10,
  /** 던진 뒤 닿기까지, 다음 것을 집기까지 */
  flyMs: 300, reloadMs: 650,
  /** 금방울이 나오는 때: 주기마다 from~to 동안 */
  gold: { everyMs: 9000, from: 4800, to: 8000 },
  score: { big: 1, small: 2, gold: 3, lantern: -1 },
} as const;

export type TargetKind = keyof typeof BELLS.score;
export interface BellTarget { readonly kind: TargetKind; readonly x: number; readonly y: number; readonly radius: number; readonly sway: number; readonly phase: number }

/** 줄에 매단 것들: 방울 사이사이에 리네아가 건 등불이 있다. */
export const BELL_TARGETS: readonly BellTarget[] = [
  { kind: 'big', x: -122, y: -118, radius: 27, sway: 8, phase: 0 },
  { kind: 'lantern', x: -64, y: -112, radius: 22, sway: 5, phase: 1.1 },
  { kind: 'small', x: -10, y: -124, radius: 18, sway: 13, phase: 2.2 },
  { kind: 'gold', x: 42, y: -104, radius: 16, sway: 20, phase: 0.6 },
  { kind: 'lantern', x: 86, y: -116, radius: 22, sway: 5, phase: 3.4 },
  { kind: 'big', x: 136, y: -122, radius: 27, sway: 8, phase: 4.1 },
];

export function targetVisible(target: BellTarget, t: number): boolean {
  if (target.kind !== 'gold') return true;
  const at = t % BELLS.gold.everyMs;
  return at >= BELLS.gold.from && at < BELLS.gold.to;
}

/** t에 매달린 것의 자리 (줄 끝에서 좌우로 흔들린다) */
export function targetAt(target: BellTarget, t: number): { x: number; y: number } {
  return { x: target.x + Math.sin(t / 620 + target.phase) * target.sway, y: target.y };
}

/** 과녁: 좌우로 오가며 조금씩 위아래로 흔들린다. */
export function aimAt(t: number): { x: number; y: number } {
  return { x: Math.sin(t * Math.PI * 2 / 3400) * 160, y: -115 + Math.sin(t * Math.PI * 2 / 2300) * 14 };
}

export interface Bag { readonly from: number; readonly x: number; readonly y: number; hit?: TargetKind | 'air'; target?: number }

export class BellRun {
  t = 0;
  score = 0;
  readonly bags: Bag[] = [];

  get left(): number { return BELLS.bags - this.bags.length; }
  get leftMs(): number { return Math.max(0, BELLS.durationMs - this.t); }
  /** 다 던지고 마지막 것이 닿았거나 시간이 다 되었다. */
  get over(): boolean { return this.t >= BELLS.durationMs || (this.left === 0 && this.bags.every(b => b.hit)); }

  /** 이번 걸음에 닿은 주머니를 돌려준다. */
  step(ms: number): Bag[] {
    this.t += ms;
    const landed = this.bags.filter(b => !b.hit && this.t >= b.from + BELLS.flyMs);
    for (const bag of landed) {
      const at = bag.from + BELLS.flyMs;
      let best = Infinity;
      BELL_TARGETS.forEach((target, i) => {
        if (!targetVisible(target, at)) return;
        const p = targetAt(target, at), reach = Math.hypot(p.x - bag.x, p.y - bag.y) / target.radius;
        if (reach <= 1 && reach < best) { best = reach; bag.target = i; }
      });
      bag.hit = bag.target === undefined ? 'air' : BELL_TARGETS[bag.target]!.kind;
      if (bag.hit !== 'air') this.score = Math.max(0, this.score + BELLS.score[bag.hit]);
    }
    return landed;
  }

  /** 지금 과녁 자리로 던진다. 아직 집지 못했거나 다 던졌으면 undefined */
  toss(): Bag | undefined {
    const last = this.bags.at(-1);
    if (this.left <= 0 || this.over || (last && this.t < last.from + BELLS.reloadMs)) return undefined;
    const bag: Bag = { from: this.t, ...aimAt(this.t) };
    this.bags.push(bag);
    return bag;
  }
}
