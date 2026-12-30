/**
 * 「지붕 위의 떼」 (15장 메인 1 「꺼진 신호대」의 싸움, docs/story-part3.md 제15장).
 * 벽타기는 칼을 맞기 전에 지붕으로 튀어 오른다. 카이렌이 땅의 한 자리를 짚고 셋을 센다. 시온을 쫓아 뛰어내린 놈들이
 * 셈이 끝날 때 그 자리 안에 있으면 무게에 눌려 묶이고, 묶인 동안에는 달아나지 못한다. 부르는 단추는 없다. 시온은 몰아오기만 한다.
 *
 *  - mark: 자리가 드러나고 카이렌이 센다 → hold: 묶여 있다. 칠 때다 → rest: 손을 풀고 다음 자리를 고른다
 *  - 묶이지 않은 놈을 치면 지붕으로 튀었다가 `leapMs` 뒤에 다시 뛰어내린다
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/roof-swarm.test.mjs가 직접 검사한다. 잇는 것은 encounters/RoofSwarm.ts, 그림은 stages/sunlitRescue.ts.
 */
export interface SwarmSpot { readonly x: number; readonly y: number }

export const ROOF_SWARM = {
  level: 31,
  /** 물결마다 뛰어내리는 수 */
  waves: [2, 3, 4],
  startMs: 1500,
  /** 셋을 세는 시간, 눌러 두는 시간, 손을 푸는 시간 */
  countMs: 3300,
  holdMs: 3600,
  restMs: 1100,
  /** 짚은 자리 (바닥 타원) */
  mark: { rx: 175, ry: 105 },
  /** 시온에게서 이만큼은 떨어진 자리를 짚는다 (그 자리로 몰고 가야 한다) */
  away: 250,
  /** 튀어 오른 놈이 다시 내려오기까지 */
  leapMs: 1500,
} as const;

export const insideMark = (mark: SwarmSpot, x: number, y: number): boolean =>
  ((x - mark.x) / ROOF_SWARM.mark.rx) ** 2 + ((y - mark.y) / ROOF_SWARM.mark.ry) ** 2 <= 1;

export type SwarmEvent =
  | { readonly kind: 'drop'; readonly count: number }
  | { readonly kind: 'mark'; readonly at: SwarmSpot }
  | { readonly kind: 'count'; readonly left: number }
  | { readonly kind: 'press'; readonly at: SwarmSpot; readonly ms: number }
  | { readonly kind: 'release' }
  | { readonly kind: 'wave'; readonly wave: number }
  | { readonly kind: 'done' };

export class RoofSwarmRun {
  readonly total = ROOF_SWARM.waves.reduce((sum, n) => sum + n, 0);
  phase: 'start' | 'mark' | 'hold' | 'rest' | 'over' = 'start';
  mark?: SwarmSpot;
  wave = 0;
  down = 0;
  private readonly spots: readonly SwarmSpot[];
  private at: number;
  private counted = 0;
  private last = -1;
  private dropped = false;

  /** wave: 이미 끝낸 물결 다음부터 잇는다 */
  constructor(now: number, spots: readonly SwarmSpot[], wave = 0) {
    this.at = now;
    this.spots = spots;
    this.wave = wave;
    this.down = ROOF_SWARM.waves.slice(0, wave).reduce((sum, n) => sum + n, 0);
  }

  get progress(): number { return this.down / this.total; }
  /** 이번 물결에서 아직 쓰러지지 않은 수 */
  get left(): number { return ROOF_SWARM.waves.slice(0, this.wave + 1).reduce((sum, n) => sum + n, 0) - this.down; }
  /** 물결이 바뀌는 눈금 (0~1) */
  static readonly marks: readonly number[] = ROOF_SWARM.waves.slice(0, -1).map((_, i, waves) => waves.slice(0, i + 1).reduce((sum, n) => sum + n, 0) / ROOF_SWARM.waves.reduce((sum, n) => sum + n, 0));
  /** 셈이나 누르기가 얼마나 찼는지 (0~1) */
  share(now: number): number {
    const ms = this.phase === 'mark' ? ROOF_SWARM.countMs : this.phase === 'hold' ? ROOF_SWARM.holdMs : 0;
    return ms ? Math.min(1, Math.max(0, (now - this.at) / ms)) : 0;
  }

  /** 하나가 쓰러졌다 */
  felled(): void { this.down++; }

  step(now: number, hero: SwarmSpot): SwarmEvent[] {
    const events: SwarmEvent[] = [];
    if (this.phase === 'over') return events;
    if (!this.dropped) {
      if (now - this.at < ROOF_SWARM.startMs) return events;
      this.dropped = true;
      events.push({ kind: 'drop', count: ROOF_SWARM.waves[this.wave]! });
      this.next(now, hero, events);
      return events;
    }
    if (this.left <= 0) {
      if (this.wave + 1 >= ROOF_SWARM.waves.length) {
        this.phase = 'over';
        this.mark = undefined;
        return [{ kind: 'release' }, { kind: 'done' }];
      }
      this.wave++;
      events.push({ kind: 'wave', wave: this.wave }, { kind: 'drop', count: ROOF_SWARM.waves[this.wave]! });
    }
    const elapsed = now - this.at;
    if (this.phase === 'mark') {
      const beat = Math.min(3, Math.floor(elapsed / (ROOF_SWARM.countMs / 3)));
      while (this.counted < beat) if (++this.counted < 3) events.push({ kind: 'count', left: 3 - this.counted });
      if (elapsed >= ROOF_SWARM.countMs) {
        this.phase = 'hold';
        this.at = now;
        events.push({ kind: 'press', at: this.mark!, ms: ROOF_SWARM.holdMs });
      }
    } else if (this.phase === 'hold' && elapsed >= ROOF_SWARM.holdMs) {
      this.phase = 'rest';
      this.at = now;
      this.mark = undefined;
      events.push({ kind: 'release' });
    } else if (this.phase === 'rest' && elapsed >= ROOF_SWARM.restMs) this.next(now, hero, events);
    return events;
  }

  /** 다음 자리: 방금 쓴 자리가 아니면서 시온에게서 떨어진 자리 가운데 가장 가까운 곳 */
  private next(now: number, hero: SwarmSpot, events: SwarmEvent[]): void {
    const far = (i: number) => Math.hypot(this.spots[i]!.x - hero.x, this.spots[i]!.y - hero.y);
    const order = this.spots.map((_, i) => i).filter(i => i !== this.last).sort((a, b) => far(a) - far(b));
    this.last = order.find(i => far(i) >= ROOF_SWARM.away) ?? order[order.length - 1]!;
    this.mark = this.spots[this.last]!;
    this.phase = 'mark';
    this.at = now;
    this.counted = 0;
    events.push({ kind: 'mark', at: this.mark }, { kind: 'count', left: 3 });
  }
}
