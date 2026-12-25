/**
 * 9장 메인 1 「강과 고개를 넘어」의 강 건너기 규칙 (화면은 world/RiverCrossingStage.ts).
 * 배는 조안이 저어 저절로 나아간다. 시온은 뱃머리에서 장대로 배를 위아래로 돌리고, 떠내려오는 것을 밀어낸다.
 * 부딪히면 배가 잠깐 느려지고 흔들릴 뿐 실패는 없다. 강 가운데(BELL)에서는 물이 잔잔해지고 사당 종소리가 들린다.
 * 자리는 배가 나아간 거리(at)와 강폭 안의 위치(y, -1 위쪽 ~ 1 아래쪽)로 다룬다. Phaser를 쓰지 않는다(tools/white-cart.test.mjs).
 */
export const CROSSING = {
  length: 3850,
  speed: 100,
  /** 부딪힌 뒤 느려지는 시간과 빠르기 */
  bumpMs: 900,
  bumpSpeed: 25,
  /** 위아래로 도는 빠르기 (1초에 강폭의 몫)와 그 빠르기에 이르는 힘 */
  steerSpeed: 0.95,
  steerAccel: 2.6,
  /** 떠내려오는 것이 1초에 흘러가는 거리 */
  drift: 0.17,
  /** 뱃머리에서 장대가 닿는 앞쪽 거리와 위아래 폭 */
  pushReach: 330,
  pushWidth: 0.42,
  pushCooldownMs: 700,
  /** 밀린 것이 옆으로 비켜나는 거리 (밀린 것은 다시 부딪히지 않는다) */
  pushAway: 0.75,
  /** 배와 닿는 폭 */
  hull: { ahead: 70, width: 0.24 },
  /** 이만큼 앞에서부터 보인다 */
  view: 1150,
} as const;

/** 종소리가 들리는 잔잔한 구간 [처음, 끝] */
export const BELL_WATER = [1750, 2350] as const;

export type DriftKind = 'log' | 'branch' | 'reeds';
export interface DriftDef { readonly kind: DriftKind; readonly at: number; readonly y: number }

/** 떠내려오는 것들: `at`은 배가 닿는 거리, `y`는 닿을 때의 강폭 자리. 잔잔한 구간에는 없다. */
export const DRIFTS: readonly DriftDef[] = [
  { kind: 'branch', at: 560, y: 0.05 },
  { kind: 'log', at: 800, y: -0.35 },
  { kind: 'reeds', at: 1040, y: 0.3 },
  { kind: 'log', at: 1280, y: 0.1 },
  { kind: 'branch', at: 1520, y: -0.45 },
  { kind: 'log', at: 2560, y: 0.35 },
  { kind: 'log', at: 2800, y: -0.2 },
  { kind: 'reeds', at: 3040, y: 0.1 },
  { kind: 'branch', at: 3280, y: 0.55 },
  { kind: 'log', at: 3520, y: 0 },
];

export interface Drift extends DriftDef { y: number; gone: boolean; pushed: number }

export type CrossingEvent = { readonly kind: 'bump' | 'push'; readonly drift: Drift } | { readonly kind: 'miss' | 'bell' | 'arrive' };
export interface CrossingInput { /** 위(-1)~아래(1) */ readonly steer: number; /** 이번에 눌렀는지 */ readonly push: boolean }

const TICK_MS = 10;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export class CrossingRun {
  at = 0;
  y = 0;
  bumps = 0;
  readonly drifts: Drift[];
  private vy = 0;
  private slowed = 0;
  private cooldown = 0;
  private rang = false;
  private ended = false;
  private rest = 0;

  constructor() {
    this.drifts = DRIFTS.map(def => ({ ...def, gone: false, pushed: 0 }));
  }

  get arrived(): boolean { return this.at >= CROSSING.length; }
  get progress(): number { return Math.min(1, this.at / CROSSING.length); }
  get shaking(): boolean { return this.slowed > 0; }
  /** 잔잔한 물 위: 모두 노를 들고 종소리를 듣는다 */
  get quiet(): boolean { return this.at >= BELL_WATER[0] && this.at <= BELL_WATER[1]; }
  /** 장대를 다시 뻗을 수 있기까지 남은 몫 (1이면 막 뻗었다) */
  get pushWait(): number { return this.cooldown / CROSSING.pushCooldownMs; }

  /** 배까지의 거리와, 물살에 떠내려오는 지금 자리 */
  place(drift: Drift): { ahead: number; y: number } {
    const ahead = drift.at - this.at;
    return { ahead, y: drift.y - (ahead / CROSSING.speed) * CROSSING.drift + drift.pushed };
  }

  /** 지금 장대가 닿는 것 가운데 가장 가까운 것 */
  get reachable(): Drift | undefined {
    return this.drifts.find(drift => {
      if (drift.gone || drift.pushed) return false;
      const { ahead, y } = this.place(drift);
      return ahead > 0 && ahead <= CROSSING.pushReach && Math.abs(y - this.y) <= CROSSING.pushWidth;
    });
  }

  step(stepMs: number, input: CrossingInput): readonly CrossingEvent[] {
    const events: CrossingEvent[] = [];
    if (input.push && !this.quiet && this.cooldown <= 0 && !this.arrived) this.reachOut(events);
    this.rest += stepMs;
    while (this.rest >= TICK_MS) {
      this.rest -= TICK_MS;
      this.tick(TICK_MS / 1000, clamp(input.steer, -1, 1), events);
    }
    return events;
  }

  private reachOut(events: CrossingEvent[]): void {
    this.cooldown = CROSSING.pushCooldownMs;
    const drift = this.reachable;
    if (!drift) { events.push({ kind: 'miss' }); return; }
    drift.pushed = this.place(drift).y >= this.y ? CROSSING.pushAway : -CROSSING.pushAway;
    events.push({ kind: 'push', drift });
  }

  private tick(seconds: number, steer: number, events: CrossingEvent[]): void {
    if (this.arrived) return;
    this.cooldown = Math.max(0, this.cooldown - seconds * 1000);
    this.slowed = Math.max(0, this.slowed - seconds * 1000);
    const want = steer * CROSSING.steerSpeed, change = CROSSING.steerAccel * seconds;
    this.vy += clamp(want - this.vy, -change, change);
    this.y = clamp(this.y + this.vy * seconds, -1, 1);
    this.at += (this.slowed > 0 ? CROSSING.bumpSpeed : CROSSING.speed) * seconds;
    for (const drift of this.drifts) {
      if (drift.gone) continue;
      const { ahead, y } = this.place(drift);
      if (ahead < -CROSSING.hull.ahead * 3) { drift.gone = true; continue; }
      if (drift.pushed || Math.abs(ahead) > CROSSING.hull.ahead || Math.abs(y - this.y) > CROSSING.hull.width) continue;
      drift.gone = true;
      this.bumps += 1;
      this.slowed = CROSSING.bumpMs;
      events.push({ kind: 'bump', drift });
    }
    if (!this.rang && this.at >= BELL_WATER[0]) { this.rang = true; events.push({ kind: 'bell' }); }
    if (this.arrived && !this.ended) { this.ended = true; events.push({ kind: 'arrive' }); }
  }
}
