import type { Obstacle } from '../world/obstacles.ts';

/**
 * 벽 밑 길의 두 마물 (11장, docs/story-part3.md 제11장): 잿돌 구르미와 벼랑 매. 서로 맞물리는 한 쌍이다.
 *
 *  - 잿돌 구르미: 몸을 말아 곧게 구른다. 벽이나 돌에 부딪히면 튕겨 나와 뒤집히고, 그동안 무른 배가 드러난다(bellyScale).
 *    부딪히지 않으면 스스로 멈춰 몸을 편다(틈이 거의 없다). 정밀하게 받아치면 그 자리에서 뒤집힌다.
 *  - 벼랑 매: 높이 떠올라 시온이 선 자리에 돌을 떨어뜨린다(바닥 공격). 떨어진 돌(FALLEN_STONE)은 잠시 남아 길을 막는다.
 *    그 돌 앞에 서서 구르미를 부르면 구르미가 돌에 부딪힌다.
 *
 * 시계는 게임 시계(ms). Phaser를 쓰지 않아 tools/plateau-foes.test.mjs가 직접 불러 검사한다.
 */
export const ASH_ROLLER = {
  /** 구르기를 시작하는 거리와, 다음 구르기까지의 쉼 */
  roll: { minRange: 170, maxRange: 520, windupMs: 760, speed: 620, distance: 760, rx: 70, ry: 46, damageScale: 1.25, stopMs: 420, hitStopMs: 620 },
  restMs: 2600,
  firstMs: 700,
  /** 부딪힌 뒤: 이만큼 튕겨 나와 이만큼 뒤집혀 있다 */
  belly: { knockBack: 78, knockMs: 220, ms: 2100, damageTakenScale: 1.7 },
  /** 등딱지가 단단해서 구르지 않는 동안에도 덜 받는다 */
  shellScale: 0.8,
} as const;

export const CLIFF_HAWK = {
  startRange: 430,
  riseMs: 420,
  hoverHeight: 170,
  trackSpeed: 215,
  /** 돌을 놓고 떨어지기까지: 자리는 이때 정해진다 */
  fallMs: 720,
  rx: 84,
  ry: 46,
  damageScale: 1.2,
  push: 1,
  /** 빈 발톱으로 내려앉아 숨을 고르는 틈 */
  landMs: 1350,
  restMs: 3000,
  firstMs: 900,
} as const;

/** 매가 떨어뜨린 돌: 몸이 비켜선 뒤부터 길을 막고, 잠시 뒤 부서진다 */
export const FALLEN_STONE = { lifeMs: 7000, crumbleMs: 700, rx: 46, ry: 24, max: 5 } as const;

/** 이번에 구를지 */
export function wantsRoll(now: number, readyAt: number, distance: number): boolean {
  return now >= readyAt && distance >= ASH_ROLLER.roll.minRange && distance <= ASH_ROLLER.roll.maxRange;
}

/** 한 걸음 가려던 거리보다 훨씬 덜 갔으면 무언가에 부딪힌 것이다 (벽을 따라 미끄러진 것도 부딪힌 것으로 친다) */
export function bumped(wanted: { x: number; y: number }, moved: { x: number; y: number }): boolean {
  const step = Math.hypot(wanted.x, wanted.y);
  if (step < 0.5) return false;
  return (moved.x * wanted.x + moved.y * wanted.y) / step < step * 0.6;
}

/** 튕겨 나온 거리의 비율 (0~1, 처음에 빠르다) */
export function knockProgress(elapsed: number): number {
  const p = Math.min(1, Math.max(0, elapsed / ASH_ROLLER.belly.knockMs));
  return 1 - (1 - p) ** 2;
}

/** (x, y)가 떨어질 돌의 자리 안인지 */
export function underStone(center: { x: number; y: number }, x: number, y: number): boolean {
  return ((x - center.x) / CLIFF_HAWK.rx) ** 2 + ((y - center.y) / CLIFF_HAWK.ry) ** 2 <= 1;
}

export interface FallenStone {
  readonly body: Obstacle;
  readonly born: number;
  readonly until: number;
  /** 몸이 모두 비켜서서 길을 막기 시작했는지 */
  solid: boolean;
}

/** 떨어진 돌들. 길을 막는 돌은 걷는 영역의 장애물(obstacles)에 직접 넣고 뺀다. */
export class StoneField {
  readonly stones: FallenStone[] = [];

  add(x: number, y: number, now: number): void {
    this.stones.push({ body: { x, y, rx: FALLEN_STONE.rx, ry: FALLEN_STONE.ry }, born: now, until: now + FALLEN_STONE.lifeMs, solid: false });
  }

  /** bodies는 그 자리에 있으면 돌에 끼는 몸들(주인공과 적) */
  update(now: number, obstacles: Obstacle[], bodies: Iterable<{ x: number; y: number }>): void {
    while (this.stones.length > FALLEN_STONE.max) this.lift(0, obstacles);
    for (let i = this.stones.length - 1; i >= 0; i--) if (now >= this.stones[i]!.until) this.lift(i, obstacles);
    for (const stone of this.stones) {
      const { x, y, rx, ry } = stone.body;
      stone.solid ||= ![...bodies].some(b => ((b.x - x) / (rx + 8)) ** 2 + ((b.y - y) / (ry + 8)) ** 2 <= 1);
      if (stone.solid && !obstacles.includes(stone.body)) obstacles.push(stone.body);
    }
  }

  clear(obstacles: Obstacle[]): void {
    while (this.stones.length) this.lift(0, obstacles);
  }

  private lift(index: number, obstacles: Obstacle[]): void {
    const [stone] = this.stones.splice(index, 1);
    const at = stone ? obstacles.indexOf(stone.body) : -1;
    if (at >= 0) obstacles.splice(at, 1);
  }
}
