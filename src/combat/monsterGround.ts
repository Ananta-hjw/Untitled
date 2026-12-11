import { VERTICAL_SPEED_RATIO } from '../config.ts';

export const MONSTER_GROUND = {
  snailTrail: { rx: 27, ry: 14, lifeMs: 2600, max: 56, spacing: 18, dodgeScale: 0.8 },
  heavyGround: { rx: 112, ry: 60, lifeMs: 3200, max: 12, speedScale: 0.75 },
} as const;

type GroundKind = keyof typeof MONSTER_GROUND;
type Point = { x: number; y: number };
type Patch = Point & { born: number; until: number };

/** 전투 시간에 따라 남는 바닥 효과와 적용 범위. 그림과 판정이 같은 범위를 쓴다. */
export class MonsterGround {
  private readonly trailAnchors = new WeakMap<object, Point>();
  private readonly patches: Record<GroundKind, Patch[]> = { snailTrail: [], heavyGround: [] };

  sampleSnail(source: object, x: number, y: number, now: number): void {
    const previous = this.trailAnchors.get(source);
    const distance = previous ? Math.hypot(x - previous.x, (y - previous.y) / VERTICAL_SPEED_RATIO) : 0;
    const { spacing } = MONSTER_GROUND.snailTrail;
    if (previous && distance < spacing) return;
    // 재배치로 크게 옮겨진 경우에는 그 사이에 자국을 만들지 않는다.
    if (previous && distance < spacing * 5) this.add('snailTrail', previous.x, previous.y, now);
    this.trailAnchors.set(source, { x, y });
  }

  forgetSnail(source: object): void { this.trailAnchors.delete(source); }

  addHeavyGround(x: number, y: number, now: number): void { this.add('heavyGround', x, y, now); }

  active(kind: GroundKind, now: number): readonly Patch[] {
    const patches = this.patches[kind];
    // 같은 종류는 지속 시간이 같으므로 오래된 것부터 만료된다.
    while (patches.length && now >= patches[0]!.until) patches.shift();
    return patches;
  }

  speedScale(x: number, y: number, now: number): number {
    return this.contains('heavyGround', x, y, now) ? MONSTER_GROUND.heavyGround.speedScale : 1;
  }

  dodgeScale(x: number, y: number, now: number): number {
    return this.contains('snailTrail', x, y, now) ? MONSTER_GROUND.snailTrail.dodgeScale : 1;
  }

  private add(kind: GroundKind, x: number, y: number, now: number): void {
    const patches = this.patches[kind];
    const { max, lifeMs } = MONSTER_GROUND[kind];
    if (patches.length >= max) patches.shift();
    patches.push({ x, y, born: now, until: now + lifeMs });
  }

  private contains(kind: GroundKind, x: number, y: number, now: number): boolean {
    const { rx, ry } = MONSTER_GROUND[kind];
    return this.active(kind, now).some(p => ((x - p.x) / rx) ** 2 + ((y - p.y) / ry) ** 2 <= 1);
  }
}
