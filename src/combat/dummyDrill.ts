/**
 * 길드 마당의 수련 허수아비: 처음 벤 때부터 정해진 시간 동안 준 피해와 타수를 잰다.
 * 시간은 게임 시계(ms). Phaser를 쓰지 않아 tools/guild-yard.test.mjs가 직접 검사한다. 잇는 것은 encounters/DummyDrill.ts.
 */
export const DRILL = {
  ms: 15000,
  /** 이만큼 지나도록 베지 않으면 그만둔다 */
  idleMs: 12000,
  /** 이보다 멀어지면 그만둔다 */
  leave: 460,
} as const;

export class DrillRun {
  damage = 0;
  hits = 0;
  private waited = 0;
  private ms = 0;

  /** 이번 프레임까지 허수아비가 입은 피해. 끝났으면 'done', 베지 않아 그만두면 'quit' */
  step(ms: number, damage: number, distance: number): 'done' | 'quit' | undefined {
    if (damage > 0 && this.ms < DRILL.ms) {
      this.damage += damage;
      this.hits++;
    }
    if (distance > DRILL.leave) return 'quit';
    if (!this.hits) {
      this.waited += ms;
      return this.waited >= DRILL.idleMs ? 'quit' : undefined;
    }
    this.ms += ms;
    return this.ms >= DRILL.ms ? 'done' : undefined;
  }

  get progress(): number { return Math.min(1, this.ms / DRILL.ms); }
  get detail(): string {
    return this.hits ? `${Math.ceil((DRILL.ms - this.ms) / 1000)}초 · ${this.hits}타 · 피해 ${this.damage}` : '베면 시작한다';
  }
}
