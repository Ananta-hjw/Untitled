/**
 * 「결 읽기」 (13장 메인 2 「받침돌 하나」): 돌에 물을 부어 결을 읽고, 결의 끝에 서서 친다.
 *  - 물을 부으면 돌이 온통 젖었다가, 진짜 결 하나가 먼저 마른다(showMs). 곧 나머지 줄도 마르며 모두 같아 보인다.
 *  - 마른 줄의 끝자리 둘 가운데 하나에 서서 치면 갈라진다. 다른 줄의 끝에서 치면 겉만 튄다.
 *  - 틀리면 다른 결을 찾아야 한다. 물은 몇 번이고 부을 수 있다.
 *  - 돌 셋. 갈수록 줄이 많고 빨리 마른다.
 * Phaser를 쓰지 않아 tools/stone-grain.test.mjs가 직접 불러 검사한다. 그림은 world/stages/stoneGorge.ts.
 */
import type { Point } from '../world/maps.ts';

const SQUASH = 0.6;

export interface GrainStone {
  /** 줄마다의 각도(도). 바닥에 편 방향으로 0은 동서, 시계 방향 */
  readonly lines: readonly number[];
  /** 처음의 진짜 결 (lines의 차례) */
  readonly grain: number;
  /** 진짜 결만 먼저 말라 보이는 시간 */
  readonly showMs: number;
}
export const GRAIN_STONES: readonly GrainStone[] = [
  { lines: [0, 90], grain: 1, showMs: 1800 },
  { lines: [0, 60, 120], grain: 0, showMs: 1200 },
  { lines: [0, 45, 90, 135], grain: 3, showMs: 750 },
];
export const STONE_GRAIN = {
  /** 물이 돌을 다 적시는 시간 */
  wetMs: 500,
  /** 돌 가운데에서 서는 자리까지 (바닥에 편 거리) */
  standAt: 118,
} as const;

export type GrainLook = 'dry' | 'wet' | 'grain' | 'same';

/** 줄의 두 끝에 서는 자리 */
export function standsOf(center: Point, line: number, end: 0 | 1): Point {
  const angle = (line + end * 180) * Math.PI / 180, r = STONE_GRAIN.standAt;
  return { x: center.x + Math.cos(angle) * r, y: center.y + Math.sin(angle) * r * SQUASH };
}

export class StoneGrain {
  misses = 0;
  private split = 0;
  private missesHere = 0;
  private pouredMs?: number;
  private readonly splitGrains: number[] = [];

  /** 지금 칠 돌의 차례 */
  get index(): number { return this.split; }
  get stone(): GrainStone | undefined { return GRAIN_STONES[this.split]; }
  get done(): boolean { return this.split >= GRAIN_STONES.length; }
  /** 지금 돌의 진짜 결 (lines의 차례) */
  get grain(): number {
    const stone = this.stone!;
    return (stone.grain + this.missesHere) % stone.lines.length;
  }
  /** 물을 부어 결을 한 번이라도 본 돌인지. 보지 않고는 칠 수 없다 */
  get read(): boolean { return this.look === 'grain' || this.look === 'same'; }

  get look(): GrainLook {
    const { pouredMs, stone } = this;
    if (pouredMs === undefined || !stone) return 'dry';
    if (pouredMs < STONE_GRAIN.wetMs) return 'wet';
    return pouredMs < STONE_GRAIN.wetMs + stone.showMs ? 'grain' : 'same';
  }

  /** 물을 부은 뒤 나머지 줄까지 완전히 마르는 동안(dryness가 변하는 구간)인지 */
  get drying(): boolean {
    const { pouredMs, stone } = this;
    return pouredMs !== undefined && !!stone && pouredMs <= STONE_GRAIN.wetMs + stone.showMs + 240;
  }

  /** 이미 갈라진 돌의 실제 결 번호 (틀려서 결이 옮겨간 뒤 갈랐으면 그 결) */
  splitGrain(index: number): number {
    return this.splitGrains[index] ?? GRAIN_STONES[index]!.grain;
  }

  /** 줄 하나가 마른 정도 (0 젖음 ~ 1 마름) */
  dryness(line: number): number {
    const { pouredMs, stone } = this;
    if (pouredMs === undefined || !stone) return 0;
    const from = STONE_GRAIN.wetMs + (line === this.grain ? 0 : stone.showMs);
    return Math.max(0, Math.min(1, (pouredMs - from) / 220));
  }

  pour(): void { if (!this.done) this.pouredMs = 0; }
  step(ms: number): void { if (this.pouredMs !== undefined) this.pouredMs += ms; }

  /** 이 줄의 끝에서 친다. 갈라지면 다음 돌로 넘어간다. */
  strike(line: number): 'split' | 'chip' | undefined {
    if (this.done || !this.read) return undefined;
    const right = line === this.grain;
    this.pouredMs = undefined;
    if (!right) {
      this.misses++;
      this.missesHere++;
      return 'chip';
    }
    this.splitGrains[this.split] = this.grain;
    this.split++;
    this.missesHere = 0;
    return 'split';
  }

  settle(): void { this.split = GRAIN_STONES.length; this.pouredMs = undefined; }
}
